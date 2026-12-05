import { invoke } from "@tauri-apps/api/core";
import {
  LANGUAGES,
  type LangCode,
  type TranslationKey,
  applyDocumentLanguage,
  getLang,
  setLang,
  t,
} from "./i18n";

interface ConvertBytesResponse {
  file_name: string;
  mime_type: string;
  data_base64: string;
  original_bytes: number;
  output_bytes: number;
  elapsed_ms: number;
  note?: string | null;
}

interface ConvertFileResponse {
  output_path: string;
  file_name: string;
  elapsed_ms: number;
}

interface PdfInfoResponse {
  page_count: number;
  text_snippet: string;
  likely_scanned: boolean;
}

interface DataPreviewResponse {
  total_rows: number;
  rows: string[][];
}

interface SaveDesktopResponse {
  saved_path: string;
  file_name: string;
}

interface AndroidSaveResult {
  ok: boolean;
  uri?: string;
  mime?: string;
  displayPath?: string;
  error?: string;
  cancelled?: boolean;
}

interface SharedAndroidFileRef {
  name: string;
  mime: string;
  path: string;
}

interface ShiftMorphAndroidBridge {
  isShareMode(): boolean;
  exitShareMode(): void;
  finishShare(): void;
  consumePendingShares(): string;
  saveToDownloads(fileName: string, mimeType: string, base64Data: string): string;
  saveWithPicker(fileName: string, mimeType: string, base64Data: string): void;
  openUri(uriString: string, mimeType: string): boolean;
  shareUri(uriString: string, mimeType: string): boolean;
}

interface PendingResult {
  fromLabel: string;
  fileName: string;
  mimeType: string;
  dataBase64: string;
  originalBytes: number;
  outputBytes: number;
  elapsedMs: number;
  note?: string | null;
  previewBlobUrl?: string;
  originalPreviewUrl?: string;
  savedDisplayPath?: string;
  savedUri?: string;
  savedDesktopPath?: string;
}

interface HistoryEntry {
  from: string;
  to: string;
  ms: number;
  sizeNote: string;
  savedDisplayPath?: string;
  savedUri?: string;
  savedMime?: string;
  diskPath?: string;
  downloadUrl?: string;
}

interface QualityOption {
  id: string;
  labelKey: TranslationKey;
  hintKey: TranslationKey;
  value: number;
}

interface SizeOption {
  id: string;
  labelKey?: TranslationKey;
  fixedLabel?: string;
  hintKey: TranslationKey;
  kb: number | null;
}

declare global {
  interface Window {
    ShiftMorphAndroid?: ShiftMorphAndroidBridge;
  }
}

type FileCategory = "image" | "data" | "pdf";

const QUALITY_PRESETS: QualityOption[] = [
  { id: "archive", labelKey: "qArchive", hintKey: "qArchiveHint", value: 95 },
  { id: "balanced", labelKey: "qBalanced", hintKey: "qBalancedHint", value: 85 },
  { id: "web", labelKey: "qWeb", hintKey: "qWebHint", value: 75 },
  { id: "compact", labelKey: "qCompact", hintKey: "qCompactHint", value: 60 },
];

const ALL_SIZE_PRESETS: SizeOption[] = [
  { id: "original", labelKey: "sOriginal", hintKey: "sOriginalHint", kb: null },
  { id: "kb50", fixedLabel: "50 KB", hintKey: "sKb200Hint", kb: 50 },
  { id: "kb100", fixedLabel: "100 KB", hintKey: "sKb200Hint", kb: 100 },
  { id: "kb200", fixedLabel: "200 KB", hintKey: "sKb200Hint", kb: 200 },
  { id: "kb500", fixedLabel: "500 KB", hintKey: "sKb500Hint", kb: 500 },
  { id: "mb1", fixedLabel: "1 MB", hintKey: "sMb1Hint", kb: 1024 },
  { id: "mb2", fixedLabel: "2 MB", hintKey: "sMb2Hint", kb: 2048 },
  { id: "mb5", fixedLabel: "5 MB", hintKey: "sMb5Hint", kb: 5120 },
];

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const androidBridge = typeof window !== "undefined" ? window.ShiftMorphAndroid : undefined;
let isShareSheetOnly = Boolean(androidBridge?.isShareMode?.());

let currentPlatform = /android/i.test(navigator.userAgent) ? "android" : "windows";
document.documentElement.setAttribute("data-platform", currentPlatform);
if (isShareSheetOnly) {
  document.body.classList.add("share-sheet-only");
}

let selectedFiles: File[] = [];
let previewUrls: string[] = [];
let launchDiskPath: string | null = null;
let activeTargets: string[] = [];
let selectedQuality: QualityOption = QUALITY_PRESETS[1];
let selectedSize: SizeOption = ALL_SIZE_PRESETS[0];
let toastTimer: number | null = null;
let latestResult: PendingResult | null = null;
let selectedPdfPages = new Set<number>([1]);
const historyEntries: HistoryEntry[] = [];

// DOM Referansları
const envBadge = document.getElementById("env-badge") as HTMLElement;
const langSelect = document.getElementById("lang-select") as HTMLSelectElement;
const settingsLangSelect = document.getElementById("settings-lang-select") as HTMLSelectElement;
const onboardingCard = document.getElementById("onboarding-card") as HTMLElement;
const fileInput = document.getElementById("file-input") as HTMLInputElement;
const dropzone = document.getElementById("dropzone") as HTMLElement;
const workspaceCard = document.getElementById("workspace-card") as HTMLElement;
const progressRail = document.getElementById("progress-rail") as HTMLElement;
const selectedTitle = document.getElementById("selected-title") as HTMLElement;
const categoryPill = document.getElementById("category-pill") as HTMLElement;
const selectedList = document.getElementById("selected-list") as HTMLElement;
const previewStage = document.getElementById("preview-stage") as HTMLElement;
const resultStage = document.getElementById("result-stage") as HTMLElement;
const imageControls = document.getElementById("image-controls") as HTMLElement;
const pdfControls = document.getElementById("pdf-controls") as HTMLElement;
const pdfPageGrid = document.getElementById("pdf-page-grid") as HTMLElement;
const qualityPresetsEl = document.getElementById("quality-presets") as HTMLElement;
const sizePresetsEl = document.getElementById("size-presets") as HTMLElement;
const qualityMetaEl = document.getElementById("quality-meta") as HTMLElement;
const sizeMetaEl = document.getElementById("size-meta") as HTMLElement;
const targetsHeading = document.getElementById("targets-heading") as HTMLElement;
const workspaceTargets = document.getElementById("workspace-targets") as HTMLElement;
const workspaceStatus = document.getElementById("workspace-status") as HTMLElement;
const pdfRangeInput = document.getElementById("pdf-range-input") as HTMLInputElement;
const exifToggle = document.getElementById("opt-exif") as HTMLInputElement;
const shiftToggle = document.getElementById("opt-shift") as HTMLInputElement;
const trayToggle = document.getElementById("opt-tray") as HTMLInputElement;
const clearHistoryBtn = document.getElementById("clear-history") as HTMLButtonElement;
const regFeedback = document.getElementById("reg-feedback") as HTMLElement;

const overlay = document.getElementById("overlay") as HTMLElement;
const qmMode = document.getElementById("qm-mode") as HTMLElement;
const qmFilename = document.getElementById("qm-filename") as HTMLElement;
const qmPresetSummary = document.getElementById("qm-preset-summary") as HTMLElement;
const qmTargets = document.getElementById("qm-targets") as HTMLElement;
const qmResultActions = document.getElementById("qm-result-actions") as HTMLElement;
const qmStatus = document.getElementById("qm-status") as HTMLElement;

const toastEl = document.getElementById("toast") as HTMLElement;
const toastMsg = document.getElementById("toast-msg") as HTMLElement;
const toastAction = document.getElementById("toast-action") as HTMLButtonElement;

async function initPlatform() {
  if (isTauri) {
    try {
      currentPlatform = await invoke<string>("get_platform");
    } catch {
      // User-Agent yedeği kalır
    }
  }
  document.documentElement.setAttribute("data-platform", currentPlatform);
  envBadge.textContent = isTauri ? currentPlatform.toUpperCase() : "WEB";
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sizeLabel(opt: SizeOption): string {
  return opt.labelKey ? t(opt.labelKey) : opt.fixedLabel || "";
}

function getRelevantSizePresets(): SizeOption[] {
  if (selectedFiles.length === 0) return ALL_SIZE_PRESETS.slice(0, 6);
  const maxFileKb = Math.max(...selectedFiles.map((f) => Math.ceil(f.size / 1024)));
  const filtered = ALL_SIZE_PRESETS.filter((s) => s.kb === null || s.kb < maxFileKb);
  return filtered.length > 0 ? filtered : [ALL_SIZE_PRESETS[0]];
}

// 8 Dil Seçici Kurulumu
function initLanguageSelectors() {
  const shortHtml = LANGUAGES.map(
    (l) => `<option value="${l.code}">${l.short}</option>`
  ).join("");
  const fullHtml = LANGUAGES.map(
    (l) => `<option value="${l.code}">${l.nativeName} (${l.short})</option>`
  ).join("");

  langSelect.innerHTML = shortHtml;
  settingsLangSelect.innerHTML = fullHtml;

  const active = getLang();
  langSelect.value = active;
  settingsLangSelect.value = active;

  const onLangChanged = (code: LangCode) => {
    setLang(code);
    langSelect.value = code;
    settingsLangSelect.value = code;
    renderPresets();
    renderSelectedWorkspace();
    renderHistory();
  };

  langSelect.addEventListener("change", () => onLangChanged(langSelect.value as LangCode));
  settingsLangSelect.addEventListener("change", () =>
    onLangChanged(settingsLangSelect.value as LangCode)
  );

  applyDocumentLanguage();
}

// Tema
const savedTheme = localStorage.getItem("shiftmorph-theme") || "dark";
document.documentElement.setAttribute("data-theme", savedTheme);

document.getElementById("theme-toggle")?.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("shiftmorph-theme", next);
});

// İlk Açılış Sihirbazı (Share Sheet modunda gösterme)
if (!isShareSheetOnly && !localStorage.getItem("shiftmorph-onboarded")) {
  onboardingCard.classList.remove("hidden");
}

function completeOnboarding(applySettings: boolean) {
  if (applySettings) {
    const obShift = (document.getElementById("onboard-shift") as HTMLInputElement).checked;
    const obExif = (document.getElementById("onboard-exif") as HTMLInputElement).checked;
    shiftToggle.checked = obShift;
    exifToggle.checked = obExif;
    if (isTauri && currentPlatform === "windows") {
      invoke<string>("set_windows_context_menu", { enabled: true, shiftOnly: obShift })
        .then((m: string) => (regFeedback.textContent = m))
        .catch(() => {});
    }
  }
  localStorage.setItem("shiftmorph-onboarded", "1");
  onboardingCard.classList.add("hidden");
  showToast(t("toastReady"));
}

document.getElementById("onboarding-done")?.addEventListener("click", () => completeOnboarding(true));
document.getElementById("onboarding-skip")?.addEventListener("click", () => completeOnboarding(false));

// Sekme geçişleri
document.querySelectorAll<HTMLButtonElement>(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tEl) => tEl.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    const tabId = btn.dataset.tab;
    if (tabId) {
      document.getElementById(`panel-${tabId}`)?.classList.add("active");
    }
  });
});

// Kalite & Dinamik Hedef Boyut Profilleri
function renderPresets() {
  const availableSizes = getRelevantSizePresets();
  if (!availableSizes.some((s) => s.id === selectedSize.id)) {
    selectedSize = availableSizes[0];
  }

  qualityMetaEl.textContent = `${selectedQuality.value}% · JPG & PDF için geçerli`;
  sizeMetaEl.textContent =
    availableSizes.length <= 1
      ? "Dosya zaten küçük (Orijinal boyut)"
      : `${t(selectedSize.hintKey)} (Sadece dosyadan küçük hedefler)`;

  qualityPresetsEl.innerHTML = QUALITY_PRESETS.map(
    (q) => `
      <button type="button" class="preset-btn ${q.id === selectedQuality.id ? "active" : ""}" data-qid="${q.id}">
        <span>${t(q.labelKey)}</span>
        <small>${q.value}%</small>
      </button>`
  ).join("");

  sizePresetsEl.innerHTML = availableSizes
    .map(
      (s) => `
      <button type="button" class="preset-btn ${s.id === selectedSize.id ? "active" : ""}" data-sid="${s.id}">
        <span>${sizeLabel(s)}</span>
      </button>`
    )
    .join("");

  qualityPresetsEl.querySelectorAll<HTMLButtonElement>("[data-qid]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = QUALITY_PRESETS.find((q) => q.id === btn.dataset.qid);
      if (found) {
        selectedQuality = found;
        renderPresets();
      }
    });
  });

  sizePresetsEl.querySelectorAll<HTMLButtonElement>("[data-sid]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = availableSizes.find((s) => s.id === btn.dataset.sid);
      if (found) {
        selectedSize = found;
        renderPresets();
      }
    });
  });
}

document.querySelectorAll<HTMLButtonElement>(".mini-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    if (chip.dataset.range) pdfRangeInput.value = chip.dataset.range;
  });
});

function showToast(message: string, actionLabel?: string, onAction?: () => void) {
  toastMsg.textContent = message;
  if (actionLabel && onAction) {
    toastAction.textContent = actionLabel;
    toastAction.classList.remove("hidden");
    toastAction.onclick = () => {
      onAction();
      toastEl.classList.add("hidden");
    };
  } else {
    toastAction.classList.add("hidden");
    toastAction.onclick = null;
  }

  toastEl.classList.remove("hidden");
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add("hidden"), 4500);
}

function detectCategory(fileName: string): FileCategory {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf") return "pdf";
  if (ext === "csv" || ext === "xlsx" || ext === "json") return "data";
  return "image";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function triggerBrowserDownload(url: string, fileName: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function revokePreviewUrls() {
  previewUrls.forEach((u) => URL.revokeObjectURL(u));
  previewUrls = [];
}

// ============================================================================
// KAYDETME / YER SEÇME / UYGULAMA İÇİNDEN AÇMA VE PAYLAŞMA (Otomatik İndirme YOK)
// ============================================================================
async function savePendingResult(result: PendingResult, usePicker: boolean) {
  if (androidBridge) {
    if (usePicker) {
      androidBridge.saveWithPicker(result.fileName, result.mimeType, result.dataBase64);
      return;
    }
    try {
      const raw = androidBridge.saveToDownloads(result.fileName, result.mimeType, result.dataBase64);
      const parsed: AndroidSaveResult = JSON.parse(raw);
      if (parsed.ok) {
        result.savedDisplayPath = parsed.displayPath;
        result.savedUri = parsed.uri;
        addSavedToHistory(result);
        renderResultStage();
        renderQuickMenuResultActions();
        showToast(`Kaydedildi: ${parsed.displayPath}`);
      } else {
        showToast(`Kaydetme hatası: ${parsed.error || "Bilinmeyen hata"}`);
      }
    } catch (e) {
      showToast(String(e));
    }
    return;
  }

  if (isTauri) {
    try {
      const res = await invoke<SaveDesktopResponse>("save_output_bytes_desktop", {
        fileName: result.fileName,
        dataBase64: result.dataBase64,
        customDir: null,
      });
      result.savedDisplayPath = res.saved_path;
      result.savedDesktopPath = res.saved_path;
      addSavedToHistory(result);
      renderResultStage();
      renderQuickMenuResultActions();
      showToast(`Kaydedildi: ${res.saved_path}`);
    } catch (e) {
      showToast(String(e));
    }
    return;
  }

  // Web önizleme yedeği
  if (result.previewBlobUrl) {
    triggerBrowserDownload(result.previewBlobUrl, result.fileName);
    showToast(`İndirildi: ${result.fileName}`);
  }
}

async function openSavedFile(result: PendingResult, revealFolder = false) {
  if (androidBridge && result.savedUri) {
    const ok = androidBridge.openUri(result.savedUri, result.mimeType);
    if (!ok) showToast("Bu dosya türünü açacak uygulama bulunamadı.");
    return;
  }
  if (isTauri && result.savedDesktopPath) {
    try {
      await invoke("open_path_desktop", { path: result.savedDesktopPath, revealFolder });
    } catch (e) {
      showToast(String(e));
    }
  }
}

function shareSavedFileAndroid(result: PendingResult) {
  if (androidBridge && result.savedUri) {
    androidBridge.shareUri(result.savedUri, result.mimeType);
  }
}

// Android SAF (Yer Seç) geri dönüş dinleyicisi
window.addEventListener("shiftmorph-save-result", (ev: Event) => {
  const detail = (ev as CustomEvent<AndroidSaveResult>).detail;
  if (!detail || detail.cancelled) return;
  if (detail.ok && latestResult) {
    latestResult.savedDisplayPath = detail.displayPath || latestResult.fileName;
    latestResult.savedUri = detail.uri;
    addSavedToHistory(latestResult);
    renderResultStage();
    renderQuickMenuResultActions();
    showToast(`Seçilen yere kaydedildi: ${latestResult.savedDisplayPath}`);
  } else if (detail.error) {
    showToast(`Kaydetme hatası: ${detail.error}`);
  }
});

function addSavedToHistory(res: PendingResult) {
  const notePart = res.note ? ` · ${res.note}` : "";
  historyEntries.unshift({
    from: res.fromLabel,
    to: res.fileName,
    ms: res.elapsedMs,
    sizeNote: `${formatBytes(res.outputBytes)}${notePart}`,
    savedDisplayPath: res.savedDisplayPath,
    savedUri: res.savedUri,
    savedMime: res.mimeType,
    diskPath: res.savedDesktopPath,
    downloadUrl: res.previewBlobUrl,
  });
  renderHistory();
}

function setConvertedPreview(fromLabel: string, res: ConvertBytesResponse) {
  const blob = base64ToBlob(res.data_base64, res.mime_type);
  const outUrl = URL.createObjectURL(blob);
  previewUrls.push(outUrl);

  let origUrl: string | undefined;
  if (selectedFiles[0]?.type.startsWith("image/")) {
    origUrl = URL.createObjectURL(selectedFiles[0]);
    previewUrls.push(origUrl);
  }

  latestResult = {
    fromLabel,
    fileName: res.file_name,
    mimeType: res.mime_type,
    dataBase64: res.data_base64,
    originalBytes: res.original_bytes,
    outputBytes: res.output_bytes,
    elapsedMs: res.elapsed_ms,
    note: res.note,
    previewBlobUrl: outUrl,
    originalPreviewUrl: origUrl,
  };

  renderResultStage();
  renderQuickMenuResultActions();
  showToast(`Hazır: ${res.file_name} — Önizleyip kaydet`);
}

function renderResultStage() {
  if (!latestResult) {
    resultStage.classList.add("hidden");
    resultStage.innerHTML = "";
    return;
  }

  const r = latestResult;
  const pct =
    r.originalBytes > 0
      ? Math.round(((r.outputBytes - r.originalBytes) / r.originalBytes) * 100)
      : 0;
  const diffSign = pct > 0 ? `+${pct}%` : `${pct}%`;

  let visualPreview = "";
  if (r.mimeType.startsWith("image/") && r.previewBlobUrl) {
    visualPreview = `
      <div class="result-compare-tabs">
        <button type="button" class="mini-chip active" id="cmp-after">Dönüştürülen (${formatBytes(r.outputBytes)})</button>
        ${r.originalPreviewUrl ? `<button type="button" class="mini-chip" id="cmp-before">Orijinal (${formatBytes(r.originalBytes)})</button>` : ""}
      </div>
      <div class="preview-img-wrap">
        <img id="result-preview-img" src="${r.previewBlobUrl}" alt="${escapeHtml(r.fileName)}" />
      </div>`;
  } else if (r.mimeType.startsWith("text/") || r.mimeType.includes("json")) {
    const decodedText = new TextDecoder("utf-8").decode(
      Uint8Array.from(atob(r.dataBase64), (c) => c.charCodeAt(0))
    );
    visualPreview = `<div class="preview-pdf-snippet">${escapeHtml(decodedText.slice(0, 1500))}</div>`;
  }

  const savedBanner = r.savedDisplayPath
    ? `<div class="result-saved-path">Konum: <strong>${escapeHtml(r.savedDisplayPath)}</strong></div>`
    : "";

  const isSaved = Boolean(r.savedUri || r.savedDesktopPath);

  resultStage.classList.remove("hidden");
  resultStage.innerHTML = `
    <div class="result-head">
      <div class="result-title">${escapeHtml(r.fileName)}</div>
      <div class="result-diff">${formatBytes(r.originalBytes)} &rarr; ${formatBytes(r.outputBytes)} (${diffSign}) · ${r.elapsedMs} ms</div>
    </div>
    ${visualPreview}
    ${savedBanner}
    <div class="result-actions">
      <button type="button" class="btn btn-primary btn-sm" id="res-save-btn">
        ${isSaved ? "Tekrar Kaydet" : "İndir / Kaydet"}
      </button>
      ${androidBridge ? `<button type="button" class="btn btn-secondary btn-sm" id="res-pick-btn">Yer Seç...</button>` : ""}
      ${isSaved ? `<button type="button" class="btn btn-secondary btn-sm" id="res-open-btn">Dosyayı Aç</button>` : ""}
      ${isSaved && androidBridge ? `<button type="button" class="btn btn-secondary btn-sm" id="res-share-btn">Paylaş</button>` : ""}
      ${isSaved && !androidBridge && isTauri ? `<button type="button" class="btn btn-secondary btn-sm" id="res-folder-btn">Klasörde Göster</button>` : ""}
    </div>
  `;

  document.getElementById("res-save-btn")?.addEventListener("click", () => savePendingResult(r, false));
  document.getElementById("res-pick-btn")?.addEventListener("click", () => savePendingResult(r, true));
  document.getElementById("res-open-btn")?.addEventListener("click", () => openSavedFile(r, false));
  document.getElementById("res-folder-btn")?.addEventListener("click", () => openSavedFile(r, true));
  document.getElementById("res-share-btn")?.addEventListener("click", () => shareSavedFileAndroid(r));

  const imgEl = document.getElementById("result-preview-img") as HTMLImageElement | null;
  document.getElementById("cmp-after")?.addEventListener("click", () => {
    if (imgEl && r.previewBlobUrl) imgEl.src = r.previewBlobUrl;
  });
  document.getElementById("cmp-before")?.addEventListener("click", () => {
    if (imgEl && r.originalPreviewUrl) imgEl.src = r.originalPreviewUrl;
  });
}

function renderQuickMenuResultActions() {
  if (!latestResult || overlay.classList.contains("hidden")) {
    qmResultActions.classList.add("hidden");
    qmResultActions.innerHTML = "";
    return;
  }
  const r = latestResult;
  const isSaved = Boolean(r.savedUri || r.savedDesktopPath);

  qmResultActions.classList.remove("hidden");
  qmResultActions.innerHTML = `
    <button type="button" class="btn btn-primary btn-sm" id="qm-save-btn">${isSaved ? "Tekrar Kaydet" : "Kaydet"}</button>
    ${androidBridge ? `<button type="button" class="btn btn-secondary btn-sm" id="qm-pick-btn">Yer Seç</button>` : ""}
    ${isSaved ? `<button type="button" class="btn btn-secondary btn-sm" id="qm-open-btn">Aç</button>` : ""}
    ${isSaved && androidBridge ? `<button type="button" class="btn btn-secondary btn-sm" id="qm-share-btn">Paylaş</button>` : ""}
    ${isShareSheetOnly ? `<button type="button" class="btn btn-ghost btn-sm" id="qm-full-btn">Tam Önizleme</button>` : ""}
  `;

  document.getElementById("qm-full-btn")?.addEventListener("click", () => {
    isShareSheetOnly = false;
    document.body.classList.remove("share-sheet-only");
    androidBridge?.exitShareMode();
    overlay.classList.add("hidden");
  });

  document.getElementById("qm-save-btn")?.addEventListener("click", () => savePendingResult(r, false));
  document.getElementById("qm-pick-btn")?.addEventListener("click", () => savePendingResult(r, true));
  document.getElementById("qm-open-btn")?.addEventListener("click", () => openSavedFile(r, false));
  document.getElementById("qm-share-btn")?.addEventListener("click", () => shareSavedFileAndroid(r));
}

// ============================================================================
// BÜYÜK ETKİLEŞİMLİ ÖNİZLEME (Görsel / PDF Sayfa Seçici / Tablo)
// ============================================================================
async function renderLargePreview(file: File, category: FileCategory) {
  previewStage.classList.remove("hidden");
  pdfPageGrid.classList.add("hidden");
  pdfPageGrid.innerHTML = "";

  if (category === "image") {
    const url = URL.createObjectURL(file);
    previewUrls.push(url);
    previewStage.innerHTML = `
      <div class="preview-stage-head">
        <span>Görsel Önizleme · ${escapeHtml(file.name)}</span>
        <span id="preview-dims">${formatBytes(file.size)}</span>
      </div>
      <div class="preview-img-wrap">
        <img id="stage-main-img" src="${url}" alt="${escapeHtml(file.name)}" />
      </div>`;
    const img = document.getElementById("stage-main-img") as HTMLImageElement | null;
    if (img) {
      img.onload = () => {
        const dimsEl = document.getElementById("preview-dims");
        if (dimsEl) dimsEl.textContent = `${img.naturalWidth} × ${img.naturalHeight} px · ${formatBytes(file.size)}`;
      };
    }
    return;
  }

  if (category === "pdf") {
    previewStage.innerHTML = `
      <div class="preview-stage-head">
        <span>PDF Önizleme · ${escapeHtml(file.name)}</span>
        <span>Analiz ediliyor...</span>
      </div>`;
    if (!isTauri) return;
    try {
      const b64 = arrayBufferToBase64(await file.arrayBuffer());
      const info = await invoke<PdfInfoResponse>("pdf_info_bytes_cmd", { dataBase64: b64 });
      const scanBadge = info.likely_scanned ? "Taranmış / Görsel PDF" : "Metin Katmanlı PDF";
      previewStage.innerHTML = `
        <div class="preview-stage-head">
          <span>${info.page_count} Sayfa · ${scanBadge}</span>
          <span>${formatBytes(file.size)}</span>
        </div>
        <div class="preview-pdf-snippet">${
          info.text_snippet
            ? escapeHtml(info.text_snippet)
            : "Bu PDF taranmış görsel tabanlı görünüyor (metin katmanı yok). Sayfa bölme ve metadata temizleme yine de çalışır."
        }</div>`;

      // Gerçek sayfa sayısına göre tıklanabilir sayfa çipleri üret
      if (info.page_count > 0) {
        selectedPdfPages = new Set<number>([1]);
        pdfRangeInput.value = "1";
        const limit = Math.min(info.page_count, 60);
        pdfPageGrid.classList.remove("hidden");
        pdfPageGrid.innerHTML = Array.from({ length: limit }, (_, i) => {
          const p = i + 1;
          return `<button type="button" class="pdf-page-chip ${p === 1 ? "selected" : ""}" data-page="${p}">${p}</button>`;
        }).join("");

        pdfPageGrid.querySelectorAll<HTMLButtonElement>(".pdf-page-chip").forEach((chip) => {
          chip.addEventListener("click", () => {
            const p = Number(chip.dataset.page);
            if (selectedPdfPages.has(p)) {
              if (selectedPdfPages.size > 1) selectedPdfPages.delete(p);
            } else {
              selectedPdfPages.add(p);
            }
            chip.classList.toggle("selected", selectedPdfPages.has(p));
            pdfRangeInput.value = Array.from(selectedPdfPages)
              .sort((a, b) => a - b)
              .join(", ");
          });
        });
      }
    } catch (e) {
      previewStage.innerHTML = `<div class="preview-pdf-snippet">PDF okunamadı: ${escapeHtml(String(e))}</div>`;
    }
    return;
  }

  if (category === "data") {
    previewStage.innerHTML = `
      <div class="preview-stage-head">
        <span>Tablo Önizleme · ${escapeHtml(file.name)}</span>
        <span>Yükleniyor...</span>
      </div>`;
    if (!isTauri) return;
    try {
      const b64 = arrayBufferToBase64(await file.arrayBuffer());
      const res = await invoke<DataPreviewResponse>("preview_data_bytes_cmd", {
        fileName: file.name,
        dataBase64: b64,
      });
      const headerRow = res.rows[0] || [];
      const bodyRows = res.rows.slice(1);
      const thead = headerRow.map((c) => `<th>${escapeHtml(c)}</th>`).join("");
      const tbody = bodyRows
        .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`)
        .join("");
      previewStage.innerHTML = `
        <div class="preview-stage-head">
          <span>Tablo Önizleme (İlk ${res.rows.length} / ${res.total_rows} satır)</span>
          <span>${formatBytes(file.size)}</span>
        </div>
        <div class="preview-table-wrap">
          <table class="preview-table">
            <thead><tr>${thead}</tr></thead>
            <tbody>${tbody}</tbody>
          </table>
        </div>`;
    } catch (e) {
      previewStage.innerHTML = `<div class="preview-pdf-snippet">Tablo okunamadı: ${escapeHtml(String(e))}</div>`;
    }
  }
}

function setWorkspaceBusy(busy: boolean, statusText: string) {
  workspaceStatus.textContent = statusText;
  progressRail.classList.toggle("hidden", !busy);
  workspaceTargets
    .querySelectorAll<HTMLButtonElement>("button")
    .forEach((b) => (b.disabled = busy));
}

function renderSelectedWorkspace() {
  revokePreviewUrls();
  latestResult = null;
  renderResultStage();

  if (selectedFiles.length === 0) {
    workspaceCard.classList.add("hidden");
    previewStage.classList.add("hidden");
    return;
  }

  workspaceCard.classList.remove("hidden");
  renderPresets();

  const primaryFile = selectedFiles[0];
  const primaryCategory = detectCategory(primaryFile.name);
  categoryPill.textContent =
    primaryCategory === "pdf"
      ? t("catPdf")
      : primaryCategory === "data"
      ? t("catData")
      : t("catImage");

  selectedTitle.textContent =
    selectedFiles.length === 1
      ? t("selectedSingle")
      : `${t("selectedMulti")} (${selectedFiles.length})`;

  selectedList.innerHTML = selectedFiles
    .map((f, idx) => {
      const ext = (f.name.split(".").pop() || "FILE").toUpperCase();
      return `
        <li>
          <div class="selected-info">
            <span class="ext-tag">${escapeHtml(ext)}</span>
            <span class="file-name">${escapeHtml(f.name)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="selected-size">${formatBytes(f.size)}</span>
            <button class="text-btn danger remove-file-btn" data-idx="${idx}">${t("btnRemove")}</button>
          </div>
        </li>`;
    })
    .join("");

  selectedList.querySelectorAll<HTMLButtonElement>(".remove-file-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedFiles.splice(Number(btn.dataset.idx), 1);
      renderSelectedWorkspace();
    });
  });

  renderLargePreview(primaryFile, primaryCategory);

  imageControls.classList.toggle("hidden", primaryCategory !== "image");
  pdfControls.classList.toggle("hidden", primaryCategory !== "pdf");

  workspaceTargets.innerHTML = "";
  workspaceStatus.textContent = "İşlem seç (önce önizleme açılır, otomatik inmez)";

  if (primaryCategory === "pdf") {
    targetsHeading.textContent = t("pdfToolsHeading");
    if (selectedFiles.length > 1) {
      const mergePdfBtn = document.createElement("button");
      mergePdfBtn.className = "format-action primary-merge";
      mergePdfBtn.textContent = `${t("actionMergePdf")} (${selectedFiles.length})`;
      mergePdfBtn.addEventListener("click", () => runPdfMerge());
      workspaceTargets.appendChild(mergePdfBtn);
    }
    const actions: Array<{ label: string; fn: () => Promise<void> }> = [
      { label: t("actionPdfSplit"), fn: () => runPdfSplit() },
      { label: t("actionPdfText"), fn: () => runPdfText() },
      { label: t("actionPdfClean"), fn: () => runPdfClean() },
    ];
    actions.forEach(({ label, fn }) => {
      const btn = document.createElement("button");
      btn.className = "format-action";
      btn.style.textTransform = "none";
      btn.textContent = label;
      btn.addEventListener("click", () => fn());
      workspaceTargets.appendChild(btn);
    });
    return;
  }

  if (primaryCategory === "data") {
    targetsHeading.textContent = t("dataToolsHeading");
    const firstExt = primaryFile.name.split(".").pop()?.toLowerCase() || "";
    const targets = ["xlsx", "csv", "json"].filter((item) => item !== firstExt);
    targets.forEach((ext) => {
      const btn = document.createElement("button");
      btn.className = "format-action";
      btn.textContent = `.${ext}`;
      btn.addEventListener("click", () => runDataBatchConvert(ext));
      workspaceTargets.appendChild(btn);
    });
    return;
  }

  targetsHeading.textContent = t("targetFormatHeading");
  if (selectedFiles.length > 1) {
    const mergeBtn = document.createElement("button");
    mergeBtn.className = "format-action primary-merge";
    mergeBtn.textContent = `${t("actionMergePdf")} (${selectedFiles.length})`;
    mergeBtn.addEventListener("click", () => runMergeImagesToPdf());
    workspaceTargets.appendChild(mergeBtn);
  }

  ["jpg", "png", "webp", "pdf", "ico", "bmp"].forEach((ext) => {
    const btn = document.createElement("button");
    btn.className = "format-action";
    btn.textContent = `.${ext}`;
    btn.addEventListener("click", () => runImageBatchConvert(ext));
    workspaceTargets.appendChild(btn);
  });
}

// Dönüşüm Komutları (Hepsi önce Önizleme açar; kullanıcı Kaydet'e basınca kaydeder)
async function runDataBatchConvert(targetExt: string) {
  if (!isTauri) {
    showToast(t("toastTauriOnly"));
    return;
  }
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    for (const file of selectedFiles) {
      const b64 = arrayBufferToBase64(await file.arrayBuffer());
      const res = await invoke<ConvertBytesResponse>("convert_data_bytes_cmd", {
        fileName: file.name,
        dataBase64: b64,
        targetExt,
      });
      setConvertedPreview(file.name, res);
    }
    setWorkspaceBusy(false, `${t("statusDone")} (${selectedFiles.length})`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

async function runPdfMerge() {
  if (!isTauri) {
    showToast(t("toastTauriOnly"));
    return;
  }
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    const encoded: string[] = [];
    for (const file of selectedFiles) {
      encoded.push(arrayBufferToBase64(await file.arrayBuffer()));
    }
    const res = await invoke<ConvertBytesResponse>("pdf_merge_bytes_cmd", {
      filesBase64: encoded,
      outputName: `shiftmorph_${selectedFiles.length}_pdf.pdf`,
      stripMetadata: exifToggle.checked,
    });
    setConvertedPreview(`${selectedFiles.length} PDF`, res);
    setWorkspaceBusy(false, `${t("statusDone")} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

async function runPdfSplit() {
  if (!isTauri) {
    showToast(t("toastTauriOnly"));
    return;
  }
  const range = pdfRangeInput.value.trim() || "1";
  const file = selectedFiles[0];
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    const b64 = arrayBufferToBase64(await file.arrayBuffer());
    const res = await invoke<ConvertBytesResponse>("pdf_split_bytes_cmd", {
      fileName: file.name,
      dataBase64: b64,
      pageRange: range,
      stripMetadata: exifToggle.checked,
    });
    setConvertedPreview(file.name, res);
    setWorkspaceBusy(false, `${t("statusDone")} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

async function runPdfText() {
  if (!isTauri) {
    showToast(t("toastTauriOnly"));
    return;
  }
  const file = selectedFiles[0];
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    const b64 = arrayBufferToBase64(await file.arrayBuffer());
    const res = await invoke<ConvertBytesResponse>("pdf_extract_text_bytes_cmd", {
      fileName: file.name,
      dataBase64: b64,
    });
    setConvertedPreview(file.name, res);
    setWorkspaceBusy(false, res.note || `${t("statusDone")} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

async function runPdfClean() {
  if (!isTauri) {
    showToast(t("toastTauriOnly"));
    return;
  }
  const file = selectedFiles[0];
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    const b64 = arrayBufferToBase64(await file.arrayBuffer());
    const res = await invoke<ConvertBytesResponse>("pdf_clean_metadata_bytes_cmd", {
      fileName: file.name,
      dataBase64: b64,
    });
    setConvertedPreview(file.name, res);
    setWorkspaceBusy(false, `${t("statusDone")} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

async function runMergeImagesToPdf() {
  if (!isTauri) {
    showToast(t("toastTauriOnly"));
    return;
  }
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    const encoded: string[] = [];
    for (const file of selectedFiles) {
      encoded.push(arrayBufferToBase64(await file.arrayBuffer()));
    }
    const res = await invoke<ConvertBytesResponse>("merge_images_to_pdf_cmd", {
      filesBase64: encoded,
      outputName: `shiftmorph_${selectedFiles.length}_pages.pdf`,
      quality: selectedQuality.value,
      maxKb: selectedSize.kb,
    });
    setConvertedPreview(`${selectedFiles.length} IMG`, res);
    setWorkspaceBusy(false, `${t("statusDone")} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

async function runImageBatchConvert(targetExt: string) {
  if (!isTauri) {
    showToast(t("toastTauriOnly"));
    return;
  }
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    for (const file of selectedFiles) {
      const b64 = arrayBufferToBase64(await file.arrayBuffer());
      const res = await invoke<ConvertBytesResponse>("convert_image_bytes_cmd", {
        fileName: file.name,
        dataBase64: b64,
        targetExt,
        quality: selectedQuality.value,
        maxKb: selectedSize.kb,
      });
      setConvertedPreview(file.name, res);
    }
    setWorkspaceBusy(false, `${t("statusDone")} (${selectedFiles.length})`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

function renderHistory() {
  const recentEl = document.getElementById("recent-list") as HTMLElement;
  const historyEl = document.getElementById("history-list") as HTMLElement;

  if (historyEntries.length === 0) {
    clearHistoryBtn.classList.add("hidden");
    recentEl.innerHTML = `<li class="log-empty">${t("recentEmpty")}</li>`;
    historyEl.innerHTML = `<li class="log-empty">${t("historyEmpty")}</li>`;
    return;
  }

  clearHistoryBtn.classList.remove("hidden");
  const html = historyEntries
    .slice(0, 15)
    .map(
      (item, idx) => `
      <li>
        <span class="log-path">${escapeHtml(item.from)} &rarr; <strong>${escapeHtml(item.to)}</strong>${
          item.savedDisplayPath ? `<br/><small>${escapeHtml(item.savedDisplayPath)}</small>` : ""
        }</span>
        <span class="log-meta">
          <span>${escapeHtml(item.sizeNote)} · ${item.ms} ms</span>
          ${item.savedUri || item.diskPath ? `<button class="mini-btn open-saved" data-idx="${idx}">Aç</button>` : ""}
          ${item.savedUri && androidBridge ? `<button class="mini-btn share-saved" data-idx="${idx}">Paylaş</button>` : ""}
        </span>
      </li>`
    )
    .join("");

  recentEl.innerHTML = html;
  historyEl.innerHTML = html;

  document.querySelectorAll<HTMLButtonElement>(".open-saved").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const entry = historyEntries[Number(btn.dataset.idx)];
      if (!entry) return;
      if (androidBridge && entry.savedUri) {
        androidBridge.openUri(entry.savedUri, entry.savedMime || "*/*");
      } else if (isTauri && entry.diskPath) {
        await invoke("open_path_desktop", { path: entry.diskPath, revealFolder: false }).catch(() => {});
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>(".share-saved").forEach((btn) => {
    btn.addEventListener("click", () => {
      const entry = historyEntries[Number(btn.dataset.idx)];
      if (androidBridge && entry?.savedUri) {
        androidBridge.shareUri(entry.savedUri, entry.savedMime || "*/*");
      }
    });
  });
}

// Dosya Seçme, Sürükle-Bırak ve Pano
document.getElementById("pick-file-btn")?.addEventListener("click", () => fileInput.click());
document.getElementById("add-more-btn")?.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
  if (fileInput.files && fileInput.files.length > 0) {
    selectedFiles = [...selectedFiles, ...Array.from(fileInput.files)];
    fileInput.value = "";
    renderSelectedWorkspace();
  }
});

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("drag-over");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("drag-over");
  if (e.dataTransfer?.files?.length) {
    selectedFiles = [...selectedFiles, ...Array.from(e.dataTransfer.files)];
    renderSelectedWorkspace();
  }
});

function handleClipboardItems(data: DataTransfer | null) {
  if (!data) return;
  const added: File[] = [];

  for (const item of Array.from(data.items)) {
    if (item.kind === "file") {
      const file = item.getAsFile();
      if (file) {
        const named =
          file.name && file.name !== "image.png"
            ? file
            : new File([file], `clipboard_${Date.now().toString().slice(-4)}.png`, { type: file.type });
        added.push(named);
      }
    }
  }

  if (added.length > 0) {
    selectedFiles = [...selectedFiles, ...added];
    renderSelectedWorkspace();
    showToast(t("toastClipboardImg"));
    return;
  }

  const text = data.getData("text/plain")?.trim();
  if (text && (text.includes("\t") || text.includes(";") || text.includes(","))) {
    const csvFile = new File([text], `clipboard_${Date.now().toString().slice(-4)}.csv`, {
      type: "text/csv",
    });
    selectedFiles = [...selectedFiles, csvFile];
    renderSelectedWorkspace();
    showToast(t("toastClipboardTbl"));
  }
}

window.addEventListener("paste", (e: ClipboardEvent) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  handleClipboardItems(e.clipboardData);
});

document.getElementById("paste-btn")?.addEventListener("click", async () => {
  try {
    if (navigator.clipboard && "read" in navigator.clipboard) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((tp) => tp.startsWith("image/"));
        if (imgType) {
          const blob = await item.getType(imgType);
          const ext = imgType.split("/")[1] || "png";
          const file = new File([blob], `clipboard_${Date.now().toString().slice(-4)}.${ext}`, {
            type: imgType,
          });
          selectedFiles = [...selectedFiles, file];
          renderSelectedWorkspace();
          showToast(t("toastClipboardImg"));
          return;
        }
      }
    }
    if (navigator.clipboard?.readText) {
      const txt = (await navigator.clipboard.readText()).trim();
      if (txt) {
        const file = new File([txt], `clipboard_${Date.now().toString().slice(-4)}.csv`, {
          type: "text/csv",
        });
        selectedFiles = [...selectedFiles, file];
        renderSelectedWorkspace();
        showToast(t("toastClipboardTbl"));
        return;
      }
    }
    showToast(t("toastClipboardEmpty"));
  } catch {
    showToast(t("toastClipboardEmpty"));
  }
});

document.getElementById("clear-selected")?.addEventListener("click", () => {
  selectedFiles = [];
  renderSelectedWorkspace();
});

clearHistoryBtn.addEventListener("click", () => {
  historyEntries.length = 0;
  renderHistory();
});

// Akıllı Yüzer Menü & Şeffaf Android Alt Paneli
function closeQuickMenu() {
  overlay.classList.add("hidden");
  qmResultActions.classList.add("hidden");
  activeTargets = [];
  if (isShareSheetOnly && androidBridge) {
    isShareSheetOnly = false;
    document.body.classList.remove("share-sheet-only");
    androidBridge.finishShare();
  }
}

async function openQuickMenu(mode: "windows" | "android", fileLabel?: string) {
  const activeName =
    fileLabel ||
    (launchDiskPath ? launchDiskPath.split(/[\\/]/).pop() || launchDiskPath : null) ||
    selectedFiles[0]?.name;

  if (!activeName) return;

  overlay.classList.remove("hidden", "bottom-sheet");
  qmResultActions.classList.add("hidden");
  qmResultActions.innerHTML = "";

  if (mode === "android") {
    overlay.classList.add("bottom-sheet");
    qmMode.textContent = t("qmAndroidMode");
  } else {
    qmMode.textContent = launchDiskPath ? t("qmWinLive") : t("qmWinMode");
  }

  qmFilename.textContent =
    selectedFiles.length > 1
      ? `${activeName} (+${selectedFiles.length - 1})`
      : activeName;
  qmPresetSummary.innerHTML = `
    <span>${t(selectedQuality.labelKey)} (${selectedQuality.value}%)</span>
    <span>·</span>
    <span>${sizeLabel(selectedSize)}</span>
    <span>·</span>
    <span>${exifToggle.checked ? "EXIF-0" : "EXIF"}</span>
  `;
  qmStatus.textContent = t("qmChooseTarget");
  qmStatus.classList.remove("done");
  qmTargets.innerHTML = "";

  const cat = detectCategory(activeName);
  let targets =
    cat === "data"
      ? ["xlsx", "csv", "json"]
      : cat === "pdf"
      ? ["txt", "clean-meta", "split"]
      : ["jpg", "png", "webp", "pdf", "ico", "bmp"];

  if (isTauri) {
    try {
      targets = await invoke<string[]>("get_supported_targets", { fileName: activeName });
    } catch {
      // Yedek liste
    }
  }

  const currentExt = activeName.split(".").pop()?.toLowerCase();
  activeTargets = targets.filter((item) => item !== currentExt);

  activeTargets.forEach((target, idx) => {
    const btn = document.createElement("button");
    btn.className = "target-btn";
    const label = target === "clean-meta" ? "meta-0" : target === "split" ? "split" : `.${target}`;
    btn.innerHTML = `<span>${label}</span><span class="target-idx desktop-only">${idx + 1}</span>`;
    btn.addEventListener("click", () => runQuickMenuAction(activeName, target));
    qmTargets.appendChild(btn);
  });
}

async function runQuickMenuAction(activeName: string, target: string) {
  if (isTauri && launchDiskPath) {
    qmStatus.textContent = t("statusConverting");
    try {
      const res = await invoke<ConvertFileResponse>("convert_image_file", {
        inputPath: launchDiskPath,
        targetExt: target,
        quality: selectedQuality.value,
        maxKb: selectedSize.kb,
      });
      qmStatus.textContent = `${res.file_name} (${res.elapsed_ms} ms)`;
      qmStatus.classList.add("done");
      historyEntries.unshift({
        from: activeName,
        to: res.file_name,
        ms: res.elapsed_ms,
        sizeNote: "Local",
        savedDisplayPath: res.output_path,
        diskPath: res.output_path,
      });
      renderHistory();
      showToast(`${res.file_name}`, "Aç", () => {
        invoke("open_path_desktop", { path: res.output_path, revealFolder: false }).catch(() => {});
      });
    } catch (err) {
      qmStatus.textContent = String(err);
    }
    return;
  }

  if (selectedFiles.length > 0) {
    qmStatus.textContent = t("statusConverting");
    const cat = detectCategory(selectedFiles[0].name);
    if (cat === "data") await runDataBatchConvert(target);
    else if (cat === "pdf") {
      if (target === "txt") await runPdfText();
      else if (target === "clean-meta") await runPdfClean();
      else await runPdfSplit();
    } else if (selectedFiles.length > 1 && target === "pdf") {
      await runMergeImagesToPdf();
    } else {
      await runImageBatchConvert(target);
    }

    if (latestResult) {
      qmStatus.textContent = `Hazır: ${latestResult.fileName} (${formatBytes(latestResult.outputBytes)})`;
      qmStatus.classList.add("done");
      renderQuickMenuResultActions();
    }
    return;
  }

  closeQuickMenu();
}

// GERÇEK ANDROID PAYLAŞ (SHARE) ALICISI: Dosyayı önbellekten Rust ile okur ve doğrudan Alt Panel'de açar
async function consumeAndroidSharedFiles() {
  if (!androidBridge) return;
  try {
    const raw = androidBridge.consumePendingShares();
    const list: SharedAndroidFileRef[] = JSON.parse(raw || "[]");
    if (!list || list.length === 0) return;

    const incoming: File[] = [];
    for (const item of list) {
      const b64 = await invoke<string>("read_cached_share_file", { path: item.path });
      const blob = base64ToBlob(b64, item.mime || "application/octet-stream");
      incoming.push(new File([blob], item.name || "shared_file", { type: blob.type }));
    }

    if (incoming.length > 0) {
      selectedFiles = incoming;
      isShareSheetOnly = Boolean(androidBridge.isShareMode?.());
      document.body.classList.toggle("share-sheet-only", isShareSheetOnly);
      renderSelectedWorkspace();
      await openQuickMenu("android", incoming[0].name);
    }
  } catch (err) {
    showToast(`Paylaşılan dosya alınamadı: ${String(err)}`);
  }
}

window.addEventListener("shiftmorph-share", () => {
  consumeAndroidSharedFiles();
});

document.getElementById("qm-close")?.addEventListener("click", closeQuickMenu);
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeQuickMenu();
});

window.addEventListener("keydown", (e) => {
  if (overlay.classList.contains("hidden")) return;
  if (e.key === "Escape") {
    closeQuickMenu();
    return;
  }
  const num = Number(e.key);
  if (num >= 1 && num <= activeTargets.length) {
    runQuickMenuAction(qmFilename.textContent || "file", activeTargets[num - 1]);
  }
});

// Ayarlar -> Windows HKCU Sağ Tık ve Sistem Tepsisi
shiftToggle.addEventListener("change", async () => {
  if (!isTauri || currentPlatform !== "windows") return;
  try {
    const msg = await invoke<string>("set_windows_context_menu", {
      enabled: true,
      shiftOnly: shiftToggle.checked,
    });
    regFeedback.textContent = msg;
    showToast(msg);
  } catch (err) {
    regFeedback.textContent = String(err);
  }
});

trayToggle.addEventListener("change", async () => {
  if (!isTauri || currentPlatform !== "windows") return;
  await invoke("set_tray_hide_mode", { enabled: trayToggle.checked }).catch(() => {});
});

// Başlatma sırası
initPlatform();
initLanguageSelectors();
renderPresets();
renderHistory();
consumeAndroidSharedFiles();

if (isTauri && !isShareSheetOnly) {
  invoke<string | null>("get_launch_file")
    .then((path: string | null) => {
      if (path) {
        launchDiskPath = path;
        openQuickMenu("windows");
      }
    })
    .catch(() => {});
}
