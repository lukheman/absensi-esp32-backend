import bcrypt from 'bcryptjs';
import { statements } from './db.js';
import { renderLogin } from './views.js';
import { secureCookies } from './env.js';
import {
  hashToken,
  nowSeconds,
  parseCookies,
  randomToken,
  setFlash,
} from './utils.js';

export function auth(req, res, next) {
  const token = parseCookies(req).admin_session;
  if (!token) {
    res.redirect(303, '/login');
    return;
  }
  const session = statements.webSessionByHash.get(hashToken(token));
  if (!session || session.expires < nowSeconds()) {
    res.redirect(303, '/login');
    return;
  }
  next();
}

export function authenticateDevice(req) {
  const key = req.get('X-Device-Key') ?? '';
  return statements.deviceByKey.get(key) ?? null;
}

export function recordFailedLogin(ip) {
  const row = statements.loginLimit.get(ip);
  let attempts = (row?.attempts ?? 0) + 1;
  let blockedUntil = 0;
  if (attempts >= 5) {
    attempts = 0;
    blockedUntil = nowSeconds() + 5 * 60;
  }
  statements.upsertLoginLimit.run(ip, attempts, blockedUntil);
}

export function loginPage(_req, res) {
  res.type('html').send(renderLogin());
}

export function login(req, res) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const row = statements.loginLimit.get(ip);
  if (row && nowSeconds() < row.blockedUntil) {
    setFlash(res, 'danger', 'Terlalu banyak percobaan. Coba lagi dalam 5 menit.');
    res.redirect(303, '/login');
    return;
  }

  const username = String(req.body?.username ?? '');
  const password = String(req.body?.password ?? '');
  const admin = statements.adminByUsername.get(username);
  const valid = admin && bcrypt.compareSync(password, admin.passwordHash);
  if (!valid) {
    recordFailedLogin(ip);
    setFlash(res, 'danger', 'Username atau password salah.');
    res.redirect(303, '/login');
    return;
  }

  statements.clearLoginLimit.run(ip);
  const token = randomToken();
  const expiresAt = nowSeconds() + 12 * 60 * 60;
  statements.insertWebSession.run(hashToken(token), expiresAt);
  res.cookie('admin_session', token, {
    path: '/',
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'strict',
    expires: new Date(expiresAt * 1000),
  });
  res.redirect(303, '/');
}

export function logout(req, res) {
  const token = parseCookies(req).admin_session;
  if (token) statements.deleteWebSession.run(hashToken(token));
  res.clearCookie('admin_session', {
    path: '/',
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'strict',
  });
  res.redirect(303, '/login');
}
