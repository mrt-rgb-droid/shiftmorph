use crate::{safe_output_path, MorphError, MorphResult};
use lopdf::{Document, Object, ObjectId};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

/// Güvenlik: PDF bellek üst sınırı (100 MB)
pub const MAX_PDF_BYTES: usize = 100 * 1024 * 1024;

pub struct PdfTextOutput {
    pub text: String,
    pub page_count: u32,
    /// Metin katmanı neredeyse boşsa taranmış/fotoğraf PDF olduğunu işaretler
    pub likely_scanned: bool,
}

fn load_secure_pdf(bytes: &[u8]) -> MorphResult<Document> {
    if bytes.len() > MAX_PDF_BYTES {
        return Err(MorphError::InvalidInput(
            "PDF dosyası 100 MB güvenlik sınırını aşıyor.".into(),
        ));
    }
    Document::load_mem(bytes)
        .map_err(|e| MorphError::InvalidInput(format!("PDF okunamadı (şifreli veya bozuk olabilir): {e}")))
}

/// PDF içindeki yazar, program ve XMP metadata izlerini temizler
fn strip_metadata_in_place(doc: &mut Document) {
    doc.trailer.remove(b"Info");
    if let Ok(catalog_id) = doc.trailer.get(b"Root").and_then(Object::as_reference) {
        if let Ok(Object::Dictionary(ref mut cat)) = doc.get_object_mut(catalog_id) {
            cat.remove(b"Metadata");
        }
    }
}

/// `"1-3, 5"` biçimindeki sayfa aralığını geçerli 1-tabanlı sayfa listesine çevirir
pub fn parse_page_range(spec: &str, max_page: u32) -> MorphResult<Vec<u32>> {
    if max_page == 0 {
        return Err(MorphError::InvalidInput("PDF içinde sayfa bulunamadı.".into()));
    }

    let trimmed = spec.trim();
    if trimmed.is_empty() {
        return Ok((1..=max_page).collect());
    }

    let mut chosen = Vec::new();
    let mut seen = HashSet::new();

    for part in trimmed.split(',') {
        let token = part.trim();
        if token.is_empty() {
            continue;
        }
        if let Some((start_s, end_s)) = token.split_once('-') {
            let start: u32 = start_s
                .trim()
                .parse()
                .map_err(|_| MorphError::InvalidInput(format!("Geçersiz sayfa numarası: {token}")))?;
            let end: u32 = end_s
                .trim()
                .parse()
                .map_err(|_| MorphError::InvalidInput(format!("Geçersiz sayfa numarası: {token}")))?;

            if start == 0 || end == 0 || start > end || end > max_page {
                return Err(MorphError::InvalidInput(format!(
                    "Sayfa aralığı geçersiz ({token}). Belgede 1-{max_page} arası sayfa var."
                )));
            }
            for p in start..=end {
                if seen.insert(p) {
                    chosen.push(p);
                }
            }
        } else {
            let p: u32 = token
                .parse()
                .map_err(|_| MorphError::InvalidInput(format!("Geçersiz sayfa numarası: {token}")))?;
            if p == 0 || p > max_page {
                return Err(MorphError::InvalidInput(format!(
                    "Sayfa {p} yok. Belgede toplam {max_page} sayfa var."
                )));
            }
            if seen.insert(p) {
                chosen.push(p);
            }
        }
    }

    if chosen.is_empty() {
        return Err(MorphError::InvalidInput("En az bir geçerli sayfa seçmelisiniz.".into()));
    }

    chosen.sort_unstable();
    Ok(chosen)
}

/// PDF'in toplam sayfa sayısını döndürür
pub fn pdf_page_count(bytes: &[u8]) -> MorphResult<u32> {
    let doc = load_secure_pdf(bytes)?;
    Ok(doc.get_pages().len() as u32)
}

/// PDF'ten metin çıkarır ve taranmış (fotoğraf) belge olup olmadığını kontrol eder
pub fn extract_pdf_text_bytes(bytes: &[u8]) -> MorphResult<PdfTextOutput> {
    let doc = load_secure_pdf(bytes)?;
    let pages: Vec<u32> = doc.get_pages().keys().copied().collect();
    let page_count = pages.len() as u32;

    let text = doc
        .extract_text(&pages)
        .unwrap_or_default()
        .trim()
        .to_string();

    let non_ws_chars = text.chars().filter(|c| !c.is_whitespace()).count();
    let likely_scanned = page_count > 0 && non_ws_chars < 12;

    Ok(PdfTextOutput {
        text,
        page_count,
        likely_scanned,
    })
}

/// PDF içindeki yazar/cihaz meta verilerini temizleyip yeni PDF baytları döndürür
pub fn clean_pdf_metadata_bytes(bytes: &[u8]) -> MorphResult<Vec<u8>> {
    let mut doc = load_secure_pdf(bytes)?;
    strip_metadata_in_place(&mut doc);
    doc.prune_objects();
    doc.compress();

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| MorphError::InvalidInput(format!("PDF kaydedilemedi: {e}")))?;
    Ok(out)
}

/// PDF içinden yalnızca belirtilen sayfa aralığını (`"1-3, 5"`) ayırıp yeni PDF üretir
pub fn split_pdf_bytes(
    bytes: &[u8],
    page_range: &str,
    strip_metadata: bool,
) -> MorphResult<Vec<u8>> {
    let mut doc = load_secure_pdf(bytes)?;
    let total_pages = doc.get_pages().len() as u32;
    let keep_list = parse_page_range(page_range, total_pages)?;
    let keep_set: HashSet<u32> = keep_list.into_iter().collect();

    let delete_list: Vec<u32> = (1..=total_pages)
        .filter(|p| !keep_set.contains(p))
        .collect();

    if !delete_list.is_empty() {
        doc.delete_pages(&delete_list);
    }
    if strip_metadata {
        strip_metadata_in_place(&mut doc);
    }
    doc.prune_objects();
    doc.compress();

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| MorphError::InvalidInput(format!("Bölünmüş PDF kaydedilemedi: {e}")))?;
    Ok(out)
}

/// Birden fazla PDF dosyasını sayfa sırasını koruyarak tek PDF'te birleştirir
pub fn merge_pdfs_bytes(inputs: &[Vec<u8>], strip_metadata: bool) -> MorphResult<Vec<u8>> {
    if inputs.is_empty() {
        return Err(MorphError::InvalidInput(
            "Birleştirmek için en az bir PDF dosyası gereklidir.".into(),
        ));
    }

    let mut max_id: u32 = 1;
    let mut ordered_pages: Vec<(ObjectId, Object)> = Vec::new();
    let mut all_objects: Vec<(ObjectId, Object)> = Vec::new();
    let mut merged = Document::with_version("1.5");

    for raw in inputs {
        let mut doc = load_secure_pdf(raw)?;
        doc.renumber_objects_with(max_id);
        max_id = doc.max_id + 1;

        for (_, page_id) in doc.get_pages() {
            if let Ok(obj) = doc.get_object(page_id) {
                ordered_pages.push((page_id, obj.to_owned()));
            }
        }
        all_objects.extend(doc.objects);
    }

    let mut catalog_object: Option<(ObjectId, Object)> = None;
    let mut pages_object: Option<(ObjectId, Object)> = None;

    for (object_id, object) in &all_objects {
        match object.type_name().unwrap_or("") {
            "Catalog" => {
                catalog_object = Some((
                    catalog_object.as_ref().map(|(id, _)| *id).unwrap_or(*object_id),
                    object.clone(),
                ));
            }
            "Pages" => {
                if let Ok(dict) = object.as_dict() {
                    let mut combined = dict.clone();
                    if let Some((_, ref prev)) = pages_object {
                        if let Ok(prev_dict) = prev.as_dict() {
                            combined.extend(prev_dict);
                        }
                    }
                    pages_object = Some((
                        pages_object.as_ref().map(|(id, _)| *id).unwrap_or(*object_id),
                        Object::Dictionary(combined),
                    ));
                }
            }
            "Page" | "Outlines" | "Outline" => {}
            _ => {
                merged.objects.insert(*object_id, object.clone());
            }
        }
    }

    let (pages_id, pages_obj) = pages_object
        .ok_or_else(|| MorphError::InvalidInput("Geçerli PDF sayfa ağacı bulunamadı.".into()))?;
    let (catalog_id, catalog_obj) = catalog_object
        .ok_or_else(|| MorphError::InvalidInput("Geçerli PDF kataloğu bulunamadı.".into()))?;

    for (page_id, page_obj) in &ordered_pages {
        if let Ok(dict) = page_obj.as_dict() {
            let mut page_dict = dict.clone();
            page_dict.set("Parent", pages_id);
            merged.objects.insert(*page_id, Object::Dictionary(page_dict));
        }
    }

    if let Ok(dict) = pages_obj.as_dict() {
        let mut pages_dict = dict.clone();
        pages_dict.set("Count", ordered_pages.len() as i64);
        pages_dict.set(
            "Kids",
            ordered_pages
                .iter()
                .map(|(id, _)| Object::Reference(*id))
                .collect::<Vec<_>>(),
        );
        merged.objects.insert(pages_id, Object::Dictionary(pages_dict));
    }

    if let Ok(dict) = catalog_obj.as_dict() {
        let mut cat_dict = dict.clone();
        cat_dict.set("Pages", pages_id);
        cat_dict.remove(b"Outlines");
        if strip_metadata {
            cat_dict.remove(b"Metadata");
        }
        merged.objects.insert(catalog_id, Object::Dictionary(cat_dict));
    }

    merged.trailer.set("Root", catalog_id);
    if strip_metadata {
        merged.trailer.remove(b"Info");
    }
    merged.max_id = merged.objects.len() as u32;
    merged.renumber_objects();
    merged.compress();

    let mut out = Vec::new();
    merged
        .save_to(&mut out)
        .map_err(|e| MorphError::InvalidInput(format!("PDF birleştirilemedi: {e}")))?;
    Ok(out)
}

/// Disk üzerindeki birden fazla PDF'i tek dosyada birleştirip çakışma korumalı kaydeder
pub fn merge_pdf_files(
    inputs: &[PathBuf],
    output_path: &Path,
    strip_metadata: bool,
) -> MorphResult<PathBuf> {
    let mut buffers = Vec::with_capacity(inputs.len());
    for p in inputs {
        buffers.push(std::fs::read(p)?);
    }
    let merged = merge_pdfs_bytes(&buffers, strip_metadata)?;
    let final_output = safe_output_path(output_path);
    std::fs::write(&final_output, merged)?;
    Ok(final_output)
}

/// Disk üzerindeki PDF'i sayfa aralığına göre bölüp çakışma korumalı kaydeder
pub fn split_pdf_file(
    input: &Path,
    page_range: &str,
    output_dir: Option<&Path>,
    strip_metadata: bool,
) -> MorphResult<PathBuf> {
    let raw = std::fs::read(input)?;
    let split = split_pdf_bytes(&raw, page_range, strip_metadata)?;

    let stem = input
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("belge");
    let base_dir = output_dir
        .or_else(|| input.parent())
        .unwrap_or_else(|| Path::new("."));
    let final_output = safe_output_path(&base_dir.join(format!("{stem}_bolunmus.pdf")));

    std::fs::write(&final_output, split)?;
    Ok(final_output)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pdf_merge_split_and_scanned_detection() {
        // Test için görsel çekirdeğinden 2 adet tek sayfalık PDF üret
        let mut png = Vec::new();
        image::RgbImage::from_pixel(64, 64, image::Rgb([224, 90, 43]))
            .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
            .unwrap();

        let pdf1 = crate::images::images_to_pdf_bytes(
            &[png.clone()],
            &crate::images::ConvertOptions::default(),
            &crate::images::SecurityLimits::default(),
        )
        .unwrap();
        let pdf2 = pdf1.clone();

        // 1. İki PDF'i birleştir -> 2 sayfa olmalı
        let merged = merge_pdfs_bytes(&[pdf1, pdf2], true).unwrap();
        assert_eq!(pdf_page_count(&merged).unwrap(), 2);

        // 2. Sadece 2. sayfayı ayır -> 1 sayfa olmalı
        let split = split_pdf_bytes(&merged, "2", true).unwrap();
        assert_eq!(pdf_page_count(&split).unwrap(), 1);

        // 3. Fotoğraf tabanlı PDF olduğu için taranmış uyarısı vermeli
        let text_out = extract_pdf_text_bytes(&split).unwrap();
        assert!(text_out.likely_scanned);
    }
}