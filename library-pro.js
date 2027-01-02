/* WANDERS LIBRARY — RECOVERY 25.0 */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const API = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const STORAGE = "wanders-gallery-pro-v1";
  const FOLDER = "application/vnd.google-apps.folder";
  const CHUNK = 16 * 1024 * 1024;

  let files = [];
  let busy = false;
  let cancelled = false;
  let activeXHR = null;
  let hashModule = null;
  let started = 0;
  let transferred = 0;

  const wait = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

  const status = message => {
    $("wlStatus").textContent = message;
  };

  function formatSize(bytes) {
    if (bytes >= 1024 ** 3) {
      return (bytes / 1024 ** 3).toFixed(2) + " GB";
    }
    return (bytes / 1024 ** 2).toFixed(1) + " MB";
  }

  function progress(value) {
    value = Math.max(0, Math.min(100, value));

    $("wlProgress").value = value;
    $("wlPercent").textContent = Math.round(value) + "%";

    if (!started || !value) return;

    const elapsed = (performance.now() - started) / 1000;

    if (elapsed > 2) {
      const seconds = Math.ceil(
        elapsed * (100 - value) / value
      );

      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;

      $("wlTurboETA").textContent =
        "Tiempo restante estimado: " +
        h + " h " + m + " min " + s + " s";
    }
  }

  function metrics(current = 0) {
    if (!started) return;

    const elapsed = Math.max(
      0.1,
      (performance.now() - started) / 1000
    );

    const bytes = transferred + current;

    $("wlTurboMetrics").textContent =
      (bytes / elapsed / 1048576).toFixed(2) +
      " MB/s · " + formatSize(bytes) +
      " transferidos";
  }

  function extension(file) {
    return file.name.split(".").pop().toLowerCase();
  }

  function classify(file) {
    const ext = extension(file);

    if ([
      "lrv","thm","wav","srt","lrf",
      "xmp","xml","aae","gyro","gpx"
    ].includes(ext)) return "aux";

    if ([
      "cr2","cr3","dng","arw","nef",
      "raf","rw2","orf"
    ].includes(ext)) return "raw";

    if (["insv","insp"].includes(ext))
      return "insta";

    if ([
      "jpg","jpeg","png","heic","heif",
      "webp","tif","tiff","bmp"
    ].includes(ext)) return "photo";

    if ([
      "mp4","mov","m4v","webm","avi",
      "mts","m2ts","mkv"
    ].includes(ext)) return "video";

    if (file.type.startsWith("image/"))
      return "photo";

    if (file.type.startsWith("video/"))
      return "video";

    return "other";
  }

  function mediaType(file) {
    const ext = extension(file);

    const types = {
      jpg:"image/jpeg",
      jpeg:"image/jpeg",
      png:"image/png",
      heic:"image/heic",
      heif:"image/heif",
      webp:"image/webp",
      tif:"image/tiff",
      tiff:"image/tiff",
      mp4:"video/mp4",
      mov:"video/quicktime",
      m4v:"video/x-m4v",
      webm:"video/webm",
      wav:"audio/wav"
    };

    if ([
      "aux","raw","insta","other"
    ].includes(classify(file))) {
      return ext === "wav"
        ? "audio/wav"
        : "application/octet-stream";
    }

    return types[ext] ||
      file.type ||
      "application/octet-stream";
  }

  const escapeQuery = value =>
    window.WandersDrive.escapeQuery(value);

  function check(token) {
    if (cancelled) {
      throw new Error("Importación detenida.");
    }

    if (!token || driveToken !== token) {
      throw new Error(
        "La conexión con Google Drive cambió."
      );
    }
  }

  async function request(url, options, token) {
    check(token);

    const response = await driveFetch(url, options);

    check(token);

    if (!response.ok) {
      throw new Error("Drive HTTP " + response.status);
    }

    return response;
  }

  async function listFiles(query, fields, token) {
    const result = [];
    let pageToken = "";

    do {
      const params = new URLSearchParams({
        q:query,
        fields:"nextPageToken,files(" + fields + ")",
        pageSize:"1000"
      });

      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const response = await request(
        API + "?" + params, {}, token
      );

      const data = await response.json();

      result.push(...(data.files || []));

      pageToken = data.nextPageToken || "";

    } while (pageToken);

    return result;
  }

  async function getFolder(name, parent, token) {
    const query =
      "trashed = false" +
      " and mimeType = '" + FOLDER + "'" +
      " and name = '" + escapeQuery(name) + "'" +
      " and '" + escapeQuery(parent) + "' in parents";

    const existing = await listFiles(
      query, "id,name", token
    );

    if (existing.length) {
      return existing[0].id;
    }

    const response = await request(
      API + "?fields=id,name",
      {
        method:"POST",
        headers:{
          "Content-Type":"application/json"
        },
        body:JSON.stringify({
          name,
          mimeType:FOLDER,
          parents:[parent]
        })
      },
      token
    );

    const folder = await response.json();

    if (!folder.id) {
      throw new Error("No se pudo crear la carpeta.");
    }

    return folder.id;
  }

  async function checksum(file, token) {
    check(token);

    if (file.size <= 64 * 1024 * 1024) {
      const buffer = await file.arrayBuffer();

      const hash = await crypto.subtle.digest(
        "SHA-256", buffer
      );

      check(token);

      return Array.from(new Uint8Array(hash))
        .map(n => n.toString(16).padStart(2,"0"))
        .join("");
    }

    if (!hashModule) {
      hashModule = await import(
        "https://cdn.jsdelivr.net/npm/hash-wasm@4.12.0/+esm"
      );
    }

    const hasher = await hashModule.createSHA256();

    hasher.init();

    for (
      let offset = 0;
      offset < file.size;
      offset += CHUNK
    ) {
      check(token);

      const chunk = file.slice(
        offset,
        Math.min(offset + CHUNK, file.size)
      );

      hasher.update(
        new Uint8Array(await chunk.arrayBuffer())
      );

      status(
        "Verificando duplicados · " + file.name
      );
    }

    return hasher.digest("hex");
  }

  function readGallery() {
    const data = JSON.parse(
      localStorage.getItem(STORAGE) || "{}"
    );

    return {
      ...data,
      albums:data.albums || [],
      favorites:data.favorites || [],
      tags:data.tags || {}
    };
  }

  function updateAlbum(name, ids) {
    if (!ids.length) return;

    const data = readGallery();

    let album = data.albums.find(
      item => item.name === name
    );

    if (!album) {
      album = {
        id:crypto.randomUUID(),
        name,
        files:[],
        created:Date.now()
      };

      data.albums.push(album);
    }

    album.files = [
      ...new Set([
        ...(album.files || []),
        ...ids
      ])
    ];

    localStorage.setItem(
      STORAGE,
      JSON.stringify(data)
    );
  }

  function selectedFiles() {
    const complete = $("wlComplete").checked;

    return files.filter(file =>
      complete ||
      ["photo","video","raw","insta"]
        .includes(classify(file))
    );
  }

  function analyze() {
    const counts = {
      photo:0,
      video:0,
      raw:0,
      insta:0,
      aux:0,
      other:0
    };

    files.forEach(file => {
      counts[classify(file)]++;
    });

    const selected = selectedFiles();

    const bytes = selected.reduce(
      (sum,file) => sum + file.size, 0
    );

    $("wlFileInfo").textContent =
      selected.length + " archivos · " +
      formatSize(bytes);

    $("wlAnalysis").innerHTML = `
      <div>Fotografías <strong>${counts.photo}</strong></div>
      <div>Videos <strong>${counts.video}</strong></div>
      <div>RAW <strong>${counts.raw}</strong></div>
      <div>Insta360 <strong>${counts.insta}</strong></div>
      <div>Auxiliares <strong>${counts.aux}</strong></div>
      <div>Otros <strong>${counts.other}</strong></div>
    `;

    $("wlImport").disabled =
      busy || !selected.length;
  }

  function selectFiles(incoming) {
    if (busy) return;

    files = Array.from(incoming);

    $("wlErrors").textContent = "";
    $("wlSummary").textContent = "Memoria analizada";

    progress(0);
    analyze();

    status(
      files.length +
      " archivos encontrados. Revisa el viaje y la cámara."
    );
  }

  function relativeFolders(file) {
    const path = file.webkitRelativePath || "";

    if (!path) return [];

    const parts = path.split("/");

    parts.pop();
    parts.shift();

    return parts.filter(
      part => part && part !== "." && part !== ".."
    );
  }

  function put(session, body, range, type, onProgress) {
    return new Promise((resolve,reject) => {
      const xhr = new XMLHttpRequest();

      activeXHR = xhr;

      xhr.open("PUT", session);
      xhr.timeout = 180000;

      xhr.setRequestHeader("Content-Type", type);
      xhr.setRequestHeader("Content-Range", range);

      xhr.upload.onprogress = event => {
        if (event.lengthComputable && onProgress) {
          onProgress(event.loaded);
        }
      };

      xhr.onload = () => {
        activeXHR = null;

        resolve({
          status:xhr.status,
          range:xhr.getResponseHeader("Range"),
          body:xhr.responseText
        });
      };

      xhr.onerror = xhr.ontimeout = () => {
        activeXHR = null;
        reject(new Error("Conexión interrumpida."));
      };

      xhr.onabort = () => {
        activeXHR = null;
        reject(new Error("Importación detenida."));
      };

      xhr.send(body);
    });
  }

  function offsetFromRange(range) {
    const match = /bytes=0-(\d+)/i.exec(range || "");

    return match ? Number(match[1]) + 1 : 0;
  }

  function verifyUpload(result,file) {
    const uploaded = JSON.parse(result.body);

    if (
      !uploaded.id ||
      String(uploaded.size) !== String(file.size)
    ) {
      throw new Error(
        "No se pudo verificar el respaldo."
      );
    }

    return uploaded;
  }

  async function uploadFile(
    file, folderId, token, onProgress
  ) {
    check(token);

    const type = mediaType(file);

    const response = await request(
      UPLOAD +
      "?uploadType=resumable" +
      "&fields=id,name,size,sha256Checksum",
      {
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          "X-Upload-Content-Type":type,
          "X-Upload-Content-Length":String(file.size)
        },
        body:JSON.stringify({
          name:file.name,
          mimeType:type,
          parents:[folderId],
          modifiedTime:
            new Date(file.lastModified).toISOString()
        })
      },
      token
    );

    const session = response.headers.get("Location");

    if (!session) {
      throw new Error(
        "Drive no inició la transferencia."
      );
    }

    if (!file.size) {
      const result = await put(
        session,file,"bytes */0",type
      );

      if (result.status >= 200 && result.status < 300) {
        return verifyUpload(result,file);
      }

      throw new Error(
        "Archivo vacío: HTTP " + result.status
      );
    }

    let offset = 0;
    let retries = 0;

    while (offset < file.size) {
      check(token);

      const end = Math.min(
        offset + CHUNK,file.size
      );

      const chunk = file.slice(offset,end,type);

      try {
        const result = await put(
          session,
          chunk,
          "bytes " + offset + "-" +
          (end - 1) + "/" + file.size,
          type,
          loaded => {
            const fraction =
              (offset + loaded) / file.size;

            onProgress(Math.min(1,fraction));

            metrics(offset + loaded);

            status(
              "Turbo Import · " + file.name +
              " · " +
              Math.round(fraction * 100) + "%"
            );
          }
        );

        if (
          result.status >= 200 &&
          result.status < 300
        ) {
          onProgress(1);
          return verifyUpload(result,file);
        }

        if (result.status === 308) {
          const next = offsetFromRange(result.range);

          if (next <= offset || next > file.size) {
            throw new Error(
              "Drive no confirmó el bloque."
            );
          }

          offset = next;
          retries = 0;
          continue;
        }

        throw new Error(
          "Subida HTTP " + result.status
        );

      } catch(error) {
        check(token);

        if (/HTTP (401|403|404)/.test(error.message)) {
          throw error;
        }

        if (++retries > 4) throw error;

        status(
          "Recuperando transferencia · " +
          file.name
        );

        await wait(1000 * 2 ** (retries - 1));

        check(token);

        const recovered = await put(
          session,
          null,
          "bytes */" + file.size,
          type
        );

        if (
          recovered.status >= 200 &&
          recovered.status < 300
        ) {
          return verifyUpload(recovered,file);
        }

        if (recovered.status === 308) {
          offset = offsetFromRange(recovered.range);
        } else {
          throw new Error(
            "Recuperación HTTP " + recovered.status
          );
        }
      }
    }

    throw new Error(
      "No se confirmó la finalización del archivo."
    );
  }

  function lockUI(value) {
    busy = value;

    [
      "wlChoose",
      "wlChooseFolder",
      "wlAlbum",
      "wlYear",
      "wlCamera",
      "wlMemory",
      "wlComplete",
      "wlDuplicates",
      "wlClear",
      "wlQuickPhotos",
      "wlQuickFiles"
    ].forEach(id => {
      if ($(id)) $(id).disabled = value;
    });

    $("wlStop").disabled = !value;

    analyze();
  }

  async function importLibrary() {
    if (busy) return;

    const batch = selectedFiles();

    if (!batch.length) return;

    if (
      typeof driveToken === "undefined" ||
      !driveToken
    ) {
      status("Conecta Google Drive primero.");
      return;
    }

    const token = driveToken;

    const albumName = $("wlAlbum").value.trim();
    const memoryName = $("wlMemory").value.trim();
    const year = $("wlYear").value;
    const camera = $("wlCamera").value;
    const detect = $("wlDuplicates").checked;

    if (!albumName || !memoryName) {
      status(
        "Escribe el viaje y el nombre de la memoria."
      );
      return;
    }

    const pending = new Set(batch);
    const galleryIds = [];
    const errors = [];
    const folderCache = new Map();
    const duplicateCache = new Map();

    let imported = 0;
    let duplicates = 0;
    let processedBytes = 0;

    const totalBytes = batch.reduce(
      (sum,file) => sum + file.size,0
    );

    cancelled = false;
    started = performance.now();
    transferred = 0;

    lockUI(true);
    progress(0);

    $("wlErrors").textContent = "";

    async function folder(name,parent) {
      const key = JSON.stringify([parent,name]);

      if (!folderCache.has(key)) {
        folderCache.set(
          key,
          await getFolder(name,parent,token)
        );
      }

      return folderCache.get(key);
    }

    async function knownFiles(folderId) {
      if (!duplicateCache.has(folderId)) {
        const entries = await listFiles(
          "trashed = false and '" +
          escapeQuery(folderId) + "' in parents",
          "id,name,size,sha256Checksum",
          token
        );

        const index = new Map();

        entries.forEach(item => {
          const key = JSON.stringify([
            item.name,String(item.size)
          ]);

          if (!index.has(key)) index.set(key,[]);

          index.get(key).push(item);
        });

        duplicateCache.set(folderId,index);
      }

      return duplicateCache.get(folderId);
    }

    try {
      status("Preparando respaldo en Google Drive…");

      const root = await folder(
        "Wanders Studio","root"
      );

      const originals = await folder(
        "Originales",root
      );

      const yearFolder = await folder(
        year,originals
      );

      const tripFolder = await folder(
        albumName,yearFolder
      );

      const cameraFolder = await folder(
        camera,tripFolder
      );

      const memoryFolder = await folder(
        memoryName,cameraFolder
      );

      for (let i = 0; i < batch.length; i++) {
        check(token);

        const file = batch[i];
        const category = classify(file);

        status(
          (i + 1) + " de " + batch.length +
          " · " + file.name
        );

        try {
          let folderId = memoryFolder;

          for (const part of relativeFolders(file)) {
            folderId = await folder(part,folderId);
          }

          let previous = null;
          let hash = null;
          let index = null;

          const key = JSON.stringify([
            file.name,String(file.size)
          ]);

          if (detect) {
            index = await knownFiles(folderId);

            const candidates = (index.get(key) || [])
              .filter(item => item.sha256Checksum);

            if (candidates.length) {
              hash = await checksum(file,token);

              previous = candidates.find(item =>
                item.sha256Checksum.toLowerCase() ===
                hash.toLowerCase()
              );
            }
          }

          let id;

          if (previous) {
            id = previous.id;
            duplicates++;
          } else {
            const uploaded = await uploadFile(
              file,
              folderId,
              token,
              fraction => {
                progress(
                  100 *
                  (processedBytes + file.size * fraction) /
                  Math.max(1,totalBytes)
                );
              }
            );

            if (
              hash &&
              uploaded.sha256Checksum &&
              uploaded.sha256Checksum.toLowerCase() !==
              hash.toLowerCase()
            ) {
              throw new Error(
                "La comprobación de integridad no coincide."
              );
            }

            id = uploaded.id;

            imported++;
            transferred += file.size;

            if (index) {
              if (!index.has(key)) index.set(key,[]);
              index.get(key).push(uploaded);
            }
          }

          if (["photo","video"].includes(category)) {
            galleryIds.push(id);
          }

          pending.delete(file);
          processedBytes += file.size;

          progress(
            100 * processedBytes /
            Math.max(1,totalBytes)
          );

          metrics();

          $("wlSummary").textContent =
            imported + " respaldados · " +
            duplicates + " duplicados omitidos · " +
            pending.size + " pendientes";

        } catch(error) {
          errors.push(
            file.name + ": " + error.message
          );

          throw error;
        }
      }

      status(
        "Respaldo terminado. Verifica los originales."
      );

    } catch(error) {
      status(error.message);

    } finally {
      files = Array.from(pending);

      if (driveToken === token) {
        try {
          updateAlbum(albumName,galleryIds);

          if (!pending.size) {
            if (typeof loadDriveGallery === "function") {
              await loadDriveGallery();
            }

            if (
              typeof window.wandersRefreshGallery ===
              "function"
            ) {
              window.wandersRefreshGallery();
            }
          }

        } catch(error) {
          errors.push(
            "Actualizar galería: " + error.message
          );
        }
      }

      $("wlSummary").textContent =
        imported + " respaldados · " +
        duplicates + " duplicados exactos · " +
        files.length + " pendientes";

      $("wlErrors").textContent = errors.join("\n");

      $("wlTurboETA").textContent =
        files.length
          ? files.length + " archivos pendientes"
          : "Transferencia finalizada";

      metrics();

      started = 0;
      cancelled = false;
      activeXHR = null;

      lockUI(false);
    }
  }

  async function downloadOriginal(card,button) {
    if (!driveToken) {
      alert("Conecta Google Drive primero.");
      return;
    }

    const token = driveToken;
    const id = card.dataset.fileId;

    button.disabled = true;
    button.textContent = "Descargando…";

    try {
      const response = await driveFetch(
        API + "/" + encodeURIComponent(id) +
        "?fields=name",
        {}
      );

      const metadata = await response.json();

      const blob = await getDriveBlob(id);

      if (driveToken !== token) {
        throw new Error(
          "La cuenta de Drive cambió."
        );
      }

      downloadBlob(blob,metadata.name);

    } catch(error) {
      alert(error.message);

    } finally {
      button.disabled = false;
      button.textContent = "Descargar original";
    }
  }

  function decorateDownloads() {
    const gallery = $("mediaGallery");

    if (!gallery) return;

    Array.from(gallery.children).forEach(card => {
      if (
        !card.dataset.fileId ||
        card.querySelector(".wl-download")
      ) return;

      const button = document.createElement("button");

      button.className = "wl-download";
      button.textContent = "Descargar original";

      button.onclick = event => {
        event.stopPropagation();
        downloadOriginal(card,button);
      };

      card.appendChild(button);
    });
  }

  function installStyles() {
    if ($("wlRecoveryStyles")) return;

    const style = document.createElement("style");

    style.id = "wlRecoveryStyles";

    style.textContent = `
      #wlLibrary {
        background:#F4F3EE;
        color:#183B40;
        border:1px solid #A4C3AD;
        border-radius:22px;
        padding:20px;
        margin:18px 0;
        font-family:inherit;
        box-sizing:border-box;
      }

      #wlLibrary * {
        box-sizing:border-box;
      }

      #wlLibrary h2 {
        font-size:24px;
        color:#183B40;
        margin:8px 0;
      }

      #wlLibrary p {
        font-size:13px;
        line-height:1.6;
        color:#183B40;
      }

      #wlLibrary .wl-eyebrow {
        font-size:10px;
        letter-spacing:2px;
      }

      #wlLibrary .wl-drop {
        border:1.5px dashed #648C76;
        border-radius:16px;
        padding:20px 12px;
        text-align:center;
        margin:16px 0;
      }

      #wlLibrary .wl-actions {
        display:flex;
        flex-wrap:wrap;
        justify-content:center;
        gap:8px;
      }

      #wlLibrary button,
      .wl-download {
        background:#F4F3EE !important;
        color:#183B40 !important;
        border:1px solid #648C76 !important;
        border-radius:12px;
        padding:12px;
        font-family:inherit;
        cursor:pointer;
      }

      #wlLibrary button:disabled {
        opacity:.45;
        cursor:default;
      }

      #wlLibrary #wlImport {
        background:#183B40 !important;
        color:#F4F3EE !important;
        width:100%;
        margin:14px 0 8px;
        font-weight:600;
      }

      #wlLibrary input:not([type=checkbox]):not([type=file]),
      #wlLibrary select {
        width:100%;
        padding:13px;
        background:#F4F3EE;
        color:#183B40;
        border:1px solid #A4C3AD;
        border-radius:12px;
        font:inherit;
        font-size:16px;
        margin:8px 0 14px;
      }

      #wlLibrary label {
        display:block;
        font-size:13px;
        margin-bottom:8px;
      }

      #wlLibrary input[type=checkbox] {
        accent-color:#648C76;
      }

      #wlLibrary progress {
        width:100%;
        height:12px;
        accent-color:#648C76;
      }

      #wlAnalysis {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:8px;
        margin:14px 0;
      }

      #wlAnalysis div {
        display:flex;
        justify-content:space-between;
        gap:6px;
        background:#A4C3AD;
        border-radius:10px;
        padding:10px;
        font-size:12px;
      }

      #wlPercent {
        display:block;
        text-align:right;
        font-size:12px;
      }

      #wlSummary {
        background:#A4C3AD;
        border-radius:12px;
        padding:12px;
      }

      #wlErrors {
        white-space:pre-wrap;
        overflow-wrap:anywhere;
        font-size:12px;
      }

      #wlQuickImport {
        padding:16px;
        margin:16px 0;
        border:1px solid #648C76;
        border-radius:16px;
        background:#A4C3AD;
        color:#183B40;
      }

      .wl-download {
        font-size:11px;
        margin:6px 0 8px;
        width:100%;
        box-sizing:border-box;
      }

      @media(max-width:767px) {
        #wlLibrary {
          padding:16px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function init() {
    const gallery = $("mediaGallery");

    if (!gallery || $("wlLibrary")) return;

    installStyles();

    const panel = document.createElement("section");

    panel.id = "wlLibrary";

    panel.innerHTML = `
      <div id="wlQuickImport">

        <small>IMPORTAR · OPCIÓN 1</small>

        <h3>Desde tu iPhone o Archivos</h3>

        <p>
          Importa fotos y videos desde tu iPhone,
          Archivos o una cámara compatible.
        </p>

        <button id="wlQuickPhotos" type="button">
          Fotos y videos
        </button>

        <button id="wlQuickFiles" type="button">
          Desde Archivos
        </button>

        <input id="wlQuickPicker"
          type="file"
          accept="image/*,video/*"
          multiple hidden>

        <p>
          Selecciona tu viaje y cámara antes
          de iniciar el respaldo.
        </p>

      </div>

      <span class="wl-eyebrow">
        IMPORTAR · OPCIÓN 2
      </span>

      <h2>Desde cámara o memoria SD</h2>

      <p>
        Importa tus memorias y conserva tus aventuras
        en calidad original.
      </p>

      <div class="wl-drop">

        <svg width="42" height="42"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#183B40"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round">
          <path d="M5 3H15L20 8V21H5Z"/>
          <path d="M8 3V9M11 3V9M14 3V9"/>
        </svg>

        <p>Canon · GoPro · Insta360 · DJI</p>

        <input id="wlFiles"
          type="file" multiple hidden>

        <input id="wlFolders"
          type="file" webkitdirectory multiple hidden>

        <div class="wl-actions">

          <button id="wlChooseFolder" type="button">
            Importar memoria SD
          </button>

          <button id="wlChoose" type="button">
            Seleccionar archivos
          </button>

          <button id="wlClear" type="button">
            Limpiar
          </button>

        </div>

        <p id="wlFileInfo">
          Ningún archivo seleccionado
        </p>

      </div>

      <div id="wlAnalysis"></div>

      <label for="wlAlbum">
        Viaje o destino
      </label>

      <input id="wlAlbum"
        list="wlAlbumList"
        placeholder="Ej. Cabo Pulmo">

      <datalist id="wlAlbumList"></datalist>

      <label for="wlYear">
        Año del viaje
      </label>

      <select id="wlYear"></select>

      <label for="wlCamera">
        Cámara
      </label>

      <select id="wlCamera">
        <option>Insta360</option>
        <option>GoPro</option>
        <option>Canon</option>
        <option>DJI</option>
        <option>iPhone</option>
        <option>Varias cámaras</option>
        <option>Otra cámara</option>
      </select>

      <label for="wlMemory">
        Identificador de la memoria
      </label>

      <input id="wlMemory"
        placeholder="Ej. SD 01">

      <label>
        <input id="wlComplete"
          type="checkbox" checked>
        Respaldar memoria completa
      </label>

      <label>
        <input id="wlDuplicates"
          type="checkbox" checked>
        Omitir copias exactas en la misma carpeta
      </label>

      <p>
        Conservamos nombres y subcarpetas originales
        para mantener juntos los archivos asociados.
      </p>

      <button id="wlImport" type="button" disabled>
        Importar a mi biblioteca
      </button>

      <button id="wlStop" type="button" disabled>
        Detener importación
      </button>

      <span id="wlPercent">0%</span>

      <progress id="wlProgress"
        max="100" value="0"></progress>

      <p id="wlTurboMetrics">
        Velocidad de transferencia
      </p>

      <p id="wlTurboETA">
        Tiempo restante: --
      </p>

      <p id="wlStatus">
        Conecta tu memoria y selecciona su carpeta.
      </p>

      <p id="wlSummary">
        Preparado para importar
      </p>

      <div id="wlErrors"></div>

      <p>
        Mantén esta ventana abierta durante la subida.
        No borres tus memorias hasta verificar el respaldo.
      </p>
    `;

    const studio = $("sgStudio");

    if (studio) {
      studio.before(panel);
    } else {
      gallery.before(panel);
    }

    const currentYear = new Date().getFullYear();

    for (let year = currentYear; year >= 1990; year--) {
      const option = document.createElement("option");

      option.value = String(year);
      option.textContent = String(year);

      $("wlYear").appendChild(option);
    }

    $("wlChoose").onclick = () => {
      if (!busy) $("wlFiles").click();
    };

    $("wlChooseFolder").onclick = () => {
      if (!busy) $("wlFolders").click();
    };

    $("wlQuickPhotos").onclick = () => {
      if (!busy) $("wlQuickPicker").click();
    };

    $("wlQuickFiles").onclick = () => {
      if (!busy) $("wlFiles").click();
    };

    ["wlFiles","wlFolders"].forEach(id => {
      $(id).onchange = event => {
        selectFiles(event.target.files);
        event.target.value = "";
      };
    });

    $("wlQuickPicker").onchange = event => {
      if (busy) return;

      $("wlComplete").checked = false;

      selectFiles(event.target.files);

      event.target.value = "";
    };

    $("wlComplete").onchange = analyze;

    $("wlClear").onclick = () => {
      if (busy) return;

      selectFiles([]);

      $("wlSummary").textContent =
        "Preparado para importar";
    };

    $("wlStop").onclick = () => {
      cancelled = true;

      if (activeXHR) activeXHR.abort();

      status("Deteniendo importación…");
    };

    $("wlAlbum").addEventListener("focus",() => {
      const list = $("wlAlbumList");

      list.replaceChildren();

      try {
        readGallery().albums.forEach(album => {
          const option = document.createElement("option");

          option.value = album.name;

          list.appendChild(option);
        });
      } catch(error) {
        console.warn(error);
      }
    });

    $("wlImport").onclick = importLibrary;

    const observer = new MutationObserver(
      decorateDownloads
    );

    observer.observe(gallery,{
      childList:true
    });

    decorateDownloads();
    analyze();

    console.log(
      "Wanders Library Recovery 25.0 — Ready"
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded",init);
  } else {
    init();
  }

})();
