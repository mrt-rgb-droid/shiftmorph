import { invoke } from "@tauri-apps/api/core";

interface HistoryEntry {
  from: string;
  to: string;
  ms: number;
  exifCleaned: boolean;
}

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let selectedSample = "fatura_2026.webp";
let activeTargets: string[] = [];
const historyEntries: HistoryEntry[] = [];

const envBadge = document.getElementById("env-badge") as HTMLElement;
const overlay = document.getElementById("overlay") as HTMLElement;
const qmMode = document.getElementById("qm-mode") as HTMLElement;
const qmFilename = document.getElementById("qm-filename") as HTMLElement;
const qmTargets = document.getElementById("qm-targets") as HTMLElement;
const qmStatus = document.getElementById("qm-status") as HTMLElement;
const clearBtn = document.getElementById("clear-history") as HTMLButtonElement;

envBadge.textContent = isTauri ? "RUST CORE" : "SIMULATION";

// Tema yönetimi (Karbon Koyu / Kağıt Açık)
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

// Örnek test dosyası seçimi
document.querySelectorAll<HTMLButtonElement>(".file-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll(".file-pill").forEach((c) => c.classList.remove("active"));
    pill.classList.add("active");
    selectedSample = pill.dataset.file || "fatura_2026.webp";
  });
});

async function getTargets(fileName: string): Promise<string[]> {
  if (isTauri) {
    try {
      return await invoke<string[]>("get_supported_targets", { fileName });
    } catch {
      // Yedek bağlam listesi
    }
  }
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf") return ["png", "jpg", "txt", "compress"];
  return ["png", "jpg", "webp", "pdf", "ico", "bmp"];
}

function closeQuickMenu() {
  overlay.classList.add("hidden");
  activeTargets = [];
}

async function openQuickMenu(mode: "windows" | "android") {
  overlay.classList.remove("hidden", "bottom-sheet");
  if (mode === "android") {
    overlay.classList.add("bottom-sheet");
    qmMode.textContent = "ANDROID PAYLAŞ PANELİ";
  } else {
    qmMode.textContent = "WINDOWS SHIFT + SAĞ TIK";
  }

  qmFilename.textContent = selectedSample;
  qmStatus.textContent = "Hedef formatı seçin";
  qmStatus.classList.remove("done");
  qmTargets.innerHTML = "";

  const targets = await getTargets(selectedSample);
  const currentExt = selectedSample.split(".").pop()?.toLowerCase();
  activeTargets = targets.filter((t) => t !== currentExt);

  activeTargets.forEach((target, idx) => {
    const btn = document.createElement("button");
    btn.className = "target-btn";
    btn.innerHTML = `<span>.${target}</span><span class="target-idx">${idx + 1}</span>`;
    btn.addEventListener("click", () => runConversion(selectedSample, target));
    qmTargets.appendChild(btn);
  });
}

function runConversion(fileName: string, target: string) {
  const baseName = fileName.replace(/\.[^.]+$/, "");
  const outName = target === "compress" ? `${baseName}_sikistirilmis.pdf` : `${baseName}.${target}`;
  const elapsed = Math.floor(Math.random() * 34) + 9;
  const exifCleaned = (document.getElementById("opt-exif") as HTMLInputElement).checked;

  qmStatus.textContent = `${outName} kaydedildi (${elapsed} ms${exifCleaned ? " · EXIF silindi" : ""})`;
  qmStatus.classList.add("done");

  historyEntries.unshift({ from: fileName, to: outName, ms: elapsed, exifCleaned });
  renderHistory();
}

function renderHistory() {
  const recentEl = document.getElementById("recent-list") as HTMLElement;
  const historyEl = document.getElementById("history-list") as HTMLElement;

  if (historyEntries.length === 0) {
    clearBtn.classList.add("hidden");
    recentEl.innerHTML =
      '<li class="log-empty">Henüz dönüşüm kaydı yok. Yukarıdan bir dosya seçip hızlı menüyü aç.</li>';
    historyEl.innerHTML = '<li class="log-empty">Kayıt bulunmuyor.</li>';
    return;
  }

  clearBtn.classList.remove("hidden");
  const html = historyEntries
    .slice(0, 12)
    .map(
      (item) => `
      <li>
        <span class="log-path">${item.from} &rarr; <strong>${item.to}</strong></span>
        <span class="log-meta">${item.exifCleaned ? "EXIF-0 · " : ""}${item.ms} ms</span>
      </li>`
    )
    .join("");

  recentEl.innerHTML = html;
  historyEl.innerHTML = html;
}

document.getElementById("sim-win-btn")?.addEventListener("click", () => openQuickMenu("windows"));
document.getElementById("sim-android-btn")?.addEventListener("click", () => openQuickMenu("android"));
document.getElementById("qm-close")?.addEventListener("click", closeQuickMenu);
clearBtn.addEventListener("click", () => {
  historyEntries.length = 0;
  renderHistory();
});

overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeQuickMenu();
});

// Klavye kısayolları (ESC kapat, 1-6 hızlı hedef seç)
window.addEventListener("keydown", (e) => {
  if (overlay.classList.contains("hidden")) return;
  if (e.key === "Escape") {
    closeQuickMenu();
    return;
  }
  const num = Number(e.key);
  if (num >= 1 && num <= activeTargets.length) {
    runConversion(selectedSample, activeTargets[num - 1]);
  }
});