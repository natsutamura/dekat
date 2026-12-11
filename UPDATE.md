# Dekat — Changelog & catatan developer

Dokumen ini untuk riwayat versi, status milestone, dan catatan build/test.
Panduan pengguna ada di [README.md](README.md).

## Status pengembangan

- **Desktop (M0–M4): selesai** — app Tauri v2, chat & grup, kelola anggota grup
  (admin = pembuat grup), kirim file dengan resume, panggilan suara 1:1 & grup (mesh),
  indikator bicara, pilih mikrofon, nama + foto profil, TLS 1.3 dengan autentikasi Ed25519,
  pairing QR, autostart, update langsung dari GitHub, installer Windows/Linux.
- **Android**: belum dibangun.
- **Code signing**: belum (butuh sertifikat).

## Changelog

### v0.4.2

- **Kunci aplikasi PIN** — Pengaturan → **Keamanan**: PIN 4–6 angka disimpan sebagai hash +
  salt (`crates/core/src/pin.rs`), layar kunci solid mengikuti tema, terkunci lagi setelah
  idle, dan terbuka begitu angka terakhir diketik tanpa menekan Enter.
- **Lupa PIN?** — layar kunci menjelaskan PIN tidak bisa dipulihkan, dengan tombol ke folder
  data Dekat dan cara mencopot app lewat Pengaturan Windows → Aplikasi.
- **Teruskan pesan** — Forward dari menu pesan ke thread mana pun (DM → grup, grup → DM,
  grup → grup), untuk teks, gambar, dan file, dengan label "Diteruskan".
- **Pin chat & arsip** — chat tersemat naik ke urutan teratas dengan ikon pushpin satu warna,
  chat diarsipkan pindah ke seksi "Diarsipkan"; keduanya tahan restart.
- **Status "Mendengarkan ..."** — header chat dan panel info user menampilkan lagu yang
  diputar di PC pemilik akun (Windows Media Session) beserta foto albumnya.
- **Kontak offline tetap dikenal** — nama dan foto terakhir tetap tampil, avatarnya abu-abu.
- **Autostart tersembunyi di tray** — saat Windows menyalakan Dekat, window tidak dibuka.
- Perbaikan: kirim file ke grup benar-benar sampai ke room (tombol **+** maupun drag & drop)
  dan dialog pemilih file tidak terbuka berulang; pesan yang ditarik tidak muncul lagi setelah
  app dijalankan ulang; hapus untuk semua ke kontak offline; avatar grup bulat; gambar di chat
  30% lebih kecil; tombstone pesan dihapus rapi di kedua sisi.

### v0.4.1

- **Layar panggilan masuk penuh** — saat ada panggilan (DM atau grup), Dekat muncul di
  paling atas dengan panel yang memenuhi app: avatar pemanggil, nama, dan tombol
  **Tolak** & **Terima**. Ikon telepon minimalis satu gagang, diputar untuk Tolak.
- **Status "Jangan Ganggu" sunyi** — tanpa popup, toast, atau kedip taskbar; pesan tetap
  masuk dan unread tetap bertambah. Panggilan tetap berdering di app.
- **Notifikasi tidak dobel** — hanya popup Dekat di pojok kanan bawah; toast Windows
  untuk pesan dan panggilan dihapus.
- **Update membuka ulang app** dan panel "Yang baru" tetap seperti v0.4.0.
- Perbaikan: status antrean tetap "Menunggu user online" saat thread dibuka ulang
  (ikon jam menggantikan ⌛), nama pengirim di reply kontras di tema gelap + aksen hitam.

### v0.4.0

- **Hapus untuk semua** — pengirim bisa menghapus pesan di semua perangkat (frame `DeleteMessage`).
  "Hapus untuk saya" tetap ada.
- **Avatar grup** — foto grup bisa diatur di Edit grup dan langsung tampil di peer lain.
- **Chat Indonesia/Inggris** — pilihan bahasa di Pengaturan → Umum; README kini bahasa Inggris.
- **Home screen** — app terbuka di Home (logo, deskripsi, tombol update), `Esc` kembali ke Home.
- **Window lebih kecil saat dibuka** — 820×560 (min 640×420).
- **Sidebar bisa digeser** — tarik tepi kanan sidebar atau atur di Pengaturan → Tampilan.
- **Pengaturan bertab** — Profil, Umum, Tampilan, Tentang; dialog lebih lebar.
- **Antrean chat ke peer offline** — DM ke kontak yang sedang offline tidak lagi gagal: pesan
  disimpan di outbox (`outbox.json`, tahan app ditutup) dan terkirim otomatis begitu peer online.
  Selama menunggu, status pesan "Menunggu user online", berganti "Terkirim" saat ACK masuk.
- **Update langsung membuka ulang app** — setelah installer selesai, Dekat dijalankan lagi otomatis
  (skrip PowerShell menunggu installer selesai dan file exe tidak lagi terkunci), tidak perlu diklik manual.
- **Changelog di dalam app** — panel "Yang baru" muncul sekali di start pertama setelah update (bisa
  ditutup), dan daftar lengkap tiap versi ada di Pengaturan → Tentang, jadi tidak perlu buka GitHub.
  Sumbernya `apps/desktop/ui/changelog.js`.
- **Bubble iMessage** — tangkai membulat lembut di pojok bawah pesan terakhir, kiri dan kanan.
- **Animasi** — pesan masuk, reaction, dan tanda dibaca.
- **Lightbox gambar** — zoom (wheel/tombol/double-click) dan geser (drag).
- **Link clickable** — URL di chat bergaris bawah, membuka browser default, dengan favicon kecil.
- **Zoom gambar ikut zoom chat** — ukuran memakai `em`, bukan px*scale.

Perbaikan bug:
- "sedang mengetik" tidak berkedip lagi dan kini juga tampil di sidebar.
- Pemisah tanggal tampil di atas bubble, hanya tanggal + jam, ukuran ikut zoom.
- Status "Dibaca" hanya pada pesan terakhir, bukan menempel di pesan pertama.
- Transfer file tidak lagi menghasilkan file rusak (chunk dikirim dengan backpressure
  dan file di-`sync_all` sebelum verifikasi SHA-256).
- Picker emoji menempel tepat di atas tombol emoji.
- Aksen gelap di tema gelap tidak lagi membuat ikon menyatu dengan latar.

### v0.3.9

- **Balas pesan** — klik kanan bubble lalu pilih **Balas**; kutipan pesan ikut tampil.
- **Reaksi emoji** — klik kanan pesan untuk membuka baris emoji horizontal. Reaksi
  yang sudah ada tetap tampil di bawah bubble, dan reaksi disusulkan saat peer
  yang tadinya offline kembali online.
- **Sebutan di grup** — ketik `@` untuk memilih anggota; pesan yang menyebut kamu
  ditandai.
- **Auto idle** — status berubah ke Idle saat tidak ada aktivitas, lalu kembali
  Online saat kamu aktif lagi.
- **Panggilan suara lebih jelas** — ikon telepon di header (bukan video), plus popup
  dan notifikasi saat ada panggilan masuk.
- **Status mikrofon diperbaiki** — mengganti/memilih mikrofon tidak lagi mengubah
  status panggilan menjadi “tersambung” saat masih menunggu dijawab.
- **Grup tetap bisa dikirim saat anggota lain offline** — pesan disimpan lokal dan
  dikirim ke anggota yang sedang online.
- **Menu tray Set status** — status aktif sekarang ditandai centang dan ikut berubah
  saat status diganti dari aplikasi.
- **README dirapikan** untuk pengguna umum; catatan developer dipindah ke file ini.

### v0.3.8

- **Thumbnail `.jfif` / `.jpe`** — gambar JPEG dengan ekstensi tersebut sekarang tampil
  inline seperti `.jpg`/`.png`, dan bisa diklik untuk lightbox.
- **Outline drag-n-drop tidak nyangkut** — garis dashed di pinggir chat dibersihkan
  setelah drop, termasuk fallback kalau event `drag-leave` tidak dikirim WebView2.
- **Warna dot status akurat** — online hijau, idle oranye, DND merah, offline abu-abu.
  Peer yang offline tidak lagi menampilkan dot hijau walau status terakhirnya online.
- **Menu tray** — klik kanan icon tray: **Show**, **Set status** (Online / Idle / Do Not
  Disturb), dan **Exit**. Klik kiri tetap memunculkan/memulihkan window.

### v0.3.7

- **Blokir kontak** — klik kanan chat DM → **Blokir kontak** (atau menu ⋯ di header).
  Pesan dari kontak yang diblokir tetap dikirim dan tetap di-ACK, jadi pengirim masih
  melihat **“Terkirim”**, tetapi pesannya tidak disimpan/ditampilkan di perangkat yang
  memblokir. Typing, read receipt, panggilan, dan file dari kontak itu juga ditahan.
  Buka blokir lewat **Pengaturan → Kontak diblokir**.
- **Kontak diblokir disembunyikan** dari daftar “Di jaringan ini” dan dialog chat/grup baru.
  Saat membuka DM yang diblokir, kolom chat dikunci sampai blokirnya dibuka.

### v0.3.6

- **Update in-app benar-benar berfungsi** — field `download_url`/`asset_name` sekarang
  dikirim sebagai `downloadUrl`/`assetName`, sesuai yang dibaca UI. Sebelumnya tombol
  "Unduh & pasang" tidak pernah mendapat URL installer (pesan "aset installer tidak ditemukan").
- **Tombol X Pengaturan** tidak lagi menimpa input saat modal di-scroll.
- **Cek update** memakai halaman rilis GitHub (bukan API), jadi tidak kena 403 rate limit.

### v0.3.5

- **Popup pesan baru** — jendela kecil always-on-top saat app di belakang; klik di mana saja
  untuk membuka percakapan. Tetap tampil walau Focus Assist menekan toast Windows.
- **Notifikasi lebih andal** — notifikasi native dikirim saat jendela tidak fokus/minimized,
  tidak lagi bergantung pada chat yang sedang aktif.
- **Avatar profil diperbaiki** — avatar dari handshake tidak hilang lagi, dan menghapus foto
  ikut terhapus di peer lain.
- **Keamanan** — `from`/`id` setiap frame wajib cocok dengan identitas peer TLS, jadi tidak
  bisa memunculkan kontak atau pesan atas nama orang lain.
- **Hapus percakapan** — klik kanan thread → hapus dari perangkat ini.
- **Pairing manual** tidak menggantung, dan peer dengan koneksi TCP aktif tidak ditandai
  offline saat multicast diblok.
- **Pengaturan** punya tombol tutup ✕; **autostart** otomatis aktif saat install/update.

### v0.3.4

- **Update dari dalam aplikasi** — Pengaturan → **Cek update**. Versi baru diunduh dari
  GitHub Releases dan installernya dijalankan otomatis (Windows), tanpa install ulang manual.
- **Kelola grup** — pembuat grup menjadi admin: ganti nama, tambah/keluarkan anggota, atau
  hapus grup. Anggota lain bisa keluar sendiri. Perubahan langsung disebar ke peer yang online.
- **Zoom-out lebih jauh** — batas zoom turun dari 80% ke **50%**, jadi gambar ikut mengecil
  sekitar 37% saat di-zoom out maksimal.
- **Autostart** — toggle "Jalankan saat login" di Pengaturan (Windows Run / `.desktop` Linux).
  Saat login Dekat mulai tersembunyi di tray (`--tray`), jadi tidak ada window yang terbuka;
  klik ikon tray atau buka app lagi untuk menampilkan jendelanya.
- Perbaikan: tombol `+` tidak hilang lagi saat jendela dikecilkan, tombol lampiran & kirim
  sejajar dengan chat bar, dan klik tray memulihkan jendela yang sedang di-minimize.

## Catatan rename

Aplikasi ini sebelumnya bernama **LAN Chat**. Build baru otomatis memindahkan riwayat lama
(`lanchat.db` → `dekat.db`, `~/.lanchat` → `~/.dekat`) saat pertama dijalankan.
Env var ikut berubah: `LANCHAT_*` → `DEKAT_*`.

## Build dari source

```bash
# butuh dependency Tauri (Debian/Ubuntu):
#   libgtk-3-dev libwebkit2gtk-4.1-dev libsoup-3.0-dev librsvg2-dev build-essential
cargo build -p dekat-desktop
DEKAT_NAME=ray DEKAT_PORT=42101 DEKAT_DIR=~/.dekat-ray \
  ./target/debug/dekat-desktop
```

Dua instance di satu mesin cukup beda `DEKAT_PORT` + `DEKAT_DIR`.
Di mesin lain (satu network) pakai port default saja — keduanya otomatis saling menemukan.

## CLI debugging

```bash
./target/debug/dekat --name ray --port 42001 --dir ~/.dekat
```

```
<teks>              broadcast ke semua peer
/dm <id|nama> <txt> chat pribadi
/peers              daftar peer + status koneksi
/ping               info node sendiri
```

Kalau jaringan memblok multicast, tambahkan seed manual: `--seed 10.10.1.28:41234`.

## Test

```bash
cargo test                       # unit + integrasi dua node nyata
bash scripts/e2e-m0.sh           # dua instance CLI chat-chatan
bash scripts/e2e-ui.sh           # dua window app desktop, chat + zoom + tema
bash scripts/e2e-file.sh         # transfer file via CLI + verifikasi sha256
bash scripts/e2e-file-ui.sh      # transfer file via dialog GUI asli + sha256
bash scripts/check-zoom.sh       # zoom lewat keyboard, dibuktikan dari SQLite
bash scripts/check-dark.sh       # tema dark persisten antar restart
bash scripts/e2e-call.sh         # signalling call: offer → answer → ice → end
```

## Struktur

```
crates/core/       lib: proto, identity, discovery, node, store (SQLite)
crates/cli/        harness CLI buat nguji core
apps/desktop/      app Tauri v2 (Rust) + ui/ (HTML/CSS/JS, tanpa framework)
apps/mockup/       mockup statis HTML (arsip, sudah digantikan app nyata)
docs/              PROTOCOL.md, ROADMAP.md, UI-SPEC.md, M0-RESULT.md, M1-M2-RESULT.md
```

UI tidak pakai bundler/framework: `apps/desktop/ui/` berisi 3 file (html/css/js) yang
di-embed ke binary. `preview.html` + `mock-tauri.js` dipakai buat buka UI yang sama di
browser tanpa Tauri (data contoh).
