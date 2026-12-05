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

interface HistoryEntry {
  from: string;
  to: string;
  ms: number;
  sizeNote: string;
  downloadUrl?: string;
  diskPath?: string;
}

interface SharedAndroidFile {
  name: string;
  mime: string;
  base64: string;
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
    __SHIFTMORPH_PENDING_SHARE__?: SharedAndroidFile[];
  }
}

type FileCategory = "image" | "data" | "pdf";

const QUALITY_PRESETS: QualityOption[] = [
  { id: "archive", labelKey: "qArchive", hintKey: "qArchiveHint", value: 95 },
  { id: "balanced", labelKey: "qBalanced", hintKey: "qBalancedHint", value: 85 },
  { id: "web", labelKey: "qWeb", hintKey: "qWebHint", value: 75 },
  { id: "compact", labelKey: "qCompact", hintKey: "qCompactHint", value: 60 },
];

const SIZE_PRESETS: SizeOption[] = [
  { id: "original", labelKey: "sOriginal", hintKey: "sOriginalHint", kb: null },
  { id: "kb200", fixedLabel: "200 KB", hintKey: "sKb200Hint", kb: 200 },
  { id: "kb500", fixedLabel: "500 KB", hintKey: "sKb500Hint", kb: 500 },
  { id: "mb1", fixedLabel: "1 MB", hintKey: "sMb1Hint", kb: 1024 },
  { id: "mb2", fixedLabel: "2 MB", hintKey: "sMb2Hint", kb: 2048 },
  { id: "mb5", fixedLabel: "5 MB", hintKey: "sMb5Hint", kb: 5120 },
];

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let selectedFiles: File[] = [];
let previewUrls: string[] = [];
let launchDiskPath: string | null = null;
let activeTargets: string[] = [];
let selectedQuality: QualityOption = QUALITY_PRESETS[1];
let selectedSize: SizeOption = SIZE_PRESETS[0];
let toastTimer: number | null = null;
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
const imageControls = document.getElementById("image-controls") as HTMLElement;
const pdfControls = document.getElementById("pdf-controls") as HTMLElement;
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
const qmStatus = document.getElementById("qm-status") as HTMLElement;

const toastEl = document.getElementById("toast") as HTMLElement;
const toastMsg = document.getElementById("toast-msg") as HTMLElement;
const toastAction = document.getElementById("toast-action") as HTMLButtonElement;

envBadge.textContent = isTauri ? "RUST CORE" : "PREVIEW";

function sizeLabel(opt: SizeOption): string {
  return opt.labelKey ? t(opt.labelKey) : opt.fixedLabel || "";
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

// Tema (Karbon Koyu / Arşiv Kağıdı Açık)
const savedTheme = localStorage.getItem("shiftmorph-theme") || "dark";
document.documentElement.setAttribute("data-theme", savedTheme);

document.getElementById("theme-toggle")?.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("shiftmorph-theme", next);
});

// İlk Açılış Sihirbazı
if (!localStorage.getItem("shiftmorph-onboarded")) {
  onboardingCard.classList.remove("hidden");
}

function completeOnboarding(applySettings: boolean) {
  if (applySettings) {
    const obShift = (document.getElementById("onboard-shift") as HTMLInputElement).checked;
    const obExif = (document.getElementById("onboard-exif") as HTMLInputElement).checked;
    shiftToggle.checked = obShift;
    exifToggle.checked = obExif;
    if (isTauri) {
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

// Kalite & Hedef Boyut Profilleri
function renderPresets() {
  qualityMetaEl.textContent = `${selectedQuality.value}% · ${t(selectedQuality.hintKey)}`;
  sizeMetaEl.textContent = t(selectedSize.hintKey);

  qualityPresetsEl.innerHTML = QUALITY_PRESETS.map(
    (q) => `
      <button type="button" class="preset-btn ${q.id === selectedQuality.id ? "active" : ""}" data-qid="${q.id}">
        <span>${t(q.labelKey)}</span>
        <small>${q.value}%</small>
      </button>`
  ).join("");

  sizePresetsEl.innerHTML = SIZE_PRESETS.map(
    (s) => `
      <button type="button" class="preset-btn ${s.id === selectedSize.id ? "active" : ""}" data-sid="${s.id}">
        <span>${sizeLabel(s)}</span>
      </button>`
  ).join("");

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
      const found = SIZE_PRESETS.find((s) => s.id === btn.dataset.sid);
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
  toastTimer = window.setTimeout(() => toastEl.classList.add("hidden"), 4200);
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

function triggerDownload(url: string, fileName: string) {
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

function pushResultToHistory(fromLabel: string, res: ConvertBytesResponse) {
  const blob = base64ToBlob(res.data_base64, res.mime_type);
  const url = URL.createObjectURL(blob);
  triggerDownload(url, res.file_name);

  const notePart = res.note ? ` · ${res.note}` : "";
  historyEntries.unshift({
    from: fromLabel,
    to: res.file_name,
    ms: res.elapsed_ms,
    sizeNote: `${formatBytes(res.output_bytes)}${notePart}`,
    downloadUrl: url,
  });
  renderHistory();
  showToast(`${res.file_name} (${res.elapsed_ms} ms)`, t("btnDownloadAgain"), () =>
    triggerDownload(url, res.file_name)
  );
}

async function convertInBrowserFallback(
  file: File,
  targetExt: string,
  quality: number
): Promise<{ blob: Blob; outName: string; ms: number }> {
  const start = performance.now();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = targetExt === "ico" ? Math.min(bitmap.width, 256) : bitmap.width;
  canvas.height = targetExt === "ico" ? Math.min(bitmap.height, 256) : bitmap.height;
  const ctx = canvas.getContext("2d")!;

  if (targetExt === "jpg" || targetExt === "jpeg" || targetExt === "bmp") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  const mime =
    targetExt === "jpg" || targetExt === "jpeg"
      ? "image/jpeg"
      : targetExt === "webp"
      ? "image/webp"
      : "image/png";

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Image encode error"))),
      mime,
      quality / 100
    );
  });

  const stem = file.name.replace(/\.[^.]+$/, "");
  return {
    blob,
    outName: `${stem}.${targetExt}`,
    ms: Math.max(1, Math.round(performance.now() - start)),
  };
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

  if (selectedFiles.length === 0) {
    workspaceCard.classList.add("hidden");
    return;
  }

  workspaceCard.classList.remove("hidden");
  const primaryCategory = detectCategory(selectedFiles[0].name);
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
      let thumbHtml = `<span class="ext-tag">${ext}</span>`;
      if (f.type.startsWith("image/")) {
        const url = URL.createObjectURL(f);
        previewUrls.push(url);
        thumbHtml = `<img class="file-thumb" src="${url}" alt="" />`;
      }
      return `
        <li>
          <div class="selected-info">
            ${thumbHtml}
            <span class="file-name">${f.name}</span>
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

  imageControls.classList.toggle("hidden", primaryCategory !== "image");
  pdfControls.classList.toggle("hidden", primaryCategory !== "pdf");

  workspaceTargets.innerHTML = "";
  workspaceStatus.textContent = t("statusReadyClick");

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
    const firstExt = selectedFiles[0].name.split(".").pop()?.toLowerCase() || "";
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

  ["png", "jpg", "webp", "pdf", "ico", "bmp"].forEach((ext) => {
    const btn = document.createElement("button");
    btn.className = "format-action";
    btn.textContent = `.${ext}`;
    btn.addEventListener("click", () => runImageBatchConvert(ext));
    workspaceTargets.appendChild(btn);
  });
}

// Dönüşüm Komutları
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
      pushResultToHistory(file.name, res);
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
    pushResultToHistory(`${selectedFiles.length} PDF`, res);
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
    pushResultToHistory(file.name, res);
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
    pushResultToHistory(file.name, res);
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
    pushResultToHistory(file.name, res);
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
    pushResultToHistory(`${selectedFiles.length} IMG`, res);
    setWorkspaceBusy(false, `${t("statusDone")} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, String(err));
  }
}

async function runImageBatchConvert(targetExt: string) {
  setWorkspaceBusy(true, t("statusConverting"));
  try {
    for (const file of selectedFiles) {
      if (isTauri) {
        const b64 = arrayBufferToBase64(await file.arrayBuffer());
        const res = await invoke<ConvertBytesResponse>("convert_image_bytes_cmd", {
          fileName: file.name,
          dataBase64: b64,
          targetExt,
          quality: selectedQuality.value,
          maxKb: selectedSize.kb,
        });
        pushResultToHistory(file.name, res);
      } else {
        if (targetExt === "pdf") {
          setWorkspaceBusy(false, t("toastTauriOnly"));
          return;
        }
        const res = await convertInBrowserFallback(file, targetExt, selectedQuality.value);
        const url = URL.createObjectURL(res.blob);
        triggerDownload(url, res.outName);
        historyEntries.unshift({
          from: file.name,
          to: res.outName,
          ms: res.ms,
          sizeNote: formatBytes(res.blob.size),
          downloadUrl: url,
        });
        renderHistory();
        showToast(`${res.outName} (${res.ms} ms)`);
      }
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
        <span class="log-path">${item.from} &rarr; <strong>${item.to}</strong></span>
        <span class="log-meta">
          <span>${item.sizeNote} · ${item.ms} ms</span>
          ${item.downloadUrl ? `<button class="mini-btn dl-again" data-idx="${idx}">${t("btnDownload")}</button>` : ""}
          ${item.diskPath ? `<button class="mini-btn undo-disk" data-idx="${idx}">${t("btnUndo")}</button>` : ""}
        </span>
      </li>`
    )
    .join("");

  recentEl.innerHTML = html;
  historyEl.innerHTML = html;

  document.querySelectorAll<HTMLButtonElement>(".dl-again").forEach((btn) => {
    btn.addEventListener("click", () => {
      const entry = historyEntries[Number(btn.dataset.idx)];
      if (entry?.downloadUrl) triggerDownload(entry.downloadUrl, entry.to);
    });
  });

  document.querySelectorAll<HTMLButtonElement>(".undo-disk").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const i = Number(btn.dataset.idx);
      const entry = historyEntries[i];
      if (!entry?.diskPath) return;
      try {
        await invoke("delete_output_file", { path: entry.diskPath });
        historyEntries.splice(i, 1);
        renderHistory();
        showToast(t("toastUndoDone"));
      } catch (e) {
        showToast(String(e));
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

// Akıllı Yüzer Menü & Android Alt Paneli
function closeQuickMenu() {
  overlay.classList.add("hidden");
  activeTargets = [];
}

async function openQuickMenu(mode: "windows" | "android", fileLabel?: string) {
  const activeName =
    fileLabel ||
    (launchDiskPath ? launchDiskPath.split(/[\\/]/).pop() || launchDiskPath : null) ||
    selectedFiles[0]?.name ||
    "report_2026.xlsx";

  overlay.classList.remove("hidden", "bottom-sheet");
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
      : ["png", "jpg", "webp", "pdf", "ico", "bmp"];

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
    btn.innerHTML = `<span>${label}</span><span class="target-idx">${idx + 1}</span>`;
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
        diskPath: res.output_path,
      });
      renderHistory();
      showToast(`${res.file_name}`, t("btnUndo"), async () => {
        await invoke("delete_output_file", { path: res.output_path }).catch(() => {});
        historyEntries.shift();
        renderHistory();
      });
    } catch (err) {
      qmStatus.textContent = String(err);
    }
    return;
  }

  if (selectedFiles.length > 0) {
    closeQuickMenu();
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
    return;
  }

  const baseName = activeName.replace(/\.[^.]+$/, "");
  const elapsed = Math.floor(Math.random() * 19) + 6;
  qmStatus.textContent = `${baseName}.${target} (${elapsed} ms)`;
  qmStatus.classList.add("done");
}

// GERÇEK ANDROID PAYLAŞ (SHARE) ALICISI: Kotlin köprüsünden gelen dosyaları yakalar
function consumeAndroidSharedFiles() {
  const payload = window.__SHIFTMORPH_PENDING_SHARE__;
  if (!payload || payload.length === 0) return;

  window.__SHIFTMORPH_PENDING_SHARE__ = undefined;
  const incoming: File[] = payload.map((item) => {
    const blob = base64ToBlob(item.base64, item.mime || "application/octet-stream");
    return new File([blob], item.name || "shared_file", { type: blob.type });
  });

  if (incoming.length > 0) {
    selectedFiles = incoming;
    renderSelectedWorkspace();
    showToast(t("toastSharedReceived"));
    openQuickMenu("android", incoming[0].name);
  }
}

window.addEventListener("shiftmorph-share", consumeAndroidSharedFiles);

document.getElementById("sim-win-btn")?.addEventListener("click", () => openQuickMenu("windows"));
document.getElementById("sim-android-btn")?.addEventListener("click", () => openQuickMenu("android"));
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
  if (!isTauri) return;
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
  if (!isTauri) return;
  await invoke("set_tray_hide_mode", { enabled: trayToggle.checked }).catch(() => {});
});

// Başlatma sırası
initLanguageSelectors();
renderPresets();
renderHistory();
consumeAndroidSharedFiles();

if (isTauri) {
  invoke<string | null>("get_launch_file")
    .then((path: string | null) => {
      if (path) {
        launchDiskPath = path;
        openQuickMenu("windows");
      }
    })
    .catch(() => {});
}
