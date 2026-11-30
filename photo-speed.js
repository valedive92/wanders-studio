
// WANDERS STUDIO 5.1
// Photography Speed Engine

(() => {
  "use strict";

  const PREVIEW_SIZE = 1200;
  const EXPORT_SIZE = 4000;

  let exporting = false;

  const baseLoad = window.loadImageEditor;
  const baseRender = window.renderPhoto;
  const baseComposition = window.applyComposition;

  function resizeSource(img, maxSize) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    const scale = Math.min(
      1, maxSize / Math.max(w, h)
    );

    const result = document.createElement("canvas");

    result.width = Math.max(1, Math.round(w * scale));
    result.height = Math.max(1, Math.round(h * scale));

    const context = result.getContext("2d");

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";

    context.drawImage(
      img, 0, 0, result.width, result.height
    );

    return result;
  }

  window.loadImageEditor = function(img, filename) {
    const preview = resizeSource(img, PREVIEW_SIZE);

    baseLoad.call(this, preview, filename);

    // Conservar la imagen original para exportar.
    originalImage = img;

    document.dispatchEvent(
      new CustomEvent("wanders-photo-ready")
    );
  };

  function flushRender() {
    if (renderFrame !== null) {
      cancelAnimationFrame(renderFrame);
      renderFrame = null;
    }

    baseRender();
  }

  async function exportHD() {
    if (!originalImage || !originalPixels || exporting) {
      return;
    }

    exporting = true;

    const button = document.getElementById("wpExport");
    const status = document.getElementById("wpStatus");

    const previewSource = source;
    const previousOriginal = showingOriginal;

    const disabled = [];

    const format =
      document.getElementById("wpFormat")?.value ||
      "image/jpeg";

    const quality = Number(
      document.getElementById("wpQuality")?.value || 1
    );

    document.querySelectorAll(
      "button, input, select"
    ).forEach(control => {
      if (!control.disabled) {
        disabled.push(control);
        control.disabled = true;
      }
    });

    if (button) button.textContent = "Procesando HD...";

    if (status) {
      status.textContent =
        "Preparando fotografía en alta resolución...";
    }

    try {
      await new Promise(resolve => setTimeout(resolve, 60));

      source = resizeSource(originalImage, EXPORT_SIZE);

      showingOriginal = false;

      baseComposition();
      flushRender();

      const width = canvas.width;
      const height = canvas.height;

      const blob = await new Promise(resolve => {
        canvas.toBlob(resolve, format, quality);
      });

      if (!blob) {
        throw new Error("No se pudo generar la imagen.");
      }

      const extension =
        format === "image/png" ? "png" : "jpg";

      downloadBlob(
        blob,
        originalName + "-wanders-hd." + extension
      );

      if (status) {
        status.textContent =
          "Exportación HD · " +
          width + " × " + height + " px · " +
          (blob.size / 1048576).toFixed(2) + " MB";
      }

    } catch (error) {
      if (status) {
        status.textContent =
          "Error de exportación: " + error.message;
      }

      console.error(error);

    } finally {
      try {
        source = previewSource;

        baseComposition();

        showingOriginal = previousOriginal;

        flushRender();

      } finally {
        disabled.forEach(control => {
          control.disabled = false;
        });

        if (button) {
          button.textContent = "Exportar Pro HD";
        }

        exporting = false;
      }
    }
  }

  function installLayout() {
    const css = document.createElement("style");

    css.id = "wanders-speed-layout";

    css.textContent = `
      #editorWorkspace {
        align-items: start !important;
        align-content: start !important;
        grid-auto-rows: auto !important;
        row-gap: 16px !important;
      }

      #editorWorkspace > * {
        min-width: 0;
        align-self: start;
      }

      #wpStudio {
        height: auto !important;
        min-height: 0 !important;
        margin-bottom: 0 !important;
        padding: 18px !important;
        background: #F4F3EE !important;
        color: #183B40 !important;
        border-color: #A4C3AD !important;
      }

      #wpStudio button,
      #wpStudio select {
        font-family: Montserrat, sans-serif;
        background: #F4F3EE;
        color: #183B40;
      }

      #wpStudio #wpMagic,
      #wpStudio #wpExport {
        background: #183B40 !important;
        color: #F4F3EE !important;
      }

      #wpStudio .wp-presets button.active {
        background: #A4C3AD !important;
        color: #183B40 !important;
      }

      #editorWorkspace canvas {
        max-width: 100%;
      }

      @media (max-width: 760px) {
        #editorWorkspace {
          grid-template-columns: minmax(0, 1fr) !important;
          gap: 12px !important;
        }

        #wpStudio {
          padding: 14px !important;
        }

        #wpStudio button,
        #wpStudio select {
          min-height: 44px;
        }

        #wpStudio .wp-export > * {
          flex: 1 1 100%;
        }
      }
    `;

    document.head.appendChild(css);
  }

  function init() {
    const button = document.getElementById("wpExport");

    if (!button) {
      console.warn("Photography Pro no encontrado");
      return;
    }

    button.onclick = exportHD;
    button.textContent = "Exportar Pro HD";

    installLayout();

    document.addEventListener(
      "wanders-photo-ready",
      () => {
        const status = document.getElementById("wpStatus");

        if (status) {
          status.textContent =
            "Modo rápido · Exportación HD disponible";
        }
      }
    );

    console.log(
      "Wanders Photography Speed 5.1 — Ready"
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
