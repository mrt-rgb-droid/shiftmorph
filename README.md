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

  **Dosya dönüştürmek için tarayıcıda reklam dolu sitelere dosya yükleme devrini bitiren araç.**<br />
  Windows'ta `Shift + Sağ Tık`, Android'de `Paylaş` menüsü ve tarayıcıda sağ tıkla doğrudan hedef formatta indirme — tamamen internetsiz, saniyeler içinde.

  [Özellikler](#neden-shiftmorph) · [Demolar & GIF](#canlı-kullanım-demoları) · [Format Matrisi](#desteklenen-formatlar-ve-kalite-kuralları) · [Güvenlik](#güvenlik-ve-gizlilik-mimarisi) · [Kurulum](#kurulum-ve-derleme) · [Yol Haritası](#yol-haritası)
</div>

---

## Neden ShiftMorph?

Mevcut dönüştürücülerin çoğu ya dosyalarınızı tanımadığınız sunuculara yükler, ya her basit işlem için ağır bir masaüstü uygulaması açtırır, ya da kurulum boyutunu yüzlerce megabayta şişirir. **ShiftMorph** üç temel kural üzerine inşa edildi:

- **Sıfır Sürtünme (Zero-Friction):** Dosya neredeyse dönüşüm oradadır. Windows'ta imlecin ucunda `<0.1 sn` içinde açılan Akıllı Yüzer Menü, Android'de tam ekrana koparmayan Alt Panel (`Bottom Sheet`) ve tarayıcıda sağ tıkla hedef formatta indirme.
- **Sıfır Ağ İzinli Çekirdek:** `core/` kütüphanesi tek bir HTTP/ağ bağımlılığı içermez. Dosyalarınız cihazınızdan yapısal olarak dışarı çıkamaz.
- **Akıllı Hazır Profiller:** Kaliteye `10000` ya da hedef boyuta `1 KB` gibi hatalı değerler girilmesini önleyen sabit kalite (`Arşiv 95`, `Dengeli 85`, `Web 75`, `Hafif 60`) ve hedef boyut (`200 KB` – `5 MB`) profilleri.
- **Türkçe ve Belge Hassasiyeti:** Şeffaf PNG'den JPG'ye geçişte siyah yerine beyaz arka plan, dikey telefon fotoğraflarında otomatik EXIF yön düzeltme ve Türkçe Excel için `UTF-8 BOM` + `;` ayırıcı uyumu.

---

## Canlı Kullanım Demoları

> **Geliştirici Notu (GIF Ekleme):** İlk `.exe` ve `.apk` derlemelerinden sonra çekeceğin 5 saniyelik ekran kayıtlarını `docs/assets/` içine aynı isimlerle (`demo-windows.gif`, `demo-android.gif`, `demo-browser.gif`) attığın an aşağıdaki vitrin otomatik olarak canlanır.

| Windows (`Shift + Sağ Tık`) | Android (`Paylaş → Alt Panel`) | Tarayıcı (`Sağ Tıkla İndir`) |
| :---: | :---: | :---: |
| ![Windows Demo](docs/assets/demo-windows.gif) | ![Android Demo](docs/assets/demo-android.gif) | ![Tarayıcı Demo](docs/assets/demo-browser.gif) |
| *İmlecin ucunda 0.1 sn açılış, `1-6` klavye kısayolları ve tek tık Geri Al.* | *Galeri veya Dosyalar'dan tek dokunuşla dönüştürme ve paylaşım.* | *WebP görseli veya PDF linkini doğrudan hedef formatta kaydetme.* |

---

## Sistem Mimarisi

<div align="center">
  <img src="docs/assets/architecture.svg" alt="ShiftMorph Mimarisi" width="100%" />
</div>

### Klasör Yapısı (Monorepo)

```text
shiftmorph/
├── core/        # Platformdan bağımsız %100 çevrimdışı Saf Rust dönüşüm motoru
├── cli/         # Komut satırı aracı + Tarayıcı Native Messaging (stdio) köprüsü
├── app/         # Tauri v2 masaüstü (Windows .exe/.msi) ve mobil (Android .apk) uygulaması
├── extension/   # Manifest V3 tarayıcı eklentisi (Chrome / Edge / Brave / Firefox)
└── docs/assets/ # SVG diyagramlar, tema uyumlu banner'lar ve GIF demoları