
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

    const keys = [
      "brightness",
      "contrast",
      "saturation",
      "red",
      "warmth",
      "tint",
      "dehaze"
    ];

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
          <span class="ovl-eyebrow">WANDERS STUDIO 3.1</span>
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

            <button id="ovlBack">↶ 5s</button>
            <button id="ovlPlay">▶</button>
            <button id="ovlForward">5s ↷</button>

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
                ▶ Previsualizar recorte
              </button>
              <button id="ovlResetTrim">
                Restablecer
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
              Calidad
            </button>
          </div>

          <section data-ovl-panel="magic">

            <h3>Magic Edit Video</h3>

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

            <h3>Ajustes profesionales</h3>

            <div id="ovlColorControls"></div>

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

            <h3>Resolución de salida</h3>

            <select id="ovlQuality">
              <option value="720">720p</option>
              <option value="1080" selected>1080p</option>
              <option value="2160">4K</option>
            </select>

            <p>La resolución se limita al tamaño del original.</p>

            <label class="ovl-check">
              <input id="ovlAudio" type="checkbox" checked>
              Conservar audio original
            </label>

            <p id="ovlResolution"></p>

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

    const sliders = [
      ["brightness", "Brillo", -50, 50],
      ["contrast", "Contraste", -50, 80],
      ["saturation", "Saturación", -100, 100],
      ["red", "Recuperación de rojos", 0, 100],
      ["warmth", "Temperatura", -50, 50],
      ["tint", "Matiz", -50, 50],
      ["dehaze", "Eliminar neblina", 0, 100]
    ];

    sliders.forEach(([key, name, min, max]) => {

      const label = document.createElement("label");

      label.className = "ovl-control";

      label.innerHTML = `
        ${name}
        <output id="ovlValue-${key}">0</output>
        <input type="range"
          id="ovlControl-${key}"
          min="${min}" max="${max}" value="0">
      `;

      $("ovlColorControls").appendChild(label);

      $(`ovlControl-${key}`).oninput = event => {

        state[key] = Number(event.target.value);

        $(`ovlValue-${key}`).textContent = state[key];

        render();

      };

    });

    function syncControls() {

      keys.forEach(key => {

        $(`ovlControl-${key}`).value = state[key];

        $(`ovlValue-${key}`).textContent = state[key];

      });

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

      for (let i = 0; i < pixels.length; i += 4) {

        let r = pixels[i];
        let g = pixels[i + 1];
        let b = pixels[i + 2];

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

        pixels[i] = clamp((r - 128) * haze + 128);
        pixels[i + 1] = clamp((g - 128) * haze + 128);
        pixels[i + 2] = clamp((b - 128) * haze + 128);

      }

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

      setStatus("✦ Magic Edit aplicado");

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

    $("ovlQuality").onchange = event => {

      state.quality = Number(event.target.value);

      updateResolution();

    };

    function updateResolution() {

      const d = dimensions(state.quality);

      if (d) {

        $("ovlResolution").textContent =
          `Salida: ${d.width} × ${d.height} px`;

      }

    }

    $("ovlReset").onclick = () => {

      keys.forEach(key => state[key] = 0);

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

      $("ovlPlay").textContent = video.paused ? "▶" : "Ⅱ";

    }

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

    video.addEventListener("seeked", render);

    video.addEventListener("timeupdate", updatePlayer);

    video.addEventListener("pause", updatePlayer);

    video.addEventListener("play", updatePlayer);

    // ======================================
    // EXPORTACION DE VIDEO
    // ======================================

    $("ovlExport").onclick = async () => {

      if (state.recording) return;

      if (!video.src || video.readyState < 2) {

        setStatus("Importa un video primero.");

        return;

      }

      if (!output.captureStream || !window.MediaRecorder) {

        setStatus("Exportación no compatible con este navegador.");

        return;

      }

      let stream = null;
      let audioStream = null;
      let recorder = null;
      let timer = null;

      const disabledControls = [
        ...studio.querySelectorAll("button, input, select")
      ];

      try {

        const start = Number($("ovlIn").value);
        const end = Number($("ovlOut").value);

        if (end <= start) {

          throw new Error("Selecciona un recorte válido.");

        }

        video.pause();

        state.previewEnd = null;

        await seek(start);

        state.recording = true;

        disabledControls.forEach(control => {

          control.disabled = true;

        });

        render();

        stream = output.captureStream(30);

        let audioIncluded = false;

        if ($("ovlAudio").checked) {

          const capture = video.captureStream ||
            video.mozCaptureStream;

          if (capture) {

            try {

              audioStream = capture.call(video);

              const tracks = audioStream.getAudioTracks();

              tracks.forEach(track => stream.addTrack(track));

              audioIncluded = tracks.length > 0;

            } catch (error) {

              audioIncluded = false;

            }

          }

        }

        const formats = [
          "video/mp4",
          "video/webm;codecs=vp9,opus",
          "video/webm;codecs=vp8,opus",
          "video/webm"
        ];

        const mimeType = formats.find(type =>

          MediaRecorder.isTypeSupported(type)

        );

        const options = {

          videoBitsPerSecond:
            state.quality >= 2160 ? 25000000 :
            state.quality >= 1080 ? 12000000 :
            6000000

        };

        if (mimeType) options.mimeType = mimeType;

        recorder = new MediaRecorder(stream, options);

        const chunks = [];

        const finished = new Promise((resolve, reject) => {

          recorder.ondataavailable = event => {

            if (event.data.size) chunks.push(event.data);

          };

          recorder.onerror = () => {

            reject(new Error("Error durante la grabación."));

          };

          recorder.onstop = () => {

            resolve(new Blob(chunks, {
              type: recorder.mimeType
            }));

          };

        });

        // Evita rechazos sin manejar si falla la reproducción.
        finished.catch(() => {});

        recorder.start();

        await video.play();

        const completed = await new Promise(resolve => {

          timer = setInterval(() => {

            const progress = clamp(
              (video.currentTime - start) / (end - start) * 100,
              0,
              100
            );

            setStatus(
              "Exportando… " + Math.round(progress) + "%"
            );

            if (video.currentTime >= end || video.ended) {

              clearInterval(timer);

              resolve(true);

            } else if (video.paused) {

              clearInterval(timer);

              resolve(false);

            }

          }, 30);

        });

        video.pause();

        if (recorder.state !== "inactive") recorder.stop();

        const blob = await finished;

        if (!completed || !blob.size) {

          throw new Error("La exportación fue interrumpida.");

        }

        const extension = blob.type.includes("mp4")
          ? "mp4" : "webm";

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download = "wanders-ocean-" + Date.now() + "." + extension;

        document.body.appendChild(link);

        link.click();

        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 30000);

        setStatus(
          "✓ Video exportado " +
          (audioIncluded ? "con audio." : "sin audio.")
        );

      } catch (error) {

        setStatus("Error: " + error.message);

      } finally {

        clearInterval(timer);

        video.pause();

        if (recorder && recorder.state !== "inactive") {

          recorder.stop();

        }

        stream?.getTracks().forEach(track => track.stop());

        audioStream?.getTracks().forEach(track => track.stop());

        state.recording = false;

        disabledControls.forEach(control => {

          control.disabled = false;

        });

        render();

      }

    };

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

    function loop() {

      if (!video.paused && !video.ended) {

        render();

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

