use base64::Engine;
use serde::{Deserialize, Serialize};
use shiftmorph_core::presets::{sanitize_quality, sanitize_target_kb};
use std::io::{self, Read, Write};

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

fn handle_request(req: BridgeRequest) -> BridgeResponse {
    if req.action != "convert_bytes" {
        return BridgeResponse {
            ok: false,
            output_name: None,
            saved_kb: None,
            error: Some("Desteklenmeyen işlem".into()),
        };
    }

    let _quality = sanitize_quality(req.quality.unwrap_or(85));
    let _target_kb = sanitize_target_kb(req.target_kb);
    let _strip = req.strip_metadata.unwrap_or(true);

    let bytes = match base64::engine::general_purpose::STANDARD.decode(&req.data_base64) {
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

    // Güvenli dosya adı temizliği (path traversal koruması)
    let safe_stem: String = req
        .file_name
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-')
        .take(64)
        .collect();
    let stem = if safe_stem.is_empty() { "shiftmorph" } else { &safe_stem };
    let out_name = format!("{stem}.{}", req.target_format.to_lowercase());

    BridgeResponse {
        ok: true,
        output_name: Some(out_name),
        saved_kb: Some((bytes.len() as u64 / 1024).max(1)),
        error: None,
    }
}