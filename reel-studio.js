
// WANDERS REEL STUDIO 7.0
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  let clips = [];
  let selected = null;
  let music = null;
  let engine = null;
  let busy = false;

  function status(message) {
    $("wrStatus").textContent = message;
  }

  function metadata(url) {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        const duration = video.duration;
        video.removeAttribute("src");
        video.load();
        resolve(duration);
      };
      video.onerror = () => reject(
        new Error("Video no compatible")
      );
      video.src = url;
    });
  }

  async function addClips(files) {
    if (busy) return;
    busy = true;
    $("wrInput").disabled = true;
    try {
      for (const file of files) {
        const url = URL.createObjectURL(file);
        try {
          const duration = await metadata(url);
          if (!Number.isFinite(duration) || duration <= 0) {
            throw new Error("Duración no válida");
          }
          clips.push({
            file, url, duration,
            start: 0, end: duration
          });
        } catch (error) {
          URL.revokeObjectURL(url);
          status(file.name + ": " + error.message);
        }
      }
      if (!selected && clips.length) {
        selectClip(clips[0]);
      }
      render();
    } finally {
      busy = false;
      $("wrInput").disabled = false;
    }
  }

  function totalDuration() {
    return clips.reduce(
      (sum, clip) => sum + clip.end - clip.start, 0
    );
  }

  function render() {
    const list = $("wrTimeline");
    list.replaceChildren();

    clips.forEach((clip, index) => {
      const card = document.createElement("div");
      card.className = "wr-clip";

      if (clip === selected) {
        card.classList.add("active");
      }

      const title = document.createElement("button");
      title.textContent =
        (index + 1) + ". " + clip.file.name;
      title.onclick = () => selectClip(clip);

      const duration = document.createElement("small");
      duration.textContent =
        (clip.end - clip.start).toFixed(1) + " s";

      const actions = document.createElement("div");
      actions.className = "wr-actions";

      [
        ["←", () => move(index, -1)],
        ["→", () => move(index, 1)],
        ["Eliminar", () => remove(index)]
      ].forEach(([label, action]) => {
        const button = document.createElement("button");
        button.textContent = label;
        button.onclick = action;
        actions.appendChild(button);
      });

      card.append(title, duration, actions);
      list.appendChild(card);
    });

    $("wrTotal").textContent =
      clips.length + " clips · " +
      totalDuration().toFixed(1) + " segundos";
  }

  function move(index, direction) {
    if (busy) return;
    const next = index + direction;
    if (next < 0 || next >= clips.length) return;

    [clips[index], clips[next]] =
      [clips[next], clips[index]];

    render();
  }

  function remove(index) {
    if (busy) return;
    const clip = clips[index];

    if (selected === clip) {
      $("wrPreview").pause();
      $("wrPreview").removeAttribute("src");
      $("wrPreview").load();
      selected = null;
    }

    clips.splice(index, 1);
    URL.revokeObjectURL(clip.url);

    if (!selected && clips.length) {
      selectClip(clips[0]);
    }

    render();
  }

  function selectClip(clip) {
    if (busy && selected) return;

    selected = clip;

    const video = $("wrPreview");
    video.pause();
    video.src = clip.url;

    video.onloadedmetadata = () => {
      video.currentTime = clip.start;
    };

    $("wrStart").max = clip.duration;
    $("wrEnd").max = clip.duration;
    $("wrStart").value = clip.start.toFixed(2);
    $("wrEnd").value = clip.end.toFixed(2);

    render();
  }

  function trim() {
    if (!selected || busy) return;

    const start = Number($("wrStart").value);
    const end = Number($("wrEnd").value);

    if (
      start < 0 ||
      end > selected.duration + .01 ||
      end - start < .2
    ) {
      status("Selecciona un recorte válido.");
      return;
    }

    selected.start = start;
    selected.end = Math.min(end, selected.duration);
    $("wrPreview").currentTime = start;

    render();
    status("Recorte aplicado.");
  }

  async function loadEngine() {
    if (engine) return engine;

    status("Preparando motor de reels…");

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
      throw new Error("Error al procesar el video.");
    }
  }

  async function exportReel() {
    if (busy || !clips.length) return;

    busy = true;

    const controls = [
      ...$("wrStudio").querySelectorAll(
        "button,input,select"
      )
    ];

    const previous = controls.map(c => c.disabled);
    controls.forEach(c => c.disabled = true);

    let ffmpeg = null;
    const temporary = [];

    try {
      $("wrPreview").pause();

      const dimensions = {
        vertical: [720, 1280],
        horizontal: [1280, 720],
        square: [720, 720]
      };

      const [w, h] =
        dimensions[$("wrRatio").value];

      const fps = $("wrFPS").value;
      const parts = [];

      ffmpeg = await loadEngine();

      for (let i = 0; i < clips.length; i++) {
        const clip = clips[i];

        status(
          "Procesando clip " +
          (i + 1) + " de " + clips.length
        );

        const input = `input-${i}`;
        const output = `part-${i}.mp4`;

        temporary.push(input, output);

        await ffmpeg.writeFile(
          input,
          new Uint8Array(
            await clip.file.arrayBuffer()
          )
        );

        const filter =
          `scale=${w}:${h}:` +
          "force_original_aspect_ratio=increase," +
          `crop=${w}:${h},` +
          `fps=${fps},setsar=1`;

        await run(ffmpeg, [
          "-y",
          "-ss", String(clip.start),
          "-i", input,
          "-t", String(clip.end - clip.start),
          "-map", "0:v:0",
          "-vf", filter,
          "-an",
          "-c:v", "libx264",
          "-preset", "ultrafast",
          "-crf", "20",
          "-pix_fmt", "yuv420p",
          "-threads", "1",
          output
        ]);

        parts.push(output);

        await ffmpeg.deleteFile(input);

        $("wrProgress").style.width =
          ((i + 1) / clips.length * 80) + "%";
      }

      status("Uniendo todos los clips…");

      const manifest = parts.map(
        name => `file '${name}'`
      ).join("\n");

      temporary.push("clips.txt", "joined.mp4");

      await ffmpeg.writeFile(
        "clips.txt",
        new TextEncoder().encode(manifest)
      );

      await run(ffmpeg, [
        "-y",
        "-f", "concat",
        "-safe", "0",
        "-i", "clips.txt",
        "-c", "copy",
        "joined.mp4"
      ]);

      let finalName = "joined.mp4";

      const logo = $("wrLogo").value;

      if (music || logo !== "none") {
        const args = ["-y", "-i", "joined.mp4"];
        let nextInput = 1;
        let audioIndex = null;
        let logoIndex = null;

        if (music) {
          status("Incorporando música…");

          temporary.push("music-input");

          await ffmpeg.writeFile(
            "music-input",
            new Uint8Array(
              await music.arrayBuffer()
            )
          );

          audioIndex = nextInput++;

          args.push(
            "-stream_loop", "-1",
            "-i", "music-input"
          );
        }

        if (logo !== "none") {
          status("Incorporando logotipo…");

          const response = await fetch(
            logo === "vale"
              ? "logo-vale.png"
              : "logo-studio.png"
          );

          if (!response.ok) {
            throw new Error("Logotipo no encontrado.");
          }

          temporary.push("reel-logo.png");

          await ffmpeg.writeFile(
            "reel-logo.png",
            new Uint8Array(
              await response.arrayBuffer()
            )
          );

          logoIndex = nextInput++;

          args.push("-i", "reel-logo.png");

          args.push(
            "-filter_complex",
            `[${logoIndex}:v]` +
            `scale=${Math.round(w * .20)}:-1` +
            "[logo];" +
            "[0:v][logo]overlay=" +
            "W-w-24:H-h-24[out]",
            "-map", "[out]",
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-crf", "20",
            "-pix_fmt", "yuv420p"
          );

        } else {
          args.push(
            "-map", "0:v:0",
            "-c:v", "copy"
          );
        }

        if (audioIndex !== null) {
          args.push(
            "-map", `${audioIndex}:a:0`,
            "-af",
            `volume=${Number($("wrVolume").value)/100}`,
            "-c:a", "aac",
            "-b:a", "192k",
            "-shortest"
          );
        } else {
          args.push("-an");
        }

        finalName = "final-reel.mp4";
        temporary.push(finalName);

        args.push(
          "-movflags", "+faststart",
          finalName
        );

        await run(ffmpeg, args);
      }

      status("Preparando descarga…");

      const data = await ffmpeg.readFile(finalName);

      const blob = new Blob(
        [data], { type: "video/mp4" }
      );

      if (!blob.size) {
        throw new Error("El archivo está vacío.");
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        "wanders-reel-" + Date.now() + ".mp4";

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(
        () => URL.revokeObjectURL(url), 60000
      );

      $("wrProgress").style.width = "100%";

      status(
        "✓ Reel exportado · " +
        (blob.size / 1048576).toFixed(1) + " MB"
      );

    } catch (error) {
      console.error(error);
      status("Error: " + error.message);

    } finally {
      if (ffmpeg) {
        for (const name of temporary) {
          await ffmpeg.deleteFile(name)
            .catch(() => {});
        }
      }

      controls.forEach((c, i) => {
        c.disabled = previous[i];
      });

      busy = false;
    }
  }

  function init() {
    const page = $("reels");
    if (!page || $("wrStudio")) return;

    page.innerHTML = `
      <div id="wrStudio">

        <div class="wr-header">
          <small>WANDERS STUDIO</small>
          <h2>Reel Studio</h2>
          <p>Every dive has a story.</p>
        </div>

        <div class="wr-workspace">

          <div class="wr-panel">
            <video id="wrPreview"
              controls playsinline></video>

            <label>Inicio del clip</label>
            <input id="wrStart" type="number"
              min="0" step=".1" value="0">

            <label>Fin del clip</label>
            <input id="wrEnd" type="number"
              min="0" step=".1" value="0">

            <button id="wrTrim">
              Aplicar recorte
            </button>
          </div>

          <div class="wr-panel">

            <h3>Tu proyecto</h3>

            <label class="wr-upload">
              Agregar videos
              <input id="wrInput"
                type="file" accept="video/*"
                multiple>
            </label>

            <label>Formato</label>
            <select id="wrRatio">
              <option value="vertical">
                9:16 · Reels
              </option>
              <option value="horizontal">
                16:9 · Horizontal
              </option>
              <option value="square">
                1:1 · Cuadrado
              </option>
            </select>

            <label>Fotogramas por segundo</label>
            <select id="wrFPS">
              <option value="30">30 FPS</option>
              <option value="24">24 FPS</option>
              <option value="60">60 FPS</option>
            </select>

            <h3>Música</h3>
            <input id="wrMusic" type="file"
              accept="audio/*">

            <button id="wrRemoveMusic">
              Quitar música
            </button>

            <label>Volumen de música</label>
            <input id="wrVolume" type="range"
              min="0" max="100" value="80">

            <h3>Marca de agua</h3>
            <select id="wrLogo">
              <option value="none">Sin logo</option>
              <option value="vale">
                Wanders by Vale
              </option>
              <option value="studio">
                Wanders Studio
              </option>
            </select>

            <button id="wrExport">
              Exportar Reel MP4
            </button>

            <div class="wr-track">
              <div id="wrProgress"></div>
            </div>

            <p id="wrStatus" aria-live="polite">
              Importa tus primeros clips.
            </p>

          </div>
        </div>

        <div class="wr-panel">
          <h3>Línea de tiempo</h3>
          <p id="wrTotal">0 clips</p>
          <div id="wrTimeline"></div>
        </div>

      </div>
    `;

    const css = document.createElement("style");

    css.textContent = `
      #wrStudio {
        font-family: Montserrat, sans-serif;
        color: #183B40;
        padding-bottom: 90px;
      }

      #wrStudio * {
        box-sizing: border-box;
      }

      #wrStudio h2,
      #wrStudio h3,
      #wrStudio p,
      #wrStudio label {
        color: #183B40 !important;
      }

      .wr-header {
        background: #A4C3AD;
        border-radius: 24px;
        padding: 24px;
        margin-bottom: 16px;
      }

      .wr-header small {
        font-size: 10px;
        letter-spacing: 3px;
      }

      .wr-workspace {
        display: grid;
        grid-template-columns:
          minmax(0, 1.4fr) minmax(0, 1fr);
        gap: 16px;
        align-items: start;
      }

      .wr-panel {
        background: #F4F3EE;
        border: 1px solid #A4C3AD;
        border-radius: 20px;
        padding: 18px;
        margin-bottom: 16px;
        min-width: 0;
      }

      #wrPreview {
        display: block;
        width: 100%;
        max-height: 55vh;
        background: #101D20;
        border-radius: 14px;
      }

      #wrStudio label {
        display: block;
        font-size: 12px;
        margin: 12px 0 6px;
      }

      #wrStudio button,
      #wrStudio select,
      #wrStudio input:not([type="range"]) {
        max-width: 100%;
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #A4C3AD !important;
        border-radius: 10px;
        padding: 10px;
        font: inherit;
        font-size: 12px;
        min-height: 42px;
      }

      #wrStudio select,
      #wrStudio input {
        width: 100%;
      }

      #wrStudio input[type="range"] {
        accent-color: #648C76;
      }

      #wrStudio #wrExport {
        background: #183B40 !important;
        color: #F4F3EE !important;
        width: 100%;
        margin-top: 20px;
        padding: 15px;
      }

      #wrTimeline {
        display: flex;
        gap: 10px;
        overflow-x: auto;
        padding-bottom: 10px;
      }

      .wr-clip {
        flex: 0 0 180px;
        background: #F4F3EE;
        border: 1px solid #A4C3AD;
        border-radius: 14px;
        padding: 10px;
      }

      .wr-clip.active {
        background: #A4C3AD;
      }

      .wr-clip > button {
        width: 100%;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .wr-clip small {
        display: block;
        margin: 8px 0;
      }

      .wr-actions {
        display: flex;
        gap: 4px;
      }

      .wr-track {
        height: 8px;
        background: #A4C3AD;
        border-radius: 10px;
        margin-top: 15px;
        overflow: hidden;
      }

      #wrProgress {
        width: 0;
        height: 100%;
        background: #648C76;
        transition: width .3s;
      }

      #wrStudio button:disabled {
        opacity: .5;
      }

      @media(max-width: 760px) {
        .wr-workspace {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    `;

    document.head.appendChild(css);

    $("wrInput").onchange = async event => {
      await addClips(
        Array.from(event.target.files)
      );
      event.target.value = "";
    };

    $("wrMusic").onchange = event => {
      music = event.target.files[0] || null;
      status(music ? "Música agregada." : "Sin música.");
    };

    $("wrRemoveMusic").onclick = () => {
      music = null;
      $("wrMusic").value = "";
      status("Música eliminada.");
    };

    $("wrPreview").ontimeupdate = () => {
      if (
        selected &&
        $("wrPreview").currentTime >= selected.end
      ) {
        $("wrPreview").pause();
      }
    };

    $("wrTrim").onclick = trim;
    $("wrExport").onclick = exportReel;

    console.log("Wanders Reel Studio 7.0 — Ready");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
