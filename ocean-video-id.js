
// WANDERS OCEAN VIDEO ID 1.0

(() => {

  "use strict";

  const $ = id => document.getElementById(id);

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

      <p>
        Pausa el video donde se vea el animal.
      </p>

      <button id="ovidIdentify">
        Identificar fotograma
      </button>

      <p id="ovidStatus" role="status"></p>

      <div id="ovidResult"></div>
    `;

    workspace.appendChild(panel);

    const button = $("ovidIdentify");
    const info = $("ovidStatus");
    const resultBox = $("ovidResult");

    button.onclick = async () => {

      if (
        video.readyState < 2 ||
        !video.videoWidth ||
        !video.videoHeight ||
        video.seeking
      ) {
        info.textContent =
          "Abre un video y selecciona un fotograma.";
        return;
      }

      if (
        typeof window.wandersIdentifySpecies
        !== "function"
      ) {
        info.textContent =
          "Wanders AI no está disponible.";
        return;
      }

      if (!confirm(
        "¿Enviar este fotograma a Gemini?"
      )) return;

      video.pause();

      button.disabled = true;
      resultBox.replaceChildren();

      const currentSource = video.currentSrc;
      const seconds = video.currentTime;

      try {

        info.textContent =
          "Capturando fotograma...";

        const frame = document.createElement(
          "canvas"
        );

        const scale = Math.min(
          1,
          1024 / Math.max(
            video.videoWidth,
            video.videoHeight
          )
        );

        frame.width = Math.max(
          1,
          Math.round(video.videoWidth * scale)
        );

        frame.height = Math.max(
          1,
          Math.round(video.videoHeight * scale)
        );

        frame.getContext("2d").drawImage(
          video,
          0, 0,
          frame.width,
          frame.height
        );

        const blob = await new Promise(
          (resolve, reject) => {

            frame.toBlob(value => {

              if (value) resolve(value);
              else reject(
                new Error(
                  "No se pudo capturar el fotograma."
                )
              );

            }, "image/jpeg", .85);

          }
        );

        frame.width = 0;
        frame.height = 0;

        info.textContent =
          "Identificando especie...";

        const result =
          await window.wandersIdentifySpecies(
            blob,
            "Fotograma de video en segundo " +
            seconds.toFixed(1)
          );

        if (
          video.currentSrc !== currentSource
        ) {
          throw new Error(
            "El video activo cambió."
          );
        }

        result.mediaType = "video";
        result.videoTime = seconds;

        const image =
          document.createElement("img");

        image.src = result.image;
        image.alt = "Fotograma analizado";

        image.style.cssText = `
          width:100%;
          max-height:220px;
          object-fit:contain;
          border-radius:12px;
        `;

        const name =
          document.createElement("h3");

        name.textContent =
          result.data.commonName ||
          "No identificada";

        const scientific =
          document.createElement("em");

        scientific.textContent =
          result.data.scientificName || "";

        const description =
          document.createElement("p");

        description.textContent =
          result.data.identification || "";

        const confidence =
          document.createElement("p");

        confidence.textContent =
          "Confianza estimada: " +
          (result.data.confidence ||
           "No determinada");

        const save =
          document.createElement("button");

        save.textContent =
          "Guardar en Marine Collection";

        save.onclick = () => {

          try {

            if (!confirm(
              "¿Guardar esta identificación?"
            )) return;

            const saved =
              window.wandersSaveMarineResult(
                result
              );

            info.textContent = saved
              ? "Avistamiento guardado."
              : "Este avistamiento ya existe.";

            save.disabled = true;

          } catch (error) {

            info.textContent = error.message;

          }

        };

        resultBox.append(
          image,
          name,
          scientific,
          confidence,
          description,
          save
        );

        info.textContent =
          "Identificación propuesta por IA.";

      } catch (error) {

        info.textContent =
          "No se pudo identificar: " +
          error.message;

      } finally {

        button.disabled = false;

      }

    };

    console.log(
      "Wanders Ocean Video ID — Ready"
    );

  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded", init
    );

  } else {

    init();

  }

})();
