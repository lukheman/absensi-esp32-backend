import './config.js';
import express from 'express';
import { env } from './env.js';
import { closeDb, db, initDb, initializeAdmin, statements, transaction } from './db.js';
import { authenticateDevice, auth, login, loginPage, logout } from './auth.js';
import { notify, setProvider } from './notifier.js';
import {
  renderDeviceRows,
  renderDevices,
  renderHome,
  renderReport,
  renderReportRows,
  renderScheduleRows,
  renderSchedules,
  renderStudentRows,
  renderStudents,
  renderWhatsApp,
} from './views.js';
import {
  sendWhatsApp,
  shouldNotify,
  startWhatsApp,
  stopWhatsApp,
  whatsappEnabled,
  whatsappStatus,
} from './whatsapp.js';
import { activeCourse, ensureCourseSession, nextCourse, wibNow } from './schedule.js';
import {
  csvCell,
  flashRedirect,
  isUniqueError,
  nowRFC3339,
  nowSeconds,
  normalizePhone,
  isValidPhone,
  randomPlaceholderUid,
  randomToken,
} from './utils.js';

const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: '1kb' }));

const wrap = (handler) => (req, res, next) => {
  try {
    const result = handler(req, res, next);
    if (result && typeof result.catch === 'function') result.catch(next);
  } catch (error) {
    next(error);
  }
};

const field = (value) => String(value ?? '').trim();

async function enrollmentData(req) {
  const data = {
    active: false,
    namaMahasiswa: '',
    namaPerangkat: '',
    perangkatId: '',
    expires: 0,
    devices: await statements.devices.all(),
  };
  const perangkatId = field(req.query.perangkat_id);
  if (perangkatId) {
    const row = await statements.enrollmentDetails.get(perangkatId);
    if (row) {
      data.active = true;
      data.expires = row.expires;
      data.namaMahasiswa = row.studentName;
      data.namaPerangkat = row.deviceName;
      data.perangkatId = perangkatId;
    }
  }
  return data;
}

async function startEnrollment(req, res) {
  const perangkatId = field(req.body?.perangkat_id);
  const mahasiswaId = field(req.body?.mahasiswa_id);
  const student = await statements.studentById.get(mahasiswaId);
  if (!student) {
    flashRedirect(req, res, '/mahasiswa', 'danger', 'Mahasiswa tidak ditemukan.');
    return;
  }
  try {
    await statements.upsertEnrollment.run(
      perangkatId,
      mahasiswaId,
      nowSeconds() + 3 * 60,
      student.uid,
    );
  } catch (error) {
    flashRedirect(req, res, '/mahasiswa', 'danger', 'Mahasiswa atau reader tidak sah.');
    return;
  }
  res.redirect(303, `/mahasiswa?aktif=1&perangkat_id=${encodeURIComponent(perangkatId)}`);
  const perangkat = await statements.deviceById.get(perangkatId);
  void notify('pendaftaran_mulai', {
    nama: student.nama,
    perangkat: perangkat?.nama ?? perangkatId,
  });
}

/* ---------- API perangkat ---------- */

app.post(
  '/api/absen',
  wrap(async (req, res) => {
    const device = await authenticateDevice(req);
    if (!device) {
      res.status(401).json({ status: 'gagal', pesan: 'perangkat tidak sah' });
      return;
    }
    const uid = field(req.body?.uid);
    if (!uid) {
      res.status(400).json({ status: 'gagal', pesan: 'UID tidak sah' });
      return;
    }

    const waktu = nowRFC3339();
    const now = wibNow();
    const course = await activeCourse(now);
    if (!course) {
      res.status(409).json({ status: 'gagal', pesan: 'tidak ada jadwal aktif' });
      return;
    }

    const outcome = await transaction(async () => {
      const sesiId = await ensureCourseSession(course, now);
      const student = await statements.studentByUid.get(uid);
      if (!student) return { status: 404, body: { status: 'gagal', pesan: 'kartu tidak dikenal' } };
      try {
        await statements.insertAbsensi.run(student.id, sesiId, device.id, waktu);
      } catch (error) {
        if (isUniqueError(error)) {
          return { status: 409, body: { status: 'gagal', pesan: 'sudah absen' } };
        }
        throw error;
      }
      return { status: 200, body: { status: 'ok', nama: student.nama }, student, course };
    });

    res.status(outcome.status).json(outcome.body);
    if (outcome.status === 200) {
      void notify('absen_berhasil', {
        nama: outcome.student.nama,
        nim: outcome.student.nim,
        matakuliah: `${outcome.course.kode} · ${outcome.course.nama}`,
        perangkat: device.nama,
        noHp: outcome.student.noHp,
        waktu,
      });
    }
  }),
);

app.get(
  '/api/daftar-kartu',
  wrap(async (req, res) => {
    const device = await authenticateDevice(req);
    if (!device) {
      res.status(401).json({ status: 'gagal', pesan: 'perangkat tidak sah' });
      return;
    }
    const pending = await statements.enrollmentActiveForDevice.get(device.id, nowSeconds());
    if (!pending) {
      res.json({ status: 'idle' });
      return;
    }
    res.json({ status: 'waiting', nama: pending.nama });
  }),
);

app.post(
  '/api/daftar-kartu',
  wrap(async (req, res) => {
    const device = await authenticateDevice(req);
    if (!device) {
      res.status(401).json({ status: 'gagal', pesan: 'perangkat tidak sah' });
      return;
    }
    const uid = field(req.body?.uid);
    if (!uid) {
      res.status(400).json({ status: 'gagal', pesan: 'UID tidak sah' });
      return;
    }

    const outcome = await transaction(async () => {
      const pending = await statements.enrollmentForDevice.get(device.id);
      if (!pending || pending.expires <= nowSeconds()) {
        return { status: 409, body: { status: 'gagal', pesan: 'tidak ada pendaftaran aktif' } };
      }
      try {
        await statements.updateStudentUid.run(uid, pending.studentId);
      } catch (error) {
        if (isUniqueError(error)) {
          return { status: 409, body: { status: 'gagal', pesan: 'kartu sudah terdaftar' } };
        }
        throw error;
      }
      // Tandai selesai alih-alih menghapus agar halaman admin bisa membaca status sukses.
      await statements.finishEnrollment.run(device.id);
      return { status: 200, body: { status: 'ok', nama: pending.nama }, pending, uid };
    });

    res.status(outcome.status).json(outcome.body);
    if (outcome.status === 200) {
      void notify('kartu_terdaftar', {
        nama: outcome.pending.nama,
        nim: outcome.pending.nim,
        uid: outcome.uid,
        perangkat: device.nama,
      });
    }
  }),
);

/* ---------- Autentikasi admin ---------- */

app.get('/login', wrap(loginPage));
app.post('/login', wrap(login));
app.post('/logout', auth, wrap(logout));

/* ---------- Dashboard ---------- */

app.get(
  '/',
  auth,
  wrap(async (_req, res) => {
    const now = wibNow();
    const pending = await statements.activeEnrollmentName.get(nowSeconds());
    const today = await statements.attendanceToday.get(now.date);
    res.type('html').send(
      renderHome({
        activeCourse: await activeCourse(now),
        nextCourse: await nextCourse(now),
        hadirHariIni: Number(today.total),
        mahasiswa: await statements.countRows('mahasiswa'),
        perangkat: await statements.countRows('perangkat'),
        matakuliah: await statements.countRows('matakuliah'),
        pendaftaranAktif: Boolean(pending),
        namaPendaftaran: pending?.nama ?? '',
        pendaftaranPerangkatId: pending?.perangkatId ?? '',
        whatsapp: whatsappStatus(),
      }),
    );
  }),
);

/* ---------- WhatsApp ---------- */

app.get(
  '/whatsapp',
  auth,
  wrap((_req, res) => {
    res.type('html').send(renderWhatsApp(whatsappStatus()));
  }),
);

app.get(
  '/whatsapp/status',
  auth,
  wrap((_req, res) => {
    res.json(whatsappStatus());
  }),
);

/* ---------- Mahasiswa ---------- */

function parseStudentBody(body) {
  const nim = field(body?.nim);
  const nama = field(body?.nama);
  const noHp = normalizePhone(body?.no_hp);
  if (!nim || !nama || !isValidPhone(noHp)) {
    return {
      error: 'NIM, nama, dan nomor HP wajib diisi. Nomor HP minimal 8 digit setelah kode 62.',
    };
  }
  return { nim, nama, noHp, uid: field(body?.uid) };
}

async function saveStudentRecord(data, id = '') {
  const existing = id
    ? await statements.studentById.get(id)
    : await statements.studentByNim.get(data.nim);
  const uid = data.uid || existing?.uid || randomPlaceholderUid();
  if (id) {
    await statements.updateStudent.run(data.nim, data.nama, uid, data.noHp, id);
    return statements.studentById.get(id);
  }
  const result = await statements.insertStudent.run(data.nim, data.nama, uid, data.noHp);
  return statements.studentById.get(result.insertId);
}

app.post(
  '/api/mahasiswa',
  auth,
  wrap(async (req, res) => {
    const parsed = parseStudentBody(req.body);
    if (parsed.error) {
      res.status(400).json({ status: 'gagal', pesan: parsed.error });
      return;
    }
    const id = field(req.body?.id);
    if (id && !(await statements.studentById.get(id))) {
      res.status(404).json({ status: 'gagal', pesan: 'Mahasiswa tidak ditemukan.' });
      return;
    }
    if (!id && (await statements.studentByNim.get(parsed.nim))) {
      res.status(409).json({
        status: 'gagal',
        pesan: 'NIM sudah digunakan. Gunakan tombol Ubah untuk memperbarui data.',
      });
      return;
    }
    try {
      const saved = await saveStudentRecord(parsed, id);
      res.json({ status: 'ok', mahasiswa: saved });
    } catch (error) {
      if (isUniqueError(error)) {
        res.status(409).json({
          status: 'gagal',
          pesan: 'NIM atau UID sudah digunakan mahasiswa lain.',
        });
        return;
      }
      throw error;
    }
  }),
);

app.post(
  '/api/mahasiswa/hapus',
  auth,
  wrap(async (req, res) => {
    const id = field(req.body?.id);
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ status: 'gagal', pesan: 'Mahasiswa tidak sah.' });
      return;
    }
    await statements.deleteStudent.run(id);
    res.json({ status: 'ok' });
  }),
);

app.get(
  '/api/mahasiswa/rows',
  auth,
  wrap(async (_req, res) => {
    const enrollment = await enrollmentData({ query: {} });
    const blocked = enrollment.active || enrollment.devices.length === 0;
    const students = await statements.students.all();
    res.json({
      html: renderStudentRows(students, blocked),
      tanpaNomor: students.filter((student) => !student.noHp).length,
    });
  }),
);

app.get(
  '/mahasiswa',
  auth,
  wrap(async (req, res) => {
    res.type('html').send(
      renderStudents(await statements.students.all(), await enrollmentData(req)),
    );
  }),
);

app.post(
  '/mahasiswa',
  auth,
  wrap(async (req, res) => {
    if (field(req.body?._action) === 'delete') {
      await statements.deleteStudent.run(field(req.body?.id));
      flashRedirect(req, res, '/mahasiswa', 'success', 'Mahasiswa dihapus.');
      return;
    }
    if (field(req.body?.mahasiswa_id)) {
      await startEnrollment(req, res);
      return;
    }

    const parsed = parseStudentBody(req.body);
    if (parsed.error) {
      flashRedirect(req, res, '/mahasiswa', 'danger', parsed.error);
      return;
    }
    const isUpdate = field(req.body?._action) === 'update';
    const editId = isUpdate ? field(req.body?.id) : '';
    if (isUpdate && !(await statements.studentById.get(editId))) {
      flashRedirect(req, res, '/mahasiswa', 'danger', 'Mahasiswa tidak ditemukan.');
      return;
    }
    if (!isUpdate && (await statements.studentByNim.get(parsed.nim))) {
      flashRedirect(
        req,
        res,
        '/mahasiswa',
        'danger',
        'NIM sudah digunakan. Gunakan tombol Ubah untuk memperbarui data.',
      );
      return;
    }
    try {
      await saveStudentRecord(parsed, editId);
    } catch (error) {
      if (isUniqueError(error)) {
        flashRedirect(req, res, '/mahasiswa', 'danger', 'NIM atau UID sudah digunakan mahasiswa lain.');
        return;
      }
      throw error;
    }
    flashRedirect(
      req,
      res,
      '/mahasiswa',
      'success',
      isUpdate ? 'Data mahasiswa diperbarui.' : 'Data mahasiswa tersimpan.',
    );
  }),
);

/* ---------- Perangkat reader RFID ---------- */

function parseDeviceBody(body) {
  const nama = field(body?.nama);
  const lokasi = field(body?.lokasi);
  const apiKey = field(body?.api_key);
  if (!nama || nama.length > 255) {
    return { error: 'Nama reader wajib diisi (maksimal 255 karakter).' };
  }
  if (lokasi.length > 255) {
    return { error: 'Lokasi reader maksimal 255 karakter.' };
  }
  if (apiKey.length > 128) {
    return { error: 'API key maksimal 128 karakter.' };
  }
  return { nama, lokasi, apiKey };
}

async function saveDeviceRecord(data, existing = null) {
  const apiKey = data.apiKey || existing?.apiKey || randomToken();
  if (existing) {
    await statements.updateDevice.run(data.nama, data.lokasi, apiKey, existing.id);
    return statements.deviceDetailById.get(existing.id);
  }
  const result = await statements.insertDevice.run(data.nama, data.lokasi, apiKey);
  return statements.deviceDetailById.get(result.insertId);
}

app.get(
  '/perangkat',
  auth,
  wrap(async (_req, res) => {
    res.type('html').send(renderDevices(await statements.allDevices.all()));
  }),
);

app.get(
  '/api/perangkat/rows',
  auth,
  wrap(async (_req, res) => {
    res.json({ html: renderDeviceRows(await statements.allDevices.all()) });
  }),
);

app.post(
  '/api/perangkat',
  auth,
  wrap(async (req, res) => {
    const parsed = parseDeviceBody(req.body);
    if (parsed.error) {
      res.status(400).json({ status: 'gagal', pesan: parsed.error });
      return;
    }
    const id = field(req.body?.id);
    let existing = null;
    if (id) {
      if (!/^\d+$/.test(id)) {
        res.status(400).json({ status: 'gagal', pesan: 'Reader tidak sah.' });
        return;
      }
      existing = await statements.deviceDetailById.get(id);
      if (!existing) {
        res.status(404).json({ status: 'gagal', pesan: 'Reader tidak ditemukan.' });
        return;
      }
    }
    try {
      const saved = await saveDeviceRecord(parsed, existing);
      res.json({ status: 'ok', perangkat: saved });
    } catch (error) {
      if (isUniqueError(error)) {
        res.status(409).json({
          status: 'gagal',
          pesan: 'API key sudah digunakan oleh reader lain.',
        });
        return;
      }
      throw error;
    }
  }),
);

app.post(
  '/api/perangkat/hapus',
  auth,
  wrap(async (req, res) => {
    const id = field(req.body?.id);
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ status: 'gagal', pesan: 'Reader tidak sah.' });
      return;
    }
    if (!(await statements.deviceDetailById.get(id))) {
      res.status(404).json({ status: 'gagal', pesan: 'Reader tidak ditemukan.' });
      return;
    }
    const used = await statements.deviceAttendanceCount.get(id);
    if (Number(used?.total ?? 0) > 0) {
      res.status(409).json({
        status: 'gagal',
        pesan: 'Reader tidak dapat dihapus karena sudah tercatat pada riwayat absensi.',
      });
      return;
    }
    try {
      await statements.deleteDevice.run(id);
    } catch (error) {
      if (error?.code === 'ER_ROW_IS_REFERENCED_2' || error?.errno === 1451) {
        res.status(409).json({
          status: 'gagal',
          pesan: 'Reader tidak dapat dihapus karena sudah tercatat pada riwayat absensi.',
        });
        return;
      }
      throw error;
    }
    res.json({ status: 'ok' });
  }),
);

/* ---------- Jadwal matakuliah ---------- */

function parseMatakuliahBody(body) {
  const data = {
    kode: field(body?.kode).toUpperCase(),
    nama: field(body?.nama),
    hari: Number(body?.hari),
    jamMulai: field(body?.jam_mulai),
    jamSelesai: field(body?.jam_selesai),
    aktif: body?.aktif === '1' || body?.aktif === true || body?.aktif === 'on' ? 1 : 0,
  };
  const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (
    !data.kode ||
    !data.nama ||
    !Number.isInteger(data.hari) ||
    data.hari < 1 ||
    data.hari > 7 ||
    !validTime(data.jamMulai) ||
    !validTime(data.jamSelesai) ||
    data.jamSelesai <= data.jamMulai
  ) {
    return {
      error: 'Data jadwal tidak sah. Periksa kode, hari, dan jam (selesai harus setelah mulai).',
    };
  }
  return data;
}

async function saveMatakuliah(data, id = '') {
  if (id) {
    await statements.updateMatakuliah.run(
      data.kode,
      data.nama,
      data.hari,
      data.jamMulai,
      data.jamSelesai,
      data.aktif,
      id,
    );
    return statements.matakuliahById.get(id);
  }
  const result = await statements.insertMatakuliah.run(
    data.kode,
    data.nama,
    data.hari,
    data.jamMulai,
    data.jamSelesai,
    data.aktif,
  );
  return statements.matakuliahById.get(result.insertId);
}

async function deleteMatakuliah(id) {
  const target = await statements.matakuliahById.get(id);
  if (!target) return null;
  // Riwayat kehadiran tetap tersimpan lewat baris sesi yang sudah ada.
  await transaction(async () => {
    await statements.clearMatakuliahRef.run(id);
    await statements.deleteMatakuliah.run(id);
  });
  return target;
}

app.get(
  '/matakuliah',
  auth,
  wrap(async (_req, res) => {
    res.type('html').send(renderSchedules({ items: await statements.matakuliah.all() }));
  }),
);

app.get(
  '/api/matakuliah/rows',
  auth,
  wrap(async (_req, res) => {
    res.json({ html: renderScheduleRows(await statements.matakuliah.all()) });
  }),
);

app.post(
  '/api/matakuliah',
  auth,
  wrap(async (req, res) => {
    const parsed = parseMatakuliahBody(req.body);
    if (parsed.error) {
      res.status(400).json({ status: 'gagal', pesan: parsed.error });
      return;
    }
    const id = field(req.body?.id);
    if (id && !(await statements.matakuliahById.get(id))) {
      res.status(404).json({ status: 'gagal', pesan: 'Jadwal tidak ditemukan.' });
      return;
    }
    try {
      const saved = await saveMatakuliah(parsed, id);
      res.json({ status: 'ok', matakuliah: saved });
      void notify('jadwal_diubah', {
        aksi: id ? 'diubah' : 'ditambahkan',
        nama: `${saved.kode} · ${saved.nama}`,
      });
    } catch (error) {
      if (isUniqueError(error)) {
        res.status(409).json({ status: 'gagal', pesan: 'Kode matakuliah sudah digunakan.' });
        return;
      }
      throw error;
    }
  }),
);

app.post(
  '/api/matakuliah/hapus',
  auth,
  wrap(async (req, res) => {
    const id = field(req.body?.id);
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ status: 'gagal', pesan: 'Jadwal tidak sah.' });
      return;
    }
    const target = await deleteMatakuliah(id);
    if (!target) {
      res.status(404).json({ status: 'gagal', pesan: 'Jadwal tidak ditemukan.' });
      return;
    }
    res.json({ status: 'ok' });
    void notify('jadwal_diubah', {
      aksi: 'dihapus',
      nama: `${target.kode} · ${target.nama}`,
    });
  }),
);

app.post(
  '/matakuliah',
  auth,
  wrap(async (req, res) => {
    const id = field(req.body?.id);
    if (field(req.body?._action) === 'delete') {
      const target = await deleteMatakuliah(id);
      flashRedirect(req, res, '/matakuliah', 'success', 'Jadwal dihapus.');
      void notify('jadwal_diubah', {
        aksi: 'dihapus',
        nama: target ? `${target.kode} · ${target.nama}` : '',
      });
      return;
    }

    const parsed = parseMatakuliahBody(req.body);
    if (parsed.error) {
      flashRedirect(req, res, '/matakuliah', 'danger', parsed.error);
      return;
    }
    try {
      await saveMatakuliah(parsed, id);
    } catch (error) {
      if (isUniqueError(error)) {
        flashRedirect(req, res, '/matakuliah', 'danger', 'Kode matakuliah sudah digunakan.');
        return;
      }
      throw error;
    }
    flashRedirect(req, res, '/matakuliah', 'success', 'Jadwal tersimpan.');
    void notify('jadwal_diubah', {
      aksi: id ? 'diubah' : 'ditambahkan',
      nama: `${parsed.kode} · ${parsed.nama}`,
    });
  }),
);

/* ---------- Rekap & CRUD riwayat absen ---------- */

async function reportFilter(req) {
  const sesiId = field(req.query.sesi);
  const matakuliahId = field(req.query.matakuliah);
  const filterBy = sesiId ? 'sesi' : 'matakuliah';
  const selected = filterBy === 'sesi' ? sesiId : matakuliahId;
  let rows;
  if (filterBy === 'sesi') {
    rows = /^\d+$/.test(sesiId) ? await statements.reportBySession.all(sesiId) : [];
  } else if (!matakuliahId) {
    rows = await statements.reportAll.all();
  } else {
    rows = /^\d+$/.test(matakuliahId) ? await statements.reportByCourse.all(matakuliahId) : [];
  }
  return { rows, filterBy, selected };
}

app.get(
  '/api/absensi/rows',
  auth,
  wrap(async (req, res) => {
    const { rows, filterBy, selected } = await reportFilter(req);
    res.json({
      html: renderReportRows(rows),
      jumlah: rows.length,
      filterBy,
      selected,
    });
  }),
);

app.get(
  '/api/absensi/options',
  auth,
  wrap(async (_req, res) => {
    const [students, sessions, devices] = await Promise.all([
      statements.students.all(),
      statements.allSessions.all(),
      statements.devices.all(),
    ]);
    res.json({
      mahasiswa: students.map((item) => ({
        id: item.id,
        label: `${item.nim} — ${item.nama}`,
      })),
      sesi: sessions.map((item) => ({
        id: item.id,
        label: `${item.kode ? `${item.kode} · ` : ''}${item.nama}${item.tanggal ? ` (${item.tanggal})` : ''}`,
      })),
      perangkat: devices.map((item) => ({
        id: item.id,
        label: item.nama,
      })),
    });
  }),
);

app.post(
  '/api/absensi/update',
  auth,
  wrap(async (req, res) => {
    const id = field(req.body?.id);
    const record = /^\d+$/.test(id) ? await statements.absensiById.get(id) : null;
    if (!record) {
      res.status(404).json({ status: 'gagal', pesan: 'Riwayat absen tidak ditemukan.' });
      return;
    }
    const mahasiswaId = field(req.body?.mahasiswa_id);
    const sesiId = field(req.body?.sesi_id);
    const perangkatId = field(req.body?.perangkat_id);
    const waktu = field(req.body?.waktu);
    if (
      !/^\d+$/.test(mahasiswaId) ||
      !/^\d+$/.test(sesiId) ||
      !/^\d+$/.test(perangkatId) ||
      Number.isNaN(Date.parse(waktu))
    ) {
      res.status(400).json({ status: 'gagal', pesan: 'Data riwayat tidak sah.' });
      return;
    }
    const [student, session, device] = await Promise.all([
      statements.studentById.get(mahasiswaId),
      statements.sessionById.get(sesiId),
      statements.deviceById.get(perangkatId),
    ]);
    if (!student || !session || !device) {
      res.status(400).json({ status: 'gagal', pesan: 'Data riwayat tidak sah.' });
      return;
    }
    if (await statements.absensiDuplicate.get(mahasiswaId, sesiId, id)) {
      res.status(409).json({
        status: 'gagal',
        pesan: 'Mahasiswa sudah memiliki absensi pada sesi ini.',
      });
      return;
    }
    await statements.updateAbsensi.run(
      mahasiswaId,
      sesiId,
      perangkatId,
      new Date(waktu).toISOString().replace(/\.\d{3}Z$/, 'Z'),
      id,
    );
    res.json({ status: 'ok' });
    void notify('absensi_diubah', { id, nama: student.nama });
  }),
);

app.post(
  '/api/absensi/hapus',
  auth,
  wrap(async (req, res) => {
    const id = field(req.body?.id);
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ status: 'gagal', pesan: 'Riwayat tidak sah.' });
      return;
    }
    if (!(await statements.absensiById.get(id))) {
      res.status(404).json({ status: 'gagal', pesan: 'Riwayat absen tidak ditemukan.' });
      return;
    }
    await statements.deleteAbsensi.run(id);
    res.json({ status: 'ok' });
    void notify('absensi_dihapus', { id });
  }),
);

app.get(
  '/rekap',
  auth,
  wrap(async (req, res) => {
    const { rows, filterBy, selected } = await reportFilter(req);

    if (field(req.query.csv) === '1') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="rekap-absensi.csv"');
      const lines = [['waktu', 'nim', 'nama', 'matakuliah', 'perangkat'].map(csvCell).join(',')];
      for (const row of rows) {
        lines.push([row.time, row.nim, row.name, row.session, row.device].map(csvCell).join(','));
      }
      res.send(`${lines.join('\r\n')}\r\n`);
      return;
    }

    res.type('html').send(
      renderReport({
        records: rows,
        matakuliah: await statements.matakuliah.all(),
        selected,
        filterBy,
      }),
    );
  }),
);

/* ---------- Pendaftaran kartu ---------- */

// URL lama tetap bekerja, tetapi dialihkan ke halaman gabungan.
app.get('/pendaftaran', auth, (req, res) => {
  const mark = req.url.indexOf('?');
  res.redirect(303, `/mahasiswa${mark >= 0 ? req.url.slice(mark) : ''}`);
});

app.post('/pendaftaran', auth, wrap(startEnrollment));

app.get(
  '/pendaftaran/status',
  auth,
  wrap(async (req, res) => {
    const perangkatId = field(req.query.perangkat_id);
    if (!/^\d+$/.test(perangkatId)) {
      res.status(400).json({ status: 'gagal', pesan: 'perangkat tidak sah' });
      return;
    }

    const row = await statements.enrollmentForDevice.get(perangkatId);
    if (!row) {
      res.json({ status: 'idle' });
      return;
    }

    let sisa = row.expires - nowSeconds();
    if (sisa < 0) sisa = 0;
    if (row.uid !== row.previousUid) {
      res.json({ status: 'success', nama: row.nama, uid: row.uid, sisa });
      return;
    }
    if (row.expires <= nowSeconds()) {
      await statements.deleteEnrollment.run(perangkatId);
      res.json({ status: 'expired', nama: row.nama, sisa: 0 });
      return;
    }
    res.json({ status: 'waiting', nama: row.nama, sisa });
  }),
);

app.post(
  '/pendaftaran/batal',
  auth,
  wrap(async (req, res) => {
    const perangkatId = field(req.body?.perangkat_id);
    if (!/^\d+$/.test(perangkatId)) {
      flashRedirect(req, res, '/mahasiswa', 'danger', 'Reader tidak sah.');
      return;
    }
    await statements.deleteEnrollment.run(perangkatId);
    flashRedirect(req, res, '/mahasiswa', 'success', 'Pendaftaran dibatalkan.');
    const perangkat = await statements.deviceById.get(perangkatId);
    void notify('pendaftaran_dibatalkan', {
      perangkat: perangkat?.nama ?? perangkatId,
    });
  }),
);

app.use((error, _req, res, next) => {
  console.error(error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).type('text').send('database error');
});

await initDb();
await initializeAdmin();

if (whatsappEnabled()) {
  setProvider({
    async send(event, payload, message) {
      if (!shouldNotify(event)) return;
      if (event === 'absen_berhasil') {
        if (!payload.noHp) {
          console.warn('[notifier] absen tanpa nomor HP mahasiswa; notifikasi dilewati');
          return;
        }
        await sendWhatsApp(message, payload.noHp);
        return;
      }
      await sendWhatsApp(message);
    },
  });
  void startWhatsApp();
}

const address = env('ADDR', ':8080');
const separator = address.lastIndexOf(':');
const host = separator > 0 ? address.slice(0, separator) : undefined;
const port = Number(address.slice(separator + 1)) || 8080;
const onListening = () => console.log(`listening on ${address}`);
if (host) app.listen(port, host, onListening);
else app.listen(port, onListening);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    stopWhatsApp();
    void closeDb().finally(() => process.exit(0));
  });
}

export { db };
