#[cfg(feature = "data")]
pub mod presets;

pub mod data;

#[cfg(feature = "pdf")]
pub mod pdf;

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

    #[error("Geçersiz girdi: {0}")]
    InvalidInput(String),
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
    use image::codecs::jpeg::JpegEncoder;
    use image::imageops::FilterType;
    use image::metadata::Orientation;
    use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, Limits, Rgb, RgbImage};
    use std::io::Cursor;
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

    /// Dönüşüm kalite ve boyut sıkıştırma seçenekleri
    #[derive(Clone, Copy, Debug)]
    pub struct ConvertOptions {
        /// JPEG ve PDF görsel kalitesi (10..=100)
        pub quality: u8,
        /// İsteğe bağlı hedef dosya boyutu üst sınırı (KB cinsinden)
        pub max_kb: Option<u32>,
    }

    impl Default for ConvertOptions {
        fn default() -> Self {
            Self {
                quality: 88,
                max_kb: None,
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

    /// Şeffaf alanları JPG/BMP/PDF için temiz beyaz arka planla birleştirir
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

    /// Bellek içindeki görseli güvenlik limitleri + EXIF otomatik yön düzeltmesiyle çözer.
    /// Yeniden kodlama sırasında GPS/cihaz EXIF meta verileri doğal olarak temizlenir.
    fn decode_secure_oriented(input_bytes: &[u8], sec: &SecurityLimits) -> MorphResult<DynamicImage> {
        let mut limits = Limits::default();
        limits.max_image_width = Some(sec.max_width);
        limits.max_image_height = Some(sec.max_height);
        limits.max_alloc = Some(sec.max_alloc_bytes);

        let mut reader = ImageReader::new(Cursor::new(input_bytes)).with_guessed_format()?;
        reader.limits(limits);

        let mut decoder = reader.into_decoder()?;
        let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
        let mut decoded = DynamicImage::from_decoder(decoder)?;
        decoded.apply_orientation(orientation);
        Ok(decoded)
    }

    fn encode_jpeg(img: &DynamicImage, quality: u8) -> MorphResult<Vec<u8>> {
        let rgb = flatten_on_white(img);
        let mut out = Vec::new();
        let encoder = JpegEncoder::new_with_quality(&mut out, quality.clamp(10, 100));
        rgb.write_with_encoder(encoder)?;
        Ok(out)
    }

    fn encode_format(img: &DynamicImage, format: ImageFormat, quality: u8) -> MorphResult<Vec<u8>> {
        match format {
            ImageFormat::Jpeg => encode_jpeg(img, quality),
            ImageFormat::Bmp => {
                let rgb = flatten_on_white(img);
                let mut out = Vec::new();
                rgb.write_to(&mut Cursor::new(&mut out), ImageFormat::Bmp)?;
                Ok(out)
            }
            ImageFormat::Ico => {
                // ICO en fazla 256x256 destekler; büyük görselleri otomatik ölçekle
                let prepared = if img.width() > 256 || img.height() > 256 {
                    img.resize(256, 256, FilterType::Lanczos3)
                } else {
                    img.clone()
                };
                let mut out = Vec::new();
                prepared.write_to(&mut Cursor::new(&mut out), ImageFormat::Ico)?;
                Ok(out)
            }
            _ => {
                let mut out = Vec::new();
                img.write_to(&mut Cursor::new(&mut out), format)?;
                Ok(out)
            }
        }
    }

    /// Hedef KB sınırının altına indirmek için kalite (JPEG) ve gerekirse boyut küçültme uygular
    fn encode_within_max_kb(
        img: &DynamicImage,
        format: ImageFormat,
        initial_quality: u8,
        max_kb: u32,
    ) -> MorphResult<Vec<u8>> {
        let target_bytes = (max_kb.max(10) as usize) * 1024;

        let mut current_img = img.clone();
        for round in 0..6 {
            if format == ImageFormat::Jpeg {
                // İkili arama ile hedef boyuta sığan en yüksek JPEG kalitesini bul
                let mut low: u8 = 15;
                let mut high: u8 = initial_quality.clamp(15, 96);
                let mut best: Option<Vec<u8>> = None;

                while low <= high {
                    let mid = low + (high - low) / 2;
                    let candidate = encode_jpeg(&current_img, mid)?;
                    if candidate.len() <= target_bytes {
                        best = Some(candidate);
                        if mid == 100 {
                            break;
                        }
                        low = mid + 1;
                    } else {
                        if mid == 0 {
                            break;
                        }
                        high = mid - 1;
                    }
                }

                if let Some(found) = best {
                    return Ok(found);
                }
            } else {
                let candidate = encode_format(&current_img, format, initial_quality)?;
                if candidate.len() <= target_bytes || round == 5 {
                    return Ok(candidate);
                }
            }

            // En düşük kalitede bile sığmadıysa çözünürlüğü nazikçe %20 küçült
            let next_w = ((current_img.width() as f32) * 0.8).max(64.0) as u32;
            let next_h = ((current_img.height() as f32) * 0.8).max(64.0) as u32;
            current_img = current_img.resize(next_w, next_h, FilterType::Lanczos3);
        }

        encode_format(&current_img, format, 15)
    }

    /// Saf Rust PDF 1.4 üretici: 1 veya daha fazla JPEG sayfayı tek geçerli PDF dosyasında birleştirir
    fn build_pdf_from_jpegs(pages: &[(u32, u32, Vec<u8>)]) -> Vec<u8> {
        let mut pdf: Vec<u8> = Vec::new();
        pdf.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

        let total_objs = 2 + pages.len() * 3;
        let mut offsets: Vec<usize> = vec![0; total_objs + 1];

        // 1: Catalog
        offsets[1] = pdf.len();
        pdf.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

        // 2: Pages
        offsets[2] = pdf.len();
        let kids: String = (0..pages.len())
            .map(|i| format!("{} 0 R", 3 + i * 3))
            .collect::<Vec<_>>()
            .join(" ");
        pdf.extend_from_slice(
            format!(
                "2 0 obj\n<< /Type /Pages /Kids [{}] /Count {} >>\nendobj\n",
                kids,
                pages.len()
            )
            .as_bytes(),
        );

        for (i, (w_px, h_px, jpeg)) in pages.iter().enumerate() {
            let page_id = 3 + i * 3;
            let img_id = 4 + i * 3;
            let content_id = 5 + i * 3;

            let max_w = 595.0_f64;
            let scale = if (*w_px as f64) > max_w {
                max_w / (*w_px as f64)
            } else {
                1.0
            };
            let w_pt = (*w_px as f64) * scale;
            let h_pt = (*h_px as f64) * scale;

            offsets[page_id] = pdf.len();
            pdf.extend_from_slice(
                format!(
                    "{page_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w_pt:.2} {h_pt:.2}] /Resources << /XObject << /Im0 {img_id} 0 R >> >> /Contents {content_id} 0 R >>\nendobj\n"
                )
                .as_bytes(),
            );

            offsets[img_id] = pdf.len();
            pdf.extend_from_slice(
                format!(
                    "{img_id} 0 obj\n<< /Type /XObject /Subtype /Image /Width {w_px} /Height {h_px} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
                    jpeg.len()
                )
                .as_bytes(),
            );
            pdf.extend_from_slice(jpeg);
            pdf.extend_from_slice(b"\nendstream\nendobj\n");

            let stream = format!("q\n{w_pt:.2} 0 0 {h_pt:.2} 0 0 cm\n/Im0 Do\nQ\n");
            offsets[content_id] = pdf.len();
            pdf.extend_from_slice(
                format!(
                    "{content_id} 0 obj\n<< /Length {} >>\nstream\n{stream}endstream\nendobj\n",
                    stream.len()
                )
                .as_bytes(),
            );
        }

        let xref_start = pdf.len();
        pdf.extend_from_slice(format!("xref\n0 {}\n", total_objs + 1).as_bytes());
        pdf.extend_from_slice(b"0000000000 65535 f \n");
        for offset in offsets.iter().skip(1) {
            pdf.extend_from_slice(format!("{:010} 00000 n \n", offset).as_bytes());
        }
        pdf.extend_from_slice(
            format!(
                "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_start}\n%%EOF\n",
                total_objs + 1
            )
            .as_bytes(),
        );

        pdf
    }

    /// Bellek içinde tek görseli hedef formata (PDF dahil) dönüştürür — diske geçici dosya bırakmaz
    pub fn convert_image_bytes(
        input_bytes: &[u8],
        target_ext: &str,
        opts: &ConvertOptions,
        sec: &SecurityLimits,
    ) -> MorphResult<Vec<u8>> {
        let clean_ext = target_ext.to_lowercase();
        let clean_ext = clean_ext.trim_start_matches('.');

        if clean_ext == "pdf" {
            return images_to_pdf_bytes(&[input_bytes.to_vec()], opts, sec);
        }

        let format = parse_format(clean_ext)?;
        let decoded = decode_secure_oriented(input_bytes, sec)?;

        match opts.max_kb {
            Some(limit_kb) => encode_within_max_kb(&decoded, format, opts.quality, limit_kb),
            None => encode_format(&decoded, format, opts.quality),
        }
    }

    /// Birden fazla görseli tek bir çok sayfalı PDF dosyasında birleştirir (RAM içi)
    pub fn images_to_pdf_bytes(
        inputs: &[Vec<u8>],
        opts: &ConvertOptions,
        sec: &SecurityLimits,
    ) -> MorphResult<Vec<u8>> {
        if inputs.is_empty() {
            return Err(MorphError::InvalidInput(
                "PDF oluşturmak için en az bir görsel gereklidir.".into(),
            ));
        }

        let per_page_kb = opts
            .max_kb
            .map(|total| (total / (inputs.len() as u32).max(1)).max(15));

        let mut pages = Vec::with_capacity(inputs.len());
        for raw in inputs {
            let decoded = decode_secure_oriented(raw, sec)?;
            let jpeg = match per_page_kb {
                Some(kb) => encode_within_max_kb(&decoded, ImageFormat::Jpeg, opts.quality, kb)?,
                None => encode_jpeg(&decoded, opts.quality)?,
            };
            // Sıkıştırma sırasında boyut küçüldüyse gerçek JPEG boyutlarını başlığa yaz
            let dims = ImageReader::new(Cursor::new(&jpeg))
                .with_guessed_format()?
                .into_dimensions()?;
            pages.push((dims.0, dims.1, jpeg));
        }

        Ok(build_pdf_from_jpegs(&pages))
    }

    /// Disk üzerindeki bir görseli dönüştürüp çakışma korumalı şekilde kaydeder
    pub fn convert_image(
        input: &Path,
        target_ext: &str,
        output_dir: Option<&Path>,
        opts: &ConvertOptions,
        sec: &SecurityLimits,
    ) -> MorphResult<PathBuf> {
        let raw = std::fs::read(input)?;
        let out_bytes = convert_image_bytes(&raw, target_ext, opts, sec)?;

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

        std::fs::write(&final_output, out_bytes)?;
        Ok(final_output)
    }

    /// Disk üzerindeki birden fazla görseli tek PDF olarak kaydeder
    pub fn merge_images_to_pdf_file(
        inputs: &[PathBuf],
        output_path: &Path,
        opts: &ConvertOptions,
        sec: &SecurityLimits,
    ) -> MorphResult<PathBuf> {
        let mut buffers = Vec::with_capacity(inputs.len());
        for path in inputs {
            buffers.push(std::fs::read(path)?);
        }
        let pdf_bytes = images_to_pdf_bytes(&buffers, opts, sec)?;
        let final_output = safe_output_path(output_path);
        std::fs::write(&final_output, pdf_bytes)?;
        Ok(final_output)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_png_to_jpg_white_background_and_collision() {
        let tmp = std::env::temp_dir().join("shiftmorph_test_v2");
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();

        let input_png = tmp.join("seffaf.png");
        let rgba = image::RgbaImage::from_pixel(16, 16, image::Rgba([0, 0, 0, 0]));
        rgba.save(&input_png).unwrap();

        let sec = images::SecurityLimits::default();
        let opts = images::ConvertOptions::default();

        let out1 = images::convert_image(&input_png, "jpg", Some(&tmp), &opts, &sec).unwrap();
        assert_eq!(out1.file_name().unwrap(), "seffaf.jpg");

        let check = image::open(&out1).unwrap().to_rgb8();
        let px = check.get_pixel(8, 8).0;
        assert!(px[0] > 245 && px[1] > 245 && px[2] > 245, "Arka plan beyaz olmalı!");

        let out2 = images::convert_image(&input_png, "jpg", Some(&tmp), &opts, &sec).unwrap();
        assert_eq!(out2.file_name().unwrap(), "seffaf (1).jpg");

        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_multi_image_merge_to_valid_pdf() {
        let mut png1 = Vec::new();
        let mut png2 = Vec::new();
        image::RgbImage::from_pixel(120, 80, image::Rgb([224, 90, 43]))
            .write_to(&mut std::io::Cursor::new(&mut png1), image::ImageFormat::Png)
            .unwrap();
        image::RgbImage::from_pixel(80, 120, image::Rgb([20, 24, 30]))
            .write_to(&mut std::io::Cursor::new(&mut png2), image::ImageFormat::Png)
            .unwrap();

        let pdf = images::images_to_pdf_bytes(
            &[png1, png2],
            &images::ConvertOptions::default(),
            &images::SecurityLimits::default(),
        )
        .unwrap();

        let header = String::from_utf8_lossy(&pdf[..12]);
        let tail = String::from_utf8_lossy(&pdf[pdf.len() - 16..]);
        let full = String::from_utf8_lossy(&pdf);

        assert!(header.starts_with("%PDF-1.4"));
        assert!(tail.contains("%%EOF"));
        assert!(full.contains("/Count 2"));
        assert!(full.contains("/DCTDecode"));
    }

    #[test]
    fn test_large_image_to_ico_auto_resizes() {
        let mut big_png = Vec::new();
        image::RgbaImage::from_pixel(400, 400, image::Rgba([224, 90, 43, 255]))
            .write_to(
                &mut std::io::Cursor::new(&mut big_png),
                image::ImageFormat::Png,
            )
            .unwrap();

        let ico_bytes = images::convert_image_bytes(
            &big_png,
            "ico",
            &images::ConvertOptions::default(),
            &images::SecurityLimits::default(),
        )
        .unwrap();

        assert!(!ico_bytes.is_empty());
    }
}