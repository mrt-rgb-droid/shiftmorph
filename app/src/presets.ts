export type QualityPresetId = "archive" | "balanced" | "web" | "compact";
export type TargetSizePresetId = "original" | "kb200" | "kb500" | "mb1" | "mb2" | "mb5";

export interface QualityOption {
  id: QualityPresetId;
  label: string;
  value: number;
  hint: string;
}

export interface TargetSizeOption {
  id: TargetSizePresetId;
  label: string;
  kb: number | null;
  hint: string;
}

export const QUALITY_PRESETS: QualityOption[] = [
  { id: "archive", label: "Arşiv", value: 95, hint: "En yüksek netlik" },
  { id: "balanced", label: "Dengeli", value: 85, hint: "Önerilen oran" },
  { id: "web", label: "Web", value: 75, hint: "Hızlı ve hafif" },
  { id: "compact", label: "Hafif", value: 60, hint: "Minimum boyut" },
];

export const TARGET_SIZE_PRESETS: TargetSizeOption[] = [
  { id: "original", label: "Limit Yok", kb: null, hint: "Doğal boyut" },
  { id: "kb200", label: "200 KB", kb: 200, hint: "Form / Vesikalık" },
  { id: "kb500", label: "500 KB", kb: 500, hint: "Portal / E-posta" },
  { id: "mb1", label: "1 MB", kb: 1024, hint: "Standart belge" },
  { id: "mb2", label: "2 MB", kb: 2048, hint: "Başvuru / Ödev" },
  { id: "mb5", label: "5 MB", kb: 5120, hint: "Yüksek detay" },
];

export interface PresetState {
  quality: QualityOption;
  targetSize: TargetSizeOption;
}

/**
 * Verilen container içine sıfır-slop, ince 1px çerçeveli hazır seçim gruplarını çizer.
 * Kullanıcı asla hatalı/aşırı sayı giremez.
 */
export function mountPresetControls(
  container: HTMLElement,
  onChange: (state: PresetState) => void
): PresetState {
  const state: PresetState = {
    quality: QUALITY_PRESETS[1], // Dengeli (85)
    targetSize: TARGET_SIZE_PRESETS[0], // Limit Yok
  };

  const render = () => {
    container.innerHTML = `
      <div class="sm-preset-block">
        <div class="sm-preset-head">
          <span class="sm-preset-title">Kalite Profili</span>
          <span class="sm-preset-meta">${state.quality.value}% · ${state.quality.hint}</span>
        </div>
        <div class="sm-segmented" role="radiogroup" aria-label="Kalite Profili">
          ${QUALITY_PRESETS.map(
            (opt) => `
            <button
              type="button"
              class="sm-seg-btn ${state.quality.id === opt.id ? "is-active" : ""}"
              data-quality="${opt.id}"
            >
              <span>${opt.label}</span>
              <small>${opt.value}</small>
            </button>`
          ).join("")}
        </div>
      </div>

      <div class="sm-preset-block">
        <div class="sm-preset-head">
          <span class="sm-preset-title">Hedef Dosya Boyutu</span>
          <span class="sm-preset-meta">${state.targetSize.hint}</span>
        </div>
        <div class="sm-chip-grid" role="radiogroup" aria-label="Hedef Boyut">
          ${TARGET_SIZE_PRESETS.map(
            (opt) => `
            <button
              type="button"
              class="sm-chip-btn ${state.targetSize.id === opt.id ? "is-active" : ""}"
              data-size="${opt.id}"
            >${opt.label}</button>`
          ).join("")}
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>("[data-quality]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = QUALITY_PRESETS.find((q) => q.id === btn.dataset.quality);
        if (found) {
          state.quality = found;
          render();
          onChange({ ...state });
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>("[data-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = TARGET_SIZE_PRESETS.find((s) => s.id === btn.dataset.size);
        if (found) {
          state.targetSize = found;
          render();
          onChange({ ...state });
        }
      });
    });
  };

  render();
  return state;
}