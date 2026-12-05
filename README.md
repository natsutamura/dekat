# Dekat — iMessage-style, LAN-only, Rust

Chat P2P di jaringan lokal (tanpa server, tanpa internet) untuk **Windows, Linux, Android**.
Namanya dari bahasa Indonesia: **dekat** — orang-orang yang ada di jaringamu, bukan di server orang lain.
Tampilan mengikuti iMessage: bubble chat, tema dark/light, status online/idle/DND.

> Catatan rename: aplikasi ini sebelumnya bernama *LAN Chat*. Build baru otomatis
> memindahkan riwayat lama (`lanchat.db` → `dekat.db`, `~/.lanchat` → `~/.dekat`) saat pertama dijalankan.
> Env var ikut berubah: `LANCHAT_*` → `DEKAT_*`.

Status: **M0–M4 desktop selesai** — app desktop Tauri v2, chat & grup, kelola anggota grup
(admin = pembuat grup), kirim file (resume otomatis), panggilan suara 1:1 & grup (mesh),
indikator bicara, pilih mikrofon, nama + foto profil, TLS 1.3 dengan autentikasi Ed25519,
pairing QR, autostart, update langsung dari GitHub, installer Windows/Linux.

Yang belum: video call, code signing (butuh sertifikat), Android.

## Baru di v0.3.8

- **Thumbnail `.jfif` / `.jpe`** — gambar JPEG dengan ekstensi tersebut sekarang tampil
  inline seperti `.jpg`/`.png`, dan bisa diklik untuk lightbox.
- **Outline drag-n-drop tidak nyangkut** — garis dashed di pinggir chat dibersihkan
  setelah drop, termasuk fallback kalau event `drag-leave` tidak dikirim WebView2.
- **Warna dot status akurat** — online hijau, idle oranye, DND merah, offline abu-abu.
  Peer yang offline tidak lagi menampilkan dot hijau walau status terakhirnya online.
- **Menu tray** — klik kanan icon tray: **Show**, **Set status** (Online / Idle / Do Not
  Disturb), dan **Exit**. Klik kiri tetap memunculkan/memulihkan window.

## Baru di v0.3.7

- **Blokir kontak** — klik kanan chat DM → **Blokir kontak** (atau menu ⋯ di header).
  Pesan dari kontak yang diblokir tetap dikirim dan tetap di-ACK, jadi pengirim masih
  melihat **“Terkirim”**, tetapi pesannya tidak disimpan/ditampilkan di perangkat yang
  memblokir. Typing, read receipt, panggilan, dan file dari kontak itu juga ditahan.
  Buka blokir lewat **Pengaturan → Kontak diblokir**.
- **Kontak diblokir disembunyikan** dari daftar “Di jaringan ini” dan dialog chat/grup baru.
  Saat membuka DM yang diblokir, kolom chat dikunci sampai blokirnya dibuka.

## Baru di v0.3.6

- **Update in-app benar-benar berfungsi** — field `download_url`/`asset_name` sekarang
  dikirim sebagai `downloadUrl`/`assetName`, sesuai yang dibaca UI. Sebelumnya tombol
  "Unduh & pasang" tidak pernah mendapat URL installer (pesan "aset installer tidak ditemukan").
- **Tombol X Pengaturan** tidak lagi menimpa input saat modal di-scroll.
- **Cek update** memakai halaman rilis GitHub (bukan API), jadi tidak kena 403 rate limit.

## Baru di v0.3.5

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

## Baru di v0.3.4

- **Update dari dalam aplikasi** — Pengaturan → **Cek update**. Versi baru diunduh dari
  GitHub Releases dan installernya dijalankan otomatis (Windows), tanpa install ulang manual.
- **Kelola grup** — pembuat grup menjadi admin: ganti nama, tambah/keluarkan anggota, atau
  hapus grup. Anggota lain bisa keluar sendiri. Perubahan langsung disebar ke peer yang online.
- **Zoom-out lebih jauh** — batas zoom turun dari 80% ke **50%**, jadi gambar ikut mengecil
  sekitar 37% saat di-zoom out maksimal.
- **Autostart** — toggle "Jalankan saat login" di Pengaturan (Windows Run / `.desktop` Linux).
- Perbaikan: tombol `+` tidak hilang lagi saat jendela dikecilkan, tombol lampiran & kirim
  sejajar dengan chat bar, dan klik tray memulihkan jendela yang sedang di-minimize.

## Jalanin app desktop

```bash
# butuh dependency Tauri (Debian/Ubuntu):
#   libgtk-3-dev libwebkit2gtk-4.1-dev libsoup-3.0-dev librsvg2-dev build-essential
cargo build -p dekat-desktop
DEKAT_NAME=ray DEKAT_PORT=42101 DEKAT_DIR=~/.dekat-ray \
  ./target/debug/dekat-desktop
```

Dua instance di satu mesin cukup beda `DEKAT_PORT` + `DEKAT_DIR`.
Di mesin lain (satu network) pakai port default saja — keduanya otomatis saling menemukan.

## Jalanin CLI (buat debugging core)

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

## Fitur yang sudah jalan

| fitur | status |
|---|---|
| Chat 1:1 (DM) | ✅ dua arah, terbukti di app nyata |
| Group chat | ✅ room deterministik dari daftar anggota |
| Kelola grup | ✅ admin (pembuat grup): ganti nama, tambah/keluarkan anggota, hapus grup; anggota bisa keluar |
| Broadcast ke semua peer | ✅ |
| Riwayat lokal | ✅ SQLite, persisten antar restart |
| Clear chat | ✅ klik kanan thread → hapus semua pesan |
| Hapus percakapan | ✅ klik kanan thread → hapus thread dari perangkat ini (peer tetap di jaringan) |
| Blokir kontak | ✅ senyap: pengirim tetap melihat “Terkirim”, pesan/file/panggilan dari kontak diblokir tidak masuk; unblock di Pengaturan |
| Thumbnail gambar | ✅ png/jpg/jpeg/jfif/jpe/gif/webp tampil inline; klik untuk lightbox |
| Menu tray | ✅ klik kanan: Show / Set status / Exit; klik kiri memunculkan window |
| Mark read / unread | ✅ badge unread + tanda manual |
| Typing indicator | ✅ (DM) |
| Progress transfer file | ✅ |
| Read receipt (✓✓) | ✅ |
| Status online / idle / DND | ✅ + tersebar real-time ke peer |
| Tema dark / light | ✅ |
| Custom bubble (warna, radius) | ✅ di Pengaturan |
| Zoom chat | ✅ 50%–160% `Ctrl + +`, `Ctrl + -`, `Ctrl + 0`, `Ctrl + scroll` (gambar & kartu ikut) |
| Window resize | ✅ bebas (min 720×480) |
| Avatar inisial + status dot | ✅ badge di pojok avatar, klik untuk ganti status |
| Draft per chat | ✅ ketikan belum terkirim tidak pindah saat ganti percakapan |
| Emoji picker | ✅ |
| Notifikasi in-app (toast) | ✅ |
| Popup pesan baru | ✅ jendela kecil always-on-top saat app di belakang; klik di mana saja untuk membuka chat |
| Tray icon | ✅ tombol close menyembunyikan ke tray; klik tray / menu Buka memulihkan jendela |
| Autostart | ✅ aktif otomatis saat install/update, toggle "Jalankan saat login" di Pengaturan |
| Update in-app | ✅ cek versi + unduh & pasang installer dari GitHub Releases |
| Kirim file (DM, chunked + sha256) | ✅ tombol lampiran / drag & drop |
| Voice call 1:1 (WebRTC) | ✅ mute, timer, popup panggilan masuk |
| Video call / group call | ⬜ M5-lanjut |
| Android | ⬜ M4 |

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

## Test

```bash
cargo test                       # 50 test (25 unit + 25 integrasi dua node nyata)
bash scripts/e2e-m0.sh           # dua instance CLI chat-chatan
bash scripts/e2e-ui.sh           # dua window app desktop, chat + zoom + tema
bash scripts/e2e-file.sh         # transfer file via CLI + verifikasi sha256
bash scripts/e2e-file-ui.sh      # transfer file via dialog GUI asli + sha256
bash scripts/check-zoom.sh       # zoom lewat keyboard, dibuktikan dari SQLite
bash scripts/check-dark.sh       # tema dark persisten antar restart
bash scripts/e2e-call.sh         # signalling call: offer → answer → ice → end
```

## Keamanan (status jujur)

Transport sudah **TLS 1.3** dan identitas peer diautentikasi Ed25519 saat handshake.
Setiap frame yang membawa `from`/`id` diverifikasi harus sama dengan identitas peer
di koneksi TLS itu, dan nama pengirim diambil dari profil peer yang terautentikasi —
jadi peer tidak bisa memunculkan kontak atau pesan atas nama orang lain.
Yang belum: **pinning TOFU** dan **tanda tangan per pesan** (isi frame teks belum
ditandatangani), jadi kepercayaan masih bergantung pada sertifikat self-signed yang
dibuat lokal. Untuk percakapan sensitif, jangan dipakai di jaringan yang tidak dipercaya
sampai dua hal itu selesai.

## Catatan platform

- **Windows**: butuh WebView2 runtime (Windows 11 sudah ada). Firewall akan minta izin saat
  pertama listen — wajib diizinkan, kalau tidak peer tidak bisa connect.
- **Linux**: butuh `libwebkit2gtk-4.1`. Di X11 tanpa compositor, window bisa tampak abu-abu
  saat tidak fokus (xfwm4 `inactive_opacity`), bukan bug app.
- **Update**: cek versi butuh internet ke GitHub. Di Windows installer dijalankan otomatis;
  di Linux berkas AppImage diunduh dan dibuka. Chat tetap 100% LAN tanpa internet.
- **Notifikasi Windows**: kalau toast hanya muncul di Action Center tanpa banner, matikan
  **Focus Assist** (Settings → System → Focus assist → Off) atau klik ikon Focus di tray.
  Selain toast native, Dekat menampilkan **popup kecil sendiri** saat ada pesan baru dan
  jendela utama tidak fokus/visible, jadi pesan tetap kelihatan walau Focus Assist aktif.
- **Android**: belum dibangun; wajib `MulticastLock` + izin `NEARBY_WIFI_DEVICES` untuk discovery.
- **WiFi kampus/kantor**: AP/client isolation memblok P2P sepenuhnya — tidak bisa diakali dari app.

## Screenshot (dari app nyata, bukan mockup)

![Discovery](docs/screens/app-01-discovery.png)
![Chat](docs/screens/app-03-chat.png)
![Edit grup](docs/screens/app-07-group-edit.png)
![Dark](docs/screens/app-06-dark.png)