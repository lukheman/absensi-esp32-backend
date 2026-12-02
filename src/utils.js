import crypto from 'node:crypto';
import { secureCookies } from './env.js';

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// Waktu disimpan sebagai RFC3339 UTC; tampilkan dalam UTC+7 tanpa bergantung pada locale.
export function formatWIB(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const month = MONTHS[shifted.getUTCMonth()];
  const year = shifted.getUTCFullYear();
  const hours = String(shifted.getUTCHours()).padStart(2, '0');
  const minutes = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${minutes}`;
}

export const isUnregisteredUid = (uid) => String(uid ?? '').startsWith('BELUM_DIDAFTAR_');

// Terima 08xx, +62xx, atau 62xx; simpan selalu sebagai 62xx.
export function normalizePhone(value) {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (!digits.startsWith('62')) digits = `62${digits}`;
  return digits;
}

export const isValidPhone = (value) => /^62\d{8,13}$/.test(String(value ?? ''));

export const nowSeconds = () => Math.floor(Date.now() / 1000);

export function nowRFC3339() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export const randomToken = () => crypto.randomBytes(32).toString('hex');

export const randomPlaceholderUid = () => `BELUM_DIDAFTAR_${crypto.randomBytes(16).toString('hex')}`;

export function parseCookies(req) {
  const result = {};
  const header = req.headers.cookie;
  if (!header) return result;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) result[key] = decodeURIComponent(value);
  }
  return result;
}

export function setFlash(res, type, message) {
  res.cookie('flash', `${type}|${message}`, {
    path: '/',
    maxAge: 60_000,
    httpOnly: false, // dibaca oleh script toast di browser
    sameSite: 'lax',
    secure: secureCookies(),
  });
}

export function flashRedirect(req, res, target, type, message) {
  setFlash(res, type, message);
  res.redirect(303, target);
}

export const isUniqueError = (error) =>
  Boolean(error) &&
  (error.code === 'ER_DUP_ENTRY' ||
    error.errno === 1062 ||
    String(error.message ?? '').includes('Duplicate entry'));

export function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
