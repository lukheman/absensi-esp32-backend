import './config.js';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { env } from './env.js';

export const db = new DatabaseSync(env('DB_PATH', 'absensi.db'));

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS mahasiswa (
    id INTEGER PRIMARY KEY,
    nim TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    uid_kartu TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS perangkat (
    id INTEGER PRIMARY KEY,
    nama TEXT NOT NULL,
    lokasi TEXT NOT NULL DEFAULT '',
    api_key TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS matakuliah (
    id INTEGER PRIMARY KEY,
    kode TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    hari INTEGER NOT NULL CHECK (hari BETWEEN 1 AND 7),
    jam_mulai TEXT NOT NULL,
    jam_selesai TEXT NOT NULL,
    aktif INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS sesi (
    id INTEGER PRIMARY KEY,
    nama TEXT NOT NULL,
    mulai TEXT NOT NULL,
    selesai TEXT
  );

  CREATE UNIQUE INDEX IF NOT EXISTS satu_sesi_aktif
    ON sesi ((1)) WHERE selesai IS NULL;

  CREATE TABLE IF NOT EXISTS absensi (
    id INTEGER PRIMARY KEY,
    mahasiswa_id INTEGER NOT NULL REFERENCES mahasiswa(id) ON DELETE CASCADE,
    sesi_id INTEGER NOT NULL REFERENCES sesi(id) ON DELETE CASCADE,
    perangkat_id INTEGER NOT NULL REFERENCES perangkat(id),
    waktu TEXT NOT NULL,
    UNIQUE (mahasiswa_id, sesi_id)
  );

  CREATE TABLE IF NOT EXISTS admin (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS login_limit (
    ip TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL,
    blocked_until INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS web_session (
    token_hash TEXT PRIMARY KEY,
    expires INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS pendaftaran_kartu (
    perangkat_id INTEGER PRIMARY KEY REFERENCES perangkat(id) ON DELETE CASCADE,
    mahasiswa_id INTEGER NOT NULL REFERENCES mahasiswa(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  );
`);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (columns.some((entry) => entry.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

ensureColumn('pendaftaran_kartu', 'uid_sebelumnya', "TEXT NOT NULL DEFAULT ''");
ensureColumn('mahasiswa', 'no_hp', "TEXT NOT NULL DEFAULT ''");
ensureColumn('sesi', 'matakuliah_id', 'INTEGER');
ensureColumn('sesi', 'tanggal', "TEXT NOT NULL DEFAULT ''");

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS satu_sesi_per_matakuliah_tanggal
    ON sesi (matakuliah_id, tanggal) WHERE matakuliah_id IS NOT NULL;
`);

export function initializeAdmin() {
  const username = env('ADMIN_USER', '');
  const password = env('ADMIN_PASSWORD', '');
  if (!username || !password) {
    throw new Error('ADMIN_USER dan ADMIN_PASSWORD wajib diisi');
  }
  const existing = db.prepare('SELECT id FROM admin WHERE username = ?').get(username);
  if (existing) return;
  db.prepare('INSERT INTO admin (username, password_hash) VALUES (?, ?)').run(
    username,
    bcrypt.hashSync(password, 10),
  );
}

export function transaction(work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const statements = {
  deviceByKey: db.prepare('SELECT id, nama FROM perangkat WHERE api_key = ?'),
  studentByUid: db.prepare('SELECT id, nim, nama, no_hp AS noHp FROM mahasiswa WHERE uid_kartu = ?'),
  studentById: db.prepare('SELECT id, nim, nama, uid_kartu AS uid, no_hp AS noHp FROM mahasiswa WHERE id = ?'),
  studentByNim: db.prepare('SELECT id, uid_kartu AS uid, no_hp AS noHp FROM mahasiswa WHERE nim = ?'),
  students: db.prepare('SELECT id, nim, nama, uid_kartu AS uid, no_hp AS noHp FROM mahasiswa ORDER BY nim'),
  devices: db.prepare('SELECT id, nama FROM perangkat ORDER BY nama'),
  deviceById: db.prepare('SELECT id, nama FROM perangkat WHERE id = ?'),

  // Jadwal mingguan: 1 = Senin ... 7 = Minggu. Jam dalam WIB (UTC+7).
  matakuliah: db.prepare(
    `SELECT id, kode, nama, hari, jam_mulai AS jamMulai, jam_selesai AS jamSelesai, aktif
     FROM matakuliah ORDER BY hari, jam_mulai, kode`,
  ),
  matakuliahById: db.prepare(
    `SELECT id, kode, nama, hari, jam_mulai AS jamMulai, jam_selesai AS jamSelesai, aktif
     FROM matakuliah WHERE id = ?`,
  ),
  activeCourses: db.prepare(
    `SELECT id, kode, nama, jam_mulai AS jamMulai, jam_selesai AS jamSelesai
     FROM matakuliah
     WHERE aktif = 1 AND hari = ? AND jam_mulai <= ? AND jam_selesai > ?
     ORDER BY jam_mulai ASC, id ASC`,
  ),
  upsertMatakuliah: db.prepare(
    `INSERT INTO matakuliah (id, kode, nama, hari, jam_mulai, jam_selesai, aktif)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       kode = excluded.kode, nama = excluded.nama, hari = excluded.hari,
       jam_mulai = excluded.jam_mulai, jam_selesai = excluded.jam_selesai,
       aktif = excluded.aktif`,
  ),
  deleteMatakuliah: db.prepare('DELETE FROM matakuliah WHERE id = ?'),
  clearMatakuliahRef: db.prepare('UPDATE sesi SET matakuliah_id = NULL WHERE matakuliah_id = ?'),
  sessionForCourse: db.prepare(
    'SELECT id FROM sesi WHERE matakuliah_id = ? AND tanggal = ?',
  ),
  insertCourseSession: db.prepare(
    `INSERT INTO sesi (nama, mulai, selesai, matakuliah_id, tanggal)
     VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
  ),

  insertAbsensi: db.prepare(
    'INSERT INTO absensi (mahasiswa_id, sesi_id, perangkat_id, waktu) VALUES (?, ?, ?, ?)',
  ),
  enrollmentForDevice: db.prepare(
    `SELECT p.mahasiswa_id AS studentId, p.expires, p.uid_sebelumnya AS previousUid,
            m.nim AS nim, m.nama AS nama, m.uid_kartu AS uid
     FROM pendaftaran_kartu p JOIN mahasiswa m ON m.id = p.mahasiswa_id
     WHERE p.perangkat_id = ?`,
  ),
  enrollmentDetails: db.prepare(
    `SELECT p.expires, m.nama AS studentName, d.nama AS deviceName
     FROM pendaftaran_kartu p
     JOIN mahasiswa m ON m.id = p.mahasiswa_id
     JOIN perangkat d ON d.id = p.perangkat_id
     WHERE p.perangkat_id = ?`,
  ),
  enrollmentActiveForDevice: db.prepare(
    `SELECT m.nama AS nama FROM pendaftaran_kartu p
     JOIN mahasiswa m ON m.id = p.mahasiswa_id
     WHERE p.perangkat_id = ? AND p.expires > ?`,
  ),
  upsertEnrollment: db.prepare(
    `INSERT INTO pendaftaran_kartu (perangkat_id, mahasiswa_id, expires, uid_sebelumnya)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(perangkat_id) DO UPDATE SET
       mahasiswa_id = excluded.mahasiswa_id,
       uid_sebelumnya = excluded.uid_sebelumnya,
       expires = excluded.expires`,
  ),
  deleteEnrollment: db.prepare('DELETE FROM pendaftaran_kartu WHERE perangkat_id = ?'),
  finishEnrollment: db.prepare('UPDATE pendaftaran_kartu SET expires = 0 WHERE perangkat_id = ?'),
  updateStudentUid: db.prepare('UPDATE mahasiswa SET uid_kartu = ? WHERE id = ?'),
  upsertStudent: db.prepare(
    `INSERT INTO mahasiswa (nim, nama, uid_kartu, no_hp) VALUES (?, ?, ?, ?)
     ON CONFLICT(nim) DO UPDATE SET
       nama = excluded.nama, uid_kartu = excluded.uid_kartu, no_hp = excluded.no_hp`,
  ),
  updateStudent: db.prepare(
    `UPDATE mahasiswa SET nim = ?, nama = ?, uid_kartu = ?, no_hp = ? WHERE id = ?`,
  ),
  deleteStudent: db.prepare('DELETE FROM mahasiswa WHERE id = ?'),
  reportByCourse: db.prepare(
    `SELECT a.id, a.waktu AS time, m.id AS mahasiswaId, m.nim, m.nama AS name,
            s.id AS sesiId, s.nama AS session, p.id AS perangkatId, p.nama AS device
     FROM absensi a
     JOIN mahasiswa m ON m.id = a.mahasiswa_id
     JOIN sesi s ON s.id = a.sesi_id
     JOIN perangkat p ON p.id = a.perangkat_id
     WHERE (? = '' OR s.matakuliah_id = ?)
     ORDER BY a.waktu DESC`,
  ),
  reportBySession: db.prepare(
    `SELECT a.id, a.waktu AS time, m.id AS mahasiswaId, m.nim, m.nama AS name,
            s.id AS sesiId, s.nama AS session, p.id AS perangkatId, p.nama AS device
     FROM absensi a
     JOIN mahasiswa m ON m.id = a.mahasiswa_id
     JOIN sesi s ON s.id = a.sesi_id
     JOIN perangkat p ON p.id = a.perangkat_id
     WHERE a.sesi_id = ?
     ORDER BY a.waktu DESC`,
  ),
  absensiById: db.prepare(
    `SELECT a.id, a.waktu AS time, a.mahasiswa_id AS mahasiswaId,
            a.sesi_id AS sesiId, a.perangkat_id AS perangkatId
     FROM absensi a WHERE a.id = ?`,
  ),
  absensiDuplicate: db.prepare(
    'SELECT id FROM absensi WHERE mahasiswa_id = ? AND sesi_id = ? AND id != ?',
  ),
  updateAbsensi: db.prepare(
    'UPDATE absensi SET mahasiswa_id = ?, sesi_id = ?, perangkat_id = ?, waktu = ? WHERE id = ?',
  ),
  deleteAbsensi: db.prepare('DELETE FROM absensi WHERE id = ?'),
  allSessions: db.prepare(
    `SELECT s.id, s.nama, s.tanggal, COALESCE(m.kode, '') AS kode
     FROM sesi s LEFT JOIN matakuliah m ON m.id = s.matakuliah_id
     ORDER BY s.id DESC`,
  ),
  sessionById: db.prepare('SELECT id, nama FROM sesi WHERE id = ?'),
  adminByUsername: db.prepare('SELECT id, password_hash AS passwordHash FROM admin WHERE username = ?'),
  loginLimit: db.prepare('SELECT attempts, blocked_until AS blockedUntil FROM login_limit WHERE ip = ?'),
  upsertLoginLimit: db.prepare(
    `INSERT INTO login_limit (ip, attempts, blocked_until) VALUES (?, ?, ?)
     ON CONFLICT(ip) DO UPDATE SET attempts = excluded.attempts, blocked_until = excluded.blocked_until`,
  ),
  clearLoginLimit: db.prepare('DELETE FROM login_limit WHERE ip = ?'),
  insertWebSession: db.prepare('INSERT INTO web_session (token_hash, expires) VALUES (?, ?)'),
  webSessionByHash: db.prepare('SELECT expires FROM web_session WHERE token_hash = ?'),
  deleteWebSession: db.prepare('DELETE FROM web_session WHERE token_hash = ?'),
  activeEnrollmentName: db.prepare(
    `SELECT m.nama AS nama, p.perangkat_id AS perangkatId FROM pendaftaran_kartu p
     JOIN mahasiswa m ON m.id = p.mahasiswa_id
     WHERE p.expires > ? LIMIT 1`,
  ),
  attendanceToday: db.prepare(
    'SELECT COUNT(*) AS total FROM absensi a JOIN sesi s ON s.id = a.sesi_id WHERE s.tanggal = ?',
  ),
  countRows: (table) => db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total,
};
