#[cfg(target_os = "windows")]
mod windows_menu;

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::Serialize;
use shiftmorph_core::data::{convert_data_bytes, convert_data_file, preview_data_rows};
use shiftmorph_core::images::{
    convert_image, convert_image_bytes, images_to_pdf_bytes, ConvertOptions, SecurityLimits,
};
use shiftmorph_core::pdf::{
    clean_pdf_metadata_bytes, extract_pdf_text_bytes, merge_pdfs_bytes, split_pdf_bytes,
    split_pdf_file,
};
use shiftmorph_core::safe_output_path;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Instant;
use tauri::State;

struct UndoRegistry {
    created_files: Mutex<HashSet<PathBuf>>,
}

struct TraySettings {
    hide_on_close: AtomicBool,
}

#[derive(Serialize)]
struct ConvertFileResponse {
    output_path: String,
    file_name: String,
    elapsed_ms: u128,
}

#[derive(Serialize)]
struct ConvertBytesResponse {
    file_name: String,
    mime_type: String,
    data_base64: String,
    original_bytes: usize,
    output_bytes: usize,
    elapsed_ms: u128,
    note: Option<String>,
}

#[derive(Serialize)]
struct PdfInfoResponse {
    page_count: u32,
    text_snippet: String,
    likely_scanned: bool,
}

#[derive(Serialize)]
struct DataPreviewResponse {
    total_rows: usize,
    rows: Vec<Vec<String>>,
}

#[derive(Serialize)]
struct SaveDesktopResponse {
    saved_path: String,
    file_name: String,
}

fn mime_for_ext(ext: &str) -> &'static str {
    match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "pdf" => "application/pdf",
        "ico" => "image/x-icon",
        "bmp" => "image/bmp",
        "tif" | "tiff" => "image/tiff",
        "csv" => "text/csv;charset=utf-8",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "json" => "application/json;charset=utf-8",
        "txt" => "text/plain;charset=utf-8",
        _ => "application/octet-stream",
    }
}

#[tauri::command]
fn get_platform() -> &'static str {
    if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "ios") {
        "ios"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

#[tauri::command]
fn get_supported_targets(file_name: &str) -> Vec<&'static str> {
    let ext = Path::new(file_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "bmp" | "ico" | "tif" | "tiff" => {
            vec!["png", "jpg", "webp", "pdf", "ico", "bmp"]
        }
        "csv" | "xlsx" | "json" => vec!["xlsx", "csv", "json"],
        "pdf" => vec!["txt", "clean-meta", "split"],
        _ => vec!["png", "jpg", "webp", "pdf"],
    }
}

#[tauri::command]
fn get_launch_file() -> Option<String> {
    let arg = std::env::args().nth(1)?;
    let path = PathBuf::from(&arg);
    if path.is_file() {
        Some(arg)
    } else {
        None
    }
}

/// Masaüstü Shift + Sağ Tık: görsel, veri tablosu veya PDF işlemini doğrudan kaynak yanına yazar
#[tauri::command]
fn convert_image_file(
    input_path: String,
    target_ext: String,
    quality: Option<u8>,
    max_kb: Option<u32>,
    undo: State<'_, UndoRegistry>,
) -> Result<ConvertFileResponse, String> {
    let start = Instant::now();
    let in_path = Path::new(&input_path);
    let src_ext = in_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    let out: PathBuf = match src_ext.as_str() {
        "csv" | "xlsx" | "json" => {
            convert_data_file(in_path, &target_ext, None).map_err(|e| e.to_string())?
        }
        "pdf" => match target_ext.as_str() {
            "txt" => {
                let raw = std::fs::read(in_path).map_err(|e| e.to_string())?;
                let extracted = extract_pdf_text_bytes(&raw).map_err(|e| e.to_string())?;
                let stem = in_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("belge");
                let parent = in_path.parent().unwrap_or_else(|| Path::new("."));
                let target = safe_output_path(&parent.join(format!("{stem}.txt")));
                std::fs::write(&target, extracted.text.as_bytes()).map_err(|e| e.to_string())?;
                target
            }
            "clean-meta" => {
                let raw = std::fs::read(in_path).map_err(|e| e.to_string())?;
                let cleaned = clean_pdf_metadata_bytes(&raw).map_err(|e| e.to_string())?;
                let stem = in_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("belge");
                let parent = in_path.parent().unwrap_or_else(|| Path::new("."));
                let target = safe_output_path(&parent.join(format!("{stem}_temiz.pdf")));
                std::fs::write(&target, cleaned).map_err(|e| e.to_string())?;
                target
            }
            "split" => split_pdf_file(in_path, "1", None, true).map_err(|e| e.to_string())?,
            other => return Err(format!("Desteklenmeyen PDF işlemi: {other}")),
        },
        _ => {
            let limits = SecurityLimits::default();
            let opts = ConvertOptions {
                quality: quality.unwrap_or(88),
                max_kb,
            };
            convert_image(in_path, &target_ext, None, &opts, &limits).map_err(|e| e.to_string())?
        }
    };

    if let Ok(mut set) = undo.created_files.lock() {
        set.insert(out.clone());
    }

    let file_name = out
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("cikti")
        .to_string();

    Ok(ConvertFileResponse {
        output_path: out.display().to_string(),
        file_name,
        elapsed_ms: start.elapsed().as_millis(),
    })
}

#[tauri::command]
fn delete_output_file(path: String, undo: State<'_, UndoRegistry>) -> Result<(), String> {
    let target = PathBuf::from(&path);
    let mut set = undo
        .created_files
        .lock()
        .map_err(|_| "Kayıt kilidi açılamadı".to_string())?;

    if !set.remove(&target) {
        return Err("Güvenlik: Sadece bu oturumda oluşturulan çıktılar geri alınabilir.".into());
    }

    std::fs::remove_file(&target).map_err(|e| format!("Dosya silinemedi: {e}"))
}

#[tauri::command]
fn convert_image_bytes_cmd(
    file_name: String,
    data_base64: String,
    target_ext: String,
    quality: Option<u8>,
    max_kb: Option<u32>,
) -> Result<ConvertBytesResponse, String> {
    let start = Instant::now();
    let raw = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("Dosya verisi okunamadı: {e}"))?;
    let original_bytes = raw.len();

    let clean_ext = target_ext.to_lowercase().trim_start_matches('.').to_string();
    let opts = ConvertOptions {
        quality: quality.unwrap_or(88),
        max_kb,
    };

    let out_bytes = convert_image_bytes(&raw, &clean_ext, &opts, &SecurityLimits::default())
        .map_err(|e| e.to_string())?;

    let stem = Path::new(&file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("donusturulen");

    Ok(ConvertBytesResponse {
        file_name: format!("{stem}.{clean_ext}"),
        mime_type: mime_for_ext(&clean_ext).to_string(),
        output_bytes: out_bytes.len(),
        data_base64: BASE64.encode(&out_bytes),
        original_bytes,
        elapsed_ms: start.elapsed().as_millis(),
        note: None,
    })
}

#[tauri::command]
fn merge_images_to_pdf_cmd(
    files_base64: Vec<String>,
    output_name: Option<String>,
    quality: Option<u8>,
    max_kb: Option<u32>,
) -> Result<ConvertBytesResponse, String> {
    let start = Instant::now();
    let mut buffers = Vec::with_capacity(files_base64.len());
    let mut original_bytes = 0usize;

    for b64 in files_base64 {
        let bytes = BASE64
            .decode(b64.as_bytes())
            .map_err(|e| format!("Görsel verisi okunamadı: {e}"))?;
        original_bytes += bytes.len();
        buffers.push(bytes);
    }

    let opts = ConvertOptions {
        quality: quality.unwrap_or(88),
        max_kb,
    };
    let pdf_bytes = images_to_pdf_bytes(&buffers, &opts, &SecurityLimits::default())
        .map_err(|e| e.to_string())?;

    Ok(ConvertBytesResponse {
        file_name: output_name.unwrap_or_else(|| "shiftmorph_birlesik.pdf".into()),
        mime_type: "application/pdf".into(),
        output_bytes: pdf_bytes.len(),
        data_base64: BASE64.encode(&pdf_bytes),
        original_bytes,
        elapsed_ms: start.elapsed().as_millis(),
        note: None,
    })
}

/// RAM içi Veri & Tablo dönüşümü (XLSX <-> CSV <-> JSON)
#[tauri::command]
fn convert_data_bytes_cmd(
    file_name: String,
    data_base64: String,
    target_ext: String,
) -> Result<ConvertBytesResponse, String> {
    let start = Instant::now();
    let raw = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("Dosya verisi okunamadı: {e}"))?;
    let original_bytes = raw.len();

    let src_ext = Path::new(&file_name)
        .extension()
        .and_then(|e| e.to_str())
        .ok_or_else(|| "Kaynak dosya uzantısı bulunamadı.".to_string())?;
    let clean_ext = target_ext.to_lowercase().trim_start_matches('.').to_string();

    let out_bytes = convert_data_bytes(&raw, src_ext, &clean_ext).map_err(|e| e.to_string())?;
    let stem = Path::new(&file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("tablo");

    Ok(ConvertBytesResponse {
        file_name: format!("{stem}.{clean_ext}"),
        mime_type: mime_for_ext(&clean_ext).to_string(),
        output_bytes: out_bytes.len(),
        data_base64: BASE64.encode(&out_bytes),
        original_bytes,
        elapsed_ms: start.elapsed().as_millis(),
        note: Some("UTF-8 korumalı".into()),
    })
}

/// RAM içi çoklu PDF birleştirme
#[tauri::command]
fn pdf_merge_bytes_cmd(
    files_base64: Vec<String>,
    output_name: Option<String>,
    strip_metadata: Option<bool>,
) -> Result<ConvertBytesResponse, String> {
    let start = Instant::now();
    let mut buffers = Vec::with_capacity(files_base64.len());
    let mut original_bytes = 0usize;

    for b64 in files_base64 {
        let bytes = BASE64
            .decode(b64.as_bytes())
            .map_err(|e| format!("PDF verisi okunamadı: {e}"))?;
        original_bytes += bytes.len();
        buffers.push(bytes);
    }

    let merged = merge_pdfs_bytes(&buffers, strip_metadata.unwrap_or(true))
        .map_err(|e| e.to_string())?;

    Ok(ConvertBytesResponse {
        file_name: output_name.unwrap_or_else(|| "shiftmorph_birlesik.pdf".into()),
        mime_type: "application/pdf".into(),
        output_bytes: merged.len(),
        data_base64: BASE64.encode(&merged),
        original_bytes,
        elapsed_ms: start.elapsed().as_millis(),
        note: Some("Meta-0".into()),
    })
}

/// RAM içi PDF sayfa bölme ("1-3, 5")
#[tauri::command]
fn pdf_split_bytes_cmd(
    file_name: String,
    data_base64: String,
    page_range: String,
    strip_metadata: Option<bool>,
) -> Result<ConvertBytesResponse, String> {
    let start = Instant::now();
    let raw = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("PDF verisi okunamadı: {e}"))?;
    let original_bytes = raw.len();

    let split = split_pdf_bytes(&raw, &page_range, strip_metadata.unwrap_or(true))
        .map_err(|e| e.to_string())?;

    let stem = Path::new(&file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("belge");

    Ok(ConvertBytesResponse {
        file_name: format!("{stem}_sayfalar.pdf"),
        mime_type: "application/pdf".into(),
        output_bytes: split.len(),
        data_base64: BASE64.encode(&split),
        original_bytes,
        elapsed_ms: start.elapsed().as_millis(),
        note: Some(format!("Sayfa: {}", page_range.trim())),
    })
}

/// RAM içi PDF metin çıkarma (+ taranmış PDF uyarısı)
#[tauri::command]
fn pdf_extract_text_bytes_cmd(
    file_name: String,
    data_base64: String,
) -> Result<ConvertBytesResponse, String> {
    let start = Instant::now();
    let raw = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("PDF verisi okunamadı: {e}"))?;
    let original_bytes = raw.len();

    let extracted = extract_pdf_text_bytes(&raw).map_err(|e| e.to_string())?;
    let text_bytes = extracted.text.as_bytes();
    let stem = Path::new(&file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("belge");

    let note = if extracted.likely_scanned {
        Some(format!(
            "{} sayfa · Taranmış PDF olabilir (OCR gerekir)",
            extracted.page_count
        ))
    } else {
        Some(format!("{} sayfa metin", extracted.page_count))
    };

    Ok(ConvertBytesResponse {
        file_name: format!("{stem}.txt"),
        mime_type: "text/plain;charset=utf-8".into(),
        output_bytes: text_bytes.len(),
        data_base64: BASE64.encode(text_bytes),
        original_bytes,
        elapsed_ms: start.elapsed().as_millis(),
        note,
    })
}

/// RAM içi PDF yazar/metadata kazıma
#[tauri::command]
fn pdf_clean_metadata_bytes_cmd(
    file_name: String,
    data_base64: String,
) -> Result<ConvertBytesResponse, String> {
    let start = Instant::now();
    let raw = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("PDF verisi okunamadı: {e}"))?;
    let original_bytes = raw.len();

    let cleaned = clean_pdf_metadata_bytes(&raw).map_err(|e| e.to_string())?;
    let stem = Path::new(&file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("belge");

    Ok(ConvertBytesResponse {
        file_name: format!("{stem}_temiz.pdf"),
        mime_type: "application/pdf".into(),
        output_bytes: cleaned.len(),
        data_base64: BASE64.encode(&cleaned),
        original_bytes,
        elapsed_ms: start.elapsed().as_millis(),
        note: Some("Yazar & Meta-0".into()),
    })
}

#[tauri::command]
fn set_windows_context_menu(enabled: bool, shift_only: bool) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        return windows_menu::sync_context_menu(enabled, shift_only);
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (enabled, shift_only);
        Ok("Bu ayar Windows masaüstünde otomatik uygulanır.".into())
    }
}

#[tauri::command]
fn set_tray_hide_mode(enabled: bool, state: State<'_, TraySettings>) -> Result<(), String> {
    state.hide_on_close.store(enabled, Ordering::Relaxed);
    Ok(())
}

/// Android Paylaş önbelleğindeki geçici dosyayı güvenli şekilde okuyup Base64 döndürür
#[tauri::command]
fn read_cached_share_file(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if !path.contains("shiftmorph_shared") || !p.is_file() {
        return Err("Paylaşılan dosya bulunamadı veya geçersiz yol.".into());
    }
    let bytes = std::fs::read(&p).map_err(|e| format!("Dosya okunamadı: {e}"))?;
    Ok(BASE64.encode(&bytes))
}

/// PDF önizleme: gerçek sayfa sayısı ve metin özeti
#[tauri::command]
fn pdf_info_bytes_cmd(data_base64: String) -> Result<PdfInfoResponse, String> {
    let raw = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("PDF verisi okunamadı: {e}"))?;
    let info = extract_pdf_text_bytes(&raw).map_err(|e| e.to_string())?;
    let snippet: String = info.text.chars().take(1200).collect();
    Ok(PdfInfoResponse {
        page_count: info.page_count,
        text_snippet: snippet,
        likely_scanned: info.likely_scanned,
    })
}

/// CSV / XLSX / JSON tablo önizleme (ilk 25 satır)
#[tauri::command]
fn preview_data_bytes_cmd(
    file_name: String,
    data_base64: String,
) -> Result<DataPreviewResponse, String> {
    let raw = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("Veri okunamadı: {e}"))?;
    let src_ext = Path::new(&file_name)
        .extension()
        .and_then(|e| e.to_str())
        .ok_or_else(|| "Dosya uzantısı bulunamadı.".to_string())?;
    let (total_rows, rows) = preview_data_rows(&raw, src_ext, 25).map_err(|e| e.to_string())?;
    Ok(DataPreviewResponse { total_rows, rows })
}

/// Masaüstü (Windows/macOS/Linux): Çıktıyı Downloads/ShiftMorph veya seçilen klasöre kaydeder
#[tauri::command]
fn save_output_bytes_desktop(
    file_name: String,
    data_base64: String,
    custom_dir: Option<String>,
) -> Result<SaveDesktopResponse, String> {
    let bytes = BASE64
        .decode(data_base64.as_bytes())
        .map_err(|e| format!("Çıktı verisi çözülemedi: {e}"))?;

    let target_dir = if let Some(dir) = custom_dir.filter(|s| !s.trim().is_empty()) {
        PathBuf::from(dir)
    } else {
        let home = std::env::var_os("USERPROFILE")
            .or_else(|| std::env::var_os("HOME"))
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."));
        home.join("Downloads").join("ShiftMorph")
    };

    std::fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Kayıt klasörü oluşturulamadı: {e}"))?;

    let safe_name = Path::new(&file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("shiftmorph_cikti");
    let final_path = safe_output_path(&target_dir.join(safe_name));
    std::fs::write(&final_path, &bytes).map_err(|e| format!("Dosya yazılamadı: {e}"))?;

    let out_name = final_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(safe_name)
        .to_string();

    Ok(SaveDesktopResponse {
        saved_path: final_path.display().to_string(),
        file_name: out_name,
    })
}

/// Masaüstü: Kaydedilen dosyayı varsayılan uygulamada açar veya klasörde gösterir
#[tauri::command]
fn open_path_desktop(path: String, reveal_folder: bool) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err("Dosya diskte bulunamadı.".into());
    }

    #[cfg(target_os = "windows")]
    {
        if reveal_folder {
            std::process::Command::new("explorer")
                .arg(format!("/select,{}", p.display()))
                .spawn()
                .map_err(|e| format!("Klasör açılamadı: {e}"))?;
        } else {
            std::process::Command::new("cmd")
                .args(["/C", "start", "", &p.display().to_string()])
                .spawn()
                .map_err(|e| format!("Dosya açılamadı: {e}"))?;
        }
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        let mut cmd = std::process::Command::new("open");
        if reveal_folder {
            cmd.arg("-R");
        }
        cmd.arg(&p)
            .spawn()
            .map_err(|e| format!("Açılamadı: {e}"))?;
        return Ok(());
    }

    #[cfg(target_os = "linux")]
    {
        let target = if reveal_folder {
            p.parent().unwrap_or(&p)
        } else {
            &p
        };
        std::process::Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Açılamadı: {e}"))?;
        return Ok(());
    }

    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = reveal_folder;
        Err("Mobil platformda yerel köprü kullanılır.".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .manage(UndoRegistry {
            created_files: Mutex::new(HashSet::new()),
        })
        .manage(TraySettings {
            hide_on_close: AtomicBool::new(true),
        })
        .invoke_handler(tauri::generate_handler![
            get_platform,
            get_supported_targets,
            get_launch_file,
            convert_image_file,
            delete_output_file,
            convert_image_bytes_cmd,
            merge_images_to_pdf_cmd,
            convert_data_bytes_cmd,
            pdf_merge_bytes_cmd,
            pdf_split_bytes_cmd,
            pdf_extract_text_bytes_cmd,
            pdf_clean_metadata_bytes_cmd,
            set_windows_context_menu,
            set_tray_hide_mode,
            read_cached_share_file,
            pdf_info_bytes_cmd,
            preview_data_bytes_cmd,
            save_output_bytes_desktop,
            open_path_desktop
        ]);

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        use tauri::menu::{Menu, MenuItem};
        use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
        use tauri::Manager;

        builder = builder
            .setup(|app| {
                let show_item = MenuItem::with_id(app, "show", "ShiftMorph'u Aç", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(app, "quit", "Çıkış", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

                let mut tray_builder = TrayIconBuilder::new()
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .tooltip("ShiftMorph — Çevrimdışı Hazır")
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => {
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                    });

                if let Some(icon) = app.default_window_icon() {
                    tray_builder = tray_builder.icon(icon.clone());
                }

                tray_builder.build(app)?;
                Ok(())
            })
            .on_window_event(|window, event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    let hide = window
                        .state::<TraySettings>()
                        .hide_on_close
                        .load(Ordering::Relaxed);
                    if hide {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            });
    }

    builder
        .run(tauri::generate_context!())
        .expect("ShiftMorph başlatılırken hata oluştu");
}
