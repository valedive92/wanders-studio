
// ==========================================
// WANDERS STUDIO 3.1
// OCEAN VIDEO LAB
// ==========================================

(() => {

  "use strict";

  const init = () => {

    const workspace = document.getElementById("videoWorkspace");
    const video = document.getElementById("videoSource");
    const output = document.getElementById("videoCanvas");

    if (!workspace || !video || !output) return;
    if (workspace.dataset.proReady) return;

    workspace.dataset.proReady = "true";

    const context = output.getContext("2d", {
      willReadFrequently: true
    });

    const $ = id => document.getElementById(id);

    const state = {
      brightness: 0,
      contrast: 0,
      saturation: 0,
      red: 0,
      warmth: 0,
      tint: 0,
      dehaze: 0,
      exposure: 0,
      highlights: 0,
      shadows: 0,
      whites: 0,
      blacks: 0,
      vibrance: 0,
      shHue: 200, shAmt: 0,
      miHue: 40, miAmt: 0,
      hiHue: 40, hiAmt: 0,
      wb: [1, 1, 1],
      ratio: "original",
      quality: 1080,
      speed: 1,
      recording: false,
      previewEnd: null
    };

    const presets = {
      natural: [2, 5, 3, 12, 1, 0, 3],
      shark: [-2, 12, -8, 8, 0, 0, 8],
      tropical: [4, 8, 15, 18, 4, 2, 5],
      deep: [3, 10, 5, 25, 2, 3, 10],
      cinematic: [-4, 18, -10, 12, -3, 0, 12],
      macro: [3, 10, 12, 10, 3, 0, 6]
    };

    // Íconos propios (sin emojis del sistema, que no combinan con la paleta).
    const ICON_PLAY =
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>';
    const ICON_PAUSE =
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>';

    const keys = [
      "brightness",
      "contrast",
      "saturation",
      "red",
      "warmth",
      "tint",
      "dehaze"
    ];

    // Controles nuevos (estilo Lumetri). Los 7 de arriba siguen siendo los de los presets.
    const extraKeys = [
      "exposure", "highlights", "shadows", "whites", "blacks", "vibrance",
      "shHue", "shAmt", "miHue", "miAmt", "hiHue", "hiAmt"
    ];

    const extraDefaults = {
      exposure: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, vibrance: 0,
      shHue: 200, shAmt: 0, miHue: 40, miAmt: 0, hiHue: 40, hiAmt: 0
    };

    const ICON_EYEDROPPER =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4a2.1 2.1 0 0 0-3 0l-3 3-1-1-2 2 1 1-7 7v3h3l7-7 1 1 2-2-1-1 3-3a2.1 2.1 0 0 0 0-3z"/></svg>';

    const clamp = (n, min = 0, max = 255) =>
      Math.max(min, Math.min(max, n));

    // ======================================
    // INTERFAZ
    // ======================================

    const originalControls = document.createElement("div");

    originalControls.hidden = true;

    [...workspace.children].forEach(child => {
      if (child !== video && child !== output) {
        originalControls.appendChild(child);
      }
    });

    const studio = document.createElement("div");

    studio.className = "ovl-studio";

    studio.innerHTML = `

      <div class="ovl-header">

        <div>
          <span class="ovl-eyebrow">VIDEO</span>
          <h2>Ocean Video Lab</h2>
          <p>Underwater color studio</p>
        </div>

        <button class="ovl-primary" id="ovlExport">
          Exportar
        </button>

      </div>

      <div class="ovl-layout">

        <div class="ovl-main">

          <div class="ovl-previews">

            <div class="ovl-preview">
              <span>ORIGINAL</span>
              <div id="ovlOriginal"></div>
            </div>

            <div class="ovl-preview">
              <span>EDITADO</span>
              <div id="ovlEdited"></div>
            </div>

          </div>

          <div class="ovl-player">

            <button id="ovlBack" aria-label="Retroceder 5 segundos">−5 s</button>
            <button id="ovlPlay" aria-label="Reproducir"></button>
            <button id="ovlForward" aria-label="Avanzar 5 segundos">+5 s</button>

            <span id="ovlTime">00:00 / 00:00</span>

          </div>

          <div class="ovl-timeline">

            <div class="ovl-section-title">
              <strong>Línea de tiempo</strong>
              <span id="ovlDuration">0 s</span>
            </div>

            <div id="ovlFilmstrip"></div>

            <input
              id="ovlSeek"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value="0"
            >

            <div class="ovl-trim">

              <label>
                Inicio
                <output id="ovlInLabel">0.00 s</output>
                <input id="ovlIn" type="range"
                  min="0" max="1" step="0.01" value="0">
              </label>

              <label>
                Fin
                <output id="ovlOutLabel">0.00 s</output>
                <input id="ovlOut" type="range"
                  min="0" max="1" step="0.01" value="1">
              </label>

            </div>

            <div class="ovl-actions">
              <button id="ovlPreviewClip">
                Previsualizar recorte
              </button>
              <button id="ovlResetTrim">
                Restablecer recorte
              </button>
            </div>

          </div>

        </div>

        <aside class="ovl-sidebar">

          <div class="ovl-tabs">
            <button data-ovl-tab="magic" class="active">
              ✦ Magic
            </button>
            <button data-ovl-tab="color">
              Color
            </button>
            <button data-ovl-tab="format">
              Formato
            </button>
            <button data-ovl-tab="export">
              Exportar
            </button>
          </div>

          <section data-ovl-panel="magic">

            <h3>Auto Edit de video</h3>

            <p>Corrección automática de color submarino.</p>

            <button id="ovlAuto" class="ovl-primary ovl-wide">
              ✦ Auto Edit
            </button>

            <label class="ovl-control">
              Intensidad
              <output id="ovlIntensityLabel">50%</output>
              <input id="ovlIntensity" type="range"
                min="0" max="100" value="50">
            </label>

            <h3>Ocean Presets</h3>

            <div class="ovl-presets">

              <button data-ovl-preset="natural">Natural</button>
              <button data-ovl-preset="shark">Shark</button>
              <button data-ovl-preset="tropical">Tropical</button>
              <button data-ovl-preset="deep">Deep Ocean</button>
              <button data-ovl-preset="cinematic">Cinematic</button>
              <button data-ovl-preset="macro">Macro</button>

            </div>

          </section>

          <section data-ovl-panel="color" hidden>

            <h3>Balance de blancos</h3>

            <button id="ovlEyedropper" class="ovl-wide">
              ${ICON_EYEDROPPER} Gotero
            </button>

            <p id="ovlEyedropperHint" class="ovl-hint">
              Toca el gotero y luego algo que debería ser blanco o gris en el video.
            </p>

            <button id="ovlWbReset" class="ovl-wide" hidden>
              Quitar balance de blancos
            </button>

            <div id="ovlWbControls"></div>

            <h3>Tono</h3>

            <div id="ovlToneControls"></div>

            <h3>Color</h3>

            <div id="ovlColorControls"></div>

            <h3>Tintes de color</h3>

            <p class="ovl-hint">
              Agrega un tono a las sombras, a los medios o a las luces, como las ruedas de color de Premiere.
            </p>

            <div id="ovlTintControls"></div>

          </section>

          <section data-ovl-panel="format" hidden>

            <h3>Formato de video</h3>

            <div class="ovl-formats">

              <button data-ovl-ratio="original">
                Original
              </button>

              <button data-ovl-ratio="9:16">
                ▯ 9:16 · Reel
              </button>

              <button data-ovl-ratio="16:9">
                ▭ 16:9 · YouTube
              </button>

              <button data-ovl-ratio="1:1">
                □ 1:1 · Post
              </button>

              <button data-ovl-ratio="4:5">
                ▯ 4:5 · Instagram
              </button>

            </div>

            <h3>Velocidad</h3>

            <select id="ovlSpeed">
              <option value="0.5">0.5x · Cámara lenta</option>
              <option value="1" selected>1x · Normal</option>
              <option value="1.5">1.5x</option>
              <option value="2">2x · Rápido</option>
            </select>

          </section>

          <section data-ovl-panel="export" hidden>

            <h3>Audio</h3>

            <label class="ovl-check">
              <input id="ovlAudio" type="checkbox" checked>
              Conservar audio original
            </label>


          </section>

          <button id="ovlReset" class="ovl-wide">
            Restablecer edición
          </button>

          <div id="ovlStatus" role="status"></div>

        </aside>

      </div>

    `;

    workspace.replaceChildren(studio, originalControls);

    $("ovlOriginal").appendChild(video);
    $("ovlEdited").appendChild(output);

    video.controls = false;
    video.playsInline = true;

    // ======================================
    // CONTROLES DE COLOR
    // ======================================

    const groups = {
      ovlWbControls: [
        ["warmth", "Temperatura", -50, 50],
        ["tint", "Matiz", -50, 50]
      ],
      ovlToneControls: [
        ["exposure", "Exposición", -100, 100],
        ["brightness", "Brillo", -50, 50],
        ["contrast", "Contraste", -50, 80],
        ["highlights", "Altas luces", -100, 100],
        ["shadows", "Sombras", -100, 100],
        ["whites", "Blancos", -100, 100],
        ["blacks", "Negros", -100, 100]
      ],
      ovlColorControls: [
        ["saturation", "Saturación", -100, 100],
        ["vibrance", "Intensidad", -100, 100],
        ["red", "Recuperación de rojos", 0, 100],
        ["dehaze", "Eliminar neblina", 0, 100]
      ],
      ovlTintControls: [
        ["shHue", "Sombras · color", 0, 360, "hue"],
        ["shAmt", "Sombras · cantidad", 0, 100],
        ["miHue", "Medios · color", 0, 360, "hue"],
        ["miAmt", "Medios · cantidad", 0, 100],
        ["hiHue", "Luces · color", 0, 360, "hue"],
        ["hiAmt", "Luces · cantidad", 0, 100]
      ]
    };

    Object.entries(groups).forEach(([containerId, list]) => {

      list.forEach(([key, name, min, max, kind]) => {

        const label = document.createElement("label");

        label.className = "ovl-control";

        label.innerHTML = `
          ${name}
          <output id="ovlValue-${key}">${state[key]}</output>
          <input type="range"
            id="ovlControl-${key}"
            class="${kind === "hue" ? "ovl-hue" : ""}"
            min="${min}" max="${max}" value="${state[key]}">
        `;

        $(containerId).appendChild(label);

        $(`ovlControl-${key}`).oninput = event => {

          state[key] = Number(event.target.value);

          $(`ovlValue-${key}`).textContent = state[key];

          render();

        };

      });

    });

    function syncControls() {

      keys.concat(extraKeys).forEach(key => {

        $(`ovlControl-${key}`).value = state[key];

        $(`ovlValue-${key}`).textContent = state[key];

      });

      $("ovlWbReset").hidden = state.wb.every(g => g === 1);

    }

    function setStatus(message) {

      $("ovlStatus").textContent = message;

    }

    // ======================================
    // MOTOR DE COLOR SUBMARINO
    // ======================================

    function dimensions(quality) {

      let sw = video.videoWidth;
      let sh = video.videoHeight;

      if (!sw || !sh) return null;

      if (state.ratio !== "original") {

        const [a, b] = state.ratio.split(":").map(Number);

        const ratio = a / b;

        if (sw / sh > ratio) {
          sw = sh * ratio;
        } else {
          sh = sw / ratio;
        }

      }

      const limit = quality * 16 / 9;

      const scale = Math.min(
        1,
        limit / Math.max(sw, sh),
        quality / Math.min(sw, sh)
      );

      return {
        sw,
        sh,
        width: Math.max(2, Math.floor(sw * scale / 2) * 2),
        height: Math.max(2, Math.floor(sh * scale / 2) * 2)
      };

    }

    // ======================================
    // BALANCE DE BLANCOS (GOTERO) Y TONO
    // ======================================

    // Tablas para trabajar la luz de forma física (lineal) sin calcular potencias por pixel.
    const toLinear = new Float32Array(256);

    for (let i = 0; i < 256; i++) {
      const v = i / 255;
      toLinear[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }

    const fromLinear = v => {
      v = Math.max(0, Math.min(1, v));
      return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
    };

    function wbTables() {

      return state.wb.map(gain => {

        const table = new Uint8Array(256);

        for (let v = 0; v < 256; v++) {
          table[v] = fromLinear(toLinear[v] * gain);
        }

        return table;
      });
    }

    const smooth = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    // Curva de tono: exposición, altas luces, sombras, blancos y negros.
    function toneTable() {

      const table = new Uint8Array(256);
      const stops = Math.pow(2, state.exposure / 50);
      const identity =
        !state.exposure && !state.highlights && !state.shadows &&
        !state.whites && !state.blacks;

      for (let v = 0; v < 256; v++) {

        if (identity) {
          table[v] = v;
          continue;
        }

        let x = fromLinear(toLinear[v] * stops) / 255;

        x += state.shadows / 100 * 0.25 * Math.pow(1 - x, 2) * (x < 0.75 ? 1 : 0);
        x += state.highlights / 100 * 0.25 * x * x * (x > 0.25 ? 1 : 0);
        x += state.whites / 100 * 0.15 * smooth(0.55, 1, x);
        x += state.blacks / 100 * 0.15 * (1 - smooth(0, 0.45, x));

        table[v] = Math.round(clamp(x * 255));
      }

      return table;
    }

    function hueVector(hue) {

      // Color puro de ese tono, centrado en gris, para sumarlo como tinte.
      const h = (hue % 360) / 60;
      const c = 1;
      const x = 1 - Math.abs((h % 2) - 1);
      const [r, g, b] =
        h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] :
        h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
      const mean = (r + g + b) / 3;

      return [r - mean, g - mean, b - mean];
    }

    // Para exportar: la misma matemática del preview, convertida a curvas de FFmpeg.
    const curveString = table => {
      const points = [];

      for (let i = 0; i <= 32; i++) {
        const x = i / 32;
        const y = table[Math.round(x * 255)] / 255;

        points.push(x.toFixed(4) + "/" + y.toFixed(4));
      }

      return points.join(" ");
    };

    window.wandersVideoColor = {

      active() {
        return {
          wb: state.wb.some(g => g !== 1),
          tone: state.exposure || state.highlights || state.shadows ||
                state.whites || state.blacks,
          vibrance: state.vibrance,
          tint: state.shAmt || state.miAmt || state.hiAmt
        };
      },

      wbCurves() {
        const [r, g, b] = wbTables();

        return {r: curveString(r), g: curveString(g), b: curveString(b)};
      },

      toneCurve() {
        return curveString(toneTable());
      },

      vibrance() {
        return state.vibrance / 100;
      },

      // Tintes de color como curvas por canal (con el valor del canal como guía de luz).
      tintCurves() {
        const vs = hueVector(state.shHue);
        const vm = hueVector(state.miHue);
        const vh = hueVector(state.hiHue);
        const as = state.shAmt / 100 * 60;
        const am = state.miAmt / 100 * 60;
        const ah = state.hiAmt / 100 * 60;
        const tables = [0, 1, 2].map(channel => {
          const table = new Uint8Array(256);

          for (let i = 0; i < 256; i++) {
            const lum = i / 255;
            const wSh = (1 - lum) * (1 - lum);
            const wHi = lum * lum;
            const wMi = Math.max(0, 1 - wSh - wHi);

            table[i] = Math.round(clamp(
              i + as * wSh * vs[channel] + am * wMi * vm[channel] + ah * wHi * vh[channel]
            ));
          }

          return curveString(table);
        });

        return {r: tables[0], g: tables[1], b: tables[2]};
      }
    };

    // ----- Gotero -----

    let picking = false;

    function pickAt(event, fromCanvas) {

      const element = event.currentTarget;
      const vw = video.videoWidth;
      const vh = video.videoHeight;

      if (!vw || !vh || video.readyState < 2) return;

      const rect = element.getBoundingClientRect();
      const contentW = fromCanvas ? output.width : vw;
      const contentH = fromCanvas ? output.height : vh;
      const scale = Math.min(rect.width / contentW, rect.height / contentH);
      const shownW = contentW * scale;
      const shownH = contentH * scale;
      const fx = (event.clientX - rect.left - (rect.width - shownW) / 2) / shownW;
      const fy = (event.clientY - rect.top - (rect.height - shownH) / 2) / shownH;

      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;

      let sx = fx * vw;
      let sy = fy * vh;

      if (fromCanvas) {
        const d = dimensions(720);

        sx = (vw - d.sw) / 2 + fx * d.sw;
        sy = (vh - d.sh) / 2 + fy * d.sh;
      }

      // Promedio de una zona pequeña, para no depender de un solo pixel con ruido.
      const n = Math.max(5, Math.round(Math.min(vw, vh) / 100));
      const sample = document.createElement("canvas");

      sample.width = sample.height = n;

      const c = sample.getContext("2d", {willReadFrequently: true});

      c.drawImage(video, sx - n / 2, sy - n / 2, n, n, 0, 0, n, n);

      const data = c.getImageData(0, 0, n, n).data;
      let r = 0, g = 0, b = 0;

      for (let i = 0; i < data.length; i += 4) {
        r += toLinear[data[i]];
        g += toLinear[data[i + 1]];
        b += toLinear[data[i + 2]];
      }

      const count = data.length / 4;

      r /= count; g /= count; b /= count;

      if (r < 0.002 || g < 0.002 || b < 0.002) {
        setStatus("Ese punto está muy oscuro. Toca algo más claro.");
        return;
      }

      // El punto elegido se vuelve gris neutro conservando su brillo.
      const lum = r * 0.2126 + g * 0.7152 + b * 0.0722;
      const limit = g => Math.max(0.35, Math.min(8, g));

      state.wb = [limit(lum / r), limit(lum / g), limit(lum / b)];

      stopPicking();
      syncControls();
      render();
      setStatus("✓ Balance de blancos aplicado");
    }

    const pickTargets = () => [
      [$("ovlOriginal"), false],
      [$("ovlEdited"), true]
    ];

    const pickHandlers = new Map();

    function startPicking() {

      if (video.readyState < 2) {
        setStatus("Primero carga un video.");
        return;
      }

      picking = true;
      $("ovlEyedropper").classList.add("active");
      $("ovlEyedropperHint").textContent =
        "Toca en el video algo que debería ser blanco o gris (arena, una nube, un tanque).";

      pickTargets().forEach(([element, fromCanvas]) => {
        const handler = event => pickAt(event, fromCanvas);

        pickHandlers.set(element, handler);
        element.style.cursor = "crosshair";
        element.addEventListener("click", handler);
      });

      // El video queda a la vista para poder tocarlo.
      const preview = $("ovlOriginal") || $("ovlEdited");
      if (preview && preview.scrollIntoView) preview.scrollIntoView({ block: "center", behavior: "smooth" });
    }

    function stopPicking() {

      picking = false;
      $("ovlEyedropper").classList.remove("active");
      $("ovlEyedropperHint").textContent =
        "Toca el gotero y luego algo que debería ser blanco o gris en el video.";

      pickHandlers.forEach((handler, element) => {
        element.style.cursor = "";
        element.removeEventListener("click", handler);
      });

      pickHandlers.clear();
    }

    $("ovlEyedropper").onclick = () => picking ? stopPicking() : startPicking();

    $("ovlWbReset").onclick = () => {

      state.wb = [1, 1, 1];
      syncControls();
      render();
      setStatus("Balance de blancos quitado");
    };

    function render() {

      if (video.readyState < 2) return;

      const quality = state.recording ? state.quality : 720;

      const d = dimensions(quality);

      if (!d) return;

      if (output.width !== d.width) {
        output.width = d.width;
      }

      if (output.height !== d.height) {
        output.height = d.height;
      }

      context.drawImage(
        video,
        (video.videoWidth - d.sw) / 2,
        (video.videoHeight - d.sh) / 2,
        d.sw,
        d.sh,
        0,
        0,
        d.width,
        d.height
      );

      const image = context.getImageData(
        0, 0, d.width, d.height
      );

      const pixels = image.data;

      const saturation = 1 + state.saturation / 100;

      const brightness = state.brightness * 1.5;

      const warmth = state.warmth * 0.8;

      const red = state.red / 100;

      const tint = state.tint * 0.5;

      const contrast =
        (259 * (state.contrast + 255)) /
        (255 * (259 - state.contrast));

      const haze = 1 + state.dehaze / 250;

      const [wbR, wbG, wbB] = wbTables();
      const useWb = state.wb.some(g => g !== 1);
      const tone = toneTable();
      const vibrance = state.vibrance / 100;
      const useTint = state.shAmt || state.miAmt || state.hiAmt;
      const tintSh = hueVector(state.shHue);
      const tintMi = hueVector(state.miHue);
      const tintHi = hueVector(state.hiHue);
      const ampSh = state.shAmt / 100 * 60;
      const ampMi = state.miAmt / 100 * 60;
      const ampHi = state.hiAmt / 100 * 60;

      for (let i = 0; i < pixels.length; i += 4) {

        let r = pixels[i];
        let g = pixels[i + 1];
        let b = pixels[i + 2];

        if (useWb) {
          r = wbR[r];
          g = wbG[g];
          b = wbB[b];
        }

        const missing = Math.max(0, (g + b) / 2 - r);

        r += missing * red * 1.05;

        r += warmth + tint * 0.5;
        g -= tint;
        b -= warmth * 0.7;

        r = contrast * (r - 128) + 128 + brightness;
        g = contrast * (g - 128) + 128 + brightness;
        b = contrast * (b - 128) + 128 + brightness;

        const gray = r * .299 + g * .587 + b * .114;

        r = gray + (r - gray) * saturation;
        g = gray + (g - gray) * saturation;
        b = gray + (b - gray) * saturation;

        r = tone[clamp(Math.round((r - 128) * haze + 128))];
        g = tone[clamp(Math.round((g - 128) * haze + 128))];
        b = tone[clamp(Math.round((b - 128) * haze + 128))];

        if (vibrance) {
          // Intensidad: sube más los colores apagados que los ya saturados.
          const top = Math.max(r, g, b);
          const low = Math.min(r, g, b);
          const sat = top ? (top - low) / top : 0;
          const mix = 1 + vibrance * (1 - sat);
          const mid = (r + g + b) / 3;

          r = mid + (r - mid) * mix;
          g = mid + (g - mid) * mix;
          b = mid + (b - mid) * mix;
        }

        if (useTint) {
          const lum = (r * .299 + g * .587 + b * .114) / 255;
          const wSh = (1 - lum) * (1 - lum);
          const wHi = lum * lum;
          const wMi = Math.max(0, 1 - wSh - wHi);

          r += ampSh * wSh * tintSh[0] + ampMi * wMi * tintMi[0] + ampHi * wHi * tintHi[0];
          g += ampSh * wSh * tintSh[1] + ampMi * wMi * tintMi[1] + ampHi * wHi * tintHi[1];
          b += ampSh * wSh * tintSh[2] + ampMi * wMi * tintMi[2] + ampHi * wHi * tintHi[2];
        }

        pixels[i] = clamp(r);
        pixels[i + 1] = clamp(g);
        pixels[i + 2] = clamp(b);

      }

      if (window.wandersLook) window.wandersLook.apply(pixels);

      context.putImageData(image, 0, 0);

    }

    // ======================================
    // MAGIC EDIT AUTOMATICO
    // ======================================

    function autoColor() {

      if (video.readyState < 2) return;

      const sample = document.createElement("canvas");

      sample.width = 96;
      sample.height = 54;

      const c = sample.getContext("2d");

      c.drawImage(video, 0, 0, 96, 54);

      const data = c.getImageData(0, 0, 96, 54).data;

      let r = 0;
      let g = 0;
      let b = 0;

      const count = data.length / 4;

      for (let i = 0; i < data.length; i += 4) {

        r += data[i];
        g += data[i + 1];
        b += data[i + 2];

      }

      r /= count;
      g /= count;
      b /= count;

      const intensity = Number($("ovlIntensity").value) / 100;

      const missing = Math.max(0, (g + b) / 2 - r);

      const luminance = r * .299 + g * .587 + b * .114;

      state.red = Math.round(
        clamp(missing * 0.8, 0, 65) * intensity
      );

      state.brightness = Math.round(
        clamp((115 - luminance) * .15, -8, 15) * intensity
      );

      state.contrast = Math.round(12 * intensity);

      state.saturation = Math.round(10 * intensity);

      state.warmth = Math.round(
        clamp((b - r) * .08, 0, 10) * intensity
      );

      state.tint = Math.round(
        clamp((g - b) * .15, -5, 12) * intensity
      );

      state.dehaze = Math.round(12 * intensity);

      syncControls();

      render();

      setStatus("✦ Auto Edit aplicado");

    }

    $("ovlAuto").onclick = autoColor;

    $("ovlIntensity").oninput = event => {

      $("ovlIntensityLabel").textContent =
        event.target.value + "%";

      autoColor();

    };

    studio.querySelectorAll("[data-ovl-preset]").forEach(button => {

      button.onclick = () => {

        const preset = presets[button.dataset.ovlPreset];

        keys.forEach((key, i) => {

          state[key] = preset[i];

        });

        syncControls();

        render();

        setStatus("Filtro aplicado: " + button.textContent.trim());

      };

    });

    // ======================================
    // NAVEGACION DE HERRAMIENTAS
    // ======================================

    studio.querySelectorAll("[data-ovl-tab]").forEach(button => {

      button.onclick = () => {

        const tab = button.dataset.ovlTab;

        studio.querySelectorAll("[data-ovl-tab]").forEach(b => {

          b.classList.toggle("active", b === button);

        });

        studio.querySelectorAll("[data-ovl-panel]").forEach(panel => {

          panel.hidden = panel.dataset.ovlPanel !== tab;

        });

      };

    });

    studio.querySelectorAll("[data-ovl-ratio]").forEach(button => {

      button.onclick = () => {

        state.ratio = button.dataset.ovlRatio;

        studio.querySelectorAll("[data-ovl-ratio]").forEach(b => {

          b.classList.toggle("active", b === button);

        });

        updateResolution();

        render();

      };

    });

    $("ovlSpeed").onchange = event => {

      state.speed = Number(event.target.value);

      video.playbackRate = state.speed;

    };

    function updateResolution() {}

    $("ovlReset").onclick = () => {

      keys.forEach(key => state[key] = 0);

      Object.assign(state, extraDefaults);

      state.wb = [1, 1, 1];

      state.ratio = "original";
      state.speed = 1;

      video.playbackRate = 1;

      $("ovlSpeed").value = "1";

      syncControls();

      updateResolution();

      render();

      setStatus("Edición restablecida");

    };

    // ======================================
    // REPRODUCTOR
    // ======================================

    function formatTime(seconds) {

      seconds = Math.max(0, Math.floor(seconds || 0));

      return (
        String(Math.floor(seconds / 60)).padStart(2, "0") +
        ":" +
        String(seconds % 60).padStart(2, "0")
      );

    }

    function updatePlayer() {

      $("ovlTime").textContent =
        formatTime(video.currentTime) +
        " / " +
        formatTime(video.duration);

      $("ovlSeek").value = video.currentTime;

      $("ovlPlay").innerHTML = video.paused ? ICON_PLAY : ICON_PAUSE;
      $("ovlPlay").setAttribute("aria-label", video.paused ? "Reproducir" : "Pausar");

    }

    $("ovlPlay").innerHTML = ICON_PLAY;

    $("ovlPlay").onclick = async () => {

      if (state.recording) return;

      if (video.paused) {

        if (video.ended) video.currentTime = 0;

        try {
          await video.play();
        } catch (error) {
          setStatus(error.message);
        }

      } else {

        video.pause();

      }

      updatePlayer();

    };

    $("ovlBack").onclick = () => {

      if (!state.recording) {
        video.currentTime = Math.max(0, video.currentTime - 5);
      }

    };

    $("ovlForward").onclick = () => {

      if (!state.recording) {
        video.currentTime = Math.min(
          video.duration,
          video.currentTime + 5
        );
      }

    };

    $("ovlSeek").oninput = event => {

      if (!state.recording) {
        video.currentTime = Number(event.target.value);
      }

    };

    // ======================================
    // LINEA DE TIEMPO Y RECORTE
    // ======================================

    function updateTrim() {

      const start = Number($("ovlIn").value);
      const end = Number($("ovlOut").value);

      $("ovlInLabel").textContent = start.toFixed(2) + " s";

      $("ovlOutLabel").textContent = end.toFixed(2) + " s";

      $("ovlDuration").textContent =
        Math.max(0, end - start).toFixed(2) + " s";

    }

    $("ovlIn").oninput = () => {

      if (state.recording) return;

      $("ovlIn").value = Math.min(
        Number($("ovlIn").value),
        Math.max(0, Number($("ovlOut").value) - .1)
      );

      video.currentTime = Number($("ovlIn").value);

      updateTrim();

    };

    $("ovlOut").oninput = () => {

      if (state.recording) return;

      $("ovlOut").value = Math.min(
        video.duration,
        Math.max(
          Number($("ovlOut").value),
          Number($("ovlIn").value) + .1
        )
      );

      video.currentTime = Number($("ovlOut").value);

      updateTrim();

    };

    $("ovlResetTrim").onclick = () => {

      if (state.recording) return;

      $("ovlIn").value = 0;

      $("ovlOut").value = video.duration;

      updateTrim();

    };

    async function seek(time) {

      if (Math.abs(video.currentTime - time) < .01) return;

      await new Promise((resolve, reject) => {

        const done = () => {

          clearTimeout(timer);

          resolve();

        };

        const timer = setTimeout(() => {

          video.removeEventListener("seeked", done);

          reject(new Error("No se pudo posicionar el video."));

        }, 5000);

        video.addEventListener("seeked", done, { once: true });

        video.currentTime = time;

      });

    }

    $("ovlPreviewClip").onclick = async () => {

      if (state.recording) return;

      try {

        video.pause();

        await seek(Number($("ovlIn").value));

        state.previewEnd = Number($("ovlOut").value);

        await video.play();

      } catch (error) {

        setStatus(error.message);

      }

    };

    // ======================================
    // MINIATURAS DE LA LINEA DE TIEMPO
    // ======================================

    let filmstripVersion = 0;

    async function buildFilmstrip() {

      const version = ++filmstripVersion;

      const strip = $("ovlFilmstrip");

      strip.replaceChildren();

      if (!video.src) return;

      const temp = document.createElement("video");

      temp.muted = true;
      temp.preload = "auto";
      temp.playsInline = true;

      const waitFor = (event, action) => new Promise((resolve, reject) => {

        const done = () => {

          clearTimeout(timer);

          resolve();

        };

        const timer = setTimeout(() => {

          temp.removeEventListener(event, done);

          reject(new Error("Miniaturas no disponibles"));

        }, 4000);

        temp.addEventListener(event, done, { once: true });

        action();

      });

      try {

        await waitFor("loadeddata", () => {

          temp.src = video.src;

          temp.load();

        });

        for (let i = 0; i < 8; i++) {

          if (version !== filmstripVersion) return;

          const time = Math.max(
            0,
            Math.min(
              temp.duration - .05,
              temp.duration * i / 8
            )
          );

          if (Math.abs(temp.currentTime - time) > .01) {

            await waitFor("seeked", () => {

              temp.currentTime = time;

            });

          }

          const thumbnail = document.createElement("canvas");

          thumbnail.width = 120;
          thumbnail.height = 72;

          const c = thumbnail.getContext("2d");

          const scale = Math.max(
            120 / temp.videoWidth,
            72 / temp.videoHeight
          );

          const w = temp.videoWidth * scale;
          const h = temp.videoHeight * scale;

          c.drawImage(
            temp,
            (120 - w) / 2,
            (72 - h) / 2,
            w,
            h
          );

          thumbnail.onclick = () => {

            if (!state.recording) video.currentTime = time;

          };

          strip.appendChild(thumbnail);

        }

      } catch (error) {

        if (version === filmstripVersion) {

          strip.textContent = "Usa la barra para navegar el clip.";

        }

      } finally {

        temp.removeAttribute("src");

        temp.load();

      }

    }

    // ======================================
    // CARGA DE VIDEO
    // ======================================

    function onVideoLoaded() {

      if (!Number.isFinite(video.duration)) return;

      ["ovlSeek", "ovlIn", "ovlOut"].forEach(id => {

        $(id).max = video.duration;

      });

      $("ovlSeek").value = 0;
      $("ovlIn").value = 0;
      $("ovlOut").value = video.duration;

      state.previewEnd = null;

      video.playbackRate = state.speed;

      updatePlayer();

      updateTrim();

      updateResolution();

      render();

      buildFilmstrip();

    }

    video.addEventListener("loadeddata", onVideoLoaded);

    // Algunos navegadores (sobre todo en iPhone) no entregan imagen hasta
    // que el video "se mueve" un poquito: se fuerza el primer cuadro.
    video.addEventListener("loadeddata", () => {
      if (video.currentTime === 0 && video.paused) {
        try { video.currentTime = 0.01; } catch (e) { /* sin acción */ }
      }
    });

    video.addEventListener("canplay", render);
    video.addEventListener("playing", render);

    video.addEventListener("seeked", render);

    video.addEventListener("timeupdate", updatePlayer);

    video.addEventListener("pause", updatePlayer);

    video.addEventListener("play", updatePlayer);

    // ======================================
    // EXPORTACION DE VIDEO
    // ======================================

    // La exportación del video la hace cinema-engine.js (botón #ovlExport).

    // ======================================
    // COMPATIBILIDAD CON WANDERS 3.0
    // ======================================

    // Sustituye el renderizador anterior para evitar
    // que ambos motores dibujen sobre el mismo canvas.

    if (typeof window.drawVideo === "function") {

      window.drawVideo = () => {};

    }

    // Reel Studio conserva el formato vertical.

    document.querySelectorAll("#reels button").forEach(button => {

      button.addEventListener("click", () => {

        state.ratio = "9:16";

        updateResolution();

        render();

      });

    });

    // ======================================
    // CICLO DE REPRODUCCION
    // ======================================

    // Si el video suena pero la imagen sigue negra, se avisa en vez de quedarse mudo.
    let blackFrames = 0;
    let blackWarned = false;

    function watchBlack() {

      if (blackWarned || video.currentTime < 0.5 || output.width < 8) return;

      let dark = true;

      try {
        const d = context.getImageData(
          Math.floor(output.width / 2) - 4, Math.floor(output.height / 2) - 4, 8, 8
        ).data;

        for (let i = 0; i < d.length; i += 4) {
          if (d[i] + d[i + 1] + d[i + 2] > 12) { dark = false; break; }
        }
      } catch (e) {
        return;
      }

      blackFrames = dark ? blackFrames + 1 : 0;

      if (blackFrames > 150) {
        blackWarned = true;
        setStatus(
          "El video suena pero la imagen no se muestra: este navegador no puede decodificar su video (suele pasar con HEVC de iPhone en Windows)."
        );

        if (typeof window.wandersMakePreviewProxy === "function" && !$("ovlProxyBtn")) {
          const button = document.createElement("button");
          button.id = "ovlProxyBtn";
          button.type = "button";
          button.textContent = "Crear vista previa compatible";
          button.style.cssText =
            "display:block;margin:8px 0;min-height:44px;padding:0 16px;border-radius:12px;" +
            "border:1px solid #648C76;background:#183B40;color:#F4F3EE;font:600 14px Montserrat,sans-serif;cursor:pointer";
          $("ovlStatus").after(button);
          button.addEventListener("click", async () => {
            button.disabled = true;
            const ok = await window.wandersMakePreviewProxy(video);
            if (ok) { button.remove(); blackFrames = 0; blackWarned = false; }
            else button.disabled = false;
          });
        }
      }
    }

    video.addEventListener("loadstart", () => { blackFrames = 0; blackWarned = false; $("ovlProxyBtn")?.remove(); });

    function loop() {

      if (!video.paused && !video.ended) {

        render();

        watchBlack();

        if (
          state.previewEnd !== null &&
          video.currentTime >= state.previewEnd
        ) {

          video.pause();

          state.previewEnd = null;

        }

      }

      requestAnimationFrame(loop);

    }

    if (window.wandersLook) {
      const colorPanel = document.querySelector('[data-ovl-panel="color"]');
      const toneTitle = [...colorPanel.querySelectorAll("h3")].find(h => h.textContent.trim() === "Tono");

      // Primero el gotero (balance de blancos); después histograma y curva.
      window.wandersLook.mount(colorPanel, {
        canvas: output, redraw: render, interval: 400, before: toneTitle
      });
    }

    syncControls();

    if (video.readyState >= 2) onVideoLoaded();

    loop();

    console.log("Ocean Video Lab 3.1 — Ready");

  };

  if (document.readyState === "loading") {

    document.addEventListener("DOMContentLoaded", init);

  } else {

    init();

  }

})();

