#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! App desktop Dekat (Tauri v2). Frontend statis ada di `ui/`.

use dekat_core::proto::ReplyRef;
use dekat_core::{
    is_room, room_id, Attachment, Config, Event, Node, Status, Store, StoredMessage, Thread,
    BROADCAST,
};
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State};

mod nowplaying;

struct App {
    node: Node,
    store: Arc<Store>,
    /// thread yang sedang dibuka di UI (buat nentuin unread)
    active: Mutex<Option<String>>,
    data_dir: std::path::PathBuf,
    /// Generasi popup notifikasi, supaya timer auto-hide lama tidak menutup
    /// popup yang lebih baru.
    popup_gen: Mutex<u64>,
    /// Instance tes yang dijalankan dari Pengaturan (A/B test di satu PC).
    /// Disimpan sebagai (index, child) supaya instance yang sudah ditutup
    /// manual bisa dibersihkan dan index-nya dipakai ulang.
    instances: Mutex<Vec<(usize, std::process::Child)>>,
}

type AppState = Arc<App>;

struct TrayStatusItems {
    online: CheckMenuItem<tauri::Wry>,
    idle: CheckMenuItem<tauri::Wry>,
    dnd: CheckMenuItem<tauri::Wry>,
}

static TRAY_STATUS: Mutex<Option<TrayStatusItems>> = Mutex::new(None);

/// Samakan centang menu tray dengan status presence yang aktif.
fn update_tray_checks(status: Status) {
    if let Ok(items) = TRAY_STATUS.lock() {
        if let Some(items) = items.as_ref() {
            let _ = items.online.set_checked(status == Status::Online);
            let _ = items.idle.set_checked(status == Status::Idle);
            let _ = items.dnd.set_checked(status == Status::Dnd);
        }
    }
}

fn e2s<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

#[derive(Serialize, Clone)]
struct Me {
    id: String,
    name: String,
    fp: String,
    port: u16,
    status: String,
    /// Avatar sendiri sebagai data URL, siap dipakai di `<img src>`.
    avatar: Option<String>,
}

#[derive(Serialize, Clone)]
struct PeerDto {
    id: String,
    name: String,
    os: String,
    fp: String,
    addr: String,
    status: String,
    online: bool,
    avatar: Option<String>,
    /// Lagu yang sedang diputar peer: `{title, artist}` atau null.
    listening: Option<serde_json::Value>,
}

#[derive(Serialize, Clone, Default)]
struct Settings {
    theme: String,
    accent: String,
    bubble_in: String,
    bubble_out: String,
    radius: f64,
    scale: f64,
    /// Popup notifikasi pesan & panggilan. Terpisah dari status "Jangan Ganggu":
    /// user bisa mematikannya sendiri tanpa mengubah status online-nya.
    notif_popup: bool,
    /// Kunci otomatis setelah sekian menit tanpa aktivitas. 0 = mati.
    lock_idle_min: u32,
}

#[derive(Serialize)]
struct Bootstrap {
    me: Me,
    threads: Vec<Thread>,
    peers: Vec<PeerDto>,
    settings: Settings,
    /// Node id yang diblokir user ini (disimpan di tabel settings).
    blocked: Vec<String>,
}

fn blocked_ids(store: &Store) -> Vec<String> {
    store
        .get_setting("blocked")
        .ok()
        .flatten()
        .and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok())
        .unwrap_or_default()
}

fn is_blocked(store: &Store, id: &str) -> bool {
    blocked_ids(store).iter().any(|x| x == id)
}

fn read_settings(store: &Store) -> Settings {
    let get = |k: &str| store.get_setting(k).ok().flatten();
    Settings {
        theme: get("theme").unwrap_or_else(|| "light".into()),
        accent: get("accent").unwrap_or_else(|| "#0b84ff".into()),
        bubble_in: get("bubble_in").unwrap_or_else(|| "".into()),
        bubble_out: get("bubble_out").unwrap_or_else(|| "".into()),
        radius: get("radius")
            .and_then(|v| v.parse().ok())
            .unwrap_or(18.0),
        scale: get("scale").and_then(|v| v.parse().ok()).unwrap_or(1.0),
        notif_popup: get("notif_popup").map(|v| v != "0").unwrap_or(true),
        lock_idle_min: dekat_core::idle_minutes(get("lock_idle_min").as_deref()),
    }
}

fn peers_of(node: &Node) -> Vec<PeerDto> {
    node.peers()
        .into_iter()
        .map(|p| PeerDto {
            id: p.id,
            name: p.name,
            os: p.os,
            fp: p.fp,
            addr: p.addr.to_string(),
            status: p.status.as_str().to_string(),
            online: p.online,
            avatar: p.avatar.map(|a| {
                if a.is_empty() { String::new() } else { format!("data:image/png;base64,{a}") }
            }),
            listening: p.listening.map(|l| {
                serde_json::json!({ "title": l.title, "artist": l.artist })
            }),
        })
        .collect()
}

fn me_of(node: &Node) -> Me {
    Me {
        id: node.id().to_string(),
        name: node.name().to_string(),
        fp: node.fp().to_string(),
        port: node.port(),
        status: node.status().as_str().to_string(),
        avatar: node
            .avatar()
            .filter(|a| !a.is_empty())
            .map(|a| format!("data:image/png;base64,{a}")),
    }
}

/// Peer tujuan untuk sebuah thread.
///
/// DM: satu peer. Grup: semua anggota yang sedang terhubung — file dikirim
/// langsung ke tiap anggota (bukan di-relay lewat satu orang), sesuai model P2P.
fn targets_for(st: &App, thread: &Thread) -> Vec<String> {
    let connected: Vec<String> = st.node.peers().into_iter().map(|p| p.id).collect();
    if thread.kind == "dm" {
        return if connected.iter().any(|id| id == &thread.id) {
            vec![thread.id.clone()]
        } else {
            Vec::new()
        };
    }
    thread
        .members
        .iter()
        .filter(|id| *id != &st.node.id())
        .filter(|id| connected.iter().any(|c| c == *id))
        .cloned()
        .collect()
}

/// Lokasi penyimpanan yang dipakai aplikasi ini (untuk ditampilkan ke user).
#[derive(Serialize)]
struct StorageInfo {
    data_dir: String,
    files_dir: String,
    db_path: String,
}

#[tauri::command]
fn storage_info(state: State<AppState>) -> StorageInfo {
    let files = state.node.files_dir();
    StorageInfo {
        data_dir: state.data_dir.to_string_lossy().to_string(),
        files_dir: files.to_string_lossy().to_string(),
        db_path: state.data_dir.join("dekat.db").to_string_lossy().to_string(),
    }
}

/// Buka folder file masuk di file manager OS.
#[tauri::command]
fn open_files_dir(state: State<AppState>) -> Result<String, String> {
    let dir = state.node.files_dir();
    std::fs::create_dir_all(&dir).map_err(e2s)?;
    Ok(dir.to_string_lossy().to_string())
}

/// Info pairing: URI yang bisa dibagikan (QR / teks) + QR sebagai SVG.
#[derive(Serialize)]
struct Pairing {
    uri: String,
    svg: String,
    ip: String,
    port: u16,
}

/// Buat URI pairing untuk node ini.
///
/// Format `dekat://<ip>:<port_discovery>` — port discovery (UDP), bukan port
/// TCP, karena yang dibutuhkan peer baru adalah alamat untuk announce unicast.
#[tauri::command]
fn pairing_qr(state: State<AppState>) -> Result<Pairing, String> {
    let _ = state; // port TCP tidak diperlukan di URI
    build_pairing(&dekat_core::discovery::local_ip().to_string(), dekat_core::proto::DISCOVERY_PORT)
}

/// Bagian murni dari `pairing_qr` supaya bisa diuji tanpa menjalankan app.
fn build_pairing(ip: &str, port: u16) -> Result<Pairing, String> {
    let uri = format!("dekat://{ip}:{port}");
    // SVG, bukan PNG: tidak butuh dependensi encoder gambar dan tetap tajam.
    let code = qrcode::QrCode::new(uri.as_bytes()).map_err(|e| format!("gagal buat QR: {e}"))?;
    let svg = code
        .render::<qrcode::render::svg::Color>()
        .min_dimensions(220, 220)
        .quiet_zone(true)
        .dark_color(qrcode::render::svg::Color("#000000"))
        .light_color(qrcode::render::svg::Color("#ffffff"))
        .build();
    // Buang deklarasi XML: SVG ini disuntik ke innerHTML, dan `<?xml?>` di HTML
    // berubah jadi komentar — tidak fatal, tapi bikin markup-nya berantakan.
    let svg = match svg.find("<svg") {
        Some(i) => svg[i..].to_string(),
        None => svg,
    };
    Ok(Pairing { uri, svg, ip: ip.to_string(), port })
}

#[cfg(test)]
mod pairing_tests {
    use super::*;

    #[test]
    fn qr_berisi_uri_yang_benar() {
        let p = build_pairing("192.168.1.5", 41234).unwrap();
        assert_eq!(p.uri, "dekat://192.168.1.5:41234");
        assert!(p.svg.starts_with("<svg"), "harus SVG: {}", &p.svg[..40.min(p.svg.len())]);
        assert!(p.svg.len() > 500, "SVG terlalu kecil, QR mungkin kosong");
    }

    #[test]
    fn uri_pairing_diterima_dalam_beberapa_bentuk() {
        for s in [
            "dekat://192.168.1.5:41234",
            "  192.168.1.5:41234  ",
            "dekat://192.168.1.5:41234/",
            "dekat://192.168.1.5:41234\n",
        ] {
            let a = parse_pairing_uri(s).unwrap_or_else(|e| panic!("{s} gagal: {e}"));
            assert_eq!(a.to_string(), "192.168.1.5:41234", "input: {s}");
        }
    }

    #[test]
    fn uri_pairing_salah_ditolak() {
        for s in ["", "bukan alamat", "dekat://", "192.168.1.5", "http://x:1"] {
            assert!(parse_pairing_uri(s).is_err(), "harusnya ditolak: {s}");
        }
    }
}

/// Tambah peer dari URI pairing (hasil scan QR / tempel teks).
///
/// Mencoba koneksi langsung ke alamat itu, jadi peer langsung muncul tanpa
/// menunggu multicast — berguna di jaringan yang memblokir multicast.
#[tauri::command]
async fn add_peer_uri(state: State<'_, AppState>, uri: String) -> Result<String, String> {
    let addr = parse_pairing_uri(&uri)?;
    // `connect_peer` menunggu seluruh umur koneksi (handshake → chat → putus).
    // Kalau di-await di sini, tombol "Sambungkan" menggantung selamanya. Jalankan
    // di background dan biarkan event `lc://peers` yang memperbarui UI.
    let node = state.inner().node.clone();
    tauri::async_runtime::spawn(async move {
        let _ = node.connect_peer(addr).await;
    });
    Ok(addr.to_string())
}

/// Terima `dekat://ip:port`, `ip:port`, atau URL dengan spasi/newline.
fn parse_pairing_uri(raw: &str) -> Result<std::net::SocketAddr, String> {
    let cleaned = raw.trim().trim_start_matches("dekat://");
    let cleaned = cleaned.split(['/', '?', '\n', ' ']).next().unwrap_or(cleaned);
    cleaned
        .parse()
        .map_err(|_| format!("format tidak dikenal: {raw} (contoh: dekat://192.168.1.5:41234)"))
}

/// Ganti nama tampilan (bukan nama PC). Berlaku langsung ke semua peer.
#[tauri::command]
fn set_display_name(state: State<AppState>, name: String) -> Result<Me, String> {
    state
        .node
        .set_profile(Some(&name), None)
        .map_err(e2s)?;
    Ok(me_of(&state.node))
}

/// Pasang avatar dari PNG base64 yang sudah diperkecil di klien.
#[tauri::command]
fn set_my_avatar(state: State<AppState>, dataBase64: String) -> Result<Me, String> {
    const MAX: usize = 512 * 1024; // 512 KB cukup untuk 128x128 PNG
    if dataBase64.len() > MAX {
        return Err("avatar terlalu besar (maks 512 KB setelah diperkecil)".into());
    }
    let raw = dataBase64.rsplit(',').next().unwrap_or("").to_string();
    if raw.is_empty() {
        return Err("data avatar kosong".into());
    }
    state
        .node
        .set_profile(None, Some(raw))
        .map_err(e2s)?;
    Ok(me_of(&state.node))
}

/// Hapus avatar, kembali ke inisial nama.
#[tauri::command]
fn clear_my_avatar(state: State<AppState>) -> Result<Me, String> {
    state
        .node
        .set_profile(None, Some(String::new()))
        .map_err(e2s)?;
    Ok(me_of(&state.node))
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn bootstrap(state: State<AppState>) -> Result<Bootstrap, String> {
    let st = state.inner().clone();
    Ok(Bootstrap {
        me: me_of(&st.node),
        threads: st.store.threads().map_err(e2s)?,
        peers: peers_of(&st.node),
        settings: read_settings(&st.store),
        blocked: blocked_ids(&st.store),
    })
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn messages(state: State<AppState>, threadId: String, limit: Option<usize>) -> Result<Vec<StoredMessage>, String> {
    let mut msgs = state
        .store
        .messages(&threadId, limit.unwrap_or(500))
        .map_err(e2s)?;
    // Pesan yang masih di outbox tetap berstatus "menunggu user online" walau
    // thread-nya ditutup lalu dibuka lagi (status ini tidak ada di DB).
    state.node.mark_queued(&mut msgs);
    Ok(msgs)
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn open_dm(state: State<AppState>, peerId: String) -> Result<Thread, String> {
    let st = state.inner().clone();
    if let Some(t) = st.store.thread(&peerId).map_err(e2s)? {
        return Ok(t);
    }
    let name = st
        .node
        .peer(&peerId)
        .map(|p| p.name)
        .unwrap_or_else(|| peerId.clone());
    let t = Thread {
        id: peerId.clone(),
        kind: "dm".into(),
        name,
        members: vec![peerId],
        creator: String::new(),
        avatar: String::new(),
        last_ts: 0,
        unread: 0,
        manual_unread: false,
        preview: String::new(),
        pinned: false,
        archived: false,
    };
    st.store.ensure_thread(&t).map_err(e2s)?;
    Ok(t)
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn create_group(
    state: State<AppState>,
    name: String,
    members: Vec<String>,
) -> Result<Thread, String> {
    let st = state.inner().clone();
    let mut all = members;
    all.push(st.node.id().to_string());
    all.sort();
    all.dedup();
    if all.len() < 3 {
        return Err("grup butuh minimal 2 peer selain kamu".into());
    }
    let id = room_id(&all);
    let t = Thread {
        id,
        kind: "group".into(),
        name: if name.trim().is_empty() {
            "Grup baru".into()
        } else {
            name.trim().to_string()
        },
        members: all,
        creator: st.node.id().to_string(),
        avatar: String::new(),
        last_ts: 0,
        unread: 0,
        manual_unread: false,
        preview: String::new(),
        pinned: false,
        archived: false,
    };
    st.store.ensure_thread(&t).map_err(e2s)?;
    Ok(t)
}

/// Hasil `send`: `queued` true kalau peer DM sedang offline dan pesan
/// dititipkan, jadi UI bisa menampilkan "Menunggu user online".
#[derive(serde::Serialize)]
struct SendResult {
    queued: bool,
    id: Option<String>,
}

/// Kirim teks ke thread apa pun (DM, grup, broadcast), opsional sebagai
/// pesan yang diteruskan. Dipakai `send` dan `forward_message`.
fn send_to_thread(
    st: &AppState,
    thread_id: &str,
    body: &str,
    reply_to: Option<ReplyRef>,
    forwarded: bool,
) -> Result<SendResult, String> {
    if body.trim().is_empty() {
        return Ok(SendResult {
            queued: false,
            id: None,
        });
    }
    let t = st
        .store
        .thread(thread_id)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    if t.kind == "dm" && is_blocked(&st.store, &t.id) {
        return Err("kontak ini diblokir".into());
    }
    let (queued, id) = match t.kind.as_str() {
        "group" => {
            // Room id tetap dipakai walau anggota berubah, supaya riwayat grup
            // tidak "hilang" setelah admin mengeluarkan seseorang.
            st.node
                .send_group_room_forwarded(
                    &t.id,
                    &t.members,
                    body,
                    &t.name,
                    &t.creator,
                    reply_to,
                    forwarded,
                )
                .map_err(e2s)?;
            (false, None)
        }
        "broadcast" => {
            st.node
                .send_text_reply_forwarded(BROADCAST, body, reply_to, forwarded)
                .map_err(e2s)?;
            (false, None)
        }
        _ => {
            let (id, queued) = st
                .node
                .send_text_reply_queued_fw(&t.id, body, reply_to, forwarded)
                .map_err(e2s)?;
            (queued, Some(id))
        }
    };
    Ok(SendResult { queued, id })
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn send(
    state: State<AppState>,
    threadId: String,
    body: String,
    replyTo: Option<ReplyRef>,
) -> Result<SendResult, String> {
    let st = state.inner().clone();
    send_to_thread(&st, &threadId, &body, replyTo, false)
}

/// Teruskan isi satu pesan ke thread lain (DM ↔ grup ↔ broadcast). Pesan asli
/// tidak diubah; penerima melihat label "Diteruskan" di atas isinya. Lampiran
/// (gambar/file) diteruskan sebagai file utuh, bukan cuma namanya.
#[tauri::command]
#[allow(non_snake_case)]
async fn forward_message(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    messageId: String,
    threadId: String,
) -> Result<SendResult, String> {
    let st = state.inner().clone();
    let src = st
        .store
        .message(&messageId)
        .map_err(e2s)?
        .ok_or_else(|| "pesan tidak ditemukan".to_string())?;
    if src.deleted {
        return Err("pesan ini sudah dihapus".into());
    }
    if let Some(att) = src.attachment.as_ref() {
        return forward_file(&app, &st, &att.path, &threadId).await;
    }
    if src.body.trim().is_empty() {
        return Err("pesan ini tidak punya isi untuk diteruskan".into());
    }
    send_to_thread(&st, &threadId, &src.body, None, true)
}

/// Kirim ulang file milik pesan lama ke thread lain, ditandai "Diteruskan".
async fn forward_file(
    app: &tauri::AppHandle,
    st: &AppState,
    path: &str,
    thread_id: &str,
) -> Result<SendResult, String> {
    let t = st
        .store
        .thread(thread_id)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    if path.is_empty() {
        return Err("file pesan ini belum selesai diterima".into());
    }
    let p = std::path::PathBuf::from(path);
    if !p.exists() {
        return Err("file aslinya sudah tidak ada di perangkat ini".into());
    }
    if t.kind == "dm" && is_blocked(&st.store, &t.id) {
        return Err("kontak ini diblokir".into());
    }
    let targets = targets_for(st, &t);
    if targets.is_empty() {
        return Err("tidak ada anggota yang online di percakapan ini".into());
    }
    let (room, members) = if t.kind == "group" {
        (Some(t.id.as_str()), Some(t.members.clone()))
    } else {
        (None, None)
    };
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".into());
    let size = std::fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
    let sha = dekat_core::files::sha256_file(&p).unwrap_or_default();
    let msg_id = st
        .node
        .send_file_many_forwarded(&targets, room, members, &p, 30, true)
        .await
        .map_err(|e| e.to_string())?;

    let m = StoredMessage {
        id: msg_id.clone(),
        thread_id: t.id.clone(),
        from_id: st.node.id().to_string(),
        from_name: st.node.name().to_string(),
        body: String::new(),
        ts: dekat_core::proto::now_ms(),
        mine: true,
        delivered: true,
        read: false,
        attachment: Some(Attachment {
            name,
            size,
            path: path.to_string(),
            sha256: sha,
            mime: String::new(),
        }),
        reply_to: None,
        reactions: Vec::new(),
        deleted: false,
        forwarded: true,
        queued: false,
    };
    st.store.save_message(&m).map_err(e2s)?;
    let _ = app.emit(
        "lc://file-sent",
        serde_json::json!({ "threadId": t.id, "message": m }),
    );
    Ok(SendResult {
        queued: false,
        id: Some(msg_id),
    })
}

#[tauri::command]
#[allow(non_snake_case)]
fn toggle_reaction(
    app: tauri::AppHandle,
    state: State<AppState>,
    threadId: String,
    messageId: String,
    emoji: String,
) -> Result<bool, String> {
    let st = state.inner().clone();
    let emoji = emoji.trim().to_string();
    if emoji.is_empty() || emoji.chars().count() > 8 {
        return Err("emoji tidak valid".into());
    }
    let t = st
        .store
        .thread(&threadId)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    let me = me_of(&st.node);
    let added = st
        .store
        .toggle_reaction(&threadId, &messageId, &me.id, &me.name, &emoji)
        .map_err(e2s)?
        .ok_or_else(|| "pesan tidak ditemukan".to_string())?;

    if t.kind == "group" {
        let _ = st
            .node
            .send_reaction(&t.id, &messageId, &emoji, added, Some(t.members.clone()));
    } else if t.kind == "dm" {
        let _ = st
            .node
            .send_reaction(&t.id, &messageId, &emoji, added, None);
    }

    let _ = app.emit(
        "lc://reaction",
        serde_json::json!({
            "threadId": threadId,
            "messageId": messageId,
            "emoji": emoji,
            "add": added,
            "from": me.id,
            "fromName": me.name,
        }),
    );
    Ok(added)
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn typing(state: State<AppState>, threadId: String, on: bool) -> Result<(), String> {
    let st = state.inner().clone();
    let t = st.store.thread(&threadId).map_err(e2s)?;
    if let Some(t) = t {
        if t.kind == "dm" && !is_blocked(&st.store, &t.id) {
            let _ = st.node.send_typing(&t.id, on);
        }
    }
    Ok(())
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn set_active(state: State<AppState>, threadId: Option<String>) -> Result<(), String> {
    let st = state.inner().clone();
    *st.active.lock().unwrap() = threadId.clone();
    if let Some(id) = threadId {
        st.store.mark_read(&id).map_err(e2s)?;
    }
    Ok(())
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn mark_read(state: State<AppState>, threadId: String) -> Result<(), String> {
    let st = state.inner().clone();
    st.store.mark_read(&threadId).map_err(e2s)?;
    // kalau ini DM, kabari peer bahwa pesannya sudah dibaca
    if !is_room(&threadId) && threadId != BROADCAST {
        let last = st
            .store
            .messages(&threadId, 1)
            .map_err(e2s)?
            .last()
            .map(|m| m.ts)
            .unwrap_or(0);
        if last > 0 {
            let _ = st.node.send_read(&threadId, last);
        }
    }
    Ok(())
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn set_unread(state: State<AppState>, threadId: String, unread: bool) -> Result<(), String> {
    let st = state.inner().clone();
    st.store
        .set_unread(&threadId, if unread { 1 } else { 0 }, unread)
        .map_err(e2s)
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn clear_chat(
    state: State<AppState>,
    threadId: String,
    deleteFiles: Option<bool>,
) -> Result<usize, String> {
    let st = state.inner().clone();
    st.store
        .clear_thread_ex(&threadId, deleteFiles.unwrap_or(false))
        .map_err(e2s)
}

/// Hapus satu pesan **hanya dari perangkat ini** ("delete for me").
///
/// Tidak ada frame yang dikirim ke peer, jadi riwayat di perangkat lain tetap
/// utuh. File lampiran yang sudah diterima juga tidak dihapus dari disk.
#[tauri::command]
#[allow(non_snake_case)]
fn delete_message(
    state: State<AppState>,
    threadId: String,
    messageId: String,
) -> Result<bool, String> {
    let st = state.inner().clone();
    st.store.delete_message(&threadId, &messageId).map_err(e2s)
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn delete_message_all(
    state: State<AppState>,
    threadId: String,
    messageId: String,
) -> Result<(), String> {
    let st = state.inner().clone();
    let t = st
        .store
        .thread(&threadId)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    // Hanya pengirim pesan yang boleh menghapus untuk semua orang.
    let mine = st
        .store
        .messages(&threadId, 1000)
        .map_err(e2s)?
        .into_iter()
        .find(|m| m.id == messageId)
        .map(|m| m.mine)
        .ok_or_else(|| "pesan tidak ditemukan".to_string())?;
    if !mine {
        return Err("hanya pesanmu sendiri yang bisa dihapus untuk semua".into());
    }
    let members = if t.kind == "group" {
        Some(t.members.clone())
    } else {
        None
    };
    // Pesan yang masih antre belum pernah sampai ke peer. Buang dari outbox
    // dan jangan kirim frame hapus: kalau tidak, pesan itu tetap ikut terkirim
    // berjam-jam kemudian saat peer online.
    if !st.node.drop_queued_message(&messageId) {
        st.node
            .send_delete_message(&t.id, &messageId, members)
            .map_err(e2s)?;
    }
    st.store.mark_deleted(&threadId, &messageId).map_err(e2s)?;
    Ok(())
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn update_group(
    state: State<AppState>,
    threadId: String,
    name: String,
    members: Vec<String>,
    avatar: Option<String>,
) -> Result<Thread, String> {
    let st = state.inner().clone();
    let mut t = st
        .store
        .thread(&threadId)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    if t.kind != "group" {
        return Err("hanya grup yang bisa diubah".into());
    }
    let me = st.node.id().to_string();
    // Grup lama (sebelum fitur admin) tidak punya creator; jangan kunci user.
    if !t.creator.is_empty() && t.creator != me {
        return Err("hanya pembuat grup yang bisa mengubah anggota".into());
    }
    let mut all = members;
    all.push(me.clone());
    all.sort();
    all.dedup();
    if all.len() < 2 {
        return Err("grup minimal berisi kamu + 1 orang".into());
    }
    let old_members = t.members.clone();
    let new_name = name.trim();
    if !new_name.is_empty() {
        t.name = new_name.to_string();
    }
    t.members = all.clone();
    if t.creator.is_empty() {
        t.creator = me;
    }
    // Avatar opsional: `None` = tidak diubah, `Some("")` = hapus foto.
    if let Some(a) = avatar {
        t.avatar = a;
    }
    st.store.ensure_thread(&t).map_err(e2s)?;

    // Anggota lama ikut dikabari supaya yang dikeluarkan menghapus thread-nya,
    // dan anggota baru langsung mengenal grup ini.
    let mut targets = old_members;
    targets.extend(all);
    targets.sort();
    targets.dedup();
    let _ = st.node.send_group_update(
        &targets,
        &t.id,
        &t.name,
        &t.members,
        &t.creator,
        &t.avatar,
    );
    Ok(t)
}

#[tauri::command]
#[allow(non_snake_case)]
fn delete_group(state: State<AppState>, threadId: String) -> Result<(), String> {
    let st = state.inner().clone();
    let t = st
        .store
        .thread(&threadId)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    if t.kind != "group" {
        return Err("bukan grup".into());
    }
    if !t.creator.is_empty() && t.creator != st.node.id() {
        return Err("hanya pembuat grup yang bisa menghapus grup".into());
    }
    st.store.delete_thread(&t.id).map_err(e2s)?;
    let _ = st.node.send_group_delete(&t.members, &t.id);
    Ok(())
}

/// Keluar dari grup: hapus salinan lokal. Anggota lain tetap punya grupnya
/// (sama seperti aplikasi chat lain); admin bisa mengeluarkan lewat edit grup.
#[tauri::command]
#[allow(non_snake_case)]
fn leave_group(state: State<AppState>, threadId: String) -> Result<(), String> {
    let st = state.inner().clone();
    st.store.delete_thread(&threadId).map_err(e2s)?;
    Ok(())
}

/// Sematkan/lepas sematan chat ke bagian atas daftar.
#[tauri::command]
#[allow(non_snake_case)]
fn set_thread_pinned(state: State<AppState>, threadId: String, pinned: bool) -> Result<(), String> {
    let st = state.inner().clone();
    st.store.set_thread_pinned(&threadId, pinned).map_err(e2s)
}

/// Pindahkan chat ke arsip, atau kembalikan ke daftar utama.
#[tauri::command]
#[allow(non_snake_case)]
fn set_thread_archived(
    state: State<AppState>,
    threadId: String,
    archived: bool,
) -> Result<(), String> {
    let st = state.inner().clone();
    st.store.set_thread_archived(&threadId, archived).map_err(e2s)
}

/// Hapus percakapan (thread) dari perangkat ini saja.
///
/// Berguna untuk membuang thread lama / kontak yang tidak diinginkan dari
/// daftar. Peer-nya tetap ada di jaringan dan bisa memulai chat lagi.
#[tauri::command]
#[allow(non_snake_case)]
fn delete_conversation(state: State<AppState>, threadId: String) -> Result<(), String> {
    let st = state.inner().clone();
    st.store.delete_thread(&threadId).map_err(e2s)
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn set_status(state: State<AppState>, status: String) -> Result<(), String> {
    let st = state.inner().clone();
    let status = Status::parse(&status);
    st.node.set_status(status);
    update_tray_checks(status);
    Ok(())
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn set_setting(state: State<AppState>, key: String, value: String) -> Result<(), String> {
    state.store.set_setting(&key, &value).map_err(e2s)
}

/// Apakah PIN lock aktif di perangkat ini.
#[tauri::command]
fn pin_enabled(state: State<AppState>) -> Result<bool, String> {
    Ok(state
        .store
        .get_setting("pin_hash")
        .map_err(e2s)?
        .is_some_and(|v| !v.is_empty()))
}

/// Pasang PIN baru (4–6 angka). `current` wajib cocok kalau PIN lama ada.
#[tauri::command]
#[allow(non_snake_case)]
fn pin_set(
    state: State<AppState>,
    pin: String,
    current: Option<String>,
) -> Result<(), String> {
    let store = &state.store;
    if let Some(old) = store.get_setting("pin_hash").map_err(e2s)? {
        if !old.is_empty() {
            let cur = current.unwrap_or_default();
            if !dekat_core::pin_verify(&old, &cur) {
                return Err("PIN lama salah".into());
            }
        }
    }
    let salt = dekat_core::pin::random_salt();
    let enc = dekat_core::pin_encode(&pin, &salt)
        .ok_or_else(|| "PIN harus 4–6 angka".to_string())?;
    store.set_setting("pin_hash", &enc).map_err(e2s)?;
    // Panjang PIN disimpan terpisah supaya layar kunci tahu kapan angka
    // terakhir diketik dan bisa langsung membuka app tanpa menekan ↵.
    store
        .set_setting("pin_len", &pin.chars().count().to_string())
        .map_err(e2s)
}

/// Lepas PIN lock. Butuh PIN yang benar kalau PIN sedang aktif.
#[tauri::command]
#[allow(non_snake_case)]
fn pin_clear(state: State<AppState>, pin: String) -> Result<(), String> {
    let store = &state.store;
    if let Some(old) = store.get_setting("pin_hash").map_err(e2s)? {
        if !old.is_empty() && !dekat_core::pin_verify(&old, &pin) {
            return Err("PIN salah".into());
        }
    }
    store.set_setting("pin_hash", "").map_err(e2s)?;
    store.set_setting("pin_len", "").map_err(e2s)
}

/// Cocokkan PIN dengan yang tersimpan (dipakai layar kunci).
#[tauri::command]
fn pin_check(state: State<AppState>, pin: String) -> Result<bool, String> {
    let stored = state.store.get_setting("pin_hash").map_err(e2s)?;
    Ok(stored.is_some_and(|v| dekat_core::pin_verify(&v, &pin)))
}

/// Panjang PIN tersimpan (4–6). 0 kalau belum diketahui (PIN dari versi lama).
#[tauri::command]
fn pin_length(state: State<AppState>) -> Result<u32, String> {
    let raw = state.store.get_setting("pin_len").map_err(e2s)?;
    Ok(raw
        .and_then(|v| v.trim().parse::<u32>().ok())
        .filter(|n| (4..=6).contains(n))
        .unwrap_or(0))
}

/// Buka halaman "Aplikasi & fitur" Windows — jalur copot Dekat saat PIN lupa.
#[tauri::command]
fn open_apps_settings() -> Result<(), String> {
    #[cfg(windows)]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", "ms-settings:appsfeatures"])
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    {
        Err("hanya tersedia di Windows".into())
    }
}

/// Timeout kunci otomatis (menit). 0 = mati.
#[tauri::command]
fn pin_idle_minutes(state: State<AppState>) -> Result<u32, String> {
    let raw = state.store.get_setting("lock_idle_min").map_err(e2s)?;
    Ok(dekat_core::idle_minutes(raw.as_deref()))
}

/// Simpan timeout kunci otomatis. Nilai dipotong ke batas yang sah dan
/// nilai hasil potongan itulah yang dikembalikan ke UI.
#[tauri::command]
#[allow(non_snake_case)]
fn set_pin_idle(state: State<AppState>, minutes: u32) -> Result<u32, String> {
    let applied = minutes.min(dekat_core::LOCK_IDLE_MAX);
    state
        .store
        .set_setting("lock_idle_min", &applied.to_string())
        .map_err(e2s)?;
    Ok(applied)
}

/// Pilih file lewat dialog OS, lalu kirim ke thread (async supaya UI tidak beku).
#[tauri::command]
#[allow(non_snake_case)]
async fn send_file(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    threadId: String,
) -> Result<String, String> {
    use tauri_plugin_dialog::DialogExt;

    // Tujuan divalidasi sebelum dialog dibuka: user tidak perlu memilih file
    // dulu hanya untuk ditolak karena tidak ada anggota grup yang terhubung.
    let st = state.inner().clone();
    let t = st
        .store
        .thread(&threadId)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    if t.kind == "dm" && is_blocked(&st.store, &t.id) {
        return Err("kontak ini diblokir".into());
    }
    if targets_for(&st, &t).is_empty() {
        return Err("tidak ada anggota yang online di percakapan ini".into());
    }

    // Picker async (callback), bukan blocking_pick_file: memblokir thread
    // runtime sambil dialog modal terbuka bikin command ini menggantung dan
    // window sempat membeku.
    //
    // Jangan pasang parent window: plugin membuat dialog di main thread tapi
    // menunggunya di thread terpisah, jadi modal loop rfd bukan milik thread
    // pemilik HWND — dialog terbuka lalu Show() tidak pernah kembali dan app
    // menggantung.
    let dlg = app.dialog().file().set_title("Pilih file untuk dikirim");
    let (tx, rx) = tokio::sync::oneshot::channel();
    dlg.pick_file(move |picked| {
        let _ = tx.send(picked);
    });
    // Plugin mengabaikan kegagalan memasang dialog di main thread, dan kalau itu
    // terjadi callback tidak pernah dipanggil. Tanpa batas waktu `rx.await` tidak
    // pernah selesai, tombol + tetap disabled selamanya, dan app tampak nge-hang.
    let picked = tokio::time::timeout(std::time::Duration::from_secs(180), rx)
        .await
        .map_err(|_| "dialog file tidak merespons, coba lagi".to_string())?
        .map_err(e2s)?;
    let path = match picked {
        Some(f) => f.into_path().map_err(e2s)?,
        None => return Ok("dibatalkan".into()),
    };

    let targets = targets_for(&st, &t);
    if targets.is_empty() {
        return Err("tidak ada anggota yang online di percakapan ini".into());
    }

    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".into());
    let size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);

    // Kirim ke semua target; satu pesan disimpan walau penerimanya banyak.
    // Grup mengirim room id + anggota supaya penerima menaruh file di thread grup.
    let (room, members) = if t.kind == "group" {
        (Some(t.id.as_str()), Some(t.members.clone()))
    } else {
        (None, None)
    };
    match st
        .node
        .send_file_many(&targets, room, members, &path, 30)
        .await
    {
        Ok(msg_id) => {
            let m = StoredMessage {
                id: msg_id.clone(),
                thread_id: t.id.clone(),
                from_id: st.node.id().to_string(),
                from_name: st.node.name().to_string(),
                body: String::new(),
                ts: dekat_core::proto::now_ms(),
                mine: true,
                delivered: true,
                read: false,
                attachment: Some(Attachment {
                    name,
                    size,
                    path: path.to_string_lossy().to_string(),
                    sha256: dekat_core::files::sha256_file(&path).unwrap_or_default(),
                    mime: String::new(),
                }),
                reply_to: None,
                reactions: Vec::new(),
                deleted: false,
                forwarded: false,
                queued: false,
            };
            st.store.save_message(&m).map_err(e2s)?;
            let _ = app.emit(
                "lc://file-sent",
                serde_json::json!({ "threadId": t.id, "message": m }),
            );
            Ok(msg_id)
        }
        Err(e) => Err(e.to_string()),
    }
}

/// Kirim file dari path eksplisit (dipakai drag & drop dan untuk uji otomatis).
#[tauri::command]
#[allow(non_snake_case)]
async fn send_file_path(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    threadId: String,
    path: String,
) -> Result<String, String> {
    let st = state.inner().clone();
    let t = st
        .store
        .thread(&threadId)
        .map_err(e2s)?
        .ok_or_else(|| "thread tidak dikenal".to_string())?;
    let p = std::path::PathBuf::from(&path);
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".into());
    let size = std::fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
    let sha = dekat_core::files::sha256_file(&p).unwrap_or_default();

    if t.kind == "dm" && is_blocked(&st.store, &t.id) {
        return Err("kontak ini diblokir".into());
    }
    let targets = targets_for(&st, &t);
    if targets.is_empty() {
        return Err("tidak ada anggota yang online di percakapan ini".into());
    }
    let (room, members) = if t.kind == "group" {
        (Some(t.id.as_str()), Some(t.members.clone()))
    } else {
        (None, None)
    };
    let msg_id = st
        .node
        .send_file_many(&targets, room, members, &p, 30)
        .await
        .map_err(|e| e.to_string())?;

    let m = StoredMessage {
        id: msg_id.clone(),
        thread_id: t.id.clone(),
        from_id: st.node.id().to_string(),
        from_name: st.node.name().to_string(),
        body: String::new(),
        ts: dekat_core::proto::now_ms(),
        mine: true,
        delivered: true,
        read: false,
        attachment: Some(Attachment {
            name,
            size,
            path,
            sha256: sha,
            mime: String::new(),
        }),
        reply_to: None,
        reactions: Vec::new(),
        deleted: false,
        forwarded: false,
        queued: false,
    };
    st.store.save_message(&m).map_err(e2s)?;
    let _ = app.emit(
        "lc://file-sent",
        serde_json::json!({ "threadId": t.id, "message": m }),
    );
    Ok(msg_id)
}

// ---------- voice call: signalling ----------
// Audio-nya sendiri jalan di webview (WebRTC). Rust cuma meneruskan SDP/ICE
// lewat koneksi TCP yang sudah dipakai chat.

#[tauri::command]
#[allow(non_snake_case)]
fn call_offer(
    state: State<AppState>,
    peerId: String,
    callId: String,
    sdp: String,
    members: Option<Vec<String>>,
) -> Result<(), String> {
    let members = members.unwrap_or_default();
    state
        .node
        .call_offer_group(&peerId, &callId, &sdp, &members)
        .map_err(e2s)
}

#[tauri::command]
#[allow(non_snake_case)]
fn call_answer(
    state: State<AppState>,
    peerId: String,
    callId: String,
    accept: bool,
    sdp: String,
    reason: Option<String>,
) -> Result<(), String> {
    state
        .node
        .call_answer(&peerId, &callId, accept, &sdp, reason.as_deref().unwrap_or(""))
        .map_err(e2s)
}

#[tauri::command]
#[allow(non_snake_case)]
fn call_ice(
    state: State<AppState>,
    peerId: String,
    callId: String,
    candidate: String,
    sdpMid: Option<String>,
    sdpMlineIndex: Option<u32>,
) -> Result<(), String> {
    state
        .node
        .call_ice(
            &peerId,
            &callId,
            &candidate,
            sdpMid.as_deref().unwrap_or("0"),
            sdpMlineIndex.unwrap_or(0),
        )
        .map_err(e2s)
}

#[tauri::command]
#[allow(non_snake_case)]
fn call_end(state: State<AppState>, peerId: String, callId: String, reason: Option<String>) -> Result<(), String> {
    state
        .node
        .call_end(&peerId, &callId, reason.as_deref().unwrap_or("ditutup"))
        .map_err(e2s)
}

/// Daftarkan AppUserModelID proses ini di Windows.
///
/// Toast notification Windows hanya muncul kalau aplikasi punya AUMID yang
/// dikenal sistem. Installer MSI mendaftarkannya lewat shortcut Start Menu, tapi
/// versi portable (zip/exe langsung) tidak punya shortcut itu — akibatnya
/// `show()` sukses tanpa error tapi tidak ada yang tampil. Memanggil ini
/// membuat Windows memakai identitas aplikasi kita sendiri.
#[cfg(windows)]
fn register_aumid() {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    const APP_ID: &str = "id.vuelabs.dekat";
    #[link(name = "shell32")]
    extern "system" {
        fn SetCurrentProcessExplicitAppUserModelID(app_id: *const u16) -> i32;
    }
    let wide: Vec<u16> = OsStr::new(APP_ID)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    // SAFETY: pointer berasal dari Vec<u16> yang hidup selama panggilan.
    let hr = unsafe { SetCurrentProcessExplicitAppUserModelID(wide.as_ptr()) };
    if hr < 0 {
        eprintln!("[notify] SetCurrentProcessExplicitAppUserModelID gagal: 0x{hr:08X}");
    }
}

#[cfg(not(windows))]
fn register_aumid() {}

/// Kirim ulang reaksi yang sudah tersimpan ke peer yang baru online.
/// Idempoten: penerima memakai INSERT OR REPLACE, jadi aman kalau diulang.
fn sync_reactions_to_peer(st: &AppState, peer_id: &str) {
    if is_blocked(&st.store, peer_id) {
        return;
    }
    let threads = match st.store.threads() {
        Ok(t) => t,
        Err(_) => return,
    };
    for t in threads {
        let relevant = if t.kind == "dm" {
            t.id == peer_id
        } else {
            t.members.iter().any(|m| m == peer_id)
        };
        if !relevant {
            continue;
        }
        let reactions = match st.store.thread_reactions(&t.id) {
            Ok(r) => r,
            Err(_) => continue,
        };
        let members = if t.kind == "group" {
            Some(t.members.clone())
        } else {
            None
        };
        for (msg_id, r) in reactions {
            if r.from_id == peer_id {
                continue;
            }
            let _ = st
                .node
                .send_reaction_to(peer_id, &t.id, &msg_id, &r.emoji, true, members.clone());
        }
    }
}

/// Putuskan notifikasi apa yang dikirim untuk satu pesan masuk.
///
/// `dnd` (status "Jangan Ganggu") mematikan semuanya: toast in-app, popup, dan
/// kedip taskbar. Pesannya sendiri tetap disimpan dan unread tetap bertambah.
fn notify_flags(mine: bool, active: bool, in_foreground: bool, dnd: bool) -> (bool, bool) {
    if dnd {
        return (false, false);
    }
    (!mine && !active, !mine && !in_foreground)
}

/// Penanda pesan masuk: kedipkan entri taskbar (Windows) / minta perhatian WM
/// (Linux). Notifikasi sistem sengaja TIDAK dikirim lagi karena Dekat sudah
/// menampilkan popup sendiri — dulu keduanya muncul bersamaan dan terlihat dobel.
fn notify_incoming(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let focused = win.is_focused().unwrap_or(true);
        if !focused {
            let _ = win.request_user_attention(Some(tauri::UserAttentionType::Informational));
        }
    }
}

/// Ambil gambar dari clipboard OS, simpan ke file, kembalikan path-nya.
///
/// Kenapa di Rust, bukan lewat event `paste` di webview: WebKitGTK tidak
/// menyerahkan gambar clipboard sebagai file di `clipboardData`, jadi handler
/// JavaScript tidak pernah menerima datanya. Membaca langsung dari OS juga
/// membuat perilakunya sama di Windows dan Linux.
///
/// `Ok(None)` = clipboard tidak berisi gambar (biar JS bisa fallback ke paste teks).
#[tauri::command]
fn paste_image_from_clipboard(state: State<'_, AppState>) -> Result<Option<String>, String> {
    let mut cb = match arboard::Clipboard::new() {
        Ok(c) => c,
        Err(_) => return Ok(None),
    };
    let img = match cb.get_image() {
        Ok(i) => i,
        Err(_) => return Ok(None), // clipboard berisi teks, bukan gambar
    };

    let dir = state.inner().node.files_dir().join("paste");
    std::fs::create_dir_all(&dir).map_err(e2s)?;

    // PNG supaya lossless dan bisa langsung ditampilkan inline oleh penerima.
    let path = dir.join(format!("paste-{}.png", dekat_core::proto::now_ms()));
    let file = std::fs::File::create(&path).map_err(e2s)?;
    let mut buf = std::io::BufWriter::new(file);
    {
        let mut enc = png::Encoder::new(&mut buf, img.width as u32, img.height as u32);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut writer = enc.write_header().map_err(e2s)?;
        writer.write_image_data(&img.bytes).map_err(e2s)?;
    }
    Ok(Some(path.to_string_lossy().to_string()))
}

/// Simpan gambar dari clipboard (base64) ke file sementara, kembalikan path-nya.
///
/// Dipakai untuk paste gambar (Ctrl+V) di kotak pesan: webview memberi data URL,
/// lalu file itu dikirim lewat jalur file biasa (`send_file_path`).
#[tauri::command]
fn save_pasted_image(
    state: State<'_, AppState>,
    data_base64: String,
    ext: Option<String>,
) -> Result<String, String> {
    use base64::{engine::general_purpose::STANDARD as B64, Engine};
    const MAX: usize = 24 * 1024 * 1024;

    if data_base64.len() > MAX {
        return Err("gambar terlalu besar (maks 24 MB)".into());
    }
    let bytes = B64.decode(data_base64.as_bytes()).map_err(|e| format!("data tidak valid: {e}"))?;

    // Ekstensi ditentukan dari magic bytes, bukan dari nama klaim klien.
    let ext = match bytes.as_slice() {
        b if b.starts_with(&[0x89, b'P', b'N', b'G']) => "png",
        b if b.starts_with(&[0xFF, 0xD8, 0xFF]) => "jpg",
        b if b.starts_with(b"GIF8") => "gif",
        b if b.len() > 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" => "webp",
        _ => ext.as_deref().unwrap_or("png"),
    };

    let dir = state.inner().node.files_dir().join("paste");
    std::fs::create_dir_all(&dir).map_err(e2s)?;
    let name = format!("paste-{}.{ext}", dekat_core::proto::now_ms());
    let path = dir.join(&name);
    std::fs::write(&path, &bytes).map_err(e2s)?;
    Ok(path.to_string_lossy().to_string())
}

/// Baca file gambar lokal → data URL, supaya bisa ditampilkan inline di bubble.
/// Dibatasi 12 MB: gambar besar lebih baik dibuka lewat tombol "Buka".
#[tauri::command]
fn read_image(path: String) -> Result<String, String> {
    use base64::{engine::general_purpose::STANDARD as B64, Engine};
    const MAX: u64 = 12 * 1024 * 1024;

    let p = std::path::Path::new(&path);
    let meta = std::fs::metadata(p).map_err(|e| format!("tidak bisa baca {}: {e}", p.display()))?;
    if meta.len() > MAX {
        return Err("gambar terlalu besar untuk ditampilkan inline".into());
    }
    let bytes = std::fs::read(p).map_err(|e| e.to_string())?;

    // Tebak MIME dari magic bytes, bukan dari ekstensi (nama file dari jaringan tidak dipercaya).
    let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        "image/png"
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else if bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else {
        return Err("bukan gambar yang didukung (png/jpg/jfif/gif/webp)".into());
    };
    Ok(format!("data:{mime};base64,{}", B64.encode(&bytes)))
}

/// Batas total instance (utama + tes) untuk A/B test.
const MAX_INSTANCES: usize = 5;

#[derive(Serialize)]
struct InstancesInfo {
    count: usize,
    main: bool,
    max: usize,
}

/// Proses ini instance utama (bukan instance tes dengan DEKAT_PORT/DEKAT_DIR)?
fn is_main_instance() -> bool {
    std::env::var("DEKAT_PORT").is_err() && std::env::var("DEKAT_DIR").is_err()
}

/// Buang child yang sudah keluar sendiri dari daftar instance.
fn prune_instances(kids: &mut Vec<(usize, std::process::Child)>) {
    kids.retain_mut(|(_, child)| matches!(child.try_wait(), Ok(None)));
}

fn instances_snapshot(st: &AppState) -> InstancesInfo {
    let mut kids = st.instances.lock().unwrap();
    prune_instances(&mut kids);
    InstancesInfo {
        count: 1 + kids.len(),
        main: is_main_instance(),
        max: MAX_INSTANCES,
    }
}

fn kill_extra_instances(app: &tauri::AppHandle) {
    if let Some(st) = app.try_state::<AppState>() {
        let mut kids = st.instances.lock().unwrap();
        for (_, child) in kids.iter_mut() {
            let _ = child.kill();
            let _ = child.wait();
        }
        kids.clear();
    }
}

#[tauri::command]
fn instances_info(state: State<AppState>) -> InstancesInfo {
    instances_snapshot(state.inner())
}

/// Buka instance tes dengan profil, port, dan folder WebView2 sendiri.
/// Hanya instance utama yang boleh mengatur jumlah instance.
#[tauri::command]
fn add_instance(state: State<AppState>) -> Result<InstancesInfo, String> {
    if !is_main_instance() {
        return Err("Instance tes dikontrol dari instance utama".into());
    }
    let st = state.inner().clone();
    let mut kids = st.instances.lock().unwrap();
    prune_instances(&mut kids);
    if kids.len() + 1 >= MAX_INSTANCES {
        return Err(format!("Maksimal {MAX_INSTANCES} instance"));
    }
    let used: std::collections::HashSet<usize> = kids.iter().map(|(i, _)| *i).collect();
    let idx = (2..=MAX_INSTANCES)
        .find(|i| !used.contains(i))
        .ok_or_else(|| "Tidak ada slot instance kosong".to_string())?;

    let dir = st.data_dir.join("instances").join(format!("test-{idx}"));
    std::fs::create_dir_all(&dir).map_err(e2s)?;
    let port = {
        let listener = std::net::TcpListener::bind(("127.0.0.1", 0)).map_err(e2s)?;
        listener.local_addr().map_err(e2s)?.port()
    };
    let exe = std::env::current_exe().map_err(e2s)?;
    let mut cmd = std::process::Command::new(exe);
    cmd.env("DEKAT_PORT", port.to_string())
        .env("DEKAT_DIR", &dir)
        .env("WEBVIEW2_USER_DATA_FOLDER", dir.join("webview2"))
        .env("DEKAT_NAME", format!("Test {idx}"))
        // Instance tes tidak announce ke LAN supaya peer asli tidak melihat
        // user testing. Cukup sambung ke instance utama lewat loopback.
        .env("DEKAT_DISCOVERY", "0")
        .env("DEKAT_SEED", format!("127.0.0.1:{}", st.node.port()));
    let child = cmd.spawn().map_err(e2s)?;
    kids.push((idx, child));
    kids.sort_by_key(|(i, _)| *i);
    Ok(InstancesInfo {
        count: 1 + kids.len(),
        main: true,
        max: MAX_INSTANCES,
    })
}

#[tauri::command]
fn remove_instance(state: State<AppState>) -> Result<InstancesInfo, String> {
    if !is_main_instance() {
        return Err("Instance tes dikontrol dari instance utama".into());
    }
    let st = state.inner().clone();
    let mut kids = st.instances.lock().unwrap();
    let before = kids.len();
    prune_instances(&mut kids);
    // Kalau ada yang sudah ditutup manual, cukup bersihkan daftar; jangan
    // ikut menutup instance lain yang masih hidup.
    if kids.len() == before {
        if let Some((_, mut child)) = kids.pop() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
    Ok(InstancesInfo {
        count: 1 + kids.len(),
        main: true,
        max: MAX_INSTANCES,
    })
}

/// Buka file hasil terimaan pakai aplikasi default OS.
#[tauri::command]
fn open_path(app: tauri::AppHandle, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    // Link di dalam chat membuka browser default, bukan file manager.
    if path.starts_with("http://") || path.starts_with("https://") {
        return app.opener().open_url(path, None::<&str>).map_err(|e| e.to_string());
    }
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[allow(non_snake_case)] // argumen camelCase biar cocok dengan invoke() di JS
fn peers(state: State<AppState>) -> Result<Vec<PeerDto>, String> {
    Ok(peers_of(&state.node))
}

/// Foto album lagu peer (data URL) untuk panel info user. Diambil saat panel
/// dibuka, bukan ikut di setiap payload `peers`, supaya tetap ringan.
#[tauri::command]
fn peer_art(state: State<AppState>, id: String) -> Option<String> {
    let art = state.node.peer_listen_art(&id)?;
    if art.data.is_empty() {
        return None;
    }
    let mime = if art.mime.is_empty() { "image/jpeg" } else { art.mime.as_str() };
    Some(format!("data:{mime};base64,{}", art.data))
}

#[tauri::command]
fn blocked_peers(state: State<AppState>) -> Vec<String> {
    blocked_ids(&state.store)
}

/// Blokir / buka blokir satu peer. Blokir hanya berlaku di perangkat ini:
/// pesan masuk dari peer itu tetap di-ACK oleh node (pengirim melihat
/// "Terkirim") tetapi tidak disimpan/ditampilkan di UI.
#[tauri::command]
#[allow(non_snake_case)]
fn set_blocked(
    state: State<AppState>,
    peerId: String,
    blocked: bool,
) -> Result<Vec<String>, String> {
    let st = state.inner().clone();
    let mut list = blocked_ids(&st.store);
    if blocked {
        if !list.iter().any(|x| x == &peerId) {
            list.push(peerId.clone());
        }
    } else {
        list.retain(|x| x != &peerId);
    }
    let json = serde_json::to_string(&list).map_err(e2s)?;
    st.store.set_setting("blocked", &json).map_err(e2s)?;
    st.node.set_blocked(&peerId, blocked);
    Ok(list)
}

// ---------- pump event core → UI ----------

fn thread_label(store: &Store, node: &Node, id: &str) -> String {
    if let Ok(Some(t)) = store.thread(id) {
        if !t.name.is_empty() {
            return t.name;
        }
    }
    if id == BROADCAST {
        return "Broadcast LAN".into();
    }
    if is_room(id) {
        return "Grup".into();
    }
    node.peer(id)
        .map(|p| p.name)
        .unwrap_or_else(|| id[..6.min(id.len())].to_string())
}

fn ensure_thread_for(
    store: &Store,
    node: &Node,
    thread_id: &str,
    kind: &str,
    members: Vec<String>,
) -> Thread {
    ensure_thread_named(store, node, thread_id, kind, members, "", "")
}

/// Sama seperti `ensure_thread_for`, tapi memakai nama grup dari frame.
///
/// Kalau thread sudah ada, namanya diperbarui ketika frame membawa nama baru —
/// jadi mengganti nama grup di sisi pengirim ikut terlihat di anggota lain.
fn ensure_thread_named(
    store: &Store,
    node: &Node,
    thread_id: &str,
    kind: &str,
    members: Vec<String>,
    room_name: &str,
    creator: &str,
) -> Thread {
    let from_frame = room_name.trim();
    if let Ok(Some(mut t)) = store.thread(thread_id) {
        let mut changed = false;
        // Jangan menimpa nama khusus yang sudah ada dengan label generik.
        if !from_frame.is_empty() && t.name != from_frame {
            t.name = from_frame.to_string();
            changed = true;
        }
        // Pembuat grup ikut dipelajari dari frame (grup versi lama belum punya).
        if !creator.is_empty() && t.creator.is_empty() {
            t.creator = creator.to_string();
            changed = true;
        }
        // Daftar anggota terbaru ikut disegarkan dari frame teks.
        if !members.is_empty() && t.members != members {
            t.members = members;
            changed = true;
        }
        if changed {
            let _ = store.ensure_thread(&t);
        }
        return t;
    }
    let t = Thread {
        id: thread_id.to_string(),
        kind: kind.to_string(),
        name: if from_frame.is_empty() {
            thread_label(store, node, thread_id)
        } else {
            from_frame.to_string()
        },
        members,
        creator: creator.to_string(),
        avatar: String::new(),
        last_ts: 0,
        unread: 0,
        manual_unread: false,
        preview: String::new(),
        pinned: false,
        archived: false,
    };
    let _ = store.ensure_thread(&t);
    t
}

fn handle_event(app: &tauri::AppHandle, st: &AppState, ev: Event) {
    match ev {
        Event::Text {
            id,
            from,
            from_name,
            to,
            body,
            ts,
            mine,
            members,
            room_name,
            room_creator,
            reply_to,
            forwarded,
        } => {
            // Blokir senyap: frame sudah di-ACK oleh core, jadi pengirim tetap
            // melihat "Terkirim"; di sini pesannya tidak disimpan/ditampilkan.
            if !mine && is_blocked(&st.store, &from) {
                return;
            }
            let (thread_id, kind, mems) = if is_room(&to) {
                (to.clone(), "group", members.clone().unwrap_or_default())
            } else if to == BROADCAST {
                (BROADCAST.to_string(), "broadcast", vec![])
            } else {
                // DM: thread id = lawan bicara
                let other = if mine { to.clone() } else { from.clone() };
                (other.clone(), "dm", vec![other])
            };
            // Nama grup ikut disimpan/diperbarui supaya anggota lain tidak
            // melihat label generik "Grup".
            ensure_thread_named(
                &st.store,
                &st.node,
                &thread_id,
                kind,
                mems,
                &room_name,
                &room_creator,
            );
            let msg = StoredMessage {
                id,
                thread_id: thread_id.clone(),
                from_id: from,
                from_name,
                body,
                ts,
                mine,
                delivered: false,
                read: false,
                attachment: None,
                reply_to,
                reactions: Vec::new(),
                deleted: false,
                forwarded,
                queued: false,
            };
            if st.store.save_message(&msg).is_err() {
                return;
            }
            let active = st.active.lock().unwrap().as_deref() == Some(thread_id.as_str());
            if !mine && !active {
                let _ = st.store.bump_unread(&thread_id);
            }
            let thread = st.store.thread(&thread_id).ok().flatten();
            // Saat jendela tidak fokus/visible/minimized: kedipkan taskbar dan
            // tampilkan popup Dekat sendiri. In-app toast tetap mengikuti thread
            // yang sedang dibuka.
            let win = app.get_webview_window("main");
            let focused = win.as_ref().and_then(|w| w.is_focused().ok()).unwrap_or(false);
            let visible = win.as_ref().and_then(|w| w.is_visible().ok()).unwrap_or(true);
            let minimized = win.as_ref().and_then(|w| w.is_minimized().ok()).unwrap_or(false);
            let in_foreground = focused && visible && !minimized;
            // Status "Jangan Ganggu" mematikan notifikasi lewat notify_flags().
            let (notify_inapp, notify_native) = notify_flags(
                mine,
                active,
                in_foreground,
                st.node.status() == Status::Dnd || !read_settings(&st.store).notif_popup,
            );
            if notify_native {
                // Kedipkan taskbar, lalu tampilkan popup Dekat sendiri (satu-satunya
                // notifikasi: tidak ada lagi toast sistem Windows di sebelahnya).
                notify_incoming(&app);

                // Popup sendiri, muncul juga saat Focus Assist Windows aktif.
                // Klik "Buka" membuka thread-nya.
                let popup_title = match &thread {
                    Some(t) if t.kind == "group" => format!("{} · {}", msg.from_name, t.name),
                    _ => msg.from_name.clone(),
                };
                let popup_body = if msg.body.trim().is_empty() {
                    msg.attachment
                        .as_ref()
                        .map(|a| format!("📎 {}", a.name))
                        .unwrap_or_else(|| "(kosong)".to_string())
                } else {
                    msg.body.chars().take(120).collect::<String>()
                };
                show_notification_popup(&app, &st, &thread_id, &popup_title, &popup_body);
            }
            let _ = app.emit(
                "lc://msg",
                serde_json::json!({
                    "threadId": thread_id,
                    "message": msg,
                    "thread": thread,
                    "notify": notify_inapp,
                    "native": notify_native,
                }),
            );
        }
        Event::Ack { id, ts } => {
            let _ = app.emit("lc://ack", serde_json::json!({ "messageId": id, "ts": ts }));
        }
        Event::Reaction {
            message_id,
            thread_id,
            from,
            from_name,
            emoji,
            add,
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            if st
                .store
                .set_reaction(&thread_id, &message_id, &from, &from_name, &emoji, add)
                .unwrap_or(false)
            {
                let _ = app.emit(
                    "lc://reaction",
                    serde_json::json!({
                        "threadId": thread_id,
                        "messageId": message_id,
                        "emoji": emoji,
                        "add": add,
                        "from": from,
                        "fromName": from_name,
                    }),
                );
            }
        }
        Event::MessageDeleted {
            message_id,
            thread_id,
            from,
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            // Simpan sebagai tombstone (bukan hapus baris) supaya riwayat tetap utuh.
            let _ = st.store.mark_deleted(&thread_id, &message_id);
            let _ = app.emit(
                "lc://msg-deleted",
                serde_json::json!({ "threadId": thread_id, "messageId": message_id, "by": from }),
            );
        }
        Event::Typing { from, to, on } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            let thread_id = if from == st.node.id() { to } else { from.clone() };
            let _ = app.emit(
                "lc://typing",
                serde_json::json!({ "threadId": thread_id, "on": on, "from": from }),
            );
        }
        Event::Read {
            from,
            up_to_ts,
            ..
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            let _ = st.store.mark_receipt_read(&from, up_to_ts);
            let _ = app.emit(
                "lc://read",
                serde_json::json!({ "threadId": from, "upToTs": up_to_ts }),
            );
        }
        Event::PeerUp(_)
        | Event::PeerDown(_)
        | Event::PeerStatus { .. }
        | Event::PeerProfile { .. } => {
            let _ = app.emit("lc://peers", serde_json::json!({ "peers": peers_of(&st.node) }));
        }
        Event::PeerConnected(id) => {
            sync_reactions_to_peer(&st, &id);
            // Ulangi setelah peer selesai startup. Reaksi pertama bisa tiba
            // sebelum event loop UI peer siap dan hilang.
            let st_late = st.clone();
            let id_late = id.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(2000));
                sync_reactions_to_peer(&st_late, &id_late);
            });
            let _ = app.emit("lc://peers", serde_json::json!({ "peers": peers_of(&st.node) }));
        }
        Event::GroupUpdated {
            room_id,
            from,
            name,
            members,
            creator,
            avatar,
        } => {
            let existing = st.store.thread(&room_id).ok().flatten();
            let i_am_member = members.iter().any(|m| m == st.node.id());
            // Update untuk grup yang belum kita kenal: buat thread baru, tapi
            // hanya kalau kita memang anggota (mis. baru ditambahkan admin).
            if existing.is_none() && !i_am_member {
                return;
            }
            let mut t = match existing {
                Some(t) => t,
                None => Thread {
                    id: room_id.clone(),
                    kind: "group".into(),
                    name: name.clone(),
                    members: members.clone(),
                    creator: creator.clone(),
                    avatar: avatar.clone(),
                    last_ts: dekat_core::proto::now_ms(),
                    unread: 0,
                    manual_unread: false,
                    preview: String::new(),
                    pinned: false,
                    archived: false,
                },
            };
            // Hanya pembuat grup yang boleh mengubah; grup versi lama (creator
            // kosong) tetap diterima supaya tidak terkunci.
            if !t.creator.is_empty() && t.creator != from {
                return;
            }
            if !creator.is_empty() {
                t.creator = creator;
            }
            if !name.trim().is_empty() {
                t.name = name;
            }
            // Avatar hanya diganti kalau frame membawa foto baru.
            if !avatar.is_empty() {
                t.avatar = avatar;
            }
            t.members = members.clone();
            if !i_am_member {
                // Kita dikeluarkan dari grup: hapus thread lokal.
                let _ = st.store.delete_thread(&room_id);
                let _ = app.emit(
                    "lc://group-removed",
                    serde_json::json!({ "threadId": room_id, "by": from }),
                );
                return;
            }
            let _ = st.store.ensure_thread(&t);
            let _ = app.emit("lc://group-updated", serde_json::json!({ "thread": t }));
        }
        Event::GroupDeleted { room_id, from } => {
            let Some(t) = st.store.thread(&room_id).ok().flatten() else {
                return;
            };
            if !t.creator.is_empty() && t.creator != from {
                return;
            }
            let _ = st.store.delete_thread(&room_id);
            let _ = app.emit(
                "lc://group-deleted",
                serde_json::json!({ "threadId": room_id, "by": from }),
            );
        }
        Event::FileOffer {
            id,
            from,
            from_name,
            to,
            name,
            size,
            ts,
            mine,
            members,
            forwarded,
        } => {
            // hanya file masuk yang perlu dicatat di thread; yang keluar sudah
            // disimpan oleh command send_file (biar tidak dobel)
            if mine || is_blocked(&st.store, &from) {
                return;
            }
            // File di grup harus jatuh di thread grup yang sama dengan pesan
            // teks, bukan thread DM dengan pengirim.
            let room = is_room(&to);
            let thread_id = if room { to.clone() } else { from.clone() };
            let kind = if room { "group" } else { "dm" };
            if room {
                ensure_thread_named(
                    &st.store,
                    &st.node,
                    &thread_id,
                    kind,
                    members.clone().unwrap_or_default(),
                    "",
                    "",
                );
            } else {
                ensure_thread_for(&st.store, &st.node, &thread_id, "dm", vec![thread_id.clone()]);
            }
            let msg = StoredMessage {
                id,
                thread_id: thread_id.clone(),
                from_id: from,
                from_name,
                body: String::new(),
                ts,
                mine: false,
                delivered: false,
                read: false,
                attachment: Some(Attachment {
                    name: name.clone(),
                    size,
                    path: String::new(),
                    sha256: String::new(),
                    mime: String::new(),
                }),
                reply_to: None,
                reactions: Vec::new(),
                deleted: false,
                forwarded,
                queued: false,
            };
            let _ = st.store.save_message(&msg);
            let _ = st.store.bump_unread(&thread_id);
            let _ = app.emit(
                "lc://file-offer",
                serde_json::json!({ "threadId": thread_id, "message": msg, "thread": st.store.thread(&thread_id).ok().flatten() }),
            );
        }
        Event::FileProgress {
            id,
            name,
            sent_bytes,
            total_bytes,
            outgoing,
        } => {
            let _ = app.emit(
                "lc://file-progress",
                serde_json::json!({
                    "id": id, "name": name, "sentBytes": sent_bytes,
                    "totalBytes": total_bytes, "outgoing": outgoing
                }),
            );
        }
        Event::FileReceived {
            id,
            from,
            from_name,
            to,
            name,
            size,
            path,
            ts,
            members,
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            // Sama seperti offer: file grup masuk ke thread grupnya.
            let room = is_room(&to);
            let thread_id = if room { to } else { from.clone() };
            let _ = members;
            // pesan sudah dibuat saat offer; sekarang lengkapi path + sha256
            // (flag "Diteruskan" ikut dari pesan yang dibuat saat offer)
            let forwarded = st
                .store
                .message(&id)
                .ok()
                .flatten()
                .map(|m| m.forwarded)
                .unwrap_or(false);
            let msg = StoredMessage {
                id,
                thread_id: thread_id.clone(),
                from_id: from,
                from_name,
                body: String::new(),
                ts,
                mine: false,
                delivered: true,
                read: false,
                attachment: Some(Attachment {
                    name: name.clone(),
                    size,
                    path: path.clone(),
                    sha256: dekat_core::files::sha256_file(std::path::Path::new(&path))
                        .unwrap_or_default(),
                    mime: String::new(),
                }),
                reply_to: None,
                reactions: Vec::new(),
                deleted: false,
                forwarded,
                queued: false,
            };
            let _ = st.store.save_message(&msg);
            let _ = app.emit(
                "lc://file-received",
                serde_json::json!({ "threadId": thread_id, "message": msg }),
            );
        }
        Event::FileFailed { id, name, reason } => {
            let _ = app.emit(
                "lc://file-failed",
                serde_json::json!({ "id": id, "name": name, "reason": reason }),
            );
        }
        Event::CallIncoming {
            call_id,
            from,
            from_name,
            sdp,
            members,
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            // Panggilan masuk butuh perhatian langsung: munculkan Dekat di paling
            // atas (juga saat minimized di tray atau tertutup window lain) supaya
            // layar panggilan bisa langsung dijawab.
            show_main(app);
            let group_call = members.len() > 2;
            let caller = if from_name.trim().is_empty() {
                "Seseorang".to_string()
            } else {
                from_name.clone()
            };
            let thread_id = if group_call {
                st.store
                    .threads()
                    .ok()
                    .and_then(|ts| {
                        ts.into_iter()
                            .find(|t| {
                                t.kind == "group"
                                    && t.members.iter().any(|m| m == &from)
                            })
                            .map(|t| t.id)
                    })
                    .unwrap_or_else(|| from.clone())
            } else {
                from.clone()
            };
            let body = if group_call {
                format!("{caller} · panggilan grup")
            } else {
                format!("{caller} sedang memanggil")
            };
            // Di status "Jangan Ganggu" tidak ada popup notifikasi; layar panggilan
            // di app tetap muncul karena panggilan bukan notifikasi.
            if st.node.status() != Status::Dnd && read_settings(&st.store).notif_popup {
                show_notification_popup(&app, &st, &thread_id, "Panggilan suara", &body);
            }
            let _ = app.emit(
                "lc://call-incoming",
                serde_json::json!({
                    "callId": call_id, "from": from, "fromName": from_name,
                    "sdp": sdp, "members": members,
                }),
            );
        }
        Event::CallAccepted { call_id, from, sdp } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            let _ = app.emit(
                "lc://call-accepted",
                serde_json::json!({ "callId": call_id, "from": from, "sdp": sdp }),
            );
        }
        Event::CallRejected {
            call_id,
            from,
            reason,
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            let _ = app.emit(
                "lc://call-rejected",
                serde_json::json!({ "callId": call_id, "from": from, "reason": reason }),
            );
        }
        Event::CallIce {
            call_id,
            from,
            candidate,
            sdp_mid,
            sdp_mline_index,
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            let _ = app.emit(
                "lc://call-ice",
                serde_json::json!({
                    "callId": call_id, "from": from, "candidate": candidate,
                    "sdpMid": sdp_mid, "sdpMlineIndex": sdp_mline_index
                }),
            );
        }
        Event::CallEnded {
            call_id,
            from,
            reason,
        } => {
            if is_blocked(&st.store, &from) {
                return;
            }
            let _ = app.emit(
                "lc://call-ended",
                serde_json::json!({ "callId": call_id, "from": from, "reason": reason }),
            );
        }
        Event::Warn(w) => {
            let _ = app.emit("lc://warn", serde_json::json!({ "message": w }));
        }
    }
}

/// Nama default: `DEKAT_NAME` → USERNAME (Windows) / USER (Unix) → "user".
fn default_name() -> String {
    for key in ["USERNAME", "USER"] {
        if let Ok(v) = std::env::var(key) {
            if !v.trim().is_empty() {
                return v;
            }
        }
    }
    "user".into()
}

/// Folder data default. Di Windows pakai %APPDATA%\Dekat, di Unix ~/.dekat.
/// Folder tempat file yang diterima disimpan: `Downloads/Dekat`.
///
/// Bisa ditimpa dengan `DEKAT_FILES_DIR` (mis. untuk menyimpan ke drive lain).
fn files_dir() -> std::path::PathBuf {
    if let Ok(p) = std::env::var("DEKAT_FILES_DIR") {
        if !p.trim().is_empty() {
            return std::path::PathBuf::from(p);
        }
    }
    let base = if cfg!(windows) {
        // USERPROFILE ada di Windows; HOME biasanya tidak diset untuk app GUI.
        std::env::var("USERPROFILE")
            .map(std::path::PathBuf::from)
            .or_else(|_| std::env::var("HOME").map(std::path::PathBuf::from))
    } else {
        std::env::var("HOME").map(std::path::PathBuf::from)
    };
    match base {
        Ok(home) => home.join("Downloads").join("Dekat"),
        // Fallback: di samping executable.
        Err(_) => std::env::current_dir()
            .unwrap_or_else(|_| std::path::PathBuf::from("."))
            .join("Dekat"),
    }
}

/// Migrasi sekali jalan dari nama lama (LAN Chat): `lanchat.db` → `dekat.db`.
///
/// Tanpa ini, siapa pun yang sudah memakai build lama akan kehilangan riwayat
/// chat-nya tanpa peringatan — DB-nya cuma "hilang" karena namanya beda.
fn migrate_legacy_db(dir: &std::path::Path) {
    let new = dir.join("dekat.db");
    let old = dir.join("lanchat.db");
    if old.exists() && !new.exists() {
        let _ = std::fs::rename(&old, &new);
        // SQLite WAL/SHM ikut dipindah, kalau tidak transaksi terakhir bisa rusak.
        for suffix in ["-wal", "-shm"] {
            let o = dir.join(format!("lanchat.db{suffix}"));
            if o.exists() {
                let _ = std::fs::rename(&o, dir.join(format!("dekat.db{suffix}")));
            }
        }
    }
}

fn default_data_dir() -> std::path::PathBuf {
    let legacy = |p: std::path::PathBuf| -> std::path::PathBuf {
        // ~/.lanchat → ~/.dekat, sekali saja, supaya identitas + riwayat ikut.
        if !p.exists() {
            if let Some(parent) = p.parent() {
                let old = parent.join(".lanchat");
                if old.exists() {
                    let _ = std::fs::rename(&old, &p);
                }
            }
        }
        p
    };
    if cfg!(windows) {
        if let Ok(appdata) = std::env::var("APPDATA") {
            return legacy(std::path::PathBuf::from(appdata).join("Dekat"));
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        return legacy(std::path::PathBuf::from(home).join(".dekat"));
    }
    // fallback terakhir: folder di samping executable
    std::env::current_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("."))
        .join(".dekat")
}

/// Tampilkan error fatal ke user lalu keluar dengan rapi (tanpa panic).
///
/// Dipakai kalau hal yang benar-benar esensial gagal (mis. port TCP dipakai
/// proses lain) — lebih baik dialog yang jelas daripada panik "Failed to setup app".
fn fatal(app: &tauri::AppHandle, msg: &str) -> ! {
    eprintln!("[dekat] {msg}");
    use tauri_plugin_dialog::DialogExt;
    app.dialog()
        .message(msg)
        .title("Dekat tidak bisa dijalankan")
        .blocking_show();
    std::process::exit(1);
}

/// Tampilkan window utama, termasuk memulihkannya dari keadaan minimized.
///
/// `show()` saja tidak cukup di Windows: `ShowWindow(SW_SHOW)` pada window yang
/// sedang minimized tidak mengembalikannya ke ukuran normal, jadi klik tray
/// terlihat seperti tidak melakukan apa-apa. `unminimize()` melakukan
/// `SW_RESTORE` lebih dulu.
fn show_main(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        #[cfg(windows)]
        {
            #[link(name = "user32")]
            extern "system" {
                fn ShowWindow(hwnd: isize, cmd: i32) -> i32;
                fn SetForegroundWindow(hwnd: isize) -> i32;
            }
            if let Ok(hwnd) = w.hwnd() {
                // SAFETY: hwnd berasal dari window Tauri yang masih hidup.
                unsafe {
                    ShowWindow(hwnd.0 as isize, 9); // SW_RESTORE
                    SetForegroundWindow(hwnd.0 as isize);
                }
            }
        }
        let _ = w.set_focus();
    }
}

/// Ubah status dari menu tray lalu beri tahu UI supaya pill status ikut berubah.
fn set_status_from_tray(app: &tauri::AppHandle, status: Status) {
    if let Some(st) = app.try_state::<AppState>() {
        st.node.set_status(status);
        update_tray_checks(status);
        let _ = app.emit(
            "lc://my-status",
            serde_json::json!({ "status": status.as_str() }),
        );
    }
}

/// Tampilkan jendela tanpa merebut fokus keyboard.
#[cfg(windows)]
fn show_window_no_activate(w: &tauri::WebviewWindow) {
    #[link(name = "user32")]
    extern "system" {
        fn ShowWindow(hwnd: isize, cmd: i32) -> i32;
        fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
    }
    if let Ok(hwnd) = w.hwnd() {
        let h = hwnd.0 as isize;
        const SW_SHOWNOACTIVATE: i32 = 4;
        const HWND_TOPMOST: isize = -1;
        const SWP_NOSIZE: u32 = 0x0001;
        const SWP_NOMOVE: u32 = 0x0002;
        const SWP_NOACTIVATE: u32 = 0x0010;
        const SWP_SHOWWINDOW: u32 = 0x0040;
        // SAFETY: hwnd berasal dari window Tauri yang masih hidup.
        unsafe {
            ShowWindow(h, SW_SHOWNOACTIVATE);
            SetWindowPos(
                h,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }
}

#[cfg(not(windows))]
fn show_window_no_activate(w: &tauri::WebviewWindow) {
    let _ = w.show();
}

/// Sembunyikan window. `w.hide()` saja tidak cukup untuk popup: kita
/// menampilkannya lewat Win32 `SW_SHOWNOACTIVATE`, sehingga state internal
/// Tauri masih menganggapnya hidden dan `hide()` jadi no-op. Panggil
/// `ShowWindow(SW_HIDE)` langsung sebagai fallback.
fn hide_window(w: &tauri::WebviewWindow) {
    let _ = w.hide();
    #[cfg(windows)]
    {
        #[link(name = "user32")]
        extern "system" {
            fn ShowWindow(hwnd: isize, cmd: i32) -> i32;
        }
        if let Ok(hwnd) = w.hwnd() {
            // SAFETY: hwnd berasal dari window Tauri yang masih hidup.
            unsafe {
                ShowWindow(hwnd.0 as isize, 0); // SW_HIDE
            }
        }
    }
}

/// Tampilkan popup notifikasi kecil di kanan bawah, 6 detik, tanpa fokus.
fn show_notification_popup(
    app: &tauri::AppHandle,
    st: &AppState,
    thread_id: &str,
    title: &str,
    body: &str,
) {
    let Some(w) = app.get_webview_window("popup") else {
        return;
    };
    let gen = {
        let mut g = st.popup_gen.lock().unwrap();
        *g += 1;
        *g
    };
    if let Ok(Some(m)) = app.primary_monitor() {
        let size = m.size();
        let pos = m.position();
        let scale = m.scale_factor();
        let ww = (360.0 * scale).round() as i32;
        let wh = (104.0 * scale).round() as i32;
        let margin = (16.0 * scale).round() as i32;
        let taskbar = (56.0 * scale).round() as i32;
        let x = pos.x + size.width as i32 - ww - margin;
        let y = pos.y + size.height as i32 - wh - margin - taskbar;
        let _ = w.set_position(tauri::PhysicalPosition::new(x, y));
    }
    let payload = serde_json::json!({
        "threadId": thread_id,
        "title": title,
        "body": body,
    });
    let _ = w.eval(&format!("window.__showPopup && window.__showPopup({payload});"));
    show_window_no_activate(&w);
    let _ = w.set_always_on_top(true);

    let app2 = app.clone();
    let st2 = st.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(6)).await;
        if *st2.popup_gen.lock().unwrap() == gen {
            if let Some(w) = app2.get_webview_window("popup") {
                hide_window(&w);
            }
        }
    });
}

#[tauri::command]
fn hide_popup(app: tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("popup") {
        hide_window(&w);
    }
}

#[tauri::command]
#[allow(non_snake_case)]
fn open_thread_from_popup(app: tauri::AppHandle, threadId: String) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("popup") {
        hide_window(&w);
    }
    show_main(&app);
    app.emit(
        "lc://open-thread",
        serde_json::json!({ "threadId": threadId }),
    )
    .map_err(|e| e.to_string())
}

/// Autostart: jalankan Dekat otomatis saat user login.
///
/// Windows memakai nilai `Run` di HKCU (tanpa admin, sama seperti installer
/// per-user). Linux memakai file `.desktop` di `~/.config/autostart`.
#[cfg(windows)]
mod autostart {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    const VALUE: &str = "Dekat";
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    fn reg(args: &[&str]) -> std::io::Result<std::process::Output> {
        Command::new("reg")
            .args(args)
            .creation_flags(CREATE_NO_WINDOW)
            .output()
    }

    pub fn is_enabled() -> bool {
        reg(&["query", KEY, "/v", VALUE])
            .map(|o| o.status.success())
            .unwrap_or(false)
    }

    pub fn set_enabled(enabled: bool) -> Result<(), String> {
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            // `--tray`: saat login Dekat tidak memunculkan window, cukup tray.
            let val = format!("\"{}\" --tray", exe.display());
            let args = ["add", KEY, "/v", VALUE, "/t", "REG_SZ", "/d", val.as_str(), "/f"];
            let out = reg(&args).map_err(|e| e.to_string())?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
        } else {
            let _ = reg(&["delete", KEY, "/v", VALUE, "/f"]);
        }
        Ok(())
    }

    /// Entri `Run` buatan versi lama belum memakai `--tray`, jadi Dekat masih
    /// terbuka di depan saat login. Tulis ulang entri itu sekali di start.
    pub fn normalize() {
        if !is_enabled() {
            return;
        }
        let has_flag = reg(&["query", KEY, "/v", VALUE])
            .map(|o| String::from_utf8_lossy(&o.stdout).contains("--tray"))
            .unwrap_or(false);
        if !has_flag {
            let _ = set_enabled(true);
        }
    }
}

#[cfg(not(windows))]
mod autostart {
    use std::path::PathBuf;

    fn desktop_file() -> Option<PathBuf> {
        let home = std::env::var("HOME").ok()?;
        Some(PathBuf::from(home).join(".config/autostart/dekat.desktop"))
    }

    pub fn is_enabled() -> bool {
        desktop_file().map(|p| p.exists()).unwrap_or(false)
    }

    pub fn set_enabled(enabled: bool) -> Result<(), String> {
        let path = desktop_file().ok_or("HOME tidak diketahui")?;
        if enabled {
            if let Some(dir) = path.parent() {
                std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
            }
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let content = format!(
                "[Desktop Entry]\nType=Application\nName=Dekat\nExec={} --tray\nX-GNOME-Autostart-enabled=true\n",
                exe.display()
            );
            std::fs::write(&path, content).map_err(|e| e.to_string())?;
        } else if path.exists() {
            std::fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    /// File `.desktop` buatan versi lama belum memakai `--tray`; tulis ulang
    /// supaya autostart tidak membuka window di depan.
    pub fn normalize() {
        let Some(path) = desktop_file() else {
            return;
        };
        let Ok(content) = std::fs::read_to_string(&path) else {
            return;
        };
        if !content.contains("--tray") {
            let _ = set_enabled(true);
        }
    }
}

#[tauri::command]
fn autostart_enabled() -> bool {
    autostart::is_enabled()
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<(), String> {
    autostart::set_enabled(enabled)
}

/// Autostart menulis entry dengan `--tray`, jadi Dekat cukup duduk di tray dan
/// window utama (yang `visible:false` di tauri.conf.json) tidak dibuka.
fn starts_hidden<I: IntoIterator<Item = String>>(args: I) -> bool {
    args.into_iter().any(|a| a == "--tray")
}

#[cfg(test)]
mod tray_start_tests {
    use super::*;

    #[test]
    fn flag_tray_membuat_start_tersembunyi() {
        assert!(starts_hidden(["--tray".to_string()]));
        assert!(starts_hidden(["--tray".to_string(), "--lain".to_string()]));
    }

    #[test]
    fn buka_manual_tanpa_flag_tetap_menampilkan_window() {
        assert!(!starts_hidden(Vec::<String>::new()));
        assert!(!starts_hidden(["--trayy".to_string()]));
    }
}

// ---------- update dari GitHub Releases ----------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateInfo {
    current: String,
    latest: String,
    available: bool,
    notes: String,
    page_url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    download_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    asset_name: Option<String>,
}

#[cfg(test)]
mod notify_tests {
    use super::*;

    /// Status "Jangan Ganggu" mematikan toast in-app sekaligus popup + kedip
    /// taskbar, apa pun posisi jendela saat pesan masuk.
    #[test]
    fn dnd_mematikan_semua_notifikasi() {
        assert_eq!(notify_flags(false, false, true, true), (false, false));
        assert_eq!(notify_flags(false, false, false, true), (false, false));
        assert_eq!(notify_flags(false, true, false, true), (false, false));
    }

    /// Tanpa DND, perilaku lama harus tetap sama.
    #[test]
    fn tanpa_dnd_notifikasi_seperti_biasa() {
        // Jendela di depan, thread lain dibuka: toast in-app saja.
        assert_eq!(notify_flags(false, false, true, false), (true, false));
        // Jendela di belakang/minimized: toast + popup.
        assert_eq!(notify_flags(false, false, false, false), (true, true));
        // Pesan sendiri (kiriman perangkat lain): tidak ada notifikasi.
        assert_eq!(notify_flags(true, false, false, false), (false, false));
        // Thread aktif, jendela di depan: tidak ada notifikasi.
        assert_eq!(notify_flags(false, true, true, false), (false, false));
    }
}

#[cfg(test)]
mod update_tests {
    use super::*;

    /// UI membaca `downloadUrl`/`assetName`; pastikan serde benar-benar
    /// mengirim camelCase (bukan `download_url`/`asset_name`).
    #[test]
    fn update_info_dikirim_camel_case() {
        let u = UpdateInfo {
            current: "0.3.6".into(),
            latest: "v0.3.7".into(),
            available: true,
            notes: String::new(),
            page_url: "https://example.test/release".into(),
            download_url: Some("https://example.test/setup.exe".into()),
            asset_name: Some("Dekat-setup.exe".into()),
        };
        let v = serde_json::to_value(&u).unwrap();
        assert!(v.get("downloadUrl").is_some(), "downloadUrl harus ada: {v}");
        assert!(v.get("assetName").is_some(), "assetName harus ada: {v}");
        assert!(v.get("pageUrl").is_some(), "pageUrl harus ada: {v}");
        assert!(v.get("download_url").is_none(), "snake_case tidak boleh dikirim: {v}");
    }

    /// Update harus meninggalkan app yang terbuka lagi: skrip menunggu installer
    /// selesai (`-Wait`), menunggu exe tidak terkunci, lalu menjalankannya.
    #[test]
    fn skrip_relaunch_membuka_app_setelah_installer() {
        let installer = std::path::Path::new(r"C:\Users\a\AppData\Local\Temp\Dekat-update-setup.exe");
        let exe = std::path::Path::new(r"C:\Users\a\AppData\Local\Dekat\dekat-desktop.exe");
        let s = update_relaunch_script(
            &installer.to_string_lossy(),
            &["/S".to_string()],
            exe,
            installer,
        );
        assert!(s.contains("-Wait"), "installer harus ditunggu: {s}");
        assert!(
            s.contains("$exe='C:\\Users\\a\\AppData\\Local\\Dekat\\dekat-desktop.exe'"),
            "path exe yang baru harus dipakai: {s}"
        );
        assert!(
            s.contains("{ Start-Process -FilePath $exe }"),
            "exe harus dijalankan ulang setelah update: {s}"
        );
        assert!(s.contains("-ArgumentList @('/S')"), "mode senyap harus dipakai: {s}");
        assert!(
            s.contains("Remove-Item -LiteralPath 'C:\\Users\\a\\AppData\\Local\\Temp\\Dekat-update-setup.exe'"),
            "installer sementara harus dihapus: {s}"
        );
    }

    /// Kutip tunggal di path bisa merusak skrip PowerShell kalau tidak digandakan.
    #[test]
    fn skrip_relaunch_menggandakan_kutip_tunggal() {
        let s = update_relaunch_script(
            "msiexec",
            &["/i".to_string(), r"C:\Temp\De'kat.msi".to_string()],
            std::path::Path::new(r"C:\Apps\dekat-desktop.exe"),
            std::path::Path::new(r"C:\Temp\De'kat.msi"),
        );
        assert!(s.contains("De''kat.msi"), "kutip tunggal harus di-escape: {s}");
        assert!(s.contains("-ArgumentList @('/i','C:\\Temp\\De''kat.msi')"), "{s}");
    }
}

/// `v0.3.3` / `0.3.3-beta` → `(0, 3, 3)`.
fn version_tuple(raw: &str) -> (u32, u32, u32) {
    let s = raw.trim().trim_start_matches('v');
    let mut parts = s.split(|c: char| c == '.' || c == '-' || c == '+');
    let mut next = || parts.next().and_then(|x| x.parse::<u32>().ok()).unwrap_or(0);
    (next(), next(), next())
}

#[tauri::command]
fn app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

/// Tanya rilis terbaru **tanpa GitHub API**.
///
/// `github.com/.../releases/latest` di-redirect ke `/releases/tag/<versi>`.
/// Kita ambil tag dari URL akhir lalu susun URL aset installer. Halaman biasa
/// tidak terkena limit API 60 request/jam, jadi tidak muncul error 403.
#[tauri::command]
async fn check_update(app: tauri::AppHandle) -> Result<UpdateInfo, String> {
    let current = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || -> Result<UpdateInfo, String> {
        let resp = ureq::get("https://github.com/natsutamura/dekat/releases/latest")
            .set("User-Agent", "Dekat-Updater")
            .call()
            .map_err(|e| match e {
                ureq::Error::Status(code @ (403 | 429), _) => format!(
                    "GitHub membatasi permintaan (HTTP {code}). Coba lagi beberapa menit lagi."
                ),
                other => format!("gagal menghubungi GitHub: {other}"),
            })?;
        let page_url = resp.get_url().to_string();
        let latest = page_url
            .split("/tag/")
            .nth(1)
            .unwrap_or("")
            .split(['?', '#'])
            .next()
            .unwrap_or("")
            .trim_matches('/')
            .to_string();
        if latest.is_empty() {
            return Err("tidak menemukan tag rilis terbaru di halaman GitHub".into());
        }
        let (asset_name, download_url) = if cfg!(windows) {
            (
                "Dekat-setup.exe".to_string(),
                format!(
                    "https://github.com/natsutamura/dekat/releases/download/{latest}/Dekat-setup.exe"
                ),
            )
        } else {
            (
                "Dekat-x86_64.AppImage".to_string(),
                format!(
                    "https://github.com/natsutamura/dekat/releases/download/{latest}/Dekat-x86_64.AppImage"
                ),
            )
        };
        let available = version_tuple(&latest) > version_tuple(&current);
        Ok(UpdateInfo {
            current,
            latest,
            available,
            notes: String::new(),
            page_url,
            download_url: if available { Some(download_url) } else { None },
            asset_name: if available { Some(asset_name) } else { None },
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Skrip PowerShell: tunggu proses lama keluar, pasang update secara senyap,
/// tunggu file exe tidak lagi dikunci installer, hapus installer sementara,
/// lalu buka Dekat versi baru.
///
/// Dulu app hanya keluar setelah menyerahkan installer ke Windows, jadi setelah
/// update pengguna harus membuka Dekat sendiri. Skrip ini yang membukanya lagi.
#[cfg_attr(not(windows), allow(dead_code))]
fn update_relaunch_script(
    program: &str,
    args: &[String],
    exe: &std::path::Path,
    cleanup: &std::path::Path,
) -> String {
    // Kutip tunggal PowerShell di-escape dengan menggandakannya.
    let q = |p: &str| format!("'{}'", p.replace('\'', "''"));
    let arg_list = format!(
        "@({})",
        args.iter().map(|a| q(a)).collect::<Vec<_>>().join(",")
    );
    format!(
        "$ErrorActionPreference='SilentlyContinue'; \
$exe={exe}; $proc=[IO.Path]::GetFileNameWithoutExtension($exe); \
Start-Sleep -Milliseconds 900; \
Start-Process -FilePath {program} -ArgumentList {args} -Wait; \
for($i=0; $i -lt 120; $i++){{ \
  if(Get-Process -Name $proc -ErrorAction SilentlyContinue){{ break }}; \
  try {{ $f=[IO.File]::Open($exe,'Open','ReadWrite','None'); $f.Close(); break }} \
  catch {{ Start-Sleep -Milliseconds 500 }} \
}}; \
Remove-Item -LiteralPath {cleanup} -Force; \
if(-not (Get-Process -Name $proc -ErrorAction SilentlyContinue)) {{ Start-Process -FilePath $exe }}",
        exe = q(&exe.to_string_lossy()),
        program = q(program),
        args = arg_list,
        cleanup = q(&cleanup.to_string_lossy()),
    )
}

/// Jalankan `update_relaunch_script` di proses PowerShell terpisah, jadi skrip
/// tetap hidup setelah app ini keluar.
#[cfg(windows)]
fn spawn_update_relauncher(
    program: &str,
    args: &[String],
    exe: &std::path::Path,
    cleanup: &std::path::Path,
) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            &update_relaunch_script(program, args, exe, cleanup),
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("gagal memulai pemasang update: {e}"))
}

/// Unduh installer rilis terbaru lalu pasang. Windows: skrip relaunch yang
/// menjalankan installer setelah proses ini keluar, lalu membuka Dekat lagi.
#[tauri::command]
#[allow(non_snake_case)] // biar cocok dengan invoke({ assetName })
async fn install_update(
    app: tauri::AppHandle,
    url: String,
    assetName: String,
) -> Result<(), String> {
    const PREFIX: &str = "https://github.com/natsutamura/dekat/releases/download/";
    if !url.starts_with(PREFIX) {
        return Err("URL update bukan dari rilis resmi Dekat".into());
    }
    let is_msi = assetName.to_lowercase().ends_with(".msi");
    let is_appimage = assetName.to_lowercase().ends_with(".appimage");
    if !is_msi && !is_appimage && !assetName.to_lowercase().ends_with("setup.exe") {
        return Err("aset update tidak dikenal".into());
    }
    let filename = if is_msi {
        "Dekat-update.msi"
    } else if is_appimage {
        "Dekat-update.AppImage"
    } else {
        "Dekat-update-setup.exe"
    };
    let path = std::env::temp_dir().join(filename);
    let url2 = url.clone();
    let path2 = path.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let resp = ureq::get(&url2)
            .set("User-Agent", "Dekat-Updater")
            .call()
            .map_err(|e| format!("gagal mengunduh update: {e}"))?;
        let mut reader = resp.into_reader();
        let mut file = std::fs::File::create(&path2).map_err(|e| e.to_string())?;
        std::io::copy(&mut reader, &mut file).map_err(|e| e.to_string())?;
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())??;

    #[cfg(windows)]
    {
        // Installer dijalankan dari skrip terpisah: skrip menunggu app ini keluar,
        // memasang update, lalu membuka Dekat lagi — jadi app tidak tertinggal mati
        // setelah update.
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let (program, args) = if is_msi {
            (
                "msiexec".to_string(),
                vec![
                    "/i".to_string(),
                    path.to_string_lossy().to_string(),
                    "/qb".to_string(),
                    "/norestart".to_string(),
                ],
            )
        } else {
            (path.to_string_lossy().to_string(), vec!["/S".to_string()])
        };
        spawn_update_relauncher(&program, &args, &exe, &path)?;
        app.exit(0);
    }
    #[cfg(not(windows))]
    {
        use tauri_plugin_opener::OpenerExt;
        let _ = app.opener().open_path(path.to_string_lossy().to_string(), None::<&str>);
    }
    Ok(())
}

fn main() {
    // Single-instance: membuka app lagi (mis. dari menu) cukup memunculkan
    // window yang sudah ada — termasuk yang sedang tersembunyi di tray — bukan
    // menjalankan instance kedua yang lalu gagal bind port dan panik.
    //
    // Dimatikan kalau DEKAT_PORT/DEKAT_DIR diset manual, supaya "dua instance di
    // satu mesin" untuk pengujian tetap bisa.
    let dev_multi =
        std::env::var("DEKAT_PORT").is_ok() || std::env::var("DEKAT_DIR").is_ok();
    // Autostart menambahkan `--tray`: Dekat hidup di tray saja, tanpa
    // memunculkan window saat login. Dibuka manual = window tampil normal.
    let start_hidden = starts_hidden(std::env::args().skip(1));

    let mut builder = tauri::Builder::default();
    if !dev_multi {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main(app);
        }));
    }

    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        // Tombol X menyembunyikan window ke tray, bukan mematikan app. Untuk
        // benar-benar keluar, pakai menu "Keluar" di tray. Kalau PIN aktif,
        // frontend juga dikunci: app yang dibuka lagi harus lewat layar PIN.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                let _ = window.emit("lc://lock", ());
            }
        })
        .setup(move |app| {
            // Harus dipanggil sebelum notifikasi pertama.
            register_aumid();

            // Tray icon: cara user memunculkan kembali window (yang di-hide saat
            // X ditekan) atau keluar dari aplikasi. Tray dibuat opsional — kalau
            // gagal (mis. tidak ada host AppIndicator), app tetap harus jalan.
            let tray_result = (|| -> tauri::Result<()> {
                let show_i = MenuItem::with_id(app, "show", "Show", true, None::<&str>)?;
                let online_i =
                    CheckMenuItem::with_id(app, "status_online", "Online", true, true, None::<&str>)?;
                let idle_i =
                    CheckMenuItem::with_id(app, "status_idle", "Idle", true, false, None::<&str>)?;
                let dnd_i = CheckMenuItem::with_id(
                    app,
                    "status_dnd",
                    "Do Not Disturb",
                    true,
                    false,
                    None::<&str>,
                )?;
                if let Ok(mut items) = TRAY_STATUS.lock() {
                    *items = Some(TrayStatusItems {
                        online: online_i.clone(),
                        idle: idle_i.clone(),
                        dnd: dnd_i.clone(),
                    });
                }
                let status_menu =
                    Submenu::with_items(app, "Set status", true, &[&online_i, &idle_i, &dnd_i])?;
                let sep = PredefinedMenuItem::separator(app)?;
                let quit_i = MenuItem::with_id(app, "quit", "Exit", true, None::<&str>)?;
                let tray_menu = Menu::with_items(app, &[&show_i, &status_menu, &sep, &quit_i])?;
                let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                    .tooltip("Dekat")
                    .menu(&tray_menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => show_main(app),
                        "status_online" => set_status_from_tray(app, Status::Online),
                        "status_idle" => set_status_from_tray(app, Status::Idle),
                        "status_dnd" => set_status_from_tray(app, Status::Dnd),
                        "quit" => {
                            kill_extra_instances(app);
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            show_main(tray.app_handle());
                        }
                    });
                if let Some(icon) = app.default_window_icon() {
                    tray_builder = tray_builder.icon(icon.clone());
                }
                // TrayIcon di-drop berarti tray hilang; simpan di state agar hidup.
                app.manage(tray_builder.build(app)?);
                Ok(())
            })();
            if let Err(e) = tray_result {
                eprintln!("[dekat] tray gagal dibuat (app tetap jalan): {e}");
            }

            let name = std::env::var("DEKAT_NAME").unwrap_or_else(|_| default_name());
            let port: u16 = std::env::var("DEKAT_PORT")
                .ok()
                .and_then(|p| p.parse().ok())
                .unwrap_or(dekat_core::proto::DEFAULT_APP_PORT);
            let dir = std::env::var("DEKAT_DIR")
                .map(std::path::PathBuf::from)
                .unwrap_or_else(|_| default_data_dir());

            let mut cfg = Config::new(name, dir.clone());
            cfg.port = port;
            // File masuk ke Downloads supaya gampang ditemukan, seperti aplikasi
            // chat LAN lain. Riwayat chat tetap di folder data aplikasi (AppData)
            // karena itu database, bukan dokumen milik user.
            cfg.files_dir = Some(files_dir());
            // Default: hanya peer yang mendukung TLS. Dinyalakan lewat env kalau
            // memang harus bicara dengan build lama (risiko penyadapan diterima).
            cfg.allow_plaintext = std::env::var("DEKAT_ALLOW_PLAINTEXT").is_ok();
            // DEKAT_SEED="192.168.1.20:41234,192.168.1.21:41234" untuk jaringan
            // yang memblok multicast (announce dikirim unicast ke alamat ini juga).
            if let Ok(seeds) = std::env::var("DEKAT_SEED") {
                cfg.seeds = seeds
                    .split(',')
                    .filter_map(|s| s.trim().parse().ok())
                    .collect();
            }
            // Fallback kalau jaringan memblok multicast: DEKAT_SEEDS="10.10.1.31:41235,..."
            if let Ok(s) = std::env::var("DEKAT_SEEDS") {
                cfg.seeds = s
                    .split(',')
                    .filter_map(|t| t.trim().parse().ok())
                    .collect();
            }
            // DEKAT_DISCOVERY=0 → jangan announce ke multicast (dipakai uji terisolasi)
            if std::env::var("DEKAT_DISCOVERY").as_deref() == Ok("0") {
                cfg.discovery = false;
            }

            let seeds = cfg.seeds.clone();
            let discovery = cfg.discovery;
            let node = match tauri::async_runtime::block_on(Node::start(cfg)) {
                Ok(n) => n,
                Err(e) => fatal(
                    app.handle(),
                    &format!(
                        "Dekat gagal memulai node:\n{e}\n\nPort {port} kemungkinan dipakai aplikasi lain."
                    ),
                ),
            };
            // Seed loopback (DEKAT_SEED): saat discovery dimatikan, dial seed
            // secara eksplisit dengan reconnect kalau putus. Dipakai skrip uji
            // dan node yang diberi seed manual.
            if !discovery {
                for seed in seeds {
                    let n = node.clone();
                    tauri::async_runtime::spawn(async move {
                        loop {
                            let _ = n.connect_peer(seed).await;
                            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                        }
                    });
                }
            }
            // Judul window menyertakan nama node supaya dua instance di satu host
            // (dan skrip uji xdotool) bisa dibedakan.
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_title(&format!("Dekat — {}", node.name()));
            }
            migrate_legacy_db(&dir);
            let db_path = dir.join("dekat.db");
            let store = match Store::open(&db_path) {
                Ok(s) => s,
                Err(e) => fatal(
                    app.handle(),
                    &format!("Gagal membuka riwayat chat:\n{e}"),
                ),
            };

            let state: AppState = Arc::new(App {
                node,
                store: Arc::new(store),
                active: Mutex::new(None),
                data_dir: dir.clone(),
                popup_gen: Mutex::new(0),
                instances: Mutex::new(Vec::new()),
            });
            app.manage(state.clone());
            update_tray_checks(state.node.status());

            // Status "Mendengarkan …": kabari peer lagu yang sedang diputar,
            // dicek tiap 5 detik. SMTC menunggu jawaban OS (async WinRT), jadi
            // polling-nya di thread sendiri, bukan di runtime async.
            {
                let node = state.node.clone();
                std::thread::spawn(move || {
                    let mut last: Option<dekat_core::proto::Listening> = None;
                    loop {
                        let now = nowplaying::current();
                        if now != last {
                            node.set_listening(now.clone());
                            // Foto album diambil sekali per ganti lagu, bukan
                            // tiap polling: panel info user memakainya.
                            node.set_listening_art(now.as_ref().and_then(|l| {
                                use base64::{engine::general_purpose::STANDARD as B64, Engine};
                                let (mime, bytes) = nowplaying::art()?;
                                if bytes.is_empty() || bytes.len() > 400_000 {
                                    return None;
                                }
                                Some(dekat_core::proto::ListeningArt {
                                    title: l.title.clone(),
                                    artist: l.artist.clone(),
                                    mime,
                                    data: B64.encode(bytes),
                                })
                            }));
                            last = now;
                        }
                        std::thread::sleep(std::time::Duration::from_secs(5));
                    }
                });
            }

            // Terapkan blokir yang tersimpan sebelum event pertama datang.
            state.node.set_blocked_list(blocked_ids(&state.store));

            // Autostart default: nyalakan sekali saat install pertama atau
            // setelah update (versi berubah). Kalau user mematikan toggle-nya,
            // setelan itu dihormati sampai versi berikutnya. Mode dev/multi-
            // instance (DEKAT_PORT/DEKAT_DIR) tidak menyentuh setelan mesin.
            if !dev_multi {
                let current_ver = app.package_info().version.to_string();
                let stored_ver = state.store.get_setting("autostart_version").ok().flatten();
                if stored_ver.as_deref() != Some(current_ver.as_str())
                    && autostart::set_enabled(true).is_ok()
                {
                    let _ = state.store.set_setting("autostart_version", &current_ver);
                }
                // Entri autostart lama belum membawa `--tray`.
                autostart::normalize();
            }

            // Window utama dibuat tersembunyi di tauri.conf.json, jadi tampilkan
            // di sini kecuali Dekat dijalankan autostart (`--tray`) yang cukup
            // duduk di tray sampai user membukanya.
            if !start_hidden {
                show_main(app.handle());
            }

            // Jendela popup notifikasi: kecil, always-on-top, tanpa fokus.
            // Dibuat sekali (hidden) supaya sudah ter-load saat pesan pertama
            // datang. Ini yang tetap terlihat walau Focus Assist Windows
            // menekan banner toast.
            let popup = tauri::WebviewWindowBuilder::new(
                app,
                "popup",
                tauri::WebviewUrl::App("popup.html".into()),
            )
            .title("Dekat")
            .inner_size(360.0, 104.0)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .focused(false)
            .visible(false)
            .build();
            if let Err(e) = popup {
                eprintln!("[dekat] popup notifikasi gagal dibuat (app tetap jalan): {e}");
            }

            let handle = app.handle().clone();
            let st = state.clone();
            let mut rx = st.node.subscribe();
            tauri::async_runtime::spawn(async move {
                while let Ok(ev) = rx.recv().await {
                    handle_event(&handle, &st, ev);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            messages,
            open_dm,
            create_group,
            send,
            forward_message,
            typing,
            set_active,
            mark_read,
            set_unread,
            clear_chat,
            delete_message,
            delete_message_all,
            toggle_reaction,
            update_group,
            delete_group,
            leave_group,
            delete_conversation,
            set_thread_pinned,
            set_thread_archived,
            set_status,
            set_display_name,
            pairing_qr,
            storage_info,
            open_files_dir,
            add_peer_uri,
            set_my_avatar,
            clear_my_avatar,
            set_setting,
            pin_enabled,
            pin_set,
            pin_clear,
            pin_check,
            pin_length,
            open_apps_settings,
            instances_info,
            add_instance,
            remove_instance,
            pin_idle_minutes,
            set_pin_idle,
            peers,
            peer_art,
            blocked_peers,
            set_blocked,
            send_file,
            send_file_path,
            open_path,
            read_image,
            save_pasted_image,
            paste_image_from_clipboard,
            call_offer,
            call_answer,
            call_ice,
            call_end,
            autostart_enabled,
            set_autostart,
            app_version,
            check_update,
            install_update,
            hide_popup,
            open_thread_from_popup
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|e| {
            eprintln!("[dekat] gagal menjalankan app: {e}");
            std::process::exit(1);
        });
}