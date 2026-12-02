import { statements } from './db.js';

// 1 = Senin ... 7 = Minggu. Semua jam jadwal dalam WIB (UTC+7).
export const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

const pad = (value) => String(value).padStart(2, '0');

export function wibNow() {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const jsDay = shifted.getUTCDay();
  return {
    hari: jsDay === 0 ? 7 : jsDay,
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
    date: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`,
  };
}

// Ubah jam WIB pada tanggal tertentu menjadi RFC3339 UTC.
export function wibToUTC(dateString, timeString) {
  const [year, month, day] = dateString.split('-').map(Number);
  const [hours, minutes] = timeString.split(':').map(Number);
  const utc = Date.UTC(year, month - 1, day, hours, minutes) - 7 * 60 * 60 * 1000;
  return new Date(utc).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export async function activeCourse(now = wibNow()) {
  return (await statements.activeCourses.get(now.hari, now.time, now.time)) ?? null;
}

export async function nextCourse(now = wibNow()) {
  let best = null;
  for (const course of await statements.matakuliah.all()) {
    if (course.aktif !== 1) continue;
    let delta = (course.hari - now.hari + 7) % 7;
    if (delta === 0 && course.jamMulai <= now.time) delta = 7;

    const [year, month, day] = now.date.split('-').map(Number);
    const target = new Date(Date.UTC(year, month - 1, day + delta));
    const [hours, minutes] = course.jamMulai.split(':').map(Number);
    target.setUTCHours(hours, minutes, 0, 0);

    if (!best || target.getTime() < best.target.getTime()) {
      best = { course, target };
    }
  }
  return best;
}

// Satu baris sesi per (matakuliah, tanggal) dipakai sebagai bucket kehadiran.
export async function ensureCourseSession(course, now = wibNow()) {
  const existing = await statements.sessionForCourse.get(course.id, now.date);
  if (existing) return existing.id;

  await statements.insertCourseSession.run(
    `${course.kode} · ${course.nama}`,
    wibToUTC(now.date, course.jamMulai),
    wibToUTC(now.date, course.jamSelesai),
    course.id,
    now.date,
  );
  const row = await statements.sessionForCourse.get(course.id, now.date);
  return row.id;
}
