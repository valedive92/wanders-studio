
/* WANDERS STUDIO 10.0
   SMART GALLERY — LIBRARY EDITION */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const API = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const STORAGE = "wanders-gallery-pro-v1";
  const FOLDER = "application/vnd.google-apps.folder";

  let busy = false;
  let files = [];

  function status(message) {
    $("wlStatus").textContent = message;
  }

  function progress(value) {
    $("wlProgress").value = value;
    $("wlPercent").textContent = Math.round(value) + "%";
  }

  function escapeQuery(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'");
  }

  function checkSession(token) {
    if (!token || driveToken !== token) {
      throw new Error("La conexión con Drive cambió.");
    }
  }

  async function request(url, options, token) {
    checkSession(token);
    const response = await driveFetch(url, options);
    checkSession(token);
    return response;
  }

  async function listFiles(query, fields, token) {
    let result = [];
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
        API + "?" + params,
        {},
        token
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
      query,
      "id,name",
      token
    );

    if (existing.length) {
      return existing[0].id;
    }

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

    const folder = await response.json();

    return folder.id;
  }

  function mediaType(file) {

    if (
      file.type.startsWith("image/") ||
      file.type.startsWith("video/")
    ) {
      return file.type;
    }

    const extension =
      file.name.split(".").pop().toLowerCase();

    const types = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      heic: "image/heic",
      heif: "image/heif",
      webp: "image/webp",
      dng: "image/x-adobe-dng",
      cr3: "image/x-canon-cr3",
      mp4: "video/mp4",
      mov: "video/quicktime",
      m4v: "video/x-m4v",
      webm: "video/webm"
    };

    return types[extension] || "";
  }

  async function uploadFile(file, folderId, token, onProgress) {

    const type = mediaType(file);

    if (!type) {
      throw new Error("Formato no reconocido.");
    }

    const response = await request(
      UPLOAD + "?uploadType=resumable&fields=id,name,size",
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
          parents: [folderId]
        })
      },
      token
    );

    const session = response.headers.get("Location");

    if (!session) {
      throw new Error("Drive no inició la sesión de subida.");
    }

    return new Promise((resolve, reject) => {

      checkSession(token);

      const xhr = new XMLHttpRequest();

      xhr.open("PUT", session);

      xhr.setRequestHeader(
        "Content-Type",
        type
      );

      xhr.upload.onprogress = event => {

        if (event.lengthComputable) {
          onProgress(event.loaded / event.total);
        }

      };

      xhr.onload = () => {

        if (driveToken !== token) {
          reject(new Error("La sesión de Drive cambió."));
          return;
        }

        if (xhr.status >= 200 && xhr.status < 300) {

          try {
            resolve(JSON.parse(xhr.responseText));
          } catch (_) {
            reject(new Error("No se recibió el ID del archivo."));
          }

        } else {

          reject(
            new Error("Error de subida: HTTP " + xhr.status)
          );

        }
      };

      xhr.onerror = () => {
        reject(new Error("Se interrumpió la conexión."));
      };

      xhr.onabort = () => {
        reject(new Error("Importación cancelada."));
      };

      xhr.send(file);

    });
  }

  function readGallery() {

    const data = JSON.parse(
      localStorage.getItem(STORAGE) || "{}"
    );

    return {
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
      ...new Set([...album.files, ...ids])
    ];

    localStorage.setItem(
      STORAGE,
      JSON.stringify(data)
    );

    if (
      typeof window.wandersRefreshGallery === "function"
    ) {
      window.wandersRefreshGallery();
    }
  }

  function formatSize(bytes) {

    if (bytes >= 1024 ** 3) {
      return (bytes / 1024 ** 3).toFixed(2) + " GB";
    }

    return (bytes / 1024 ** 2).toFixed(1) + " MB";
  }

  function updateSelection() {

    const total = files.reduce(
      (sum, file) => sum + file.size,
      0
    );

    $("wlFileInfo").textContent = files.length
      ? files.length + " archivos · " + formatSize(total)
      : "Ningún archivo seleccionado";

    $("wlImport").disabled = busy || !files.length;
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

    const albumName = $("wlAlbum").value.trim();

    if (!albumName) {
      status("Escribe el nombre del viaje o álbum.");
      $("wlAlbum").focus();
      return;
    }

    const token = driveToken;
    const batch = [...files];

    const ids = [];
    const failed = [];

    let imported = 0;
    let duplicates = 0;
    let processedBytes = 0;

    const totalBytes = batch.reduce(
      (sum, file) => sum + file.size,
      0
    );

    busy = true;

    $("wlChoose").disabled = true;
    $("wlImport").disabled = true;
    $("wlAlbum").disabled = true;
    $("wlDuplicates").disabled = true;

    progress(0);

    try {

      status("Preparando carpetas en Google Drive…");

      const root = await getFolder(
        "Wanders Studio",
        "root",
        token
      );

      const originals = await getFolder(
        "Originales",
        root,
        token
      );

      const destination = await getFolder(
        albumName,
        originals,
        token
      );

      const existing = await listFiles(
        "trashed = false and '" +
          escapeQuery(destination) +
          "' in parents",
        "id,name,size",
        token
      );

      const known = new Map();

      existing.forEach(file => {

        known.set(
          file.name + "|" + file.size,
          file.id
        );

      });

      for (let i = 0; i < batch.length; i++) {

        checkSession(token);

        const file = batch[i];

        const key = file.name + "|" + file.size;

        status(
          (i + 1) + " de " + batch.length +
          " · " + file.name
        );

        try {

          if (
            $("wlDuplicates").checked &&
            known.has(key)
          ) {

            duplicates++;
            ids.push(known.get(key));

          } else {

            const uploaded = await uploadFile(
              file,
              destination,
              token,
              fraction => {

                progress(
                  100 *
                  (processedBytes + file.size * fraction) /
                  Math.max(1, totalBytes)
                );

              }
            );

            ids.push(uploaded.id);

            known.set(key, uploaded.id);

            imported++;
          }

        } catch (error) {

          failed.push({
            file,
            message: error.message
          });

        }

        processedBytes += file.size;

        progress(
          100 * processedBytes /
          Math.max(1, totalBytes)
        );
      }

      checkSession(token);

      updateAlbum(albumName, ids);

      if (typeof loadDriveGallery === "function") {
        await loadDriveGallery();
      }

      files = failed.map(item => item.file);

      progress(100);

      status(
        imported + " importados · " +
        duplicates + " posibles duplicados omitidos · " +
        failed.length + " errores."
      );

      $("wlErrors").textContent = failed
        .map(item => item.file.name + ": " + item.message)
        .join("\n");

    } catch (error) {

      status("Importación interrumpida: " + error.message);

    } finally {

      busy = false;

      $("wlChoose").disabled = false;
      $("wlAlbum").disabled = false;
      $("wlDuplicates").disabled = false;

      updateSelection();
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

      const response = await request(
        API + "/" + encodeURIComponent(id) + "?fields=name",
        {},
        token
      );

      const metadata = await response.json();

      const blob = await getDriveBlob(id);

      checkSession(token);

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

    [...gallery.children].forEach(card => {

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
        color: #183B40;
        font-size: 23px;
        margin: 6px 0;
      }

      #wlLibrary p {
        color: #183B40;
        font-size: 13px;
        line-height: 1.5;
      }

      #wlLibrary .wl-eyebrow {
        font-size: 10px;
        letter-spacing: 2px;
        color: #183B40;
      }

      #wlLibrary .wl-drop {
        border: 1.5px dashed #648C76;
        border-radius: 16px;
        padding: 22px 12px;
        text-align: center;
        margin: 16px 0;
      }

      #wlLibrary button,
      .wl-download {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #648C76 !important;
        border-radius: 12px;
        padding: 12px;
        font-family: inherit;
        cursor: pointer;
      }

      #wlLibrary button:disabled {
        opacity: .5;
        cursor: default;
      }

      #wlLibrary #wlImport {
        background: #183B40 !important;
        color: #F4F3EE !important;
        width: 100%;
        margin-top: 12px;
        font-weight: 600;
      }

      #wlLibrary #wlAlbum {
        width: 100%;
        background: #F4F3EE;
        color: #183B40;
        border: 1px solid #A4C3AD;
        border-radius: 12px;
        padding: 13px;
        font: inherit;
        font-size: 16px;
        margin: 8px 0 14px;
      }

      #wlLibrary label {
        display: block;
        font-size: 13px;
        color: #183B40;
      }

      #wlLibrary input[type="checkbox"] {
        accent-color: #648C76;
      }

      #wlLibrary progress {
        width: 100%;
        height: 10px;
        accent-color: #648C76;
      }

      #wlLibrary #wlPercent {
        display: block;
        text-align: right;
        font-size: 12px;
        margin-top: 10px;
      }

      #wlErrors {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-size: 12px;
      }

      .wl-download {
        font-size: 11px;
        margin: 6px 8px 8px;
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
        WANDERS LIBRARY 10.0
      </span>

      <h2>Importar recuerdos</h2>

      <p>
        Guarda tus aventuras en calidad original.
      </p>

      <div class="wl-drop">

        <svg width="38" height="38"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#183B40"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round">

          <path d="M12 16V4"/>
          <path d="m7 9 5-5 5 5"/>
          <path d="M4 15v5h16v-5"/>

        </svg>

        <p>Fotografías y videos</p>

        <input id="wlFiles"
          type="file"
          multiple
          accept="image/*,video/*,.cr3,.dng,.heic,.heif,.mov"
          hidden>

        <button id="wlChoose">
          Seleccionar archivos
        </button>

        <p id="wlFileInfo">
          Ningún archivo seleccionado
        </p>

      </div>

      <label for="wlAlbum">
        Álbum de destino
      </label>

      <input id="wlAlbum"
        list="wlAlbumList"
        placeholder="Ej. Cozumel 2026">

      <datalist id="wlAlbumList"></datalist>

      <label>
        <input id="wlDuplicates"
          type="checkbox" checked>
        Omitir posibles duplicados
      </label>

      <p>
        Los archivos originales no se comprimen
        ni se modifican.
      </p>

      <button id="wlImport" disabled>
        Importar a mi biblioteca
      </button>

      <span id="wlPercent">0%</span>

      <progress id="wlProgress"
        max="100" value="0">
      </progress>

      <p id="wlStatus">
        Selecciona los archivos de tu aventura.
      </p>

      <div id="wlErrors"></div>
    `;

    const studio = $("sgStudio");

    if (studio) {
      studio.before(panel);
    } else {
      gallery.before(panel);
    }

    $("wlChoose").onclick = () => {
      $("wlFiles").click();
    };

    $("wlFiles").onchange = event => {

      files = [...event.target.files].filter(
        file => mediaType(file) && file.size > 0
      );

      event.target.value = "";

      $("wlErrors").textContent = "";

      progress(0);

      updateSelection();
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

    console.log(
      "Wanders Smart Gallery 10.0 — Ready"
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
