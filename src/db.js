import './config.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { env } from './env.js';

const dbConfig = {
  host: env('DB_HOST', 'localhost'),
  port: Number(env('DB_PORT', '3306')) || 3306,
  user: env('DB_USER', 'root'),
  password: env('DB_PASSWORD', ''),
  database: env('DB_NAME', 'absensi'),
  waitForConnections: true,
  connectionLimit: 10,
};

export const pool = mysql.createPool(dbConfig);

const txStorage = new AsyncLocalStorage();
const executor = () => txStorage.getStore() ?? pool;

function prepare(sql) {
  return {
    async get(...params) {
      const [rows] = await executor().execute(sql, params);
      return rows[0];
    },
    async all(...params) {
      const [rows] = await executor().execute(sql, params);
      return rows;
    },
    async run(...params) {
      const [result] = await executor().execute(sql, params);
      return result;
    },
  };
}

export const db = {
  prepare,
  query: (...args) => executor().query(...args),
};

async function ensureDatabase() {
  const conn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
  });
  try {
    const safeName = dbConfig.database.replace(/`/g, '``');
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${safeName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await conn.end();
  }
}

async function ensureColumn(table, column, definition) {
  const [columns] = await pool.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
  if (columns.length > 0) return;
  await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN ${column} ${definition}`);
}

export async function initDb() {
  try {
    await pool.query('SELECT 1');
  } catch (error) {
    if (error?.code === 'ER_BAD_DB_ERROR' || error?.errno === 1049) {
      await ensureDatabase();
    } else {
      throw error;
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mahasiswa (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nim VARCHAR(64) NOT NULL UNIQUE,
      nama VARCHAR(255) NOT NULL,
      uid_kartu VARCHAR(128) NOT NULL UNIQUE,
      no_hp VARCHAR(32) NOT NULL DEFAULT ''
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS perangkat (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(255) NOT NULL,
      lokasi VARCHAR(255) NOT NULL DEFAULT '',
      api_key VARCHAR(128) NOT NULL UNIQUE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS matakuliah (
      id INT AUTO_INCREMENT PRIMARY KEY,
      kode VARCHAR(64) NOT NULL UNIQUE,
      nama VARCHAR(255) NOT NULL,
      hari TINYINT NOT NULL,
      jam_mulai VARCHAR(10) NOT NULL,
      jam_selesai VARCHAR(10) NOT NULL,
      aktif TINYINT(1) NOT NULL DEFAULT 1,
      CHECK (hari BETWEEN 1 AND 7)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sesi (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(255) NOT NULL,
      mulai VARCHAR(32) NOT NULL,
      selesai VARCHAR(32) NULL,
      matakuliah_id INT NULL,
      tanggal VARCHAR(10) NOT NULL DEFAULT '',
      UNIQUE KEY satu_sesi_per_matakuliah_tanggal (matakuliah_id, tanggal)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS absensi (
      id INT AUTO_INCREMENT PRIMARY KEY,
      mahasiswa_id INT NOT NULL,
      sesi_id INT NOT NULL,
      perangkat_id INT NOT NULL,
      waktu VARCHAR(32) NOT NULL,
      UNIQUE KEY uniq_mahasiswa_sesi (mahasiswa_id, sesi_id),
      CONSTRAINT fk_absensi_mahasiswa FOREIGN KEY (mahasiswa_id) REFERENCES mahasiswa(id) ON DELETE CASCADE,
      CONSTRAINT fk_absensi_sesi FOREIGN KEY (sesi_id) REFERENCES sesi(id) ON DELETE CASCADE,
      CONSTRAINT fk_absensi_perangkat FOREIGN KEY (perangkat_id) REFERENCES perangkat(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(128) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS login_limit (
      ip VARCHAR(64) PRIMARY KEY,
      attempts INT NOT NULL,
      blocked_until BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS web_session (
      token_hash VARCHAR(128) PRIMARY KEY,
      expires BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pendaftaran_kartu (
      perangkat_id INT PRIMARY KEY,
      mahasiswa_id INT NOT NULL,
      expires BIGINT NOT NULL,
      uid_sebelumnya VARCHAR(128) NOT NULL DEFAULT '',
      CONSTRAINT fk_pendaftaran_perangkat FOREIGN KEY (perangkat_id) REFERENCES perangkat(id) ON DELETE CASCADE,
      CONSTRAINT fk_pendaftaran_mahasiswa FOREIGN KEY (mahasiswa_id) REFERENCES mahasiswa(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumn('pendaftaran_kartu', 'uid_sebelumnya', "VARCHAR(128) NOT NULL DEFAULT ''");
  await ensureColumn('mahasiswa', 'no_hp', "VARCHAR(32) NOT NULL DEFAULT ''");
  await ensureColumn('sesi', 'matakuliah_id', 'INT NULL');
  await ensureColumn('sesi', 'tanggal', "VARCHAR(10) NOT NULL DEFAULT ''");
}

export async function initializeAdmin() {
  const username = env('ADMIN_USER', '');
  const password = env('ADMIN_PASSWORD', '');
  if (!username || !password) {
    throw new Error('ADMIN_USER dan ADMIN_PASSWORD wajib diisi');
  }
  const existing = await prepare('SELECT id FROM admin WHERE username = ?').get(username);
  if (existing) return;
  await prepare('INSERT INTO admin (username, password_hash) VALUES (?, ?)').run(
    username,
    bcrypt.hashSync(password, 10),
  );
}

export async function transaction(work) {
  if (txStorage.getStore()) return work();
  const conn = await pool.getConnection();
  await conn.beginTransaction();
  try {
    const result = await txStorage.run(conn, work);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function closeDb() {
  await pool.end();
}

export const statements = {
  deviceByKey: prepare('SELECT id, nama FROM perangkat WHERE api_key = ?'),
  studentByUid: prepare('SELECT id, nim, nama, no_hp AS noHp FROM mahasiswa WHERE uid_kartu = ?'),
  studentById: prepare('SELECT id, nim, nama, uid_kartu AS uid, no_hp AS noHp FROM mahasiswa WHERE id = ?'),
  studentByNim: prepare('SELECT id, uid_kartu AS uid, no_hp AS noHp FROM mahasiswa WHERE nim = ?'),
  students: prepare('SELECT id, nim, nama, uid_kartu AS uid, no_hp AS noHp FROM mahasiswa ORDER BY nim'),
  devices: prepare('SELECT id, nama FROM perangkat ORDER BY nama'),
  deviceById: prepare('SELECT id, nama FROM perangkat WHERE id = ?'),
  allDevices: prepare('SELECT id, nama, lokasi, api_key AS apiKey FROM perangkat ORDER BY nama, id'),
  deviceDetailById: prepare('SELECT id, nama, lokasi, api_key AS apiKey FROM perangkat WHERE id = ?'),
  insertDevice: prepare('INSERT INTO perangkat (nama, lokasi, api_key) VALUES (?, ?, ?)'),
  updateDevice: prepare('UPDATE perangkat SET nama = ?, lokasi = ?, api_key = ? WHERE id = ?'),
  deleteDevice: prepare('DELETE FROM perangkat WHERE id = ?'),
  deviceAttendanceCount: prepare('SELECT COUNT(*) AS total FROM absensi WHERE perangkat_id = ?'),

  // Jadwal mingguan: 1 = Senin ... 7 = Minggu. Jam dalam WIB (UTC+7).
  matakuliah: prepare(
    `SELECT id, kode, nama, hari, jam_mulai AS jamMulai, jam_selesai AS jamSelesai, aktif
     FROM matakuliah ORDER BY hari, jam_mulai, kode`,
  ),
  matakuliahById: prepare(
    `SELECT id, kode, nama, hari, jam_mulai AS jamMulai, jam_selesai AS jamSelesai, aktif
     FROM matakuliah WHERE id = ?`,
  ),
  activeCourses: prepare(
    `SELECT id, kode, nama, jam_mulai AS jamMulai, jam_selesai AS jamSelesai
     FROM matakuliah
     WHERE aktif = 1 AND hari = ? AND jam_mulai <= ? AND jam_selesai > ?
     ORDER BY jam_mulai ASC, id ASC`,
  ),
  insertMatakuliah: prepare(
    `INSERT INTO matakuliah (kode, nama, hari, jam_mulai, jam_selesai, aktif)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ),
  updateMatakuliah: prepare(
    `UPDATE matakuliah
     SET kode = ?, nama = ?, hari = ?, jam_mulai = ?, jam_selesai = ?, aktif = ?
     WHERE id = ?`,
  ),
  deleteMatakuliah: prepare('DELETE FROM matakuliah WHERE id = ?'),
  clearMatakuliahRef: prepare('UPDATE sesi SET matakuliah_id = NULL WHERE matakuliah_id = ?'),
  sessionForCourse: prepare(
    'SELECT id FROM sesi WHERE matakuliah_id = ? AND tanggal = ?',
  ),
  insertCourseSession: prepare(
    `INSERT IGNORE INTO sesi (nama, mulai, selesai, matakuliah_id, tanggal)
     VALUES (?, ?, ?, ?, ?)`,
  ),

  insertAbsensi: prepare(
    'INSERT INTO absensi (mahasiswa_id, sesi_id, perangkat_id, waktu) VALUES (?, ?, ?, ?)',
  ),
  enrollmentForDevice: prepare(
    `SELECT p.mahasiswa_id AS studentId, p.expires, p.uid_sebelumnya AS previousUid,
            m.nim AS nim, m.nama AS nama, m.uid_kartu AS uid
     FROM pendaftaran_kartu p JOIN mahasiswa m ON m.id = p.mahasiswa_id
     WHERE p.perangkat_id = ?`,
  ),
  enrollmentDetails: prepare(
    `SELECT p.expires, m.nama AS studentName, d.nama AS deviceName
     FROM pendaftaran_kartu p
     JOIN mahasiswa m ON m.id = p.mahasiswa_id
     JOIN perangkat d ON d.id = p.perangkat_id
     WHERE p.perangkat_id = ?`,
  ),
  enrollmentActiveForDevice: prepare(
    `SELECT m.nama AS nama FROM pendaftaran_kartu p
     JOIN mahasiswa m ON m.id = p.mahasiswa_id
     WHERE p.perangkat_id = ? AND p.expires > ?`,
  ),
  upsertEnrollment: prepare(
    `INSERT INTO pendaftaran_kartu (perangkat_id, mahasiswa_id, expires, uid_sebelumnya)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       mahasiswa_id = VALUES(mahasiswa_id),
       uid_sebelumnya = VALUES(uid_sebelumnya),
       expires = VALUES(expires)`,
  ),
  deleteEnrollment: prepare('DELETE FROM pendaftaran_kartu WHERE perangkat_id = ?'),
  finishEnrollment: prepare('UPDATE pendaftaran_kartu SET expires = 0 WHERE perangkat_id = ?'),
  updateStudentUid: prepare('UPDATE mahasiswa SET uid_kartu = ? WHERE id = ?'),
  insertStudent: prepare(
    'INSERT INTO mahasiswa (nim, nama, uid_kartu, no_hp) VALUES (?, ?, ?, ?)',
  ),
  updateStudent: prepare(
    `UPDATE mahasiswa SET nim = ?, nama = ?, uid_kartu = ?, no_hp = ? WHERE id = ?`,
  ),
  deleteStudent: prepare('DELETE FROM mahasiswa WHERE id = ?'),
  reportAll: prepare(
    `SELECT a.id, a.waktu AS time, m.id AS mahasiswaId, m.nim, m.nama AS name,
            s.id AS sesiId, s.nama AS session, p.id AS perangkatId, p.nama AS device
     FROM absensi a
     JOIN mahasiswa m ON m.id = a.mahasiswa_id
     JOIN sesi s ON s.id = a.sesi_id
     JOIN perangkat p ON p.id = a.perangkat_id
     ORDER BY a.waktu DESC`,
  ),
  reportByCourse: prepare(
    `SELECT a.id, a.waktu AS time, m.id AS mahasiswaId, m.nim, m.nama AS name,
            s.id AS sesiId, s.nama AS session, p.id AS perangkatId, p.nama AS device
     FROM absensi a
     JOIN mahasiswa m ON m.id = a.mahasiswa_id
     JOIN sesi s ON s.id = a.sesi_id
     JOIN perangkat p ON p.id = a.perangkat_id
     WHERE s.matakuliah_id = ?
     ORDER BY a.waktu DESC`,
  ),
  reportBySession: prepare(
    `SELECT a.id, a.waktu AS time, m.id AS mahasiswaId, m.nim, m.nama AS name,
            s.id AS sesiId, s.nama AS session, p.id AS perangkatId, p.nama AS device
     FROM absensi a
     JOIN mahasiswa m ON m.id = a.mahasiswa_id
     JOIN sesi s ON s.id = a.sesi_id
     JOIN perangkat p ON p.id = a.perangkat_id
     WHERE a.sesi_id = ?
     ORDER BY a.waktu DESC`,
  ),
  absensiById: prepare(
    `SELECT a.id, a.waktu AS time, a.mahasiswa_id AS mahasiswaId,
            a.sesi_id AS sesiId, a.perangkat_id AS perangkatId
     FROM absensi a WHERE a.id = ?`,
  ),
  absensiDuplicate: prepare(
    'SELECT id FROM absensi WHERE mahasiswa_id = ? AND sesi_id = ? AND id != ?',
  ),
  updateAbsensi: prepare(
    'UPDATE absensi SET mahasiswa_id = ?, sesi_id = ?, perangkat_id = ?, waktu = ? WHERE id = ?',
  ),
  deleteAbsensi: prepare('DELETE FROM absensi WHERE id = ?'),
  allSessions: prepare(
    `SELECT s.id, s.nama, s.tanggal, COALESCE(m.kode, '') AS kode
     FROM sesi s LEFT JOIN matakuliah m ON m.id = s.matakuliah_id
     ORDER BY s.id DESC`,
  ),
  sessionById: prepare('SELECT id, nama FROM sesi WHERE id = ?'),
  adminByUsername: prepare('SELECT id, password_hash AS passwordHash FROM admin WHERE username = ?'),
  loginLimit: prepare('SELECT attempts, blocked_until AS blockedUntil FROM login_limit WHERE ip = ?'),
  upsertLoginLimit: prepare(
    `INSERT INTO login_limit (ip, attempts, blocked_until) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE attempts = VALUES(attempts), blocked_until = VALUES(blocked_until)`,
  ),
  clearLoginLimit: prepare('DELETE FROM login_limit WHERE ip = ?'),
  insertWebSession: prepare('INSERT INTO web_session (token_hash, expires) VALUES (?, ?)'),
  webSessionByHash: prepare('SELECT expires FROM web_session WHERE token_hash = ?'),
  deleteWebSession: prepare('DELETE FROM web_session WHERE token_hash = ?'),
  activeEnrollmentName: prepare(
    `SELECT m.nama AS nama, p.perangkat_id AS perangkatId FROM pendaftaran_kartu p
     JOIN mahasiswa m ON m.id = p.mahasiswa_id
     WHERE p.expires > ? LIMIT 1`,
  ),
  attendanceToday: prepare(
    'SELECT COUNT(*) AS total FROM absensi a JOIN sesi s ON s.id = a.sesi_id WHERE s.tanggal = ?',
  ),
  countRows: async (table) => {
    const allowed = new Set(['mahasiswa', 'perangkat', 'matakuliah', 'sesi', 'absensi']);
    if (!allowed.has(table)) throw new Error(`Tabel tidak sah: ${table}`);
    const row = await prepare(`SELECT COUNT(*) AS total FROM ${table}`).get();
    return Number(row.total);
  },
};
