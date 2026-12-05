use crate::{safe_output_path, MorphError, MorphResult};
use calamine::{Data, Reader, Xlsx};
use rust_xlsxwriter::{Format, Workbook};
use serde_json::{Map, Value};
use std::io::Cursor;
use std::path::{Path, PathBuf};

/// Güvenlik: Veri dosyaları için bellek üst sınırı (64 MB)
pub const MAX_DATA_BYTES: usize = 64 * 1024 * 1024;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DataFormat {
    Csv,
    Xlsx,
    Json,
}

impl DataFormat {
    pub fn parse(ext: &str) -> MorphResult<Self> {
        match ext.to_lowercase().trim_start_matches('.') {
            "csv" => Ok(Self::Csv),
            "xlsx" => Ok(Self::Xlsx),
            "json" => Ok(Self::Json),
            other => Err(MorphError::UnsupportedFormat(other.to_string())),
        }
    }

    pub fn ext(self) -> &'static str {
        match self {
            Self::Csv => "csv",
            Self::Xlsx => "xlsx",
            Self::Json => "json",
        }
    }
}

/// CSV satırındaki ayırıcıyı (`,` vs Türkçe Excel `;` vs `\t`) otomatik tespit eder
fn detect_csv_delimiter(text: &str) -> u8 {
    let first_line = text
        .lines()
        .find(|line| !line.trim().is_empty())
        .unwrap_or("");
    let commas = first_line.matches(',').count();
    let semicolons = first_line.matches(';').count();
    let tabs = first_line.matches('\t').count();

    if tabs > commas && tabs > semicolons {
        b'\t'
    } else if semicolons > commas {
        b';'
    } else {
        b','
    }
}

fn parse_csv_bytes(bytes: &[u8]) -> MorphResult<Vec<Vec<String>>> {
    let raw = String::from_utf8_lossy(bytes);
    let clean = raw.strip_prefix('\u{FEFF}').unwrap_or(&raw);
    let delimiter = detect_csv_delimiter(clean);

    let mut reader = csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .delimiter(delimiter)
        .from_reader(clean.as_bytes());

    let mut rows = Vec::new();
    for record in reader.records() {
        let rec = record.map_err(|e| MorphError::InvalidInput(format!("CSV okunamadı: {e}")))?;
        rows.push(rec.iter().map(|s| s.to_string()).collect());
    }
    Ok(rows)
}

fn parse_xlsx_bytes(bytes: &[u8]) -> MorphResult<Vec<Vec<String>>> {
    let mut wb: Xlsx<Cursor<&[u8]>> = Xlsx::new(Cursor::new(bytes))
        .map_err(|e| MorphError::InvalidInput(format!("Excel (.xlsx) okunamadı: {e}")))?;

    let sheet_names = wb.sheet_names();
    let first_sheet = sheet_names
        .first()
        .ok_or_else(|| MorphError::InvalidInput("Excel dosyasında sayfa bulunamadı.".into()))?
        .clone();

    let range = wb
        .worksheet_range(&first_sheet)
        .map_err(|e| MorphError::InvalidInput(format!("Excel sayfası okunamadı: {e}")))?;

    let mut rows = Vec::new();
    for row in range.rows() {
        let parsed: Vec<String> = row
            .iter()
            .map(|cell| match cell {
                Data::Empty => String::new(),
                Data::String(s) => s.clone(),
                Data::Int(i) => i.to_string(),
                Data::Float(f) => {
                    if f.fract() == 0.0 && *f >= i64::MIN as f64 && *f <= i64::MAX as f64 {
                        (*f as i64).to_string()
                    } else {
                        f.to_string()
                    }
                }
                Data::Bool(b) => b.to_string(),
                other => other.to_string(),
            })
            .collect();
        rows.push(parsed);
    }

    Ok(rows)
}

fn json_value_to_cell(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

fn parse_json_bytes(bytes: &[u8]) -> MorphResult<Vec<Vec<String>>> {
    let val: Value = serde_json::from_slice(bytes)
        .map_err(|e| MorphError::InvalidInput(format!("Geçersiz JSON: {e}")))?;

    match val {
        Value::Array(items) => {
            if items.is_empty() {
                return Ok(Vec::new());
            }

            if items.iter().all(|v| v.is_object()) {
                let mut headers: Vec<String> = Vec::new();
                for item in &items {
                    if let Value::Object(map) = item {
                        for key in map.keys() {
                            if !headers.contains(key) {
                                headers.push(key.clone());
                            }
                        }
                    }
                }

                let mut rows = Vec::with_capacity(items.len() + 1);
                rows.push(headers.clone());

                for item in &items {
                    if let Value::Object(map) = item {
                        let row = headers
                            .iter()
                            .map(|h| map.get(h).map(json_value_to_cell).unwrap_or_default())
                            .collect();
                        rows.push(row);
                    }
                }
                Ok(rows)
            } else {
                let mut rows = Vec::with_capacity(items.len());
                for item in items {
                    match item {
                        Value::Array(arr) => {
                            rows.push(arr.iter().map(json_value_to_cell).collect());
                        }
                        other => rows.push(vec![json_value_to_cell(&other)]),
                    }
                }
                Ok(rows)
            }
        }
        Value::Object(map) => {
            let headers: Vec<String> = map.keys().cloned().collect();
            let values: Vec<String> = map.values().map(json_value_to_cell).collect();
            Ok(vec![headers, values])
        }
        _ => Err(MorphError::InvalidInput(
            "JSON dosyası bir dizi ([...]) veya nesne ({...}) içermelidir.".into(),
        )),
    }
}

fn write_csv_bytes(rows: &[Vec<String>]) -> MorphResult<Vec<u8>> {
    // UTF-8 BOM: Microsoft Excel'de Türkçe karakterlerin (ğ, ş, ı, İ, ö, ü) kusursuz açılması için
    let mut buf: Vec<u8> = vec![0xEF, 0xBB, 0xBF];
    {
        let mut wtr = csv::Writer::from_writer(&mut buf);
        for row in rows {
            wtr.write_record(row)
                .map_err(|e| MorphError::InvalidInput(format!("CSV yazılamadı: {e}")))?;
        }
        wtr.flush()
            .map_err(|e| MorphError::InvalidInput(format!("CSV tamamlanamadı: {e}")))?;
    }
    Ok(buf)
}

fn write_xlsx_bytes(rows: &[Vec<String>]) -> MorphResult<Vec<u8>> {
    let mut workbook = Workbook::new();
    let worksheet = workbook.add_worksheet();
    let header_fmt = Format::new().set_bold();

    for (r_idx, row) in rows.iter().enumerate() {
        let r = r_idx as u32;
        for (c_idx, val) in row.iter().enumerate() {
            let c = c_idx as u16;
            if r_idx == 0 {
                worksheet
                    .write_string_with_format(r, c, val, &header_fmt)
                    .map_err(|e| MorphError::InvalidInput(format!("Excel başlığı yazılamadı: {e}")))?;
            } else {
                let trimmed = val.trim();
                if !trimmed.is_empty() {
                    if let Ok(num) = trimmed.parse::<f64>() {
                        if num.is_finite() {
                            worksheet
                                .write_number(r, c, num)
                                .map_err(|e| MorphError::InvalidInput(format!("Excel hücresi yazılamadı: {e}")))?;
                            continue;
                        }
                    }
                }
                worksheet
                    .write_string(r, c, val)
                    .map_err(|e| MorphError::InvalidInput(format!("Excel hücresi yazılamadı: {e}")))?;
            }
        }
    }

    worksheet.autofit();
    workbook
        .save_to_buffer()
        .map_err(|e| MorphError::InvalidInput(format!("Excel dosyası oluşturulamadı: {e}")))
}

fn cell_to_json_value(s: &str) -> Value {
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return Value::String(String::new());
    }
    if trimmed == "true" {
        return Value::Bool(true);
    }
    if trimmed == "false" {
        return Value::Bool(false);
    }
    if let Ok(i) = trimmed.parse::<i64>() {
        return Value::Number(i.into());
    }
    if let Ok(f) = trimmed.parse::<f64>() {
        if let Some(num) = serde_json::Number::from_f64(f) {
            return Value::Number(num);
        }
    }
    Value::String(s.to_string())
}

fn write_json_bytes(rows: &[Vec<String>]) -> MorphResult<Vec<u8>> {
    if rows.is_empty() {
        return Ok(b"[]".to_vec());
    }

    let headers: Vec<String> = rows[0]
        .iter()
        .enumerate()
        .map(|(idx, h)| {
            let clean = h.trim();
            if clean.is_empty() {
                format!("sutun_{}", idx + 1)
            } else {
                clean.to_string()
            }
        })
        .collect();

    let mut out = Vec::with_capacity(rows.len().saturating_sub(1));
    for row in rows.iter().skip(1) {
        let mut obj = Map::new();
        for (idx, header) in headers.iter().enumerate() {
            let cell = row.get(idx).map(|s| s.as_str()).unwrap_or("");
            obj.insert(header.clone(), cell_to_json_value(cell));
        }
        out.push(Value::Object(obj));
    }

    serde_json::to_vec_pretty(&Value::Array(out))
        .map_err(|e| MorphError::InvalidInput(format!("JSON üretilemedi: {e}")))
}

/// Önizleme için veri dosyasının toplam satır sayısını ve ilk `max_rows` satırını döndürür
pub fn preview_data_rows(
    input_bytes: &[u8],
    source_ext: &str,
    max_rows: usize,
) -> MorphResult<(usize, Vec<Vec<String>>)> {
    if input_bytes.len() > MAX_DATA_BYTES {
        return Err(MorphError::InvalidInput(
            "Veri dosyası 64 MB güvenlik sınırını aşıyor.".into(),
        ));
    }

    let src = DataFormat::parse(source_ext)?;
    let rows = match src {
        DataFormat::Csv => parse_csv_bytes(input_bytes)?,
        DataFormat::Xlsx => parse_xlsx_bytes(input_bytes)?,
        DataFormat::Json => parse_json_bytes(input_bytes)?,
    };

    let total = rows.len();
    let preview = rows.into_iter().take(max_rows.max(1)).collect();
    Ok((total, preview))
}

/// RAM içinde CSV / XLSX / JSON arası dönüşüm yapar
pub fn convert_data_bytes(
    input_bytes: &[u8],
    source_ext: &str,
    target_ext: &str,
) -> MorphResult<Vec<u8>> {
    if input_bytes.len() > MAX_DATA_BYTES {
        return Err(MorphError::InvalidInput(
            "Veri dosyası 64 MB güvenlik sınırını aşıyor.".into(),
        ));
    }

    let src = DataFormat::parse(source_ext)?;
    let dst = DataFormat::parse(target_ext)?;

    let rows = match src {
        DataFormat::Csv => parse_csv_bytes(input_bytes)?,
        DataFormat::Xlsx => parse_xlsx_bytes(input_bytes)?,
        DataFormat::Json => parse_json_bytes(input_bytes)?,
    };

    match dst {
        DataFormat::Csv => write_csv_bytes(&rows),
        DataFormat::Xlsx => write_xlsx_bytes(&rows),
        DataFormat::Json => write_json_bytes(&rows),
    }
}

/// Disk üzerindeki veri dosyasını dönüştürüp çakışma korumalı şekilde kaydeder
pub fn convert_data_file(
    input: &Path,
    target_ext: &str,
    output_dir: Option<&Path>,
) -> MorphResult<PathBuf> {
    let source_ext = input
        .extension()
        .and_then(|e| e.to_str())
        .ok_or_else(|| MorphError::UnsupportedFormat("uzantı yok".into()))?;
    let dst = DataFormat::parse(target_ext)?;

    let raw = std::fs::read(input)?;
    let out_bytes = convert_data_bytes(&raw, source_ext, dst.ext())?;

    let stem = input
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("tablo");
    let base_dir = output_dir
        .or_else(|| input.parent())
        .unwrap_or_else(|| Path::new("."));
    let final_output = safe_output_path(&base_dir.join(format!("{stem}.{}", dst.ext())));

    std::fs::write(&final_output, out_bytes)?;
    Ok(final_output)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_preview_data_rows_limit() {
        let csv_data = "Ad;Soyad
Ali;Yılmaz
Ayşe;Demir
Mehmet;Kaya
".as_bytes();
        let (total, rows) = preview_data_rows(csv_data, "csv", 2).unwrap();
        assert_eq!(total, 4);
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0], vec!["Ad", "Soyad"]);
        assert_eq!(rows[1], vec!["Ali", "Yılmaz"]);
    }

    #[test]
    fn test_turkish_csv_to_xlsx_and_json_roundtrip() {
        // Türkçe Excel noktalı virgül ayırıcı + Türkçe karakterler
        let csv_in = "Ürün;Şehir;Tutar\nÖğrenci Defteri;İstanbul;145\nIşık Seti;İzmir;290\n";

        let xlsx = convert_data_bytes(csv_in.as_bytes(), "csv", "xlsx").unwrap();
        assert!(!xlsx.is_empty());

        let json = convert_data_bytes(&xlsx, "xlsx", "json").unwrap();
        let json_str = String::from_utf8(json.clone()).unwrap();
        assert!(json_str.contains("İstanbul"));
        assert!(json_str.contains("Öğrenci Defteri"));
        assert!(json_str.contains("145"));

        // JSON -> CSV (UTF-8 BOM kontrolü)
        let csv_out = convert_data_bytes(&json, "json", "csv").unwrap();
        assert!(csv_out.starts_with(&[0xEF, 0xBB, 0xBF]));
        let csv_text = String::from_utf8(csv_out[3..].to_vec()).unwrap();
        assert!(csv_text.contains("İzmir"));
    }
}