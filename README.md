<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
    <img alt="ShiftMorph — Çevrimdışı Evrensel Dosya Dönüştürücü" src="docs/assets/banner-dark.svg" width="100%" />
  </picture>

  <br /><br />

  <a href="https://github.com/mrt-rgb-droid/shiftmorph/actions">
    <img src="https://img.shields.io/github/actions/workflow/status/mrt-rgb-droid/shiftmorph/ci.yml?style=flat-square&label=CI&color=1f242d&labelColor=111317" alt="CI Durumu" />
  </a>
  <a href="https://github.com/mrt-rgb-droid/shiftmorph/releases">
    <img src="https://img.shields.io/github/v/release/mrt-rgb-droid/shiftmorph?style=flat-square&label=Release&color=1f242d&labelColor=111317" alt="Son Sürüm" />
  </a>
  <img src="https://img.shields.io/badge/Core-Rust-1f242d?style=flat-square&labelColor=111317" alt="Rust Core" />
  <img src="https://img.shields.io/badge/App-Tauri%20v2-1f242d?style=flat-square&labelColor=111317" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Network-0%20Telemetry-1f242d?style=flat-square&labelColor=111317" alt="Zero Network" />
  <img src="https://img.shields.io/badge/i18n-8%20Languages%20%2B%20RTL-1f242d?style=flat-square&labelColor=111317" alt="8 Languages" />
  <img src="https://img.shields.io/badge/License-MIT%20%2F%20GPLv3-1f242d?style=flat-square&labelColor=111317" alt="Dual License" />

  <br /><br />

  **Belgelerinizi ve fotoğraflarınızı tanımadığınız sunuculara yüklemeden, dosyanın bulunduğu yerde dönüştürün.**<br />
  Windows'ta `Shift + Sağ Tık`, Android'de `Paylaş` menüsü ve tarayıcıda sağ tıkla hedef formatta indirme — tamamı ağ izni içermeyen tek bir Rust çekirdeği üzerinde.

  <br />

  [Tek GIF Önizleme](#tek-gifte-shiftmorph) · [Platform Yüzeyleri](#üç-platformda-sıfır-sürtünme) · [Motor & Kalite](#dönüşüm-motoru-ve-kalite-korumaları) · [8 Dil & RTL](#8-dil-ve-otomatik-rtl) · [Güvenlik](#mimari-ve-güvenlik-sınırları) · [Kurulum & CLI](#kurulum-ve-kullanım)
</div>

---

## Tek GIF'te ShiftMorph

Aşağıdaki 6 sahneli kayıt, ShiftMorph `v1.0`'ın tüm temel akışlarını tek döngüde gösterir: **Windows `Shift + Sağ Tık` Yüzer Menü**, **Sabit Kalite & Hedef KB Profilleri**, **Saf Rust PDF & Türkçe Tablo Motoru**, **Tarayıcı Sağ Tık Dönüştürerek İndirme**, **Android `Paylaş → Alt Panel`** ve **8 Dil / Otomatik Arapça `RTL`**.

<div align="center">
  <img src="docs/assets/shiftmorph-demo.gif" alt="ShiftMorph 6 Sahneli Özellik Vitrini" width="100%" />
</div>

---

## Neden ShiftMorph?

Dosya dönüştürme araçları genelde üç sorundan birini taşır: ya dosyayı reklamlı bir web sunucusuna yükletir, ya tek bir görseli çevirmek için ağır bir masaüstü uygulaması açtırır, ya da kurulum boyutunu yüzlerce megabayta çıkarır. ShiftMorph bu üç sürtünmeyi tasarımda ortadan kaldırır:

| Karşılaştırma | Çevrimiçi Siteler | Klasik Masaüstü Araçları | **ShiftMorph v1.0** |
| :--- | :--- | :--- | :--- |
| **Gizlilik & Ağ** | Dosya harici sunucuya gider | Çoğunlukla yerel | **Çekirdekte ağ kütüphanesi yok (%100 offline)** |
| **Tetikleme Hızı** | Site aç $\rightarrow$ yükle $\rightarrow$ indir | Uygulama aç $\rightarrow$ sürükle | **`Shift + Sağ Tık` / Android `Paylaş` / Tarayıcı Sağ Tık** |
| **Windows İzni** | — | Çoğunlukla UAC / Yönetici | **Kullanıcı düzeyi `HKCU` (UAC gerektirmez)** |
| **Android İzni** | — | Genelde "Tüm Dosyalara Erişim" | **Sıfır depolama izni (`ContentResolver` Paylaş köprüsü)** |
| **Türkçe & Kalite** | Sık sık EXIF ve BOM kaybı | Karmaşık ayar ekranları | **Beyaz arka plan, EXIF yön + GPS-0, `UTF-8 BOM` + `;`** |
| **Dil Desteği** | Çoğunlukla tek dil | Sınırlı | **8 ana dil + otomatik Arapça `RTL`** |

---

## Üç Platformda Sıfır Sürtünme

ShiftMorph'ta iki ayrı kullanım akışı bulunur: günlük işlerin %90'ını çözen **Hızlı Yüzeyler** (Yüzer Menü, Alt Panel, Tarayıcı Sağ Tık) ve toplu işlem/ayarlar için **Ana Stüdyo Ekranı**.

<div align="center">
  <img src="docs/assets/surfaces-overview.svg" alt="Windows, Android ve Tarayıcı Yüzeyleri" width="100%" />
</div>

### 1. Windows Masaüstü (`.exe` / `.msi`)
* **`Shift + Sağ Tık` Akıllı Yüzer Menü:** Normal sağ tık menünüzü kalabalıklaştırmaz. Kullanıcı düzeyi kayıt defteri (`HKCU\Software\Classes\*\shell\ShiftMorph`) kullandığı için ayarı açıp kapatırken Yönetici (UAC) onayı istemez. İstenirse Ayarlar'dan normal sağ tık menüsüne de alınabilir.
* **Sistem Tepsisi (System Tray):** Pencere `X` ile kapatıldığında kapanmak yerine tepside bekler; sonraki çağrılarda anında açılır.
* **Klavye Odaklı Kullanım:** Yüzer menü açıkken `1–6` tuşlarıyla hedef format seçilir, `ESC` ile kapatılır.
* **Pano Dönüştürücü (`Ctrl+V`):** Kopyalanmış bir ekran görüntüsünü veya Excel/web tablosunu doğrudan uygulamaya yapıştırıp `.png`, `.webp`, `.xlsx` veya `.json` çıktısına çevirebilirsiniz.
* **Çakışma Koruması & Güvenli Geri Al:** Mevcut dosyaların üzerine asla yazılmaz (`rapor (1).pdf`). Bildirimdeki **Geri Al** aksiyonu yalnızca o oturumda ShiftMorph'un oluşturduğu dosyayı silebilir.

### 2. Android Mobil (`.apk`)
* **Gerçek `Paylaş` $\rightarrow$ Alt Panel (`Bottom Sheet`):** Galeri veya Dosyalar uygulamasında tekli (`SEND`) veya çoklu (`SEND_MULTIPLE`) fotoğraf, PDF ya da tablo seçip **Paylaş $\rightarrow$ ShiftMorph** dediğinizde `MainActivity.kt` içindeki `ContentResolver` köprüsü dosyaları okur ve ekranın altından Alt Paneli kaydırarak açar.
* **Tek Elle Kullanım:** Mobil ekranlarda üst sekmeler otomatik olarak alt gezinme çubuğuna taşınır; seçilen fotoğraflar canlı küçük önizlemelerle (thumbnail) listelenir.

### 3. Tarayıcı Eklentisi (Chrome / Edge / Brave / Firefox — Manifest V3)
* **Sağ Tıkla Dönüştürerek İndir:** İnternetteki bir `.webp` görseline veya `.pdf` / `.csv` bağlantısına sağ tıklayıp doğrudan `PNG`, `JPG`, `PDF`, `TXT` veya `XLSX` olarak kaydedin.
* **Oturum Korumalı Aktarım:** Üniversite portalları ve e-posta ekleri gibi giriş gerektiren sayfalarda çerezleri koruyarak (`credentials: "include"`) dosyayı çeker.
* **Port Açmayan Yerel Köprü (`stdio`):** Dosya verisi standart `Native Messaging` (`com.shiftmorph.bridge`) üzerinden yerel Rust motoruna aktarılır, dönüştürülür ve çakışma korumalı olarak `Downloads` klasörüne yazılır.

---

## Dönüşüm Motoru ve Kalite Korumaları

ShiftMorph'ta kullanıcı serbest sayı kutusuna `10000` kalite veya `1 KB` hedef boyut gibi hatalı değerler giremez. Hem arayüzdeki seçiciler hem de Rust çekirdeğindeki savunma katmanı (`core/src/presets.rs`) tüm çıktıları öngörülebilir ve temiz sınırlar içinde tutar.

<div align="center">
  <img src="docs/assets/presets-and-quality.svg" alt="Sabit Kalite ve Hedef Boyut Profilleri" width="100%" />
</div>

### Desteklenen Format Matrisi

| Motor (`core/`) | Girdi / Çıktı Formatları | Uygulanan Mühendislik Kuralları |
| :--- | :--- | :--- |
| **Görsel & Fotoğraf** | `PNG`, `JPG`, `WEBP`, `PDF`, `ICO`, `BMP`, `TIFF` | Şeffaf PNG/WEBP $\rightarrow$ JPG/BMP geçişinde siyah yerine **beyaz arka plan**; dikey telefon fotoğraflarında **EXIF otomatik yön düzeltme** ve **GPS/cihaz EXIF kazıma**; `.ICO` için otomatik `Lanczos3` `256×256` ölçekleme; çoklu görseli saf Rust PDF 1.4 yazıcıyla **tek çok sayfalı PDF** olarak birleştirme. |
| **Kalite & Hedef Boyut** | `Arşiv 95` · `Dengeli 85` · `Web 75` · `Hafif 60` / `200 KB` – `5 MB` | Hedef KB seçildiğinde **ikili arama (binary search)** ile hedefe sığan en yüksek JPEG kalitesi bulunur; gerekirse çözünürlük kademeli olarak küçültülür. CLI ve eklentiden gelen değerler `[40..100]` ve `[50 KB..25 MB]` aralığına kilitlenir. |
| **PDF Temel** | `PDF` (Birleştir, Böl, Metin `.txt`, `Meta-0`) | Birden fazla PDF'i sayfa sırasını koruyarak birleştirme; `1-3, 5` aralığına göre sayfa ayırma; metin çıkarma sırasında **taranmış/fotoğraf PDF ön kontrolü**; `/Info` ve XMP `/Metadata` yazar izlerini temizleme. |
| **Veri & Tablo** | `XLSX` $\leftrightarrow$ `CSV` $\leftrightarrow$ `JSON` | CSV ayırıcısını (`,`, Türkçe Excel `;`, `\t`) otomatik tespit etme; CSV çıktısına `UTF-8 BOM` ekleyerek Excel'de `ğ, ş, ı, İ, ö, ü` karakterlerini koruma; `.xlsx` çıktısında kalın başlık, gerçek sayı tipi ve otomatik sütun genişliği (`autofit`). |

---

## 8 Dil ve Otomatik RTL

ShiftMorph ilk açılışta sistem dilini algılar ve sağ üstteki tek tıkla değişen monokrom dil seçicisiyle **8 dil** arasında anında geçiş yapar. Arapça (`AR`) seçildiğinde doküman yönü (`dir="rtl"`), anahtarlar ve bildirim konumları otomatik olarak sağdan sola aynalanır.

<div align="center">
  <img src="docs/assets/i18n-matrix.svg" alt="8 Dil ve Otomatik RTL Desteği" width="100%" />
</div>

---

## Mimari ve Güvenlik Sınırları

<div align="center">
  <img src="docs/assets/architecture.svg" alt="ShiftMorph Sistem Mimarisi" width="100%" />
</div>

Proje gereksiz kurumsal katmanlarla ağırlaştırılmadan, gerçek tehditleri doğrudan çekirdekte kapatan sert sınırlarla tasarlanmıştır:

| Güvenlik Katmanı | Uygulama Detayı |
| :--- | :--- |
| **Sıfır Ağ İzinli Çekirdek** | `core/Cargo.toml` içinde hiçbir HTTP, soket veya telemetri bağımlılığı bulunmaz. Çevrimdışı çalışma vaat değil, yapısal garantidir. |
| **Bomba & Bellek Limitleri** | Görsellerde en fazla `16.384 × 16.384 px` ve `512 MB` RAM tavanı; veri tablolarında `64 MB`; PDF'lerde `100 MB`; Android paylaşım köprüsünde `25 MB`; Tarayıcı Native Messaging borusunda `50 MB` üst sınırı uygulanır. |
| **Path Traversal Koruması** | Tarayıcı eklentisinden gelen dosya adları alfanümerik karakterlere filtrelenir; hedef klasör dışına yazma engellenir. |
| **Oturum Bazlı Güvenli Geri Al** | `UndoRegistry` yalnızca mevcut oturumda ShiftMorph'un ürettiği yolların silinmesine izin verir; rastgele disk yollarını reddeder. |
| **Sürüm Doğrulama (`SHA-256`)** | Her resmi GitHub sürümünde tüm `.exe`, `.msi`, `.apk` ve `.zip` paketlerinin özeti `SHA256SUMS.txt` ile birlikte otomatik yayınlanır. |

---

## Kurulum ve Kullanım

### Hazır Kurulum Paketleri
[GitHub Releases](https://github.com/mrt-rgb-droid/shiftmorph/releases) sayfasından platformunuza uygun dosyayı indirin ve isteğe bağlı olarak `SHA256SUMS.txt` ile doğrulayın:

* **Windows:** `ShiftMorph_*_x64-setup.exe` veya `.msi`
* **Android:** `ShiftMorph-Android-APK` (`.apk`, ARM64)
* **Tarayıcı Eklentisi:** `ShiftMorph-Browser-Extension.zip` *(Uzantılar $\rightarrow$ Geliştirici Modu $\rightarrow$ Paketten çıkarılmış öğe yükle)*

### Komut Satırı (`shiftmorph-cli`) Örnekleri

```bash
# Görseli hedef boyut (200 KB) ve Dengeli (85) kaliteyle JPG'ye çevir
cargo run -p shiftmorph-cli -- convert foto.png --to jpg --quality 85 --max-kb 200

# Birden fazla fotoğrafı tek PDF belgesinde birleştir
cargo run -p shiftmorph-cli -- merge-images -o basvuru.pdf sayfa1.jpg sayfa2.png

# Türkçe Excel (;) CSV dosyasını biçimli Excel (.xlsx) yap
cargo run -p shiftmorph-cli -- data satis_tr.csv --to xlsx

# PDF birleştir, sayfa aralığı ayır veya yazar/metadata izlerini kazı
cargo run -p shiftmorph-cli -- pdf-merge -o tam_rapor.pdf bolum1.pdf bolum2.pdf
cargo run -p shiftmorph-cli -- pdf-split tam_rapor.pdf --pages "1-3, 5"
cargo run -p shiftmorph-cli -- pdf-clean tam_rapor.pdf


shiftmorph/
├── core/                 # %100 çevrimdışı Saf Rust dönüşüm motoru (images, data, pdf, presets)
├── cli/                  # Komut satırı aracı + Tarayıcı stdio Native Messaging köprüsü
├── app/                  # Tauri v2 masaüstü (Windows) & mobil (Android) uygulaması (8 dil + RTL)
├── extension/            # Manifest V3 tarayıcı eklentisi (Chrome / Edge / Brave / Firefox)
├── scripts/              # Android Share Kotlin/Manifest yaması & README görsel/GIF üreticisi
├── docs/assets/          # Tema uyumlu SVG diyagramlar ve 6 sahneli tanıtım GIF'i
└── .github/workflows/    # Otomatik CI testleri ve SHA-256 doğrulamalı Release fabrikası


# Depoyu klonla
git clone https://github.com/mrt-rgb-droid/shiftmorph.git
cd shiftmorph

# Tüm Rust çekirdek ve CLI testlerini çalıştır
cargo test --workspace

# Masaüstü / mobil arayüzü yerel tarayıcıda önizle
cd app
npm install
npm run dev