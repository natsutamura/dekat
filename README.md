<p align="center"><img src="apps/desktop/icons/icon.png" width="96" alt="Logo Dekat"></p>

<h1 align="center">Dekat</h1>

<h3 align="center">Chat, kirim file, dan telepon suara lewat WiFi/LAN</h3>

<p align="center">Tanpa server, tanpa internet, tanpa akun. Semua chat tetap di perangkat kamu.</p>

<p align="center">
  <a href="https://github.com/natsutamura/dekat/releases/latest/download/Dekat-setup.exe"><img src="https://img.shields.io/badge/Download_for_Windows-0078D4?style=for-the-badge&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0iI2ZmZiI%2BPHBhdGggZD0iTTIgMmg5LjJ2OS4ySDJ6bTEwLjggMEgyMnY5LjJoLTkuMnpNMiAxMi44aDkuMlYyMkgyem0xMC44IDBIMjJWMjJoLTkuMnoiLz48L3N2Zz4=" height="34" alt="Download for Windows"></a>
  &nbsp;
  <a href="https://github.com/natsutamura/dekat/releases/latest/download/Dekat-x86_64.AppImage"><img src="https://img.shields.io/badge/Download_for_Linux-FCC624?style=for-the-badge&logo=linux&logoColor=black" height="34" alt="Download for Linux"></a>
</p>

<p align="center">
  <a href="https://github.com/natsutamura/dekat/releases/latest"><img src="https://img.shields.io/github/v/release/natsutamura/dekat?label=version&color=0A84FF" height="20" alt="Versi terbaru"></a>
  <a href="https://github.com/natsutamura/dekat/releases"><img src="https://img.shields.io/github/downloads/natsutamura/dekat/total?label=downloads&color=0A84FF" height="20" alt="Jumlah download"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555555" height="20" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/built_with-Rust-555555?logo=rust" height="20" alt="Built with Rust">
</p>

<p align="center">
  <a href="#download--pasang"><b>Download</b></a>
  &nbsp;·&nbsp;
  <a href="#fitur">Fitur</a>
  &nbsp;·&nbsp;
  <a href="#cara-pakai">Cara pakai</a>
  &nbsp;·&nbsp;
  <a href="#keamanan">Keamanan</a>
  &nbsp;·&nbsp;
  <a href="UPDATE.md">Changelog</a>
</p>

<p align="center"><img src="docs/screens/app-06-dark.png" width="880" alt="Tampilan Dekat dark mode: daftar chat, percakapan, dan status online"></p>

<p align="center"><sub>Gratis & open source &nbsp;·&nbsp; Windows 10/11 &nbsp;·&nbsp; Linux &nbsp;·&nbsp; Tanpa akun</sub></p>

## Download & pasang

**Windows** — download `Dekat-setup.exe` dari halaman Releases. Installer-nya per-user dan nggak butuh admin. Kalau muncul SmartScreen, klik **More info → Run anyway**. Ada juga `.msi` buat deployment massal. Butuh WebView2; Windows 11 sudah ada, Windows 10 biasanya juga sudah.

**Linux** — paling gampang pakai `Dekat-x86_64.AppImage`. Tersedia juga `.deb` buat Debian/Ubuntu dan tar.gz buat Arch (`packaging/PKGBUILD`). Butuh `libwebkit2gtk-4.1`.

**Update** — buka Pengaturan → Cek update. Internet cuma dipakai buat cek versi; chat tetap lewat LAN.

## Fitur

- Chat pribadi
- Chat grup, termasuk sebutan @anggota
- Balas pesan dan reaksi emoji
- Kirim file, bisa drag & drop
- Voice chat 1:1 dan grup
- Status online, idle, DND (idle otomatis)
- Tema gelap dan terang
- Blokir kontak
- Notifikasi pesan baru dan panggilan masuk

## Cara pakai

Buka Dekat di perangkat yang ada di WiFi/LAN yang sama. Peer yang online bakal muncul di **Di jaringan ini**. Klik buat chat, atau tombol **+** buat bikin grup.

Tombol telepon di kanan atas buat voice chat. Klik kanan chat kalau mau blokir kontak, hapus percakapan, atau bersihin chat.

Kalau perangkat nggak saling nemu (biasanya di WiFi kantor/kampus), pakai **Pairing QR** di Pengaturan.

## Keamanan

Koneksi pakai TLS 1.3 dan identitas peer dicek pakai Ed25519, jadi orang nggak bisa ngaku-ngaku jadi kontak lain.

Yang belum ada: pinning TOFU dan tanda tangan per pesan. Buat obrolan sensitif, mending jangan dipakai di jaringan publik.

## Catatan

- **Windows**: izinkan Dekat di firewall pas pertama kali buka. Kalau notifikasi cuma masuk Action Center, matiin Focus Assist.
- **Linux**: butuh WebKitGTK 4.1.
- **Android**: belum ada.
- **WiFi kantor/kampus**: biasanya memblok koneksi antar perangkat. Kalau nggak ketemu, coba jaringan lain atau Pairing QR.

## Changelog

Riwayat versi dan catatan developer ada di [UPDATE.md](UPDATE.md).
