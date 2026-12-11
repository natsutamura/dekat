//! PIN lock: hash PIN 4–6 digit plus salt acak, disimpan di tabel setting.
//!
//! Yang disimpan hanya `salt$hash` (hex), bukan PIN-nya. Dipakai untuk
//! mengunci app saat dibuka. PIN pendek memang bukan pengganti kata sandi
//! panjang — ini hanya penghalang bagi orang yang memakai PC yang sama.

use sha2::{Digest, Sha256};

/// Panjang PIN yang diterima (sesuai permintaan fitur: 4 sampai 6 angka).
pub const PIN_MIN: usize = 4;
pub const PIN_MAX: usize = 6;

/// PIN valid: 4–6 digit, hanya angka 0-9.
pub fn pin_valid(pin: &str) -> bool {
    (PIN_MIN..=PIN_MAX).contains(&pin.chars().count()) && pin.chars().all(|c| c.is_ascii_digit())
}

/// Salt acak (hex 32 karakter) untuk PIN baru.
pub fn random_salt() -> String {
    use rand::RngCore;
    let mut b = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn hash_with_salt(salt: &str, pin: &str) -> String {
    format_hex(&digest(salt, pin))
}

fn digest(salt: &str, pin: &str) -> [u8; 32] {
    let mut h = Sha256::new();
    h.update(salt.as_bytes());
    h.update(b":");
    h.update(pin.as_bytes());
    h.finalize().into()
}

fn format_hex(b: &[u8; 32]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// `salt$hash` untuk PIN yang valid; `None` kalau PIN tidak valid.
pub fn pin_encode(pin: &str, salt: &str) -> Option<String> {
    if !pin_valid(pin) || salt.is_empty() {
        return None;
    }
    Some(format!("{salt}${}", hash_with_salt(salt, pin)))
}

/// Cocokkan PIN dengan nilai `salt$hash` yang tersimpan.
///
/// Perbandingan konstan-waktu supaya waktu jawab tidak membocorkan berapa
/// banyak karakter yang sudah benar.
pub fn pin_verify(stored: &str, pin: &str) -> bool {
    let Some((salt, want)) = stored.split_once('$') else {
        return false;
    };
    if salt.is_empty() || want.is_empty() || !pin_valid(pin) {
        return false;
    }
    let got = hash_with_salt(salt, pin);
    if got.len() != want.len() {
        return false;
    }
    let mut diff = 0u8;
    for (a, b) in got.bytes().zip(want.bytes()) {
        diff |= a ^ b;
    }
    diff == 0
}

/// Batas atas timeout kunci otomatis: 8 jam. Nilai lebih besar tidak masuk akal
/// untuk app chat dan bikin app praktis tidak pernah terkunci.
pub const LOCK_IDLE_MAX: u32 = 480;

/// Timeout kunci otomatis (menit) dari nilai setting mentah. 0 = mati.
///
/// Nilai rusak atau di luar jangkauan dianggap 0 (tidak mengunci otomatis):
/// setting yang korup tidak boleh mengubah app jadi terkunci terus-menerus.
pub fn idle_minutes(raw: Option<&str>) -> u32 {
    raw.and_then(|v| v.trim().parse::<u32>().ok())
        .map(|m| m.min(LOCK_IDLE_MAX))
        .unwrap_or(0)
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pin_valid_hanya_4_sampai_6_angka() {
        assert!(pin_valid("1234"));
        assert!(pin_valid("123456"));
        assert!(!pin_valid("123"));
        assert!(!pin_valid("1234567"));
        assert!(!pin_valid("12a4"));
        assert!(!pin_valid(""));
        assert!(!pin_valid(" 1234"));
    }

    #[test]
    fn encode_verify_bolak_balik() {
        let s = pin_encode("4821", "s4lt").unwrap();
        assert!(s.starts_with("s4lt$"));
        assert!(!s.contains("4821"), "PIN mentah tidak boleh tersimpan");
        assert!(pin_verify(&s, "4821"));
        assert!(!pin_verify(&s, "4822"));
        assert!(!pin_verify(&s, "821"));
        assert!(!pin_verify("bukanformat", "4821"));
        assert!(!pin_verify("$abc", "4821"));
        assert!(pin_encode("12", "s").is_none());
    }

    #[test]
    fn salt_berbeda_menghasilkan_hash_berbeda() {
        let a = pin_encode("1111", "aa").unwrap();
        let b = pin_encode("1111", "bb").unwrap();
        assert_ne!(a, b);
        assert!(pin_verify(&a, "1111"));
        assert!(pin_verify(&b, "1111"));
    }

    #[test]
    fn idle_minutes_baca_setting_dengan_aman() {
        assert_eq!(idle_minutes(None), 0); // belum diatur = mati
        assert_eq!(idle_minutes(Some("")), 0);
        assert_eq!(idle_minutes(Some("5")), 5);
        assert_eq!(idle_minutes(Some(" 10 ")), 10); // spasi sisa tidak merusak
        assert_eq!(idle_minutes(Some("0")), 0); // 0 = mati
        // Nilai rusak jangan bikin app terkunci terus.
        assert_eq!(idle_minutes(Some("abc")), 0);
        assert_eq!(idle_minutes(Some("-5")), 0);
        assert_eq!(idle_minutes(Some("5.5")), 0);
        // Di atas batas dipotong ke batas, bukan ditolak.
        assert_eq!(idle_minutes(Some("99999")), LOCK_IDLE_MAX);
        assert_eq!(idle_minutes(Some(&u32::MAX.to_string())), LOCK_IDLE_MAX);
    }
}
