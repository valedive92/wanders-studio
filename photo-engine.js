
// WANDERS STUDIO 6.0
// ORIGINAL QUALITY ENGINE

(() => {
  "use strict";

  const el = id => document.getElementById(id);

  let busy = false;

  function status(message) {
    ["wpStatus", "wmStatus", "wpeStatus"]
      .forEach(id => {
        const node = el(id);
        if (node) node.textContent = message;
      });
  }

  function waitForPaint() {
    return new Promise(resolve => {
      setTimeout(resolve, 80);
    });
  }

  function flushRender() {
    if (renderFrame !== null) {
      cancelAnimationFrame(renderFrame);
      renderFrame = null;
    }

    renderPhoto();
  }

  function makeSource(image, maxSide) {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;

    if (!width || !height) {
      throw new Error("Imagen original no disponible.");
    }

    const scale = Math.min(
      1,
      maxSide / Math.max(width, height)
    );

    const output = document.createElement("canvas");

    output.width = Math.max(
      1, Math.round(width * scale)
    );

    output.height = Math.max(
      1, Math.round(height * scale)
    );

    const context = output.getContext("2d");

    if (!context) {
      throw new Error("Memoria gráfica insuficiente.");
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";

    context.drawImage(
      image,
      0,
      0,
      output.width,
      output.height
    );

    return output;
  }

  function encode(canvas, format, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) {
          reject(
            new Error("No se pudo generar la fotografía.")
          );
          return;
        }

        if (blob.type !== format) {
          reject(
            new Error("Formato de exportación no disponible.")
          );
          return;
        }

        resolve(blob);
      }, format, quality);
    });
  }

  function setBusy(value) {
    busy = value;

    const workspace = el("editorWorkspace");

    if (workspace) {
      workspace.setAttribute(
        "aria-busy",
        String(value)
      );
    }
  }

  // deliver (opcional): recibe (blob, nombre) y devuelve un texto para el estado.
  // Sin deliver, el archivo se descarga.
  async function exportOriginal(deliver) {
    if (busy) return;

    if (!originalImage || !originalPixels || !source) {
      status("Importa una fotografía primero.");
      return;
    }

    const previousSource = source;
    const previousOriginal = showingOriginal;

    const disabled = [];

    const format =
      el("wpFormat")?.value === "image/png"
        ? "image/png"
        : "image/jpeg";

    const quality = Math.max(
      0.1,
      Math.min(
        1,
        Number(el("wpQuality")?.value || 1)
      )
    );

    const resolution =
      el("wpeResolution")?.value || "original";

    const maxSide =
      resolution === "original"
        ? Infinity
        : Number(resolution);

    const width =
      originalImage.naturalWidth ||
      originalImage.width;

    const height =
      originalImage.naturalHeight ||
      originalImage.height;

    const scale = Math.min(
      1, maxSide / Math.max(width, height)
    );

    const estimatedPixels =
      Math.round(width * scale) *
      Math.round(height * scale);

    const mobile = /iPhone|iPad|Android/i.test(
      navigator.userAgent
    ) || (
      navigator.platform === "MacIntel" &&
      navigator.maxTouchPoints > 1
    );

    // Protección conservadora de memoria móvil.
    if (mobile && estimatedPixels > 16000000) {
      status(
        "Imagen demasiado grande para esta ruta móvil. " +
        "Selecciona HD 4000 o usa la computadora."
      );
      return;
    }

    if (estimatedPixels > 40000000) {
      status(
        "Imagen superior a 40 MP. " +
        "Selecciona una resolución menor."
      );
      return;
    }

    if (
      el("wmEnabled")?.checked &&
      typeof window.wandersApplyWatermark !== "function"
    ) {
      status(
        "El módulo de marca de agua no está conectado."
      );
      return;
    }

    setBusy(true);

    let temporarySource = null;
    let output = null;
    let resultMessage = "";

    try {
      document.querySelectorAll(
        "#editorWorkspace button, " +
        "#editorWorkspace input, " +
        "#editorWorkspace select, " +
        "#photoInput, .bottom-nav button"
      ).forEach(control => {
        if (!control.disabled) {
          disabled.push(control);
          control.disabled = true;
        }
      });

      status("Preparando fotografía...");

      await waitForPaint();

      temporarySource = makeSource(
        originalImage,
        maxSide
      );

      source = temporarySource;
      showingOriginal = false;

      applyComposition();
      flushRender();

      output = document.createElement("canvas");

      output.width = canvas.width;
      output.height = canvas.height;

      const context = output.getContext("2d");

      if (!context) {
        throw new Error(
          "No hay memoria suficiente para exportar."
        );
      }

      if (format === "image/jpeg") {
        context.fillStyle = "#ffffff";

        context.fillRect(
          0, 0,
          output.width,
          output.height
        );
      }

      context.drawImage(canvas, 0, 0);

      if (
        typeof window.wandersApplyWatermark === "function"
      ) {
        window.wandersApplyWatermark(output);
      }

      status("Generando archivo final...");

      const blob = await encode(
        output,
        format,
        quality
      );

      const extension =
        format === "image/png" ? "png" : "jpg";

      const filename =
        originalName +
        "-wanders." +
        extension;

      let destination = "Archivo generado";

      if (typeof deliver === "function") {
        destination = (await deliver(blob, filename)) ||
          "Archivo guardado";
      } else {
        downloadBlob(blob, filename);
      }

      resultMessage =
        destination + " · " +
        output.width + " × " +
        output.height + " px · " +
        (blob.size / 1048576).toFixed(2) +
        " MB";

    } catch (error) {
      console.error(
        "Wanders Original Quality:",
        error
      );

      resultMessage =
        "Error de exportación: " +
        error.message;

    } finally {
      try {
        source = previousSource;

        applyComposition();

        showingOriginal = previousOriginal;

        flushRender();

      } catch (error) {
        console.error(error);

        resultMessage +=
          " · No se pudo restaurar la vista previa.";

      } finally {
        if (temporarySource) {
          temporarySource.width = 0;
          temporarySource.height = 0;
        }

        if (output) {
          output.width = 0;
          output.height = 0;
        }

        disabled.forEach(control => {
          control.disabled = false;
        });

        setBusy(false);
        status(resultMessage);
      }
    }
  }

  function installResolution() {
    if (el("wpeResolution")) return;

    const button = el("wpExport");

    if (!button) return;

    const select = document.createElement("select");

    select.id = "wpeResolution";

    select.setAttribute(
      "aria-label",
      "Resolución de exportación"
    );

    select.innerHTML = `
      <option value="original">
        Resolución original
      </option>

      <option value="4000">
        HD · 4000 px
      </option>

      <option value="2048">
        Redes · 2048 px
      </option>

      <option value="1080">
        Rápida · 1080 px
      </option>
    `;

    button.before(select);

    const message = document.createElement("p");

    message.id = "wpeStatus";

    message.setAttribute(
      "aria-live",
      "polite"
    );

    message.style.cssText = `
      color:#183B40;
      font-size:12px;
      line-height:1.5;
    `;

    message.textContent =
      "Exportación unificada disponible.";

    el("wpStudio")?.appendChild(message);
  }

  function connectButtons() {
    const buttons = [
      "wpExport",
      "mobileExportPhoto"
    ];

    // Captura en window para interceptar
    // los exportadores anteriores.

    window.addEventListener("click", event => {
      const button = event.target.closest?.("button");

      if (!button || !buttons.includes(button.id)) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();

      exportOriginal();

    }, true);

    if (el("wpExport")) {
      el("wpExport").textContent = "Descargar foto";
    }
  }

  function init() {
    if (window.wandersOriginalQualityReady) {
      return;
    }

    if (
      !el("wpStudio") ||
      !el("photoCanvas") ||
      typeof applyComposition !== "function" ||
      typeof renderPhoto !== "function" ||
      typeof downloadBlob !== "function"
    ) {
      console.warn(
        "Original Quality: dependencias no disponibles."
      );

      return;
    }

    installResolution();
    connectButtons();

    window.wandersExportOriginal = exportOriginal;

    window.wandersOriginalQualityReady = true;

    console.log(
      "Wanders Photography 6.0 — Original Quality Ready"
    );
  }

  function start() {
    setTimeout(init, 150);
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      start
    );
  } else {
    start();
  }

})();

// ==========================================
// WANDERS — EXPORT TO CREATOR HUB
// ==========================================

(() => {

  "use strict";

  let pending = null;
  let pendingTimer = null;

  function install() {

    if (
      document.getElementById(
        "wandersExportHub"
      )
    ) return;

    if (
      typeof downloadBlob !== "function"
    ) return;

    const originalDownload = downloadBlob;

    downloadBlob = function(blob, filename) {

      if (pending) {

        const job = pending;

        pending = null;

        clearTimeout(pendingTimer);

        job.button.disabled = false;

        job.button.textContent =
          "✦ Exportar a Creator Hub";

        if (
          blob instanceof Blob &&
          blob.type.startsWith("image/") &&
          job.token === driveToken
        ) {

          try {

            window.wandersReceiveEdition(
              blob,
              filename,
              "Magic Edit"
            );

            return;

          } catch (error) {

            alert(
              error.message +
              " Se descargará la fotografía."
            );

          }

        }

      }

      return originalDownload.apply(
        this, arguments
      );

    };

    const workspace =
      document.getElementById(
        "editorWorkspace"
      );

    const sidebar =
      workspace?.querySelector(
        ".editor-sidebar"
      );

    if (!sidebar) return;

    const button =
      document.createElement("button");

    button.id = "wandersExportHub";
    button.type = "button";

    button.textContent =
      "✦ Exportar a Creator Hub";

    button.style.cssText = `
      width:100%;
      padding:13px;
      margin:10px 0;
      border:1px solid #648C76;
      border-radius:12px;
      background:#183B40;
      color:#F4F3EE;
      font:inherit;
      font-size:13px;
      font-weight:600;
      cursor:pointer;
    `;

    button.onclick = () => {

      if (pending) return;

      if (
        typeof window.wandersReceiveEdition
          !== "function"
      ) {

        alert(
          "Actualiza Creator Hub primero."
        );

        return;

      }

      if (!originalImage) {

        alert(
          "Abre una fotografía primero."
        );

        return;

      }

      const exportButton =
        document.getElementById("wpExport") ||
        document.getElementById(
          "mobileExportPhoto"
        );

      if (!exportButton) {

        alert(
          "No se encontró el exportador."
        );

        return;

      }

      pending = {
        button,
        token: driveToken
      };

      button.disabled = true;

      button.textContent =
        "Preparando máxima calidad…";

      pendingTimer = setTimeout(() => {

        pending = null;

        button.disabled = false;

        button.textContent =
          "✦ Exportar a Creator Hub";

        alert(
          "No se recibió la exportación. " +
          "Utiliza el exportador habitual."
        );

      }, 60000);

      try {

        exportButton.click();

      } catch (error) {

        pending = null;

        clearTimeout(pendingTimer);

        button.disabled = false;

        button.textContent =
          "✦ Exportar a Creator Hub";

        alert(error.message);

      }

    };

    sidebar.appendChild(button);

  }

  if (
    document.readyState === "loading"
  ) {

    document.addEventListener(
      "DOMContentLoaded", install
    );

  } else {

    install();

  }

})();
