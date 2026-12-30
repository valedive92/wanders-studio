
// ==========================================
// WANDERS VIDEO STUDIO 6.0
// Cinema Performance Engine
// ==========================================

(() => {
  "use strict";

  const VERSION = "6.0";
  const $ = id => document.getElementById(id);
  const clamp = (n, min, max) =>
    Math.max(min, Math.min(max, n));

  let engine = null;
  let exporting = false;
  let cancelled = false;
  let watermarkFile = null;

  const LOOK_NAME = "wanders-look.cube";

  function status(message) {
    if ($("ovlStatus")) {
      $("ovlStatus").textContent = message;
    }
  }

  function progress(percent) {
    percent = clamp(percent, 0, 100);

    if ($("wvProgress")) {
      $("wvProgress").style.width = percent + "%";
    }

    if ($("wvPercent")) {
      $("wvPercent").textContent =
        Math.round(percent) + "%";
    }
  }

  function value(id, fallback = 0) {
    const n = Number($(id)?.value ?? fallback);
    return Number.isFinite(n) ? n : fallback;
  }

  function checkCancelled() {
    if (cancelled) {
      throw new Error("Exportación cancelada.");
    }
  }

  // ==========================================
  // MOTOR FFMPEG
  // ==========================================

  async function loadEngine() {
    if (engine) return engine;

    status("Preparando el motor de video…");

    const { FFmpeg } = await import(
      "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js"
    );

    checkCancelled();

    const instance = new FFmpeg();

    const baseURL =
      "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm";

    const workerURL =
      "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/worker.js";

    const workerBlob = new Blob(
      [`import "${workerURL}";`],
      { type: "text/javascript" }
    );

    const localWorkerURL =
      URL.createObjectURL(workerBlob);

    engine = instance;

    instance.on("log", ({ message }) => {
      console.log("[Wanders Video]", message);
    });

    instance.on("progress", ({ progress: p }) => {
      if (!exporting || cancelled) return;

      if (Number.isFinite(p)) {
        const percent = clamp(p * 100, 0, 98);

        progress(percent);

        status(
          "Procesando video · " +
          Math.round(percent) + "%"
        );
      }
    });

    try {
      await instance.load({
        classWorkerURL: localWorkerURL,
        coreURL: baseURL + "/ffmpeg-core.js",
        wasmURL: baseURL + "/ffmpeg-core.wasm"
      });

      checkCancelled();

      return instance;

    } catch (error) {
      instance.terminate();

      if (engine === instance) {
        engine = null;
      }

      throw error;

    } finally {
      URL.revokeObjectURL(localWorkerURL);
    }
  }

  // ==========================================
  // AJUSTES DEL VIDEO
  // ==========================================

  function getSettings(video) {
    const canvas = $("videoCanvas");

    const active = document.querySelector(
      "[data-ovl-ratio].active"
    );

    let ratio = active?.dataset.ovlRatio || "original";

    if (canvas?.width && canvas?.height) {
      const r = canvas.width / canvas.height;

      const ratios = [
        ["9:16", 9 / 16],
        ["4:5", 4 / 5],
        ["1:1", 1],
        ["16:9", 16 / 9]
      ];

      ratio = ratios.find(
        item => Math.abs(r - item[1]) < .01
      )?.[0] || "original";
    }

    return {
      start: value("ovlIn", 0),
      end: value("ovlOut", video.duration),

      quality:
        $("wvResolution")?.value || "1080",

      speed: value("ovlSpeed", 1),

      fps: $("cinemaFPS")?.value || "original",

      brightness: value("ovlControl-brightness"),
      contrast: value("ovlControl-contrast"),
      saturation: value("ovlControl-saturation"),
      red: value("ovlControl-red"),
      warmth: value("ovlControl-warmth"),
      tint: value("ovlControl-tint"),
      dehaze: value("ovlControl-dehaze"),

      audio: $("ovlAudio")?.checked ?? true,

      encoding: $("wvEncoding")?.value || "balanced",

      watermark: $("wvWatermark")?.value || "none",

      watermarkSize: value("wvWatermarkSize", 18),

      watermarkOpacity: value(
        "wvWatermarkOpacity", 80
      ) / 100,

      watermarkPosition:
        $("wvWatermarkPosition")?.value ||
        "bottom-right",

      ratio
    };
  }

  // ==========================================
  // RESOLUCION Y FORMATO
  // ==========================================

  function getDimensions(video, s) {
    let width = video.videoWidth;
    let height = video.videoHeight;

    if (s.ratio !== "original") {
      const [a, b] = s.ratio.split(":").map(Number);
      const ratio = a / b;

      if (width / height > ratio) {
        width = height * ratio;
      } else {
        height = width / ratio;
      }
    }

    const even = n =>
      Math.max(2, Math.floor(n / 2) * 2);

    const cropWidth = even(width);
    const cropHeight = even(height);

    let scale = 1;

    if (s.quality !== "original") {
      const quality = Number(s.quality);

      scale = Math.min(
        1,
        quality / Math.min(width, height),
        quality * 16 / 9 / Math.max(width, height)
      );
    }

    return {
      cropWidth,
      cropHeight,
      width: even(cropWidth * scale),
      height: even(cropHeight * scale)
    };
  }

  // ==========================================
  // COLOR ENGINE OPTIMIZADO
  // ==========================================

  window.wandersBuildVideoFilters = (video, s) => buildFilters(video, s);

  function buildFilters(video, s) {
    const d = getDimensions(video, s);
    const filters = [];

    const n = value => Number(value).toFixed(6);

    filters.push(
      `crop=${d.cropWidth}:${d.cropHeight}`
    );

    if (
      d.width !== d.cropWidth ||
      d.height !== d.cropHeight
    ) {
      filters.push(
        `scale=${d.width}:${d.height}:flags=bicubic`
      );
    }

    // Balance de blancos con gotero (misma curva que el preview).
    const lab = window.wandersVideoColor;
    const act = lab?.active() || {};

    if (act.wb) {
      const w = lab.wbCurves();

      filters.push(
        "curves=r='" + w.r + "':g='" + w.g + "':b='" + w.b + "'"
      );
    }

    // Mezcla de canales más ligera que GEQ.

    const recovery =
      clamp(s.red / 100, 0, 1) * .65;

    if (recovery > 0) {
      filters.push(
        "colorchannelmixer=" +
        `rr=${n(1 - recovery)}:` +
        `rg=${n(recovery * .5)}:` +
        `rb=${n(recovery * .5)}`
      );
    }

    const warmth = clamp(s.warmth / 150, -.3, .3);
    const tint = clamp(s.tint / 150, -.3, .3);

    if (warmth || tint) {
      filters.push(
        "colorbalance=" +
        `rm=${n(warmth + tint * .5)}:` +
        `gm=${n(-tint)}:` +
        `bm=${n(-warmth)}`
      );
    }

    const brightness = clamp(
      s.brightness * 1.5 / 255,
      -.5, .5
    );

    const contrast = clamp(
      (259 * (s.contrast + 255)) /
      (255 * (259 - s.contrast)) *
      (1 + s.dehaze / 250),
      .1, 3
    );

    const saturation = clamp(
      1 + s.saturation / 100,
      0, 3
    );

    filters.push("format=yuv420p");

    filters.push(
      `eq=brightness=${n(brightness)}:` +
      `contrast=${n(contrast)}:` +
      `saturation=${n(saturation)}`
    );

    // Tono, intensidad y tintes de color (pestaña Color), igual que el preview.
    if (act.tone || act.vibrance || act.tint) {

      filters.push("format=gbrp");

      if (act.tone) {
        filters.push("curves=all='" + lab.toneCurve() + "'");
      }

      if (act.vibrance) {
        filters.push(
          "vibrance=intensity=" +
          n(clamp(lab.vibrance() * 0.6, -2, 2))
        );
      }

      if (act.tint) {
        const t = lab.tintCurves();

        filters.push(
          "curves=r='" + t.r + "':g='" + t.g + "':b='" + t.b + "'"
        );
      }

      filters.push("format=yuv420p");
    }

    // Curvas y color por tonos (histograma/curva/mezclador), igual que el preview.
    const look = window.wandersLook;

    if (look && look.active()) {
      filters.push("format=gbrp");

      const curve = look.curveFilter();
      if (curve) filters.push(curve);

      if (look.hslActive()) {
        filters.push("lut3d=file=" + LOOK_NAME + ":interp=trilinear");
      }

      filters.push("format=yuv420p");
    }

    filters.push("setpts=PTS-STARTPTS");

    if (s.speed !== 1) {
      filters.push(`setpts=PTS/${s.speed}`);
    }

    if (s.fps !== "original") {
      filters.push(`fps=${Number(s.fps)}`);
    }

    filters.push("setsar=1");

    return {
      filter: filters.join(","),
      dimensions: d
    };
  }

  // ==========================================
  // WATERMARK STUDIO
  // ==========================================

  async function prepareWatermark(s, dimensions) {
    if (s.watermark === "none") return null;

    let blob;

    if (s.watermark === "custom") {
      if (!watermarkFile) {
        throw new Error(
          "Selecciona una imagen para la marca de agua."
        );
      }

      blob = watermarkFile;

    } else {
      const filename =
        s.watermark === "studio"
          ? "logo-studio.png"
          : "logo-vale.png";

      const response = await fetch(
        new URL(filename, document.baseURI)
      );

      if (!response.ok) {
        throw new Error(
          "No se encontró " + filename
        );
      }

      blob = await response.blob();
    }

    const url = URL.createObjectURL(blob);

    try {
      const img = new Image();

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(
          new Error("Logo no válido.")
        );

        img.src = url;
      });

      checkCancelled();

      const scale = Math.min(
        dimensions.width *
          s.watermarkSize / 100 / img.naturalWidth,

        dimensions.height *
          .22 / img.naturalHeight
      );

      const canvas = document.createElement("canvas");

      canvas.width = Math.max(
        1, Math.round(img.naturalWidth * scale)
      );

      canvas.height = Math.max(
        1, Math.round(img.naturalHeight * scale)
      );

      const ctx = canvas.getContext("2d");

      ctx.globalAlpha = s.watermarkOpacity;

      ctx.drawImage(
        img, 0, 0, canvas.width, canvas.height
      );

      const png = await new Promise(resolve => {
        canvas.toBlob(resolve, "image/png");
      });

      if (!png) {
        throw new Error("No se pudo preparar el logo.");
      }

      return new Uint8Array(
        await png.arrayBuffer()
      );

    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function watermarkCoordinates(position, d) {
    const margin = Math.max(
      8, Math.round(Math.min(d.width, d.height) * .035)
    );

    const positions = {
      "bottom-right":
        `W-w-${margin}:H-h-${margin}`,

      "bottom-left":
        `${margin}:H-h-${margin}`,

      "top-right":
        `W-w-${margin}:${margin}`,

      "top-left":
        `${margin}:${margin}`,

      "center":
        "(W-w)/2:(H-h)/2"
    };

    return positions[position] ||
      positions["bottom-right"];
  }

  // ==========================================
  // CANCELAR EXPORTACION
  // ==========================================

  function cancelExport() {
    if (!exporting) return;

    cancelled = true;

    if (engine) {
      engine.terminate();
      engine = null;
    }

    status("Cancelando exportación…");
  }

  // ==========================================
  // EXPORTACION PROFESIONAL
  // ==========================================

  async function exportCinema() {
    if (exporting) return;

    const video = $("videoSource");

    if (!video || video.readyState < 2) {
      status("Importa un video primero.");
      return;
    }

    exporting = true;
    cancelled = false;

    progress(0);

    const controls = [
      ...document.querySelectorAll(
        ".ovl-studio button," +
        ".ovl-studio input," +
        ".ovl-studio select," +
        "#videoInput," +
        "#wvStudio button," +
        "#wvStudio input," +
        "#wvStudio select"
      )
    ].filter(c => c.id !== "wvCancel");

    const uniqueControls = [...new Set(controls)];

    const previousStates = uniqueControls.map(
      control => control.disabled
    );

    uniqueControls.forEach(control => {
      control.disabled = true;
    });

    $("wvCancel").disabled = false;

    const inputName = "wanders-input";
    const outputName = "wanders-output.mp4";
    const logoName = "wanders-watermark.png";

    let ffmpeg = null;

    try {
      video.pause();

      const s = getSettings(video);

      if (
        !Number.isFinite(s.end) ||
        s.start < 0 ||
        s.end <= s.start ||
        s.end > video.duration + .05
      ) {
        throw new Error("Selecciona un recorte válido.");
      }

      s.end = Math.min(s.end, video.duration);

      if (s.speed < .5 || s.speed > 2) {
        throw new Error("Velocidad no compatible.");
      }

      const { filter, dimensions } =
        buildFilters(video, s);

      const watermark = await prepareWatermark(
        s, dimensions
      );

      checkCancelled();

      ffmpeg = await loadEngine();

      checkCancelled();

      status("Leyendo video original…");

      const response = await fetch(video.dataset.originalSrc || video.currentSrc);

      if (!response.ok) {
        throw new Error("No se pudo leer el video.");
      }

      const inputBlob = await response.blob();

      const onPhone = /iPhone|iPad|Android/i.test(
        navigator.userAgent
      ) || (
        navigator.platform === "MacIntel" &&
        navigator.maxTouchPoints > 1
      );

      if (onPhone && inputBlob.size > 400 * 1048576) {
        status(
          "Video pesado (" +
          Math.round(inputBlob.size / 1048576) +
          " MB). Si Safari se cierra, recorta el video " +
          "o usa Full HD / 720p."
        );
      }

      const bytes = new Uint8Array(
        await inputBlob.arrayBuffer()
      );

      checkCancelled();

      await ffmpeg.writeFile(inputName, bytes);

      const lookCube = window.wandersLook && window.wandersLook.cube();
      if (lookCube) {
        await ffmpeg.writeFile(LOOK_NAME, new TextEncoder().encode(lookCube));
      }

      if (watermark) {
        await ffmpeg.writeFile(logoName, watermark);
      }

      checkCancelled();

      const duration =
        (s.end - s.start) / s.speed;

      const modes = {
        fast: {
          preset: "ultrafast",
          crf: "23"
        },

        balanced: {
          preset: "veryfast",
          crf: "20"
        },

        quality: {
          preset: "fast",
          crf: "17"
        }
      };

      const mode =
        modes[s.encoding] || modes.balanced;

      // "Sin recomprimir": solo recorta, copia el video y el audio tal cual (calidad idéntica).
      let args;

      if (s.encoding === "copy") {
        args = [
          "-y",
          "-ss", s.start.toFixed(6),
          "-i", inputName,
          "-t", duration.toFixed(6),
          "-map", "0:v:0",
          "-c:v", "copy"
        ];

        if (s.audio) {
          args.push("-map", "0:a:0?", "-c:a", "copy");
        } else {
          args.push("-an");
        }

        args.push(
          "-avoid_negative_ts", "make_zero",
          "-movflags", "+faststart",
          outputName
        );

      } else {
        args = [
          "-y",
          "-ss", s.start.toFixed(6),
          "-i", inputName
        ];

        if (watermark) {
          args.push("-i", logoName);

          const coordinates =
            watermarkCoordinates(
              s.watermarkPosition,
              dimensions
            );

          args.push(
            "-filter_complex",

            `[0:v]${filter}[base];` +
            `[base][1:v]overlay=${coordinates}:` +
            "eof_action=repeat:format=auto[outv]",

            "-map", "[outv]"
          );

        } else {
          args.push(
            "-map", "0:v:0",
            "-vf", filter
          );
        }

        args.push(
          "-t", duration.toFixed(6),
          "-c:v", "libx264",
          "-preset", mode.preset,
          "-crf", mode.crf,
          "-pix_fmt", "yuv420p",
          "-threads", "1"
        );

        if (s.fps === "original") {
          args.push("-fps_mode", "passthrough");
        } else {
          args.push("-fps_mode", "cfr");
        }

        if (s.audio) {
          args.push(
            "-map", "0:a:0?",
            "-c:a", "aac",
            "-b:a", "192k"
          );

          if (s.speed !== 1) {
            args.push(
              "-af", `atempo=${s.speed}`
            );
          }

        } else {
          args.push("-an");
        }

        args.push(
          "-movflags", "+faststart",
          outputName
        );

      }

      status(
        "Procesando " +
        dimensions.width + " × " +
        dimensions.height + "…"
      );

      if (s.encoding === "copy") {
        status("Sin recomprimir: solo se recorta. No se aplican color, formato ni marca de agua.");
      }

      console.log("Wanders FFmpeg:", args);

      const exitCode = await ffmpeg.exec(args);

      checkCancelled();

      if (exitCode !== 0) {
        throw new Error(
          "No se pudo completar el video. " +
          "Prueba el modo rápido o 720p."
        );
      }

      progress(99);

      status("Preparando archivo MP4…");

      const data = await ffmpeg.readFile(outputName);

      checkCancelled();

      const blob = new Blob(
        [data],
        { type: "video/mp4" }
      );

      if (!blob.size) {
        throw new Error("El video generado está vacío.");
      }

      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;
      link.download =
        "wanders-video-" + Date.now() + ".mp4";

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 60000);

      progress(100);

      status(
        "✓ MP4 listo · " +
        dimensions.width + " × " +
        dimensions.height + " · " +
        (blob.size / 1048576).toFixed(1) +
        " MB"
      );

    } catch (error) {
      if (cancelled) {
        status("Exportación cancelada.");
        progress(0);

      } else {
        console.error("Video Studio:", error);
        status("Error: " + error.message);
        progress(0);
      }

    } finally {
      if (ffmpeg && engine === ffmpeg) {
        for (const filename of [
          inputName,
          outputName,
          logoName,
          LOOK_NAME
        ]) {
          await ffmpeg.deleteFile(filename)
            .catch(() => {});
        }
      }

      uniqueControls.forEach((control, index) => {
        control.disabled = previousStates[index];
      });

      $("wvCancel").disabled = true;

      exporting = false;
    }
  }

  // ==========================================
  // VISTA PREVIA COMPATIBLE
  // Para videos que el navegador no puede mostrar (HEVC/HDR en Windows):
  // se crea una copia ligera H.264 solo para ver y editar.
  // La exportación sigue usando el video ORIGINAL.
  // ==========================================

  window.wandersMakePreviewProxy = async function (video) {
    const inName = "proxy_in";
    const outName = "proxy_out.mp4";
    const originalSrc = video.dataset.originalSrc || video.currentSrc;
    let ffmpeg = null;

    try {
      ffmpeg = await loadEngine();
      status("Creando vista previa compatible… (el original no se toca)");

      const response = await fetch(originalSrc);
      if (!response.ok) throw new Error("No se pudo leer el video.");

      await ffmpeg.writeFile(inName, new Uint8Array(await (await response.blob()).arrayBuffer()));

      const onProgress = ({ progress: p }) => {
        if (Number.isFinite(p)) status("Creando vista previa compatible · " + Math.round(clamp(p * 100, 0, 99)) + "%");
      };
      ffmpeg.on("progress", onProgress);

      const code = await ffmpeg.exec([
        "-i", inName,
        "-vf", "scale=-2:540,format=yuv420p",
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "27",
        "-c:a", "aac", "-b:a", "96k",
        "-movflags", "+faststart",
        outName
      ]);
      ffmpeg.off("progress", onProgress);

      if (code !== 0) throw new Error("No se pudo crear la vista previa.");

      const data = await ffmpeg.readFile(outName);
      const url = URL.createObjectURL(new Blob([data], { type: "video/mp4" }));
      const time = video.currentTime;

      video.dataset.originalSrc = originalSrc;
      video.src = url;
      video.addEventListener("loadeddata", () => {
        try { video.currentTime = time || 0.01; } catch (e) { /* sin acción */ }
      }, { once: true });
      status("Vista previa lista. Al exportar se usa tu video original con toda su calidad.");
      return true;

    } catch (error) {
      console.error("Vista previa compatible:", error);
      status("No pude crear la vista previa: " + error.message);
      return false;

    } finally {
      if (ffmpeg) {
        for (const name of [inName, outName]) await ffmpeg.deleteFile(name).catch(() => {});
      }
    }
  };

  // ==========================================
  // INTERFAZ VIDEO STUDIO
  // ==========================================

  function init() {
    const exportButton = $("ovlExport");

    if (!exportButton) {
      console.error(
        "Video: no se encontró el editor. Recarga la página."
      );
      return;
    }

    if ($("wvStudio")) return;

    const panel = document.createElement("section");

    panel.id = "wvStudio";

    panel.innerHTML = `
      <div class="wv-heading">
        <small>WANDERS STUDIO</small>
        <h3>Video Export Pro</h3>
        <p>Ocean Cinema Engine 6.0</p>
      </div>

      <label>Resolución de exportación</label>

      <select id="wvResolution">
        <option value="original">
          Resolución original
        </option>
        <option value="2160">4K</option>
        <option value="1080" selected>
          Full HD · 1080p
        </option>
        <option value="720">HD · 720p</option>
      </select>

      <label>Fotogramas por segundo</label>

      <select id="cinemaFPS">
        <option value="original">
          FPS originales
        </option>
        <option value="24">24 FPS · Cinema</option>
        <option value="30">30 FPS · Social</option>
        <option value="60">60 FPS</option>
      </select>

      <label>Procesamiento</label>

      <select id="wvEncoding">
        <option value="fast">
          Rápido
        </option>
        <option value="balanced" selected>
          Equilibrado
        </option>
        <option value="quality">
          Máxima calidad
        </option>
        <option value="copy">
          Sin recomprimir (solo recorte, calidad idéntica)
        </option>
      </select>

      <div class="wv-divider"></div>

      <h3>Watermark Studio</h3>

      <label>Marca de agua</label>

      <select id="wvWatermark">
        <option value="none">Sin marca de agua</option>
        <option value="studio">Wanders Studio</option>
        <option value="vale">Wanders by Vale</option>
        <option value="custom">Logo personalizado</option>
      </select>

      <div id="wvWatermarkControls" hidden>

        <input
          id="wvWatermarkFile"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
        >

        <label>Posición</label>

        <select id="wvWatermarkPosition">
          <option value="bottom-right">
            Inferior derecha
          </option>
          <option value="bottom-left">
            Inferior izquierda
          </option>
          <option value="top-right">
            Superior derecha
          </option>
          <option value="top-left">
            Superior izquierda
          </option>
          <option value="center">
            Centro
          </option>
        </select>

        <label>
          Tamaño
          <span id="wvSizeLabel">18%</span>
        </label>

        <input
          id="wvWatermarkSize"
          type="range"
          min="8"
          max="45"
          value="18"
        >

        <label>
          Opacidad
          <span id="wvOpacityLabel">80%</span>
        </label>

        <input
          id="wvWatermarkOpacity"
          type="range"
          min="10"
          max="100"
          value="80"
        >

      </div>

      <div class="wv-divider"></div>

      <div class="wv-progress-heading">
        <span>Exportación MP4</span>
        <span id="wvPercent">0%</span>
      </div>

      <div class="wv-track">
        <div id="wvProgress"></div>
      </div>

      <button id="wvCancel" type="button" disabled>
        Cancelar exportación
      </button>

      <p class="wv-note">
        Procesamiento local del archivo original.
        Los videos largos y 4K requieren más memoria.
      </p>
    `;

    // El panel va al inicio de la pestaña "Exportar", antes del audio.
    const audioTitle = $("ovlAudio")
      .closest("label")
      .previousElementSibling;

    audioTitle.insertAdjacentElement("beforebegin", panel);

    // Evitar dos selectores de resolución.


    const css = document.createElement("style");

    css.textContent = `
      #wvStudio {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #A4C3AD;
        border-radius: 20px;
        padding: 18px;
        margin: 12px 0;
        font-family: Montserrat, sans-serif;
        min-width: 0;
      }

      #wvStudio * {
        box-sizing: border-box;
      }

      #wvStudio [hidden] {
        display: none !important;
      }

      #wvStudio h3 {
        color: #183B40 !important;
        margin: 6px 0;
        font-size: 17px;
      }

      #wvStudio small {
        letter-spacing: 2px;
        font-size: 9px;
      }

      #wvStudio p {
        color: #183B40 !important;
        font-size: 11px;
      }

      #wvStudio label {
        display: flex;
        justify-content: space-between;
        margin: 14px 0 7px;
        color: #183B40 !important;
        font-size: 12px;
        font-weight: 500;
      }

      #wvStudio select,
      #wvStudio button {
        width: 100%;
        min-height: 42px;
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #A4C3AD !important;
        border-radius: 10px;
        padding: 10px;
        font: inherit;
        font-size: 12px;
      }

      #wvStudio input[type="range"] {
        width: 100%;
        accent-color: #648C76;
      }

      #wvStudio .wv-divider {
        height: 1px;
        background: #A4C3AD;
        margin: 20px 0;
      }

      #wvStudio .wv-progress-heading {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
      }

      #wvStudio .wv-track {
        height: 8px;
        background: #A4C3AD;
        border-radius: 20px;
        overflow: hidden;
        margin: 10px 0 14px;
      }

      #wvProgress {
        height: 100%;
        width: 0;
        background: #183B40;
        transition: width .2s ease;
      }

      #wvStudio button:disabled {
        opacity: .45;
      }

      #ovlExport {
        background: #183B40 !important;
        color: #F4F3EE !important;
      }

      @media(max-width: 760px) {
        #wvStudio {
          padding: 14px;
        }

        #wvStudio select,
        #wvStudio button {
          min-height: 44px;
        }
      }
    `;

    document.head.appendChild(css);

    $("wvWatermark").onchange = () => {
      const selection = $("wvWatermark").value;

      $("wvWatermarkControls").hidden =
        selection === "none";

      $("wvWatermarkFile").hidden =
        selection !== "custom";
    };

    $("wvWatermarkFile").onchange = event => {
      watermarkFile =
        event.target.files?.[0] || null;
    };

    $("wvWatermarkSize").oninput = () => {
      $("wvSizeLabel").textContent =
        $("wvWatermarkSize").value + "%";
    };

    $("wvWatermarkOpacity").oninput = () => {
      $("wvOpacityLabel").textContent =
        $("wvWatermarkOpacity").value + "%";
    };

    $("wvCancel").onclick = cancelExport;

    exportButton.onclick = exportCinema;

    exportButton.textContent = "Exportar Video Pro";

    console.log(
      "Wanders Video Studio " +
      VERSION + " — Ready"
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
