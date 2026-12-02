# Backend absensi RFID (Node.js)

Backend panel admin dan API untuk absensi RFID. Ditulis dengan **Express**, **bcryptjs**, dan **MySQL** (`mysql2`).

## Persiapan

Butuh **Node.js 22.5+**, npm, dan server **MySQL / MariaDB**.

```sh
cp .env.example .env
# Edit .env: set ADMIN_USER, ADMIN_PASSWORD kuat, dan kredensial MySQL (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME).
npm install
npm start
```

Untuk pengembangan: `npm run dev` (auto-restart saat file berubah).

Variabel environment:

| Variabel | Default | Keterangan |
|---|---|---|
| `ADMIN_USER` | - | Username admin (wajib) |
| `ADMIN_PASSWORD` | - | Password admin (wajib) |
| `ADDR` | `:8080` | Alamat listen |
| `DB_HOST` | `localhost` | Host server MySQL |
| `DB_PORT` | `3306` | Port server MySQL |
| `DB_USER` | `root` | Username MySQL |
| `DB_PASSWORD` | `` | Password MySQL |
| `DB_NAME` | `absensi` | Nama database MySQL |
| `COOKIE_SECURE` | `true` | Set `false` hanya untuk HTTP lokal; produksi wajib TLS di nginx |

`.env` dimuat tanpa menimpa environment yang sudah tersedia. Database (jika user memiliki hak `CREATE DATABASE`) dan tabel dibuat otomatis saat start; akun admin hanya dibuat saat pertama kali. Jika punya data lama di `absensi.db`, jalankan `node scripts/migrate-sqlite-to-mysql.js` untuk memindahkan data ke MySQL.

## Jadwal matakuliah dan absensi otomatis

Buka **Jadwal** (`/matakuliah`) untuk mengatur matakuliah. Tiap jadwal berlaku untuk **semua mahasiswa** dan terdiri dari:

- **Kode** unik, **nama**, **hari** (Senin–Minggu, berulang tiap minggu), **jam mulai** dan **jam selesai** dalam WIB, serta status aktif/nonaktif.
- Jam selesai harus setelah jam mulai. Matakuliah dapat dinonaktifkan sementara tanpa dihapus.

Saat kartu ditap, backend mencari matakuliah aktif pada hari dan jam WIB sekarang. Jika ada, kehadiran mahasiswa langsung dicatat untuk matakuliah itu; jika tidak, reader mendapat pesan **"tidak ada jadwal aktif"**. Tidak perlu lagi membuka sesi manual.

- Satu baris `sesi` otomatis dibuat per **(matakuliah, tanggal)** sebagai wadah kehadiran, sehingga tap ulang pada hari yang sama ditolak sebagai **"sudah absen"**.
- Jika beberapa matakuliah aktif bersamaan, sistem memakai yang **jam mulainya paling awal**.
- Menghapus jadwal tidak menghapus riwayat kehadiran; baris `sesi` tetap ada dengan referensi matakuliah dikosongkan.
- Dashboard menampilkan kelas yang sedang aktif, jadwal berikutnya, dan jumlah hadir hari ini. Rekap bisa difilter per matakuliah.

## Alur pendaftaran kartu

1. Buat mahasiswa di halaman **Mahasiswa & Kartu**; **nomor HP/WhatsApp wajib diisi**, kolom UID kartu boleh dikosongkan.
2. Daftarkan reader melalui halaman **Reader RFID** (`/perangkat`) atau langsung ke tabel `perangkat` dengan API key unik yang sama dengan `DEVICE_API_KEY` di firmware ESP32.
3. Login admin, buka **Mahasiswa & Kartu**, pilih reader, lalu klik tombol **Daftar kartu** pada baris mahasiswa yang bersangkutan. Data mahasiswa dan pendaftaran kartu berada di satu halaman yang sama.
4. Halaman menampilkan hitung mundur 3 menit dan status langsung (`Menunggu tap` → `Kartu berhasil didaftarkan`), serta tombol **Batalkan pendaftaran**.
5. Tap kartu pada reader pilihan. Firmware polling `/api/daftar-kartu` dan mengirim UID ke backend.
6. UID unik tersimpan pada mahasiswa. UID yang sudah dipakai mahasiswa lain ditolak. Kartu lama akan diganti bila mahasiswa tersebut didaftarkan ulang.

Reader harus online dan API key firmware harus cocok dengan baris perangkat terpilih. Dalam mode pendaftaran, tap tidak dicatat sebagai absensi.

## API

```sh
curl -i -H 'X-Device-Key: API_KEY' -H 'Content-Type: application/json' \
  -d '{"uid":"04A1B2C3"}' http://localhost:8080/api/absen
```

- `POST /api/absen` — catat kehadiran otomatis ke matakuliah yang sedang aktif.
- `GET /api/daftar-kartu` — cek mode pairing perangkat (`idle` / `waiting`).
- `POST /api/daftar-kartu` — ikat UID ke mahasiswa saat pairing aktif.

Halaman admin: `/`, `/mahasiswa` (tambah, **Ubah**, hapus mahasiswa + daftar kartu), `/perangkat` (tambah, **Ubah**, hapus reader RFID + generate/salin API key), `/matakuliah`, `/whatsapp`, `/rekap`. Navigasi ada di **sidebar kiri**; notifikasi memakai **SweetAlert2 toast** (tanpa alert statis di dalam halaman). URL lama `/pendaftaran` otomatis dialihkan ke `/mahasiswa`.

Tambah dan Ubah mahasiswa memakai **modal**; tombol **+ Tambah mahasiswa** dan **Ubah** membuka form tanpa pindah halaman. Simpan/hapus memakai `fetch` ke API JSON, lalu baris tabel diperbarui langsung (SPA) tanpa me-reload halaman.

Endpoint JSON terkait: `POST /api/mahasiswa`, `POST /api/mahasiswa/hapus`, `GET /api/mahasiswa/rows`.

CRUD reader RFID juga memakai modal + SPA: `GET /api/perangkat/rows`, `POST /api/perangkat`, `POST /api/perangkat/hapus`.

CRUD jadwal matakuliah juga memakai modal + SPA: `GET /api/matakuliah/rows`, `POST /api/matakuliah`, `POST /api/matakuliah/hapus`.
Rekap CSV: `/rekap?csv=1` atau `/rekap?csv=1&matakuliah=<id>`.

Riwayat absen di halaman **Rekap** bisa **diubah** dan **dihapus** lewat modal tanpa reload halaman (SPA). Tombol Ubah memuat daftar mahasiswa, sesi, reader, dan waktu (WIB); perubahan yang membuat duplikat mahasiswa + sesi ditolak. Endpoint: `GET /api/absensi/rows`, `GET /api/absensi/options`, `POST /api/absensi/update`, `POST /api/absensi/hapus`.

Waktu disimpan UTC RFC3339; ditampilkan dalam WIB di panel admin.

## Notifikasi WhatsApp (Baileys)

Notifikasi dikirim memakai **Baileys** — koneksi WhatsApp Web langsung lewat WebSocket, tanpa Chrome/Puppeteer, jadi jauh lebih ringan daripada `whatsapp-web.js`.

> Catatan instal: `libsignal` yang dipakai Baileys diunduh dari Git. Jika npm menolak dengan `EALLOWGIT`, jalankan:
> ```sh
> npm install --allow-git=all
> ```

### Aktivasi

Tambahkan/ubah `.env`, lalu restart server:

```env
WA_ENABLED=true
WA_NOTIFY_NUMBER=6281234567890
WA_EVENTS=absen_berhasil
WA_SESSION_DIR=wa_session
```

- `WA_NOTIFY_NUMBER` — penerima untuk **event selain absen** (misalnya notifikasi ke admin). Bisa beberapa, dipisah koma. Format `08...` otomatis dinormalisasi ke `62...`.
- Notifikasi **absen** dikirim ke nomor HP mahasiswa yang bersangkutan (kolom `no_hp`, wajib diisi di halaman **Mahasiswa & Kartu**). Jika nomor mahasiswa kosong pada data lama, pesan dilewati dan halaman mahasiswa menampilkan peringatan jumlah mahasiswa yang belum punya nomor.
- `WA_EVENTS` — daftar event yang dikirim, dipisah koma. Default hanya `absen_berhasil`.
- `WA_SESSION_DIR` — folder kredensial WhatsApp (jangan di-commit; sudah masuk `.gitignore`).

Saat pertama kali berjalan, buka halaman **WhatsApp** (`/whatsapp`) atau lihat terminal: akan muncul QR. Pindai dengan WhatsApp → **Perangkat tertaut** → **Tautkan perangkat**. Sesi tersimpan sehingga tidak perlu scan ulang kecuali logout. Koneksi dipulihkan otomatis bila terputus.

### Isi pesan absen

Setiap tap yang berhasil menghasilkan pesan seperti:

```
✅ *Absen tercatat*
Nama: Budi
NIM: 20240001
Matakuliah: IF101 · Algoritma
Reader: Reader A
Waktu: 30 Nov 2026, 07:15 WIB
```

Event lain yang bisa diaktifkan lewat `WA_EVENTS`:

| Event | Dipicu saat |
|---|---|
| `absen_berhasil` | tap absensi diterima |
| `kartu_terdaftar` | UID berhasil disimpan |
| `pendaftaran_mulai` | admin memulai pairing |
| `pendaftaran_dibatalkan` | admin membatalkan pairing |
| `jadwal_diubah` | jadwal matakuliah ditambahkan/diubah/dihapus |

Semua pengiriman bersifat fire-and-forget: kegagalan WhatsApp **tidak** mengganggu pencatatan absensi. Saat koneksi belum siap, pesan masuk antrean (maksimal 50, lengkap dengan nomor tujuannya) dan dikirim begitu terhubung. Status koneksi, jumlah pesan terkirim/gagal, dan QR bisa dipantau di `/whatsapp`.

Kolom `no_hp` ditambahkan otomatis ke tabel `mahasiswa` saat server pertama kali berjalan dengan versi ini. Nilai disimpan ternormalisasi sebagai `62...`.

Untuk memakai provider lain, modul `src/notifier.js` tetap menyediakan `setProvider({ send(event, payload, message) })`; `src/whatsapp.js` adalah implementasi provider Baileys-nya.
