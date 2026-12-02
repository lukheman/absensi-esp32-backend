import fs from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { env } from './env.js';

const sessionDir = path.resolve(env('WA_SESSION_DIR', 'wa_session'));
const recipients = env('WA_NOTIFY_NUMBER', '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const events = new Set(
  env('WA_EVENTS', 'absen_berhasil')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);
const maxQueue = 50;

const state = {
  status: env('WA_ENABLED', 'false') === 'true' ? 'menyambung' : 'nonaktif',
  qrDataUrl: '',
  connectedAt: '',
  lastError: '',
  sent: 0,
  failed: 0,
};

const queue = [];
let socket = null;
let starting = false;
let retryTimer = null;

export function whatsappEnabled() {
  return env('WA_ENABLED', 'false') === 'true';
}

export function whatsappStatus() {
  return {
    status: state.status,
    connected: state.status === 'terhubung',
    qr: state.qrDataUrl,
    connectedAt: state.connectedAt,
    lastError: state.lastError,
    recipients,
    recipientMode: 'mahasiswa',
    events: [...events],
    sent: state.sent,
    failed: state.failed,
    queued: queue.length,
  };
}

export function shouldNotify(event) {
  return whatsappEnabled() && events.has(event);
}

function toJid(value) {
  const raw = value.trim();
  if (raw.includes('@')) return raw;
  let digits = raw.replace(/\D/g, '');
  if (digits.includes('-')) return `${digits}@g.us`;
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (!digits.startsWith('62')) digits = `62${digits}`;
  return `${digits}@s.whatsapp.net`;
}

async function deliver(sock, item) {
  try {
    await sock.sendMessage(toJid(item.to), { text: item.text });
    state.sent++;
    return true;
  } catch (error) {
    state.failed++;
    state.lastError = error?.message ?? String(error);
    console.error('[whatsapp] gagal kirim ke', item.to, state.lastError);
    return false;
  }
}

async function flushQueue(sock) {
  while (queue.length) {
    const item = queue.shift();
    if (!(await deliver(sock, item))) break;
  }
}

// `to` diisi nomor mahasiswa untuk absen; kosong untuk event ke nomor admin.
export async function sendWhatsApp(text, to) {
  if (!whatsappEnabled()) return false;
  const targets = to ? [to] : recipients;
  if (!targets.length) {
    state.lastError = 'Nomor tujuan belum tersedia';
    return false;
  }
  const item = { text, to: targets[0] };
  if (!socket || state.status !== 'terhubung') {
    if (queue.length < maxQueue) queue.push(item);
    console.warn('[whatsapp] belum terhubung; pesan antre ke', item.to, ':', text.split('\n')[0]);
    return false;
  }

  let delivered = 0;
  for (const recipient of targets) {
    if (await deliver(socket, { text, to: recipient })) delivered++;
  }
  return delivered > 0;
}

async function clearSession() {
  try {
    await fs.rm(sessionDir, { recursive: true, force: true });
  } catch (error) {
    console.error('[whatsapp] gagal menghapus sesi:', error?.message ?? error);
  }
}

export async function startWhatsApp() {
  if (!whatsappEnabled() || starting) return;
  if (!recipients.length) {
    console.warn('[whatsapp] WA_NOTIFY_NUMBER kosong; event selain absen tidak akan dikirim ke admin.');
  }
  starting = true;

  try {
    const baileys = await import('@whiskeysockets/baileys');
    const makeWASocket = baileys.default;
    const { useMultiFileAuthState, DisconnectReason, Browsers, fetchLatestBaileysVersion } = baileys;
    const { state: authState, saveCreds } = await useMultiFileAuthState(sessionDir);

    let version;
    try {
      version = (await fetchLatestBaileysVersion()).version;
    } catch {
      // Biarkan Baileys memakai versi bawaan bila gagal mengambil versi terbaru.
    }

    const sock = makeWASocket({
      auth: authState,
      version,
      browser: Browsers.macOS('Desktop'),
      printQRInTerminal: false,
      connectTimeoutMs: 60_000,
      defaultQueryTimeoutMs: undefined,
      keepAliveIntervalMs: 30_000,
      retryRequestDelayMs: 250,
      msgRetryCounterMap: {},
      generateHighQualityLinkPreview: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
    });
    socket = sock;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        state.status = 'menunggu-qr';
        state.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
        try {
          const terminal = await QRCode.toString(qr, { type: 'terminal', small: true });
          console.log('[whatsapp] Pindai QR ini dengan WhatsApp → Perangkat tertaut:\n' + terminal);
        } catch {
          console.log('[whatsapp] QR tersedia di halaman /whatsapp');
        }
        console.log('[whatsapp] Atau buka /whatsapp di browser admin untuk memindai QR.');
        return;
      }

      if (connection === 'open') {
        state.status = 'terhubung';
        state.connectedAt = new Date().toISOString();
        state.qrDataUrl = '';
        state.lastError = '';
        console.log(
          '[whatsapp] Terhubung. Absen dikirim ke nomor mahasiswa; event lain ke:',
          recipients.join(', ') || '(tidak ada)',
        );
        void flushQueue(sock);
        return;
      }

      if (connection === 'close') {
        state.status = 'terputus';
        socket = null;
        const code = lastDisconnect?.error?.output?.statusCode;
        state.lastError = lastDisconnect?.error?.message ?? '';
        if (retryTimer) clearTimeout(retryTimer);

        if (code === DisconnectReason.loggedOut) {
          console.warn('[whatsapp] Sesi logout. Menghapus sesi dan mencoba lagi...');
          await clearSession();
        } else {
          console.warn('[whatsapp] Koneksi terputus (kode ' + code + '). Mencoba lagi dalam 5 detik...');
        }
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void startWhatsApp();
        }, 5000);
      }
    });
  } catch (error) {
    state.status = 'error';
    state.lastError = error?.message ?? String(error);
    console.error('[whatsapp] gagal memulai:', state.lastError);
  } finally {
    starting = false;
  }
}

export function stopWhatsApp() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  try {
    socket?.ev?.removeAllListeners?.('connection.update');
    socket?.end?.(new Error('server stopped'));
  } catch {
    // abaikan saat proses berhenti
  }
  socket = null;
  state.status = 'nonaktif';
}
