mod native_host;
use clap::{Parser, Subcommand};
use shiftmorph_core::data::convert_data_file;
use shiftmorph_core::images::{
    convert_image, merge_images_to_pdf_file, ConvertOptions, SecurityLimits,
};
use shiftmorph_core::pdf::{
    clean_pdf_metadata_bytes, extract_pdf_text_bytes, merge_pdf_files, split_pdf_file,
};
use shiftmorph_core::safe_output_path;
use std::path::PathBuf;
use std::time::Instant;

#[derive(Parser)]
#[command(
    name = "shiftmorph",
    version,
    about = "ShiftMorph - Çevrimdışı ve Hızlı Dosya Dönüştürücü"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Görsel dönüştürme (png, jpg, webp, pdf, ico, bmp, tiff)
    Convert {
        input: PathBuf,
        #[arg(short, long)]
        to: String,
        #[arg(short, long, default_value_t = 88)]
        quality: u8,
        #[arg(long)]
        max_kb: Option<u32>,
    },
    /// Birden fazla görseli tek PDF'te birleştirir
    MergeImages {
        #[arg(short, long, default_value = "birlesik.pdf")]
        output: PathBuf,
        #[arg(short, long, default_value_t = 88)]
        quality: u8,
        #[arg(required = true)]
        inputs: Vec<PathBuf>,
    },
    /// Veri & Tablo dönüştürme (csv, xlsx, json)
    Data {
        input: PathBuf,
        #[arg(short, long)]
        to: String,
    },
    /// Birden fazla PDF dosyasını tek PDF'te birleştirir
    PdfMerge {
        #[arg(short, long, default_value = "birlesik.pdf")]
        output: PathBuf,
        #[arg(required = true)]
        inputs: Vec<PathBuf>,
    },
    /// PDF'ten sayfa aralığı ayırır (örn: "1-3, 5")
    PdfSplit {
        input: PathBuf,
        #[arg(short, long)]
        pages: String,
    },
    /// PDF'ten metin (.txt) çıkarır
    PdfText {
        input: PathBuf,
    },
    /// PDF yazar ve metadata bilgisini temizler
    PdfClean {
        input: PathBuf,
    },
}

fn main() {
    if std::env::args().any(|a| a == "--native-host") {
    let _ = native_host::run_native_host();
    return;
}
    let cli = Cli::parse();
    let limits = SecurityLimits::default();
    let start = Instant::now();

    let result: Result<String, String> = match cli.command {
        Commands::Convert {
            input,
            to,
            quality,
            max_kb,
        } => {
            let opts = ConvertOptions { quality, max_kb };
            convert_image(&input, &to, None, &opts, &limits)
                .map(|p| format!("Başarılı ({:?}): {}", start.elapsed(), p.display()))
                .map_err(|e| e.to_string())
        }
        Commands::MergeImages {
            output,
            quality,
            inputs,
        } => {
            let opts = ConvertOptions {
                quality,
                max_kb: None,
            };
            merge_images_to_pdf_file(&inputs, &output, &opts, &limits)
                .map(|p| {
                    format!(
                        "{} görsel PDF olarak birleştirildi ({:?}): {}",
                        inputs.len(),
                        start.elapsed(),
                        p.display()
                    )
                })
                .map_err(|e| e.to_string())
        }
        Commands::Data { input, to } => convert_data_file(&input, &to, None)
            .map(|p| format!("Tablo dönüştürüldü ({:?}): {}", start.elapsed(), p.display()))
            .map_err(|e| e.to_string()),
        Commands::PdfMerge { output, inputs } => merge_pdf_files(&inputs, &output, true)
            .map(|p| {
                format!(
                    "{} PDF birleştirildi ({:?}): {}",
                    inputs.len(),
                    start.elapsed(),
                    p.display()
                )
            })
            .map_err(|e| e.to_string()),
        Commands::PdfSplit { input, pages } => split_pdf_file(&input, &pages, None, true)
            .map(|p| format!("PDF bölündü ({:?}): {}", start.elapsed(), p.display()))
            .map_err(|e| e.to_string()),
        Commands::PdfText { input } => std::fs::read(&input)
            .map_err(|e| e.to_string())
            .and_then(|raw| extract_pdf_text_bytes(&raw).map_err(|e| e.to_string()))
            .and_then(|out| {
                let stem = input
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("metin");
                let parent = input.parent().unwrap_or_else(|| std::path::Path::new("."));
                let target = safe_output_path(&parent.join(format!("{stem}.txt")));
                std::fs::write(&target, out.text.as_bytes()).map_err(|e| e.to_string())?;
                let warn = if out.likely_scanned {
                    " [Uyarı: Taranmış/fotoğraf PDF olabilir, OCR önerilir]"
                } else {
                    ""
                };
                Ok(format!(
                    "{} sayfa metin çıkarıldı ({:?}): {}{warn}",
                    out.page_count,
                    start.elapsed(),
                    target.display()
                ))
            }),
        Commands::PdfClean { input } => std::fs::read(&input)
            .map_err(|e| e.to_string())
            .and_then(|raw| clean_pdf_metadata_bytes(&raw).map_err(|e| e.to_string()))
            .and_then(|cleaned| {
                let stem = input
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("temiz");
                let parent = input.parent().unwrap_or_else(|| std::path::Path::new("."));
                let target = safe_output_path(&parent.join(format!("{stem}_temiz.pdf")));
                std::fs::write(&target, cleaned).map_err(|e| e.to_string())?;
                Ok(format!(
                    "Metadata temizlendi ({:?}): {}",
                    start.elapsed(),
                    target.display()
                ))
            }),
    };

    match result {
        Ok(msg) => println!("{msg}"),
        Err(err) => {
            eprintln!("Hata: {err}");
            std::process::exit(1);
        }
    }
}
