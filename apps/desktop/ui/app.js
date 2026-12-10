/* Dekat — frontend Tauri. Semua data lewat invoke(); event dari Rust lewat listen(). */
const T = window.__TAURI__ || {};
const invoke = T.core ? T.core.invoke : async () => { throw new Error("Tauri API tidak tersedia"); };
const listen = T.event ? T.event.listen : async () => () => {};

const $ = (id) => document.getElementById(id);
const S = {
  me: null,
  threads: [],
  peers: [],
  blocked: [],
  messages: new Map(),
  active: null,
  replyTo: null,
  settings: {
    theme: "light",
    accent: "#0b84ff",
    bubble_in: "",
    bubble_out: "",
    radius: 18,
    scale: 1,
    sidebar: 300,
    lang: "id",
    home: true,
  },
  typing: new Map(),
  typingTimers: new Map(),
  // Id pesan yang sudah pernah dirender: dasar animasi "pesan baru".
  seen: new Set(),
  filter: "",
  drafts: new Map(),
};

/* ---------------- i18n ---------------- */
const I18N = {
  id: {
    "app.tagline": "Chat, kirim file, dan telepon suara lewat WiFi/LAN. Tanpa server, tanpa akun.",
    "nav.home": "Home (Esc)",
    "nav.settings": "Pengaturan",
    "nav.new": "Chat / grup baru",
    "search": "Cari",
    "section.chats": "Percakapan",
    "section.peers": "Di jaringan ini",
    "empty.pick": "Pilih percakapan di kiri",
    "empty.lan": "Semua jalan di jaringan lokal, tanpa internet",
    "empty.nomsg": "Belum ada pesan",
    "empty.sayhi": "Sapa dulu, nanti balas",
    "empty.search.none": "Tidak ada yang cocok",
    "empty.chats.none": "Belum ada percakapan",
    "empty.peers.all": "Semua peer sudah ada di percakapan",
    "empty.peers.search": "Mencari peer di jaringan…",
    "status.online": "Online",
    "status.idle": "Idle",
    "status.dnd": "Jangan Ganggu",
    "status.offline": "Offline",
    "chat.placeholder": "Pesan ke {name}",
    "chat.placeholder.blocked": "Kontak diblokir — buka blokir untuk chat",
    "chat.send": "Kirim (Enter)",
    "chat.attach": "Lampirkan file",
    "chat.emoji": "Emoji",
    "chat.call": "Panggilan suara",
    "chat.info": "Info percakapan",
    "chat.reply": "Membalas {name}",
    "chat.typing": "sedang mengetik…",
    "chat.typing.name": "{name} sedang mengetik…",
    "chat.members": "{n} anggota · {online} online",
    "chat.broadcast": "Semua peer di jaringan",
    "chat.blocked": "Diblokir",
    "msg.reply": "Balas",
    "msg.copy": "Salin teks",
    "msg.deleteMe": "Hapus untuk saya",
    "msg.deleteAll": "Hapus untuk semua",
    "msg.sent": "Terkirim",
    "msg.queued": "Menunggu user online",
    "msg.delivered": "Terkirim",
    "msg.read": "Dibaca",
    "msg.deletedMe": "Dihapus untuk saya",
    "msg.deletedMe.sub": "Riwayat di perangkat lain tetap ada",
    "msg.deletedAll": "Pesan dihapus untuk semua",
    "msg.notFound": "Pesan tidak ditemukan",
    "msg.maybeDeleted": "Mungkin sudah dihapus",
    "msg.failDelete": "Gagal hapus pesan",
    "msg.failReaction": "Gagal memberi reaksi",
    "msg.failSend": "Gagal kirim",
    "msg.removeReaction": "Hapus reaksi",
    "msg.addReaction": "Beri reaksi",
    "menu.read": "Tandai sudah dibaca",
    "menu.unread": "Tandai belum dibaca",
    "menu.block": "Blokir kontak",
    "menu.unblock": "Buka blokir",
    "menu.deleteChat": "Hapus percakapan…",
    "menu.clearChat": "Bersihkan chat…",
    "menu.editGroup": "Edit grup…",
    "menu.threadInfo": "Info percakapan",
    "blocked.title": "Kontak diblokir",
    "blocked.empty": "Tidak ada kontak yang diblokir.",
    "blocked.note": "Pesan dari kontak yang diblokir tetap terkirim dari sisi mereka, tetapi tidak masuk ke perangkat ini.",
    "blocked.manage": "Kelola ({n})…",
    "clear.title": "Bersihkan chat",
    "clear.body": "Semua pesan di \"{name}\" akan dihapus dari perangkat ini. Pesan di perangkat lain tidak terpengaruh.",
    "clear.ok": "Bersihkan",
    "clear.files": "Hapus juga file lampiran dari disk",
    "clear.done": "Chat dibersihkan",
    "clear.filesN": "{n} file dihapus",
    "clear.filesKeep": "File lampiran tetap disimpan",
    "clear.fail": "Gagal membersihkan",
    "delchat.title": "Hapus percakapan",
    "delchat.body": "Percakapan dengan \"{name}\" akan dihapus dari perangkat ini. Perangkat lain tidak terpengaruh.",
    "delchat.done": "Percakapan dihapus",
    "delchat.fail": "Gagal hapus percakapan",
    "btn.cancel": "Batal",
    "btn.save": "Simpan",
    "btn.close": "Tutup",
    "btn.delete": "Hapus",
    "btn.ok": "Oke",
    "btn.continue": "Lanjut",
    "block.on": "Kontak diblokir",
    "block.off": "Blokir dibuka",
    "block.fail": "Gagal",
    "settings.title": "Pengaturan",
    "settings.profile": "Profil",
    "settings.general": "Umum",
    "settings.appearance": "Tampilan",
    "settings.about": "Tentang",
    "settings.name": "Nama tampilan",
    "settings.nameHint": "Nama ini yang dilihat peer lain — bukan nama PC.",
    "settings.photo": "Pilih foto…",
    "settings.photoClear": "Hapus foto",
    "settings.saved": "Nama disimpan — peer lain langsung melihatnya.",
    "settings.photoSaved": "Foto profil disimpan.",
    "settings.photoCleared": "Foto profil dihapus, kembali ke inisial.",
    "settings.fail": "Gagal: {e}",
    "settings.language": "Bahasa",
    "settings.startup": "Jalankan saat login",
    "settings.startupHint": "Dekat otomatis terbuka saat Windows/Linux menyala.",
    "settings.files": "File masuk",
    "settings.filesOpen": "Buka folder…",
    "settings.pairing": "Pairing",
    "settings.pairingBtn": "Tambah peer lewat QR…",
    "settings.theme": "Tema",
    "settings.accent": "Aksen warna",
    "settings.radius": "Sudut bubble",
    "settings.scale": "Zoom teks chat",
    "settings.scaleHint": "Ctrl + scroll, Ctrl + / Ctrl − , atau Ctrl 0 buat zoom cepat.",
    "settings.sidebar": "Lebar sidebar",
    "settings.version": "Versi",
    "settings.check": "Cek update",
    "settings.checkHint": "Periksa rilis baru langsung dari GitHub.",
    "settings.upToDate": "Sudah versi terbaru (v{v}).",
    "settings.updateAvailable": "Versi {v} tersedia.",
    "settings.download": "Unduh & pasang {v}",
    "settings.downloading": "Mengunduh…",
    "settings.downloadingHint": "Mengunduh installer {v}…",
    "settings.installStarted": "Installer dijalankan. Dekat akan ditutup, dipasang ulang, lalu terbuka lagi.",
    "settings.updateFail": "Gagal memasang update: {e}",
    "settings.noAsset": "Versi {v} tersedia, tapi aset installer tidak ditemukan. Buka halaman rilis GitHub.",
    "settings.checking": "Memeriksa…",
    "settings.contacting": "Menghubungi GitHub…",
    "settings.checkFail": "Gagal cek update: {e}",
    "settings.changelog": "Riwayat perubahan",
    "settings.changelogHint": "Catatan rilis ikut terpasang di app — tidak perlu buka GitHub.",
    "changelog.title": "Yang baru di Dekat {v}",
    "changelog.titleAll": "Yang baru di Dekat",
    "changelog.hint": "Bisa dibuka lagi kapan saja di Pengaturan → Tentang.",
    "changelog.empty": "Belum ada catatan rilis untuk versi ini.",
    "home.newChat": "Chat baru",
    "home.check": "Cek update",
    "home.settings": "Pengaturan",
    "new.title": "Chat / grup baru",
    "new.hint": "Centang 1 orang untuk chat pribadi, 2+ untuk grup.",
    "new.groupName": "Nama grup",
    "new.groupPlaceholder": "mis. Warkop",
    "new.create": "Buat",
    "new.noPeers": "Belum ada peer. Pastikan perangkat lain ada di WiFi/LAN yang sama dan aplikasinya terbuka.",
    "new.exists": "sudah ada chat",
    "editGroup.title": "Edit grup",
    "editGroup.name": "Nama grup",
    "editGroup.members": "Anggota",
    "editGroup.adminHint": "Kamu pembuat grup — centang untuk menambah, hapus centang untuk mengeluarkan, lalu Simpan.",
    "editGroup.memberHint": "Hanya pembuat grup yang bisa mengubah anggota.",
    "editGroup.leave": "Keluar grup",
    "editGroup.delete": "Hapus grup",
    "editGroup.creator": "pembuat grup",
    "editGroup.notMember": "bukan anggota",
    "editGroup.saved": "Grup disimpan",
    "editGroup.saveFail": "Gagal simpan grup",
    "editGroup.delTitle": "Hapus grup",
    "editGroup.delBody": "Grup \"{name}\" akan dihapus untuk semua anggota yang sedang online.",
    "editGroup.delDone": "Grup dihapus",
    "editGroup.delFail": "Gagal hapus grup",
    "editGroup.leaveTitle": "Keluar grup",
    "editGroup.leaveBody": "Kamu akan keluar dari \"{name}\". Riwayat grup di perangkat ini ikut dihapus.",
    "editGroup.leaveBtn": "Keluar",
    "editGroup.leaveDone": "Keluar grup",
    "editGroup.leaveFail": "Gagal keluar grup",
    "editGroup.photoPick": "Pilih foto…",
    "editGroup.photoClear": "Hapus foto",
    "pair.title": "Pairing",
    "pair.hint": "Tunjukkan QR ini ke perangkat lain, atau tempel kode dari mereka.",
    "pair.code": "Kode perangkat lain",
    "pair.same": "Keduanya harus di WiFi/LAN yang sama.",
    "pair.copy": "Salin kodeku",
    "pair.connect": "Sambungkan",
    "pair.copied": "Kode disalin: {uri}",
    "pair.connecting": "Menyambungkan…",
    "pair.connected": "Tersambung ke {addr}",
    "pair.fail": "Gagal: {e}",
    "pair.failQr": "Gagal buat QR",
    "call.pick": "Pilih chat dulu",
    "call.needChat": "Panggilan butuh percakapan aktif",
    "call.blocked": "Kontak diblokir",
    "call.blockedHint": "Buka blokir dulu untuk menelepon",
    "call.none": "Tidak ada yang online",
    "call.noneHint": "Peer harus online untuk dipanggil",
    "file.sendFail": "Gagal kirim file",
    "file.dropHint": "Jatuhkan file setelah membuka percakapan",
    "file.dmOnly": "Belum bisa",
    "file.dmOnlyHint": "Kirim file untuk sementara hanya di chat pribadi",
    "file.failed": "Transfer gagal",
    "file.notReady": "File belum siap",
    "file.notReadyHint": "Masih menunggu pengiriman selesai",
    "file.waiting": "menunggu…",
    "file.open": "Buka",
    "file.openFail": "Gagal buka file",
    "file.imgFail": "gambar tidak bisa ditampilkan",
    "file.loading": "memuat gambar…",
    "info.type": "Jenis",
    "info.id": "Id",
    "info.members": "Anggota",
    "info.hint": "Zoom: Ctrl + scroll / Ctrl +/-. Window bisa di-resize.",
    "toast.startupOn": "Dekat akan terbuka otomatis saat login.",
    "toast.startupOff": "Autostart dimatikan.",
    "toast.startupFail": "Gagal atur autostart",
    "toast.info": "Info",
    "toast.newMsg": "pesan baru",
    "toast.fileIn": "mengirim {name}",
    "toast.groupUpdated": "Grup diperbarui",
    "toast.groupRemoved": "Dikeluarkan dari grup",
    "toast.groupRemovedHint": "Kamu tidak lagi menjadi anggota grup ini.",
    "toast.groupDeleted": "Grup dihapus",
    "toast.groupDeletedHint": "Pembuat grup menghapus grup ini.",
    "toast.pickChat": "Pilih chat dulu",
    "toast.attachNeed": "Lampiran butuh percakapan aktif",
  },
  en: {
    "app.tagline": "Chat, share files, and call over WiFi/LAN. No server, no account.",
    "nav.home": "Home (Esc)",
    "nav.settings": "Settings",
    "nav.new": "New chat / group",
    "search": "Search",
    "section.chats": "Chats",
    "section.peers": "On this network",
    "empty.pick": "Pick a chat on the left",
    "empty.lan": "Everything runs on your local network, no internet",
    "empty.nomsg": "No messages yet",
    "empty.sayhi": "Say hi first",
    "empty.search.none": "Nothing matches",
    "empty.chats.none": "No chats yet",
    "empty.peers.all": "All peers already have a chat",
    "empty.peers.search": "Looking for peers on the network…",
    "status.online": "Online",
    "status.idle": "Idle",
    "status.dnd": "Do Not Disturb",
    "status.offline": "Offline",
    "chat.placeholder": "Message {name}",
    "chat.placeholder.blocked": "Contact blocked — unblock to chat",
    "chat.send": "Send (Enter)",
    "chat.attach": "Attach file",
    "chat.emoji": "Emoji",
    "chat.call": "Voice call",
    "chat.info": "Chat info",
    "chat.reply": "Replying to {name}",
    "chat.typing": "typing…",
    "chat.typing.name": "{name} is typing…",
    "chat.members": "{n} members · {online} online",
    "chat.broadcast": "All peers on the network",
    "chat.blocked": "Blocked",
    "msg.reply": "Reply",
    "msg.copy": "Copy text",
    "msg.deleteMe": "Delete for me",
    "msg.deleteAll": "Delete for everyone",
    "msg.sent": "Sent",
    "msg.queued": "Waiting for user online",
    "msg.delivered": "Delivered",
    "msg.read": "Read",
    "msg.deletedMe": "Deleted for me",
    "msg.deletedMe.sub": "History on other devices is unchanged",
    "msg.deletedAll": "Message deleted for everyone",
    "msg.notFound": "Message not found",
    "msg.maybeDeleted": "It may already be deleted",
    "msg.failDelete": "Failed to delete message",
    "msg.failReaction": "Failed to react",
    "msg.failSend": "Failed to send",
    "msg.removeReaction": "Remove reaction",
    "msg.addReaction": "Add reaction",
    "menu.read": "Mark as read",
    "menu.unread": "Mark as unread",
    "menu.block": "Block contact",
    "menu.unblock": "Unblock",
    "menu.deleteChat": "Delete chat…",
    "menu.clearChat": "Clear chat…",
    "menu.editGroup": "Edit group…",
    "menu.threadInfo": "Chat info",
    "blocked.title": "Blocked contacts",
    "blocked.empty": "No blocked contacts.",
    "blocked.note": "Messages from blocked contacts still send from their side, but never arrive on this device.",
    "blocked.manage": "Manage ({n})…",
    "clear.title": "Clear chat",
    "clear.body": "All messages in \"{name}\" will be deleted from this device. Other devices are unaffected.",
    "clear.ok": "Clear",
    "clear.files": "Also delete attachment files from disk",
    "clear.done": "Chat cleared",
    "clear.filesN": "{n} files deleted",
    "clear.filesKeep": "Attachment files are kept",
    "clear.fail": "Failed to clear",
    "delchat.title": "Delete chat",
    "delchat.body": "The chat with \"{name}\" will be deleted from this device. Other devices are unaffected.",
    "delchat.done": "Chat deleted",
    "delchat.fail": "Failed to delete chat",
    "btn.cancel": "Cancel",
    "btn.save": "Save",
    "btn.close": "Close",
    "btn.delete": "Delete",
    "btn.ok": "OK",
    "btn.continue": "Continue",
    "block.on": "Contact blocked",
    "block.off": "Unblocked",
    "block.fail": "Failed",
    "settings.title": "Settings",
    "settings.profile": "Profile",
    "settings.general": "General",
    "settings.appearance": "Appearance",
    "settings.about": "About",
    "settings.name": "Display name",
    "settings.nameHint": "This is the name other peers see — not your PC name.",
    "settings.photo": "Choose photo…",
    "settings.photoClear": "Remove photo",
    "settings.saved": "Name saved — peers see it right away.",
    "settings.photoSaved": "Profile photo saved.",
    "settings.photoCleared": "Profile photo removed, back to initials.",
    "settings.fail": "Failed: {e}",
    "settings.language": "Language",
    "settings.startup": "Launch at login",
    "settings.startupHint": "Dekat opens automatically when Windows/Linux starts.",
    "settings.files": "Incoming files",
    "settings.filesOpen": "Open folder…",
    "settings.pairing": "Pairing",
    "settings.pairingBtn": "Add peer via QR…",
    "settings.theme": "Theme",
    "settings.accent": "Accent color",
    "settings.radius": "Bubble corners",
    "settings.scale": "Chat text zoom",
    "settings.scaleHint": "Ctrl + scroll, Ctrl + / Ctrl − , or Ctrl 0 for quick zoom.",
    "settings.sidebar": "Sidebar width",
    "settings.version": "Version",
    "settings.check": "Check for updates",
    "settings.checkHint": "Look for new releases on GitHub.",
    "settings.upToDate": "You're on the latest version (v{v}).",
    "settings.updateAvailable": "Version {v} is available.",
    "settings.download": "Download & install {v}",
    "settings.downloading": "Downloading…",
    "settings.downloadingHint": "Downloading installer {v}…",
    "settings.installStarted": "Installer launched. Dekat will close, update, then reopen automatically.",
    "settings.updateFail": "Failed to install update: {e}",
    "settings.noAsset": "Version {v} exists, but no installer asset was found. Open the GitHub release page.",
    "settings.checking": "Checking…",
    "settings.contacting": "Contacting GitHub…",
    "settings.checkFail": "Failed to check updates: {e}",
    "settings.changelog": "Changelog",
    "settings.changelogHint": "Release notes ship with the app — no need to open GitHub.",
    "changelog.title": "What's new in Dekat {v}",
    "changelog.titleAll": "What's new in Dekat",
    "changelog.hint": "Open it again anytime in Settings → About.",
    "changelog.empty": "No release notes for this version yet.",
    "home.newChat": "New chat",
    "home.check": "Check for updates",
    "home.settings": "Settings",
    "new.title": "New chat / group",
    "new.hint": "Tick 1 person for a private chat, 2+ for a group.",
    "new.groupName": "Group name",
    "new.groupPlaceholder": "e.g. Coffee corner",
    "new.create": "Create",
    "new.noPeers": "No peers yet. Make sure another device is on the same WiFi/LAN and the app is open.",
    "new.exists": "chat exists",
    "editGroup.title": "Edit group",
    "editGroup.name": "Group name",
    "editGroup.members": "Members",
    "editGroup.adminHint": "You created this group — tick to add, untick to remove, then Save.",
    "editGroup.memberHint": "Only the group creator can change members.",
    "editGroup.leave": "Leave group",
    "editGroup.delete": "Delete group",
    "editGroup.creator": "group creator",
    "editGroup.notMember": "not a member",
    "editGroup.saved": "Group saved",
    "editGroup.saveFail": "Failed to save group",
    "editGroup.delTitle": "Delete group",
    "editGroup.delBody": "Group \"{name}\" will be deleted for all online members.",
    "editGroup.delDone": "Group deleted",
    "editGroup.delFail": "Failed to delete group",
    "editGroup.leaveTitle": "Leave group",
    "editGroup.leaveBody": "You will leave \"{name}\". The group history on this device will be deleted too.",
    "editGroup.leaveBtn": "Leave",
    "editGroup.leaveDone": "Left group",
    "editGroup.leaveFail": "Failed to leave group",
    "editGroup.photoPick": "Choose photo…",
    "editGroup.photoClear": "Remove photo",
    "pair.title": "Pairing",
    "pair.hint": "Show this QR to another device, or paste their code.",
    "pair.code": "Other device code",
    "pair.same": "Both devices must be on the same WiFi/LAN.",
    "pair.copy": "Copy my code",
    "pair.connect": "Connect",
    "pair.copied": "Code copied: {uri}",
    "pair.connecting": "Connecting…",
    "pair.connected": "Connected to {addr}",
    "pair.fail": "Failed: {e}",
    "pair.failQr": "Failed to create QR",
    "call.pick": "Pick a chat first",
    "call.needChat": "Calls need an active chat",
    "call.blocked": "Contact blocked",
    "call.blockedHint": "Unblock first to call",
    "call.none": "No one is online",
    "call.noneHint": "Peers must be online to call",
    "file.sendFail": "Failed to send file",
    "file.dropHint": "Drop files after opening a chat",
    "file.dmOnly": "Not yet",
    "file.dmOnlyHint": "File sending currently works in private chats only",
    "file.failed": "Transfer failed",
    "file.notReady": "File not ready",
    "file.notReadyHint": "Still waiting for the transfer to finish",
    "file.waiting": "waiting…",
    "file.open": "Open",
    "file.openFail": "Failed to open file",
    "file.imgFail": "image can't be displayed",
    "file.loading": "loading image…",
    "info.type": "Type",
    "info.id": "Id",
    "info.members": "Members",
    "info.hint": "Zoom: Ctrl + scroll / Ctrl +/-. The window is resizable.",
    "toast.startupOn": "Dekat will open automatically at login.",
    "toast.startupOff": "Autostart disabled.",
    "toast.startupFail": "Failed to set autostart",
    "toast.info": "Info",
    "toast.newMsg": "new message",
    "toast.fileIn": "is sending {name}",
    "toast.groupUpdated": "Group updated",
    "toast.groupRemoved": "Removed from group",
    "toast.groupRemovedHint": "You are no longer a member of this group.",
    "toast.groupDeleted": "Group deleted",
    "toast.groupDeletedHint": "The group creator deleted this group.",
    "toast.pickChat": "Pick a chat first",
    "toast.attachNeed": "Attachments need an active chat",
  },
};

/** Terjemahan dengan fallback ke Bahasa Indonesia, lalu ke key itu sendiri. */
function tr(key, vars) {
  const lang = (S.settings && S.settings.lang) || "id";
  let s = (I18N[lang] && I18N[lang][key]) || I18N.id[key] || key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  }
  return s;
}

function baseTitle() { return "Dekat" + (S.me ? " — " + S.me.name : ""); }

const STATUS_LABEL = {
  get online() { return tr("status.online"); },
  get idle() { return tr("status.idle"); },
  get dnd() { return tr("status.dnd"); },
};

/* Emoji per kategori, bukan satu baris panjang. Dipakai emoji picker. */
const EMOJI_GROUPS = {
  "Sering": ["😀","😂","🤣","😊","😍","😘","😎","🤔","😴","😭","😡","🥳","👍","👎","👏","🙏","💪","🤝","👀"],
  "Wajah": ["😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇","🥰","😍","🤩","😘","😗","😚","😙","🥲","😋","😛","😜","🤪","😝","🤑","🤗","🤭","🤫","🤔","🤐","🤨","😐","😑","😶","😏","😒","🙄","😬","🤥","😌","😔","😪","🤤","😴","😷","🤒","🤕","🤢","🤮","🥵","🥶","😵","🤯","🤠","🥳","🥺","😢","😭","😱","😖","😣","😞","😓","😩","😫","🥱","😤","😡","😠","😈","💀"],
  "Tangan": ["👍","👎","👌","✌️","🤞","🤟","🤘","🤙","👈","👉","👆","👇","☝️","👋","🤚","✋","🖖","👏","🙌","👐","🤲","🤝","🙏","💪"],
  "Hati": ["❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","💗","💖","💘","💝"],
  "Alam": ["🔥","✨","⭐","🌟","💫","⚡","☀️","⛅","🌧","⛈","🌩","❄️","⛄","🌊","🌈","🌸","🌺","🌻","🌹","🍀","🌿","🍁","🌙","🌞","💧","🌍","🌏","🌕"],
  "Makan": ["🍕","🍔","🍟","🌭","🍿","🥐","🍞","🧀","🥚","🍳","🥞","🍗","🍜","🍲","🍛","🍣","🍱","🍤","🍙","🍚","🥟","🍦","🍧","🍨","🍩","🍪","🎂","🍰","🧁","🍫","🍬","🍭","☕","🍵","🧋","🥤","🍺","🍻","🥂","🍷"],
  "Aktivitas": ["⚽","🏀","🏈","⚾","🎾","🏐","🏉","🎱","🏓","🏸","🥊","🎯","🎳","🎮","🎲","🧩","🎨","🎬","🎤","🎧","🎼","🎹","🥁","🎸","🎺","🎻","🏆","🥇","🥈","🥉","🎉","🎊","🎈","🎁"],
  "Simbol": ["✅","❌","❗","❓","⚠️","🚫","♻️","💯","🔔","📌","📍","🔗","📎","💡","🔍","🔒","🔓","🔑","📱","💻","⌨️","💾","📷","📞","📢","📣","⏰","📅","✂️","🗑","⚙️","🔧","🔨","🚗","🚲","✈️","🚀","🏠","🏢","🚪"],
  "Hewan": ["🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🐔","🐧","🐦","🦆","🦉","🐺","🐴","🦄","🐝","🦋","🐌","🐞","🐢","🐍","🐙","🦀","🐠","🐟","🐬","🐳","🦈","🐊"],
};

/* ---------------- util ---------------- */
function h(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
function initials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
}
function escapeAttr(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
const escapeHtml = escapeAttr;

function downscaleImage(file, max) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const hgt = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = hgt;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, hgt);
      try {
        resolve(c.toDataURL("image/png"));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("gambar tidak bisa dibaca")); };
    img.src = url;
  });
}

function hueOf(str) {
  let hue = 0;
  for (const c of String(str)) hue = (hue * 31 + c.charCodeAt(0)) % 360;
  return hue;
}
function avatarEl(name, extra = "", group = false, photo = null) {
  const a = h("div", "avatar " + extra);
  const hue = hueOf(name);
  a.style.background = `linear-gradient(160deg, hsl(${hue} 70% 62%), hsl(${(hue + 32) % 360} 68% 48%))`;
  if (group) a.classList.add("grp");
  if (photo) {
    const img = document.createElement("img");
    img.src = photo;
    img.alt = name;
    img.loading = "lazy";
    img.onerror = () => { img.remove(); a.textContent = initials(name); };
    a.appendChild(img);
    a.classList.add("has-photo");
  } else {
    a.textContent = initials(name);
  }
  return a;
}

function livePeerFor(thread) {
  if (!thread || thread.kind !== "dm") return null;
  return S.peers.find((p) => p.id === thread.id) || null;
}
function threadName(thread) {
  const p = livePeerFor(thread);
  return (p && p.name) || thread.name;
}
/** Foto thread: avatar grup sendiri, atau avatar live peer untuk DM. */
function threadPhoto(thread) {
  if (!thread) return null;
  if (thread.kind === "group") return thread.avatar || null;
  const p = livePeerFor(thread);
  return (p && p.avatar) || null;
}

// Foto peer disimpan di localStorage supaya avatar tetap tampil di riwayat
// grup walau pengirimnya sedang offline (daftar peer hanya berisi yang online).
const PEER_PHOTOS_KEY = "dekat.peerPhotos";
let peerPhotos = (() => {
  try {
    const obj = JSON.parse(window.localStorage.getItem(PEER_PHOTOS_KEY) || "{}");
    return obj && typeof obj === "object" ? obj : {};
  } catch (_) {
    return {};
  }
})();

function rememberPeerPhotos(list) {
  let changed = false;
  for (const p of list || []) {
    if (p && p.id && typeof p.avatar === "string" && p.avatar && peerPhotos[p.id] !== p.avatar) {
      peerPhotos[p.id] = p.avatar;
      changed = true;
    }
  }
  if (!changed) return;
  try {
    window.localStorage.setItem(PEER_PHOTOS_KEY, JSON.stringify(peerPhotos));
  } catch (_) {}
}

/** Foto pengirim: dari peer yang online, atau cache terakhir yang tersimpan. */
function peerPhoto(id) {
  const p = S.peers.find((x) => x.id === id);
  if (p && p.avatar) return p.avatar;
  return peerPhotos[id] || null;
}

function mergePeers(incoming) {
  const prev = new Map(S.peers.map((p) => [p.id, p]));
  const merged = (incoming || []).map((p) => {
    const old = prev.get(p.id) || {};
    return {
      ...p,
      name: p.name || old.name || String(p.id).slice(0, 6),
      avatar: p.avatar !== undefined ? p.avatar : (old.avatar || null),
    };
  });
  rememberPeerPhotos(merged);
  return merged;
}

function isBlocked(id) {
  return (S.blocked || []).includes(id);
}

function statusDot(status, online = true) {
  return h("span", "dot " + (online ? status || "online" : "offline"));
}
function statusLabel(p) {
  return p.online ? (STATUS_LABEL[p.status] || tr("status.online")) : tr("status.offline");
}
function avatarWithDot(av, dot) {
  const wrap = h("div", "avatar-wrap");
  wrap.appendChild(av);
  if (dot) wrap.appendChild(dot);
  return wrap;
}
const pad = (n) => String(n).padStart(2, "0");
const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function months() { return S.settings.lang === "en" ? MONTHS_EN : MONTHS_ID; }
function fmtTime(ts) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function dayName(d) {
  const id = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const en = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return (S.settings.lang === "en" ? en : id)[d.getDay()];
}
function fmtListTime(ts) {
  if (!ts) return "";
  const d = new Date(ts), now = new Date();
  if (d.toDateString() === now.toDateString()) return fmtTime(ts);
  const y = new Date(now.getTime() - 864e5);
  if (d.toDateString() === y.toDateString()) return S.settings.lang === "en" ? "Yesterday" : "Kemarin";
  const diff = (now - d) / 864e5;
  if (diff < 7) return dayName(d);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`;
}

/**
 * Label pemisah tanggal di dalam chat: hanya tanggal + jam, tanpa simbol.
 */
function sepLabel(ts) {
  const d = new Date(ts), now = new Date();
  const time = fmtTime(ts);
  const today = S.settings.lang === "en" ? "Today" : "Hari ini";
  const yest = S.settings.lang === "en" ? "Yesterday" : "Kemarin";
  if (d.toDateString() === now.toDateString()) return `${today} ${time}`;
  const y = new Date(now.getTime() - 864e5);
  if (d.toDateString() === y.toDateString()) return `${yest} ${time}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  if (sameYear) return `${d.getDate()} ${months()[d.getMonth()]} ${time}`;
  return `${d.getDate()} ${months()[d.getMonth()]} ${d.getFullYear()} ${time}`;
}

/* ---------------- render ---------------- */
// Warna aksen untuk teks di atas bubble masuk (mis. nama pengirim pada
// kutipan reply). Kalau aksennya terlalu dekat dengan warna bubble — seperti
// hitam di tema gelap — pakai warna teks bubble supaya tetap terbaca.
function accentTextColor(accent, bubbleBg, fallback) {
  const norm = (v) => {
    const hex = String(v || "").toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(hex)) return hex;
    if (/^#[0-9a-f]{3}$/.test(hex)) return "#" + hex.slice(1).split("").map((c) => c + c).join("");
    return null;
  };
  const a = norm(accent);
  const b = norm(bubbleBg);
  if (!a || !b) return accent;
  const lum = (hex) => {
    const lin = (i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  const ratio = (hi + 0.05) / (lo + 0.05);
  return ratio < 3 ? fallback : accent;
}
function applySettings() {
  const s = S.settings;
  document.documentElement.dataset.theme = s.theme === "dark" ? "dark" : "light";
  $("app").dataset.theme = s.theme === "dark" ? "dark" : "light";
  const root = document.documentElement.style;
  const accent = s.accent || "#0b84ff";
  root.setProperty("--accent", accent);
  root.setProperty("--bg-bubble-out", s.bubble_out || accent);
  // Pada tema gelap, aksen gelap membuat ikon menyatu dengan latar. Pakai
  // aksen terang untuk ikon agar tetap terlihat. Hal yang sama berlaku untuk
  // teks aksen (mis. nama pengirim pada kutipan reply).
  const dark = s.theme === "dark";
  const hex = String(accent).toLowerCase();
  const isDarkAccent = /^#(0[0-9a-f]|1[0-9a-f]|2[0-9a-f]|3[0-9a-f])/.test(hex);
  root.setProperty("--icon-accent", dark && isDarkAccent ? "#f5f5f7" : accent);
  const bubbleIn = s.bubble_in || (dark ? "#3a3a3c" : "#e9e9eb");
  root.setProperty("--accent-contrast", accentTextColor(accent, bubbleIn, dark ? "#fff" : "#000"));
  if (s.bubble_in) root.setProperty("--bg-bubble-in", s.bubble_in);
  else root.removeProperty("--bg-bubble-in");
  root.setProperty("--radius", (Number(s.radius) || 18) + "px");
  root.setProperty("--scale", String(Number(s.scale) || 1));
  root.setProperty("--sidebar-w", (Number(s.sidebar) || 300) + "px");
  document.documentElement.lang = s.lang || "id";
}

function renderMe() {
  if (!S.me) return;
  $("me-name").textContent = S.me.name;
  const av = $("me-avatar");
  const dot = $("me-dot");
  av.innerHTML = "";
  if (S.me.avatar) {
    const img = document.createElement("img");
    img.src = S.me.avatar;
    img.alt = S.me.name;
    img.onerror = () => { img.remove(); av.textContent = initials(S.me.name); };
    av.appendChild(img);
    av.classList.add("has-photo");
  } else {
    av.textContent = initials(S.me.name);
    av.classList.remove("has-photo");
  }
  av.style.background = `linear-gradient(160deg,#0a84ff,#5e5ce6)`;
  const st = S.me.status || "online";
  if (dot) dot.className = "dot " + st;
  $("me-status-dot").style.background = `var(--${st === "dnd" ? "dnd" : st})`;
  $("me-status-text").textContent = STATUS_LABEL[st] || tr("status.online");
}

function threadUnread(thread) {
  return (thread.unread > 0) || thread.manual_unread;
}

/** Pratinjau sidebar; status mengetik mengalahkan preview pesan. */
function threadPreview(thread) {
  const who = S.typing.get(thread.id);
  if (who !== undefined) {
    return {
      text: thread.kind === "group"
        ? tr("chat.typing.name", { name: who })
        : tr("chat.typing"),
      typing: true,
    };
  }
  return { text: thread.preview || tr("empty.nomsg"), typing: false };
}

function renderThreads() {
  const ul = $("threads");
  ul.innerHTML = "";
  const q = S.filter.toLowerCase();
  const list = S.threads.filter((th) => !q || threadName(th).toLowerCase().includes(q));
  if (!list.length) {
    ul.appendChild(h("li", "list-empty", q ? tr("empty.search.none") : tr("empty.chats.none")));
    return;
  }
  for (const th of list) {
    const isActive = th.id === S.active && !S.settings.home;
    const li = h("li", "thread" + (isActive ? " active" : "") + (threadUnread(th) ? " has-unread" : ""));
    li.dataset.id = th.id;
    const name = threadName(th);
    const locked = th.kind === "dm" && isBlocked(th.id);
    const av = avatarEl(name, "", th.kind === "group", threadPhoto(th));
    const p = S.peers.find((x) => x.id === th.id);
    const dot = th.kind === "dm" && p ? statusDot(p.status, p.online) : null;
    li.appendChild(avatarWithDot(av, dot));

    const main = h("div", "tmain");
    const row = h("div", "trow");
    row.appendChild(h("span", "tname", name + (locked ? " 🔒" : "")));
    if (threadUnread(th)) {
      const b = h("span", "unread" + (th.unread > 0 ? "" : " dot-only"), th.unread > 0 ? String(th.unread) : "");
      row.appendChild(b);
    }
    row.appendChild(h("span", "time", fmtListTime(th.last_ts)));
    main.appendChild(row);
    const pv = threadPreview(th);
    main.appendChild(h("div", "preview" + (pv.typing ? " typing" : ""), pv.text));
    li.appendChild(main);
    li.onclick = () => openThread(th.id);
    li.oncontextmenu = (e) => { e.preventDefault(); showThreadMenu(e, th); };
    ul.appendChild(li);
  }
}

function renderPeers() {
  const ul = $("peer-list");
  ul.innerHTML = "";
  const known = new Set(S.threads.map((th) => th.id));
  const q = S.filter.toLowerCase();
  const visible = S.peers.filter((p) => !isBlocked(p.id));
  const list = visible.filter((p) => !known.has(p.id) && (!q || p.name.toLowerCase().includes(q)));
  if (!list.length) {
    ul.appendChild(h("li", "list-empty", visible.length ? tr("empty.peers.all") : tr("empty.peers.search")));
    return;
  }
  for (const p of list) {
    const li = h("li", "thread peer-row");
    const av = avatarEl(p.name, "", false, p.avatar || null);
    li.appendChild(avatarWithDot(av, statusDot(p.status, p.online)));
    const main = h("div", "tmain");
    const row = h("div", "trow");
    row.appendChild(h("span", "tname", p.name));
    main.appendChild(row);
    main.appendChild(h("div", "preview", statusLabel(p) + " · " + p.os));
    li.appendChild(main);
    li.onclick = async () => {
      const th = await invoke("open_dm", { peerId: p.id });
      await refreshThreads();
      openThread(th.id);
    };
    li.oncontextmenu = (e) => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        {
          label: tr("menu.block"),
          danger: true,
          run: async () => {
            try {
              S.blocked = await invoke("set_blocked", { peerId: p.id, blocked: true });
              await refreshThreads();
              toast(tr("block.on"), p.name);
            } catch (err) {
              toast(tr("block.fail"), String(err));
            }
          },
        },
      ]);
    };
    ul.appendChild(li);
  }
}

/** Tampilkan Home saja, atau panel chat saja. */
function setView(home) {
  S.settings.home = home;
  $("home").hidden = !home;
  $("panel-head").hidden = home;
  $("messages").hidden = home;
  $("chatbar").hidden = home || !S.active;
  $("reply-bar").hidden = home || !S.replyTo;
  // Call bar hanya disembunyikan saat Home. Jangan pernah dipaksa tampil:
  // elemen itu ada sejak awal (hidden) dan hanya panggilan yang menampilkannya.
  const callbar = document.querySelector(".callbar");
  if (home && callbar) callbar.hidden = true;
  if (home) {
    const v = $("home-version");
    if (v && !v.textContent) {
      invoke("app_version").then((ver) => { v.textContent = "v" + ver; }).catch(() => {});
    }
  }
}

function renderHeader() {
  const th = S.threads.find((x) => x.id === S.active);
  if (!th || S.settings.home) {
    $("head-name").textContent = "Dekat";
    $("head-status").textContent = "—";
    const av = $("head-avatar");
    av.className = "avatar sm";
    av.textContent = "?";
    av.style.background = "";
    $("chatbar").hidden = true;
    return;
  }
  $("chatbar").hidden = false;
  const name = threadName(th);
  $("head-name").textContent = name;
  const av = $("head-avatar");
  const photo = threadPhoto(th);
  av.className = "avatar sm" + (th.kind === "group" ? " grp" : "");
  av.innerHTML = "";
  const hue = hueOf(name);
  av.style.background = `linear-gradient(160deg, hsl(${hue} 70% 62%), hsl(${(hue + 32) % 360} 68% 48%))`;
  if (photo) {
    const img = document.createElement("img");
    img.src = photo;
    img.alt = name;
    img.onerror = () => { img.remove(); av.textContent = initials(name); };
    av.appendChild(img);
    av.classList.add("has-photo");
  } else {
    av.textContent = initials(name);
  }

  const st = $("head-status");
  const who = S.typing.get(th.id);
  if (who !== undefined) {
    st.className = "head-status typing";
    st.textContent = th.kind === "group"
      ? tr("chat.typing.name", { name: who })
      : tr("chat.typing");
    return;
  }
  st.className = "head-status";
  if (th.kind === "group") {
    const online = S.peers.filter((p) => th.members.includes(p.id) && p.online).length;
    st.textContent = tr("chat.members", { n: th.members.length, online });
  } else if (th.kind === "broadcast") {
    st.textContent = tr("chat.broadcast");
  } else {
    if (isBlocked(th.id)) {
      st.textContent = tr("chat.blocked");
      return;
    }
    const p = S.peers.find((x) => x.id === th.id);
    st.innerHTML = "";
    if (p) {
      const dotStatus = p.online ? (p.status || "online") : "offline";
      const sq = h("span", "sq");
      sq.style.background = `var(--${dotStatus})`;
      st.appendChild(sq);
      st.appendChild(h("span", "", statusLabel(p)));
    } else {
      st.textContent = tr("status.offline");
    }
  }
}

function humanSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
  return (n / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

function fileIcon(name) {
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (["png", "jpg", "jpeg", "jfif", "jpe", "gif", "webp", "heic"].includes(ext)) return "🖼";
  if (["mp4", "mkv", "mov", "webm"].includes(ext)) return "🎬";
  if (["mp3", "wav", "flac", "ogg", "m4a"].includes(ext)) return "🎵";
  if (["pdf"].includes(ext)) return "📕";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "🗜";
  if (["doc", "docx", "txt", "md"].includes(ext)) return "📄";
  if (["xls", "xlsx", "csv"].includes(ext)) return "📊";
  if (["apk"].includes(ext)) return "📦";
  return "📎";
}

const fileProgress = new Map(); // msgId -> {sentBytes,totalBytes}
const imgCache = new Map(); // path -> data URL

function isImageAttachment(a) {
  if (!a || !a.path) return false;
  const ext = (a.name.split(".").pop() || "").toLowerCase();
  return ["png", "jpg", "jpeg", "jfif", "jpe", "gif", "webp"].includes(ext);
}

function imageCard(m) {
  const a = m.attachment;
  const wrap = h("div", "img-card");
  wrap.dataset.msg = m.id;

  const cached = imgCache.get(a.path);
  if (cached) {
    const img = h("img", "chat-img");
    img.src = cached;
    img.alt = a.name;
    img.onclick = () => openLightbox(cached, a.name);
    wrap.appendChild(img);
    return wrap;
  }

  const ph = h("div", "img-loading", tr("file.loading"));
  wrap.appendChild(ph);
  invoke("read_image", { path: a.path })
    .then((dataUrl) => {
      imgCache.set(a.path, dataUrl);
      ph.remove();
      const img = h("img", "chat-img");
      img.src = dataUrl;
      img.alt = a.name;
      img.onclick = () => openLightbox(dataUrl, a.name);
      wrap.appendChild(img);
    })
    .catch((err) => {
      ph.textContent = tr("file.imgFail");
      ph.title = String(err);
      wrap.appendChild(fileCard(m));
    });
  return wrap;
}

/** Lightbox dengan zoom (wheel / tombol) dan geser (drag). */
function openLightbox(src, name) {
  const box = $("lightbox");
  box.innerHTML = "";
  const bar = h("div", "lightbox-bar");
  const nm = h("div", "lb-name", name || "");
  const zOut = h("button", "", "−");
  const zReset = h("button", "", "1:1");
  const zIn = h("button", "", "+");
  const closeBtn = h("button", "", "✕");
  zOut.title = "Zoom out"; zIn.title = "Zoom in"; zReset.title = "Reset"; closeBtn.title = tr("btn.close");
  bar.append(nm, zOut, zReset, zIn, closeBtn);

  const img = h("img");
  img.src = src;
  img.alt = name || "";
  img.style.maxWidth = "92vw";
  img.style.maxHeight = "86vh";
  box.append(bar, img);

  let scale = 1, tx = 0, ty = 0;
  const apply = () => {
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    box.classList.toggle("zoomed", scale !== 1);
  };
  const zoomAt = (factor, cx, cy) => {
    const next = Math.min(8, Math.max(0.2, scale * factor));
    const rect = img.getBoundingClientRect();
    const ox = cx - (rect.left + rect.width / 2);
    const oy = cy - (rect.top + rect.height / 2);
    const k = next / scale;
    tx -= ox * (k - 1);
    ty -= oy * (k - 1);
    scale = next;
    apply();
  };

  let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
  const onMove = (e) => {
    if (!dragging) return;
    tx = ox + (e.clientX - sx);
    ty = oy + (e.clientY - sy);
    apply();
  };
  const onUp = () => { dragging = false; box.classList.remove("panning"); };

  const onKey = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); closeLb(); }
    else if (e.key === "+" || e.key === "=") zoomAt(1.2, window.innerWidth / 2, window.innerHeight / 2);
    else if (e.key === "-") zoomAt(0.85, window.innerWidth / 2, window.innerHeight / 2);
  };

  const closeLb = () => {
    box.hidden = true;
    box.innerHTML = "";
    box.onwheel = null;
    box.onmousedown = null;
    box.ondblclick = null;
    box.onclick = null;
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
    window.removeEventListener("keydown", onKey);
  };

  box.onwheel = (e) => {
    e.preventDefault();
    zoomAt(e.deltaY > 0 ? 0.88 : 1.14, e.clientX, e.clientY);
  };
  box.onmousedown = (e) => {
    if (e.target.closest(".lightbox-bar")) return;
    dragging = true;
    sx = e.clientX; sy = e.clientY; ox = tx; oy = ty;
    box.classList.add("panning");
  };
  box.ondblclick = () => zoomAt(scale > 1 ? 0.5 : 2, window.innerWidth / 2, window.innerHeight / 2);
  zIn.onclick = () => zoomAt(1.25, window.innerWidth / 2, window.innerHeight / 2);
  zOut.onclick = () => zoomAt(0.8, window.innerWidth / 2, window.innerHeight / 2);
  zReset.onclick = () => { scale = 1; tx = 0; ty = 0; apply(); };
  closeBtn.onclick = closeLb;
  box.onclick = (e) => { if (e.target === box) closeLb(); };
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
  window.addEventListener("keydown", onKey);
  box.hidden = false;
}

function fileCard(m) {
  const a = m.attachment;
  const card = h("div", "file-card");
  card.dataset.msg = m.id;
  card.appendChild(h("div", "file-icon", fileIcon(a.name)));
  const meta = h("div", "file-meta");
  meta.appendChild(h("div", "file-name", a.name));
  const pr = fileProgress.get(m.id);
  const sub = h("div", "file-sub");
  if (pr && pr.totalBytes) {
    sub.textContent = `${humanSize(pr.sentBytes)} / ${humanSize(pr.totalBytes)}`;
  } else {
    sub.textContent = humanSize(a.size) + (a.path ? "" : " · " + tr("file.waiting"));
  }
  meta.appendChild(sub);
  const bar = h("div", "file-bar");
  const fill = h("div", "file-bar-fill");
  const pct = pr && pr.totalBytes ? Math.min(100, (pr.sentBytes / pr.totalBytes) * 100) : (a.path ? 100 : 0);
  fill.style.width = pct + "%";
  bar.appendChild(fill);
  meta.appendChild(bar);
  card.appendChild(meta);
  if (a.path) {
    const open = h("button", "file-open", tr("file.open"));
    open.onclick = (e) => {
      e.stopPropagation();
      invoke("open_path", { path: a.path }).catch((err) => toast(tr("file.openFail"), String(err)));
    };
    card.appendChild(open);
  }
  card.onclick = () => {
    if (a.path) invoke("open_path", { path: a.path }).catch((err) => toast(tr("file.openFail"), String(err)));
    else toast(tr("file.notReady"), tr("file.notReadyHint"));
  };
  return card;
}

const CLOCK_ICON =
  '<svg class="tick wait" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">' +
  '<circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
  '<path d="M8 4.7V8l2.3 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
  '</svg>';

function tickHtml(m) {
  if (m.read) return `${tr("msg.read")} <span class="tick read">✓✓</span>`;
  if (m.delivered) return `${tr("msg.delivered")} <span class="tick">✓✓</span>`;
  if (m.queued) return `${tr("msg.queued")} ${CLOCK_ICON}`;
  return `${tr("msg.sent")} <span class="tick">✓</span>`;
}

// Id pesan yang dititipkan outbox (peer offline). Event `lc://msg` bisa datang
// sebelum hasil invoke("send"), jadi id disimpan dulu lalu diterapkan saat
// pesannya muncul di daftar.
const pendingQueued = new Set();

function markQueued(threadId, id) {
  pendingQueued.add(id);
  const arr = S.messages.get(threadId) || [];
  const m = arr.find((x) => x.id === id);
  if (!m) return;
  m.queued = true;
  pendingQueued.delete(id);
  const el = document.querySelector(`.meta[data-for="${id}"][data-last="1"]`);
  if (el) el.innerHTML = tickHtml(m);
}

const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"']+)/gi;
const LINK_TAIL_RE = /[.,;:!?)\]}]+$/;

/** Teks jadi node aman; URL jadi link clickable (garis bawah, tanpa ikon). */
function renderBodyInto(container, text) {
  container.innerHTML = "";
  const src = String(text || "");
  let last = 0;
  let match;
  URL_RE.lastIndex = 0;
  while ((match = URL_RE.exec(src)) !== null) {
    const raw = match[0];
    if (match.index > last) {
      container.appendChild(document.createTextNode(src.slice(last, match.index)));
    }
    const tail = (raw.match(LINK_TAIL_RE) || [""])[0];
    const urlText = tail ? raw.slice(0, raw.length - tail.length) : raw;
    const href = urlText.startsWith("www.") ? "https://" + urlText : urlText;
    const a = document.createElement("a");
    a.href = href;
    a.textContent = urlText;
    a.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      invoke("open_path", { path: href }).catch(() => {
        try { window.open(href, "_blank"); } catch (_) {}
      });
    };
    container.appendChild(a);
    if (tail) container.appendChild(document.createTextNode(tail));
    last = match.index + raw.length;
  }
  if (last < src.length) container.appendChild(document.createTextNode(src.slice(last)));
}

function bubbleRow(m, cont, showSender, group, animate, endsRun) {
  const row = h("div", "row" + (m.mine ? " me" : "") + (cont ? " cont" : "") + (animate ? " anim" : ""));
  row.dataset.msg = m.id;
  row.oncontextmenu = (e) => {
    e.preventDefault();
    showMessageMenu(e, m);
  };
  const stack = h("div", "stack");
  // Chat grup: foto pengirim di baris pertama rangkaian, baris lanjutan diberi
  // spacer selebar avatar supaya gelembung tetap sejajar.
  if (group && !m.mine) {
    row.classList.add("grp");
    row.appendChild(cont ? h("div", "msg-avatar-gap") : avatarEl(m.from_name, "msg-avatar", false, peerPhoto(m.from_id)));
  }
  if (showSender && !m.mine && group && !cont) stack.appendChild(h("div", "sender", m.from_name));

  if (m.reply_to) {
    const q = h("div", "reply-quote");
    q.appendChild(h("div", "reply-quote-name", m.reply_to.from_name || ""));
    q.appendChild(h("div", "reply-quote-text", (m.reply_to.body || "").slice(0, 120)));
    stack.appendChild(q);
  }

  if (m.attachment) {
    stack.appendChild(isImageAttachment(m.attachment) ? imageCard(m) : fileCard(m));
  } else {
    const b = h("div", "bubble");
    // Tangkai hanya di pesan terakhir sebuah rangkaian (iMessage/WhatsApp).
    if (endsRun) b.classList.add("tail");
    renderBodyInto(b, m.body);
    stack.appendChild(b);
  }

  const reactions = m.reactions || [];
  const groups = new Map();
  for (const r of reactions) groups.set(r.emoji, (groups.get(r.emoji) || 0) + 1);
  if (groups.size) {
    const rrow = h("div", "reactions has");
    for (const [emoji, count] of groups) {
      const mine = reactions.some((r) => r.emoji === emoji && r.from_id === S.me.id);
      const chip = h("button", "reaction-chip" + (mine ? " mine" : ""), `${emoji} ${count}`);
      chip.title = mine ? tr("msg.removeReaction") : tr("msg.addReaction");
      chip.onclick = (e) => {
        e.stopPropagation();
        toggleReaction(m, emoji);
      };
      rrow.appendChild(chip);
    }
    stack.appendChild(rrow);
  }

  row.appendChild(stack);
  return row;
}

/** Id pesan terakhir milik sendiri (tempat indikator baca dipasang). */
function lastMineId(list) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].mine) return list[i].id;
  }
  return null;
}

function renderMessages() {
  const box = $("messages");
  box.innerHTML = "";
  const th = S.threads.find((x) => x.id === S.active);
  if (!th) {
    const e = h("div", "empty");
    e.innerHTML = `<div class="empty-icon">💬</div><div>${escapeHtml(tr("empty.pick"))}</div><div class="empty-sub">${escapeHtml(tr("empty.lan"))}</div>`;
    box.appendChild(e);
    return;
  }
  const list = S.messages.get(th.id) || [];
  if (!list.length) {
    const e = h("div", "empty");
    e.innerHTML = `<div class="empty-icon">👋</div><div>${escapeHtml(tr("empty.nomsg"))}</div><div class="empty-sub">${escapeHtml(tr("empty.sayhi"))}</div>`;
    box.appendChild(e);
    return;
  }
  const lastMine = lastMineId(list);
  let prev = null;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const next = list[i + 1] || null;
    const newDay = !prev || new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString();
    if (newDay) box.appendChild(h("div", "sep", sepLabel(m.ts)));
    const cont = !!prev && !newDay && prev.from_id === m.from_id && (m.ts - prev.ts) < 120000;
    // Rangkaian berakhir kalau pesan berikutnya beda pengirim / beda hari / jeda jauh.
    const endsRun = !next || next.from_id !== m.from_id ||
      new Date(next.ts).toDateString() !== new Date(m.ts).toDateString() ||
      (next.ts - m.ts) >= 120000;
    // Hanya pesan yang benar-benar baru: belum pernah tampil dan usianya masih
    // muda. Membuka chat lama karena itu tidak memicu animasi untuk seluruh
    // riwayat.
    const fresh = !S.seen.has(m.id) && (Date.now() - m.ts) < 5000;
    box.appendChild(bubbleRow(m, cont, true, th.kind === "group", fresh, endsRun));
    S.seen.add(m.id);
    prev = m;
  }
  if (S.seen.size > 5000) S.seen.clear();
  // Status terkirim/dibaca hanya pada pesan sendiri yang terakhir — kalau di
  // semua bubble, daftar pesan penuh teks "Dibaca".
  if (lastMine) {
    const row = box.querySelector(`.row[data-msg="${lastMine}"]`);
    const m = list.find((x) => x.id === lastMine);
    if (row && m) {
      const meta = h("div", "meta");
      meta.dataset.for = m.id;
      meta.dataset.last = "1";
      meta.innerHTML = tickHtml(m);
      row.appendChild(meta);
    }
  }
  box.scrollTop = box.scrollHeight;
}

function renderAll() {
  renderMe();
  renderThreads();
  renderPeers();
  renderHeader();
  if (!S.settings.home) renderMessages();
}

/* ---------------- actions ---------------- */
async function refreshThreads() {
  const b = await invoke("bootstrap");
  S.threads = b.threads;
  S.peers = mergePeers(b.peers);
  S.blocked = b.blocked || [];
  S.me = b.me;
  renderThreads();
  renderPeers();
  renderHeader();
  const active = S.threads.find((x) => x.id === S.active);
  if (active) {
    const blocked = active.kind === "dm" && isBlocked(active.id);
    $("input").disabled = blocked;
    $("btn-send").disabled = blocked;
    $("btn-attach").disabled = blocked;
    $("input").placeholder = blocked
      ? tr("chat.placeholder.blocked")
      : tr("chat.placeholder", { name: threadName(active) });
    updateSendState();
  }
}

async function openThread(id) {
  const prevId = S.active;
  if (prevId && prevId !== id) {
    S.drafts.set(prevId, $("input").value);
    clearReply();
  }
  setView(false);
  S.active = id;
  await invoke("set_active", { threadId: id });
  const msgs = await invoke("messages", { threadId: id, limit: 500 });
  S.messages.set(id, msgs);
  const th = S.threads.find((x) => x.id === id);
  if (th) { th.unread = 0; th.manual_unread = false; }
  await invoke("mark_read", { threadId: id }).catch(() => {});
  renderThreads();
  renderHeader();
  renderMessages();
  $("input").value = S.drafts.get(id) || "";
  const blocked = !!(th && th.kind === "dm" && isBlocked(th.id));
  if (blocked) {
    $("input").value = "";
    $("input").disabled = true;
    $("btn-send").disabled = true;
    $("btn-attach").disabled = true;
  } else {
    $("input").disabled = false;
    $("btn-send").disabled = false;
    $("btn-attach").disabled = false;
  }
  autosize();
  updateSendState();
  $("input").placeholder = blocked
    ? tr("chat.placeholder.blocked")
    : (th ? tr("chat.placeholder", { name: threadName(th) }) : "iMessage");
  if (!blocked) $("input").focus();
}

/** Kembali ke Home (logo, deskripsi, tombol update) seperti WhatsApp. */
function goHome() {
  setView(true);
  S.active = null;
  invoke("set_active", { threadId: null }).catch(() => {});
  renderThreads();
  renderHeader();
}

async function sendMessage() {
  const input = $("input");
  const body = input.value.trim();
  if (!body || !S.active) return;
  if (isBlocked(S.active)) {
    return toast(tr("chat.blocked"), tr("chat.placeholder.blocked"));
  }
  const replyTo = S.replyTo;
  const threadId = S.active;
  input.value = "";
  S.drafts.delete(S.active);
  autosize();
  updateSendState();
  try {
    const res = await invoke("send", { threadId, body, replyTo });
    if (replyTo) clearReply();
    if (res && res.queued && res.id) markQueued(threadId, res.id);
  } catch (err) {
    toast(tr("msg.failSend"), String(err));
  }
  stopTyping();
}

function updateSendState() {
  const i = $("input");
  $("btn-send").classList.toggle("ready", !i.disabled && !!i.value.trim());
}
function autosize() {
  const i = $("input");
  i.style.height = "auto";
  i.style.height = Math.min(110, i.scrollHeight) + "px";
}

let autoIdle = false;
let idleTimer = null;
let lastActivityAt = 0;
const IDLE_MS = 5 * 60 * 1000;

function scheduleAutoIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!S.me || S.me.status !== "online") return;
    autoIdle = true;
    S.me.status = "idle";
    renderMe();
    invoke("set_status", { status: "idle" }).catch(() => {});
  }, IDLE_MS);
}

function markActivity() {
  const now = Date.now();
  if (now - lastActivityAt < 1000) return;
  lastActivityAt = now;
  if (autoIdle && S.me) {
    autoIdle = false;
    S.me.status = "online";
    renderMe();
    invoke("set_status", { status: "online" }).catch(() => {});
  }
  scheduleAutoIdle();
}

function setManualStatus(status) {
  autoIdle = false;
  if (S.me) {
    S.me.status = status;
    renderMe();
  }
  invoke("set_status", { status }).catch(() => {});
  scheduleAutoIdle();
}

let typingTimer = null;
function startTyping() {
  if (!S.active) return;
  invoke("typing", { threadId: S.active, on: true }).catch(() => {});
  clearTimeout(typingTimer);
  typingTimer = setTimeout(stopTyping, 2500);
}
function stopTyping() {
  clearTimeout(typingTimer);
  if (!S.active) return;
  invoke("typing", { threadId: S.active, on: false }).catch(() => {});
}

function setScale(v) {
  const s = Math.min(1.6, Math.max(0.5, Math.round(v * 100) / 100));
  S.settings.scale = s;
  applySettings();
  invoke("set_setting", { key: "scale", value: String(s) }).catch(() => {});
  toast(tr("settings.scale"), Math.round(s * 100) + "%", "zoom");
}

function setTheme(theme) {
  S.settings.theme = theme;
  applySettings();
  invoke("set_setting", { key: "theme", value: theme }).catch(() => {});
}

function setLang(lang) {
  S.settings.lang = lang === "en" ? "en" : "id";
  applySettings();
  invoke("set_setting", { key: "lang", value: S.settings.lang }).catch(() => {});
  syncStaticText();
  renderAll();
  // Modal pengaturan yang sedang terbuka ikut berganti bahasa, tanpa perlu
  // ditutup lalu dibuka lagi.
  if (!$("modal").hidden && $("modal-box").classList.contains("settings")) {
    settingsModal(S.settingsTab);
  }
}

function setSidebarWidth(px) {
  const w = Math.max(200, Math.min(520, Math.round(px)));
  S.settings.sidebar = w;
  applySettings();
  invoke("set_setting", { key: "sidebar", value: String(w) }).catch(() => {});
}

/** Teks statis di index.html (toolbar, label bagian) diperbarui sesuai bahasa. */
function syncStaticText() {
  $("home-desc").textContent = tr("app.tagline");
  $("search").placeholder = tr("search");
  $("btn-home").title = tr("nav.home");
  $("btn-settings").title = tr("nav.settings");
  $("btn-new").title = tr("nav.new");
  $("btn-call").title = tr("chat.call");
  $("btn-info").title = tr("chat.info");
  $("btn-attach").title = tr("chat.attach");
  $("btn-emoji").title = tr("chat.emoji");
  $("btn-send").title = tr("chat.send");
  $("home-new").textContent = tr("home.newChat");
  $("home-update").textContent = tr("home.check");
  $("home-settings").textContent = tr("home.settings");
  document.querySelectorAll(".section-label").forEach((el, i) => {
    el.textContent = i === 0 ? tr("section.chats") : tr("section.peers");
  });
}

/* ---------------- ui kecil ---------------- */
function toast(title, body, key) {
  if (key) {
    const prev = document.querySelector(`.toast[data-key="${key}"]`);
    if (prev) {
      const b = prev.querySelector(".t-body");
      if (b && body) b.textContent = body;
      return;
    }
  }
  const el = h("div", "toast");
  if (key) el.dataset.key = key;
  const box = h("div", "");
  box.appendChild(h("div", "t-title", title));
  if (body) box.appendChild(h("div", "t-body", body));
  el.appendChild(box);
  $("toasts").appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function showMenu(x, y, items) {
  const m = $("ctx-menu");
  m.innerHTML = "";
  for (const it of items) {
    const b = h("button", it.danger ? "danger" : "", it.label);
    b.onclick = () => { m.hidden = true; it.run(); };
    m.appendChild(b);
  }
  m.style.left = Math.min(x, window.innerWidth - 210) + "px";
  m.style.top = Math.min(y, window.innerHeight - items.length * 36 - 12) + "px";
  m.hidden = false;
}

function replyPreview(m) {
  if (m.attachment) return "📎 " + m.attachment.name;
  return (m.body || "").slice(0, 120);
}

function setReplyTo(m) {
  const name = m.mine ? (S.me.name || "") : (m.from_name || "");
  S.replyTo = { id: m.id, from_name: name, body: replyPreview(m) };
  $("reply-bar-name").textContent = tr("chat.reply", { name });
  $("reply-bar-text").textContent = S.replyTo.body;
  $("reply-bar").hidden = false;
  $("input").focus();
}

function clearReply() {
  S.replyTo = null;
  const bar = $("reply-bar");
  if (bar) bar.hidden = true;
}

function showMessageMenu(e, m) {
  const menu = $("ctx-menu");
  menu.innerHTML = "";
  const emojis = h("div", "ctx-emojis");
  ["👍", "❤️", "😂", "😮", "😢", "🙏"].forEach((emoji) => {
    const mine = (m.reactions || []).some(
      (r) => r.emoji === emoji && r.from_id === S.me.id
    );
    const b = h("button", "ctx-emoji" + (mine ? " on" : ""), emoji);
    b.onclick = () => {
      menu.hidden = true;
      toggleReaction(m, emoji);
    };
    emojis.appendChild(b);
  });
  menu.appendChild(emojis);
  const items = [
    { label: tr("msg.reply"), run: () => setReplyTo(m) },
    { label: tr("msg.copy"), run: () => { navigator.clipboard.writeText(m.body || "").catch(() => {}); } },
  ];
  if (m.mine) items.push({ label: tr("msg.deleteAll"), danger: true, run: () => deleteMessageForAll(m) });
  items.push({ label: tr("msg.deleteMe"), danger: true, run: () => deleteMessageForMe(m) });
  for (const it of items) {
    const b = h("button", it.danger ? "danger" : "", it.label);
    b.onclick = () => { menu.hidden = true; it.run(); };
    menu.appendChild(b);
  }
  menu.style.left = Math.min(e.clientX, window.innerWidth - 230) + "px";
  menu.style.top = Math.min(e.clientY, window.innerHeight - 260) + "px";
  menu.hidden = false;
}

async function toggleReaction(m, emoji) {
  const threadId = m.thread_id || S.active;
  if (!threadId) return;
  try {
    await invoke("toggle_reaction", { threadId, messageId: m.id, emoji });
  } catch (err) {
    toast(tr("msg.failReaction"), String(err));
  }
}

/** Hapus satu pesan hanya di perangkat ini ("delete for me"). */
async function deleteMessageForMe(m) {
  const threadId = m.thread_id || S.active;
  if (!threadId) return;
  try {
    const ok = await invoke("delete_message", { threadId, messageId: m.id });
    if (!ok) return toast(tr("msg.notFound"), tr("msg.maybeDeleted"));
    removeMessageLocal(threadId, m.id);
    toast(tr("msg.deletedMe"), tr("msg.deletedMe.sub"));
  } catch (err) {
    toast(tr("msg.failDelete"), String(err));
  }
}

/** Hapus untuk semua orang: peer ikut menghapus pesan ini. */
async function deleteMessageForAll(m) {
  const threadId = m.thread_id || S.active;
  if (!threadId) return;
  try {
    await invoke("delete_message_all", { threadId, messageId: m.id });
    removeMessageLocal(threadId, m.id);
    toast(tr("msg.deletedAll"), "");
  } catch (err) {
    toast(tr("msg.failDelete"), String(err));
  }
}

function removeMessageLocal(threadId, messageId) {
  const arr = S.messages.get(threadId) || [];
  S.messages.set(threadId, arr.filter((x) => x.id !== messageId));
  fileProgress.delete(messageId);
  if (S.active === threadId && !S.settings.home) renderMessages();
  refreshThreads().catch(() => {});
}

async function clearChatFlow(th) {
  const ok = await confirmModal({
    title: tr("clear.title"),
    body: tr("clear.body", { name: threadName(th) }),
    confirmLabel: tr("clear.ok"),
    danger: true,
    extraHtml: `<label class="pick" style="margin:6px 0">
        <input type="checkbox" id="cc-files"><span class="nm">${escapeHtml(tr("clear.files"))}</span>
      </label>`,
  });
  if (!ok) return;
  const delFiles = !!($("cc-files") && $("cc-files").checked);
  try {
    const n = await invoke("clear_chat", { threadId: th.id, deleteFiles: delFiles });
    S.messages.set(th.id, []);
    await refreshThreads();
    if (S.active === th.id) renderMessages();
    toast(tr("clear.done"), delFiles ? tr("clear.filesN", { n }) : tr("clear.filesKeep"));
  } catch (err) {
    toast(tr("clear.fail"), String(err));
  }
}

async function deleteConversationFlow(th) {
  const ok = await confirmModal({
    title: tr("delchat.title"),
    body: tr("delchat.body", { name: threadName(th) }),
    confirmLabel: tr("btn.delete"),
    danger: true,
  });
  if (!ok) return;
  try {
    await invoke("delete_conversation", { threadId: th.id });
    removeThreadLocal(th.id);
    toast(tr("delchat.done"), threadName(th));
  } catch (err) {
    toast(tr("delchat.fail"), String(err));
  }
}

async function toggleBlock(th) {
  const block = !isBlocked(th.id);
  try {
    S.blocked = await invoke("set_blocked", { peerId: th.id, blocked: block });
    await refreshThreads();
    if (S.active === th.id) openThread(th.id);
    toast(block ? tr("block.on") : tr("block.off"), threadName(th));
  } catch (err) {
    toast(tr("block.fail"), String(err));
  }
}

function showThreadMenu(e, th) {
  const unread = threadUnread(th);
  showMenu(e.clientX, e.clientY, [
    {
      label: unread ? tr("menu.read") : tr("menu.unread"),
      run: async () => {
        await invoke("set_unread", { threadId: th.id, unread: !unread });
        await refreshThreads();
      },
    },
    ...(th.kind === "group"
      ? [{ label: tr("menu.editGroup"), run: () => editGroupModal(th) }]
      : [
          {
            label: isBlocked(th.id) ? tr("menu.unblock") : tr("menu.block"),
            danger: !isBlocked(th.id),
            run: () => toggleBlock(th),
          },
          { label: tr("menu.deleteChat"), danger: true, run: () => deleteConversationFlow(th) },
        ]),
    { label: tr("menu.clearChat"), danger: true, run: () => clearChatFlow(th) },
  ]);
}

function openModal(html, cls) {
  $("modal-box").className = "modal" + (cls ? " " + cls : "");
  $("modal-box").innerHTML = html;
  $("modal").hidden = false;
}
function closeModal() { $("modal").hidden = true; }

function confirmModal({ title, body, confirmLabel = tr("btn.continue"), danger = false, extraHtml = "" }) {
  return new Promise((resolve) => {
    openModal(`
      <h3>${escapeAttr(title)}</h3>
      <div class="hint" style="margin:0 0 10px">${escapeAttr(body)}</div>
      ${extraHtml}
      <div class="actions">
        <button class="btn" id="cm-cancel">${escapeHtml(tr("btn.cancel"))}</button>
        <button class="btn ${danger ? "danger" : "primary"}" id="cm-ok">${escapeAttr(confirmLabel)}</button>
      </div>`);
    const done = (v) => { closeModal(); resolve(v); };
    $("cm-cancel").onclick = () => done(false);
    $("cm-ok").onclick = () => done(true);
  });
}

/* ---------------- modal: pairing (QR) ---------------- */
async function pairingModal() {
  let p;
  try {
    p = await invoke("pairing_qr");
  } catch (err) {
    return toast(tr("pair.failQr"), String(err));
  }
  openModal(`
    <div class="modal-head"><button class="modal-x" id="pr-x" title="${escapeAttr(tr("btn.close"))}">✕</button></div>
    <h3>${escapeHtml(tr("pair.title"))}</h3>
    <div class="hint" style="margin:0 0 10px">${escapeHtml(tr("pair.hint"))}</div>
    <div class="pair-qr">${p.svg}</div>
    <div class="pair-uri" id="pair-uri">${escapeAttr(p.uri)}</div>
    <label class="field" style="margin-top:10px">
      <span>${escapeHtml(tr("pair.code"))}</span>
      <input type="text" id="pair-input" placeholder="dekat://192.168.1.5:41234" autocomplete="off">
    </label>
    <div class="hint" id="pair-hint">${escapeHtml(tr("pair.same"))}</div>
    <div class="actions">
      <button class="btn" id="pair-copy">${escapeHtml(tr("pair.copy"))}</button>
      <button class="btn primary" id="pair-add">${escapeHtml(tr("pair.connect"))}</button>
    </div>`);
  $("pr-x").onclick = closeModal;

  $("pair-copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(p.uri);
      $("pair-hint").textContent = tr("pair.copied", { uri: p.uri });
    } catch (_) {
      $("pair-hint").textContent = p.uri;
    }
  };

  $("pair-add").onclick = async () => {
    const v = $("pair-input").value.trim();
    if (!v) return;
    $("pair-hint").textContent = tr("pair.connecting");
    try {
      const addr = await invoke("add_peer_uri", { uri: v });
      $("pair-hint").textContent = tr("pair.connected", { addr });
      S.peers = await invoke("peers");
      rememberPeerPhotos(S.peers);
      renderPeers();
    } catch (err) {
      $("pair-hint").textContent = tr("pair.fail", { e: String(err) });
    }
  };
}

/* ---------------- modal: pengaturan (bertab) ---------------- */
function settingsModal(initialTab) {
  if (!S.me) return;
  const tabs = [
    { id: "profile", label: tr("settings.profile") },
    { id: "general", label: tr("settings.general") },
    { id: "appearance", label: tr("settings.appearance") },
    { id: "about", label: tr("settings.about") },
  ];
  let current = initialTab || S.settingsTab || "profile";
  if (!tabs.some((x) => x.id === current)) current = "profile";
  S.settingsTab = current;
  openModal(`
    <div class="settings-head">
      <h3>${escapeHtml(tr("settings.title"))}</h3>
      <button class="modal-x" id="st-close-x" title="${escapeAttr(tr("btn.close"))}">✕</button>
    </div>
    <div class="settings-body">
      <nav class="settings-nav" id="st-nav">
        ${tabs.map((x) => `<button data-tab="${x.id}">${escapeHtml(x.label)}</button>`).join("")}
      </nav>
      <div class="settings-pane" id="st-pane"></div>
    </div>`, "settings");

  const pane = $("st-pane");
  $("st-close-x").onclick = closeModal;
  $("st-nav").onclick = (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    current = b.dataset.tab;
    S.settingsTab = current;
    paint();
  };

  function paint() {
    [...$("st-nav").children].forEach((b) => b.classList.toggle("on", b.dataset.tab === current));
    if (current === "profile") paintProfile();
    else if (current === "general") paintGeneral();
    else if (current === "appearance") paintAppearance();
    else paintAbout();
  }

  function paintProfile() {
    pane.innerHTML = `
      <h4>${escapeHtml(tr("settings.profile"))}</h4>
      <div class="profile-edit">
        <div class="avatar big me" id="pf-avatar">${escapeHtml(initials(S.me.name))}</div>
        <div class="profile-fields">
          <label class="field">
            <span>${escapeHtml(tr("settings.name"))}</span>
            <input type="text" id="pf-name" maxlength="32" value="${escapeAttr(S.me.name)}">
          </label>
          <div class="profile-actions">
            <button class="btn sm" id="pf-photo">${escapeHtml(tr("settings.photo"))}</button>
            <button class="btn sm" id="pf-photo-clear">${escapeHtml(tr("settings.photoClear"))}</button>
          </div>
          <div class="hint" id="pf-hint">${escapeHtml(tr("settings.nameHint"))}</div>
        </div>
      </div>`;
    const pfAv = $("pf-avatar");
    const paintPfAv = () => {
      pfAv.innerHTML = "";
      if (S.me.avatar) {
        const img = document.createElement("img");
        img.src = S.me.avatar;
        img.alt = S.me.name;
        pfAv.appendChild(img);
        pfAv.classList.add("has-photo");
      } else {
        pfAv.textContent = initials(S.me.name);
        pfAv.classList.remove("has-photo");
      }
    };
    paintPfAv();

    const saveName = async () => {
      const v = $("pf-name").value.trim();
      if (!v || v === S.me.name) return;
      try {
        S.me = await invoke("set_display_name", { name: v });
        renderMe();
        $("pf-hint").textContent = tr("settings.saved");
      } catch (err) {
        $("pf-hint").textContent = tr("settings.fail", { e: String(err) });
      }
    };
    $("pf-name").onblur = saveName;
    $("pf-name").onkeydown = (e) => { if (e.key === "Enter") saveName(); };

    $("pf-photo").onclick = () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/png,image/jpeg,image/webp,image/gif";
      input.onchange = async () => {
        const f = input.files && input.files[0];
        if (!f) return;
        try {
          const dataUrl = await downscaleImage(f, 128);
          S.me = await invoke("set_my_avatar", { dataBase64: dataUrl });
          paintPfAv();
          renderMe();
          renderThreads();
          $("pf-hint").textContent = tr("settings.photoSaved");
        } catch (err) {
          $("pf-hint").textContent = tr("settings.fail", { e: String(err) });
        }
      };
      input.click();
    };
    $("pf-photo-clear").onclick = async () => {
      try {
        S.me = await invoke("clear_my_avatar");
        paintPfAv();
        renderMe();
        renderThreads();
        $("pf-hint").textContent = tr("settings.photoCleared");
      } catch (err) {
        $("pf-hint").textContent = tr("settings.fail", { e: String(err) });
      }
    };
  }

  function paintGeneral() {
    pane.innerHTML = `
      <h4>${escapeHtml(tr("settings.language"))}</h4>
      <div class="row-line"><span>${escapeHtml(tr("settings.language"))}</span>
        <select id="st-lang">
          <option value="id">Bahasa Indonesia</option>
          <option value="en">English</option>
        </select>
      </div>
      <h4>${escapeHtml(tr("settings.startup"))}</h4>
      <div class="row-line"><span>${escapeHtml(tr("settings.startup"))}</span>
        <label class="toggle"><input type="checkbox" id="st-autostart"><span class="track"></span></label>
      </div>
      <div class="hint">${escapeHtml(tr("settings.startupHint"))}</div>
      <h4>${escapeHtml(tr("settings.files"))}</h4>
      <div class="row-line"><span>${escapeHtml(tr("settings.files"))}</span>
        <button class="btn sm" id="pf-files">${escapeHtml(tr("settings.filesOpen"))}</button>
      </div>
      <div class="hint" id="pf-files-path">…</div>
      <h4>${escapeHtml(tr("settings.pairing"))}</h4>
      <div class="row-line"><span>${escapeHtml(tr("settings.pairing"))}</span>
        <button class="btn sm" id="pf-pair">${escapeHtml(tr("settings.pairingBtn"))}</button>
      </div>
      <div class="row-line"><span>${escapeHtml(tr("blocked.title"))}</span>
        <button class="btn sm" id="pf-blocked">${escapeHtml(tr("blocked.manage", { n: (S.blocked || []).length }))}</button>
      </div>`;

    $("st-lang").value = S.settings.lang || "id";
    $("st-lang").onchange = (e) => { setLang(e.target.value); paint(); };

    invoke("autostart_enabled")
      .then((on) => { const el = $("st-autostart"); if (el) el.checked = !!on; })
      .catch(() => {});
    $("st-autostart").onchange = async (e) => {
      const on = e.target.checked;
      try {
        await invoke("set_autostart", { enabled: on });
        toast(tr("settings.startup"), on ? tr("toast.startupOn") : tr("toast.startupOff"));
      } catch (err) {
        e.target.checked = !on;
        toast(tr("toast.startupFail"), String(err));
      }
    };

    invoke("storage_info")
      .then((si) => {
        const el = $("pf-files-path");
        if (el) el.textContent = si.filesDir;
      })
      .catch(() => {});
    $("pf-files").onclick = async () => {
      try {
        const p = await invoke("open_files_dir");
        await invoke("open_path", { path: p });
      } catch (err) {
        toast(tr("file.openFail"), String(err));
      }
    };
    $("pf-pair").onclick = pairingModal;
    $("pf-blocked").onclick = blockedModal;
  }

  function paintAppearance() {
    const s = S.settings;
    const colors = ["#0b84ff", "#34c759", "#ff375f", "#af52de", "#ff9f0a", "#5e5ce6", "#2c2c2e", "#00c7be"];
    pane.innerHTML = `
      <h4>${escapeHtml(tr("settings.theme"))}</h4>
      <div class="row-line"><span>${escapeHtml(tr("settings.theme"))}</span>
        <select id="st-theme">
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
      <div class="row-line"><span>${escapeHtml(tr("settings.accent"))}</span>
        <div class="swatches" id="st-colors">${colors.map((c) => `<button data-c="${c}" style="background:${c}" aria-pressed="${c === (s.bubble_out || s.accent)}"></button>`).join("")}</div>
      </div>
      <div class="row-line"><span>${escapeHtml(tr("settings.radius"))}</span>
        <input type="range" id="st-radius" min="6" max="22" step="1" value="${s.radius}">
      </div>
      <div class="row-line"><span>${escapeHtml(tr("settings.scale"))}</span>
        <input type="range" id="st-scale" min="0.5" max="1.6" step="0.05" value="${s.scale}">
      </div>
      <div class="hint">${escapeHtml(tr("settings.scaleHint"))}</div>
      <div class="row-line"><span>${escapeHtml(tr("settings.sidebar"))}</span>
        <input type="range" id="st-sidebar" min="200" max="520" step="2" value="${s.sidebar}">
      </div>`;

    $("st-theme").value = s.theme;
    $("st-theme").onchange = (e) => { setTheme(e.target.value); paint(); };
    $("st-colors").onclick = (e) => {
      const c = e.target.dataset.c;
      if (!c) return;
      [...$("st-colors").children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.c === c)));
      S.settings.accent = c;
      S.settings.bubble_out = c;
      applySettings();
      invoke("set_setting", { key: "accent", value: c }).catch(() => {});
      invoke("set_setting", { key: "bubble_out", value: c }).catch(() => {});
    };
    $("st-radius").oninput = (e) => {
      S.settings.radius = Number(e.target.value);
      applySettings();
      invoke("set_setting", { key: "radius", value: String(S.settings.radius) }).catch(() => {});
    };
    $("st-scale").oninput = (e) => {
      S.settings.scale = Number(e.target.value);
      applySettings();
      invoke("set_setting", { key: "scale", value: String(S.settings.scale) }).catch(() => {});
    };
    $("st-sidebar").oninput = (e) => setSidebarWidth(Number(e.target.value));
  }

  function paintAbout() {
    pane.innerHTML = `
      <h4>${escapeHtml(tr("settings.about"))}</h4>
      <div class="row-line"><span>${escapeHtml(tr("settings.version"))} <b id="st-version">…</b></span>
        <button class="btn sm" id="st-update">${escapeHtml(tr("settings.check"))}</button>
      </div>
      <div class="hint" id="st-update-hint">${escapeHtml(tr("settings.checkHint"))}</div>
      <h4>${escapeHtml(tr("settings.changelog"))}</h4>
      <div class="hint" style="margin:0 0 8px">${escapeHtml(tr("settings.changelogHint"))}</div>
      ${changelogHtml(
        changelogEntries().sort((a, b) => compareVersion(b.version, a.version)),
        true
      )}`;
    let pendingUpdate = null;
    invoke("app_version")
      .then((v) => { const el = $("st-version"); if (el) el.textContent = "v" + v; })
      .catch(() => {});
    $("st-update").onclick = async () => {
      const btn = $("st-update");
      const hint = $("st-update-hint");
      if (pendingUpdate) {
        btn.disabled = true;
        btn.textContent = tr("settings.downloading");
        hint.textContent = tr("settings.downloadingHint", { v: pendingUpdate.latest });
        try {
          await invoke("install_update", {
            url: pendingUpdate.downloadUrl,
            assetName: pendingUpdate.assetName,
          });
          hint.textContent = tr("settings.installStarted");
        } catch (err) {
          btn.disabled = false;
          btn.textContent = tr("settings.download", { v: pendingUpdate.latest });
          hint.textContent = tr("settings.updateFail", { e: String(err) });
        }
        return;
      }
      btn.disabled = true;
      btn.textContent = tr("settings.checking");
      hint.textContent = tr("settings.contacting");
      try {
        const u = await invoke("check_update");
        if (!u.available) {
          hint.textContent = tr("settings.upToDate", { v: u.current });
          btn.textContent = tr("settings.check");
        } else if (!u.downloadUrl) {
          hint.textContent = tr("settings.noAsset", { v: u.latest });
          btn.textContent = tr("settings.check");
        } else {
          pendingUpdate = u;
          hint.textContent = tr("settings.updateAvailable", { v: u.latest });
          btn.textContent = tr("settings.download", { v: u.latest });
        }
      } catch (err) {
        hint.textContent = tr("settings.checkFail", { e: String(err) });
        btn.textContent = tr("settings.check");
      } finally {
        btn.disabled = false;
      }
    };
  }

  paint();
}

function blockedModal() {
  const ids = S.blocked || [];
  const rows = ids.map((id) => {
    const p = S.peers.find((x) => x.id === id);
    const name = p ? p.name : String(id).slice(0, 10);
    return `<div class="row-line"><span>${escapeAttr(name)}</span>
      <button class="btn sm" data-unblock="${escapeAttr(id)}">${escapeHtml(tr("menu.unblock"))}</button></div>`;
  }).join("");
  openModal(`
    <div class="modal-head"><button class="modal-x" id="bl-x" title="${escapeAttr(tr("btn.close"))}">✕</button></div>
    <h3>${escapeHtml(tr("blocked.title"))}</h3>
    ${ids.length ? rows : `<div class="hint">${escapeHtml(tr("blocked.empty"))}</div>`}
    <div class="hint">${escapeHtml(tr("blocked.note"))}</div>
    <div class="actions"><button class="btn primary" id="bl-done">${escapeHtml(tr("btn.close"))}</button></div>`);
  $("bl-x").onclick = closeModal;
  $("bl-done").onclick = closeModal;
  document.querySelectorAll("[data-unblock]").forEach((b) => {
    b.onclick = async () => {
      try {
        S.blocked = await invoke("set_blocked", { peerId: b.dataset.unblock, blocked: false });
        await refreshThreads();
        blockedModal();
        toast(tr("block.off"), "");
      } catch (err) {
        toast(tr("block.fail"), String(err));
      }
    };
  });
}

/* ---------------- modal: chat / grup baru ---------------- */
function newChatModal() {
  const dmWith = new Set(S.threads.filter((x) => x.kind === "dm").map((x) => x.id));
  const avail = S.peers.filter((p) => !isBlocked(p.id)).sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  if (!avail.length) {
    openModal(`<div class="modal-head"><button class="modal-x" id="nc-close-x" title="${escapeAttr(tr("btn.close"))}">✕</button></div>
      <h3>${escapeHtml(tr("new.title"))}</h3><div class="hint">${escapeHtml(tr("new.noPeers"))}</div>
      <div class="actions"><button class="btn primary" id="nc-close">${escapeHtml(tr("btn.ok"))}</button></div>`);
    $("nc-close").onclick = closeModal;
    $("nc-close-x").onclick = closeModal;
    return;
  }
  openModal(`<div class="modal-head"><button class="modal-x" id="nc-close-x" title="${escapeAttr(tr("btn.close"))}">✕</button></div>
    <h3>${escapeHtml(tr("new.title"))}</h3>
    <div class="hint" style="margin:0 0 8px">${escapeHtml(tr("new.hint"))}</div>
    <div id="nc-list">${avail.map((p) => `<label class="pick${p.online ? "" : " off"}"><input type="checkbox" value="${p.id}"${p.online ? "" : " disabled"}><span class="nm">${escapeAttr(p.name)}</span><span class="hint" style="margin:0">${p.online ? p.os : tr("status.offline")}${dmWith.has(p.id) ? " · " + tr("new.exists") : ""}</span></label>`).join("")}</div>
    <div class="row-line"><span>${escapeHtml(tr("new.groupName"))}</span><input type="text" id="nc-name" placeholder="${escapeAttr(tr("new.groupPlaceholder"))}"></div>
    <div class="actions"><button class="btn" id="nc-cancel">${escapeHtml(tr("btn.cancel"))}</button><button class="btn primary" id="nc-ok">${escapeHtml(tr("new.create"))}</button></div>`);
  $("nc-close-x").onclick = closeModal;
  $("nc-cancel").onclick = closeModal;
  $("nc-ok").onclick = async () => {
    const ids = [...$("nc-list").querySelectorAll("input:checked")].map((i) => i.value);
    if (!ids.length) return;
    try {
      if (ids.length === 1) {
        const th = await invoke("open_dm", { peerId: ids[0] });
        closeModal();
        await refreshThreads();
        openThread(th.id);
      } else {
        const th = await invoke("create_group", { name: $("nc-name").value, members: ids });
        closeModal();
        await refreshThreads();
        openThread(th.id);
      }
    } catch (err) {
      toast(tr("block.fail"), String(err));
    }
  };
}

/* ---------------- modal: edit grup (admin) ---------------- */
function removeThreadLocal(id) {
  S.threads = S.threads.filter((th) => th.id !== id);
  S.messages.delete(id);
  if (S.active === id) {
    S.active = null;
    invoke("set_active", { threadId: null }).catch(() => {});
    const next = S.threads[0];
    if (next && !S.settings.home) openThread(next.id);
    else { setView(true); renderHeader(); }
  }
  renderThreads();
  renderPeers();
}

function editGroupModal(thread) {
  if (!thread) return;
  const th = S.threads.find((x) => x.id === thread.id) || thread;
  const meId = S.me.id;
  const isAdmin = !th.creator || th.creator === meId;

  const nameOf = (id) => {
    if (id === meId) return S.me.name || "";
    const p = S.peers.find((x) => x.id === id);
    return p ? p.name : String(id).slice(0, 10);
  };

  const candidates = th.members.slice();
  if (isAdmin) {
    for (const p of S.peers) {
      if (!candidates.includes(p.id)) candidates.push(p.id);
    }
  }

  const rows = candidates.map((id) => {
    const isMember = th.members.includes(id);
    const self = id === meId;
    const isCreator = th.creator === id;
    const p = S.peers.find((x) => x.id === id);
    const online = self || !!(p && p.online);
    const note = isCreator ? tr("editGroup.creator") : online ? (p ? p.os : "") : tr("status.offline");
    return `<label class="pick${online ? "" : " off"}">
      <input type="checkbox" value="${escapeAttr(id)}"${isMember ? " checked" : ""}${!isAdmin || self ? " disabled" : ""}>
      <span class="nm">${escapeAttr(nameOf(id))}</span>
      <span class="hint" style="margin:0">${escapeAttr(note)}${isMember ? "" : " · " + tr("editGroup.notMember")}</span>
    </label>`;
  }).join("");

  openModal(`
    <div class="modal-head"><button class="modal-x" id="eg-close-x" title="${escapeAttr(tr("btn.close"))}">✕</button></div>
    <h3>${escapeHtml(tr("editGroup.title"))}</h3>
    <div class="profile-edit">
      <div class="avatar big grp" id="eg-avatar">${escapeHtml(initials(th.name))}</div>
      <div class="profile-fields">
        <label class="field"><span>${escapeHtml(tr("editGroup.name"))}</span>
          <input type="text" id="eg-name" maxlength="48" value="${escapeAttr(th.name)}"${isAdmin ? "" : " disabled"}>
        </label>
        <div class="profile-actions">
          <button class="btn sm" id="eg-photo"${isAdmin ? "" : " disabled"}>${escapeHtml(tr("editGroup.photoPick"))}</button>
          <button class="btn sm" id="eg-photo-clear"${isAdmin ? "" : " disabled"}>${escapeHtml(tr("editGroup.photoClear"))}</button>
        </div>
      </div>
    </div>
    <div class="hint" style="margin:12px 0 6px">${escapeHtml(tr("editGroup.members"))}</div>
    <div id="eg-list">${rows}</div>
    <div class="hint">${escapeHtml(isAdmin ? tr("editGroup.adminHint") : tr("editGroup.memberHint"))}</div>
    <div class="actions" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
      <button class="btn danger" id="eg-leave">${escapeHtml(tr("editGroup.leave"))}</button>
      ${isAdmin ? `<button class="btn danger" id="eg-delete">${escapeHtml(tr("editGroup.delete"))}</button>` : ""}
      <div style="display:flex;gap:8px;margin-left:auto">
        <button class="btn" id="eg-cancel">${escapeHtml(tr("btn.cancel"))}</button>
        ${isAdmin ? `<button class="btn primary" id="eg-save">${escapeHtml(tr("btn.save"))}</button>` : ""}
      </div>
    </div>`);

  const egAv = $("eg-avatar");
  let pendingAvatar = null;
  const paintEgAv = (src) => {
    egAv.innerHTML = "";
    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = th.name;
      egAv.appendChild(img);
      egAv.classList.add("has-photo");
    } else {
      egAv.textContent = initials(th.name);
      egAv.classList.remove("has-photo");
    }
  };
  paintEgAv(th.avatar || null);

  $("eg-close-x").onclick = closeModal;
  $("eg-cancel").onclick = closeModal;

  if (isAdmin) {
    $("eg-photo").onclick = () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/png,image/jpeg,image/webp,image/gif";
      input.onchange = async () => {
        const f = input.files && input.files[0];
        if (!f) return;
        try {
          pendingAvatar = await downscaleImage(f, 256);
          paintEgAv(pendingAvatar);
        } catch (_) {}
      };
      input.click();
    };
    $("eg-photo-clear").onclick = () => {
      pendingAvatar = "";
      paintEgAv(null);
    };

    $("eg-save").onclick = async () => {
      const ids = [...document.querySelectorAll("#eg-list input:checked")].map((i) => i.value);
      try {
        const upd = await invoke("update_group", {
          threadId: th.id,
          name: $("eg-name").value,
          members: ids,
          avatar: pendingAvatar,
        });
        closeModal();
        await refreshThreads();
        if (S.active === upd.id) renderHeader();
        toast(tr("editGroup.saved"), String(upd.members.length));
      } catch (err) {
        toast(tr("editGroup.saveFail"), String(err));
      }
    };

    $("eg-delete").onclick = async () => {
      const ok = await confirmModal({
        title: tr("editGroup.delTitle"),
        body: tr("editGroup.delBody", { name: th.name }),
        confirmLabel: tr("btn.delete"),
        danger: true,
      });
      if (!ok) return editGroupModal(th);
      try {
        await invoke("delete_group", { threadId: th.id });
        closeModal();
        removeThreadLocal(th.id);
        toast(tr("editGroup.delDone"), th.name);
      } catch (err) {
        toast(tr("editGroup.delFail"), String(err));
      }
    };
  }

  $("eg-leave").onclick = async () => {
    const ok = await confirmModal({
      title: tr("editGroup.leaveTitle"),
      body: tr("editGroup.leaveBody", { name: th.name }),
      confirmLabel: tr("editGroup.leaveBtn"),
      danger: true,
    });
    if (!ok) return editGroupModal(th);
    try {
      await invoke("leave_group", { threadId: th.id });
      closeModal();
      removeThreadLocal(th.id);
      toast(tr("editGroup.leaveDone"), th.name);
    } catch (err) {
      toast(tr("editGroup.leaveFail"), String(err));
    }
  };
}

/* ---------------- events dari Rust ---------------- */
async function wireEvents() {
  await listen("lc://msg", (ev) => {
    const { threadId, message, thread, notify } = ev.payload;
    if (!S.messages.has(threadId)) S.messages.set(threadId, []);
    const arr = S.messages.get(threadId);
    if (!arr.some((m) => m.id === message.id)) arr.push(message);
    if (pendingQueued.has(message.id)) {
      message.queued = true;
      pendingQueued.delete(message.id);
    }
    if (thread) {
      const i = S.threads.findIndex((x) => x.id === thread.id);
      if (i >= 0) S.threads[i] = thread; else S.threads.unshift(thread);
      S.threads.sort((a, b) => b.last_ts - a.last_ts);
    }
    if (S.active === threadId && !S.settings.home) {
      renderMessages();
      renderThreads();
      if (!message.mine) invoke("mark_read", { threadId }).catch(() => {});
    } else {
      renderThreads();
      if (notify) {
        toast(message.from_name, (message.body || "").slice(0, 90));
        document.title = "● " + baseTitle() + " — " + tr("toast.newMsg");
      }
    }
  });

  await listen("lc://ack", ({ payload }) => {
    for (const arr of S.messages.values()) {
      const m = arr.find((x) => x.id === payload.messageId);
      if (m) m.delivered = true;
    }
    const el = document.querySelector(`.meta[data-for="${payload.messageId}"][data-last="1"]`);
    if (el) el.innerHTML = tickHtml({ delivered: true, read: false });
  });

  await listen("lc://read", ({ payload }) => {
    const arr = S.messages.get(payload.threadId) || [];
    let changed = false;
    arr.forEach((m) => {
      if (m.mine && m.ts <= payload.upToTs && !m.read) {
        m.delivered = true;
        m.read = true;
        changed = true;
      }
    });
    if (!changed) return;
    const el = document.querySelector(`#messages .meta[data-for][data-last="1"]`);
    if (!el) return;
    const m = arr.find((x) => x.id === el.dataset.for);
    if (m) el.innerHTML = tickHtml(m);
  });

  await listen("lc://reaction", ({ payload }) => {
    const arr = S.messages.get(payload.threadId) || [];
    const m = arr.find((x) => x.id === payload.messageId);
    if (!m) return;
    m.reactions = m.reactions || [];
    const i = m.reactions.findIndex(
      (r) => r.from_id === payload.from && r.emoji === payload.emoji
    );
    if (payload.add && i < 0) {
      m.reactions.push({
        emoji: payload.emoji,
        from_id: payload.from,
        from_name: payload.fromName || "",
      });
    } else if (!payload.add && i >= 0) {
      m.reactions.splice(i, 1);
    }
    if (S.active === payload.threadId && !S.settings.home) renderMessages();
  });

  await listen("lc://msg-deleted", ({ payload }) => {
    removeMessageLocal(payload.threadId, payload.messageId);
  });

  await listen("lc://typing", ({ payload }) => {
    const key = payload.threadId;
    clearTimeout(S.typingTimers.get(key));
    if (payload.on) {
      const p = S.peers.find((x) => x.id === payload.from);
      S.typing.set(key, p ? p.name : "");
      S.typingTimers.set(key, setTimeout(() => {
        S.typing.delete(key);
        renderThreads();
        if (S.active === key) renderHeader();
      }, 4000));
    } else {
      S.typing.delete(key);
    }
    // Sidebar ikut menampilkan status mengetik, bukan hanya header.
    renderThreads();
    if (S.active === key) renderHeader();
  });

  await listen("lc://peers", ({ payload }) => {
    S.peers = mergePeers(payload.peers);
    renderPeers();
    renderHeader();
    renderThreads();
  });

  await listen("lc://my-status", ({ payload }) => {
    if (!S.me || !payload || !payload.status) return;
    autoIdle = false;
    S.me.status = payload.status;
    renderMe();
    scheduleAutoIdle();
  });

  await listen("lc://group-updated", ({ payload }) => {
    const thread = payload.thread;
    if (!thread) return;
    const i = S.threads.findIndex((x) => x.id === thread.id);
    if (i >= 0) S.threads[i] = thread;
    else S.threads.unshift(thread);
    S.threads.sort((a, b) => b.last_ts - a.last_ts);
    renderThreads();
    renderHeader();
    toast(tr("toast.groupUpdated"), thread.name);
  });

  await listen("lc://group-removed", ({ payload }) => {
    removeThreadLocal(payload.threadId);
    toast(tr("toast.groupRemoved"), tr("toast.groupRemovedHint"));
  });

  await listen("lc://group-deleted", ({ payload }) => {
    removeThreadLocal(payload.threadId);
    toast(tr("toast.groupDeleted"), tr("toast.groupDeletedHint"));
  });

  await listen("lc://open-thread", ({ payload }) => {
    if (payload && payload.threadId) openThread(payload.threadId);
  });

  await listen("lc://file-sent", ({ payload }) => {
    const arr = S.messages.get(payload.threadId) || [];
    if (!arr.some((m) => m.id === payload.message.id)) arr.push(payload.message);
    S.messages.set(payload.threadId, arr);
    if (S.active === payload.threadId && !S.settings.home) renderMessages();
    refreshThreads().catch(() => {});
  });

  await listen("lc://file-offer", ({ payload }) => {
    const { threadId, message, thread } = payload;
    const arr = S.messages.get(threadId) || [];
    if (!arr.some((m) => m.id === message.id)) arr.push(message);
    S.messages.set(threadId, arr);
    if (thread) {
      const i = S.threads.findIndex((x) => x.id === thread.id);
      if (i >= 0) S.threads[i] = thread; else S.threads.unshift(thread);
      S.threads.sort((a, b) => b.last_ts - a.last_ts);
    }
    if (S.active === threadId && !S.settings.home) renderMessages();
    renderThreads();
    toast(`📎 ${message.from_name}`, tr("toast.fileIn", { name: message.attachment.name }));
  });

  await listen("lc://file-progress", ({ payload }) => {
    fileProgress.set(payload.id, { sentBytes: payload.sentBytes, totalBytes: payload.totalBytes });
    document.querySelectorAll(`.file-card[data-msg="${payload.id}"] .file-sub`).forEach((el) => {
      el.textContent = `${humanSize(payload.sentBytes)} / ${humanSize(payload.totalBytes)}`;
    });
    document.querySelectorAll(`.file-card[data-msg="${payload.id}"] .file-bar-fill`).forEach((el) => {
      const pct = payload.totalBytes ? Math.min(100, (payload.sentBytes / payload.totalBytes) * 100) : 0;
      el.style.width = pct + "%";
    });
  });

  await listen("lc://file-received", ({ payload }) => {
    const arr = S.messages.get(payload.threadId) || [];
    const i = arr.findIndex((m) => m.id === payload.message.id);
    if (i >= 0) arr[i] = payload.message; else arr.push(payload.message);
    S.messages.set(payload.threadId, arr);
    fileProgress.delete(payload.message.id);
    if (S.active === payload.threadId && !S.settings.home) renderMessages();
  });

  await listen("lc://file-failed", ({ payload }) => {
    toast(tr("file.failed"), `${payload.name || payload.id}: ${payload.reason}`);
  });

  const clearDragOver = () => {
    const box = document.getElementById("messages");
    if (box) box.classList.remove("drag-over");
  };

  await listen("tauri://drag-drop", async (ev) => {
    clearDragOver();
    const paths = (ev.payload && ev.payload.paths) || [];
    if (!paths.length) return;
    if (!S.active) return toast(tr("toast.pickChat"), tr("file.dropHint"));
    const th = S.threads.find((x) => x.id === S.active);
    if (th && th.kind !== "dm") return toast(tr("file.dmOnly"), tr("file.dmOnlyHint"));
    for (const path of paths) {
      try {
        await invoke("send_file_path", { threadId: S.active, path });
      } catch (err) {
        toast(tr("file.sendFail"), String(err));
      }
    }
  });
  await listen("tauri://drag-enter", () => {
    document.getElementById("messages").classList.add("drag-over");
  });
  await listen("tauri://drag-leave", clearDragOver);
  window.addEventListener("drop", clearDragOver);
  window.addEventListener("dragend", clearDragOver);
  window.addEventListener("blur", clearDragOver);

  await listen("lc://warn", ({ payload }) => toast(tr("toast.info"), payload.message));
}

/* ---------------- sidebar resize ---------------- */
function initSidebarResize() {
  const bar = $("sidebar-resizer");
  let startX = 0, startW = 0, dragging = false;
  bar.addEventListener("mousedown", (e) => {
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startW = S.settings.sidebar || 300;
    bar.classList.add("dragging");
    document.body.classList.add("resizing");
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    setSidebarWidth(startW + (e.clientX - startX));
  });
  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    bar.classList.remove("dragging");
    document.body.classList.remove("resizing");
  });
}

/* ---------------- boot ---------------- */
/* ---------------- changelog: panel "Yang baru" + Pengaturan → Tentang ---------------- */
const CHANGELOG_SEEN_KEY = "dekat.changelogSeen";

function changelogEntries() {
  const list = Array.isArray(window.DEKAT_CHANGELOG) ? window.DEKAT_CHANGELOG : [];
  return list.filter((e) => e && typeof e.version === "string" && (Array.isArray(e.id) || Array.isArray(e.en)));
}

function versionParts(v) {
  return String(v).replace(/^v/i, "").split(/[.\-+ ]/).map((n) => parseInt(n, 10) || 0);
}

/** Bandingkan versi "0.10.0" > "0.9.9" (numerik, bukan per huruf). */
function compareVersion(a, b) {
  const pa = versionParts(a);
  const pb = versionParts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

function changelogBullets(entry) {
  const lang = S.settings.lang === "en" ? "en" : "id";
  const list = Array.isArray(entry[lang]) && entry[lang].length ? entry[lang] : entry.id;
  return Array.isArray(list) ? list : [];
}

function changelogHtml(entries, inline) {
  if (!entries.length) return `<p class="changelog-empty">${escapeHtml(tr("changelog.empty"))}</p>`;
  const blocks = entries.map((e) => `
    <div class="changelog-entry">
      <div class="changelog-ver">v${escapeHtml(e.version)}${
        e.date ? `<span class="changelog-date">${escapeHtml(e.date)}</span>` : ""
      }</div>
      <ul>${changelogBullets(e).map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>
    </div>`).join("");
  return `<div class="changelog-list${inline ? " inline" : ""}">${blocks}</div>`;
}

/** Daftar versi yang sudah pernah dilihat; `null` berarti belum pernah ada panel. */
function readSeenVersions() {
  try {
    const raw = window.localStorage.getItem(CHANGELOG_SEEN_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : null;
  } catch {
    return null;
  }
}

function writeSeenVersions(list) {
  try {
    window.localStorage.setItem(CHANGELOG_SEEN_KEY, JSON.stringify(list));
  } catch {
    /* localStorage penuh/diblokir: panel tetap jalan, hanya tidak diingat */
  }
}

/** Panel yang bisa ditutup, isinya catatan rilis versi yang belum dilihat. */
function changelogPanel(entries) {
  const title = entries.length === 1
    ? tr("changelog.title", { v: entries[0].version })
    : tr("changelog.titleAll");
  openModal(`
    <h3>${escapeHtml(title)}</h3>
    ${changelogHtml(entries, false)}
    <div class="hint" style="margin:0 0 12px">${escapeHtml(tr("changelog.hint"))}</div>
    <div class="actions">
      <button class="btn primary" id="cl-ok">${escapeHtml(tr("btn.close"))}</button>
    </div>`, "changelog");
  $("cl-ok").onclick = () => closeModal();
}

/**
 * Dipanggil sekali saat boot. `returningUser` berarti app ini sudah pernah
 * dipakai (ada riwayat chat/peer), jadi belum adanya kunci "sudah dilihat"
 * dibaca sebagai update pertama, bukan install baru.
 */
async function changelogAfterUpdate(returningUser) {
  const all = changelogEntries();
  if (!all.length) return;
  let version = "";
  try {
    version = String(await invoke("app_version"));
  } catch {
    return; // versi tidak diketahui: jangan menebak, panel dilewati
  }
  const known = all.filter((e) => compareVersion(e.version, version) <= 0);
  const seen = readSeenVersions();
  if (seen === null && !returningUser) {
    // Install baru: belum ada update, cukup tandai sudah dilihat.
    writeSeenVersions(known.map((e) => e.version));
    return;
  }
  const shown = seen || [];
  const unseen = known
    .filter((e) => !shown.includes(e.version))
    .sort((a, b) => compareVersion(b.version, a.version));
  if (!unseen.length) return;
  changelogPanel(unseen);
  writeSeenVersions(shown.concat(unseen.map((e) => e.version)));
}

async function boot() {
  const b = await invoke("bootstrap");
  S.me = b.me;
  S.threads = b.threads;
  S.peers = mergePeers(b.peers);
  S.blocked = b.blocked || [];
  S.settings = Object.assign(S.settings, b.settings || {});
  // Selalu mulai di Home, bukan langsung ke chat terakhir.
  S.settings.home = true;
  S.settings.lang = S.settings.lang === "en" ? "en" : "id";
  applySettings();
  syncStaticText();
  setView(true);
  renderAll();
  await wireEvents();
  initSidebarResize();

  const input = $("input");

  let mentionState = null;
  const mentionPop = $("mention-pop");
  const hideMentions = () => { mentionState = null; mentionPop.hidden = true; };
  const maybeMentions = () => {
    const th = S.threads.find((x) => x.id === S.active);
    if (!th || th.kind !== "group") return hideMentions();
    const pos = input.selectionStart == null ? input.value.length : input.selectionStart;
    const before = input.value.slice(0, pos);
    const m = before.match(/@([^@\s]*)$/);
    if (!m) return hideMentions();
    const q = m[1].toLowerCase();
    const members = th.members
      .filter((id) => id !== S.me.id)
      .map((id) => {
        const p = S.peers.find((x) => x.id === id);
        return { id, name: p ? p.name : String(id).slice(0, 6), online: !!(p && p.online) };
      })
      .filter((x) => x.name.toLowerCase().includes(q))
      .slice(0, 6);
    if (!members.length) return hideMentions();
    mentionState = { start: pos - m[0].length, end: pos };
    mentionPop.innerHTML = members
      .map((x) => `<button class="mention-item" data-id="${escapeAttr(x.id)}">${escapeAttr(x.name)}<span class="sub">${x.online ? tr("status.online") : tr("status.offline")}</span></button>`)
      .join("");
    const r = input.getBoundingClientRect();
    mentionPop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 220)) + "px";
    mentionPop.style.top = Math.max(8, r.top - Math.min(210, members.length * 34 + 10) - 6) + "px";
    mentionPop.hidden = false;
  };
  mentionPop.onclick = (e) => {
    const b2 = e.target.closest("[data-id]");
    if (!b2 || !mentionState) return;
    const p = S.peers.find((x) => x.id === b2.dataset.id);
    if (!p) return hideMentions();
    const before = input.value.slice(0, mentionState.start);
    const after = input.value.slice(mentionState.end);
    const text = "@" + p.name + " ";
    input.value = before + text + after;
    const caret = before.length + text.length;
    input.setSelectionRange(caret, caret);
    hideMentions();
    input.focus();
    autosize();
    updateSendState();
  };

  input.addEventListener("input", () => { autosize(); updateSendState(); startTyping(); maybeMentions(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideMentions();
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  $("btn-send").onclick = sendMessage;
  $("reply-bar-x").onclick = clearReply;
  $("messages").addEventListener("dblclick", (e) => {
    if (!S.active) return;
    if (e.target.closest(".reactions, .img-card, .file-card")) return;
    const arr = S.messages.get(S.active) || [];
    const row = e.target.closest(".row");
    const m = row ? arr.find((x) => x.id === row.dataset.msg) : arr[arr.length - 1];
    if (m) setReplyTo(m);
  });

  ["mousemove", "mousedown", "keydown", "wheel", "touchstart", "focus"].forEach((ev) =>
    window.addEventListener(ev, markActivity, { passive: true })
  );
  scheduleAutoIdle();
  $("search").addEventListener("input", (e) => { S.filter = e.target.value; renderThreads(); renderPeers(); });
  $("btn-new").onclick = newChatModal;
  $("btn-settings").onclick = settingsModal;
  $("btn-home").onclick = goHome;
  $("home-new").onclick = newChatModal;
  $("home-settings").onclick = () => settingsModal("profile");
  // "Cek update" langsung membuka Pengaturan → Tentang, bukan tab terakhir.
  $("home-update").onclick = () => settingsModal("about");
  $("btn-attach").onclick = async () => {
    if (!S.active) return toast(tr("toast.pickChat"), tr("toast.attachNeed"));
    if (isBlocked(S.active)) return toast(tr("chat.blocked"), tr("chat.placeholder.blocked"));
    try {
      const r = await invoke("send_file", { threadId: S.active });
      if (r === "dibatalkan") return;
    } catch (err) {
      toast(tr("file.sendFail"), String(err));
    }
  };
  $("btn-call").onclick = () => {
    const th = S.threads.find((x) => x.id === S.active);
    if (!th) return toast(tr("call.pick"), tr("call.needChat"));

    if (th.kind === "dm" && isBlocked(th.id)) {
      return toast(tr("call.blocked"), tr("call.blockedHint"));
    }
    const ids = th.kind === "dm" ? [th.id] : th.members && th.members.length ? th.members : [th.id];
    const online = ids.filter((id) => !isBlocked(id) && S.peers.some((p) => p.id === id && p.online));
    if (!online.length) return toast(tr("call.none"), tr("call.noneHint"));

    window.DekatCall.startCall(online, th.name);
  };
  $("btn-info").onclick = (e) => {
    const th = S.threads.find((x) => x.id === S.active);
    if (!th) return;
    const r = e.currentTarget.getBoundingClientRect();
    showMenu(r.right - 210, r.bottom + 6, [
      { label: tr("menu.threadInfo"), run: () => threadInfoModal(th) },
      ...(th.kind === "group"
        ? [{ label: tr("menu.editGroup"), run: () => editGroupModal(th) }]
        : [
            { label: isBlocked(th.id) ? tr("menu.unblock") : tr("menu.block"), danger: !isBlocked(th.id), run: () => toggleBlock(th) },
            { label: tr("menu.deleteChat"), danger: true, run: () => deleteConversationFlow(th) },
          ]),
      { label: tr("menu.clearChat"), danger: true, run: () => clearChatFlow(th) },
    ]);
  };

  function threadInfoModal(th) {
    openModal(`<div class="modal-head"><button class="modal-x" id="info-x" title="${escapeAttr(tr("btn.close"))}">✕</button></div>
      <h3>${escapeHtml(threadName(th))}</h3>
      <div class="row-line"><span>${escapeHtml(tr("info.type"))}</span><span>${escapeHtml(th.kind)}</span></div>
      <div class="row-line"><span>${escapeHtml(tr("info.id"))}</span><span>${escapeHtml(th.id)}</span></div>
      <div class="row-line"><span>${escapeHtml(tr("info.members"))}</span><span>${th.members.length || "-"}</span></div>
      <div class="hint">${escapeHtml(tr("info.hint"))}</div>
      <div class="actions"><button class="btn primary" id="info-ok">${escapeHtml(tr("btn.close"))}</button></div>`);
    $("info-ok").onclick = closeModal;
    $("info-x").onclick = closeModal;
  }

  const openStatusMenu = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    showMenu(r.left, r.bottom + 4, ["online", "idle", "dnd"].map((s) => ({
      label: STATUS_LABEL[s],
      run: () => setManualStatus(s),
    })));
  };
  $("status-btn").onclick = openStatusMenu;
  $("me-dot").onclick = openStatusMenu;

  // emoji: tab kategori + grid
  const pop = $("emoji-pop");
  let activeCat = "Sering";
  function renderEmojiPicker() {
    pop.innerHTML = `
      <div class="emoji-tabs">${Object.keys(EMOJI_GROUPS)
        .map((c) => `<button data-cat="${c}" class="${c === activeCat ? "on" : ""}">${c}</button>`)
        .join("")}</div>
      <div class="emoji-grid">${EMOJI_GROUPS[activeCat].map((e) => `<button data-e="${e}">${e}</button>`).join("")}</div>`;
  }
  renderEmojiPicker();
  pop.onclick = (e) => {
    const b2 = e.target.closest("button");
    if (!b2) return;
    if (b2.dataset.cat) {
      activeCat = b2.dataset.cat;
      renderEmojiPicker();
      return;
    }
    if (!b2.dataset.e) return;
    input.value += b2.dataset.e;
    autosize();
    updateSendState();
    input.focus();
  };
  input.addEventListener("paste", async (ev) => {
    const th = S.threads.find((x) => x.id === S.active);
    if (!th) return;
    let path = null;
    try {
      path = await invoke("paste_image_from_clipboard");
    } catch (_) {
      path = null;
    }
    if (!path) return;
    ev.preventDefault();
    try {
      await invoke("send_file_path", { threadId: th.id, path });
    } catch (err) {
      toast(tr("file.sendFail"), String(err));
    }
  });

  $("btn-emoji").onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    pop.hidden = !pop.hidden;
    if (pop.hidden) return;
    // Picker menempel tepat di atas tombol emoji, rata kanan dengan tombol.
    const w = 340, hgt = 288;
    const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    const top = Math.max(8, r.top - hgt - 8);
    pop.style.left = left + "px";
    pop.style.top = top + "px";
  };

  document.addEventListener("mousedown", (e) => {
    if (!$("ctx-menu").hidden && !$("ctx-menu").contains(e.target)) $("ctx-menu").hidden = true;
    if (!pop.hidden && !pop.contains(e.target) && e.target.id !== "btn-emoji") pop.hidden = true;
    if (!mentionPop.hidden && !mentionPop.contains(e.target)) hideMentions();
  });
  $("modal").addEventListener("mousedown", (e) => { if (e.target.id === "modal") closeModal(); });

  window.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); setScale(S.settings.scale + 0.1); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); setScale(S.settings.scale - 0.1); }
    else if (e.key === "0") { e.preventDefault(); setScale(1); }
    else if (e.key.toLowerCase() === "k") { e.preventDefault(); $("search").focus(); }
  });
  window.addEventListener("wheel", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (!$("lightbox").hidden) return;
    e.preventDefault();
    setScale(S.settings.scale + (e.deltaY > 0 ? -0.1 : 0.1));
  }, { passive: false });

  // Esc: kembali ke Home (bukan menutup aplikasi).
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("lightbox").hidden) return;
    if (!$("modal").hidden) { closeModal(); return; }
    if (!pop.hidden) { pop.hidden = true; return; }
    if (!$("ctx-menu").hidden) { $("ctx-menu").hidden = true; return; }
    if (!S.settings.home) goHome();
  });

  document.title = baseTitle();
  window.addEventListener("focus", () => { document.title = baseTitle(); });

  if (window.DekatCall) {
    window.DekatCall.setNameResolver(
      (id) => (S.peers.find((p) => p.id === id) || {}).name || String(id).slice(0, 6)
    );
    window.DekatCall.setPhotoResolver((id) => peerPhoto(id));
    await window.DekatCall.init();
  }

  setInterval(refreshThreads, 15000); // sinkron ringan (presence/status)

  // Panel "Yang baru" muncul sekali di start pertama setelah update.
  await changelogAfterUpdate(
    S.threads.length > 0 || S.peers.length > 0 || S.blocked.length > 0
  ).catch(() => {});
}

boot().catch((err) => {
  document.body.innerHTML = `<pre style="padding:24px;font:13px monospace">Gagal start: ${err}</pre>`;
});
