
/* WANDERS LIBRARY 11.0
   MASS IMPORT & ORIGINALS */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const API = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const STORAGE = "wanders-gallery-pro-v1";
  const FOLDER = "application/vnd.google-apps.folder";

  let files = [];
  let busy = false;
  let cancelled = false;
  let activeXHR = null;

  const status = text => {
    $("wlStatus").textContent = text;
  };

  function progress(n) {
    $("wlProgress").value = n;
    $("wlPercent").textContent = Math.round(n) + "%";
  }

  function escapeQuery(v) {
    return String(v)
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'");
  }

  function check(token) {
    if (cancelled) {
      throw new Error("Importación detenida.");
    }

    if (!token || driveToken !== token) {
      throw new Error("La conexión con Drive cambió.");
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
        q: query,
        fields: "nextPageToken,files(" + fields + ")",
        pageSize: "1000"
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

    if (existing.length) return existing[0].id;

    const response = await request(
      API + "?fields=id,name",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name,
          mimeType: FOLDER,
          parents: [parent]
        })
      },
      token
    );

    return (await response.json()).id;
  }

  function mediaType(file) {

    if (
      file.type.startsWith("image/") ||
      file.type.startsWith("video/")
    ) return file.type;

    const ext = file.name.split(".").pop().toLowerCase();

    return ({
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      heic: "image/heic",
      heif: "image/heif",
      webp: "image/webp",
      tif: "image/tiff",
      tiff: "image/tiff",
      dng: "image/x-adobe-dng",
      cr2: "image/x-canon-cr2",
      cr3: "image/x-canon-cr3",
      mp4: "video/mp4",
      mov: "video/quicktime",
      m4v: "video/x-m4v",
      webm: "video/webm",
      insv: "application/octet-stream",
      insp: "application/octet-stream"
    })[ext] || "";
  }

  function formatSize(bytes) {
    return bytes >= 1024 ** 3
      ? (bytes / 1024 ** 3).toFixed(2) + " GB"
      : (bytes / 1024 ** 2).toFixed(1) + " MB";
  }

  async function checksum(file) {

    // Avoid excessive memory usage on large videos.
    if (file.size > 64 * 1024 * 1024) return null;

    const buffer = await file.arrayBuffer();

    const hash = await crypto.subtle.digest(
      "SHA-256", buffer
    );

    return Array.from(new Uint8Array(hash))
      .map(n => n.toString(16).padStart(2, "0"))
      .join("");
  }

  function readGallery() {
    const data = JSON.parse(
      localStorage.getItem(STORAGE) || "{}"
    );

    return {
      ...data,
      albums: data.albums || [],
      favorites: data.favorites || [],
      tags: data.tags || {}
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
        id: crypto.randomUUID(),
        name,
        files: [],
        created: Date.now()
      };

      data.albums.push(album);
    }

    album.files = [
      ...new Set([...(album.files || []), ...ids])
    ];

    localStorage.setItem(
      STORAGE, JSON.stringify(data)
    );
  }

  function updateSelection() {

    const bytes = files.reduce(
      (sum, file) => sum + file.size, 0
    );

    $("wlFileInfo").textContent = files.length
      ? files.length + " archivos · " + formatSize(bytes)
      : "Ningún archivo seleccionado";

    $("wlImport").disabled = busy || !files.length;
  }

  function selectFiles(incoming) {

    if (busy) return;

    const selected = Array.from(incoming);

    files = selected.filter(
      file => mediaType(file) && file.size > 0
    );

    $("wlErrors").textContent = "";
    progress(0);
    updateSelection();

    status(
      files.length + " archivos compatibles. " +
      (selected.length - files.length) +
      " archivos no compatibles omitidos."
    );
  }

  async function uploadFile(file, folderId, token, onProgress) {

    const type = mediaType(file);

    const response = await request(
      UPLOAD +
      "?uploadType=resumable&fields=id,name,size,sha256Checksum",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Upload-Content-Type": type,
          "X-Upload-Content-Length": String(file.size)
        },
        body: JSON.stringify({
          name: file.name,
          mimeType: type,
          parents: [folderId],
          modifiedTime: new Date(
            file.lastModified
          ).toISOString()
        })
      },
      token
    );

    const session = response.headers.get("Location");

    if (!session) {
      throw new Error("Drive no inició la subida.");
    }

    return new Promise((resolve, reject) => {

      check(token);

      const xhr = new XMLHttpRequest();
      activeXHR = xhr;

      xhr.open("PUT", session);

      xhr.setRequestHeader("Content-Type", type);

      xhr.upload.onprogress = event => {
        if (event.lengthComputable) {
          onProgress(event.loaded / event.total);
        }
      };

      xhr.onload = () => {

        activeXHR = null;

        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error("Subida HTTP " + xhr.status));
          return;
        }

        try {
          check(token);
          resolve(JSON.parse(xhr.responseText));
        } catch (error) {
          reject(error);
        }
      };

      xhr.onerror = () => {
        activeXHR = null;
        reject(new Error("Conexión interrumpida."));
      };

      xhr.onabort = () => {
        activeXHR = null;
        reject(new Error("Importación detenida."));
      };

      xhr.send(file);
    });
  }

  function lockUI(value) {

    busy = value;

    [
      "wlChoose",
      "wlChooseFolder",
      "wlAlbum",
      "wlYear",
      "wlDuplicates",
      "wlClear"
    ].forEach(id => {
      $(id).disabled = value;
    });

    $("wlStop").disabled = !value;

    updateSelection();
  }

  async function importLibrary() {

    if (busy || !files.length) return;

    if (
      typeof driveToken === "undefined" ||
      !driveToken
    ) {
      status("Conecta Google Drive primero.");
      return;
    }

    const token = driveToken;
    const batch = [...files];

    const albumName =
      $("wlAlbum").value.trim() ||
      "Pendientes de clasificar";

    const selectedYear = $("wlYear").value;

    const detectDuplicates = $("wlDuplicates").checked;

    const pending = new Set(batch);
    const completed = [];
    const errors = [];

    let imported = 0;
    let duplicates = 0;
    let unverified = 0;
    let processedBytes = 0;

    const totalBytes = batch.reduce(
      (sum, file) => sum + file.size, 0
    );

    const folderCache = new Map();
    const known = new Map();

    cancelled = false;
    lockUI(true);
    progress(0);

    $("wlErrors").textContent = "";

    try {

      status("Preparando biblioteca…");

      const root = await getFolder(
        "Wanders Studio", "root", token
      );

      const originals = await getFolder(
        "Originales", root, token
      );

      if (detectDuplicates) {

        status("Buscando duplicados en Google Drive…");

        const existing = await listFiles(
          "trashed = false",
          "id,name,size,sha256Checksum",
          token
        );

        existing.forEach(file => {
          if (file.sha256Checksum) {
            known.set(
              file.sha256Checksum.toLowerCase(),
              file.id
            );
          }
        });
      }

      for (let i = 0; i < batch.length; i++) {

        check(token);

        const file = batch[i];

        status(
          (i + 1) + " de " + batch.length +
          " · " + file.name
        );

        try {

          const hash = detectDuplicates
            ? await checksum(file)
            : null;

          check(token);

          if (hash && known.has(hash)) {

            completed.push(known.get(hash));
            duplicates++;

          } else {

            if (detectDuplicates && !hash) {
              unverified++;
            }

            const year = selectedYear === "auto"
              ? String(
                  new Date(file.lastModified).getFullYear()
                )
              : selectedYear;

            const key = year + "|" + albumName;

            if (!folderCache.has(key)) {

              const yearFolder = await getFolder(
                year, originals, token
              );

              const destination = await getFolder(
                albumName, yearFolder, token
              );

              folderCache.set(key, destination);
            }

            const uploaded = await uploadFile(
              file,
              folderCache.get(key),
              token,
              fraction => {
                progress(
                  100 *
                  (processedBytes + file.size * fraction) /
                  Math.max(1, totalBytes)
                );
              }
            );

            if (!uploaded.id) {
              throw new Error("Drive no devolvió el ID.");
            }

            completed.push(uploaded.id);

            const remoteHash = uploaded.sha256Checksum;

            if (remoteHash) {
              known.set(
                remoteHash.toLowerCase(),
                uploaded.id
              );
            }

            imported++;
          }

          pending.delete(file);

        } catch (error) {

          if (cancelled || driveToken !== token) {
            throw error;
          }

          errors.push(file.name + ": " + error.message);
        }

        processedBytes += file.size;

        progress(
          100 * processedBytes / Math.max(1, totalBytes)
        );

        $("wlSummary").textContent =
          imported + " guardados · " +
          duplicates + " duplicados · " +
          errors.length + " errores";
      }

      status("Importación terminada.");

    } catch (error) {

      status(error.message);

    } finally {

      files = Array.from(pending);

      if (driveToken === token) {

        try {

          updateAlbum(albumName, completed);

          if (
            typeof window.wandersRefreshGallery === "function"
          ) {
            window.wandersRefreshGallery();
          }

          if (typeof loadDriveGallery === "function") {
            await loadDriveGallery();
          }

        } catch (error) {
          errors.push(
            "Actualizar galería: " + error.message
          );
        }

      } else {

        errors.push(
          "La cuenta de Drive cambió. Revisa los archivos " +
          "guardados antes de continuar."
        );
      }

      $("wlSummary").textContent =
        imported + " guardados · " +
        duplicates + " duplicados exactos · " +
        files.length + " pendientes";

      if (unverified) {
        errors.push(
          unverified + " archivos grandes se procesaron " +
          "sin comprobación previa de duplicados."
        );
      }

      $("wlErrors").textContent = errors.join("\n");

      cancelled = false;
      activeXHR = null;
      lockUI(false);
    }
  }

  async function downloadOriginal(card, button) {

    if (
      typeof driveToken === "undefined" ||
      !driveToken
    ) {
      alert("Conecta Google Drive primero.");
      return;
    }

    const token = driveToken;
    const id = card.dataset.fileId;

    button.disabled = true;
    button.textContent = "Descargando…";

    try {

      const response = await driveFetch(
        API + "/" + encodeURIComponent(id) + "?fields=name",
        {}
      );

      const metadata = await response.json();

      const blob = await getDriveBlob(id);

      if (driveToken !== token) {
        throw new Error("La cuenta de Drive cambió.");
      }

      downloadBlob(blob, metadata.name);

    } catch (error) {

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
        downloadOriginal(card, button);
      };

      card.appendChild(button);
    });
  }

  function installStyles() {

    const style = document.createElement("style");

    style.textContent = `
      #wlLibrary {
        background: #F4F3EE;
        color: #183B40;
        border: 1px solid #A4C3AD;
        border-radius: 22px;
        padding: 20px;
        margin: 18px 0;
        font-family: inherit;
        box-sizing: border-box;
      }

      #wlLibrary * {
        box-sizing: border-box;
      }

      #wlLibrary h2 {
        font-size: 24px;
        color: #183B40;
        margin: 8px 0;
      }

      #wlLibrary p {
        font-size: 13px;
        line-height: 1.6;
        color: #183B40;
      }

      #wlLibrary .wl-eyebrow {
        font-size: 10px;
        letter-spacing: 2px;
      }

      #wlLibrary .wl-drop {
        border: 1.5px dashed #648C76;
        border-radius: 16px;
        padding: 20px 12px;
        text-align: center;
        margin: 16px 0;
      }

      #wlLibrary .wl-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
      }

      #wlLibrary button,
      .wl-download {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #648C76 !important;
        border-radius: 12px;
        padding: 12px;
        font: inherit;
        cursor: pointer;
      }

      #wlLibrary button:disabled {
        opacity: .45;
        cursor: default;
      }

      #wlLibrary #wlImport {
        background: #183B40 !important;
        color: #F4F3EE !important;
        width: 100%;
        margin: 14px 0 8px;
        font-weight: 600;
      }

      #wlLibrary #wlAlbum,
      #wlLibrary #wlYear {
        width: 100%;
        padding: 13px;
        background: #F4F3EE;
        color: #183B40;
        border: 1px solid #A4C3AD;
        border-radius: 12px;
        font: inherit;
        font-size: 16px;
        margin: 8px 0 14px;
      }

      #wlLibrary label {
        display: block;
        font-size: 13px;
      }

      #wlLibrary input[type="checkbox"] {
        accent-color: #648C76;
      }

      #wlLibrary progress {
        width: 100%;
        height: 12px;
        accent-color: #648C76;
      }

      #wlPercent {
        display: block;
        text-align: right;
        font-size: 12px;
      }

      #wlSummary {
        background: #A4C3AD;
        border-radius: 12px;
        padding: 12px;
        font-size: 13px;
      }

      #wlErrors {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-size: 12px;
      }

      .wl-download {
        font-size: 11px;
        margin: 6px 8px;
      }

      @media(max-width:767px) {
        #wlLibrary {
          padding: 16px;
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
      <span class="wl-eyebrow">
        WANDERS LIBRARY 11.0
      </span>

      <h2>Mi biblioteca</h2>

      <p>
        Todos tus recuerdos en un solo lugar.
        Conserva tus archivos originales.
      </p>

      <div class="wl-drop" id="wlDrop">

        <svg width="38" height="38"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#183B40"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round">
          <path d="M3 7V20H21V7H12L9 4H3Z"/>
          <path d="M12 17V10M9 13L12 10L15 13"/>
        </svg>

        <p>
          Selecciona fotografías, videos
          o una carpeta de tu memoria SD.
        </p>

        <input id="wlFiles"
          type="file"
          multiple hidden
          accept="image/*,video/*,.cr2,.cr3,.dng,.heic,.heif,.insv,.insp">

        <input id="wlFolders"
          type="file"
          webkitdirectory
          multiple hidden>

        <div class="wl-actions">
          <button id="wlChoose">
            Seleccionar archivos
          </button>

          <button id="wlChooseFolder">
            Seleccionar carpeta
          </button>

          <button id="wlClear">
            Limpiar selección
          </button>
        </div>

        <p id="wlFileInfo">
          Ningún archivo seleccionado
        </p>

      </div>

      <label for="wlAlbum">Viaje o álbum</label>

      <input id="wlAlbum"
        list="wlAlbumList"
        placeholder="Ej. Cabo Pulmo">

      <datalist id="wlAlbumList"></datalist>

      <label for="wlYear">Organizar por año</label>

      <select id="wlYear">
        <option value="auto">
          Automático — fecha del archivo
        </option>
      </select>

      <label>
        <input id="wlDuplicates"
          type="checkbox" checked>
        Detectar duplicados exactos
      </label>

      <p>
        Se compara el contenido de archivos de hasta
        64 MB. Los archivos mayores se conservan
        sin omitirlos automáticamente.
      </p>

      <button id="wlImport" disabled>
        Importar a mi biblioteca
      </button>

      <button id="wlStop" disabled>
        Detener importación
      </button>

      <span id="wlPercent">0%</span>

      <progress id="wlProgress"
        max="100" value="0"></progress>

      <p id="wlStatus">
        Selecciona tus recuerdos.
      </p>

      <p id="wlSummary">
        Preparado para importar
      </p>

      <div id="wlErrors"></div>

      <p>
        Conserva tus memorias originales hasta
        verificar el respaldo en Google Drive.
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
      $("wlFiles").click();
    };

    $("wlChooseFolder").onclick = () => {
      $("wlFolders").click();
    };

    ["wlFiles", "wlFolders"].forEach(id => {

      $(id).onchange = event => {
        selectFiles(event.target.files);
        event.target.value = "";
      };
    });

    $("wlClear").onclick = () => {
      selectFiles([]);
      $("wlSummary").textContent = "Preparado para importar";
    };

    $("wlStop").onclick = () => {

      cancelled = true;

      if (activeXHR) activeXHR.abort();

      status("Deteniendo importación…");
    };

    $("wlDrop").ondragover = event => {
      event.preventDefault();
    };

    $("wlDrop").ondrop = event => {
      event.preventDefault();
      if (!busy) {
        selectFiles(event.dataTransfer.files);
      }
    };

    $("wlAlbum").addEventListener("focus", () => {

      const list = $("wlAlbumList");
      list.replaceChildren();

      try {

        readGallery().albums.forEach(album => {

          const option = document.createElement("option");

          option.value = album.name;
          list.appendChild(option);
        });

      } catch (_) {}
    });

    $("wlImport").onclick = importLibrary;

    const observer = new MutationObserver(
      decorateDownloads
    );

    observer.observe(gallery, {
      childList: true
    });

    decorateDownloads();

    console.log("Wanders Library 11.0 — Ready");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
