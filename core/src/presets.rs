use serde::{Deserialize, Serialize};

/// Kullanıcının seçebileceği sabit görsel kalite profilleri.
/// Serbest sayı girişiyle 10000 veya 1 gibi anlamsız değerlerin önüne geçer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QualityPreset {
    /// Maksimum netlik, arşive uygun (95)
    Archive,
    /// Varsayılan: gözle görülür kayıp olmadan en iyi oran (85)
    Balanced,
    /// Web ve hızlı paylaşım için optimize (75)
    Web,
    /// En küçük dosya boyutu (60)
    Compact,
}

impl Default for QualityPreset {
    fn default() -> Self {
        Self::Balanced
    }
}

impl QualityPreset {
    pub fn as_u8(self) -> u8 {
        match self {
            Self::Archive => 95,
            Self::Balanced => 85,
            Self::Web => 75,
            Self::Compact => 60,
        }
    }

    pub fn label_tr(self) -> &'static str {
        match self {
            Self::Archive => "Arşiv (95)",
            Self::Balanced => "Dengeli (85)",
            Self::Web => "Web (75)",
            Self::Compact => "Hafif (60)",
        }
    }
}

/// Hedef dosya boyutu profilleri (KB cinsinden).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TargetSizePreset {
    /// Boyut kısıtlaması yok, seçilen kalite profili uygulanır
    Original,
    /// Profil fotoğrafı / form yüklemeleri (200 KB)
    Kb200,
    /// E-posta ve resmi portal ekleri (500 KB)
    Kb500,
    /// Standart belge (1 MB)
    Mb1,
    /// Başvuru ve ödev paketleri (2 MB)
    Mb2,
    /// Yüksek çözünürlüklü paylaşım (5 MB)
    Mb5,
}

impl Default for TargetSizePreset {
    fn default() -> Self {
        Self::Original
    }
}

impl TargetSizePreset {
    pub fn as_kb(self) -> Option<u64> {
        match self {
            Self::Original => None,
            Self::Kb200 => Some(200),
            Self::Kb500 => Some(500),
            Self::Mb1 => Some(1024),
            Self::Mb2 => Some(2048),
            Self::Mb5 => Some(5120),
        }
    }
}

/// Savunma katmanı: CLI veya dışarıdan sayısal değer gelse bile
/// anlamsız değerleri (ör. 10000 veya 1) güvenli aralığa çeker.
pub fn sanitize_quality(raw: u32) -> u8 {
    raw.clamp(40, 100) as u8
}

/// Hedef boyutu minimum 50 KB, maksimum 25 MB (25600 KB) aralığına kilitler.
pub fn sanitize_target_kb(raw: Option<u64>) -> Option<u64> {
    raw.map(|kb| kb.clamp(50, 25_600))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn absurd_quality_values_are_clamped() {
        assert_eq!(sanitize_quality(10_000), 100);
        assert_eq!(sanitize_quality(0), 40);
        assert_eq!(sanitize_quality(85), 85);
    }

    #[test]
    fn absurd_target_size_values_are_clamped() {
        assert_eq!(sanitize_target_kb(Some(1)), Some(50));
        assert_eq!(sanitize_target_kb(Some(999_999)), Some(25_600));
        assert_eq!(sanitize_target_kb(None), None);
    }

    #[test]
    fn presets_return_expected_values() {
        assert_eq!(QualityPreset::Balanced.as_u8(), 85);
        assert_eq!(TargetSizePreset::Mb2.as_kb(), Some(2048));
        assert_eq!(TargetSizePreset::Original.as_kb(), None);
    }
}