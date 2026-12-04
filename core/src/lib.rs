use std::path::{Path, PathBuf};
use thiserror::Error;

#[derive(Error, Debug)]
pub enum MorphError {
    #[error("Dosya okuma/yazma hatası: {0}")]
    Io(#[from] std::io::Error),

    #[cfg(feature = "images")]
    #[error("Görsel işleme hatası (bozuk dosya veya güvenlik limiti aşıldı): {0}")]
    Image(#[from] image::ImageError),

    #[error("Desteklenmeyen hedef format: {0}")]
    UnsupportedFormat(String),
}

pub type MorphResult<T> = Result<T, MorphError>;

/// Aynı isimde dosya varsa üzerine yazmak yerine `dosya (1).ext` şeklinde güvenli yol üretir.
pub fn safe_output_path(desired: &Path) -> PathBuf {
    if !desired.exists() {
        return desired.to_path_buf();
    }

    let parent = desired.parent().unwrap_or_else(|| Path::new(""));
    let stem = desired
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("cikti");
    let ext = desired.extension().and_then(|s| s.to_str());

    let mut counter: u32 = 1;
    loop {
        let candidate_name = match ext {
            Some(e) => format!("{stem} ({counter}).{e}"),
            None => format!("{stem} ({counter})"),
        };
        let candidate = parent.join(candidate_name);
        if !candidate.exists() {
            return candidate;
        }
        counter += 1;
    }
}

#[cfg(feature = "images")]
pub mod images {
    use super::{safe_output_path, MorphError, MorphResult};
    use image::{DynamicImage, ImageFormat, ImageReader, Limits, Rgb, RgbImage};
    use std::path::{Path, PathBuf};

    /// Güvenlik: Piksel bombalarına karşı varsayılan üst sınırlar
    pub struct SecurityLimits {
        pub max_width: u32,
        pub max_height: u32,
        pub max_alloc_bytes: u64,
    }

    impl Default for SecurityLimits {
        fn default() -> Self {
            Self {
                max_width: 16_384,
                max_height: 16_384,
                max_alloc_bytes: 512 * 1024 * 1024, // 512 MB RAM tavanı
            }
        }
    }

    /// Uzantıdan hedef görsel formatını belirler
    pub fn parse_format(ext: &str) -> MorphResult<ImageFormat> {
        match ext.to_lowercase().trim_start_matches('.') {
            "png" => Ok(ImageFormat::Png),
            "jpg" | "jpeg" => Ok(ImageFormat::Jpeg),
            "webp" => Ok(ImageFormat::WebP),
            "bmp" => Ok(ImageFormat::Bmp),
            "ico" => Ok(ImageFormat::Ico),
            "tif" | "tiff" => Ok(ImageFormat::Tiff),
            other => Err(MorphError::UnsupportedFormat(other.to_string())),
        }
    }

    /// Şeffaf alanları JPG gibi alfa kanalı olmayan formatlar için beyaz arka planla birleştirir
    fn flatten_on_white(img: &DynamicImage) -> DynamicImage {
        let rgba = img.to_rgba8();
        let (w, h) = rgba.dimensions();
        let mut rgb = RgbImage::new(w, h);

        for (x, y, pixel) in rgba.enumerate_pixels() {
            let [r, g, b, a] = pixel.0;
            let alpha = f32::from(a) / 255.0;
            let inv = 1.0 - alpha;

            let out_r = (f32::from(r) * alpha + 255.0 * inv).round() as u8;
            let out_g = (f32::from(g) * alpha + 255.0 * inv).round() as u8;
            let out_b = (f32::from(b) * alpha + 255.0 * inv).round() as u8;
            rgb.put_pixel(x, y, Rgb([out_r, out_g, out_b]));
        }

        DynamicImage::ImageRgb8(rgb)
    }

    /// Bir görseli güvenlik limitleri ve kalite kurallarıyla hedef formata dönüştürür
    pub fn convert_image(
        input: &Path,
        target_ext: &str,
        output_dir: Option<&Path>,
        sec: &SecurityLimits,
    ) -> MorphResult<PathBuf> {
        let format = parse_format(target_ext)?;

        let mut limits = Limits::default();
        limits.max_image_width = Some(sec.max_width);
        limits.max_image_height = Some(sec.max_height);
        limits.max_alloc = Some(sec.max_alloc_bytes);

        let mut reader = ImageReader::open(input)?.with_guessed_format()?;
        reader.limits(limits);
        let decoded = reader.decode()?;

        // JPG veya BMP seçildiyse şeffaf yerler siyah çıkmasın diye beyaza düzleştir
        let prepared = match format {
            ImageFormat::Jpeg | ImageFormat::Bmp => flatten_on_white(&decoded),
            _ => decoded,
        };

        let stem = input
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("donusturulen");
        let clean_ext = target_ext.to_lowercase().trim_start_matches('.').to_string();

        let base_dir = output_dir
            .or_else(|| input.parent())
            .unwrap_or_else(|| Path::new("."));
        let desired_output = base_dir.join(format!("{stem}.{clean_ext}"));
        let final_output = safe_output_path(&desired_output);

        prepared.save_with_format(&final_output, format)?;
        Ok(final_output)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_png_to_jpg_white_background_and_collision() {
        let tmp = std::env::temp_dir().join("shiftmorph_test");
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();

        // Tamamen şeffaf 10x10 test PNG dosyası oluştur
        let input_png = tmp.join("seffaf.png");
        let rgba = image::RgbaImage::from_pixel(10, 10, image::Rgba([0, 0, 0, 0]));
        rgba.save(&input_png).unwrap();

        let sec = images::SecurityLimits::default();

        // 1. Dönüşüm: seffaf.jpg oluşmalı ve pikselleri beyaz olmalı
        let out1 = images::convert_image(&input_png, "jpg", Some(&tmp), &sec).unwrap();
        assert_eq!(out1.file_name().unwrap(), "seffaf.jpg");

        let check = image::open(&out1).unwrap().to_rgb8();
        let px = check.get_pixel(5, 5).0;
        assert!(px[0] > 245 && px[1] > 245 && px[2] > 245, "Arka plan beyaz olmalı!");

        // 2. Dönüşüm: Üzerine yazmamalı, `seffaf (1).jpg` üretmeli
        let out2 = images::convert_image(&input_png, "jpg", Some(&tmp), &sec).unwrap();
        assert_eq!(out2.file_name().unwrap(), "seffaf (1).jpg");

        let _ = std::fs::remove_dir_all(&tmp);
    }
}