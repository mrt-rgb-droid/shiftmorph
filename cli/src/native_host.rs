use base64::Engine;
use serde::{Deserialize, Serialize};
use shiftmorph_core::data::convert_data_bytes;
use shiftmorph_core::images::{convert_image_bytes, ConvertOptions, SecurityLimits};
use shiftmorph_core::pdf::extract_pdf_text_bytes;
use shiftmorph_core::presets::{sanitize_quality, sanitize_target_kb};
use shiftmorph_core::safe_output_path;
use std::io::{self, Read, Write};
use std::path::PathBuf;

/// 50 MB üstü gelen mesajları bellek güvenliği için reddeder.
const MAX_MESSAGE_BYTES: usize = 50 * 1024 * 1024;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeRequest {
    pub action: String,
    pub file_name: String,
    pub target_format: String,
    pub quality: Option<u32>,
    pub target_kb: Option<u64>,
    pub strip_metadata: Option<bool>,
    pub data_base64: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeResponse {
    pub ok: bool,
    pub output_name: Option<String>,
    pub saved_kb: Option<u64>,
    pub error: Option<String>,
}

fn downloads_dir() -> PathBuf {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        return PathBuf::from(profile).join("Downloads");
    }
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home).join("Downloads");
    }
    std::env::temp_dir()
}

fn read_frame<R: Read>(reader: &mut R) -> io::Result<Option<Vec<u8>>> {
    let mut len_buf = [0u8; 4];
    match reader.read_exact(&mut len_buf) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(e) => return Err(e),
    }

    let len = u32::from_le_bytes(len_buf) as usize;
    if len == 0 || len > MAX_MESSAGE_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Gelen mesaj boyutu güvenlik sınırını aşıyor",
        ));
    }

    let mut body = vec![0u8; len];
    reader.read_exact(&mut body)?;
    Ok(Some(body))
}

fn write_frame<W: Write>(writer: &mut W, resp: &BridgeResponse) -> io::Result<()> {
    let bytes = serde_json::to_vec(resp)
        .map_err(|e| io::Error::new(io::ErrorKind::Other, e.to_string()))?;
    let len = (bytes.len() as u32).to_le_bytes();
    writer.write_all(&len)?;
    writer.write_all(&bytes)?;
    writer.flush()
}

/// Tarayıcı eklentisinden gelen stdio isteğini işler.
pub fn run_native_host() -> io::Result<()> {
    let mut stdin = io::stdin().lock();
    let mut stdout = io::stdout().lock();

    while let Some(raw) = read_frame(&mut stdin)? {
        let reply = match serde_json::from_slice::<BridgeRequest>(&raw) {
            Ok(req) => handle_request(req),
            Err(e) => BridgeResponse {
                ok: false,
                output_name: None,
                saved_kb: None,
                error: Some(format!("Geçersiz JSON isteği: {e}")),
            },
        };
        write_frame(&mut stdout, &reply)?;
    }

    Ok(())
}

fn infer_data_source_ext(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(b"PK\x03\x04") {
        "xlsx"
    } else if bytes.iter().find(|b| !b.is_ascii_whitespace()) == Some(&b'[')
        || bytes.iter().find(|b| !b.is_ascii_whitespace()) == Some(&b'{')
    {
        "json"
    } else {
        "csv"
    }
}

fn handle_request(req: BridgeRequest) -> BridgeResponse {
    if req.action != "convert_bytes" {
        return BridgeResponse {
            ok: false,
            output_name: None,
            saved_kb: None,
            error: Some("Desteklenmeyen işlem".into()),
        };
    }

    let quality = sanitize_quality(req.quality.unwrap_or(85));
    let max_kb = sanitize_target_kb(req.target_kb).map(|kb| kb as u32);
    let _strip = req.strip_metadata.unwrap_or(true);

    let input_bytes = match base64::engine::general_purpose::STANDARD.decode(&req.data_base64) {
        Ok(b) => b,
        Err(e) => {
            return BridgeResponse {
                ok: false,
                output_name: None,
                saved_kb: None,
                error: Some(format!("Base64 çözülemedi: {e}")),
            }
        }
    };

    let target = req.target_format.to_lowercase();
    let target = target.trim_start_matches('.');

    // Gerçek shiftmorph-core motoruyla çevrimdışı dönüştürme
    let converted_res: Result<Vec<u8>, String> = match target {
        "txt" => extract_pdf_text_bytes(&input_bytes)
            .map(|out| out.text.into_bytes())
            .map_err(|e| e.to_string()),
        "xlsx" | "csv" | "json" => {
            let src = infer_data_source_ext(&input_bytes);
            convert_data_bytes(&input_bytes, src, target).map_err(|e| e.to_string())
        }
        _ => {
            let opts = ConvertOptions { quality, max_kb };
            convert_image_bytes(&input_bytes, target, &opts, &SecurityLimits::default())
                .map_err(|e| e.to_string())
        }
    };

    let out_bytes = match converted_res {
        Ok(b) => b,
        Err(err) => {
            return BridgeResponse {
                ok: false,
                output_name: None,
                saved_kb: None,
                error: Some(err),
            }
        }
    };

    // Güvenli dosya adı temizliği (path traversal koruması)
    let safe_stem: String = req
        .file_name
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-')
        .take(64)
        .collect();
    let stem = if safe_stem.is_empty() {
        "shiftmorph"
    } else {
        &safe_stem
    };

    let dl_dir = downloads_dir();
    let _ = std::fs::create_dir_all(&dl_dir);
    let desired = dl_dir.join(format!("{stem}.{target}"));
    let final_path = safe_output_path(&desired);

    if let Err(e) = std::fs::write(&final_path, &out_bytes) {
        return BridgeResponse {
            ok: false,
            output_name: None,
            saved_kb: None,
            error: Some(format!("Dosya kaydedilemedi: {e}")),
        };
    }

    let final_name = final_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("cikti")
        .to_string();

    BridgeResponse {
        ok: true,
        output_name: Some(final_name),
        saved_kb: Some((out_bytes.len() as u64 / 1024).max(1)),
        error: None,
    }
}