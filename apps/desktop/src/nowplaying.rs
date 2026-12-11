//! Deteksi lagu yang sedang diputar di PC lewat Windows Media Session (SMTC).
//!
//! Dipakai untuk status "Mendengarkan …" di header chat: apa pun pemutarnya
//! (Spotify, browser, VLC, Groove) selama ia mendaftar ke media session.
//! Hanya sesi yang berstatus *Playing* yang dilaporkan.

use dekat_core::proto::Listening;

/// Tunggu satu `IAsyncOperation` WinRT sampai selesai. Polling ini berjalan di
/// thread sendiri (bukan runtime async app), jadi diberi runtime kecil sendiri.
#[cfg(windows)]
fn wait<T: windows::core::RuntimeType>(op: windows_future::IAsyncOperation<T>) -> Option<T> {
    use std::future::IntoFuture;
    tokio::runtime::Builder::new_current_thread()
        .build()
        .ok()?
        .block_on(op.into_future())
        .ok()
}

/// Lagu yang sedang diputar. `None` kalau tidak ada sesi yang sedang playing.
#[cfg(windows)]
pub fn current() -> Option<Listening> {
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
    };

    let mgr = wait(Manager::RequestAsync().ok()?)?;
    let session = mgr.GetCurrentSession().ok()?;
    if session.GetPlaybackInfo().ok()?.PlaybackStatus().ok()? != PlaybackStatus::Playing {
        return None;
    }
    let props = wait(session.TryGetMediaPropertiesAsync().ok()?)?;
    let title = props.Title().map(|t| t.to_string()).unwrap_or_default();
    let artist = props.Artist().map(|t| t.to_string()).unwrap_or_default();
    if title.trim().is_empty() {
        return None;
    }
    Some(Listening { title, artist })
}

#[cfg(not(windows))]
pub fn current() -> Option<Listening> {
    None
}

/// Thumbnail (foto album) sesi yang sedang playing, sebagai `(mime, bytes)`.
///
/// Hanya dipanggil saat lagu berganti, jadi biaya WinRT-nya tidak menempel
/// pada polling 5 detik. `None` kalau pemutar tidak menyediakan thumbnail.
#[cfg(windows)]
pub fn art() -> Option<(String, Vec<u8>)> {
    use windows::core::Interface;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
    };
    use windows::Storage::Streams::DataReader;

    let mgr = wait(Manager::RequestAsync().ok()?)?;
    let session = mgr.GetCurrentSession().ok()?;
    if session.GetPlaybackInfo().ok()?.PlaybackStatus().ok()? != PlaybackStatus::Playing {
        return None;
    }
    let props = wait(session.TryGetMediaPropertiesAsync().ok()?)?;
    let stream = wait(props.Thumbnail().ok()?.OpenReadAsync().ok()?)?;
    let mime = stream.ContentType().map(|s| s.to_string()).unwrap_or_default();
    let size = stream.Size().ok()?;
    if size == 0 || size > 4_000_000 {
        return None;
    }
    let input: windows::Storage::Streams::IInputStream = stream.cast().ok()?;
    let reader = DataReader::CreateDataReader(&input).ok()?;
    let loaded = wait(reader.LoadAsync(size as u32).ok()?)?;
    let mut buf = vec![0u8; loaded as usize];
    reader.ReadBytes(&mut buf).ok()?;
    if buf.is_empty() {
        None
    } else {
        Some((mime, buf))
    }
}

#[cfg(not(windows))]
pub fn art() -> Option<(String, Vec<u8>)> {
    None
}
