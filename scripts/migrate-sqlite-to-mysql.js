import '../src/config.js';
import { DatabaseSync } from 'node:sqlite';
import { closeDb, db, initDb, transaction } from '../src/db.js';
import { env } from '../src/env.js';

const sqlitePath = env('SQLITE_PATH', 'absensi.db');
const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });

await initDb();

function tableExists(name) {
  return Boolean(
    sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
  );
}

async function copyTable(table, columns) {
  if (!tableExists(table)) return 0;
  const rows = sqlite.prepare(`SELECT ${columns.join(', ')} FROM ${table}`).all();
  if (rows.length === 0) return 0;

  const placeholders = columns.map(() => '?').join(', ');
  const sql = `INSERT IGNORE INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;

  const stmt = db.prepare(sql);
  for (const row of rows) {
    const values = columns.map((col) => row[col] ?? null);
    await stmt.run(...values);
  }
  return rows.length;
}

const tables = [
  ['mahasiswa', ['id', 'nim', 'nama', 'uid_kartu', 'no_hp']],
  ['perangkat', ['id', 'nama', 'lokasi', 'api_key']],
  ['matakuliah', ['id', 'kode', 'nama', 'hari', 'jam_mulai', 'jam_selesai', 'aktif']],
  ['sesi', ['id', 'nama', 'mulai', 'selesai', 'matakuliah_id', 'tanggal']],
  ['absensi', ['id', 'mahasiswa_id', 'sesi_id', 'perangkat_id', 'waktu']],
  ['admin', ['id', 'username', 'password_hash']],
  ['login_limit', ['ip', 'attempts', 'blocked_until']],
  ['web_session', ['token_hash', 'expires']],
  ['pendaftaran_kartu', ['perangkat_id', 'mahasiswa_id', 'expires', 'uid_sebelumnya']],
];

try {
  await transaction(async () => {
    for (const [table, columns] of tables) {
      const count = await copyTable(table, columns);
      console.log(`${table}: ${count} baris diproses`);
    }
  });
  console.log('Migrasi SQLite -> MySQL selesai.');
} finally {
  sqlite.close();
  await closeDb();
}
