// Changelog bawaan aplikasi — dibaca app.js untuk panel "Yang baru" (muncul
// sekali setelah update) dan Pengaturan → Tentang. Ditulis tangan dari
// UPDATE.md; versi terbaru di urutan paling atas. Tiap entri punya teks
// Indonesia (`id`) dan Inggris (`en`).
window.DEKAT_CHANGELOG = [
  {
    version: "0.4.1",
    date: "2026-12-10",
    id: [
      "Panggilan masuk: Dekat muncul di paling atas dengan layar panggilan penuh — avatar, nama, tombol Tolak & Terima (DM dan grup).",
      "Status “Jangan Ganggu” benar-benar sunyi: tanpa popup, toast, atau kedip taskbar; pesan tetap masuk.",
      "Notifikasi pesan tidak dobel lagi: popup Dekat di pojok kanan bawah, tanpa toast Windows.",
      "Ikon Tolak/Terima baru bergaya minimalis.",
      "Perbaikan: status antrean tetap “Menunggu user online” saat thread dibuka ulang; nama pengirim di reply kontras di tema gelap.",
    ],
    en: [
      "Incoming calls bring Dekat to the front with a full-screen call panel — avatar, name, Decline & Accept buttons (DM and group).",
      "“Do Not Disturb” is truly silent: no popup, toast, or taskbar flash; messages still arrive.",
      "Message notifications are no longer doubled: Dekat's own popup sits in the bottom-right, without a Windows toast.",
      "New minimalist Decline/Accept icons.",
      "Fixes: queued status stays “Waiting for user online” after reopening a thread; reply sender name contrasts on dark theme.",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-12-09",
    id: [
      "Hapus untuk semua: pesan dihapus di semua perangkat.",
      "Avatar grup tampil di anggota lain, ikut berubah saat foto grup diganti.",
      "Bahasa Indonesia / Inggris di Pengaturan → Umum.",
      "Antrean chat offline: pesan ke kontak offline menunggu dan terkirim otomatis, status “Menunggu user online”.",
      "Setelah update, Dekat terbuka lagi otomatis — tidak perlu dijalankan manual.",
      "Panel “Yang baru” muncul sekali setelah update dan bisa ditutup; daftar lengkap tiap versi ada di Pengaturan → Tentang.",
      "Bubble gaya iMessage, animasi pesan masuk, lightbox gambar dengan zoom, link bisa diklik.",
      "Sidebar bisa digeser, pengaturan bertab, dan layar Home saat app dibuka.",
      "Perbaikan: indikator mengetik, pemisah tanggal, tanda “Dibaca”, file rusak saat transfer, posisi picker emoji.",
    ],
    en: [
      "Delete for everyone: messages disappear on every device.",
      "Group photos show on other members and update when the photo changes.",
      "Indonesian / English in Settings → General.",
      "Offline chat queue: messages to an offline contact wait and are sent automatically, shown as “Waiting for user online”.",
      "After an update Dekat reopens by itself — no need to launch it again by hand.",
      "A closable “What's new” panel appears once after an update; the full per-version list lives in Settings → About.",
      "iMessage-style bubbles, incoming message animation, zoomable image lightbox, clickable links.",
      "Draggable sidebar, tabbed settings, and a Home screen when the app opens.",
      "Fixes: typing indicator, date separators, “Read” tick, corrupted file transfers, emoji picker position.",
    ],
  },
  {
    version: "0.3.9",
    date: "2026-12-05",
    id: [
      "Balas pesan dan reaksi emoji lewat klik kanan pada bubble.",
      "Sebutan @ di grup dengan daftar anggota.",
      "Auto idle: status berubah Idle saat tidak ada aktivitas.",
      "Panggilan suara lebih jelas, plus popup dan notifikasi panggilan masuk.",
      "Grup tetap bisa dikirim saat sebagian anggota offline.",
      "Menu tray Set status menandai status aktif dengan centang.",
    ],
    en: [
      "Reply to messages and add emoji reactions from the right-click menu.",
      "@mentions in groups with a member picker.",
      "Auto idle: status switches to Idle when you are inactive.",
      "Clearer voice calls, plus a popup and notification for incoming calls.",
      "Groups keep sending while some members are offline.",
      "Tray “Set status” marks the active status with a check.",
    ],
  },
  {
    version: "0.3.8",
    date: "2026-12-05",
    id: [
      "Thumbnail gambar .jfif / .jpe tampil inline seperti .jpg dan .png.",
      "Outline drag-n-drop tidak nyangkut lagi setelah file dijatuhkan.",
      "Warna dot status akurat: online hijau, idle oranye, DND merah, offline abu-abu.",
      "Menu tray: Show, Set status, dan Exit.",
    ],
    en: [
      ".jfif / .jpe images now show inline like .jpg and .png.",
      "The drag-and-drop outline no longer sticks after a drop.",
      "Accurate status dot colours: green online, orange idle, red DND, grey offline.",
      "New tray menu: Show, Set status, and Exit.",
    ],
  },
  {
    version: "0.3.7",
    date: "2026-12-04",
    id: [
      "Blokir kontak: pesan dari kontak diblokir di-ACK tetapi tidak disimpan atau ditampilkan.",
      "Typing, tanda dibaca, panggilan, dan file dari kontak diblokir ikut ditahan.",
      "Kontak diblokir disembunyikan dari daftar peer dan dialog chat/grup baru.",
      "Buka blokir lewat Pengaturan → Kontak diblokir.",
    ],
    en: [
      "Block a contact: messages from them are acknowledged but never stored or shown.",
      "Typing, read receipts, calls, and files from a blocked contact are dropped.",
      "Blocked contacts are hidden from the peer list and new chat/group dialogs.",
      "Unblock from Settings → Blocked contacts.",
    ],
  },
  {
    version: "0.3.6",
    date: "2026-12-04",
    id: [
      "Update in-app benar-benar berfungsi: tombol “Unduh & pasang” kini mendapat URL installer.",
      "Tombol ✕ Pengaturan tidak menimpa input saat modal di-scroll.",
      "Cek update memakai halaman rilis GitHub, jadi tidak kena limit API 403.",
    ],
    en: [
      "In-app update actually works: “Download & install” now receives the installer URL.",
      "The Settings ✕ button no longer overlaps inputs while scrolling.",
      "Update check reads the GitHub release page, so it no longer hits the 403 API limit.",
    ],
  },
  {
    version: "0.3.5",
    date: "2026-12-04",
    id: [
      "Popup pesan baru selalu di atas jendela lain saat app di belakang.",
      "Notifikasi native lebih andal dan tidak bergantung pada chat aktif.",
      "Avatar profil tidak hilang lagi setelah handshake.",
      "Keamanan: from/id setiap frame wajib cocok dengan identitas peer TLS.",
      "Hapus percakapan dari perangkat ini lewat klik kanan thread.",
      "Autostart otomatis aktif saat install / update.",
    ],
    en: [
      "New-message popup stays on top while the app is in the background.",
      "More reliable native notifications that no longer depend on the active chat.",
      "Profile photos no longer disappear after the handshake.",
      "Security: every frame's from/id must match the TLS peer identity.",
      "Delete a conversation from this device from the thread right-click menu.",
      "Autostart turns on automatically on install / update.",
    ],
  },
  {
    version: "0.3.4",
    date: "2026-12-04",
    id: [
      "Update dari dalam aplikasi lewat Pengaturan → Cek update.",
      "Kelola grup: ganti nama, tambah/keluarkan anggota, hapus grup, atau keluar sendiri.",
      "Zoom-out sampai 50%.",
      "Toggle “Jalankan saat login” di Pengaturan.",
      "Perbaikan tombol +, tata letak lampiran/kirim, dan klik tray.",
    ],
    en: [
      "Update from inside the app via Settings → Check for updates.",
      "Manage groups: rename, add/remove members, delete the group, or leave it.",
      "Zoom out down to 50%.",
      "“Run at login” toggle in Settings.",
      "Fixes for the + button, attachment/send layout, and tray clicks.",
    ],
  },
];
