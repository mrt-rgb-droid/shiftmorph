use serde::Serialize;
use shiftmorph_core::images::{convert_image, SecurityLimits};
use std::path::Path;
use std::time::Instant;

#[derive(Serialize)]
struct ConvertResponse {
    output_path: String,
    elapsed_ms: u128,
}

/// Seçilen dosyanın uzantısına göre Akıllı Yüzer Menü hedeflerini döndürür
#[tauri::command]
fn get_supported_targets(file_name: &str) -> Vec<&'static str> {
    let ext = Path::new(file_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "bmp" | "ico" | "tif" | "tiff" | "heic" => {
            vec!["png", "jpg", "webp", "pdf", "ico", "bmp"]
        }
        "pdf" => vec!["png", "jpg", "txt", "compress"],
        _ => vec!["png", "jpg", "webp"],
    }
}

/// Gerçek çevrimdışı dönüşümü shiftmorph-core üzerinden çalıştırır
#[tauri::command]
fn convert_image_file(input_path: String, target_ext: String) -> Result<ConvertResponse, String> {
    let start = Instant::now();
    let limits = SecurityLimits::default();

    let out = convert_image(Path::new(&input_path), &target_ext, None, &limits)
        .map_err(|e| e.to_string())?;

    Ok(ConvertResponse {
        output_path: out.display().to_string(),
        elapsed_ms: start.elapsed().as_millis(),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_supported_targets,
            convert_image_file
        ])
        .run(tauri::generate_context!())
        .expect("ShiftMorph başlatılırken hata oluştu");
}
