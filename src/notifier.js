import { formatWIB } from './utils.js';

const EVENT_LABELS = {
  absen_berhasil: 'Absen berhasil',
  absensi_diubah: 'Riwayat absen diubah',
  absensi_dihapus: 'Riwayat absen dihapus',
  kartu_terdaftar: 'Kartu terdaftar',
  pendaftaran_mulai: 'Pendaftaran kartu dimulai',
  pendaftaran_dibatalkan: 'Pendaftaran dibatalkan',
  jadwal_diubah: 'Jadwal matakuliah diubah',
};

let provider = null;

/**
 * Provider cukup mengimplementasikan `send(event, payload)`.
 * `formatMessage` menyiapkan teks siap kirim (misalnya untuk WhatsApp).
 */
export function setProvider(nextProvider) {
  provider = nextProvider;
}

export function formatMessage(event, payload = {}) {
  switch (event) {
    case 'absen_berhasil':
      return [
        '✅ *Absen tercatat*',
        `Nama: ${payload.nama ?? '-'}`,
        `NIM: ${payload.nim ?? '-'}`,
        `Matakuliah: ${payload.matakuliah ?? '-'}`,
        `Reader: ${payload.perangkat ?? '-'}`,
        `Waktu: ${formatWIB(payload.waktu)} WIB`,
      ].join('\n');
    case 'absensi_diubah':
      return [`✏️ *Riwayat absen diubah*\nNama: ${payload.nama ?? '-'}`, `ID: ${payload.id ?? '-'}`].join('\n');
    case 'absensi_dihapus':
      return [`🗑️ *Riwayat absen dihapus*`, `ID: ${payload.id ?? '-'}`].join('\n');
    case 'kartu_terdaftar':
      return [
        '💳 *Kartu berhasil didaftarkan*',
        `Nama: ${payload.nama ?? '-'}`,
        `NIM: ${payload.nim ?? '-'}`,
        `UID: ${payload.uid ?? '-'}`,
        `Reader: ${payload.perangkat ?? '-'}`,
      ].join('\n');
    case 'pendaftaran_mulai':
      return [
        '⏳ *Pendaftaran kartu dimulai*',
        `Nama: ${payload.nama ?? '-'}`,
        `Reader: ${payload.perangkat ?? '-'}`,
        'Menunggu tap kartu dalam 3 menit.',
      ].join('\n');
    case 'pendaftaran_dibatalkan':
      return [
        '🚫 *Pendaftaran dibatalkan*',
        `Reader: ${payload.perangkat ?? '-'}`,
      ].join('\n');
    case 'jadwal_diubah':
      return [
        `📅 *Jadwal ${payload.aksi ?? 'diubah'}*`,
        `Matakuliah: ${payload.nama ?? '-'}`,
      ].join('\n');
    default:
      return `[${event}] ${JSON.stringify(payload)}`;
  }
}

export async function notify(event, payload = {}) {
  const label = EVENT_LABELS[event] ?? event;
  console.log(`[notifier] ${label}:`, payload);
  if (!provider || typeof provider.send !== 'function') return;
  try {
    await provider.send(event, payload, formatMessage(event, payload));
  } catch (error) {
    console.error('[notifier] provider gagal:', error?.message ?? error);
  }
}
