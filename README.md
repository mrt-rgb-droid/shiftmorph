<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
    <img alt="ShiftMorph Banner" src="docs/assets/banner-dark.svg" width="100%" />
  </picture>

  <br /><br />

  <a href="https://github.com/mrt-rgb-droid/shiftmorph/actions">
    <img src="https://img.shields.io/github/actions/workflow/status/mrt-rgb-droid/shiftmorph/ci.yml?style=flat-square&label=CI&color=22262c" alt="CI Status" />
  </a>
  <a href="https://github.com/mrt-rgb-droid/shiftmorph/releases">
    <img src="https://img.shields.io/github/v/release/mrt-rgb-droid/shiftmorph?style=flat-square&label=Release&color=22262c" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/Core-Rust-22262c?style=flat-square" alt="Rust Core" />
  <img src="https://img.shields.io/badge/App-Tauri%20v2-22262c?style=flat-square" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Network-100%25%20Offline-22262c?style=flat-square" alt="100% Offline" />
  <img src="https://img.shields.io/badge/License-MIT%20%2F%20GPLv3-22262c?style=flat-square" alt="License" />

  <br /><br />

  **100% offline, native Rust file converter for Windows and Android.**<br />
  Right-click (`Shift + Right-Click`) on Windows, native Share Sheet on Android, and interactive full-page previews before saving — zero cloud uploads, zero ads.

  **[Türkçe README](README.tr.md)** · [Features](#features) · [Supported Formats](#supported-formats) · [Privacy & Architecture](#privacy--architecture) · [Build from Source](#build-from-source)
</div>

---

## Features

- **Native OS Integration:**
  - **Windows:** Optional `Shift + Right-Click` Explorer menu (written to `HKCU`, no UAC/admin required) and system tray quick launch.
  - **Android:** Share any image, PDF, CSV, JSON, or Excel file directly to ShiftMorph's bottom sheet, preview size savings, save to `Download/ShiftMorph` or any custom folder (SAF), and open/share directly from the app.
- **Preview Before Saving:** Nothing auto-downloads behind your back. Inspect converted images (Original vs. Converted toggle), click PDF pages visually to split, or verify CSV/XLSX/JSON columns in a live table before saving.
- **Smart, Honest Controls:** Dynamic target size presets only show sizes smaller than your current file. Transparent PNG → JPG automatically flattens onto white instead of black, phone photos auto-orient via EXIF, and CSV exports include UTF-8 BOM for clean Excel compatibility.
- **Lightweight Binaries:** Release builds are stripped and LTO-optimized (~3–5 MB Windows installer, ~10–15 MB ARM64 Android APK).

## Supported Formats

| Category | Input | Output / Operations |
| :--- | :--- | :--- |
| **Images** | `PNG`, `JPG`, `WEBP`, `BMP`, `ICO`, `TIFF` | Convert to `JPG`, `PNG`, `WEBP`, `PDF`, `ICO`, `BMP`; merge multiple images into a single PDF; target-size compression (JPEG/PDF) |
| **PDF** | `PDF` | Merge multiple PDFs, visual page split, extract text (`.txt`) with scanned-PDF detection, strip author & XMP metadata |
| **Data / Tables** | `XLSX`, `CSV`, `JSON` | Bidirectional conversion (`XLSX ↔ CSV ↔ JSON`), auto-delimiter detection (`,`, `;`, `\t`), UTF-8 BOM support, 25-row live table preview |

## Privacy & Architecture

<div align="center">
  <img src="docs/assets/architecture.svg" alt="ShiftMorph Architecture" width="100%" />
</div>

- **Zero network dependencies in `core/`:** The Rust conversion engine (`core/`) has no HTTP or networking crates. Your files cannot leave your device.
- **Memory safety limits:** Image decoding enforces pixel-bomb caps (`16384×16384`, 512 MB RAM ceiling); PDFs cap at 100 MB and tabular data at 64 MB.
- **Collision-safe saving:** Existing files are never overwritten (`file (1).ext`).

```text
shiftmorph/
├── core/        # Platform-independent 100% offline Rust conversion engine
├── cli/         # Command-line tool + Browser Native Messaging (stdio) host
├── app/         # Tauri v2 desktop (Windows .exe/.msi) & mobile (Android .apk) app
├── extension/   # Manifest V3 browser extension (Chrome / Edge / Brave / Firefox)
├── scripts/     # Android Share & MediaStore bridge patch script
└── docs/assets/ # SVG architecture diagrams, banners, and social preview
```

## Installation

Download the latest signed installers from [GitHub Releases](https://github.com/mrt-rgb-droid/shiftmorph/releases):
- **Windows:** `ShiftMorph_*_x64-setup.exe` or `.msi`
- **Android (ARM64):** `ShiftMorph-arm64-release.apk`
- **SHA-256 verification:** Check against `SHA256SUMS.txt` included in every release.

## Build from Source

### Prerequisites
- Rust (stable) + Cargo
- Node.js 22+
- For Android: Android SDK, NDK, JDK 17, and `rustup target add aarch64-linux-android`

### Run Core Tests & CLI
```bash
cargo test --workspace
cargo build --release -p shiftmorph-cli
```

### Build Desktop App (Windows / Linux / macOS)
```bash
cd app
npm install
npx tauri build
```

### Build Android APK (ARM64 Release)
```bash
cd app
npm install
npx tauri android init --ci --skip-targets-install
cd .. && node scripts/patch-android-share.mjs
cd app && npx tauri android build --apk --target aarch64
```

## License

- `core/` is dual-licensed under **MIT OR Apache-2.0**.
- `app/` and the full application distribution are licensed under **GPL-3.0-only**. See [LICENSE](LICENSE).
