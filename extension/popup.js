const DEFAULTS = { quality: 85, targetKb: null, stripMetadata: true };

async function init() {
  const state = { ...DEFAULTS, ...(await chrome.storage.local.get(DEFAULTS)) };

  const qBtns = document.querySelectorAll("#quality-group button");
  const sBtns = document.querySelectorAll("#size-group button");
  const metaCheck = document.getElementById("strip-meta");

  const paint = () => {
    qBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.q) === state.quality));
    const currentKb = state.targetKb ?? 0;
    sBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.kb) === currentKb));
    metaCheck.checked = Boolean(state.stripMetadata);
  };

  qBtns.forEach((b) =>
    b.addEventListener("click", async () => {
      state.quality = Number(b.dataset.q);
      await chrome.storage.local.set({ quality: state.quality });
      paint();
    })
  );

  sBtns.forEach((b) =>
    b.addEventListener("click", async () => {
      const kb = Number(b.dataset.kb);
      state.targetKb = kb === 0 ? null : kb;
      await chrome.storage.local.set({ targetKb: state.targetKb });
      paint();
    })
  );

  metaCheck.addEventListener("change", async () => {
    state.stripMetadata = metaCheck.checked;
    await chrome.storage.local.set({ stripMetadata: state.stripMetadata });
  });

  paint();
}

init();