// WANDERS OCEAN VIDEO ID 2.0
// Identifica el animal que se ve en un fotograma de video.
// Lo usan el panel de Video y el visor de "Mis memorias".

(() => {

  "use strict";

  const $ = id => document.getElementById(id);

  function captureFrame(video) {

    if (
      video.readyState < 2 ||
      !video.videoWidth ||
      !video.videoHeight ||
      video.seeking
    ) {
      throw new Error("Abre un video y selecciona un fotograma.");
    }

    const scale = Math.min(
      1, 1024 / Math.max(video.videoWidth, video.videoHeight)
    );

    const frame = document.createElement("canvas");

    frame.width = Math.max(1, Math.round(video.videoWidth * scale));
    frame.height = Math.max(1, Math.round(video.videoHeight * scale));

    frame.getContext("2d").drawImage(video, 0, 0, frame.width, frame.height);

    return new Promise((resolve, reject) => {

      frame.toBlob(blob => {

        frame.width = 0;
        frame.height = 0;

        if (blob) resolve(blob);
        else reject(new Error("No se pudo capturar el fotograma."));

      }, "image/jpeg", .85);

    });
  }

  function text(tag, value) {

    const element = document.createElement(tag);

    element.textContent = value;

    return element;
  }

  function renderSpecies(result, box, info) {

    const image = document.createElement("img");

    image.src = result.image;
    image.alt = "Fotograma analizado";
    image.style.cssText =
      "width:100%;max-height:220px;object-fit:contain;border-radius:12px;";

    const save = text("button", "Guardar en Marine Collection");

    save.onclick = () => {

      try {

        if (!confirm("¿Guardar esta identificación?")) return;

        const saved = window.wandersSaveMarineResult(result);

        info.textContent = saved
          ? "Avistamiento guardado."
          : "Este avistamiento ya existe.";

        save.disabled = true;

      } catch (error) {

        info.textContent = error.message;

      }

    };

    box.replaceChildren(
      image,
      text("h3", result.data.commonName || "No identificada"),
      text("em", result.data.scientificName || ""),
      text(
        "p",
        "Confianza estimada: " + (result.data.confidence || "No determinada")
      ),
      text("p", result.data.identification || ""),
      save
    );
  }

  // Envía una imagen a la IA y muestra el resultado.
  // ui = { button, info, box, active(), sourceFileId }
  async function identifyBlob(blob, context, ui, extra, video) {

    const {button, info, box} = ui;

    button.disabled = true;
    box.replaceChildren();

    const source = video ? video.currentSrc : "";

    try {

      info.textContent =
        "Enviando el fotograma (" + Math.round(blob.size / 1024) + " KB) a la IA… " +
        "puede tardar hasta 2 minutos.";

      const result = await window.wandersIdentifySpecies(blob, context);

      if (
        (video && video.currentSrc !== source) ||
        (ui.active && !ui.active())
      ) {
        throw new Error("El video activo cambió.");
      }

      result.mediaType = "video";
      Object.assign(result, extra);

      if (ui.sourceFileId) result.sourceFileId = ui.sourceFileId;

      renderSpecies(result, box, info);

      info.textContent = "Identificación propuesta por IA.";

    } catch (error) {

      info.textContent = "No se pudo identificar: " + error.message;

    } finally {

      button.disabled = false;

    }
  }

  async function identifyFrame(video, ui) {

    if (typeof window.wandersIdentifySpecies !== "function") {
      ui.info.textContent = "Wanders AI no está disponible.";
      return;
    }

    let blob;

    try {
      blob = await captureFrame(video);
    } catch (error) {
      ui.info.textContent = error.message;
      return;
    }

    if (!confirm("¿Enviar este fotograma a Gemini?")) return;

    video.pause();

    const seconds = video.currentTime;
    const streamed = /\/drive-stream\//.test(video.currentSrc);
    const source = video.currentSrc;
    const handler = video.onerror;

    // Un video que se reproduce desde Drive sigue bajando aunque esté en
    // pausa y le quita internet a la IA. Se detiene mientras se identifica
    // y se reanuda en el mismo segundo al terminar.
    if (streamed) {
      video.onerror = null;
      video.removeAttribute("src");
      video.load();

      navigator.serviceWorker?.controller?.postMessage({type: "stop-streams"});

      ui.info.textContent = "Deteniendo el video para liberar tu conexión…";

      await new Promise(resolve => setTimeout(resolve, 1200));
    }

    try {

      await identifyBlob(
        blob,
        "Fotograma de video en segundo " + seconds.toFixed(1),
        ui,
        {videoTime: seconds},
        streamed ? null : video
      );

    } finally {

      if (streamed && !video.getAttribute("src")) {

        video.addEventListener("loadedmetadata", () => {
          video.currentTime = seconds;
        }, {once: true});

        video.src = source;
        video.onerror = handler;
      }

    }
  }

  // Una captura de pantalla del video (para videos que no se pueden abrir aquí).
  async function identifyScreenshot(file, ui) {

    if (typeof window.wandersIdentifySpecies !== "function") {
      ui.info.textContent = "Wanders AI no está disponible.";
      return;
    }

    if (!confirm("¿Enviar esta captura a Gemini?")) return;

    await identifyBlob(file, "Captura de pantalla de un video", ui, {});
  }

  window.wandersIdentifyScreenshot = identifyScreenshot;

  window.wandersIdentifyVideoFrame = identifyFrame;

  function init() {

    if ($("oceanVideoID")) return;

    const video = $("videoSource");
    const workspace = $("videoWorkspace");

    if (!video || !workspace) return;

    const panel = document.createElement("section");

    panel.id = "oceanVideoID";

    panel.style.cssText = `
      background:#F4F3EE;
      color:#183B40;
      border:1px solid #A4C3AD;
      border-radius:16px;
      padding:16px;
      margin:16px 0;
    `;

    panel.innerHTML = `
      <small>WANDERS · OCEAN ID</small>
      <h3>Identificar especie en video</h3>
      <p>Pausa el video donde se vea el animal.</p>
      <button id="ovidIdentify">Identificar fotograma</button>
      <p id="ovidStatus" role="status"></p>
      <div id="ovidResult"></div>
    `;

    workspace.appendChild(panel);

    const button = $("ovidIdentify");

    button.onclick = () => identifyFrame(video, {
      button,
      info: $("ovidStatus"),
      box: $("ovidResult"),
      sourceFileId: video.dataset.driveId || ""
    });

  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
