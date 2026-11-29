
// ==========================================
// WANDERS STUDIO 3.1.1
// SMOOTH EXPORT ENGINE
// ==========================================

(() => {

  "use strict";

  let exporting = false;

  const $ = id => document.getElementById(id);

  const clamp = n => Math.max(0, Math.min(255, n));

  const delay = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

  function status(message) {

    const element = $("ovlStatus");

    if (element) element.textContent = message;

  }

  function value(id, fallback = 0) {

    return Number($(id)?.value ?? fallback);

  }

  function getSettings() {

    const video = $("videoSource");

    const activeRatio = document.querySelector(
      "[data-ovl-ratio].active"
    );

    let ratio = activeRatio?.dataset.ovlRatio || "original";

    const canvas = $("videoCanvas");

    if (!activeRatio && canvas?.width && canvas?.height) {

      const r = canvas.width / canvas.height;

      if (Math.abs(r - 9 / 16) < .01) ratio = "9:16";
      else if (Math.abs(r - 1) < .01) ratio = "1:1";
      else if (Math.abs(r - 4 / 5) < .01) ratio = "4:5";
      else if (Math.abs(r - 16 / 9) < .01) ratio = "16:9";

    }

    return {

      start: value("ovlIn"),
      end: value("ovlOut", video.duration),

      quality: value("ovlQuality", 1080),
      speed: value("ovlSpeed", 1),

      brightness: value("ovlControl-brightness"),
      contrast: value("ovlControl-contrast"),
      saturation: value("ovlControl-saturation"),
      red: value("ovlControl-red"),
      warmth: value("ovlControl-warmth"),
      tint: value("ovlControl-tint"),
      dehaze: value("ovlControl-dehaze"),

      audio: $("ovlAudio")?.checked ?? true,

      ratio,

      fps: 30

    };

  }

  // ==========================================
  // RESOLUCION Y ENCUADRE
  // ==========================================

  function dimensions(video, settings) {

    let sw = video.videoWidth;
    let sh = video.videoHeight;

    if (settings.ratio !== "original") {

      const [a, b] = settings.ratio.split(":").map(Number);

      const ratio = a / b;

      if (sw / sh > ratio) {

        sw = sh * ratio;

      } else {

        sh = sw / ratio;

      }

    }

    const limit = settings.quality * 16 / 9;

    const scale = Math.min(
      1,
      limit / Math.max(sw, sh),
      settings.quality / Math.min(sw, sh)
    );

    return {

      sw,
      sh,

      width: Math.max(
        2, Math.floor(sw * scale / 2) * 2
      ),

      height: Math.max(
        2, Math.floor(sh * scale / 2) * 2
      )

    };

  }

  // ==========================================
  // POSICIONAMIENTO DE FOTOGRAMAS
  // ==========================================

  async function seek(video, time) {

    time = Math.max(
      0,
      Math.min(video.duration - .001, time)
    );

    if (
      Math.abs(video.currentTime - time) < .0005 &&
      !video.seeking &&
      video.readyState >= 2
    ) return;

    await new Promise((resolve, reject) => {

      function cleanup() {

        clearTimeout(timer);

        video.removeEventListener("seeked", done);

        video.removeEventListener("error", failed);

      }

      function done() {

        cleanup();

        resolve();

      }

      function failed() {

        cleanup();

        reject(new Error(
          "No se pudo leer un fotograma."
        ));

      }

      const timer = setTimeout(failed, 10000);

      video.addEventListener("seeked", done, {
        once: true
      });

      video.addEventListener("error", failed, {
        once: true
      });

      video.currentTime = time;

    });

  }

  // ==========================================
  // MOTOR DE COLOR
  // ==========================================

  function renderFrame(video, canvas, ctx, d, s) {

    ctx.drawImage(

      video,

      (video.videoWidth - d.sw) / 2,
      (video.videoHeight - d.sh) / 2,

      d.sw,
      d.sh,

      0,
      0,

      canvas.width,
      canvas.height

    );

    if (
      !s.brightness &&
      !s.contrast &&
      !s.saturation &&
      !s.red &&
      !s.warmth &&
      !s.tint &&
      !s.dehaze
    ) return;

    const image = ctx.getImageData(
      0, 0, canvas.width, canvas.height
    );

    const pixels = image.data;

    const saturation = 1 + s.saturation / 100;

    const brightness = s.brightness * 1.5;

    const warmth = s.warmth * .8;

    const red = s.red / 100;

    const tint = s.tint * .5;

    const contrast =
      (259 * (s.contrast + 255)) /
      (255 * (259 - s.contrast));

    const haze = 1 + s.dehaze / 250;

    for (let i = 0; i < pixels.length; i += 4) {

      let r = pixels[i];

      let g = pixels[i + 1];

      let b = pixels[i + 2];

      r += Math.max(0, (g + b) / 2 - r)
        * red * 1.05;

      r += warmth + tint * .5;

      g -= tint;

      b -= warmth * .7;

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

    ctx.putImageData(image, 0, 0);

  }

  // ==========================================
  // CONFIGURACION DEL CODIFICADOR MP4
  // ==========================================

  async function getVideoConfig(d, s) {

    const codecs = [

      "avc1.640033",

      "avc1.4d0033",

      "avc1.420033"

    ];

    for (const codec of codecs) {

      const config = {

        codec,

        width: d.width,

        height: d.height,

        framerate: s.fps,

        bitrate:

          s.quality >= 2160 ? 25000000 :

          s.quality >= 1080 ? 12000000 :

          6000000,

        latencyMode: "quality",

        avc: {

          format: "avc"

        }

      };

      try {

        const support =
          await VideoEncoder.isConfigSupported(config);

        if (support.supported) return support.config;

      } catch (_) {}

    }

    throw new Error(
      "Este navegador no admite MP4 en la resolución seleccionada. Prueba 720p."
    );

  }

  // ==========================================
  // PREPARACION DE AUDIO
  // ==========================================

  async function prepareAudio(video, settings) {

    if (!settings.audio) return null;

    if (
      !window.AudioEncoder ||
      !window.AudioData ||
      !window.AudioContext ||
      !window.OfflineAudioContext
    ) {

      throw new Error(
        "Este navegador no admite la exportación de audio. Puedes desactivar Conservar audio y volver a intentar."
      );

    }

    let audioContext = null;

    try {

      status("Preparando audio original…");

      const response = await fetch(video.currentSrc);

      if (!response.ok) {

        throw new Error("No se pudo leer el archivo.");

      }

      const buffer = await response.arrayBuffer();

      audioContext = new AudioContext();

      const decoded =
        await audioContext.decodeAudioData(buffer);

      const sampleRate = 48000;

      const channels = Math.min(
        2, decoded.numberOfChannels
      );

      const duration =
        (settings.end - settings.start) /
        settings.speed;

      const length = Math.max(
        1, Math.round(duration * sampleRate)
      );

      const offline = new OfflineAudioContext(
        channels, length, sampleRate
      );

      const source = offline.createBufferSource();

      source.buffer = decoded;

      source.playbackRate.value = settings.speed;

      source.connect(offline.destination);

      source.start(

        0,

        settings.start,

        settings.end - settings.start

      );

      const audio = await offline.startRendering();

      const config = {

        codec: "mp4a.40.2",

        sampleRate,

        numberOfChannels: channels,

        bitrate: 192000

      };

      const support =
        await AudioEncoder.isConfigSupported(config);

      if (!support.supported) {

        throw new Error("Audio AAC no compatible.");

      }

      return {

        buffer: audio,

        config: support.config,

        channels,

        sampleRate

      };

    } catch (error) {

      throw new Error(
        "No se pudo preparar el audio original. " +
        "Si el clip no tiene audio, desactiva Conservar audio. " +
        error.message
      );

    } finally {

      if (audioContext) {

        await audioContext.close().catch(() => {});

      }

    }

  }

  // ==========================================
  // CODIFICACION DE AUDIO
  // ==========================================

  async function encodeAudio(audio, muxer) {

    if (!audio) return;

    let failure = null;

    const encoder = new AudioEncoder({

      output: (chunk, metadata) => {

        muxer.addAudioChunk(chunk, metadata);

      },

      error: error => {

        failure = error;

      }

    });

    try {

      encoder.configure(audio.config);

      const buffer = audio.buffer;

      const block = 1024;

      for (
        let offset = 0;
        offset < buffer.length;
        offset += block
      ) {

        if (failure) throw failure;

        const frames = Math.min(
          block, buffer.length - offset
        );

        const data = new Float32Array(
          frames * audio.channels
        );

        for (
          let channel = 0;
          channel < audio.channels;
          channel++
        ) {

          data.set(

            buffer.getChannelData(channel).subarray(
              offset, offset + frames
            ),

            channel * frames

          );

        }

        const frame = new AudioData({

          format: "f32-planar",

          sampleRate: audio.sampleRate,

          numberOfFrames: frames,

          numberOfChannels: audio.channels,

          timestamp: Math.round(
            offset / audio.sampleRate * 1000000
          ),

          data

        });

        try {

          encoder.encode(frame);

        } finally {

          frame.close();

        }

        while (encoder.encodeQueueSize > 20) {

          if (failure) throw failure;

          await delay(10);

        }

      }

      await encoder.flush();

      if (failure) throw failure;

    } finally {

      if (encoder.state !== "closed") {

        encoder.close();

      }

    }

  }

  // ==========================================
  // EXPORTACION FOTOGRAMA POR FOTOGRAMA
  // ==========================================

  async function exportSmooth() {

    if (exporting) return;

    const video = $("videoSource");

    if (!video || video.readyState < 2) {

      status("Importa un video primero.");

      return;

    }

    if (!window.VideoEncoder || !window.VideoFrame) {

      status(
        "Smooth Export necesita un navegador compatible con WebCodecs. Prueba Chrome actualizado."
      );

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

    let encoder = null;

    let decoderVideo = null;

    let failure = null;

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

      const d = dimensions(video, s);

      const duration = (s.end - s.start) / s.speed;

      const totalFrames = Math.max(
        1, Math.ceil(duration * s.fps)
      );

      status("Iniciando Smooth Export…");

      // Biblioteca para crear archivos MP4.

      const { Muxer, ArrayBufferTarget } = await import(

        "https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/+esm"

      );

      const config = await getVideoConfig(d, s);

      const audio = await prepareAudio(video, s);

      const muxer = new Muxer({

        target: new ArrayBufferTarget(),

        video: {

          codec: "avc",

          width: d.width,

          height: d.height,

          frameRate: s.fps

        },

        ...(audio ? {

          audio: {

            codec: "aac",

            numberOfChannels: audio.channels,

            sampleRate: audio.sampleRate

          }

        } : {}),

        fastStart: "in-memory",

        firstTimestampBehavior: "offset"

      });

      encoder = new VideoEncoder({

        output: (chunk, metadata) => {

          muxer.addVideoChunk(chunk, metadata);

        },

        error: error => {

          failure = error;

        }

      });

      encoder.configure(config);

      // Video independiente para no interferir
      // con el reproductor del editor.

      decoderVideo = document.createElement("video");

      decoderVideo.muted = true;

      decoderVideo.playsInline = true;

      decoderVideo.preload = "auto";

      await new Promise((resolve, reject) => {

        const timer = setTimeout(() => {

          reject(new Error(
            "No se pudo preparar el video."
          ));

        }, 15000);

        decoderVideo.onloadeddata = () => {

          clearTimeout(timer);

          resolve();

        };

        decoderVideo.onerror = () => {

          clearTimeout(timer);

          reject(new Error(
            "No se pudo abrir el video original."
          ));

        };

        decoderVideo.src = video.currentSrc;

        decoderVideo.load();

      });

      const canvas = document.createElement("canvas");

      canvas.width = d.width;

      canvas.height = d.height;

      const ctx = canvas.getContext("2d", {

        willReadFrequently: true,

        alpha: false

      });

      // Cada fotograma recibe su propio tiempo.
      // La exportación no depende de la reproducción.

      for (let i = 0; i < totalFrames; i++) {

        if (failure) throw failure;

        const outputTime = i / s.fps;

        const sourceTime = Math.min(

          s.end - .001,

          s.start + outputTime * s.speed

        );

        await seek(decoderVideo, sourceTime);

        renderFrame(
          decoderVideo, canvas, ctx, d, s
        );

        const timestamp = Math.round(
          outputTime * 1000000
        );

        const nextTimestamp = Math.round(

          Math.min(duration, (i + 1) / s.fps)
          * 1000000

        );

        const frame = new VideoFrame(canvas, {

          timestamp,

          duration: Math.max(
            1, nextTimestamp - timestamp
          )

        });

        try {

          encoder.encode(frame, {

            keyFrame: i % (s.fps * 2) === 0

          });

        } finally {

          frame.close();

        }

        while (encoder.encodeQueueSize > 8) {

          if (failure) throw failure;

          await delay(10);

        }

        const progress = Math.round(

          (i + 1) / totalFrames * 90

        );

        status(

          "Smooth Export: " + progress + "% · " +

          (i + 1) + "/" + totalFrames +

          " fotogramas"

        );

        if (i % 5 === 0) await delay(0);

      }

      await encoder.flush();

      if (failure) throw failure;

      if (audio) {

        status("92% · Codificando audio…");

        await encodeAudio(audio, muxer);

      }

      status("98% · Preparando archivo MP4…");

      muxer.finalize();

      const blob = new Blob(

        [muxer.target.buffer],

        { type: "video/mp4" }

      );

      if (!blob.size) {

        throw new Error("El archivo generado está vacío.");

      }

      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download =

        "wanders-smooth-" +

        Date.now() +

        ".mp4";

      document.body.appendChild(link);

      link.click();

      link.remove();

      setTimeout(() => {

        URL.revokeObjectURL(url);

      }, 60000);

      status(

        "✓ Exportación completa · MP4 · " +

        d.width + " × " + d.height +

        " · 30 fps" +

        (audio ? " · Con audio" : " · Sin audio")

      );

    } catch (error) {

      console.error("Smooth Export:", error);

      status("Error: " + error.message);

    } finally {

      if (encoder && encoder.state !== "closed") {

        encoder.close();

      }

      if (decoderVideo) {

        decoderVideo.pause();

        decoderVideo.removeAttribute("src");

        decoderVideo.load();

      }

      controls.forEach((control, index) => {

        control.disabled = previousStates[index];

      });

      exporting = false;

    }

  }

  // ==========================================
  // CONEXION CON OCEAN VIDEO LAB
  // ==========================================

  function init() {

    const button = $("ovlExport");

    if (!button) {

      console.error(
        "Smooth Export: no se encontró Ocean Video Lab."
      );

      return;

    }

    // Sustituye únicamente la exportación anterior.

    button.onclick = exportSmooth;

    button.textContent = "Exportar MP4";

    console.log(
      "Wanders Smooth Export 3.1.1 — Ready"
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
