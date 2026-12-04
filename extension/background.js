const HOST_NAME = "com.shiftmorph.bridge";

const DEFAULT_SETTINGS = {
  quality: 85,          // 95 | 85 | 75 | 60
  targetKb: null,       // null | 200 | 500 | 1024 | 2048 | 5120
  stripMetadata: true
};

const IMAGE_TARGETS = [
  { id: "img-png", title: "PNG olarak indir", format: "png" },
  { id: "img-jpg", title: "JPG olarak indir", format: "jpg" },
  { id: "img-webp", title: "WEBP olarak indir", format: "webp" },
  { id: "img-pdf", title: "PDF olarak indir", format: "pdf" }
];

const LINK_TARGETS = [
  { id: "link-pdf-txt", title: "PDF → Metin (.txt) olarak indir", format: "txt" },
  { id: "link-csv-xlsx", title: "CSV → Excel (.xlsx) olarak indir", format: "xlsx" },
  { id: "link-xlsx-csv", title: "Excel → CSV (.csv) olarak indir", format: "csv" }
];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    // Görseller için üst menü
    chrome.contextMenus.create({
      id: "sm-image-root",
      title: "ShiftMorph ile Dönüştürerek İndir",
      contexts: ["image"]
    });

    for (const item of IMAGE_TARGETS) {
      chrome.contextMenus.create({
        id: item.id,
        parentId: "sm-image-root",
        title: item.title,
        contexts: ["image"]
      });
    }

    // Dosya linkleri için üst menü
    chrome.contextMenus.create({
      id: "sm-link-root",
      title: "ShiftMorph ile Belgeyi Çevir & İndir",
      contexts: ["link"]
    });

    for (const item of LINK_TARGETS) {
      chrome.contextMenus.create({
        id: item.id,
        parentId: "sm-link-root",
        title: item.title,
        contexts: ["link"]
      });
    }
  });
});

async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

function deriveBaseName(url) {
  try {
    const pathname = new URL(url).pathname;
    const raw = pathname.split("/").pop() || "shiftmorph_dosya";
    const clean = decodeURIComponent(raw).replace(/[^a-zA-Z0-9._\-\u00C0-\u024F]/g, "_");
    const dot = clean.lastIndexOf(".");
    return dot > 0 ? clean.slice(0, dot) : clean;
  } catch {
    return "shiftmorph_dosya";
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function notify(title, message) {
  chrome.notifications.create({
    type: "basic",
    iconUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    title,
    message
  });
}

function sendToNativeHost(payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendNativeMessage(HOST_NAME, payload, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  const allTargets = [...IMAGE_TARGETS, ...LINK_TARGETS];
  const target = allTargets.find((t) => t.id === info.menuItemId);
  if (!target) return;

  const sourceUrl = info.srcUrl || info.linkUrl;
  if (!sourceUrl) return;

  const settings = await getSettings();
  const baseName = deriveBaseName(sourceUrl);

  try {
    // Oturum korumalı çekme: üniversite portalları / girişli siteler için çerezleri korur
    const res = await fetch(sourceUrl, { credentials: "include" });
    if (!res.ok) throw new Error(`Dosya alınamadı (HTTP ${res.status})`);

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > 45 * 1024 * 1024) {
      throw new Error("Dosya 45 MB köprü limitini aşıyor.");
    }

    const payload = {
      action: "convert_bytes",
      fileName: baseName,
      targetFormat: target.format,
      quality: settings.quality,
      targetKb: settings.targetKb,
      stripMetadata: settings.stripMetadata,
      dataBase64: arrayBufferToBase64(buffer)
    };

    const reply = await sendToNativeHost(payload);
    if (reply && reply.ok) {
      notify("ShiftMorph Tamamlandı", `${reply.outputName} kaydedildi (${reply.savedKb} KB).`);
    } else {
      throw new Error(reply?.error || "Dönüşüm başarısız.");
    }
  } catch (err) {
    const msg = String(err?.message || err);
    if (msg.includes("native messaging host not found") || msg.includes("Specified native messaging host")) {
      notify(
        "Masaüstü Köprüsü Bağlı Değil",
        "ShiftMorph masaüstü uygulamasından 'Tarayıcı Köprüsünü Bağla' seçeneğini aktif edin."
      );
    } else {
      notify("ShiftMorph Hatası", msg);
    }
  }
});