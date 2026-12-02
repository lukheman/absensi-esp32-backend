import './config.js';
import express from 'express';
import { env } from './env.js';
import { db, initializeAdmin, statements, transaction } from './db.js';
import { authenticateDevice, auth, login, loginPage, logout } from './auth.js';
import { notify, setProvider } from './notifier.js';
import {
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

function enrollmentData(req) {
  const data = {
    active: false,
    namaMahasiswa: '',
    namaPerangkat: '',
    perangkatId: '',
    expires: 0,
    devices: statements.devices.all(),
  };
  const perangkatId = field(req.query.perangkat_id);
  if (perangkatId) {
    const row = statements.enrollmentDetails.get(perangkatId);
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

function startEnrollment(req, res) {
  const perangkatId = field(req.body?.perangkat_id);
  const mahasiswaId = field(req.body?.mahasiswa_id);
  const student = statements.studentById.get(mahasiswaId);
  if (!student) {
    flashRedirect(req, res, '/mahasiswa', 'danger', 'Mahasiswa tidak ditemukan.');
    return;
  }
  try {
    statements.upsertEnrollment.run(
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
  const perangkat = db.prepare('SELECT nama FROM perangkat WHERE id = ?').get(perangkatId);
  void notify('pendaftaran_mulai', {
    nama: student.nama,
    perangkat: perangkat?.nama ?? perangkatId,
  });
}

/* ---------- API perangkat ---------- */

app.post(
  '/api/absen',
  wrap((req, res) => {
    const device = authenticateDevice(req);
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
    const course = activeCourse(now);
    if (!course) {
      res.status(409).json({ status: 'gagal', pesan: 'tidak ada jadwal aktif' });
      return;
    }

    const outcome = transaction(() => {
      const sesiId = ensureCourseSession(course, now);
      const student = statements.studentByUid.get(uid);
      if (!student) return { status: 404, body: { status: 'gagal', pesan: 'kartu tidak dikenal' } };
      try {
        statements.insertAbsensi.run(student.id, sesiId, device.id, waktu);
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
  wrap((req, res) => {
    const device = authenticateDevice(req);
    if (!device) {
      res.status(401).json({ status: 'gagal', pesan: 'perangkat tidak sah' });
      return;
    }
    const pending = statements.enrollmentActiveForDevice.get(device.id, nowSeconds());
    if (!pending) {
      res.json({ status: 'idle' });
      return;
    }
    res.json({ status: 'waiting', nama: pending.nama });
  }),
);

app.post(
  '/api/daftar-kartu',
  wrap((req, res) => {
    const device = authenticateDevice(req);
    if (!device) {
      res.status(401).json({ status: 'gagal', pesan: 'perangkat tidak sah' });
      return;
    }
    const uid = field(req.body?.uid);
    if (!uid) {
      res.status(400).json({ status: 'gagal', pesan: 'UID tidak sah' });
      return;
    }

    const outcome = transaction(() => {
      const pending = statements.enrollmentForDevice.get(device.id);
      if (!pending || pending.expires <= nowSeconds()) {
        return { status: 409, body: { status: 'gagal', pesan: 'tidak ada pendaftaran aktif' } };
      }
      try {
        statements.updateStudentUid.run(uid, pending.studentId);
      } catch (error) {
        if (isUniqueError(error)) {
          return { status: 409, body: { status: 'gagal', pesan: 'kartu sudah terdaftar' } };
        }
        throw error;
      }
      // Tandai selesai alih-alih menghapus agar halaman admin bisa membaca status sukses.
      statements.finishEnrollment.run(device.id);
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
  wrap((_req, res) => {
    const now = wibNow();
    const pending = statements.activeEnrollmentName.get(nowSeconds());
    res.type('html').send(
      renderHome({
        activeCourse: activeCourse(now),
        nextCourse: nextCourse(now),
        hadirHariIni: statements.attendanceToday.get(now.date).total,
        mahasiswa: statements.countRows('mahasiswa'),
        perangkat: statements.countRows('perangkat'),
        matakuliah: statements.countRows('matakuliah'),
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

function saveStudentRecord(data, id = '') {
  const existing = id ? statements.studentById.get(id) : statements.studentByNim.get(data.nim);
  const uid = data.uid || existing?.uid || randomPlaceholderUid();
  if (id) statements.updateStudent.run(data.nim, data.nama, uid, data.noHp, id);
  else statements.upsertStudent.run(data.nim, data.nama, uid, data.noHp);
  const savedId = id || statements.studentByNim.get(data.nim).id;
  return statements.studentById.get(savedId);
}

app.post(
  '/api/mahasiswa',
  auth,
  wrap((req, res) => {
    const parsed = parseStudentBody(req.body);
    if (parsed.error) {
      res.status(400).json({ status: 'gagal', pesan: parsed.error });
      return;
    }
    const id = field(req.body?.id);
    if (id && !statements.studentById.get(id)) {
      res.status(404).json({ status: 'gagal', pesan: 'Mahasiswa tidak ditemukan.' });
      return;
    }
    if (!id && statements.studentByNim.get(parsed.nim)) {
      res.status(409).json({
        status: 'gagal',
        pesan: 'NIM sudah digunakan. Gunakan tombol Ubah untuk memperbarui data.',
      });
      return;
    }
    try {
      const saved = saveStudentRecord(parsed, id);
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
  wrap((req, res) => {
    const id = field(req.body?.id);
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ status: 'gagal', pesan: 'Mahasiswa tidak sah.' });
      return;
    }
    statements.deleteStudent.run(id);
    res.json({ status: 'ok' });
  }),
);

app.get(
  '/api/mahasiswa/rows',
  auth,
  wrap((_req, res) => {
    const enrollment = enrollmentData({ query: {} });
    const blocked = enrollment.active || enrollment.devices.length === 0;
    const students = statements.students.all();
    res.json({
      html: renderStudentRows(students, blocked),
      tanpaNomor: students.filter((student) => !student.noHp).length,
    });
  }),
);

app.get(
  '/mahasiswa',
  auth,
  wrap((req, res) => {
    res.type('html').send(renderStudents(statements.students.all(), enrollmentData(req)));
  }),
);

app.post(
  '/mahasiswa',
  auth,
  wrap((req, res) => {
    if (field(req.body?._action) === 'delete') {
      statements.deleteStudent.run(field(req.body?.id));
      flashRedirect(req, res, '/mahasiswa', 'success', 'Mahasiswa dihapus.');
      return;
    }
    if (field(req.body?.mahasiswa_id)) {
      startEnrollment(req, res);
      return;
    }

    const parsed = parseStudentBody(req.body);
    if (parsed.error) {
      flashRedirect(req, res, '/mahasiswa', 'danger', parsed.error);
      return;
    }
    const isUpdate = field(req.body?._action) === 'update';
    const editId = isUpdate ? field(req.body?.id) : '';
    if (isUpdate && !statements.studentById.get(editId)) {
      flashRedirect(req, res, '/mahasiswa', 'danger', 'Mahasiswa tidak ditemukan.');
      return;
    }
    if (!isUpdate && statements.studentByNim.get(parsed.nim)) {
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
      saveStudentRecord(parsed, editId);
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

function saveMatakuliah(data, id = '') {
  statements.upsertMatakuliah.run(
    id || null,
    data.kode,
    data.nama,
    data.hari,
    data.jamMulai,
    data.jamSelesai,
    data.aktif,
  );
  return statements.matakuliahById.get(id || statements.matakuliah.all().find((item) => item.kode === data.kode).id);
}

function deleteMatakuliah(id) {
  const target = statements.matakuliahById.get(id);
  if (!target) return null;
  // Riwayat kehadiran tetap tersimpan lewat baris sesi yang sudah ada.
  statements.clearMatakuliahRef.run(id);
  statements.deleteMatakuliah.run(id);
  return target;
}

app.get(
  '/matakuliah',
  auth,
  wrap((_req, res) => {
    res.type('html').send(renderSchedules({ items: statements.matakuliah.all() }));
  }),
);

app.get(
  '/api/matakuliah/rows',
  auth,
  wrap((_req, res) => {
    res.json({ html: renderScheduleRows(statements.matakuliah.all()) });
  }),
);

app.post(
  '/api/matakuliah',
  auth,
  wrap((req, res) => {
    const parsed = parseMatakuliahBody(req.body);
    if (parsed.error) {
      res.status(400).json({ status: 'gagal', pesan: parsed.error });
      return;
    }
    const id = field(req.body?.id);
    if (id && !statements.matakuliahById.get(id)) {
      res.status(404).json({ status: 'gagal', pesan: 'Jadwal tidak ditemukan.' });
      return;
    }
    try {
      const saved = saveMatakuliah(parsed, id);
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
  wrap((req, res) => {
    const id = field(req.body?.id);
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ status: 'gagal', pesan: 'Jadwal tidak sah.' });
      return;
    }
    const target = deleteMatakuliah(id);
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
  wrap((req, res) => {
    const id = field(req.body?.id);
    if (field(req.body?._action) === 'delete') {
      const target = deleteMatakuliah(id);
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
      saveMatakuliah(parsed, id);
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

function reportFilter(req) {
  const sesiId = field(req.query.sesi);
  const matakuliahId = field(req.query.matakuliah);
  const filterBy = sesiId ? 'sesi' : 'matakuliah';
  const selected = filterBy === 'sesi' ? sesiId : matakuliahId;
  const rows =
    filterBy === 'sesi'
      ? statements.reportBySession.all(sesiId)
      : statements.reportByCourse.all(matakuliahId, matakuliahId);
  return { rows, filterBy, selected };
}

app.get(
  '/api/absensi/rows',
  auth,
  wrap((req, res) => {
    const { rows, filterBy, selected } = reportFilter(req);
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
  wrap((_req, res) => {
    res.json({
      mahasiswa: statements.students.all().map((item) => ({
        id: item.id,
        label: `${item.nim} — ${item.nama}`,
      })),
      sesi: statements.allSessions.all().map((item) => ({
        id: item.id,
        label: `${item.kode ? `${item.kode} · ` : ''}${item.nama}${item.tanggal ? ` (${item.tanggal})` : ''}`,
      })),
      perangkat: statements.devices.all().map((item) => ({
        id: item.id,
        label: item.nama,
      })),
    });
  }),
);

app.post(
  '/api/absensi/update',
  auth,
  wrap((req, res) => {
    const id = field(req.body?.id);
    const record = /^\d+$/.test(id) ? statements.absensiById.get(id) : null;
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
      Number.isNaN(Date.parse(waktu)) ||
      !statements.studentById.get(mahasiswaId) ||
      !statements.sessionById.get(sesiId) ||
      !statements.deviceById.get(perangkatId)
    ) {
      res.status(400).json({ status: 'gagal', pesan: 'Data riwayat tidak sah.' });
      return;
    }
    if (statements.absensiDuplicate.get(mahasiswaId, sesiId, id)) {
      res.status(409).json({
        status: 'gagal',
        pesan: 'Mahasiswa sudah memiliki absensi pada sesi ini.',
      });
      return;
    }
    statements.updateAbsensi.run(
      mahasiswaId,
      sesiId,
      perangkatId,
      new Date(waktu).toISOString().replace(/\.\d{3}Z$/, 'Z'),
      id,
    );
    res.json({ status: 'ok' });
    void notify('absensi_diubah', { id, nama: statements.studentById.get(mahasiswaId).nama });
  }),
);

app.post(
  '/api/absensi/hapus',
  auth,
  wrap((req, res) => {
    const id = field(req.body?.id);
    if (!/^\d+$/.test(id)) {
      res.status(400).json({ status: 'gagal', pesan: 'Riwayat tidak sah.' });
      return;
    }
    if (!statements.absensiById.get(id)) {
      res.status(404).json({ status: 'gagal', pesan: 'Riwayat absen tidak ditemukan.' });
      return;
    }
    statements.deleteAbsensi.run(id);
    res.json({ status: 'ok' });
    void notify('absensi_dihapus', { id });
  }),
);

app.get(
  '/rekap',
  auth,
  wrap((req, res) => {
    const { rows, filterBy, selected } = reportFilter(req);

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
        matakuliah: statements.matakuliah.all(),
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
  wrap((req, res) => {
    const perangkatId = field(req.query.perangkat_id);
    if (!/^\d+$/.test(perangkatId)) {
      res.status(400).json({ status: 'gagal', pesan: 'perangkat tidak sah' });
      return;
    }

    const row = statements.enrollmentForDevice.get(perangkatId);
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
      statements.deleteEnrollment.run(perangkatId);
      res.json({ status: 'expired', nama: row.nama, sisa: 0 });
      return;
    }
    res.json({ status: 'waiting', nama: row.nama, sisa });
  }),
);

app.post(
  '/pendaftaran/batal',
  auth,
  wrap((req, res) => {
    const perangkatId = field(req.body?.perangkat_id);
    if (!/^\d+$/.test(perangkatId)) {
      flashRedirect(req, res, '/mahasiswa', 'danger', 'Reader tidak sah.');
      return;
    }
    statements.deleteEnrollment.run(perangkatId);
    flashRedirect(req, res, '/mahasiswa', 'success', 'Pendaftaran dibatalkan.');
    const perangkat = db
      .prepare('SELECT nama FROM perangkat WHERE id = ?')
      .get(perangkatId);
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

initializeAdmin();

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
    process.exit(0);
  });
}

// DatabaseSync ditutup otomatis saat proses berhenti; ekspor ini memudahkan pengetesan.
export { db };
