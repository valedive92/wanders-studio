
// WANDERS REEL STUDIO 7.1
// Creator Edition
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  let clips = [];
  let selected = 0;
  let music = null;
  let musicURL = null;
  let engine = null;
  let busy = false;
  let continuous = false;
  let generation = 0;
  let playing = false;

  const formats = {
    vertical: [720, 1280],
    horizontal: [1280, 720],
    square: [720, 720]
  };

  const presets = {
    natural: "",
    shark: "eq=contrast=1.08:saturation=0.92",
    tropical: "eq=brightness=0.02:saturation=1.15",
    deep: "colorbalance=rs=0.08,eq=contrast=1.08",
    cinematic: "eq=contrast=1.12:saturation=0.90"
  };

  function status(message) {
    $("wrStatus").textContent = message;
  }

  function time(seconds) {
    seconds = Math.max(0, seconds || 0);

    return (
      Math.floor(seconds / 60)
        .toString().padStart(2, "0") +
      ":" +
      Math.floor(seconds % 60)
        .toString().padStart(2, "0")
    );
  }

  function duration() {
    return clips.reduce(
      (sum, c) => sum + c.end - c.start, 0
    );
  }

  function current() {
    return clips[selected];
  }

  function pause() {
    playing = false;
    continuous = false;

    $("wrPreview").pause();
    $("wrAudio").pause();

    $("wrPlay").textContent = "▶ Reproducir reel";
  }

  function setBusy(value) {
    busy = value;

    $("wrStudio").querySelectorAll(
      "button,input,select"
    ).forEach(el => {
      el.disabled = value;
    });
  }

  
function inspectVideo(url) {

  return new Promise((resolve, reject) => {

    const video = document.createElement("video");

    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = "metadata";

    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("muted", "");

    let finished = false;
    let timer;

    function finish(error, result) {

      if (finished) return;

      finished = true;

      clearTimeout(timer);

      video.onloadedmetadata = null;
      video.onerror = null;

      video.pause();
      video.removeAttribute("src");
      video.load();

      if (error) reject(error);
      else resolve(result);

    }

    function placeholder() {

      const canvas =
        document.createElement("canvas");

      canvas.width = 160;
      canvas.height = 90;

      const ctx = canvas.getContext("2d");

      ctx.fillStyle = "#183B40";
      ctx.fillRect(0, 0, 160, 90);

      ctx.fillStyle = "#A4C3AD";

      ctx.beginPath();
      ctx.moveTo(69, 30);
      ctx.lineTo(69, 60);
      ctx.lineTo(95, 45);
      ctx.closePath();
      ctx.fill();

      return canvas.toDataURL(
        "image/jpeg", .85
      );

    }

    timer = setTimeout(() => {

      finish(new Error(
        "No se pudo leer el video a tiempo."
      ));

    }, 45000);

    video.onerror = () => {

      finish(new Error(
        "El navegador no puede leer este video. " +
        "Código: " + (video.error?.code || "?")
      ));

    };

    video.onloadedmetadata = () => {

      const duration = video.duration;

      if (
        !Number.isFinite(duration) ||
        duration <= 0 ||
        !video.videoWidth ||
        !video.videoHeight
      ) {

        finish(new Error(
          "Información de video inválida."
        ));

        return;

      }

      let thumb = placeholder();

      if (video.readyState >= 2) {

        try {

          const canvas =
            document.createElement("canvas");

          canvas.width = 160;
          canvas.height = 90;

          const ctx = canvas.getContext("2d");

          const scale = Math.max(
            160 / video.videoWidth,
            90 / video.videoHeight
          );

          const w = video.videoWidth * scale;
          const h = video.videoHeight * scale;

          ctx.drawImage(
            video,
            (160 - w) / 2,
            (90 - h) / 2,
            w, h
          );

          thumb = canvas.toDataURL(
            "image/jpeg", .8
          );

        } catch (_) {
          // La miniatura no impide importar.
        }

      }

      finish(null, {
        duration,
        thumb
      });

    };

    video.src = url;
    video.load();

  });

}

    return new Promise((resolve, reject) => {
      const video = document.createElement("video");

      video.muted = true;
      video.preload = "auto";
      video.playsInline = true;

      let finished = false;

      function finish(error, result) {
        if (finished) return;

        finished = true;
        clearTimeout(timer);

        video.pause();
        video.removeAttribute("src");
        video.load();

        if (error) reject(error);
        else resolve(result);
      }

      const timer = setTimeout(() => {
        finish(new Error("No se pudo leer el video."));
      }, 20000);

      video.onerror = () => {
        finish(new Error("Formato no compatible."));
      };

      video.onloadedmetadata = () => {
        if (!Number.isFinite(video.duration)) {
          finish(new Error("Duración inválida."));
        }
      };

      video.onloadeddata = () => {
        try {
          const canvas = document.createElement("canvas");

          canvas.width = 160;
          canvas.height = 90;

          const ctx = canvas.getContext("2d");

          const scale = Math.max(
            160 / video.videoWidth,
            90 / video.videoHeight
          );

          const w = video.videoWidth * scale;
          const h = video.videoHeight * scale;

          ctx.drawImage(
            video,
            (160 - w) / 2,
            (90 - h) / 2,
            w, h
          );

          finish(null, {
            duration: video.duration,
            thumb: canvas.toDataURL("image/jpeg", .65)
          });

        } catch (error) {
          finish(error);
        }
      };

      video.src = url;
    });
  }

  async function importClips(files) {
    if (busy || !files.length) return;

    pause();
    setBusy(true);

    let failed = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        status(
          `Importando ${i + 1} de ${files.length}…`
        );

        const file = files[i];
        const url = URL.createObjectURL(file);

        try {
          const info = await inspectVideo(url);

          if (info.duration < .2) {
            throw new Error("Clip demasiado corto");
          }

          clips.push({
            file,
            url,
            thumb: info.thumb,
            duration: info.duration,
            start: 0,
            end: info.duration,
            preset: "natural"
          });

        } catch (error) {
          URL.revokeObjectURL(url);
          failed++;
          console.warn(file.name, error);
        }
      }

      if (clips.length) {
        selectClip(
          Math.min(selected, clips.length - 1)
        );
      }

      renderTimeline();

      status(
        `${clips.length} clips importados` +
        (failed ? ` · ${failed} no compatibles` : "")
      );

    } finally {
      setBusy(false);
    }
  }

  function renderTimeline() {
    const timeline = $("wrTimeline");
    timeline.replaceChildren();

    clips.forEach((clip, index) => {
      const item = document.createElement("button");

      item.type = "button";
      item.className = "wrClip";

      if (index === selected) {
        item.classList.add("active");
      }

      const img = document.createElement("img");
      img.src = clip.thumb;
      img.alt = `Clip ${index + 1}`;

      const label = document.createElement("span");

      label.textContent =
        `${index + 1} · ${(clip.end - clip.start).toFixed(1)} s`;

      item.append(img, label);

      item.onclick = () => {
        if (busy) return;

        pause();
        selectClip(index);
      };

      timeline.appendChild(item);
    });

    $("wrTotal").textContent =
      `${clips.length} clips · ${time(duration())}`;

    $("wrEmpty").hidden = clips.length > 0;
    $("wrTrimPanel").hidden = clips.length === 0;
  }

  function selectClip(index, autoplay = false) {
    if (!clips[index]) return;

    selected = index;

    const clip = current();
    const video = $("wrPreview");
    const token = ++generation;

    video.pause();

    video.onloadedmetadata = () => {
      if (token !== generation) return;

      video.currentTime = clip.start;
    };

    video.onseeked = () => {
      if (token !== generation) return;

      if (autoplay && playing) {
        video.play().catch(() => {
          pause();
          status("Presiona reproducir.");
        });
      }
    };

    video.src = clip.url;

    $("wrStart").max = clip.duration;
    $("wrEnd").max = clip.duration;

    $("wrStart").value = clip.start;
    $("wrEnd").value = clip.end;

    $("wrPreset").value = clip.preset;

    updateTrimLabels();
    applyPreviewColor();
    renderTimeline();
  }

  function updateTrimLabels() {
    const clip = current();

    if (!clip) return;

    $("wrStartLabel").textContent =
      clip.start.toFixed(1) + " s";

    $("wrEndLabel").textContent =
      clip.end.toFixed(1) + " s";

    $("wrClipDuration").textContent =
      (clip.end - clip.start).toFixed(1) + " s";
  }

  function trim(which) {
    if (busy || !current()) return;

    pause();

    const clip = current();

    if (which === "start") {
      clip.start = Math.min(
        Number($("wrStart").value),
        clip.end - .2
      );
    } else {
      clip.end = Math.max(
        Number($("wrEnd").value),
        clip.start + .2
      );
    }

    clip.start = Math.max(0, clip.start);
    clip.end = Math.min(clip.duration, clip.end);

    $("wrStart").value = clip.start;
    $("wrEnd").value = clip.end;

    updateTrimLabels();
  }

  function finishTrim(which) {
    if (!current()) return;

    const clip = current();

    $("wrPreview").currentTime =
      which === "start"
        ? clip.start
        : Math.max(clip.start, clip.end - .05);

    renderTimeline();

    status("Recorte aplicado automáticamente.");
  }

  function move(direction) {
    if (busy || !current()) return;

    const next = selected + direction;

    if (next < 0 || next >= clips.length) return;

    pause();

    [clips[selected], clips[next]] =
      [clips[next], clips[selected]];

    selectClip(next);
  }

  function removeClip() {
    if (busy || !current()) return;

    pause();

    const clip = current();

    $("wrPreview").removeAttribute("src");
    $("wrPreview").load();

    URL.revokeObjectURL(clip.url);

    clips.splice(selected, 1);

    selected = Math.max(
      0, Math.min(selected, clips.length - 1)
    );

    if (clips.length) {
      selectClip(selected);
    }

    renderTimeline();
    status("Clip eliminado.");
  }

  function playProject() {
    if (busy || !clips.length) return;

    if (playing) {
      pause();
      return;
    }

    continuous = true;
    playing = true;

    $("wrPlay").textContent = "Ⅱ Pausar";

    if (musicURL) {
      const audio = $("wrAudio");

      audio.currentTime = 0;
      audio.volume =
        Number($("wrVolume").value) / 100;

      audio.play().catch(() => {});
    }

    selectClip(0, true);
  }

  function nextClip() {
    if (!playing) return;

    if (continuous && selected < clips.length - 1) {
      selectClip(selected + 1, true);
    } else {
      pause();
      status("Fin de la previsualización.");
    }
  }

  function updateRatio() {
    const ratio = $("wrRatio").value;

    $("wrFrame").style.aspectRatio =
      ratio === "vertical" ? "9 / 16" :
      ratio === "horizontal" ? "16 / 9" :
      "1 / 1";

    $("wrFrame").style.maxWidth =
      ratio === "vertical" ? "230px" : "520px";
  }

  function applyPreviewColor() {
    const filters = {
      natural: "none",
      shark: "contrast(1.08) saturate(.92)",
      tropical: "brightness(1.02) saturate(1.15)",
      deep: "contrast(1.08) sepia(.08)",
      cinematic: "contrast(1.12) saturate(.9)"
    };

    $("wrPreview").style.filter =
      filters[current()?.preset || "natural"];
  }

  function updateLogo() {
    const logo = $("wrLogo").value;
    const img = $("wrLogoPreview");

    img.hidden = logo === "none";

    if (logo !== "none") {
      img.src = logo === "vale"
        ? "logo-vale.png"
        : "logo-studio.png";
    }
  }

  async function loadEngine() {
    if (engine) return engine;

    status("Preparando motor de exportación…");

    const base =
      "https://cdn.jsdelivr.net/npm/@ffmpeg/";

    const { FFmpeg } = await import(
      base + "ffmpeg@0.12.10/dist/esm/index.js"
    );

    const worker =
      base + "ffmpeg@0.12.10/dist/esm/worker.js";

    const core =
      base + "core@0.12.6/dist/esm/";

    const url = URL.createObjectURL(
      new Blob(
        [`import "${worker}";`],
        { type: "text/javascript" }
      )
    );

    const instance = new FFmpeg();

    try {
      await instance.load({
        classWorkerURL: url,
        coreURL: core + "ffmpeg-core.js",
        wasmURL: core + "ffmpeg-core.wasm"
      });

      engine = instance;
      return engine;

    } catch (error) {
      instance.terminate();
      throw error;

    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function run(ffmpeg, args) {
    const result = await ffmpeg.exec(args);

    if (result !== 0) {
      throw new Error("No se pudo procesar el video.");
    }
  }

  function progress(value) {
    $("wrProgress").style.width =
      Math.min(100, value) + "%";
  }

  async function exportReel() {
    if (busy || !clips.length) return;

    pause();
    setBusy(true);
    progress(0);

    let ffmpeg;
    const temporary = [];

    try {
      let [w, h] = formats[$("wrRatio").value];

      if ($("wrQuality").value === "1080") {
        w = Math.round(w * 1.5);
        h = Math.round(h * 1.5);
      }

      const fps = $("wrFPS").value;
      const logo = $("wrLogo").value;

      let logoData = null;

      if (logo !== "none") {
        const response = await fetch(
          logo === "vale"
            ? "logo-vale.png"
            : "logo-studio.png"
        );

        if (!response.ok) {
          throw new Error(
            "No se encontró el archivo del logotipo."
          );
        }

        logoData = new Uint8Array(
          await response.arrayBuffer()
        );
      }

      ffmpeg = await loadEngine();

      if (logoData) {
        temporary.push("logo.png");
        await ffmpeg.writeFile("logo.png", logoData);
      }

      const parts = [];

      for (let i = 0; i < clips.length; i++) {
        const clip = clips[i];

        status(
          `Exportando clip ${i + 1} de ${clips.length}…`
        );

        const input = `source-${i}`;
        const output = `clip-${i}.mp4`;

        temporary.push(input, output);

        await ffmpeg.writeFile(
          input,
          new Uint8Array(
            await clip.file.arrayBuffer()
          )
        );

        const filters = [
          `scale=${w}:${h}:force_original_aspect_ratio=increase`,
          `crop=${w}:${h}`,
          `fps=${fps}`,
          "setsar=1"
        ];

        if (presets[clip.preset]) {
          filters.push(presets[clip.preset]);
        }

        const args = [
          "-y",
          "-ss", String(clip.start),
          "-i", input
        ];

        if (logoData) {
          args.push(
            "-i", "logo.png",
            "-filter_complex",
            `[0:v]${filters.join(",")}[base];` +
            `[1:v]scale=${Math.round(w * .22)}:-1[logo];` +
            "[base][logo]overlay=W-w-24:H-h-24[out]",
            "-map", "[out]"
          );
        } else {
          args.push(
            "-map", "0:v:0",
            "-vf", filters.join(",")
          );
        }

        args.push(
          "-t", String(clip.end - clip.start),
          "-an",
          "-c:v", "libx264",
          "-preset", "ultrafast",
          "-crf", "20",
          "-pix_fmt", "yuv420p",
          "-threads", "1",
          output
        );

        const onProgress = event => {
          const p = Math.max(
            0, Math.min(1, event.progress || 0)
          );

          progress(
            ((i + p) / clips.length) * 85
          );
        };

        ffmpeg.on("progress", onProgress);

        try {
          await run(ffmpeg, args);
        } finally {
          ffmpeg.off("progress", onProgress);
        }

        parts.push(output);

        await ffmpeg.deleteFile(input);

        progress(
          ((i + 1) / clips.length) * 85
        );
      }

      status("Uniendo clips…");

      temporary.push("list.txt", "joined.mp4");

      await ffmpeg.writeFile(
        "list.txt",
        new TextEncoder().encode(
          parts.map(p => `file '${p}'`).join("\n")
        )
      );

      await run(ffmpeg, [
        "-y",
        "-f", "concat",
        "-safe", "0",
        "-i", "list.txt",
        "-c", "copy",
        "-movflags", "+faststart",
        "joined.mp4"
      ]);

      let finalName = "joined.mp4";

      if (music) {
        status("Agregando música…");

        temporary.push("music-input", "final.mp4");

        await ffmpeg.writeFile(
          "music-input",
          new Uint8Array(await music.arrayBuffer())
        );

        await run(ffmpeg, [
          "-y",
          "-i", "joined.mp4",
          "-stream_loop", "-1",
          "-i", "music-input",
          "-map", "0:v:0",
          "-map", "1:a:0",
          "-c:v", "copy",
          "-c:a", "aac",
          "-b:a", "192k",
          "-af",
          `volume=${Number($("wrVolume").value) / 100}`,
          "-shortest",
          "-movflags", "+faststart",
          "final.mp4"
        ]);

        finalName = "final.mp4";
      }

      progress(95);

      const data = await ffmpeg.readFile(finalName);

      const blob = new Blob(
        [data], { type: "video/mp4" }
      );

      if (!blob.size) {
        throw new Error("Archivo vacío.");
      }

      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;
      link.download =
        `wanders-reel-${Date.now()}.mp4`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(
        () => URL.revokeObjectURL(url), 60000
      );

      progress(100);

      status(
        `✓ Reel exportado · ${w} × ${h} · ${fps} FPS`
      );

    } catch (error) {
      console.error(error);
      status("Error: " + error.message);

    } finally {
      if (ffmpeg) {
        for (const file of temporary) {
          await ffmpeg.deleteFile(file).catch(() => {});
        }
      }

      setBusy(false);
    }
  }

  function init() {
    const page = $("reels");

    if (!page || $("wrStudio")) return;

    page.innerHTML = `
      <div id="wrStudio">

        <div class="wrTop">
          <div>
            <small>WANDERS CREATOR STUDIO</small>
            <h2>Reel Studio</h2>
          </div>

          <button id="wrExport" class="wrPrimary">
            Exportar MP4
          </button>
        </div>

        <div class="wrWorkspace">

          <div class="wrPreviewPanel">

            <div id="wrFrame">
              <video id="wrPreview"
                playsinline preload="metadata">
              </video>

              <img id="wrLogoPreview" hidden>

              <div id="wrEmpty">
                Tu próxima aventura
              </div>
            </div>

            <button id="wrPlay" class="wrPrimary">
              ▶ Reproducir reel
            </button>

            <div id="wrTotal">
              0 clips · 00:00
            </div>

          </div>

          <div class="wrTools">

            <button id="wrAdd" class="wrPrimary">
              + Agregar videos
            </button>

            <input id="wrInput" type="file"
              accept="video/*" multiple hidden>

            <div id="wrTrimPanel" hidden>

              <h3>Recortar clip</h3>

              <div class="wrLabel">
                <span>Inicio</span>
                <strong id="wrStartLabel">0 s</strong>
              </div>

              <input id="wrStart" type="range"
                min="0" max="1" step=".05" value="0">

              <div class="wrLabel">
                <span>Fin</span>
                <strong id="wrEndLabel">0 s</strong>
              </div>

              <input id="wrEnd" type="range"
                min="0" max="1" step=".05" value="1">

              <div class="wrLabel">
                <span>Duración del clip</span>
                <strong id="wrClipDuration">0 s</strong>
              </div>

              <div class="wrButtons">
                <button id="wrLeft">← Mover</button>
                <button id="wrRight">Mover →</button>
                <button id="wrDelete">Eliminar</button>
              </div>

              <h3>Ocean Color</h3>

              <select id="wrPreset">
                <option value="natural">Natural</option>
                <option value="shark">Shark</option>
                <option value="tropical">Tropical</option>
                <option value="deep">Deep Ocean</option>
                <option value="cinematic">Cinematic</option>
              </select>

            </div>

            <h3>Formato y calidad</h3>

            <div class="wrOptions">

              <select id="wrRatio">
                <option value="vertical">9:16</option>
                <option value="horizontal">16:9</option>
                <option value="square">1:1</option>
              </select>

              <select id="wrQuality">
                <option value="720">HD 720p</option>
                <option value="1080">Full HD</option>
              </select>

              <select id="wrFPS">
                <option value="30">30 FPS</option>
                <option value="24">24 FPS</option>
                <option value="60">60 FPS</option>
              </select>

            </div>

            <h3>Audio</h3>

            <div class="wrButtons">
              <button id="wrAddMusic">
                ♫ Agregar música
              </button>

              <button id="wrRemoveMusic">
                Quitar
              </button>
            </div>

            <input id="wrMusic" type="file"
              accept="audio/*" hidden>

            <audio id="wrAudio" loop></audio>

            <p id="wrMusicName">Sin música</p>

            <input id="wrVolume" type="range"
              min="0" max="100" value="80">

            <h3>Marca de agua</h3>

            <select id="wrLogo">
              <option value="none">Sin logo</option>
              <option value="vale">Wanders by Vale</option>
              <option value="studio">Wanders Studio</option>
            </select>

          </div>

        </div>

        <div class="wrTimelinePanel">

          <div class="wrLabel">
            <h3>Línea de tiempo</h3>
            <button id="wrAddMore">+ Clip</button>
          </div>

          <div id="wrTimeline"></div>

        </div>

        <div class="wrProgressTrack">
          <div id="wrProgress"></div>
        </div>

        <p id="wrStatus" aria-live="polite">
          Agrega tus primeros videos.
        </p>

      </div>
    `;

    const css = document.createElement("style");

    css.textContent = `
      #reels:has(#wrStudio) {
        background: #F4F3EE !important;
      }

      #wrStudio {
        font-family: Montserrat, sans-serif;
        color: #183B40;
        background: #F4F3EE !important;
        padding: 16px 12px 100px;
        max-width: 1200px;
        margin: auto;
      }

      #wrStudio * {
        box-sizing: border-box;
      }

      #wrStudio [hidden] {
        display: none !important;
      }

      #wrStudio h2,
      #wrStudio h3,
      #wrStudio p,
      #wrStudio span,
      #wrStudio strong {
        color: #183B40;
      }

      #wrStudio h2 {
        font-size: 26px;
        margin: 5px 0;
      }

      #wrStudio h3 {
        font-size: 14px;
        font-weight: 600;
        margin: 14px 0 8px;
      }

      #wrStudio small {
        font-size: 9px;
        letter-spacing: 2px;
      }

      #wrStudio button,
      #wrStudio select {
        appearance: none;
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #648C76 !important;
        border-radius: 10px !important;
        font-family: inherit;
        font-size: 12px;
        padding: 10px 12px;
        min-height: 40px;
        cursor: pointer;
        box-shadow: none !important;
      }

      #wrStudio .wrPrimary {
        background: #183B40 !important;
        color: #F4F3EE !important;
        border-color: #183B40 !important;
      }

      #wrStudio button:disabled,
      #wrStudio input:disabled,
      #wrStudio select:disabled {
        opacity: .5;
        cursor: wait;
      }

      #wrStudio select {
        width: 100%;
        min-width: 0;
        appearance: auto;
      }

      #wrStudio input[type="range"] {
        width: 100%;
        accent-color: #648C76;
        margin: 8px 0;
        cursor: pointer;
      }

      #wrStudio .wrTop {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 16px;
      }

      #wrStudio .wrWorkspace {
        display: grid;
        grid-template-columns:
          minmax(0, 1.2fr) minmax(0, 1fr);
        gap: 14px;
        align-items: start;
      }

      #wrStudio .wrPreviewPanel {
        background: #A4C3AD;
        border-radius: 18px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }

      #wrFrame {
        width: 100%;
        max-width: 230px;
        aspect-ratio: 9 / 16;
        background: #101D20;
        border-radius: 12px;
        overflow: hidden;
        position: relative;
      }

      #wrPreview {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      #wrLogoPreview {
        position: absolute;
        bottom: 12px;
        right: 12px;
        width: 22%;
        pointer-events: none;
      }

      #wrEmpty {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        padding: 20px;
        text-align: center;
        color: #A4C3AD;
        font-size: 14px;
        pointer-events: none;
      }

      #wrTotal {
        font-size: 12px;
        font-weight: 600;
      }

      #wrStudio .wrTools,
      #wrStudio .wrTimelinePanel {
        background: #F4F3EE;
        border: 1px solid #A4C3AD;
        border-radius: 16px;
        padding: 14px;
        min-width: 0;
      }

      #wrStudio .wrTimelinePanel {
        margin-top: 14px;
      }

      #wrStudio .wrLabel {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
      }

      #wrStudio .wrButtons {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin: 8px 0;
      }

      #wrStudio .wrButtons button {
        flex: 1;
      }

      #wrStudio .wrOptions {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 5px;
      }

      #wrAdd {
        width: 100%;
      }

      #wrTimeline {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding: 8px 0;
        min-height: 90px;
      }

      #wrStudio .wrClip {
        flex: 0 0 115px;
        overflow: hidden;
        padding: 4px !important;
        background: #F4F3EE !important;
      }

      #wrStudio .wrClip.active {
        background: #A4C3AD !important;
        outline: 2px solid #183B40;
        outline-offset: -2px;
      }

      #wrStudio .wrClip img {
        display: block;
        width: 100%;
        height: 62px;
        object-fit: cover;
        border-radius: 6px;
      }

      #wrStudio .wrClip span {
        display: block;
        font-size: 11px;
        padding: 5px;
      }

      #wrMusicName {
        font-size: 11px;
        overflow-wrap: anywhere;
      }

      #wrStudio .wrProgressTrack {
        height: 6px;
        background: #A4C3AD;
        border-radius: 8px;
        overflow: hidden;
        margin-top: 16px;
      }

      #wrProgress {
        height: 100%;
        width: 0;
        background: #648C76;
      }

      #wrStatus {
        font-size: 12px;
        line-height: 1.5;
      }

      @media(max-width: 650px) {
        #wrStudio .wrWorkspace {
          grid-template-columns: minmax(0, 1fr);
        }

        #wrFrame {
          max-width: 190px;
        }

        #wrStudio h2 {
          font-size: 21px;
        }
      }
    `;

    document.head.appendChild(css);

    $("wrAdd").onclick =
    $("wrAddMore").onclick = () => {
      if (!busy) $("wrInput").click();
    };

    $("wrInput").onchange = async event => {
      await importClips(
        Array.from(event.target.files)
      );

      event.target.value = "";
    };

    $("wrStart").oninput = () => trim("start");
    $("wrEnd").oninput = () => trim("end");

    $("wrStart").onchange = () => finishTrim("start");
    $("wrEnd").onchange = () => finishTrim("end");

    $("wrLeft").onclick = () => move(-1);
    $("wrRight").onclick = () => move(1);
    $("wrDelete").onclick = removeClip;

    $("wrPlay").onclick = playProject;

    $("wrPreview").ontimeupdate = () => {
      if (
        playing &&
        current() &&
        $("wrPreview").currentTime >= current().end
      ) {
        nextClip();
      }
    };

    $("wrPreview").onended = nextClip;

    $("wrRatio").onchange = updateRatio;

    $("wrPreset").onchange = () => {
      if (!current()) return;

      current().preset = $("wrPreset").value;
      applyPreviewColor();
    };

    $("wrLogo").onchange = updateLogo;

    $("wrLogoPreview").onerror = () => {
      $("wrLogoPreview").hidden = true;
      status("Logotipo no encontrado.");
    };

    $("wrAddMusic").onclick = () => {
      $("wrMusic").click();
    };

    $("wrMusic").onchange = event => {
      pause();

      const file = event.target.files[0];

      if (!file) return;

      if (musicURL) URL.revokeObjectURL(musicURL);

      music = file;
      musicURL = URL.createObjectURL(file);

      $("wrAudio").src = musicURL;

      $("wrMusicName").textContent = file.name;
    };

    $("wrRemoveMusic").onclick = () => {
      $("wrAudio").pause();
      $("wrAudio").removeAttribute("src");
      $("wrAudio").load();

      if (musicURL) URL.revokeObjectURL(musicURL);

      music = null;
      musicURL = null;

      $("wrMusic").value = "";
      $("wrMusicName").textContent = "Sin música";
    };

    $("wrVolume").oninput = () => {
      $("wrAudio").volume =
        Number($("wrVolume").value) / 100;
    };

    $("wrExport").onclick = exportReel;

    updateRatio();
    renderTimeline();

    console.log(
      "Wanders Reel Studio 7.1 — Creator Edition Ready"
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
