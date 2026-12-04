import { invoke } from "@tauri-apps/api/core";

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

type FileCategory = "image" | "data" | "pdf";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let selectedFiles: File[] = [];
let launchDiskPath: string | null = null;
let activeTargets: string[] = [];
const historyEntries: HistoryEntry[] = [];

const envBadge = document.getElementById("env-badge") as HTMLElement;
const fileInput = document.getElementById("file-input") as HTMLInputElement;
const dropzone = document.getElementById("dropzone") as HTMLElement;
const workspaceCard = document.getElementById("workspace-card") as HTMLElement;
const selectedTitle = document.getElementById("selected-title") as HTMLElement;
const selectedList = document.getElementById("selected-list") as HTMLElement;
const imageControls = document.getElementById("image-controls") as HTMLElement;
const pdfControls = document.getElementById("pdf-controls") as HTMLElement;
const targetsHeading = document.getElementById("targets-heading") as HTMLElement;
const workspaceTargets = document.getElementById("workspace-targets") as HTMLElement;
const workspaceStatus = document.getElementById("workspace-status") as HTMLElement;
const maxKbInput = document.getElementById("max-kb-input") as HTMLInputElement;
const qualityInput = document.getElementById("quality-input") as HTMLInputElement;
const pdfRangeInput = document.getElementById("pdf-range-input") as HTMLInputElement;
const exifToggle = document.getElementById("opt-exif") as HTMLInputElement;
const clearHistoryBtn = document.getElementById("clear-history") as HTMLButtonElement;
const regFeedback = document.getElementById("reg-feedback") as HTMLElement;

const overlay = document.getElementById("overlay") as HTMLElement;
const qmMode = document.getElementById("qm-mode") as HTMLElement;
const qmFilename = document.getElementById("qm-filename") as HTMLElement;
const qmTargets = document.getElementById("qm-targets") as HTMLElement;
const qmStatus = document.getElementById("qm-status") as HTMLElement;

envBadge.textContent = isTauri ? "RUST CORE" : "BROWSER ENGINE";

// Tema (Karbon Koyu / Kağıt Açık)
const savedTheme = localStorage.getItem("shiftmorph-theme") || "dark";
document.documentElement.setAttribute("data-theme", savedTheme);

document.getElementById("theme-toggle")?.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("shiftmorph-theme", next);
});

// Sekme geçişleri
document.querySelectorAll<HTMLButtonElement>(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    const tabId = btn.dataset.tab;
    if (tabId) {
      document.getElementById(`panel-${tabId}`)?.classList.add("active");
    }
  });
});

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

function readQualityAndMaxKb(): { quality: number; maxKb: number | null } {
  const q = Math.min(100, Math.max(15, Number(qualityInput.value) || 88));
  const rawMax = Number(maxKbInput.value);
  const maxKb = rawMax >= 20 ? Math.floor(rawMax) : null;
  return { quality: q, maxKb };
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
      (b) => (b ? resolve(b) : reject(new Error("Görsel dönüştürülemedi"))),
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
  workspaceTargets
    .querySelectorAll<HTMLButtonElement>("button")
    .forEach((b) => (b.disabled = busy));
}

function renderSelectedWorkspace() {
  if (selectedFiles.length === 0) {
    workspaceCard.classList.add("hidden");
    return;
  }

  workspaceCard.classList.remove("hidden");
  const primaryCategory = detectCategory(selectedFiles[0].name);

  selectedTitle.textContent =
    selectedFiles.length === 1
      ? "Seçili Dosya"
      : `Seçili Dosyalar (${selectedFiles.length} adet)`;

  selectedList.innerHTML = selectedFiles
    .map((f, idx) => {
      const ext = (f.name.split(".").pop() || "FILE").toUpperCase();
      return `
        <li>
          <div class="selected-info">
            <span class="ext-tag">${ext}</span>
            <span class="file-name">${f.name}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="selected-size">${formatBytes(f.size)}</span>
            <button class="text-btn remove-file-btn" data-idx="${idx}" title="Kaldır">Sil</button>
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
  workspaceStatus.textContent = "Tek tıkla çalıştır";

  if (primaryCategory === "pdf") {
    targetsHeading.textContent = "PDF Araçları";

    if (selectedFiles.length > 1) {
      const mergePdfBtn = document.createElement("button");
      mergePdfBtn.className = "format-action primary-merge";
      mergePdfBtn.textContent = `Tek PDF'te Birleştir (${selectedFiles.length} Dosya)`;
      mergePdfBtn.addEventListener("click", () => runPdfMerge());
      workspaceTargets.appendChild(mergePdfBtn);
    }

    const actions: Array<{ label: string; fn: () => Promise<void> }> = [
      { label: "Sayfa Ayır (Böl)", fn: () => runPdfSplit() },
      { label: "Metin Çıkar (.txt)", fn: () => runPdfText() },
      { label: "Metadata Temizle (Meta-0)", fn: () => runPdfClean() },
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
    targetsHeading.textContent = "Tablo & Veri Dönüşümü";
    const firstExt = selectedFiles[0].name.split(".").pop()?.toLowerCase() || "";
    const targets = ["xlsx", "csv", "json"].filter((t) => t !== firstExt);

    targets.forEach((ext) => {
      const btn = document.createElement("button");
      btn.className = "format-action";
      btn.textContent = `.${ext}`;
      btn.addEventListener("click", () => runDataBatchConvert(ext));
      workspaceTargets.appendChild(btn);
    });
    return;
  }

  // Görsel hedefleri
  targetsHeading.textContent = "Hedef Format";
  if (selectedFiles.length > 1) {
    const mergeBtn = document.createElement("button");
    mergeBtn.className = "format-action primary-merge";
    mergeBtn.textContent = `Tek PDF'te Birleştir (${selectedFiles.length} Sayfa)`;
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

async function runDataBatchConvert(targetExt: string) {
  if (!isTauri) {
    workspaceStatus.textContent = "XLSX/CSV/JSON motoru Rust çekirdeğinde (.apk / .exe) çalışır.";
    return;
  }
  setWorkspaceBusy(true, `Tablo dönüştürülüyor (.${targetExt})...`);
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
    setWorkspaceBusy(false, `Tamamlandı (${selectedFiles.length} dosya)`);
  } catch (err) {
    setWorkspaceBusy(false, `Hata: ${String(err)}`);
  }
}

async function runPdfMerge() {
  if (!isTauri) {
    workspaceStatus.textContent = "PDF birleştirme Rust çekirdeğinde (.apk / .exe) çalışır.";
    return;
  }
  setWorkspaceBusy(true, "PDF dosyaları birleştiriliyor...");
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
    setWorkspaceBusy(false, `Hazır: ${res.file_name} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, `Hata: ${String(err)}`);
  }
}

async function runPdfSplit() {
  if (!isTauri) {
    workspaceStatus.textContent = "PDF bölme Rust çekirdeğinde (.apk / .exe) çalışır.";
    return;
  }
  const range = pdfRangeInput.value.trim() || "1";
  const file = selectedFiles[0];
  setWorkspaceBusy(true, `Sayfalar ayrılıyor (${range})...`);
  try {
    const b64 = arrayBufferToBase64(await file.arrayBuffer());
    const res = await invoke<ConvertBytesResponse>("pdf_split_bytes_cmd", {
      fileName: file.name,
      dataBase64: b64,
      pageRange: range,
      stripMetadata: exifToggle.checked,
    });
    pushResultToHistory(file.name, res);
    setWorkspaceBusy(false, `Hazır: ${res.file_name} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, `Hata: ${String(err)}`);
  }
}

async function runPdfText() {
  if (!isTauri) {
    workspaceStatus.textContent = "PDF metin çıkarma Rust çekirdeğinde (.apk / .exe) çalışır.";
    return;
  }
  const file = selectedFiles[0];
  setWorkspaceBusy(true, "Metin çıkarılıyor...");
  try {
    const b64 = arrayBufferToBase64(await file.arrayBuffer());
    const res = await invoke<ConvertBytesResponse>("pdf_extract_text_bytes_cmd", {
      fileName: file.name,
      dataBase64: b64,
    });
    pushResultToHistory(file.name, res);
    setWorkspaceBusy(false, res.note || `Hazır (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, `Hata: ${String(err)}`);
  }
}

async function runPdfClean() {
  if (!isTauri) {
    workspaceStatus.textContent = "PDF metadata temizleme Rust çekirdeğinde (.apk / .exe) çalışır.";
    return;
  }
  const file = selectedFiles[0];
  setWorkspaceBusy(true, "Yazar ve metadata izleri kazınıyor...");
  try {
    const b64 = arrayBufferToBase64(await file.arrayBuffer());
    const res = await invoke<ConvertBytesResponse>("pdf_clean_metadata_bytes_cmd", {
      fileName: file.name,
      dataBase64: b64,
    });
    pushResultToHistory(file.name, res);
    setWorkspaceBusy(false, `Temizlendi (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, `Hata: ${String(err)}`);
  }
}

async function runMergeImagesToPdf() {
  if (!isTauri) {
    workspaceStatus.textContent = "Çoklu PDF birleştirme Rust çekirdeğinde (.apk / .exe) çalışır.";
    return;
  }
  const { quality, maxKb } = readQualityAndMaxKb();
  setWorkspaceBusy(true, "Rust çekirdeği PDF oluşturuyor...");
  try {
    const encoded: string[] = [];
    for (const file of selectedFiles) {
      encoded.push(arrayBufferToBase64(await file.arrayBuffer()));
    }
    const res = await invoke<ConvertBytesResponse>("merge_images_to_pdf_cmd", {
      filesBase64: encoded,
      outputName: `shiftmorph_${selectedFiles.length}_sayfa.pdf`,
      quality,
      maxKb,
    });
    pushResultToHistory(`${selectedFiles.length} görsel`, res);
    setWorkspaceBusy(false, `Hazır: ${res.file_name} (${res.elapsed_ms} ms)`);
  } catch (err) {
    setWorkspaceBusy(false, `Hata: ${String(err)}`);
  }
}

async function runImageBatchConvert(targetExt: string) {
  const { quality, maxKb } = readQualityAndMaxKb();
  setWorkspaceBusy(true, `Dönüştürülüyor (.${targetExt})...`);

  try {
    for (const file of selectedFiles) {
      if (isTauri) {
        const b64 = arrayBufferToBase64(await file.arrayBuffer());
        const res = await invoke<ConvertBytesResponse>("convert_image_bytes_cmd", {
          fileName: file.name,
          dataBase64: b64,
          targetExt,
          quality,
          maxKb,
        });
        pushResultToHistory(file.name, res);
      } else {
        if (targetExt === "pdf") {
          setWorkspaceBusy(false, "PDF dönüşümü Rust çekirdeğinde (.apk / .exe) çalışır.");
          return;
        }
        const res = await convertInBrowserFallback(file, targetExt, quality);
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
      }
    }
    setWorkspaceBusy(false, `Tamamlandı (${selectedFiles.length} dosya)`);
  } catch (err) {
    setWorkspaceBusy(false, `Hata: ${String(err)}`);
  }
}

function renderHistory() {
  const recentEl = document.getElementById("recent-list") as HTMLElement;
  const historyEl = document.getElementById("history-list") as HTMLElement;

  if (historyEntries.length === 0) {
    clearHistoryBtn.classList.add("hidden");
    recentEl.innerHTML =
      '<li class="log-empty">Henüz işlem yok. Bir fotoğraf, PDF veya Excel/CSV dosyası seçerek başla.</li>';
    historyEl.innerHTML = '<li class="log-empty">Kayıt bulunmuyor.</li>';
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
          ${
            item.downloadUrl
              ? `<button class="mini-btn dl-again" data-idx="${idx}">İndir</button>`
              : ""
          }
          ${
            item.diskPath
              ? `<button class="mini-btn undo-disk" data-idx="${idx}">Geri Al</button>`
              : ""
          }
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
      } catch (e) {
        alert(String(e));
      }
    });
  });
}

// Dosya seçme & sürükle-bırak
document.getElementById("pick-file-btn")?.addEventListener("click", () => fileInput.click());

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
    "rapor_2026.xlsx";

  overlay.classList.remove("hidden", "bottom-sheet");
  if (mode === "android") {
    overlay.classList.add("bottom-sheet");
    qmMode.textContent = "ANDROID PAYLAŞ PANELİ";
  } else {
    qmMode.textContent = launchDiskPath ? "SHIFT + SAĞ TIK (CANLI)" : "WINDOWS SHIFT + SAĞ TIK";
  }

  qmFilename.textContent = activeName;
  qmStatus.textContent = "Hedef formatı seçin";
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
      // Yedek liste kullanılır
    }
  }

  const currentExt = activeName.split(".").pop()?.toLowerCase();
  activeTargets = targets.filter((t) => t !== currentExt);

  activeTargets.forEach((target, idx) => {
    const btn = document.createElement("button");
    btn.className = "target-btn";
    const label = target === "clean-meta" ? "meta-0" : target === "split" ? "böl" : `.${target}`;
    btn.innerHTML = `<span>${label}</span><span class="target-idx">${idx + 1}</span>`;
    btn.addEventListener("click", () => runQuickMenuAction(activeName, target));
    qmTargets.appendChild(btn);
  });
}

async function runQuickMenuAction(activeName: string, target: string) {
  const { quality, maxKb } = readQualityAndMaxKb();

  if (isTauri && launchDiskPath) {
    qmStatus.textContent = "İşleniyor...";
    try {
      const res = await invoke<ConvertFileResponse>("convert_image_file", {
        inputPath: launchDiskPath,
        targetExt: target,
        quality,
        maxKb,
      });
      qmStatus.textContent = `${res.file_name} kaydedildi (${res.elapsed_ms} ms)`;
      qmStatus.classList.add("done");
      historyEntries.unshift({
        from: activeName,
        to: res.file_name,
        ms: res.elapsed_ms,
        sizeNote: "Kaynak yanı",
        diskPath: res.output_path,
      });
      renderHistory();
    } catch (err) {
      qmStatus.textContent = `Hata: ${String(err)}`;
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
    } else {
      await runImageBatchConvert(target);
    }
    return;
  }

  const baseName = activeName.replace(/\.[^.]+$/, "");
  const elapsed = Math.floor(Math.random() * 19) + 6;
  qmStatus.textContent = `${baseName}.${target} önizlendi (${elapsed} ms)`;
  qmStatus.classList.add("done");
}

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
    runQuickMenuAction(qmFilename.textContent || "dosya", activeTargets[num - 1]);
  }
});

// Ayarlar -> Windows HKCU Sağ Tık ve Sistem Tepsisi
const shiftToggle = document.getElementById("opt-shift") as HTMLInputElement;
const trayToggle = document.getElementById("opt-tray") as HTMLInputElement;

shiftToggle.addEventListener("change", async () => {
  if (!isTauri) {
    regFeedback.textContent = shiftToggle.checked
      ? "Önizleme: Sadece Shift + Sağ Tık"
      : "Önizleme: Normal Sağ Tık";
    return;
  }
  try {
    const msg = await invoke<string>("set_windows_context_menu", {
      enabled: true,
      shiftOnly: shiftToggle.checked,
    });
    regFeedback.textContent = msg;
  } catch (err) {
    regFeedback.textContent = String(err);
  }
});

trayToggle.addEventListener("change", async () => {
  if (!isTauri) return;
  await invoke("set_tray_hide_mode", { enabled: trayToggle.checked }).catch(() => {});
});

// Windows Shift + Sağ Tık ile açıldıysa Yüzer Menüyü otomatik göster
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
