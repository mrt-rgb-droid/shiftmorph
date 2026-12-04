use clap::{Parser, Subcommand};
use shiftmorph_core::images::{convert_image, SecurityLimits};
use std::path::PathBuf;
use std::time::Instant;

#[derive(Parser)]
#[command(name = "shiftmorph", version, about = "ShiftMorph - Hızlı ve Çevrimdışı Dosya Dönüştürücü")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Bir görsel dosyasını hedef formata dönüştürür
    Convert {
        /// Kaynak dosya yolu
        input: PathBuf,
        /// Hedef format (png, jpg, webp, bmp, ico, tiff)
        #[arg(short, long)]
        to: String,
    },
}

fn main() {
    let cli = Cli::parse();

    match cli.command {
        Commands::Convert { input, to } => {
            let start = Instant::now();
            let limits = SecurityLimits::default();

            match convert_image(&input, &to, None, &limits) {
                Ok(out_path) => {
                    println!(
                        "Başarılı ({:?}): {}",
                        start.elapsed(),
                        out_path.display()
                    );
                }
                Err(e) => {
                    eprintln!("Hata: {e}");
                    std::process::exit(1);
                }
            }
        }
    }
}