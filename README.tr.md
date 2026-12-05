<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
    <img alt="ShiftMorph Banner" src="docs/assets/banner-dark.svg" width="100%" />
  </picture>

  <br /><br />

  **Windows ve Android için %100 çevrimdışı, Saf Rust tabanlı dosya dönüştürücü.**<br />
  Windows'ta `Shift + Sağ Tık`, Android'de `Paylaş` alt paneli ve kaydetmeden önce büyük etkileşimli önizleme — reklam yok, buluta yükleme yok.

  **[English README](README.md)** · [Özellikler](#özellikler) · [Desteklenen Formatlar](#desteklenen-formatlar) · [Kurulum](#kurulum)
</div>

---

## Özellikler

- **Platforma Özel Arayüz ve Entegrasyon:**
  - **Windows:** Yönetici (UAC) izni gerektirmeyen `Shift + Sağ Tık` menüsü (`HKCU`), sistem tepsisi ve `Downloads/ShiftMorph` klasörüne tek tık kayıt + klasörde gösterme.
  - **Android:** Herhangi bir uygulamadan *Paylaş → ShiftMorph* ile açılan Alt Panel, `Download/ShiftMorph` kaydı, sistem klasör seçici (**Yer Seç...**), uygulama içinden **Aç** ve **Paylaş**.
- **Kaydetmeden Önce Önizleme:** İşleme basar basmaz otomatik indirmez; önce görsellerde *Orijinal / Dönüştürülen* farkını, PDF'lerde gerçek sayfa sayısını ve tıklanabilir sayfa seçimini, Excel/CSV/JSON dosyalarında ilk 25 satırlık tabloyu gösterir.
- **Gerçekçi ve Dürüst Seçenekler:** Yüklenen dosyadan daha büyük anlamsız hedef boyutlar gizlenir. Şeffaf PNG → JPG geçişinde siyah yerine beyaz arka plan kullanılır; CSV çıktıları Türkçe Excel için UTF-8 BOM ile kaydedilir.

## Desteklenen Formatlar

| Kategori | Girdi | Çıktı / İşlemler |
| :--- | :--- | :--- |
| **Görseller** | `PNG`, `JPG`, `WEBP`, `BMP`, `ICO`, `TIFF` | `JPG`, `PNG`, `WEBP`, `PDF`, `ICO`, `BMP` dönüşümü, çoklu görselden tek PDF oluşturma, hedef boyut sıkıştırması |
| **PDF** | `PDF` | Çoklu PDF birleştirme, tıklanabilir sayfa bölme, metin çıkarma (`.txt`), yazar & metadata temizleme |
| **Veri / Tablo** | `XLSX`, `CSV`, `JSON` | `XLSX ↔ CSV ↔ JSON` dönüşümü, otomatik ayırıcı algılama (`,`, `;`, `\t`), 25 satırlık canlı tablo önizleme |

## Kurulum

En güncel sürümleri [GitHub Releases](https://github.com/mrt-rgb-droid/shiftmorph/releases) sayfasından indirebilirsin:
- **Windows:** `ShiftMorph_*_x64-setup.exe` veya `.msi`
- **Android (ARM64):** `ShiftMorph-arm64-release.apk`
