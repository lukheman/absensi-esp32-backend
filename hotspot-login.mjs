import { createHash } from "node:crypto";

const BASE = process.env.HOTSPOT_URL ?? "http://rcl.hotspot.net";
const USERNAME = process.argv[2];
const PASSWORD = process.argv[3] ?? USERNAME; // mode voucher: password = kode voucher

if (!USERNAME) {
  console.error("Pemakaian: node hotspot-login.mjs <kode-voucher | username> [password]");
  process.exit(1);
}

// Ubah string seperti '\313' atau '\035\000\375...' menjadi Buffer byte
const octalToBuf = (s) =>
  Buffer.from([...s.matchAll(/\\(\d{3})/g)].map((m) => parseInt(m[1], 8)));

async function login() {
  // 1. Ambil halaman login
  const page = await (await fetch(`${BASE}/login`)).text();

  // Sudah login? (halaman status)
  if (/log\s?out|uptime/i.test(page) && !/hexMD5/.test(page)) {
    console.log("Sepertinya sudah login.");
    return;
  }

  // 2. Ambil chap-id & chap-challenge
  const m = page.match(
    /hexMD5\('((?:\\\d{3})+)'\s*\+\s*document\.login\.password\.value\s*\+\s*'((?:\\\d{3})+)'\)/
  );

  let passwordField;
  if (m) {
    const chapId = octalToBuf(m[1]);
    const challenge = octalToBuf(m[2]);
    // 3. MD5(chap-id + password + chap-challenge)
    passwordField = createHash("md5")
      .update(Buffer.concat([chapId, Buffer.from(PASSWORD, "latin1"), challenge]))
      .digest("hex");
  } else {
    // Router tidak memakai CHAP (mode PAP): password dikirim apa adanya
    passwordField = PASSWORD;
  }

  // 4. Kirim login
  const res = await fetch(`${BASE}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      username: USERNAME,
      password: passwordField,
      dst: "",
      popup: "true",
    }),
  });
  const html = await res.text();

  if (/invalid|salah|failed|error/i.test(html) && !/log\s?out/i.test(html)) {
    console.error("Login gagal (kode/password salah, voucher habis, atau sudah dipakai perangkat lain).");
    process.exit(2);
  }

  // 5. Cek koneksi internet sebenarnya
  const check = await fetch("http://connectivitycheck.gstatic.com/generate_204", {
    redirect: "manual",
  }).catch(() => null);

  console.log(check?.status === 204 ? "Terhubung ke internet ✅" : "Login terkirim, tapi internet belum terdeteksi.");
}

login().catch((e) => {
  console.error("Error:", e.message);
  process.exit(1);
});
