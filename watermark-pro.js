
/* WANDERS STUDIO 3.5
   LIVE WATERMARK */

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
  let sourceCanvas;
  let overlay;
  let compare;
  let logoImage = null;
  let logoVersion = 0;
  let frame = 0;

  try {
    settings = {
      ...defaults,
      ...JSON.parse(
        localStorage.getItem(STORAGE) || "{}"
      )
    };
  } catch (_) {}

  function status(message) {
    if ($("wmStatus")) {
      $("wmStatus").textContent = message;
    }
  }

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

  function installStyles() {
    const style = document.createElement("style");

    style.id = "wandersWatermark35";

    style.textContent = `
      #wmStudio {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #A4C3AD;
        border-radius: 18px;
        padding: 16px;
        margin: 14px 0;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        box-sizing: border-box;
        grid-column: 1 / -1;
        flex-basis: 100%;
        position: relative !important;
      }

      #wmStudio * {
        box-sizing: border-box;
      }

      #wmStudio [hidden] {
        display: none !important;
      }

      #wmStudio h3 {
        color: #183B40 !important;
        font-size: 19px;
        margin: 6px 0;
      }

      #wmStudio label,
      #wmStudio p,
      #wmStudio span {
        color: #183B40 !important;
      }

      #wmStudio label {
        font-size: 13px;
      }

      #wmStudio p {
        font-size: 12px;
        line-height: 1.5;
      }

      .wm-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      .wm-eyebrow {
        font-size: 10px;
        letter-spacing: 2px;
      }

      .wm-switch {
        display: flex;
        align-items: center;
        gap: 7px;
      }

      #wmStudio input[type="checkbox"] {
        accent-color: #648C76;
        width: 20px;
        height: 20px;
      }

      #wmStudio input[type="text"],
      #wmStudio select {
        width: 100%;
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #A4C3AD;
        border-radius: 10px;
        padding: 10px;
        font: inherit;
        font-size: 16px;
        margin: 8px 0 14px;
      }

      #wmStudio input[type="range"] {
        width: 100%;
        accent-color: #648C76;
        margin: 10px 0 18px;
      }

      #wmStudio input[type="file"] {
        width: 100%;
        font-size: 13px;
        margin: 10px 0;
      }

      #wmStudio button {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #A4C3AD !important;
        border-radius: 10px;
        padding: 10px;
        min-height: 40px;
        font: inherit;
        font-size: 12px;
        cursor: pointer;
      }

      #wmStudio button.active {
        background: #A4C3AD !important;
        border-color: #648C76 !important;
      }

      #wmStudio .wm-primary {
        background: #183B40 !important;
        color: #F4F3EE !important;
        width: 100%;
      }

      .wm-row {
        display: flex;
        gap: 7px;
        margin: 10px 0 16px;
      }

      .wm-row button {
        flex: 1;
        min-width: 0;
      }

      .wm-range-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 12px;
      }

      .wm-positions {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 6px;
        margin: 10px 0 18px;
      }

      .wm-positions button {
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .wm-positions svg {
        width: 21px;
        height: 21px;
        stroke: #183B40;
        stroke-width: 1.7;
        stroke-linecap: round;
        stroke-linejoin: round;
        fill: none;
      }

      #wmLogoThumb {
        max-width: 130px;
        max-height: 65px;
        object-fit: contain;
        display: block;
        margin: 10px auto;
        background: #A4C3AD;
        padding: 8px;
        border-radius: 8px;
      }

      #wmStatus {
        color: #183B40;
        font-size: 12px;
        line-height: 1.5;
        margin-top: 10px;
      }

      #wmLiveOverlay {
        position: absolute !important;
        pointer-events: none !important;
        z-index: 5;
        max-width: none !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        background: transparent !important;
      }

      #compareDivider {
        z-index: 10 !important;
      }
    `;

    document.head.appendChild(style);
  }

  const positionIcons = {
    tl: '<path d="M18 18L6 6M6 15V6H15"/>',
    tr: '<path d="M6 18L18 6M9 6H18V15"/>',
    bl: '<path d="M18 6L6 18M6 9V18H15"/>',
    br: '<path d="M6 6L18 18M9 18H18V9"/>',
    center: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>'
  };

  const positionNames = {
    tl: "Superior izquierda",
    tr: "Superior derecha",
    bl: "Inferior izquierda",
    br: "Inferior derecha",
    center: "Centro"
  };

  function installInterface() {
    const panel = document.createElement("section");
    panel.id = "wmStudio";

    panel.innerHTML = `
      <div class="wm-heading">
        <div>
          <span class="wm-eyebrow">
            WANDERS STUDIO
          </span>
          <h3>Marca de agua</h3>
        </div>

        <label class="wm-switch">
          <input type="checkbox" id="wmEnabled">
          Activar
        </label>
      </div>

      <p>Tu fotografía, tu firma.</p>

      <div id="wmControls" hidden>

        <label for="wmType">Tipo de marca</label>

        <select id="wmType">
          <option value="text">Firma personalizada</option>
          <option value="studio">Wanders Studio</option>
          <option value="logo">Mi logotipo PNG</option>
        </select>

        <div id="wmTextPanel">
          <label for="wmText">Texto</label>

          <input type="text"
            id="wmText"
            maxlength="100"
            placeholder="Wanders by Vale">

          <label for="wmFont">Tipografía</label>

          <select id="wmFont">
            <option value="signature">Signature</option>
            <option value="modern">Modern</option>
            <option value="classic">Classic</option>
            <option value="bold">Bold</option>
            <option value="minimal">Minimal</option>
          </select>

          <label for="wmColor">Color</label>

          <select id="wmColor">
            <option value="#ffffff">Blanco</option>
            <option value="#101D20">Ocean Black</option>
            <option value="#183B40">Deep Ocean</option>
            <option value="#648C76">Forest Green</option>
            <option value="#A4C3AD">Sea Green</option>
            <option value="#F4F3EE">Pearl White</option>
          </select>
        </div>

        <div id="wmLogoPanel" hidden>
          <label for="wmLogoInput">
            Subir logotipo PNG
          </label>

          <input type="file"
            id="wmLogoInput"
            accept="image/png">

          <button type="button" id="wmRemoveLogo">
            Quitar logotipo
          </button>
        </div>

        <img id="wmLogoThumb"
          alt="Logotipo seleccionado" hidden>

        <div class="wm-range-heading">
          <label for="wmOpacity">Opacidad</label>
          <span id="wmOpacityValue"></span>
        </div>

        <input type="range"
          id="wmOpacity"
          min="10" max="100">

        <div class="wm-range-heading">
          <label for="wmSize">Tamaño</label>
          <span id="wmSizeValue"></span>
        </div>

        <input type="range"
          id="wmSize"
          min="1" max="20" step="0.5">

        <label>Posición</label>

        <div class="wm-positions">
          ${Object.keys(positionIcons).map(key => `
            <button type="button"
              data-wm-position="${key}"
              aria-label="${positionNames[key]}"
              title="${positionNames[key]}">
              <svg viewBox="0 0 24 24"
                aria-hidden="true">
                ${positionIcons[key]}
              </svg>
            </button>
          `).join("")}
        </div>

        <p>
          La marca se muestra directamente
          en el lado editado de tu fotografía.
        </p>

        <div class="wm-row">
          <button type="button" id="wmReset">
            Restablecer
          </button>

          <button type="button" id="wmSavePreferences">
            Guardar firma
          </button>
        </div>

        <button type="button"
          id="wmExport"
          class="wm-primary">
          Exportar con marca de agua
        </button>

      </div>

      <div id="wmStatus" role="status"></div>
    `;

    const sidebar = document.querySelector(
      "#editorWorkspace .editor-sidebar"
    );

    if (sidebar) {
      sidebar.appendChild(panel);
    } else {
      sourceCanvas.parentElement.after(panel);
    }

    bindControls();
    syncControls();
  }

  function logoSource() {
    if (settings.mode === "studio") {
      return "logo-studio.png";
    }

    if (settings.mode === "logo") {
      return settings.logo;
    }

    return "";
  }

  function syncControls() {
    $("wmEnabled").checked = settings.enabled;
    $("wmControls").hidden = !settings.enabled;

    $("wmType").value = settings.mode;
    $("wmText").value = settings.text;
    $("wmFont").value = settings.font;
    $("wmColor").value = settings.color;
    $("wmOpacity").value = settings.opacity;
    $("wmSize").value = settings.size;

    $("wmOpacityValue").textContent =
      settings.opacity + "%";

    $("wmSizeValue").textContent =
      settings.size + "%";

    $("wmTextPanel").hidden =
      settings.mode !== "text";

    $("wmLogoPanel").hidden =
      settings.mode !== "logo";

    const src = logoSource();

    $("wmLogoThumb").hidden = !src;

    if (src) {
      if ($("wmLogoThumb").getAttribute("src") !== src) {
        $("wmLogoThumb").src = src;
      }
    } else {
      $("wmLogoThumb").removeAttribute("src");
    }

    document.querySelectorAll("[data-wm-position]")
      .forEach(button => {
        const active =
          button.dataset.wmPosition === settings.position;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
  }

  function changed() {
    syncControls();
    saveSettings();
    schedulePreview();
  }

  function bindControls() {
    $("wmEnabled").onchange = event => {
      settings.enabled = event.target.checked;
      changed();
    };

    $("wmType").onchange = event => {
      settings.mode = event.target.value;
      restoreLogo();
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
      $("wmLogoInput").value = "";
      restoreLogo();
      changed();
    };

    $("wmReset").onclick = () => {
      settings = {
        ...defaults,
        enabled: true
      };

      $("wmLogoInput").value = "";
      restoreLogo();
      changed();
    };

    $("wmSavePreferences").onclick = () => {
      saveSettings();
      status("Firma guardada en este dispositivo.");
    };

    $("wmExport").onclick = exportSignedPhoto;
  }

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
          1200 / Math.max(image.width, image.height)
        );

        canvas.width = Math.max(
          1, Math.round(image.width * scale)
        );

        canvas.height = Math.max(
          1, Math.round(image.height * scale)
        );

        canvas.getContext("2d").drawImage(
          image, 0, 0,
          canvas.width, canvas.height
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
    const version = ++logoVersion;
    logoImage = null;

    const src = logoSource();

    schedulePreview();

    if (!src) return;

    const image = new Image();

    image.onload = () => {
      if (version !== logoVersion) return;

      logoImage = image;
      schedulePreview();
    };

    image.onerror = () => {
      if (version !== logoVersion) return;
      status("No se pudo cargar el logotipo.");
    };

    image.src = src;
  }

  function getFont(size) {
    const fonts = {
      signature: `italic ${size}px Georgia, cursive`,
      modern: `${size}px Arial, sans-serif`,
      classic: `${size}px Georgia, serif`,
      bold: `bold ${size}px Arial, sans-serif`,
      minimal: `${size}px Helvetica, sans-serif`
    };

    return fonts[settings.font] || fonts.signature;
  }

  function getPosition(width, height, w, h) {
    const margin = Math.min(width, height) * 0.035;

    const positions = {
      tl: [margin, margin],
      tr: [width - w - margin, margin],
      bl: [margin, height - h - margin],
      br: [width - w - margin, height - h - margin],
      center: [(width - w) / 2, (height - h) / 2]
    };

    return positions[settings.position] || positions.br;
  }

  function drawWatermark(canvas) {
    if (!settings.enabled) return;

    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const base = Math.min(width, height);

    ctx.save();

    ctx.globalAlpha = settings.opacity / 100;

    if (settings.mode !== "text") {
      if (logoImage && logoImage.naturalWidth) {
        const ratio =
          logoImage.naturalHeight / logoImage.naturalWidth;

        let w = base * settings.size / 25;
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
          width, height, textWidth, size * 1.2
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

  function renderPreview() {
    if (!overlay || !sourceCanvas || !compare) return;

    const rect = sourceCanvas.getBoundingClientRect();
    const parent = compare.getBoundingClientRect();

    if (
      !settings.enabled ||
      !rect.width ||
      !rect.height ||
      !sourceCanvas.width ||
      !sourceCanvas.height
    ) {
      overlay.style.display = "none";
      return;
    }

    const scale = Math.min(
      rect.width / sourceCanvas.width,
      rect.height / sourceCanvas.height
    );

    const width = sourceCanvas.width * scale;
    const height = sourceCanvas.height * scale;

    const left =
      rect.left - parent.left +
      (rect.width - width) / 2;

    const top =
      rect.top - parent.top +
      (rect.height - height) / 2;

    overlay.style.display = "block";
    overlay.style.left = left + "px";
    overlay.style.top = top + "px";
    overlay.style.width = width + "px";
    overlay.style.height = height + "px";

    const density = Math.min(
      window.devicePixelRatio || 1, 2
    );

    const renderWidth = Math.max(
      1, Math.round(width * density)
    );

    const renderHeight = Math.max(
      1, Math.round(height * density)
    );

    if (overlay.width !== renderWidth) {
      overlay.width = renderWidth;
    }

    if (overlay.height !== renderHeight) {
      overlay.height = renderHeight;
    }

    const ctx = overlay.getContext("2d");

    ctx.clearRect(
      0, 0, overlay.width, overlay.height
    );

    drawWatermark(overlay);

    updateCompareClip();
  }

  function updateCompareClip() {
    if (!overlay || !settings.enabled) return;

    const divider = $("compareDivider");

    if (
      !divider ||
      !divider.getClientRects().length ||
      getComputedStyle(divider).visibility === "hidden"
    ) {
      overlay.style.clipPath = "none";
      return;
    }

    const rect = overlay.getBoundingClientRect();
    const line = divider.getBoundingClientRect();

    if (!rect.width) return;

    const center = line.left + line.width / 2;

    const percent = Math.max(
      0,
      Math.min(
        100,
        (center - rect.left) / rect.width * 100
      )
    );

    overlay.style.clipPath =
      `inset(0 0 0 ${percent}%)`;
  }

  function schedulePreview() {
    if (frame) return;

    frame = requestAnimationFrame(() => {
      frame = 0;
      renderPreview();
    });
  }
  window.wandersApplyWatermark = function (output) {
    if (!settings.enabled) return;

    if (
      settings.mode !== "text" &&
      !logoImage
    ) {
      throw new Error(
        "Espera a que cargue el logotipo."
      );
    }

    drawWatermark(output);
  };
  function exportSignedPhoto() {
    if (
      !sourceCanvas ||
      !sourceCanvas.width ||
      !sourceCanvas.height
    ) {
      status("Abre una fotografía primero.");
      return;
    }

    if (
      settings.enabled &&
      settings.mode !== "text" &&
      !logoImage
    ) {
      status("Selecciona o espera a que cargue el logotipo.");
      return;
    }

    try {
      const output = document.createElement("canvas");

      output.width = sourceCanvas.width;
      output.height = sourceCanvas.height;

      const ctx = output.getContext("2d");

      ctx.fillStyle = "#ffffff";

      ctx.fillRect(
        0, 0, output.width, output.height
      );

      ctx.drawImage(sourceCanvas, 0, 0);

      drawWatermark(output);

      status("Preparando fotografía…");

      output.toBlob(blob => {
        if (!blob) {
          status("No se pudo exportar.");
          return;
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
          "wanders-signed-" + Date.now() + ".jpg";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 60000);

        status(
          "Fotografía exportada · " +
          output.width + " × " + output.height
        );

      }, "image/jpeg", 0.98);

    } catch (error) {
      status("Error al exportar: " + error.message);
    }
  }

  function init() {
    if ($("wmStudio")) return;

    sourceCanvas = $("photoCanvas");
    compare = $("oceanCompare");

    if (!sourceCanvas || !compare) {
      console.warn("Live Watermark: editor no encontrado.");
      return;
    }

    if (getComputedStyle(compare).position === "static") {
      compare.style.position = "relative";
    }

    installStyles();
    installInterface();

    overlay = document.createElement("canvas");
    overlay.id = "wmLiveOverlay";
    overlay.setAttribute("aria-hidden", "true");

    compare.appendChild(overlay);

    const resizeObserver = new ResizeObserver(
      schedulePreview
    );

    resizeObserver.observe(sourceCanvas);
    resizeObserver.observe(compare);

    const canvasObserver = new MutationObserver(
      schedulePreview
    );

    canvasObserver.observe(sourceCanvas, {
      attributes: true,
      attributeFilter: [
        "width", "height", "style", "class"
      ]
    });

    const divider = $("compareDivider");

    if (divider) {
      const dividerObserver = new MutationObserver(
        updateCompareClip
      );

      dividerObserver.observe(divider, {
        attributes: true,
        attributeFilter: ["style", "class", "hidden"]
      });
    }

    document.addEventListener("input", event => {
      if (!event.target.closest("#wmStudio")) {
        schedulePreview();
      }
    });

    document.addEventListener("pointermove", event => {
      if (event.target.closest("#oceanCompare")) {
        requestAnimationFrame(updateCompareClip);
      }
    });

    document.addEventListener("click", event => {
      const button = event.target.closest(
        "#mobileExportPhoto"
      );

      if (button && settings.enabled) {
        event.preventDefault();
        event.stopImmediatePropagation();
        exportSignedPhoto();
      }
    }, true);

    window.addEventListener("resize", schedulePreview);

    restoreLogo();
    schedulePreview();

    console.log(
      "Wanders Watermark Studio 3.5 — Live Ready"
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
