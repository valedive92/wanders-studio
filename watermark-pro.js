
// ==========================================
// WANDERS STUDIO 3.4
// WATERMARK STUDIO PRO
// ==========================================

(() => {

  "use strict";

  const $ = id => document.getElementById(id);

  const STORAGE = "wanders-watermark-v1";

  const defaults = {

    enabled: false,
    text: "Wanders by Vale",
    opacity: 65,
    size: 4,
    position: "br",
    color: "#ffffff",
    font: "signature",
    mode: "text",
    logo: ""

  };

  let settings = { ...defaults };

  let logoImage = null;

  let sourceCanvas = null;

  let previewTimer = null;

  // ==========================================
  // PREFERENCIAS
  // ==========================================

  try {

    settings = {

      ...defaults,

      ...JSON.parse(
        localStorage.getItem(STORAGE) || "{}"
      )

    };

  } catch (_) {}

  function saveSettings() {

    try {

      localStorage.setItem(

        STORAGE,

        JSON.stringify(settings)

      );

    } catch (_) {

      status("No se pudieron guardar las preferencias.");

    }

  }

  function status(message) {

    if ($("wmStatus")) {

      $("wmStatus").textContent = message;

    }

  }

  // ==========================================
  // LOCALIZAR EDITOR DE FOTOS
  // ==========================================

  function findPhotoCanvas() {

    const ids = [

      "photoCanvas",
      "imageCanvas",
      "editCanvas",
      "editorCanvas",
      "canvasPhoto",
      "photoEditorCanvas",
      "canvas"

    ];

    for (const id of ids) {

      const element = $(id);

      if (element instanceof HTMLCanvasElement) {

        return element;

      }

    }

    const candidates = [

      ...document.querySelectorAll("canvas")

    ].filter(canvas => {

      const name = (

        canvas.id + " " + canvas.className

      ).toLowerCase();

      return !/video|reel|original|preview|ovl|watermark/.test(name);

    });

    return candidates.length === 1

      ? candidates[0]

      : null;

  }

  // ==========================================
  // ESTILOS
  // ==========================================

  function installStyles() {

    const style = document.createElement("style");

    style.textContent = `

      #wmStudio {

        background: #102f40;
        color: #f2f8fa;
        border: 1px solid rgba(145,176,191,.25);
        border-radius: 18px;
        padding: 18px;
        margin: 20px 0;
        width: 100%;
        box-sizing: border-box;

      }

      #wmStudio * {

        box-sizing: border-box;

      }

      .wm-heading {

        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;

      }

      .wm-heading h3 {

        margin: 5px 0;
        font-size: 21px;

      }

      .wm-eyebrow {

        color: #62dad5;
        font-size: 10px;
        letter-spacing: 2px;

      }

      .wm-switch {

        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;

      }

      .wm-switch input {

        width: 20px;
        height: 20px;
        accent-color: #62dad5;

      }

      #wmControls[hidden] {

        display: none !important;

      }

      #wmControls {

        margin-top: 18px;

      }

      #wmStudio label {

        font-size: 12px;
        color: #c0d5df;

      }

      #wmStudio input[type="text"],
      #wmStudio select {

        width: 100%;
        padding: 12px;
        border: 1px solid #315566;
        border-radius: 10px;
        background: #071c29;
        color: white;
        font-family: inherit;
        font-size: 16px;
        margin: 8px 0 14px;

      }

      #wmStudio input[type="range"] {

        width: 100%;
        accent-color: #62dad5;
        margin: 10px 0 20px;

      }

      #wmStudio button {

        background: #173e50;
        color: #f2f8fa;
        border: 1px solid #315566;
        border-radius: 10px;
        padding: 11px 14px;
        cursor: pointer;
        font-family: inherit;

      }

      #wmStudio button.active {

        border-color: #62dad5;
        color: #62dad5;

      }

      #wmStudio .wm-primary {

        background: #62dad5;
        color: #071c29;
        font-weight: 600;

      }

      .wm-row {

        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin: 10px 0 18px;

      }

      .wm-row button {

        flex: 1;

      }

      .wm-range-heading {

        display: flex;
        justify-content: space-between;
        align-items: center;

      }

      .wm-range-heading span {

        color: #62dad5;
        font-size: 12px;

      }

      .wm-grid {

        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;

      }

      #wmPreview {

        display: block;
        max-width: 100%;
        max-height: 500px;
        width: auto;
        height: auto;
        margin: 15px auto;
        border-radius: 12px;

      }

      .wm-preview-wrap {

        background: #071c29;
        border-radius: 14px;
        padding: 10px;
        margin: 14px 0;

      }

      #wmStatus {

        color: #62dad5;
        font-size: 12px;
        margin: 10px 0;

      }

      .wm-description {

        color: #91b0bf;
        font-size: 12px;
        line-height: 1.5;

      }

      #wmLogoThumb {

        max-width: 130px;
        max-height: 70px;
        margin: 10px 0;
        object-fit: contain;

      }

      #wmLogoInput {

        max-width: 100%;
        margin: 12px 0;
        color: #c0d5df;

      }

      #wmStudio [hidden] {

        display: none !important;

      }

      @media(max-width:600px) {

        #wmStudio {

          padding: 13px;

        }

        .wm-grid {

          grid-template-columns: 1fr;

        }

        .wm-heading h3 {

          font-size: 18px;

        }

      }

    `;

    document.head.appendChild(style);

  }

  // ==========================================
  // INTERFAZ
  // ==========================================

  function installInterface() {

    const panel = document.createElement("section");

    panel.id = "wmStudio";

    panel.innerHTML = `

      <div class="wm-heading">

        <div>

          <span class="wm-eyebrow">
            WANDERS STUDIO 3.4
          </span>

          <h3>Watermark Studio</h3>

        </div>

        <label class="wm-switch">

          <input type="checkbox" id="wmEnabled">

          Activar

        </label>

      </div>

      <p class="wm-description">

        Tu fotografía, tu firma.
        Personaliza tu marca de agua antes de exportar.

      </p>

      <div id="wmControls" hidden>

        <label>Tipo de marca</label>

        <div class="wm-row">

          <button data-wm-mode="text">
            Firma de texto
          </button>

          <button data-wm-mode="logo">
            Mi logotipo
          </button>

        </div>

        <div id="wmTextPanel">

          <label>Texto personalizado</label>

          <input type="text"
            id="wmText"
            maxlength="100"
            placeholder="Wanders by Vale">

          <div class="wm-grid">

            <div>

              <label>Tipografía</label>

              <select id="wmFont">

                <option value="signature">
                  Signature
                </option>

                <option value="modern">
                  Modern
                </option>

                <option value="classic">
                  Classic
                </option>

                <option value="bold">
                  Bold
                </option>

                <option value="minimal">
                  Minimal
                </option>

              </select>

            </div>

            <div>

              <label>Color</label>

              <select id="wmColor">

                <option value="#ffffff">
                  Blanco
                </option>

                <option value="#000000">
                  Negro
                </option>

                <option value="#62dad5">
                  Ocean
                </option>

              </select>

            </div>

          </div>

        </div>

        <div id="wmLogoPanel" hidden>

          <label>Subir logotipo PNG</label>

          <input type="file"
            id="wmLogoInput"
            accept="image/png">

          <img id="wmLogoThumb"
            alt="Mi logotipo"
            hidden>

          <button id="wmRemoveLogo">
            Quitar logotipo
          </button>

          <p class="wm-description">

            Utiliza un PNG con fondo transparente.

          </p>

        </div>

        <div class="wm-range-heading">

          <label>Transparencia / Opacidad</label>

          <span id="wmOpacityValue">65%</span>

        </div>

        <input type="range"
          id="wmOpacity"
          min="10"
          max="100">

        <div class="wm-range-heading">

          <label>Tamaño</label>

          <span id="wmSizeValue">4%</span>

        </div>

        <input type="range"
          id="wmSize"
          min="1"
          max="20"
          step="0.5">

        <label>Posición</label>

        <div class="wm-row">

          <button data-wm-position="tl">↖</button>

          <button data-wm-position="tr">↗</button>

          <button data-wm-position="bl">↙</button>

          <button data-wm-position="br">↘</button>

          <button data-wm-position="center">◎</button>

        </div>

        <label>Vista previa</label>

        <div class="wm-preview-wrap">

          <canvas id="wmPreview"></canvas>

        </div>

        <div class="wm-row">

          <button id="wmRefresh">
            Actualizar vista previa
          </button>

          <button id="wmReset">
            Restablecer
          </button>

        </div>

        <button id="wmSavePreferences">

          Guardar mi firma

        </button>

      </div>

      <div class="wm-row">

        <button id="wmExport" class="wm-primary">

          Descargar fotografía

        </button>

      </div>

      <div id="wmStatus"></div>

    `;

    sourceCanvas.after(panel);

    bindControls();

    syncControls();

  }

  // ==========================================
  // CONTROLES
  // ==========================================

  function syncControls() {

    $("wmEnabled").checked = settings.enabled;

    $("wmText").value = settings.text;

    $("wmOpacity").value = settings.opacity;

    $("wmSize").value = settings.size;

    $("wmFont").value = settings.font;

    $("wmColor").value = settings.color;

    $("wmControls").hidden = !settings.enabled;

    $("wmTextPanel").hidden = settings.mode !== "text";

    $("wmLogoPanel").hidden = settings.mode !== "logo";

    $("wmOpacityValue").textContent =

      settings.opacity + "%";

    $("wmSizeValue").textContent =

      settings.size + "%";

    $("wmExport").textContent = settings.enabled

      ? "Descargar foto con marca de agua"

      : "Descargar foto sin marca de agua";

    document.querySelectorAll("[data-wm-mode]")

      .forEach(button => {

        button.classList.toggle(

          "active",

          button.dataset.wmMode === settings.mode

        );

      });

    document.querySelectorAll("[data-wm-position]")

      .forEach(button => {

        button.classList.toggle(

          "active",

          button.dataset.wmPosition === settings.position

        );

      });

    $("wmLogoThumb").hidden = !settings.logo;

    if (settings.logo) {

      $("wmLogoThumb").src = settings.logo;

    } else {

      $("wmLogoThumb").removeAttribute("src");

    }

  }

  function changed() {

    syncControls();

    saveSettings();

    renderPreview();

  }

  function bindControls() {

    $("wmEnabled").onchange = event => {

      settings.enabled = event.target.checked;

      changed();

    };

    $("wmText").oninput = event => {

      settings.text = event.target.value;

      changed();

    };

    $("wmOpacity").oninput = event => {

      settings.opacity = Number(event.target.value);

      changed();

    };

    $("wmSize").oninput = event => {

      settings.size = Number(event.target.value);

      changed();

    };

    $("wmFont").onchange = event => {

      settings.font = event.target.value;

      changed();

    };

    $("wmColor").onchange = event => {

      settings.color = event.target.value;

      changed();

    };

    document.querySelectorAll("[data-wm-mode]")

      .forEach(button => {

        button.onclick = () => {

          settings.mode = button.dataset.wmMode;

          changed();

        };

      });

    document.querySelectorAll("[data-wm-position]")

      .forEach(button => {

        button.onclick = () => {

          settings.position = button.dataset.wmPosition;

          changed();

        };

      });

    $("wmLogoInput").onchange = loadLogo;

    $("wmRemoveLogo").onclick = () => {

      settings.logo = "";

      logoImage = null;

      $("wmLogoInput").value = "";

      changed();

    };

    $("wmRefresh").onclick = renderPreview;

    $("wmSavePreferences").onclick = () => {

      saveSettings();

      status("✓ Firma guardada.");

    };

    $("wmReset").onclick = () => {

      settings = {

        ...defaults,

        enabled: true

      };

      logoImage = null;

      $("wmLogoInput").value = "";

      changed();

    };

    $("wmExport").onclick = exportPhoto;

  }

  // ==========================================
  // LOGOTIPO PNG
  // ==========================================

  function loadLogo(event) {

    const file = event.target.files[0];

    if (!file) return;

    if (file.type !== "image/png") {

      status("Selecciona un archivo PNG.");

      return;

    }

    if (file.size > 10 * 1024 * 1024) {

      status("El logotipo debe pesar menos de 10 MB.");

      return;

    }

    const reader = new FileReader();

    reader.onload = () => {

      const image = new Image();

      image.onload = () => {

        const canvas = document.createElement("canvas");

        const scale = Math.min(

          1,

          800 / Math.max(image.width, image.height)

        );

        canvas.width = Math.max(

          1,

          Math.round(image.width * scale)

        );

        canvas.height = Math.max(

          1,

          Math.round(image.height * scale)

        );

        canvas.getContext("2d").drawImage(

          image,

          0,

          0,

          canvas.width,

          canvas.height

        );

        settings.logo = canvas.toDataURL("image/png");

        settings.mode = "logo";

        restoreLogo();

        changed();

      };

      image.onerror = () => {

        status("No se pudo abrir el logotipo.");

      };

      image.src = reader.result;

    };

    reader.onerror = () => {

      status("No se pudo leer el archivo.");

    };

    reader.readAsDataURL(file);

  }

  function restoreLogo() {

    if (!settings.logo) {

      logoImage = null;

      return;

    }

    const image = new Image();

    image.onload = () => {

      logoImage = image;

      renderPreview();

    };

    image.src = settings.logo;

  }

  // ==========================================
  // TIPOGRAFIAS
  // ==========================================

  function getFont(size) {

    const fonts = {

      signature:

        `italic ${size}px Georgia, cursive`,

      modern:

        `${size}px Arial, sans-serif`,

      classic:

        `${size}px Georgia, serif`,

      bold:

        `bold ${size}px Arial, sans-serif`,

      minimal:

        `${size}px Helvetica, sans-serif`

    };

    return fonts[settings.font] || fonts.signature;

  }

  // ==========================================
  // POSICION
  // ==========================================

  function getPosition(width, height, w, h) {

    const margin = Math.min(width, height) * 0.035;

    const positions = {

      tl: [margin, margin],

      tr: [width - w - margin, margin],

      bl: [margin, height - h - margin],

      br: [

        width - w - margin,

        height - h - margin

      ],

      center: [

        (width - w) / 2,

        (height - h) / 2

      ]

    };

    return positions[settings.position] || positions.br;

  }

  // ==========================================
  // MOTOR DE MARCA DE AGUA
  // ==========================================

  function drawWatermark(canvas) {

    if (!settings.enabled) return;

    const ctx = canvas.getContext("2d");

    const width = canvas.width;

    const height = canvas.height;

    const base = Math.min(width, height);

    ctx.save();

    ctx.globalAlpha = settings.opacity / 100;

    if (settings.mode === "logo") {

      if (logoImage && logoImage.complete) {

        const maxWidth = base * settings.size / 25;

        const ratio = logoImage.height / logoImage.width;

        let w = maxWidth;

        let h = w * ratio;

        if (h > height * 0.8) {

          h = height * 0.8;

          w = h / ratio;

        }

        const [x, y] = getPosition(

          width, height, w, h

        );

        ctx.drawImage(logoImage, x, y, w, h);

      }

    } else {

      const text = settings.text.trim();

      if (text) {

        let size = base * settings.size / 100;

        ctx.font = getFont(size);

        let textWidth = ctx.measureText(text).width;

        if (textWidth > width * 0.9) {

          size *= width * 0.9 / textWidth;

          ctx.font = getFont(size);

          textWidth = ctx.measureText(text).width;

        }

        const [x, y] = getPosition(

          width,

          height,

          textWidth,

          size * 1.2

        );

        ctx.fillStyle = settings.color;

        ctx.textAlign = "left";

        ctx.textBaseline = "top";

        ctx.shadowColor = "rgba(0,0,0,.4)";

        ctx.shadowBlur = size * 0.12;

        ctx.shadowOffsetY = size * 0.04;

        ctx.fillText(text, x, y);

      }

    }

    ctx.restore();

  }

  // ==========================================
  // VISTA PREVIA
  // ==========================================

  function renderPreview() {

    if (!settings.enabled) return;

    if (!sourceCanvas || !$("wmPreview")) return;

    if (!sourceCanvas.width || !sourceCanvas.height) return;

    const preview = $("wmPreview");

    const scale = Math.min(

      1,

      1000 / Math.max(

        sourceCanvas.width,

        sourceCanvas.height

      )

    );

    preview.width = Math.max(

      1,

      Math.round(sourceCanvas.width * scale)

    );

    preview.height = Math.max(

      1,

      Math.round(sourceCanvas.height * scale)

    );

    const ctx = preview.getContext("2d");

    ctx.drawImage(

      sourceCanvas,

      0,

      0,

      preview.width,

      preview.height

    );

    drawWatermark(preview);

  }

  // ==========================================
  // EXPORTACION
  // ==========================================

  function exportPhoto() {

    if (!sourceCanvas ||

        !sourceCanvas.width ||

        !sourceCanvas.height) {

      status("Abre una fotografía primero.");

      return;

    }

    if (

      settings.enabled &&

      settings.mode === "logo" &&

      !logoImage

    ) {

      status("Sube un logotipo primero.");

      return;

    }

    try {

      const output = document.createElement("canvas");

      output.width = sourceCanvas.width;

      output.height = sourceCanvas.height;

      const ctx = output.getContext("2d");

      ctx.fillStyle = "#ffffff";

      ctx.fillRect(

        0,

        0,

        output.width,

        output.height

      );

      ctx.drawImage(sourceCanvas, 0, 0);

      drawWatermark(output);

      status("Preparando fotografía…");

      output.toBlob(blob => {

        if (!blob) {

          status("No se pudo exportar la fotografía.");

          return;

        }

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download =

          "wanders-" +

          (settings.enabled ? "signed-" : "") +

          Date.now() +

          ".jpg";

        document.body.appendChild(link);

        link.click();

        link.remove();

        setTimeout(() => {

          URL.revokeObjectURL(url);

        }, 60000);

        status(

          "✓ Fotografía exportada · " +

          output.width + " × " + output.height

        );

      }, "image/jpeg", 0.98);

    } catch (error) {

      status("Error al exportar: " + error.message);

    }

  }

  // ==========================================
  // ACTUALIZACION AUTOMATICA
  // ==========================================

  function schedulePreview() {

    clearTimeout(previewTimer);

    previewTimer = setTimeout(() => {

      if (settings.enabled) {

        renderPreview();

      }

    }, 200);

  }

  // ==========================================
  // INICIAR WATERMARK STUDIO
  // ==========================================

  function init() {

    if ($("wmStudio")) return;

    sourceCanvas = findPhotoCanvas();

    if (!sourceCanvas) {

      console.warn(

        "Watermark Studio: photo canvas not found"

      );

      return;

    }

    installStyles();

    installInterface();

    restoreLogo();

    document.addEventListener(

      "input",

      event => {

        if (!event.target.closest("#wmStudio")) {

          schedulePreview();

        }

      }

    );

    document.addEventListener(

      "click",

      event => {

        if (!event.target.closest("#wmStudio")) {

          schedulePreview();

        }

      }

    );

    console.log(

      "Wanders Watermark Studio 3.4 — Ready"

    );

  }

  if (document.readyState === "loading") {

    document.addEventListener(

      "DOMContentLoaded",

      init

    );

  } else {

    init();

  }

})();

/* ==========================================
   WATERMARK STUDIO 3.4.1
   CORRECCION DE UBICACION
========================================== */

(() => {

  function relocateWatermark() {

    const panel = document.getElementById("wmStudio");

    if (!panel) return;

    const buttons = [
      ...document.querySelectorAll("button")
    ];

    const saveButton = buttons.find(button =>

      button.textContent.trim() === "Guardar en Drive"

    );

    if (!saveButton) {

      console.warn("Watermark: botón Drive no encontrado");

      return;

    }

    saveButton.after(panel);

    panel.style.position = "relative";
    panel.style.width = "100%";
    panel.style.maxWidth = "100%";
    panel.style.gridColumn = "1 / -1";
    panel.style.flexBasis = "100%";
    panel.style.minWidth = "0";
    panel.style.marginTop = "20px";
    panel.style.overflow = "hidden";
    panel.style.boxSizing = "border-box";

    console.log("Watermark Studio 3.4.1 — Layout fixed");

  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      relocateWatermark
    );

  } else {

    relocateWatermark();

  }

})();
