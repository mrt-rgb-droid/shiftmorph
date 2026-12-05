import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const assetsDir = path.resolve("docs/assets");
const tmpDir = path.resolve("docs/assets/.gif_tmp");
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(tmpDir, { recursive: true });

const SANS = "DejaVu Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
const MONO = "DejaVu Sans Mono, ui-monospace, SFMono-Regular, Menlo, monospace";

// ============================================================================
// 1. TEMA UYUMLU BANNERLAR (KARBON KOYU & ARŞİV KAĞIDI AÇIK)
// ============================================================================
const bannerDark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 310" width="1200" height="310">
  <defs>
    <pattern id="g-dark" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#161920" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="310" rx="14" fill="#0a0b0e"/>
  <rect width="1200" height="310" rx="14" fill="url(#g-dark)"/>
  <rect x="0.75" y="0.75" width="1198.5" height="308.5" rx="13.5" fill="none" stroke="#22262f" stroke-width="1.5"/>

  <!-- ShiftMorph Geometrik İşaret -->
  <g transform="translate(80, 92)">
    <rect x="0" y="0" width="96" height="96" rx="20" fill="#111317" stroke="#262b35" stroke-width="1.5"/>
    <rect x="20" y="24" width="34" height="42" rx="4.5" fill="none" stroke="#686e7a" stroke-width="4.2"/>
    <rect x="37" y="29" width="39" height="42" rx="4.5" fill="#f2f3f5"/>
    <path d="M46 50h21m-8-8 8 8-8 8" fill="none" stroke="#0a0b0e" stroke-width="4.2" stroke-linecap="square"/>
    <rect x="25" y="29" width="6.5" height="6.5" rx="1.2" fill="#e05a2b"/>
  </g>

  <text x="206" y="132" fill="#f2f3f5" font-family="${SANS}" font-size="52" font-weight="700" letter-spacing="-1.6">ShiftMorph</text>
  <rect x="492" y="102" width="52" height="24" rx="5" fill="#171a20" stroke="#2a2f3a"/>
  <text x="518" y="118" text-anchor="middle" fill="#9aa0ab" font-family="${MONO}" font-size="12" font-weight="600">v1.0</text>

  <text x="208" y="170" fill="#9aa0ab" font-family="${SANS}" font-size="19">
    Dosyanın olduğu yerde, sunucusuz ve tek hamlede çalışan Rust + Tauri v2 dönüştürücü.
  </text>

  <g transform="translate(208, 200)" font-family="${MONO}" font-size="12">
    <rect x="0" y="0" width="166" height="30" rx="6" fill="#111317" stroke="#262b35"/>
    <circle cx="14" cy="15" r="3.5" fill="#e05a2b"/>
    <text x="26" y="19" fill="#e5e7eb">Shift + Sağ Tık</text>

    <rect x="178" y="0" width="144" height="30" rx="6" fill="#111317" stroke="#262b35"/>
    <text x="250" y="19" text-anchor="middle" fill="#d1d5db">Android Paylaş</text>

    <rect x="334" y="0" width="168" height="30" rx="6" fill="#111317" stroke="#262b35"/>
    <text x="418" y="19" text-anchor="middle" fill="#d1d5db">Tarayıcı Sağ Tık</text>

    <rect x="514" y="0" width="128" height="30" rx="6" fill="#111317" stroke="#262b35"/>
    <text x="578" y="19" text-anchor="middle" fill="#d1d5db">8 Dil + RTL</text>

    <rect x="654" y="0" width="136" height="30" rx="6" fill="#111317" stroke="#262b35"/>
    <circle cx="668" cy="15" r="3.5" fill="#2fa36b"/>
    <text x="680" y="19" fill="#d1d5db">%100 Offline</text>
  </g>
</svg>`;

const bannerLight = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 310" width="1200" height="310">
  <defs>
    <pattern id="g-light" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#e9e8e2" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="310" rx="14" fill="#f5f4f0"/>
  <rect width="1200" height="310" rx="14" fill="url(#g-light)"/>
  <rect x="0.75" y="0.75" width="1198.5" height="308.5" rx="13.5" fill="none" stroke="#dad8d0" stroke-width="1.5"/>

  <g transform="translate(80, 92)">
    <rect x="0" y="0" width="96" height="96" rx="20" fill="#121316"/>
    <rect x="20" y="24" width="34" height="42" rx="4.5" fill="none" stroke="#7c818c" stroke-width="4.2"/>
    <rect x="37" y="29" width="39" height="42" rx="4.5" fill="#ffffff"/>
    <path d="M46 50h21m-8-8 8 8-8 8" fill="none" stroke="#121316" stroke-width="4.2" stroke-linecap="square"/>
    <rect x="25" y="29" width="6.5" height="6.5" rx="1.2" fill="#d14d1f"/>
  </g>

  <text x="206" y="132" fill="#121316" font-family="${SANS}" font-size="52" font-weight="700" letter-spacing="-1.6">ShiftMorph</text>
  <rect x="492" y="102" width="52" height="24" rx="5" fill="#ffffff" stroke="#d5d3cb"/>
  <text x="518" y="118" text-anchor="middle" fill="#52565e" font-family="${MONO}" font-size="12" font-weight="600">v1.0</text>

  <text x="208" y="170" fill="#52565e" font-family="${SANS}" font-size="19">
    Dosyanın olduğu yerde, sunucusuz ve tek hamlede çalışan Rust + Tauri v2 dönüştürücü.
  </text>

  <g transform="translate(208, 200)" font-family="${MONO}" font-size="12">
    <rect x="0" y="0" width="166" height="30" rx="6" fill="#ffffff" stroke="#d5d3cb"/>
    <circle cx="14" cy="15" r="3.5" fill="#d14d1f"/>
    <text x="26" y="19" fill="#121316">Shift + Sağ Tık</text>

    <rect x="178" y="0" width="144" height="30" rx="6" fill="#ffffff" stroke="#d5d3cb"/>
    <text x="250" y="19" text-anchor="middle" fill="#121316">Android Paylaş</text>

    <rect x="334" y="0" width="168" height="30" rx="6" fill="#ffffff" stroke="#d5d3cb"/>
    <text x="418" y="19" text-anchor="middle" fill="#121316">Tarayıcı Sağ Tık</text>

    <rect x="514" y="0" width="128" height="30" rx="6" fill="#ffffff" stroke="#d5d3cb"/>
    <text x="578" y="19" text-anchor="middle" fill="#121316">8 Dil + RTL</text>

    <rect x="654" y="0" width="136" height="30" rx="6" fill="#ffffff" stroke="#d5d3cb"/>
    <circle cx="668" cy="15" r="3.5" fill="#1f8a58"/>
    <text x="680" y="19" fill="#121316">%100 Offline</text>
  </g>
</svg>`;

// ============================================================================
// 2. ÜÇ PLATFORM YÜZEYİ GÖRSELİ (WINDOWS · ANDROID · TARAYICI)
// ============================================================================
const surfacesSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 370" width="1140" height="370">
  <rect width="1140" height="370" rx="14" fill="#0a0b0e" stroke="#22262f" stroke-width="1.5"/>
  <text x="32" y="38" fill="#686e7a" font-family="${MONO}" font-size="11" letter-spacing="1.4">ZERO-FRICTION SURFACES · ÜÇ PLATFORMDA TEK EKOSİSTEM</text>

  <!-- KART 1: WINDOWS -->
  <g transform="translate(32, 60)">
    <rect width="342" height="278" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="18" y="28" fill="#e05a2b" font-family="${MONO}" font-size="10.5" font-weight="700">01 · WINDOWS (.EXE / .MSI)</text>
    <text x="18" y="50" fill="#f2f3f5" font-family="${SANS}" font-size="16" font-weight="600">Shift + Sağ Tık Yüzer Menü</text>

    <!-- Mini Yüzer Menü Maketi -->
    <rect x="18" y="68" width="306" height="148" rx="8" fill="#171a20" stroke="#303642"/>
    <text x="32" y="90" fill="#9aa0ab" font-family="${MONO}" font-size="10">SHIFT + SAĞ TIK · HKCU (UAC YOK)</text>
    <text x="32" y="110" fill="#f2f3f5" font-family="${MONO}" font-size="12.5" font-weight="700">fatura_2026.webp</text>
    <line x1="32" y1="120" x2="310" y2="120" stroke="#262b35"/>

    <rect x="32" y="130" width="84" height="32" rx="6" fill="#231715" stroke="#e05a2b"/>
    <text x="44" y="150" fill="#f2f3f5" font-family="${MONO}" font-size="11" font-weight="700">.JPG</text>
    <text x="102" y="150" fill="#e05a2b" font-family="${MONO}" font-size="10">1</text>

    <rect x="124" y="130" width="84" height="32" rx="6" fill="#111317" stroke="#262b35"/>
    <text x="136" y="150" fill="#d1d5db" font-family="${MONO}" font-size="11">.PNG</text>
    <text x="194" y="150" fill="#686e7a" font-family="${MONO}" font-size="10">2</text>

    <rect x="216" y="130" width="92" height="32" rx="6" fill="#111317" stroke="#262b35"/>
    <text x="228" y="150" fill="#d1d5db" font-family="${MONO}" font-size="11">.PDF</text>
    <text x="294" y="150" fill="#686e7a" font-family="${MONO}" font-size="10">3</text>

    <text x="32" y="198" fill="#2fa36b" font-family="${MONO}" font-size="10.5">fatura_2026.jpg · 14 ms · EXIF-0</text>
    <text x="18" y="242" fill="#9aa0ab" font-family="${SANS}" font-size="12">System Tray bekleyişi (&lt;0.1 sn), 1–6 kısayolları,</text>
    <text x="18" y="260" fill="#9aa0ab" font-family="${SANS}" font-size="12">Ctrl+V Pano Dönüştürücü ve tek tık Geri Al.</text>
  </g>

  <!-- KART 2: ANDROID -->
  <g transform="translate(399, 60)">
    <rect width="342" height="278" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="18" y="28" fill="#e05a2b" font-family="${MONO}" font-size="10.5" font-weight="700">02 · ANDROID (.APK)</text>
    <text x="18" y="50" fill="#f2f3f5" font-family="${SANS}" font-size="16" font-weight="600">Paylaş → Alt Panel (Bottom Sheet)</text>

    <!-- Mini Bottom Sheet Maketi -->
    <rect x="18" y="68" width="306" height="148" rx="8" fill="#0d0f13" stroke="#262b35"/>
    <rect x="28" y="96" width="286" height="120" rx="12" fill="#171a20" stroke="#303642"/>
    <rect x="151" y="104" width="40" height="4" rx="2" fill="#444b58"/>
    <text x="44" y="128" fill="#e05a2b" font-family="${MONO}" font-size="9.5">ANDROID PAYLAŞ PANELİ</text>
    <text x="44" y="146" fill="#f2f3f5" font-family="${MONO}" font-size="12" font-weight="700">kimlik_on.heic (+2)</text>

    <rect x="44" y="158" width="122" height="30" rx="6" fill="#f2f3f5"/>
    <text x="105" y="177" text-anchor="middle" fill="#0a0b0e" font-family="${SANS}" font-size="11" font-weight="700">Tek PDF Birleştir</text>
    <rect x="174" y="158" width="60" height="30" rx="6" fill="#111317" stroke="#2d3340"/>
    <text x="204" y="177" text-anchor="middle" fill="#f2f3f5" font-family="${MONO}" font-size="10.5">.JPG</text>
    <rect x="240" y="158" width="60" height="30" rx="6" fill="#111317" stroke="#2d3340"/>
    <text x="270" y="177" text-anchor="middle" fill="#f2f3f5" font-family="${MONO}" font-size="10.5">.PNG</text>

    <text x="44" y="206" fill="#9aa0ab" font-family="${MONO}" font-size="9.5">Dengeli (85%) · 500 KB · EXIF-0</text>
    <text x="18" y="242" fill="#9aa0ab" font-family="${SANS}" font-size="12">Kotlin ContentResolver köprüsü ile Galeri ve</text>
    <text x="18" y="260" fill="#9aa0ab" font-family="${SANS}" font-size="12">Dosyalar'dan depolama izni istemeden anında çalışır.</text>
  </g>

  <!-- KART 3: TARAYICI EKLENTİSİ -->
  <g transform="translate(766, 60)">
    <rect width="342" height="278" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="18" y="28" fill="#e05a2b" font-family="${MONO}" font-size="10.5" font-weight="700">03 · TARAYICI EKLENTİSİ (MV3)</text>
    <text x="18" y="50" fill="#f2f3f5" font-family="${SANS}" font-size="16" font-weight="600">Sağ Tıkla Dönüştür &amp; İndir</text>

    <!-- Mini Context Menu Maketi -->
    <rect x="18" y="68" width="306" height="148" rx="8" fill="#171a20" stroke="#303642"/>
    <text x="32" y="90" fill="#9aa0ab" font-family="${MONO}" font-size="10">PORTAL · OTURUM KORUMALI</text>
    <line x1="32" y1="98" x2="310" y2="98" stroke="#262b35"/>
    <rect x="30" y="106" width="282" height="24" rx="5" fill="#231715" stroke="#e05a2b"/>
    <text x="40" y="122" fill="#f2f3f5" font-family="${SANS}" font-size="11.5" font-weight="600">ShiftMorph: PNG olarak indir</text>
    <text x="40" y="148" fill="#9aa0ab" font-family="${SANS}" font-size="11.5">ShiftMorph: JPG / PDF olarak indir</text>
    <text x="40" y="170" fill="#9aa0ab" font-family="${SANS}" font-size="11.5">ShiftMorph: PDF → Metin (.txt)</text>
    <text x="40" y="192" fill="#9aa0ab" font-family="${SANS}" font-size="11.5">ShiftMorph: CSV → Excel (.xlsx)</text>
    <text x="32" y="209" fill="#2fa36b" font-family="${MONO}" font-size="9.5">stdio Native Messaging → Downloads/</text>

    <text x="18" y="242" fill="#9aa0ab" font-family="${SANS}" font-size="12">Üniversite portalları ve girişli sitelerdeki</text>
    <text x="18" y="260" fill="#9aa0ab" font-family="${SANS}" font-size="12">dosyaları çerezleri koruyarak doğrudan dönüştürür.</text>
  </g>
</svg>`;

// ============================================================================
// 3. KALİTE & BOYUT PROFİLLERİ + KALİTE KORUMALARI GÖRSELİ
// ============================================================================
const presetsSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 310" width="1140" height="310">
  <rect width="1140" height="310" rx="14" fill="#0a0b0e" stroke="#22262f" stroke-width="1.5"/>
  <text x="32" y="38" fill="#686e7a" font-family="${MONO}" font-size="11" letter-spacing="1.4">PRESET SYSTEM &amp; QUALITY SAFEGUARDS · HATALI GİRİŞE VE BOZUK ÇIKTIYA SON</text>

  <!-- Sol Blok: Hazır Profiller -->
  <g transform="translate(32, 58)">
    <rect width="530" height="222" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="20" y="30" fill="#f2f3f5" font-family="${SANS}" font-size="15" font-weight="600">Sabit Kalite &amp; Hedef Boyut Profilleri</text>
    <text x="20" y="49" fill="#9aa0ab" font-family="${SANS}" font-size="12">Serbest kutuya 10000 veya 1 KB yazma hatasını arayüz ve çekirdekte engeller.</text>

    <text x="20" y="80" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">KALİTE PROFİLİ (CLAMP: 40–100)</text>
    <g transform="translate(20, 90)" font-family="${SANS}" font-size="12">
      <rect x="0" y="0" width="116" height="44" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="58" y="20" text-anchor="middle" fill="#d1d5db" font-weight="600">Arşiv</text>
      <text x="58" y="35" text-anchor="middle" fill="#686e7a" font-family="${MONO}" font-size="10.5">95%</text>

      <rect x="124" y="0" width="116" height="44" rx="7" fill="#231715" stroke="#e05a2b"/>
      <text x="182" y="20" text-anchor="middle" fill="#f2f3f5" font-weight="700">Dengeli</text>
      <text x="182" y="35" text-anchor="middle" fill="#e05a2b" font-family="${MONO}" font-size="10.5">85%</text>

      <rect x="248" y="0" width="116" height="44" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="306" y="20" text-anchor="middle" fill="#d1d5db" font-weight="600">Web</text>
      <text x="306" y="35" text-anchor="middle" fill="#686e7a" font-family="${MONO}" font-size="10.5">75%</text>

      <rect x="372" y="0" width="116" height="44" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="430" y="20" text-anchor="middle" fill="#d1d5db" font-weight="600">Hafif</text>
      <text x="430" y="35" text-anchor="middle" fill="#686e7a" font-family="${MONO}" font-size="10.5">60%</text>
    </g>

    <text x="20" y="158" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">HEDEF DOSYA BOYUTU (BINARY SEARCH JPEG + LANCZOS3)</text>
    <g transform="translate(20, 168)" font-family="${MONO}" font-size="11">
      <rect x="0" y="0" width="84" height="32" rx="6" fill="#171a20" stroke="#262b35"/>
      <text x="42" y="20" text-anchor="middle" fill="#9aa0ab">Limit Yok</text>

      <rect x="90" y="0" width="74" height="32" rx="6" fill="#231715" stroke="#e05a2b"/>
      <text x="127" y="20" text-anchor="middle" fill="#f2f3f5" font-weight="700">200 KB</text>

      <rect x="170" y="0" width="74" height="32" rx="6" fill="#171a20" stroke="#262b35"/>
      <text x="207" y="20" text-anchor="middle" fill="#d1d5db">500 KB</text>

      <rect x="250" y="0" width="74" height="32" rx="6" fill="#171a20" stroke="#262b35"/>
      <text x="287" y="20" text-anchor="middle" fill="#d1d5db">1 MB</text>

      <rect x="330" y="0" width="74" height="32" rx="6" fill="#171a20" stroke="#262b35"/>
      <text x="367" y="20" text-anchor="middle" fill="#d1d5db">2 MB</text>

      <rect x="410" y="0" width="78" height="32" rx="6" fill="#171a20" stroke="#262b35"/>
      <text x="449" y="20" text-anchor="middle" fill="#d1d5db">5 MB</text>
    </g>
  </g>

  <!-- Sağ Blok: 4 Kalite Koruması -->
  <g transform="translate(582, 58)">
    <rect width="526" height="222" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="20" y="30" fill="#f2f3f5" font-family="${SANS}" font-size="15" font-weight="600">Otomatik Kalite Korumaları</text>
    <text x="20" y="49" fill="#9aa0ab" font-family="${SANS}" font-size="12">Amatör dönüştürücülerde sık görülen 4 klasik bozulmayı çekirdekte çözer.</text>

    <g transform="translate(20, 68)" font-family="${SANS}">
      <rect x="0" y="0" width="236" height="64" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="12" y="22" fill="#e05a2b" font-family="${MONO}" font-size="10" font-weight="700">PNG → JPG ŞEFFAFLIK</text>
      <text x="12" y="40" fill="#f2f3f5" font-size="12" font-weight="600">Siyah yerine Beyaz Zemin</text>
      <text x="12" y="55" fill="#9aa0ab" font-size="11">Alfa kanalı otomatik düzleştirilir.</text>

      <rect x="250" y="0" width="236" height="64" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="262" y="22" fill="#2fa36b" font-family="${MONO}" font-size="10" font-weight="700">EXIF YÖN + GPS-0</text>
      <text x="262" y="40" fill="#f2f3f5" font-size="12" font-weight="600">Dikey Fotoğraf Yan Dönmez</text>
      <text x="262" y="55" fill="#9aa0ab" font-size="11">Yön işlenir, konum &amp; cihaz silinir.</text>

      <rect x="0" y="76" width="236" height="64" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="12" y="98" fill="#e05a2b" font-family="${MONO}" font-size="10" font-weight="700">TÜRKÇE EXCEL &amp; CSV</text>
      <text x="12" y="116" fill="#f2f3f5" font-size="12" font-weight="600">UTF-8 BOM + (;) Algılama</text>
      <text x="12" y="131" fill="#9aa0ab" font-size="11">ğ, ş, ı, İ, ö, ü bozulmadan açılır.</text>

      <rect x="250" y="76" width="236" height="64" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="262" y="98" fill="#2fa36b" font-family="${MONO}" font-size="10" font-weight="700">PDF TARAMA KONTROLÜ</text>
      <text x="262" y="116" fill="#f2f3f5" font-size="12" font-weight="600">Taranmış PDF Tespiti</text>
      <text x="262" y="131" fill="#9aa0ab" font-size="11">Boş metin vermeden OCR uyarır.</text>
    </g>
  </g>
</svg>`;

// ============================================================================
// 4. 8 DİL & OTOMATİK RTL GÖRSELİ (Tarayıcıda gerçek alfabelerle çizilir)
// ============================================================================
const i18nSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 240" width="1140" height="240">
  <rect width="1140" height="240" rx="14" fill="#0a0b0e" stroke="#22262f" stroke-width="1.5"/>
  <text x="32" y="38" fill="#686e7a" font-family="ui-monospace, Menlo, monospace" font-size="11" letter-spacing="1.4">GLOBAL I18N · 8 DİL · OTOMATİK DİL ALGILAMA &amp; ARAPÇA RTL DÜZENİ</text>

  <g transform="translate(32, 62)" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans', sans-serif">
    <!-- Satır 1 -->
    <rect x="0" y="0" width="258" height="66" rx="8" fill="#111317" stroke="#262b35"/>
    <text x="16" y="28" fill="#e05a2b" font-family="ui-monospace, monospace" font-size="11" font-weight="700">TR · LTR</text>
    <text x="16" y="50" fill="#f2f3f5" font-size="16" font-weight="600">Türkçe</text>

    <rect x="272" y="0" width="258" height="66" rx="8" fill="#111317" stroke="#262b35"/>
    <text x="288" y="28" fill="#9aa0ab" font-family="ui-monospace, monospace" font-size="11" font-weight="700">EN · LTR</text>
    <text x="288" y="50" fill="#f2f3f5" font-size="16" font-weight="600">English</text>

    <rect x="544" y="0" width="258" height="66" rx="8" fill="#111317" stroke="#262b35"/>
    <text x="560" y="28" fill="#9aa0ab" font-family="ui-monospace, monospace" font-size="11" font-weight="700">ZH · LTR</text>
    <text x="560" y="50" fill="#f2f3f5" font-size="16" font-weight="600">简体中文</text>

    <rect x="816" y="0" width="260" height="66" rx="8" fill="#111317" stroke="#262b35"/>
    <text x="832" y="28" fill="#9aa0ab" font-family="ui-monospace, monospace" font-size="11" font-weight="700">ES · LTR</text>
    <text x="832" y="50" fill="#f2f3f5" font-size="16" font-weight="600">Español</text>

    <!-- Satır 2 -->
    <rect x="0" y="80" width="258" height="66" rx="8" fill="#171a20" stroke="#e05a2b"/>
    <text x="16" y="108" fill="#e05a2b" font-family="ui-monospace, monospace" font-size="11" font-weight="700">AR · AUTO RTL</text>
    <text x="242" y="130" text-anchor="end" fill="#f2f3f5" font-size="17" font-weight="600">العربية</text>

    <rect x="272" y="80" width="258" height="66" rx="8" fill="#111317" stroke="#262b35"/>
    <text x="288" y="108" fill="#9aa0ab" font-family="ui-monospace, monospace" font-size="11" font-weight="700">RU · LTR</text>
    <text x="288" y="130" fill="#f2f3f5" font-size="16" font-weight="600">Русский</text>

    <rect x="544" y="80" width="258" height="66" rx="8" fill="#111317" stroke="#262b35"/>
    <text x="560" y="108" fill="#9aa0ab" font-family="ui-monospace, monospace" font-size="11" font-weight="700">JA · LTR</text>
    <text x="560" y="130" fill="#f2f3f5" font-size="16" font-weight="600">日本語</text>

    <rect x="816" y="80" width="260" height="66" rx="8" fill="#111317" stroke="#262b35"/>
    <text x="832" y="108" fill="#9aa0ab" font-family="ui-monospace, monospace" font-size="11" font-weight="700">DE · LTR</text>
    <text x="832" y="130" fill="#f2f3f5" font-size="16" font-weight="600">Deutsch</text>
  </g>
</svg>`;

// ============================================================================
// 5. v1.0 SİSTEM MİMARİSİ ŞEMASI
// ============================================================================
const archSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 350" width="1140" height="350">
  <rect width="1140" height="350" rx="14" fill="#0a0b0e" stroke="#22262f" stroke-width="1.5"/>
  <text x="32" y="38" fill="#686e7a" font-family="${MONO}" font-size="11" letter-spacing="1.4">SYSTEM ARCHITECTURE · ZERO-NETWORK RUST CORE &amp; PLATFORM BRIDGES</text>

  <!-- Sol Sütun: Giriş Yüzeyleri -->
  <g transform="translate(32, 62)" font-family="${SANS}">
    <rect x="0" y="0" width="286" height="74" rx="9" fill="#111317" stroke="#262b35"/>
    <text x="16" y="28" fill="#f2f3f5" font-size="14" font-weight="600">Windows Masaüstü (.exe / .msi)</text>
    <text x="16" y="48" fill="#9aa0ab" font-size="11.5">HKCU Shift + Sağ Tık · System Tray</text>
    <text x="16" y="64" fill="#686e7a" font-family="${MONO}" font-size="10">UAC gerektirmez · Ctrl+V Pano</text>

    <rect x="0" y="90" width="286" height="74" rx="9" fill="#111317" stroke="#262b35"/>
    <text x="16" y="118" fill="#f2f3f5" font-size="14" font-weight="600">Android Mobil (.apk)</text>
    <text x="16" y="138" fill="#9aa0ab" font-size="11.5">Paylaş → Kotlin ContentResolver Köprüsü</text>
    <text x="16" y="154" fill="#686e7a" font-family="${MONO}" font-size="10">25 MB güvenli okuma · Depolama izni yok</text>

    <rect x="0" y="180" width="286" height="74" rx="9" fill="#111317" stroke="#262b35"/>
    <text x="16" y="208" fill="#f2f3f5" font-size="14" font-weight="600">Tarayıcı Eklentisi (Manifest V3)</text>
    <text x="16" y="228" fill="#9aa0ab" font-size="11.5">Sağ Tıkla Dönüştürerek İndir</text>
    <text x="16" y="244" fill="#686e7a" font-family="${MONO}" font-size="10">stdio Native Messaging · 50 MB limit</text>
  </g>

  <!-- Oklar -->
  <g stroke="#3d4452" stroke-width="1.8" fill="none">
    <path d="M318 99 L394 155"/>
    <path d="M318 189 L394 189"/>
    <path d="M318 279 L394 223"/>
    <path d="M760 189 L824 189"/>
  </g>

  <!-- Orta Sütun: Saf Rust Çekirdeği -->
  <g transform="translate(394, 62)">
    <rect width="366" height="254" rx="11" fill="#111317" stroke="#f2f3f5" stroke-width="1.4"/>
    <text x="20" y="32" fill="#f2f3f5" font-family="${MONO}" font-size="14.5" font-weight="700">shiftmorph-core (Rust)</text>
    <rect x="242" y="15" width="106" height="22" rx="4" fill="#13251d" stroke="#2fa36b"/>
    <text x="295" y="30" text-anchor="middle" fill="#2fa36b" font-family="${MONO}" font-size="10" font-weight="700">0 NETWORK</text>

    <text x="20" y="54" fill="#9aa0ab" font-family="${SANS}" font-size="11.5">Ağ kütüphanesi içermez · Katı piksel &amp; RAM bomba limitleri</text>
    <line x1="20" y1="68" x2="346" y2="68" stroke="#262b35"/>

    <g font-family="${MONO}" font-size="11.5" fill="#d1d5db">
      <text x="20" y="96">images  : PNG/JPG/WEBP/PDF/ICO/BMP/TIFF</text>
      <text x="20" y="122">pdf     : Birleştir, Böl, Metin, Meta-0</text>
      <text x="20" y="148">data    : XLSX / CSV (BOM) / JSON</text>
      <text x="20" y="174">presets : Kalite (40-100) + Hedef KB</text>
      <text x="20" y="200">safety  : 16K px · 512MB · 64MB · 100MB</text>
      <text x="20" y="226">i18n    : TR EN ZH ES AR(RTL) RU JA DE</text>
    </g>
  </g>

  <!-- Sağ Sütun: Temiz Çıktı -->
  <g transform="translate(824, 96)">
    <rect width="284" height="186" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="18" y="32" fill="#f2f3f5" font-family="${SANS}" font-size="15" font-weight="600">Doğrulanmış Yerel Çıktı</text>
    <line x1="18" y1="46" x2="266" y2="46" stroke="#262b35"/>
    <g font-family="${MONO}" font-size="11.5" fill="#9aa0ab">
      <text x="18" y="74">+ Kaynak yanı veya Downloads/</text>
      <text x="18" y="100">+ rapor (1).pdf çakışma koruması</text>
      <text x="18" y="126">+ GPS/EXIF ve PDF yazar kazıma</text>
      <text x="18" y="152">+ Oturum bazlı güvenli Geri Al</text>
    </g>
  </g>
</svg>`;

fs.writeFileSync(path.join(assetsDir, "banner-dark.svg"), bannerDark);
fs.writeFileSync(path.join(assetsDir, "banner-light.svg"), bannerLight);
fs.writeFileSync(path.join(assetsDir, "surfaces-overview.svg"), surfacesSvg);
fs.writeFileSync(path.join(assetsDir, "presets-and-quality.svg"), presetsSvg);
fs.writeFileSync(path.join(assetsDir, "i18n-matrix.svg"), i18nSvg);
fs.writeFileSync(path.join(assetsDir, "architecture.svg"), archSvg);

// ============================================================================
// 6. TEK GIF'TE TÜM ÖZELLİKLER: 6 SAHNELİ ÜRÜN VİTRİNİ (960×540)
// ============================================================================
const SCENES = [
  "01 · Shift + Sağ Tık",
  "02 · Kalite & Boyut",
  "03 · PDF & Tablo",
  "04 · Tarayıcı İndir",
  "05 · Android Paylaş",
  "06 · 8 Dil & RTL",
];

function frameShell(sceneIndex, title, subtitle, innerSvg) {
  const stepWidth = 148;
  const stepper = SCENES.map((label, idx) => {
    const x = 32 + idx * (stepWidth + 2);
    const active = idx === sceneIndex;
    const passed = idx < sceneIndex;
    const stroke = active ? "#e05a2b" : passed ? "#2fa36b" : "#22262f";
    const fill = active ? "#1b1412" : "#111317";
    const textCol = active ? "#f2f3f5" : passed ? "#9aa0ab" : "#686e7a";
    return `
      <rect x="${x}" y="492" width="${stepWidth - 6}" height="28" rx="6" fill="${fill}" stroke="${stroke}"/>
      <text x="${x + (stepWidth - 6) / 2}" y="510" text-anchor="middle" fill="${textCol}" font-family="${MONO}" font-size="9.5" font-weight="${active ? "700" : "500"}">${label}</text>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
    <rect width="960" height="540" fill="#0a0b0e"/>
    <rect x="1" y="1" width="958" height="538" rx="12" fill="#0a0b0e" stroke="#22262f" stroke-width="1.5"/>

    <!-- Üst Başlık Çubuğu -->
    <g transform="translate(32, 24)">
      <rect x="0" y="2" width="24" height="24" rx="5" fill="#171a20" stroke="#2a2f3a"/>
      <rect x="5" y="7" width="8" height="11" rx="1.5" fill="none" stroke="#686e7a" stroke-width="1.6"/>
      <rect x="10" y="9" width="9" height="11" rx="1.5" fill="#f2f3f5"/>
      <rect x="6.5" y="8.5" width="2.2" height="2.2" fill="#e05a2b"/>

      <text x="34" y="19" fill="#f2f3f5" font-family="${SANS}" font-size="14" font-weight="700">ShiftMorph</text>
      <text x="122" y="19" fill="#686e7a" font-family="${MONO}" font-size="11">v1.0 · ${title}</text>

      <rect x="774" y="2" width="122" height="24" rx="12" fill="#111317" stroke="#262b35"/>
      <circle cx="788" cy="14" r="3.5" fill="#2fa36b"/>
      <text x="799" y="18" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">%100 Offline</text>
    </g>

    <line x1="32" y1="62" x2="928" y2="62" stroke="#1b1f27"/>
    <text x="32" y="86" fill="#9aa0ab" font-family="${SANS}" font-size="13">${subtitle}</text>

    <!-- Sahne İçeriği -->
    <g transform="translate(32, 102)">
      ${innerSvg}
    </g>

    <!-- Alt 6 Adımlı İlerleme Çubuğu -->
    ${stepper}
  </svg>`;
}

const frames = [];

// SAHNE 1: Windows Shift + Sağ Tık (3 kare: seçim -> menü -> tamamlandı)
function scene1(step) {
  const showMenu = step >= 1;
  const done = step >= 2;
  return frameShell(
    0,
    "WINDOWS SHIFT + SAĞ TIK",
    "Koca uygulamayı açmadan, farenin ucunda 0.1 saniyede açılan Akıllı Yüzer Menü (UAC gerektirmez).",
    `
    <!-- Sol: Windows Dosya Gezgini Simülasyonu -->
    <rect x="0" y="0" width="440" height="366" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="18" y="28" fill="#686e7a" font-family="${MONO}" font-size="10.5">C:\\Users\\Belgeler\\Faturalar</text>
    <line x1="0" y1="42" x2="440" y2="42" stroke="#1d212a"/>

    <rect x="14" y="56" width="412" height="40" rx="6" fill="#171a20" stroke="${showMenu ? "#e05a2b" : "#2e3440"}"/>
    <rect x="24" y="66" width="40" height="20" rx="4" fill="#0a0b0e" stroke="#2a2f3a"/>
    <text x="44" y="80" text-anchor="middle" fill="#e05a2b" font-family="${MONO}" font-size="9.5" font-weight="700">WEBP</text>
    <text x="74" y="80" fill="#f2f3f5" font-family="${MONO}" font-size="12.5" font-weight="600">fatura_2026.webp</text>
    <text x="356" y="80" fill="#686e7a" font-family="${MONO}" font-size="11">1.4 MB</text>

    ${done ? `
    <rect x="14" y="106" width="412" height="40" rx="6" fill="#122119" stroke="#2fa36b"/>
    <rect x="24" y="116" width="40" height="20" rx="4" fill="#0a0b0e" stroke="#2fa36b"/>
    <text x="44" y="130" text-anchor="middle" fill="#2fa36b" font-family="${MONO}" font-size="9.5" font-weight="700">JPG</text>
    <text x="74" y="130" fill="#f2f3f5" font-family="${MONO}" font-size="12.5" font-weight="700">fatura_2026.jpg</text>
    <text x="348" y="130" fill="#2fa36b" font-family="${MONO}" font-size="11">248 KB</text>
    ` : ""}

    <rect x="14" y="${done ? 156 : 106}" width="412" height="36" rx="6" fill="none" stroke="#1b1f27"/>
    <text x="74" y="${done ? 178 : 128}" fill="#686e7a" font-family="${MONO}" font-size="12">sozlesme_taslak.pdf</text>

    <rect x="14" y="${done ? 200 : 150}" width="412" height="36" rx="6" fill="none" stroke="#1b1f27"/>
    <text x="74" y="${done ? 222 : 172}" fill="#686e7a" font-family="${MONO}" font-size="12">satis_ozeti_tr.xlsx</text>

    <rect x="18" y="320" width="236" height="28" rx="6" fill="#171a20" stroke="#262b35"/>
    <text x="30" y="338" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">Tetikleyici: Shift + Sağ Tık</text>

    <!-- Sağ: Yüzer Menü -->
    ${showMenu ? `
    <g transform="translate(476, 26)">
      <rect width="420" height="314" rx="12" fill="#111317" stroke="#353c4a" stroke-width="1.5"/>
      <text x="20" y="30" fill="#e05a2b" font-family="${MONO}" font-size="10.5" font-weight="700">WINDOWS SHIFT + SAĞ TIK (CANLI)</text>
      <text x="20" y="54" fill="#f2f3f5" font-family="${MONO}" font-size="15" font-weight="700">fatura_2026.webp</text>
      <text x="20" y="76" fill="#686e7a" font-family="${MONO}" font-size="10.5">Dengeli (85%) · Limit Yok · EXIF-0</text>
      <line x1="20" y1="90" x2="400" y2="90" stroke="#22262f"/>

      <rect x="20" y="106" width="118" height="44" rx="8" fill="${done ? "#231715" : "#171a20"}" stroke="${done ? "#e05a2b" : "#262b35"}"/>
      <text x="34" y="133" fill="#f2f3f5" font-family="${MONO}" font-size="13" font-weight="700">.JPG</text>
      <text x="118" y="133" fill="${done ? "#e05a2b" : "#686e7a"}" font-family="${MONO}" font-size="11">1</text>

      <rect x="151" y="106" width="118" height="44" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="165" y="133" fill="#d1d5db" font-family="${MONO}" font-size="13">.PNG</text>
      <text x="249" y="133" fill="#686e7a" font-family="${MONO}" font-size="11">2</text>

      <rect x="282" y="106" width="118" height="44" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="296" y="133" fill="#d1d5db" font-family="${MONO}" font-size="13">.PDF</text>
      <text x="380" y="133" fill="#686e7a" font-family="${MONO}" font-size="11">3</text>

      <rect x="20" y="162" width="118" height="44" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="34" y="189" fill="#d1d5db" font-family="${MONO}" font-size="13">.ICO</text>
      <text x="118" y="189" fill="#686e7a" font-family="${MONO}" font-size="11">4</text>

      <rect x="151" y="162" width="118" height="44" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="165" y="189" fill="#d1d5db" font-family="${MONO}" font-size="13">.BMP</text>
      <text x="249" y="189" fill="#686e7a" font-family="${MONO}" font-size="11">5</text>

      <line x1="20" y1="226" x2="400" y2="226" stroke="#22262f"/>
      <text x="20" y="254" fill="${done ? "#2fa36b" : "#9aa0ab"}" font-family="${MONO}" font-size="11.5" font-weight="600">
        ${done ? "Kaydedildi: fatura_2026.jpg (14 ms)" : "1–6 tuşları veya tek tık ile hedef seç"}
      </text>
      ${done ? `
      <rect x="20" y="270" width="380" height="28" rx="6" fill="#171a20" stroke="#262b35"/>
      <text x="32" y="288" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">Çakışma koruması aktif · Tek tık [Geri Al]</text>
      ` : ""}
    </g>` : `
    <g transform="translate(476, 120)">
      <rect width="420" height="120" rx="10" fill="#111317" stroke="#22262f" stroke-dasharray="5 5"/>
      <text x="210" y="55" text-anchor="middle" fill="#9aa0ab" font-family="${MONO}" font-size="12">System Tray arka planda hazır (~6 MB RAM)</text>
      <text x="210" y="80" text-anchor="middle" fill="#686e7a" font-family="${SANS}" font-size="12">Shift + Sağ Tık bekliyor...</text>
    </g>`}
    `
  );
}

// SAHNE 2: Akıllı Kalite & Hedef Boyut Profilleri + EXIF-0 (2 kare)
function scene2(done) {
  return frameShell(
    1,
    "AKILLI PROFİLLER & EXIF-0",
    "Serbest sayı kutusuna 10000 yazma hatası yok. Sabit kalite ve hedef KB profilleriyle kayıpsız oran.",
    `
    <rect x="0" y="0" width="896" height="366" rx="10" fill="#111317" stroke="#262b35"/>
    <!-- Seçili Dosya Satırı -->
    <rect x="22" y="20" width="852" height="58" rx="8" fill="#171a20" stroke="#262b35"/>
    <rect x="34" y="30" width="38" height="38" rx="6" fill="#231715" stroke="#e05a2b"/>
    <text x="53" y="53" text-anchor="middle" fill="#e05a2b" font-family="${MONO}" font-size="10" font-weight="700">PNG</text>
    <text x="86" y="45" fill="#f2f3f5" font-family="${MONO}" font-size="13.5" font-weight="700">vesikalik_seffaf.png</text>
    <text x="86" y="64" fill="#9aa0ab" font-family="${SANS}" font-size="11.5">Şeffaf zemin → Beyaz arka plan · EXIF yön düzeltme + GPS kazıma</text>
    <text x="854" y="54" text-anchor="end" fill="#9aa0ab" font-family="${MONO}" font-size="13">4.20 MB</text>

    <!-- Kalite Profilleri -->
    <text x="22" y="106" fill="#9aa0ab" font-family="${MONO}" font-size="11">KALİTE PROFİLİ</text>
    <text x="874" y="106" text-anchor="end" fill="#686e7a" font-family="${MONO}" font-size="11">85% · Önerilen oran</text>
    <g transform="translate(22, 116)" font-family="${SANS}" font-size="13">
      <rect x="0" y="0" width="204" height="48" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="102" y="22" text-anchor="middle" fill="#d1d5db" font-weight="600">Arşiv</text>
      <text x="102" y="38" text-anchor="middle" fill="#686e7a" font-family="${MONO}" font-size="11">95%</text>

      <rect x="216" y="0" width="204" height="48" rx="8" fill="#231715" stroke="#e05a2b"/>
      <text x="318" y="22" text-anchor="middle" fill="#f2f3f5" font-weight="700">Dengeli</text>
      <text x="318" y="38" text-anchor="middle" fill="#e05a2b" font-family="${MONO}" font-size="11">85%</text>

      <rect x="432" y="0" width="204" height="48" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="534" y="22" text-anchor="middle" fill="#d1d5db" font-weight="600">Web</text>
      <text x="534" y="38" text-anchor="middle" fill="#686e7a" font-family="${MONO}" font-size="11">75%</text>

      <rect x="648" y="0" width="204" height="48" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="750" y="22" text-anchor="middle" fill="#d1d5db" font-weight="600">Hafif</text>
      <text x="750" y="38" text-anchor="middle" fill="#686e7a" font-family="${MONO}" font-size="11">60%</text>
    </g>

    <!-- Hedef Boyut Profilleri -->
    <text x="22" y="192" fill="#9aa0ab" font-family="${MONO}" font-size="11">HEDEF DOSYA BOYUTU</text>
    <text x="874" y="192" text-anchor="end" fill="#e05a2b" font-family="${MONO}" font-size="11">200 KB · Form &amp; vesikalık</text>
    <g transform="translate(22, 202)" font-family="${MONO}" font-size="12">
      <rect x="0" y="0" width="134" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="67" y="24" text-anchor="middle" fill="#9aa0ab">Limit Yok</text>

      <rect x="144" y="0" width="134" height="38" rx="7" fill="#231715" stroke="#e05a2b"/>
      <text x="211" y="24" text-anchor="middle" fill="#f2f3f5" font-weight="700">200 KB</text>

      <rect x="288" y="0" width="134" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="355" y="24" text-anchor="middle" fill="#d1d5db">500 KB</text>

      <rect x="432" y="0" width="134" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="499" y="24" text-anchor="middle" fill="#d1d5db">1 MB</text>

      <rect x="576" y="0" width="134" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="643" y="24" text-anchor="middle" fill="#d1d5db">2 MB</text>

      <rect x="720" y="0" width="132" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="786" y="24" text-anchor="middle" fill="#d1d5db">5 MB</text>
    </g>

    <!-- Sonuç Şeridi -->
    <rect x="22" y="268" width="852" height="74" rx="8" fill="${done ? "#122119" : "#171a20"}" stroke="${done ? "#2fa36b" : "#262b35"}"/>
    <text x="40" y="298" fill="${done ? "#2fa36b" : "#f2f3f5"}" font-family="${MONO}" font-size="13.5" font-weight="700">
      ${done ? "TAMAMLANDI · vesikalik_seffaf.jpg" : "İKİLİ ARAMA (BINARY SEARCH) İLE OPTİMİZE EDİLİYOR..."}
    </text>
    <text x="40" y="324" fill="#9aa0ab" font-family="${MONO}" font-size="12">
      ${done ? "4.20 MB -> 188.4 KB (-95.5%) · 22 ms · GPS/EXIF silindi · Beyaz zemin" : "Hedef <= 200 KB · Kalite aralığı [40..85] taranıyor..."}
    </text>
    `
  );
}

// SAHNE 3: PDF Araçları & Türkçe Tablo Motoru (2 kare)
function scene3(done) {
  return frameShell(
    2,
    "PDF & TÜRKÇE TABLO MOTORU",
    "Harici yazılım kurmadan Saf Rust ile PDF birleştirme, bölme, metin çıkarma ve Türkçe Excel/CSV/JSON.",
    `
    <!-- Sol: PDF Motoru -->
    <rect x="0" y="0" width="436" height="366" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="20" y="30" fill="#e05a2b" font-family="${MONO}" font-size="10.5" font-weight="700">SAF RUST PDF MOTORU (lopdf)</text>
    <text x="20" y="54" fill="#f2f3f5" font-family="${SANS}" font-size="15.5" font-weight="600">Birleştir · Böl · Metin · Meta-0</text>

    <rect x="20" y="74" width="396" height="40" rx="7" fill="#171a20" stroke="#262b35"/>
    <text x="34" y="99" fill="#d1d5db" font-family="${MONO}" font-size="12">rapor_bolum1.pdf + rapor_bolum2.pdf</text>

    <rect x="20" y="124" width="396" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
    <text x="34" y="147" fill="#9aa0ab" font-family="${MONO}" font-size="11.5">Sayfa Aralığı: [ 1-3, 5 ]</text>

    <g transform="translate(20, 178)" font-family="${SANS}" font-size="12">
      <rect x="0" y="0" width="192" height="38" rx="7" fill="#f2f3f5"/>
      <text x="96" y="24" text-anchor="middle" fill="#0a0b0e" font-weight="700">Tek PDF Birleştir</text>
      <rect x="204" y="0" width="192" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="300" y="24" text-anchor="middle" fill="#f2f3f5">Sayfa Ayır (Böl)</text>

      <rect x="0" y="48" width="192" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="96" y="72" text-anchor="middle" fill="#f2f3f5">Metin Çıkar (.txt)</text>
      <rect x="204" y="48" width="192" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="300" y="72" text-anchor="middle" fill="#f2f3f5">Yazar Sil (Meta-0)</text>
    </g>

    <rect x="20" y="286" width="396" height="58" rx="7" fill="${done ? "#122119" : "#171a20"}" stroke="${done ? "#2fa36b" : "#262b35"}"/>
    <text x="34" y="311" fill="${done ? "#2fa36b" : "#9aa0ab"}" font-family="${MONO}" font-size="11.5" font-weight="700">
      ${done ? "shiftmorph_2_pdf.pdf hazır (18 ms)" : "PDF nesneleri yeniden numaralanıyor..."}
    </text>
    <text x="34" y="331" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">Yazar &amp; XMP metadata kazındı · Taranmış PDF kontrolü</text>

    <!-- Sağ: Veri & Tablo Motoru -->
    <g transform="translate(460, 0)">
      <rect width="436" height="366" rx="10" fill="#111317" stroke="#262b35"/>
      <text x="20" y="30" fill="#e05a2b" font-family="${MONO}" font-size="10.5" font-weight="700">VERİ &amp; TABLO MOTORU</text>
      <text x="20" y="54" fill="#f2f3f5" font-family="${SANS}" font-size="15.5" font-weight="600">XLSX &lt;-&gt; CSV &lt;-&gt; JSON</text>

      <rect x="20" y="74" width="396" height="114" rx="7" fill="#0d0f13" stroke="#262b35"/>
      <text x="34" y="96" fill="#686e7a" font-family="${MONO}" font-size="10">GİRDİ: satis_tr.csv (Türkçe Excel ; ayırıcı)</text>
      <text x="34" y="122" fill="#e05a2b" font-family="${MONO}" font-size="11.5">Ürün;Şehir;Tutar</text>
      <text x="34" y="144" fill="#d1d5db" font-family="${MONO}" font-size="11.5">Öğrenci Defteri;İstanbul;145</text>
      <text x="34" y="166" fill="#d1d5db" font-family="${MONO}" font-size="11.5">Işık Seti;İzmir;290</text>

      <g transform="translate(20, 204)" font-family="${MONO}" font-size="12">
        <rect x="0" y="0" width="124" height="38" rx="7" fill="${done ? "#231715" : "#171a20"}" stroke="${done ? "#e05a2b" : "#262b35"}"/>
        <text x="62" y="24" text-anchor="middle" fill="#f2f3f5" font-weight="700">.XLSX</text>
        <rect x="136" y="0" width="124" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
        <text x="198" y="24" text-anchor="middle" fill="#d1d5db">.JSON</text>
        <rect x="272" y="0" width="124" height="38" rx="7" fill="#171a20" stroke="#262b35"/>
        <text x="334" y="24" text-anchor="middle" fill="#d1d5db">.CSV</text>
      </g>

      <rect x="20" y="262" width="396" height="82" rx="7" fill="${done ? "#122119" : "#171a20"}" stroke="${done ? "#2fa36b" : "#262b35"}"/>
      <text x="34" y="288" fill="${done ? "#2fa36b" : "#9aa0ab"}" font-family="${MONO}" font-size="11.5" font-weight="700">
        ${done ? "satis_tr.xlsx oluşturuldu (6 ms)" : "UTF-8 BOM ve sütun tipleri işleniyor..."}
      </text>
      <text x="34" y="310" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">Kalın başlık · Otomatik sütun genişliği</text>
      <text x="34" y="330" fill="#9aa0ab" font-family="${MONO}" font-size="10.5">Türkçe karakter koruması: ğ ş ı İ ö ü</text>
    </g>
    `
  );
}

// SAHNE 4: Tarayıcı Eklentisi Sağ Tık Dönüştür & İndir (2 kare)
function scene4(done) {
  return frameShell(
    3,
    "TARAYICI EKLENTİSİ (MANIFEST V3)",
    "Web'deki görsele veya belge linkine sağ tıkla; oturumunu koruyarak doğrudan hedef formatta indir.",
    `
    <rect x="0" y="0" width="896" height="366" rx="10" fill="#111317" stroke="#262b35"/>
    <!-- Tarayıcı Adres Çubuğu -->
    <rect x="0" y="0" width="896" height="40" rx="10" fill="#171a20"/>
    <circle cx="20" cy="20" r="5" fill="#353c4a"/>
    <circle cx="38" cy="20" r="5" fill="#353c4a"/>
    <circle cx="56" cy="20" r="5" fill="#353c4a"/>
    <rect x="86" y="9" width="520" height="22" rx="5" fill="#0a0b0e" stroke="#262b35"/>
    <text x="100" y="24" fill="#9aa0ab" font-family="${MONO}" font-size="11">https://portal.universite.edu.tr/duyurular/takvim_2026.webp</text>

    <!-- Sayfa İçeriği + Sağ Tık Menüsü -->
    <rect x="28" y="64" width="380" height="220" rx="8" fill="#171a20" stroke="#2a2f3a"/>
    <text x="218" y="160" text-anchor="middle" fill="#686e7a" font-family="${MONO}" font-size="13">takvim_2026.webp</text>
    <text x="218" y="182" text-anchor="middle" fill="#9aa0ab" font-family="${SANS}" font-size="12">(Giriş gerektiren portal görseli)</text>

    <!-- Sağ Tık Menüsü -->
    <g transform="translate(348, 86)">
      <rect width="318" height="196" rx="8" fill="#0f1116" stroke="#3b4252" stroke-width="1.4"/>
      <text x="16" y="26" fill="#686e7a" font-family="${MONO}" font-size="10">SHIFTMORPH İLE DÖNÜŞTÜREREK İNDİR</text>
      <line x1="12" y1="36" x2="306" y2="36" stroke="#22262f"/>
      <rect x="10" y="44" width="298" height="32" rx="6" fill="#231715" stroke="#e05a2b"/>
      <text x="22" y="65" fill="#f2f3f5" font-family="${SANS}" font-size="12.5" font-weight="600">PNG olarak indir (EXIF-0)</text>
      <text x="22" y="98" fill="#d1d5db" font-family="${SANS}" font-size="12.5">JPG olarak indir (Dengeli 85%)</text>
      <text x="22" y="128" fill="#d1d5db" font-family="${SANS}" font-size="12.5">PDF olarak indir</text>
      <text x="22" y="158" fill="#9aa0ab" font-family="${SANS}" font-size="12">PDF Linki → Metin (.txt) / CSV → XLSX</text>
      <text x="22" y="184" fill="#686e7a" font-family="${MONO}" font-size="9.5">stdio Native Messaging · Port açmaz</text>
    </g>

    <!-- Alt Durum -->
    <rect x="28" y="302" width="840" height="44" rx="8" fill="${done ? "#122119" : "#171a20"}" stroke="${done ? "#2fa36b" : "#262b35"}"/>
    <text x="44" y="329" fill="${done ? "#2fa36b" : "#9aa0ab"}" font-family="${MONO}" font-size="12" font-weight="700">
      ${done ? "Downloads/takvim_2026.png kaydedildi (312 KB) · Sunucuya yüklenmedi" : "Oturum çerezleriyle yerel Rust köprüsüne aktarılıyor..."}
    </text>
    `
  );
}

// SAHNE 5: Android Paylaş -> Bottom Sheet (2 kare)
function scene5(done) {
  return frameShell(
    4,
    "ANDROID PAYLAŞ -> ALT PANEL",
    "Depolama izni istemeden Galeri veya Dosyalar'dan Paylaş -> ShiftMorph ile tek elle dönüşüm.",
    `
    <!-- Sol: Açıklama Kartı -->
    <rect x="0" y="0" width="490" height="366" rx="10" fill="#111317" stroke="#262b35"/>
    <text x="24" y="38" fill="#e05a2b" font-family="${MONO}" font-size="11" font-weight="700">KOTLIN CONTENTRESOLVER KÖPRÜSÜ</text>
    <text x="24" y="68" fill="#f2f3f5" font-family="${SANS}" font-size="20" font-weight="700">Uygulamayı açmadan dönüştür</text>
    <text x="24" y="102" fill="#9aa0ab" font-family="${SANS}" font-size="13">1. Galeri veya Dosyalar'da 1 ya da birden fazla dosya seç.</text>
    <text x="24" y="128" fill="#9aa0ab" font-family="${SANS}" font-size="13">2. Paylaş (Share) menüsünden ShiftMorph'a dokun.</text>
    <text x="24" y="154" fill="#9aa0ab" font-family="${SANS}" font-size="13">3. Ekranın altından kayan Alt Panelde formatı seç.</text>

    <rect x="24" y="190" width="442" height="150" rx="8" fill="#171a20" stroke="#262b35"/>
    <text x="40" y="218" fill="#2fa36b" font-family="${MONO}" font-size="11" font-weight="700">MİNİMUM İZİN, MAKSİMUM GÜVENLİK</text>
    <text x="40" y="246" fill="#d1d5db" font-family="${MONO}" font-size="11.5">- "Tüm Dosyalara Erişim" izni İSTENMEZ</text>
    <text x="40" y="272" fill="#d1d5db" font-family="${MONO}" font-size="11.5">- Sadece paylaşılan URI güvenli okunur</text>
    <text x="40" y="298" fill="#d1d5db" font-family="${MONO}" font-size="11.5">- 25 MB dosya başına bellek koruması</text>
    <text x="40" y="324" fill="#d1d5db" font-family="${MONO}" font-size="11.5">- Tekli (SEND) &amp; Çoklu (SEND_MULTIPLE)</text>

    <!-- Sağ: Mobil Ekran + Bottom Sheet -->
    <g transform="translate(534, 0)">
      <rect width="362" height="366" rx="22" fill="#0d0f13" stroke="#303642" stroke-width="2"/>
      <text x="24" y="34" fill="#686e7a" font-family="${MONO}" font-size="10.5">GALERİ · 3 FOTOĞRAF PAYLAŞILDI</text>
      <rect x="24" y="48" width="96" height="62" rx="6" fill="#171a20" stroke="#262b35"/>
      <rect x="132" y="48" width="96" height="62" rx="6" fill="#171a20" stroke="#262b35"/>
      <rect x="240" y="48" width="96" height="62" rx="6" fill="#171a20" stroke="#262b35"/>

      <!-- Alt Panel -->
      <rect x="8" y="132" width="346" height="226" rx="18" fill="#111317" stroke="#3a4150"/>
      <rect x="158" y="142" width="46" height="4" rx="2" fill="#4b5363"/>
      <text x="26" y="170" fill="#e05a2b" font-family="${MONO}" font-size="10" font-weight="700">ANDROID PAYLAŞ PANELİ</text>
      <text x="26" y="192" fill="#f2f3f5" font-family="${MONO}" font-size="13" font-weight="700">notlar_1.jpg (+2)</text>
      <text x="26" y="212" fill="#686e7a" font-family="${MONO}" font-size="10">Dengeli (85%) · 1 MB · EXIF-0</text>

      <rect x="26" y="228" width="310" height="38" rx="8" fill="${done ? "#2fa36b" : "#f2f3f5"}"/>
      <text x="181" y="252" text-anchor="middle" fill="#0a0b0e" font-family="${SANS}" font-size="12.5" font-weight="700">
        ${done ? "shiftmorph_3_pages.pdf Hazır (41 ms)" : "Tek PDF'te Birleştir (3 Sayfa)"}
      </text>

      <rect x="26" y="276" width="98" height="34" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="75" y="298" text-anchor="middle" fill="#d1d5db" font-family="${MONO}" font-size="11.5">.WEBP</text>
      <rect x="132" y="276" width="98" height="34" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="181" y="298" text-anchor="middle" fill="#d1d5db" font-family="${MONO}" font-size="11.5">.JPG</text>
      <rect x="238" y="276" width="98" height="34" rx="7" fill="#171a20" stroke="#262b35"/>
      <text x="287" y="298" text-anchor="middle" fill="#d1d5db" font-family="${MONO}" font-size="11.5">.PNG</text>
    </g>
    `
  );
}

// SAHNE 6: 8 Dil & Otomatik Arapça RTL (2 kare: LTR vs RTL)
function scene6(rtl) {
  return frameShell(
    5,
    rtl ? "8 DİL DESTEĞİ · OTOMATİK RTL (AR)" : "8 DİL DESTEĞİ · ANLIK GEÇİŞ",
    "İlk açılışta sistem dilini algılar. Üst bardan tek tıkla 8 dil arasında geçiş ve Arapça RTL desteği.",
    `
    <rect x="0" y="0" width="896" height="366" rx="10" fill="#111317" stroke="#262b35"/>

    <!-- Dil Şeridi -->
    <g transform="translate(24, 24)" font-family="${MONO}" font-size="12">
      ${["TR", "EN", "ZH", "ES", "AR", "RU", "JA", "DE"]
        .map((code, i) => {
          const isAct = (!rtl && code === "TR") || (rtl && code === "AR");
          const x = i * 107;
          return `
            <rect x="${x}" y="0" width="98" height="38" rx="7" fill="${isAct ? "#231715" : "#171a20"}" stroke="${isAct ? "#e05a2b" : "#262b35"}"/>
            <text x="${x + 49}" y="24" text-anchor="middle" fill="${isAct ? "#f2f3f5" : "#9aa0ab"}" font-weight="${isAct ? "700" : "500"}">${code}${code === "AR" ? " RTL" : ""}</text>`;
        })
        .join("")}
    </g>

    <!-- Önizleme Penceresi (LTR veya Aynalanmış RTL) -->
    <rect x="24" y="82" width="848" height="258" rx="10" fill="#0d0f13" stroke="${rtl ? "#e05a2b" : "#262b35"}"/>
    ${!rtl ? `
      <text x="48" y="122" fill="#e05a2b" font-family="${MONO}" font-size="11" font-weight="700">DIR="LTR" · TÜRKÇE / ENGLISH / ZH / ES / RU / JA / DE</text>
      <text x="48" y="156" fill="#f2f3f5" font-family="${SANS}" font-size="20" font-weight="700">Dosyaları bırak, seç veya panodan yapıştır</text>
      <text x="48" y="184" fill="#9aa0ab" font-family="${SANS}" font-size="13">Görsel, PDF ve Excel/CSV/JSON otomatik tanınır. Tüm işlemler yerel Rust çekirdeğinde yapılır.</text>
      <rect x="48" y="210" width="142" height="40" rx="8" fill="#f2f3f5"/>
      <text x="119" y="235" text-anchor="middle" fill="#0a0b0e" font-family="${SANS}" font-size="13" font-weight="700">Dosya Seç</text>
      <rect x="202" y="210" width="150" height="40" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="277" y="235" text-anchor="middle" fill="#f2f3f5" font-family="${SANS}" font-size="13">Panodan Al</text>
      <text x="48" y="308" fill="#2fa36b" font-family="${MONO}" font-size="11.5">Sıfır eksik anahtar · TypeScript strict tip korumalı sözlük</text>
    ` : `
      <text x="848" y="122" text-anchor="end" fill="#e05a2b" font-family="${MONO}" font-size="11" font-weight="700">DIR="RTL" · ARABIC MIRRORED INTERFACE</text>
      <text x="848" y="156" text-anchor="end" fill="#f2f3f5" font-family="${SANS}" font-size="20" font-weight="700">اسحب الملفات هنا أو اخترها أو الصق من الحافظة</text>
      <text x="848" y="184" text-anchor="end" fill="#9aa0ab" font-family="${SANS}" font-size="13">يتعرف تلقائياً على الصور وPDF وExcel/CSV/JSON ويعمل محلياً بالكامل عبر Rust.</text>
      <rect x="706" y="210" width="142" height="40" rx="8" fill="#f2f3f5"/>
      <text x="777" y="235" text-anchor="middle" fill="#0a0b0e" font-family="${SANS}" font-size="13" font-weight="700">اختيار ملفات</text>
      <rect x="544" y="210" width="150" height="40" rx="8" fill="#171a20" stroke="#262b35"/>
      <text x="619" y="235" text-anchor="middle" fill="#f2f3f5" font-family="${SANS}" font-size="13">لصق</text>
      <text x="848" y="308" text-anchor="end" fill="#2fa36b" font-family="${MONO}" font-size="11.5">Switch, Toast ve Menü düzeni otomatik sağdan sola döner</text>
    `}
    `
  );
}

// 13 karelik akıcı storyboard (toplam ~16 sn döngü)
const storyboard = [
  { svg: scene1(0), sec: 0.9 },
  { svg: scene1(1), sec: 1.0 },
  { svg: scene1(2), sec: 1.6 },
  { svg: scene2(false), sec: 1.0 },
  { svg: scene2(true), sec: 1.8 },
  { svg: scene3(false), sec: 1.0 },
  { svg: scene3(true), sec: 1.9 },
  { svg: scene4(false), sec: 1.0 },
  { svg: scene4(true), sec: 1.8 },
  { svg: scene5(false), sec: 1.0 },
  { svg: scene5(true), sec: 1.8 },
  { svg: scene6(false), sec: 1.3 },
  { svg: scene6(true), sec: 1.9 },
];

const concatLines = [];
storyboard.forEach((item, idx) => {
  const num = String(idx).padStart(2, "0");
  const svgPath = path.join(tmpDir, `frame_${num}.svg`);
  const pngPath = path.join(tmpDir, `frame_${num}.png`);
  fs.writeFileSync(svgPath, item.svg, "utf8");

  execFileSync("rsvg-convert", ["-w", "960", "-h", "540", svgPath, "-o", pngPath], {
    stdio: "inherit",
  });
  concatLines.push(`file '${pngPath}'`);
  concatLines.push(`duration ${item.sec}`);
});

// ffmpeg concat demuxer için son karenin süresini koru
const lastNum = String(storyboard.length - 1).padStart(2, "0");
concatLines.push(`file '${path.join(tmpDir, `frame_${lastNum}.png`)}'`);

const listPath = path.join(tmpDir, "frames.txt");
fs.writeFileSync(listPath, concatLines.join("\n") + "\n", "utf8");

const gifPath = path.join(assetsDir, "shiftmorph-demo.gif");
execFileSync(
  "ffmpeg",
  [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    listPath,
    "-vf",
    "fps=10,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128:stats_mode=full[p];[s1][p]paletteuse=dither=none",
    "-loop",
    "0",
    gifPath,
  ],
  { stdio: "inherit" }
);

fs.rmSync(tmpDir, { recursive: true, force: true });
const kb = (fs.statSync(gifPath).size / 1024).toFixed(1);
console.log(`\nHazır! 6 özel SVG + 6 sahneli tanıtım GIF'i oluşturuldu:`);
console.log(`- docs/assets/shiftmorph-demo.gif (${kb} KB)`);