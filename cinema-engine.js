
// ==========================================
// WANDERS STUDIO 3.2
// CINEMA ENGINE
// FFmpeg Video Processing
// ==========================================

(() => {

  "use strict";

  const $ = id => document.getElementById(id);

  let engine = null;
  let loading = null;
  let exporting = false;

  const VERSION = "3.2.0";

  function status(message) {

    const element = $("ovlStatus");

    if (element) {
      element.textContent = message;
    }

  }

  function value(id, fallback = 0) {

    return Number($(id)?.value ?? fallback);

  }

  function clamp(n, min, max) {

    return Math.max(min, Math.min(max, n));

  }

  // ==========================================
  // CARGAR FFMPEG
  // ==========================================

  async function loadEngine() {

    if (engine) return engine;

    if (loading) return loading;

    loading = (async () => {

      status("Preparando Cinema Engine…");

      const { FFmpeg } = await import(
        "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js"
      );

      const instance = new FFmpeg();

      const baseURL =
        "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm";

      const workerURL =
        "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/worker.js";

      // Worker local que importa el módulo remoto.

      const workerBlob = new Blob(
        [`import "${workerURL}";`],
        { type: "text/javascript" }
      );

      const localWorkerURL =
        URL.createObjectURL(workerBlob);

      instance.on("log", ({ message }) => {

        console.log("[Cinema Engine]", message);

      });

      instance.on("progress", ({ progress }) => {

        if (!exporting) return;

        if (Number.isFinite(progress)) {

          const percent = Math.round(
            clamp(progress, 0, .99) * 100
          );

          status(
            "Cinema Engine · " +
            percent +
            "% · Procesando video…"
          );

        }

      });

      try {

        await instance.load({

          classWorkerURL: localWorkerURL,

          coreURL: baseURL + "/ffmpeg-core.js",

          wasmURL: baseURL + "/ffmpeg-core.wasm"

        });

      } catch (error) {

        instance.terminate();

        throw error;

      } finally {

        URL.revokeObjectURL(localWorkerURL);

      }

      engine = instance;

      status("✓ Cinema Engine preparado");

      return engine;

    })();

    try {

      return await loading;

    } finally {

      loading = null;

    }

  }

  // ==========================================
  // AJUSTES DEL EDITOR
  // ==========================================

  function getSettings() {

    const video = $("videoSource");

    const canvas = $("videoCanvas");

    const active = document.querySelector(
      "[data-ovl-ratio].active"
    );

    let ratio = active?.dataset.ovlRatio || "original";

    if (canvas?.width && canvas?.height) {

      const r = canvas.width / canvas.height;

      if (Math.abs(r - 9 / 16) < .01) {

        ratio = "9:16";

      } else if (Math.abs(r - 4 / 5) < .01) {

        ratio = "4:5";

      } else if (Math.abs(r - 1) < .01) {

        ratio = "1:1";

      } else if (Math.abs(r - 16 / 9) < .01) {

        ratio = "16:9";

      } else {

        ratio = "original";

      }

    }

    return {

      start: value("ovlIn", 0),

      end: value("ovlOut", video.duration),

      quality: value("ovlQuality", 1080),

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

      ratio

    };

  }

  // ==========================================
  // CALCULAR RESOLUCION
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

    const cropWidth =
      Math.max(2, Math.floor(width / 2) * 2);

    const cropHeight =
      Math.max(2, Math.floor(height / 2) * 2);

    const scale = Math.min(

      1,

      (s.quality * 16 / 9) /
        Math.max(width, height),

      s.quality /
        Math.min(width, height)

    );

    return {

      cropWidth,

      cropHeight,

      width: Math.max(
        2, Math.floor(width * scale / 2) * 2
      ),

      height: Math.max(
        2, Math.floor(height * scale / 2) * 2
      )

    };

  }

  // ==========================================
  // FILTROS DE COLOR
  // ==========================================

  function buildFilters(video, s) {

    const filters = [];

    const d = getDimensions(video, s);

    // Recorte centrado.

    filters.push(

      `crop=${d.cropWidth}:${d.cropHeight}`

    );

    // Resolución final.

    filters.push(

      `scale=${d.width}:${d.height}:flags=lanczos`

    );

    // Recuperación de rojos submarinos.

    const recovery = clamp(s.red / 100, 0, 1) * 1.05;

    const warmth = s.warmth * .8;

    const tint = s.tint * .5;

    const number = n => n.toFixed(6);

    if (recovery || warmth || tint) {

      filters.push("format=gbrp");

      const redExpression =

        "clip(" +

        "r(X,Y)+" +

        `max(0,(g(X,Y)+b(X,Y))/2-r(X,Y))*${number(recovery)}+` +

        `(${number(warmth + tint * .5)})` +

        ",0,255)";

      const greenExpression =

        `clip(g(X,Y)-(${number(tint)}),0,255)`;

      const blueExpression =

        `clip(b(X,Y)-(${number(warmth * .7)}),0,255)`;

      filters.push(

        `geq=r='${redExpression}':` +

        `g='${greenExpression}':` +

        `b='${blueExpression}'`

      );

    }

    // Brillo, contraste y saturación.

    const brightness = clamp(

      s.brightness * 1.5 / 255,

      -1,

      1

    );

    const contrast = clamp(

      (259 * (s.contrast + 255)) /

      (255 * (259 - s.contrast)) *

      (1 + s.dehaze / 250),

      .1,

      3

    );

    const saturation = clamp(

      1 + s.saturation / 100,

      0,

      3

    );

    filters.push(

      "format=yuv420p"

    );

    filters.push(

      `eq=brightness=${number(brightness)}:` +

      `contrast=${number(contrast)}:` +

      `saturation=${number(saturation)}`

    );

    // Velocidad de reproducción.

    if (s.speed !== 1) {

      filters.push(

        `setpts=PTS/${s.speed}`

      );

    }

    // FPS configurables.

    if (s.fps !== "original") {

      filters.push(

        `fps=${Number(s.fps)}`

      );

    }

    filters.push("setsar=1");

    return {

      filter: filters.join(","),

      dimensions: d

    };

  }

  // ==========================================
  // EXPORTACION CINEMATOGRAFICA
  // ==========================================

  async function exportCinema() {

    if (exporting) return;

    const video = $("videoSource");

    if (!video || video.readyState < 2) {

      status("Importa un video primero.");

      return;

    }

    exporting = true;

    const controls = [

      ...document.querySelectorAll(

        ".ovl-studio button, " +

        ".ovl-studio input, " +

        ".ovl-studio select, " +

        "#videoInput"

      )

    ];

    const previousStates = controls.map(

      control => control.disabled

    );

    controls.forEach(control => {

      control.disabled = true;

    });

    let ffmpeg = null;

    const inputName = "wanders-input";

    const outputName = "wanders-output.mp4";

    try {

      video.pause();

      const s = getSettings();

      if (

        !Number.isFinite(s.end) ||

        s.start < 0 ||

        s.end <= s.start ||

        s.end > video.duration + .05

      ) {

        throw new Error("Selecciona un recorte válido.");

      }

      s.end = Math.min(s.end, video.duration);

      if (

        !Number.isFinite(s.speed) ||

        s.speed < .5 ||

        s.speed > 2

      ) {

        throw new Error("Velocidad no compatible.");

      }

      ffmpeg = await loadEngine();

      status("Leyendo video original…");

      const response = await fetch(video.currentSrc);

      if (!response.ok) {

        throw new Error("No se pudo leer el video.");

      }

      const bytes = new Uint8Array(

        await response.arrayBuffer()

      );

      await ffmpeg.writeFile(inputName, bytes);

      const { filter, dimensions } =

        buildFilters(video, s);

      const duration =

        (s.end - s.start) / s.speed;

      const args = [

        "-y",

        "-ss", s.start.toFixed(6),

        "-i", inputName,

        "-t", duration.toFixed(6),

        "-map", "0:v:0",

        "-vf", filter,

        "-c:v", "libx264",

        "-preset", "ultrafast",

        "-crf", "19",

        "-pix_fmt", "yuv420p",

        "-threads", "1"

      ];

      if (s.fps === "original") {

        args.push(

          "-fps_mode", "passthrough"

        );

      }

      // Audio original opcional.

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

      status(

        "Cinema Engine · Procesando " +

        dimensions.width + " × " +

        dimensions.height + "…"

      );

      console.log("FFmpeg arguments:", args);

      const exitCode = await ffmpeg.exec(args);

      if (exitCode !== 0) {

        throw new Error(

          "FFmpeg no pudo completar el video. " +

          "Prueba con una resolución menor."

        );

      }

      status("99% · Preparando archivo MP4…");

      const data = await ffmpeg.readFile(outputName);

      const blob = new Blob(

        [data],

        { type: "video/mp4" }

      );

      if (!blob.size) {

        throw new Error("El archivo generado está vacío.");

      }

      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download =

        "wanders-cinema-" +

        Date.now() +

        ".mp4";

      document.body.appendChild(link);

      link.click();

      link.remove();

      setTimeout(() => {

        URL.revokeObjectURL(url);

      }, 60000);

      status(

        "✓ Cinema Export completo · MP4 · " +

        dimensions.width + " × " +

        dimensions.height + " · " +

        (s.fps === "original"

          ? "FPS originales"

          : s.fps + " FPS")

      );

    } catch (error) {

      console.error("Cinema Engine:", error);

      status("Error: " + error.message);

    } finally {

      if (ffmpeg) {

        await ffmpeg.deleteFile(inputName)

          .catch(() => {});

        await ffmpeg.deleteFile(outputName)

          .catch(() => {});

      }

      controls.forEach((control, index) => {

        control.disabled = previousStates[index];

      });

      exporting = false;

    }

  }

  // ==========================================
  // INTERFAZ CINEMA ENGINE
  // ==========================================

  function init() {

    const exportButton = $("ovlExport");

    const quality = $("ovlQuality");

    if (!exportButton || !quality) {

      console.error(

        "Cinema Engine: Ocean Video Lab no encontrado."

      );

      return;

    }

    if ($("cinemaFPS")) return;

    const settings = document.createElement("div");

    settings.innerHTML = `

      <h3>Fotogramas por segundo</h3>

      <select id="cinemaFPS">

        <option value="original" selected>

          Conservar FPS originales

        </option>

        <option value="24">

          24 FPS · Cinemático

        </option>

        <option value="30">

          30 FPS · Instagram

        </option>

        <option value="60">

          60 FPS · Movimiento fluido

        </option>

      </select>

      <p style="color:#62dad5;font-size:11px">

        CINEMA ENGINE · FFmpeg

      </p>

      <p style="font-size:11px">

        Procesamiento directo del archivo original.

        La primera exportación puede tardar más.

      </p>

    `;

    quality.insertAdjacentElement(

      "afterend",

      settings

    );

    exportButton.onclick = exportCinema;

    exportButton.textContent = "Cinema Export";

    console.log(

      "Wanders Cinema Engine " +

      VERSION +

      " — Ready"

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
