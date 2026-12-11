
/* ==========================================
   WANDERS PHOTOGRAPHY PRO 5.0
   Adaptive Ocean Color Engine
========================================== */

(() => {
  "use strict";

  const ids = [
    "brightness", "contrast", "saturation",
    "red", "warmth", "tint", "ambiance",
    "shadows", "highlights", "structure",
    "sharpness", "dehaze", "autoIntensity"
  ];

  const limit = (v, min, max) =>
    Math.max(min, Math.min(max, v));

  const el = id => document.getElementById(id);

  let history = [];
  let position = -1;
  let activeSource = null;
  let restoring = false;

  const oceanPresets = {
    natural: {
      brightness: 2, contrast: 5,
      saturation: 3, red: 10,
      warmth: 1, ambiance: 4,
      highlights: -8
    },

    shark: {
      brightness: -2, contrast: 12,
      saturation: -6, red: 8,
      shadows: 5, dehaze: 8,
      structure: 5
    },

    tropical: {
      brightness: 3, contrast: 8,
      saturation: 12, red: 18,
      warmth: 3, highlights: -16
    },

    deep: {
      brightness: 4, contrast: 10,
      saturation: 3, red: 22,
      shadows: 10, dehaze: 10,
      highlights: -22
    },

    macro: {
      brightness: 2, contrast: 8,
      saturation: 8, red: 8,
      structure: 12, sharpness: 10,
      highlights: -17
    },

    green: {
      brightness: 3, contrast: 8,
      saturation: -3, red: 18,
      tint: 14, warmth: -3,
      dehaze: 8, highlights: -18
    },

    strobe: {
      brightness: 0, contrast: 5,
      saturation: 2, red: 0,
      highlights: -15, shadows: 5,
      sharpness: 5
    },

    cinematic: {
      brightness: -3, contrast: 15,
      saturation: -8, red: 8,
      warmth: -3, highlights: -10,
      dehaze: 8
    },

    vale: {
      brightness: 2, contrast: 10,
      saturation: 6, red: 12,
      warmth: 1, ambiance: 5,
      structure: 6, highlights: -19
    }
  };

  function readState() {
    const state = {};

    ids.forEach(id => {
      if (el(id)) {
        state[id] = Number(el(id).value);
      }
    });

    return state;
  }

  function refreshButtons() {
    if (el("wpUndo")) {
      el("wpUndo").disabled = position <= 0;
    }

    if (el("wpRedo")) {
      el("wpRedo").disabled =
        position >= history.length - 1;
    }
  }

  function checkSource() {
    if (activeSource !== source) {
      activeSource = source;
      history = [readState()];
      position = 0;
      refreshButtons();
    }
  }

  function remember() {
    if (!originalPixels || restoring) return;

    checkSource();

    const state = readState();

    if (
      JSON.stringify(history[position]) ===
      JSON.stringify(state)
    ) return;

    history = history.slice(0, position + 1);
    history.push(state);

    if (history.length > 40) {
      history.shift();
    }

    position = history.length - 1;
    refreshButtons();
  }

  function writeState(state, reset = false) {
    if (!originalPixels) return;

    restoring = true;

    ids.forEach(id => {
      const input = el(id);
      if (!input) return;

      if (state[id] !== undefined) {
        input.value = state[id];
      } else if (reset && id !== "autoIntensity") {
        input.value = 0;
      }
    });

    showingOriginal = false;
    updateProValues();
    scheduleRender();

    restoring = false;
  }

  function undo() {
    checkSource();

    if (position <= 0) return;

    position--;
    writeState(history[position]);
    refreshButtons();
  }

  function redo() {
    checkSource();

    if (position >= history.length - 1) return;

    position++;
    writeState(history[position]);
    refreshButtons();
  }

  function status(message) {
    if (el("wpStatus")) {
      el("wpStatus").textContent = message;
    }
  }

  function analyzePhoto() {
    const d = originalPixels.data;

    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;

    const histogram = new Uint32Array(256);

    const step = Math.max(
      4,
      Math.floor(d.length / 80000 / 4) * 4
    );

    for (let i = 0; i < d.length; i += step) {
      if (d[i + 3] < 128) continue;

      const lum = Math.round(
        d[i] * .299 +
        d[i + 1] * .587 +
        d[i + 2] * .114
      );

      histogram[lum]++;

      if (lum < 15 || lum > 245) continue;

      r += d[i];
      g += d[i + 1];
      b += d[i + 2];

      count++;
    }

    if (!count) return null;

    r /= count;
    g /= count;
    b /= count;

    const total = histogram.reduce(
      (sum, value) => sum + value, 0
    );

    function percentile(p) {
      let sum = 0;

      for (let i = 0; i < 256; i++) {
        sum += histogram[i];

        if (sum >= total * p) return i;
      }

      return 255;
    }

    return {
      r, g, b,
      luminance: r * .299 + g * .587 + b * .114,
      low: percentile(.10),
      high: percentile(.90),
      missingRed: Math.max(0, (g + b) / 2 - r)
    };
  }

  
  function magicEditPro() {
    if (!originalPixels) return;

    checkSource();

    const a = analyzePhoto();
    if (!a) return;

    const intensity = limit(
      Number(el("autoIntensity")?.value || 0) / 100,
      0, 1
    );

    const pixels = originalPixels.data;

    const step = Math.max(
      4,
      Math.floor(pixels.length / 60000 / 4) * 4
    );

    let count = 0;
    let cool = 0;
    let warm = 0;
    let green = 0;
    let blue = 0;
    let neutral = 0;
    let clipped = 0;

    for (let i = 0; i < pixels.length; i += step) {

      if (pixels[i + 3] < 128) continue;

      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];

      const lum =
        r * .299 + g * .587 + b * .114;

      if (lum < 12 || lum > 248) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);

      count++;

      if ((g + b) / 2 - r > 18) cool++;

      if (r > b + 12 && r > g + 5) warm++;

      if (g > b + 10) green++;

      if (b > g + 10) blue++;

      if (max - min < 18) neutral++;

      if (max > 248) clipped++;
    }

    if (!count) return;

    const coolRatio = cool / count;
    const warmRatio = warm / count;
    const greenRatio = green / count;
    const blueRatio = blue / count;
    const neutralRatio = neutral / count;
    const clippedRatio = clipped / count;

    const range = a.high - a.low;

    const underwater =
      coolRatio > .45 &&
      a.missingRed > 14 &&
      warmRatio < .22;

    const greenWater =
      underwater &&
      greenRatio > blueRatio &&
      a.g > a.b + 5;

    const blueWater =
      underwater && !greenWater;

    const protection = limit(
      1 - warmRatio * 1.8 - clippedRatio * .5,
      .25,
      1
    );

    let profile = "Natural Light";

    if (greenWater) {
      profile = "Green Water";
    } else if (blueWater) {
      profile = "Blue Water";
    } else if (warmRatio > .22) {
      profile = "Strobe & Land";
    }

    const correction = {
      brightness: limit(
        (118 - a.luminance) * .10,
        -6, 9
      ),

      contrast: limit(
        (155 - range) * .065,
        0, 10
      ),

      saturation: 0,

      red: 0,

      warmth: 0,

      tint: 0,

      ambiance: 3,

      shadows: limit(
        (45 - a.low) * .20,
        0, 9
      ),

      highlights: -limit(
        (a.high - 195) * .30,
        0, 16
      ),

      structure: 3,

      sharpness: 3,

      dehaze: 0
    };

    if (underwater) {

      correction.red = limit(
        a.missingRed * .58 * protection,
        0, 38
      );

      correction.ambiance = 5;

      correction.dehaze = limit(
        (155 - range) * .065,
        0, 9
      );

      correction.saturation = limit(
        neutralRatio * 5,
        0, 3
      );

      correction.structure = 5;

      if (greenWater) {

        correction.tint = limit(
          (a.g - a.b) * .35,
          0, 15
        );

        correction.warmth = -2;

        correction.saturation -= 2;

      } else {

        correction.warmth = limit(
          (a.b - a.r) * .07,
          0, 7
        );
      }

    } else {

      correction.red = 0;

      correction.saturation = 1;

      correction.dehaze = 0;

      correction.structure = 2;
    }

    if (clippedRatio > .08) {
      correction.highlights -= 5;
      correction.saturation = Math.min(
        correction.saturation,
        0
      );
    }

    Object.keys(correction).forEach(key => {

      correction[key] = Math.round(
        correction[key] * intensity
      );

    });

    writeState(correction, true);

    remember();

    status(
      "Auto Edit · " +
      profile +
      " · " +
      Math.round(intensity * 100) +
      "% · Natural Ocean Color"
    );
  }

  // Version alternativa (correccion adaptativa / aguas verdes).
  // Se conserva sin usar; antes le faltaba el encabezado y rompia el archivo.
  function magicEditAdaptive() {
    if (!originalPixels) return;

    checkSource();

    const a = analyzePhoto();
    if (!a) return;

    const intensity = limit(
      Number(el("autoIntensity")?.value || 0) / 100,
      0, 1
    );

    const greenWater = a.g > a.b + 10;

    const correction = {
      brightness: limit(
        (115 - a.luminance) * .14, -8, 12
      ),

      contrast: limit(
        (180 - (a.high - a.low)) * .08, 0, 15
      ),

      saturation: a.missingRed > 25 ? 5 : 2,

      red: limit(a.missingRed * .55, 0, 35),

      warmth: limit(
        (a.b - a.g) * .12, -6, 8
      ),

      tint: limit(
        (a.g - a.b) * .35, -4, 18
      ),

      ambiance: 6,

      shadows: a.low < 35 ? 12 : 4,

      highlights: a.high > 220 ? -15 : -4,

      structure: 6,

      sharpness: 5,

      dehaze: a.missingRed > 20 ? 10 : 4
    };

    Object.keys(correction).forEach(key => {
      correction[key] = Math.round(
        correction[key] * intensity
      );
    });

    writeState(correction, true);

    status(
      greenWater
        ? "Auto Edit · Corrección de aguas verdes"
        : "Auto Edit · Corrección adaptativa"
    );
  }

  function selectPreset(name) {
    if (!originalPixels) return;

    const preset = oceanPresets[name];
    if (!preset) return;

    checkSource();

    writeState(preset, true);
    remember();

    status("Ocean Preset · " + name);
  }

    function init() {
    const workspace = el("editorWorkspace");

    if (!workspace || el("wpStudio")) return;

    const originalLoad = window.loadImageEditor;

    window.loadImageEditor = function (...args) {
      originalLoad.apply(this, args);
      checkSource();

      status(
        "Fotografía · " +
        canvas.width + " × " + canvas.height + " px"
      );
    };

    window.autoEdit = function () {
      magicEditPro();
      remember();
    };

    window.applyPreset = selectPreset;

    const originalReset = window.resetEditor;

    window.resetEditor = function (...args) {
      originalReset.apply(this, args);
      remember();
    };

    const panel = document.createElement("section");

    panel.id = "wpStudio";

    panel.innerHTML = `
      <div class="wp-heading">
        <div>
          <small>WANDERS STUDIO</small>
          <h3>Photography Pro</h3>
          <p>Adaptive Ocean Color</p>
        </div>

        <div class="wp-history">
          <button id="wpUndo" type="button">
            ↶ Deshacer
          </button>
          <button id="wpRedo" type="button">
            ↷ Rehacer
          </button>
        </div>
      </div>

      <p class="wp-label">Ocean Presets</p>

      <div class="wp-presets">
        <button data-wp="natural">Natural</button>
        <button data-wp="shark">Shark</button>
        <button data-wp="tropical">Tropical</button>
        <button data-wp="deep">Deep Ocean</button>
        <button data-wp="macro">Macro</button>
        <button data-wp="green">Green Water</button>
        <button data-wp="strobe">Strobe</button>
        <button data-wp="cinematic">Cinematic</button>
        <button data-wp="vale">Wanders</button>
      </div>

      <p class="wp-label">Guardar tu foto</p>

      <div class="wp-export">
        <select id="wpFormat">
          <option value="image/jpeg">Formato: JPG</option>
          <option value="image/png">Formato: PNG</option>
        </select>

        <select id="wpQuality">
          <option value="1">Calidad: máxima</option>
          <option value=".96">Calidad: alta</option>
          <option value=".85">Calidad: ligera (pesa menos)</option>
        </select>

        <button id="wpExport">
          Descargar foto
        </button>

        <button id="wpDrive" type="button">
          Guardar en Drive
        </button>
      </div>

      <p id="wpStatus" aria-live="polite">
        Importa una fotografía para comenzar.
      </p>
    `;

    workspace.prepend(panel);

    const css = document.createElement("style");

    css.textContent = `
      #wpStudio {
        background: #F4F3EE;
        color: #183B40;
        border: 1px solid #A4C3AD;
        border-radius: 22px;
        padding: 20px;
        margin-bottom: 20px;
        font-family: Montserrat, sans-serif;
      }

      #wpStudio .wp-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }

      #wpStudio h3 {
        font-size: 24px;
        margin: 5px 0;
        color: #183B40;
      }

      #wpStudio p {
        color: #183B40;
        font-size: 12px;
      }

      #wpStudio small {
        font-size: 9px;
        letter-spacing: 3px;
      }

      #wpStudio .wp-label {
        font-weight: 600;
        margin: 18px 0 8px;
      }

      #wpStudio button,
      #wpStudio select {
        background: #F4F3EE;
        color: #183B40;
        border: 1px solid #A4C3AD;
        border-radius: 12px;
        padding: 11px 14px;
        font: inherit;
        font-size: 12px;
        cursor: pointer;
      }

      #wpStudio button:disabled {
        opacity: .4;
        cursor: default;
      }

      #wpStudio .wp-history,
      #wpStudio .wp-presets,
      #wpStudio .wp-export {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }

      #wpStudio .wp-presets button.active {
        background: #A4C3AD;
        color: #183B40;
      }

      #wpStudio #wpExport {
        background: #183B40;
        color: #F4F3EE;
        border: none;
      }


      #wpStudio #wpStatus {
        margin-top: 12px;
        opacity: .8;
      }

      @media(max-width: 600px) {
        #wpStudio {
          padding: 15px;
        }

        #wpStudio .wp-presets button {
          flex: 1 1 28%;
        }

        #wpStudio .wp-export > * {
          flex: 1 1 100%;
        }
      }
    `;

    document.head.appendChild(css);

    el("wpUndo").onclick = undo;
    el("wpRedo").onclick = redo;

    el("wpExport").onclick = () => {
      if (typeof window.wandersExportOriginal === "function") {
        window.wandersExportOriginal();
      } else {
        status("El módulo de exportación no cargó. Recarga la página.");
      }
    };

    el("wpDrive").onclick = () => {
      if (typeof window.savePhotoDrive === "function") {
        window.savePhotoDrive();
      }
    };

    panel.querySelectorAll("[data-wp]").forEach(button => {
      button.onclick = () => {
        if (!originalPixels) return;

        panel.querySelectorAll("[data-wp]").forEach(b => {
          b.classList.remove("active");
        });

        button.classList.add("active");
        selectPreset(button.dataset.wp);
      };
    });

    ids.forEach(id => {
      const input = el(id);
      if (!input) return;

      input.addEventListener("change", remember);
    });

    checkSource();
    refreshButtons();

    console.log(
      "Wanders Photography Pro 5.0 — Ready"
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
