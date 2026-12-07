
/* WANDERS LIBRARY 12.0
   SMART IMPORT — CAMERA MEMORY EDITION */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const API =
    "https://www.googleapis.com/drive/v3/files";

  const UPLOAD =
    "https://www.googleapis.com/upload/drive/v3/files";

  const STORAGE = "wanders-gallery-pro-v1";
  const FOLDER = "application/vnd.google-apps.folder";

  let files = [];
  let busy = false;
  let cancelled = false;
  let activeXHR = null;

  const status = text => {
    $("wlStatus").textContent = text;
  };

  function progress(value) {
    $("wlProgress").value = value;
    $("wlPercent").textContent =
      Math.round(value) + "%";
  }

  function extension(file) {
    return file.name.split(".").pop().toLowerCase();
  }

  function classify(file) {

    const ext = extension(file);

    if (["lrv","thm","wav","srt","lrf",
         "xmp","xml","aae","gyro","gpx"]
        .includes(ext)) return "aux";

    if (["cr2","cr3","dng","arw","nef",
         "raf","rw2","orf"].includes(ext))
      return "raw";

    if (["insv","insp"].includes(ext))
      return "insta";

    if (["jpg","jpeg","png","heic","heif",
         "webp","tif","tiff","bmp"].includes(ext))
      return "photo";

    if (["mp4","mov","m4v","webm","avi",
         "mts","m2ts","mkv"].includes(ext))
      return "video";

    if (file.type.startsWith("image/"))
      return "photo";

    if (file.type.startsWith("video/"))
      return "video";

    return "other";
  }

  function mediaType(file) {

    const ext = extension(file);

    const types = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      heic: "image/heic",
      heif: "image/heif",
      webp: "image/webp",
      tif: "image/tiff",
      tiff: "image/tiff",
      mp4: "video/mp4",
      mov: "video/quicktime",
      m4v: "video/x-m4v",
      webm: "video/webm",
      wav: "audio/wav"
    };

    const category = classify(file);

    if (["aux","raw","insta","other"]
        .includes(category)) {

      return ext === "wav"
        ? "audio/wav"
        : "application/octet-stream";
    }

    return types[ext] ||
      file.type ||
      "application/octet-stream";
  }

  function formatSize(bytes) {

    if (bytes >= 1024 ** 3)
      return (bytes / 1024 ** 3).toFixed(2) + " GB";

    return (bytes / 1024 ** 2).toFixed(1) + " MB";
  }

  function escapeQuery(value) {

    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'");
  }

  function check(token) {

    if (cancelled)
      throw new Error("Importación detenida.");

    if (!token || driveToken !== token)
      throw new Error("La conexión con Drive cambió.");
  }

  async function request(url, options, token) {

    check(token);

    const response = await driveFetch(url, options);

    check(token);

    if (!response.ok)
      throw new Error("Drive HTTP " + response.status);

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

      if (pageToken)
        params.set("pageToken", pageToken);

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

    if (existing.length)
      return existing[0].id;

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

    if (!folder.id)
      throw new Error("No se pudo crear la carpeta.");

    return folder.id;
  }

  async function checksum(file) {

    if (file.size > 64 * 1024 * 1024)
      return null;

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
      photo: 0,
      video: 0,
      raw: 0,
      insta: 0,
      aux: 0,
      other: 0
    };

    files.forEach(file => {
      counts[classify(file)]++;
    });

    const selected = selectedFiles();

    const bytes = selected.reduce(
      (sum, file) => sum + file.size, 0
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

  async function uploadFile(
    file, folderId, token, onProgress
  ) {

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

    if (!session)
      throw new Error("Drive no inició la subida.");

    return new Promise((resolve, reject) => {

      check(token);

      const xhr = new XMLHttpRequest();

      activeXHR = xhr;

      xhr.open("PUT", session);

      xhr.setRequestHeader("Content-Type", type);

      xhr.upload.onprogress = event => {

        if (event.lengthComputable)
          onProgress(event.loaded / event.total);
      };

      xhr.onload = () => {

        activeXHR = null;

        if (xhr.status < 200 || xhr.status >= 300) {

          reject(
            new Error("Subida HTTP " + xhr.status)
          );

          return;
        }

        try {

          check(token);

          const uploaded = JSON.parse(xhr.responseText);

          if (!uploaded.id)
            throw new Error("Drive no devolvió el ID.");

          if (String(uploaded.size) !== String(file.size))
            throw new Error("Tamaño de respaldo no verificado.");

          resolve(uploaded);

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
      "wlCamera",
      "wlMemory",
      "wlComplete",
      "wlDuplicates",
      "wlClear"
    ].forEach(id => {
      $(id).disabled = value;
    });

    $("wlStop").disabled = !value;

    analyze();
  }

// ==========================================
// WANDERS — EXISTING MEMORY SELECTOR 24.0
// ==========================================

let existingMemory24 = null;

function installMemorySelector24() {

  if ($("wlExistingMemory24")) return;

  const panel = document.createElement("div");

  panel.id = "wlExistingMemory24";

  panel.style.cssText = `
    background:#A4C3AD;
    border:1px solid #648C76;
    border-radius:16px;
    padding:16px;
    margin:16px 0;
    color:#183B40;
  `;

  panel.innerHTML = `

    <strong>Destino de importación</strong>

    <button type="button" id="wlFindMemory24"
      style="width:100%;margin:12px 0">

      📁 Agregar a una memoria existente

    </button>

    <select id="wlMemoryList24" hidden>
      <option value="">Seleccionar memoria</option>
    </select>

    <p id="wlMemoryDestination24">
      Crear nueva memoria
    </p>

    <button type="button" id="wlNewMemory24">
      + Crear nueva memoria
    </button>

  `;

  $("wlLibrary").prepend(panel);

panel.style.display = "block";
panel.style.width = "100%";
panel.style.boxSizing = "border-box";
panel.hidden = false;

  const select = $("wlMemoryList24");

  let memories = [];
  let accountToken = null;
  let loading = false;

  function resetDestination() {

    existingMemory24 = null;

    $("wlMemoryDestination24").textContent =
      "Crear nueva memoria";

    select.value = "";

  }

  $("wlFindMemory24").onclick = async () => {

    if (busy || loading) return;

    if (!driveToken) {
      status("Conecta Google Drive primero.");
      return;
    }

    loading = true;
    accountToken = driveToken;

    const button = $("wlFindMemory24");

    button.disabled = true;

    button.textContent = "Buscando memorias…";

    resetDestination();

    memories = [];

    select.hidden = true;

    try {

      
      // WANDERS — FAST FOLDER DISCOVERY 24.1

      const allFolders = await listFiles(
        "trashed = false and mimeType = '" +
        FOLDER + "'",
        "id,name,parents",
        accountToken
      );

      const folderMap = new Map(
        allFolders.map(folder =>
          [folder.id, folder]
        )
      );

      function folderPath(folder) {

        const path = [];
        const visited = new Set();

        let current = folder;

        while (
          current &&
          !visited.has(current.id)
        ) {

          visited.add(current.id);
          path.unshift(current.name);

          current = folderMap.get(
            current.parents?.[0]
          );

        }

        return path;

      }

      memories = [];

      for (const folder of allFolders) {

        const path = folderPath(folder);

        const rootIndex = path.findIndex(
          name =>
            name.toLowerCase().trim() ===
            "wanders studio"
        );

        if (rootIndex === -1) continue;

        const relative = path.slice(
          rootIndex + 1
        );

        const originalIndex =
          relative.findIndex(name =>
            name.toLowerCase().trim() ===
            "originales"
          );

        if (originalIndex === -1) continue;

        const parts = relative.slice(
          originalIndex + 1
        );

        if (parts.length < 2) continue;

        const hasYear =
          /^\d{4}$/.test(parts[0]);

        memories.push({

          id: folder.id,

          year: hasYear
            ? parts[0]
            : $("wlYear").value,

          trip: parts[hasYear ? 1 : 0]
            || folder.name,

          camera: parts[hasYear ? 2 : 1]
            || "Otra",

          memory: folder.name,

          fullPath: relative.join(" / ")

        });

      }

      if (!memories.length) {

        throw new Error(
          "No se encontraron carpetas dentro de " +
          "Wanders Studio / Originales. " +
          "Comprueba la cuenta de Google Drive."
        );

      }



        if (driveToken !== accountToken) {
          throw new Error("La conexión cambió.");
        }

        return listFiles(
          "trashed = false and mimeType = '" +
          FOLDER + "' and '" +
          escapeQuery(parent) + "' in parents",
          "id,name",
          accountToken
        );

      }

      const roots = (await folders("root"))
        .filter(item =>
          item.name === "Wanders Studio"
        );

      for (const root of roots) {

        const originals = (await folders(root.id))
          .filter(item =>
            item.name === "Originales"
          );

        for (const original of originals) {

          for (const year of await folders(original.id)) {

            for (const trip of await folders(year.id)) {

              for (const camera of await folders(trip.id)) {

                for (const memory of await folders(camera.id)) {

                  memories.push({

                    id: memory.id,

                    year: year.name,

                    trip: trip.name,

                    camera: camera.name,

                    memory: memory.name

                  });

                }

              }

            }

          }

        }

      }

      if (driveToken !== accountToken) {
        throw new Error("La conexión cambió.");
      }

      select.replaceChildren(
        new Option("Seleccionar memoria", "")
      );

      memories.sort((a,b) =>
        a.trip.localeCompare(b.trip)
      );

      memories.forEach((memory,index) => {

        select.appendChild(new Option(

          memory.fullPath,

          String(index)

        ));

      });

      select.hidden = false;

      status(
        memories.length +
        " memorias disponibles."
      );

    } catch (error) {

      resetDestination();

      status(error.message);

    } finally {

      loading = false;

      button.disabled = false;

      button.textContent =
        "📁 Agregar a una memoria existente";

    }

  };

  select.onchange = () => {

    if (busy) return;

    if (
      select.value === "" ||
      driveToken !== accountToken
    ) {

      resetDestination();

      return;

    }

    const memory =
      memories[Number(select.value)];

    if (!memory) return;

    function setValue(id, value) {

      const field = $(id);

      if (field.tagName === "SELECT") {

        const exists =
          Array.from(field.options).some(
            option => option.value === value
          );

        if (!exists) {

          field.appendChild(
            new Option(value,value)
          );

        }

      }

      field.value = value;

    }

    setValue("wlAlbum", memory.trip);

    setValue("wlYear", memory.year);

    setValue("wlCamera", memory.camera);

    setValue("wlMemory", memory.memory);

    $("wlDuplicates").checked = true;

    existingMemory24 = {
      ...memory,
      token: accountToken
    };

    $("wlMemoryDestination24").textContent =
      "✓ Guardar en: " +
      memory.trip + " / " +
      memory.camera + " / " +
      memory.memory;

    status(
      "Memoria seleccionada. Agrega tus archivos."
    );

  };

  $("wlNewMemory24").onclick = () => {

    if (busy || loading) return;

    resetDestination();

    $("wlAlbum").value = "";

    $("wlMemory").value = "";

    select.hidden = true;

    $("wlAlbum").focus();

  };

  ["wlAlbum","wlYear","wlCamera","wlMemory"]
    .forEach(id => {

      $(id).addEventListener(
        "input", resetDestination
      );

      $(id).addEventListener(
        "change", resetDestination
      );

    });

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

    const albumName = $("wlAlbum").value.trim();

    const memoryName = $("wlMemory").value.trim();

    if (!albumName || !memoryName) {

      status("Escribe el viaje y el nombre de la memoria.");
      return;
    }

    const token = driveToken;

    const year = $("wlYear").value;

    const camera = $("wlCamera").value;

    const detect = $("wlDuplicates").checked;

    const pending = new Set(batch);

    const galleryIds = [];

    const errors = [];

    const folderCache = new Map();

    const duplicateCache = new Map();

    let imported = 0;
    let duplicates = 0;
    let unchecked = 0;
    let processedBytes = 0;

    const totalBytes = batch.reduce(
      (sum, file) => sum + file.size, 0
    );

    cancelled = false;

    lockUI(true);

    progress(0);

    $("wlErrors").textContent = "";

    try {

      status("Preparando respaldo en Google Drive…");

   
      let memoryFolder;

      if (existingMemory24) {

        if (existingMemory24.token !== token) {

          throw new Error(
            "Reconecta Drive y selecciona nuevamente la memoria."
          );

        }

        const response = await request(

          API + "/" +
          encodeURIComponent(existingMemory24.id) +
          "?fields=id,name,trashed,mimeType",

          {},

          token

        );

        const target = await response.json();

        if (
          target.trashed ||
          target.mimeType !== FOLDER
        ) {

          throw new Error(
            "La memoria seleccionada ya no está disponible."
          );

        }

        memoryFolder = target.id;

      } else {

        const root = await getFolder(
          "Wanders Studio", "root", token
        );

        const originals = await getFolder(
          "Originales", root, token
        );

        const yearFolder = await getFolder(
          year, originals, token
        );

        const tripFolder = await getFolder(
          albumName, yearFolder, token
        );

        const cameraFolder = await getFolder(
          camera, tripFolder, token
        );

        memoryFolder = await getFolder(
          memoryName, cameraFolder, token
        );

      }


      async function destination(file) {

        let parent = memoryFolder;

        for (const part of relativeFolders(file)) {

          const key = parent + "|" + part;

          if (!folderCache.has(key)) {

            folderCache.set(
              key,
              await getFolder(part, parent, token)
            );
          }

          parent = folderCache.get(key);
        }

        return parent;
      }

      async function knownFiles(folderId) {

        if (!duplicateCache.has(folderId)) {

          const existing = await listFiles(
            "trashed = false and '" +
            escapeQuery(folderId) + "' in parents",
            "id,name,size,sha256Checksum",
            token
          );

          const known = new Map();

          existing.forEach(item => {

            if (item.sha256Checksum) {

              known.set(
                item.name + "|" +
                item.sha256Checksum.toLowerCase(),
                item.id
              );
            }
          });

          duplicateCache.set(folderId, known);
        }

        return duplicateCache.get(folderId);
      }

      for (let i = 0; i < batch.length; i++) {

        check(token);

        const file = batch[i];

        const category = classify(file);

        status(
          (i + 1) + " de " + batch.length +
          " · " + file.name
        );

        try {

      const folderId = await destination(file);
turbo15FolderForFile = folderId;

          let hash = null;
          let known = null;

          if (detect) {

            
const candidateIndex = await unified17Index(token);

const candidateKey = JSON.stringify([
  file.name,
  String(file.size)
]);

const candidates =
  candidateIndex.get(candidateKey) || [];

hash = candidates.length
  ? await turbo15Hash(file)
  : null;

const previous = await unified17Find(
  file, hash, token
);

if (previous) {

  duplicates++;

  if (["photo","video"].includes(category)) {
    galleryIds.push(previous.id);
  }

  pending.delete(file);

  processedBytes += file.size;

  progress(
    100 * processedBytes /
    Math.max(1, totalBytes)
  );

  $("wlSummary").textContent =
    imported + " respaldados · " +
    duplicates + " duplicados omitidos · " +
    pending.size + " pendientes";

  continue;
}


            check(token);

            if (hash) {

              known = await knownFiles(folderId);

            } else {

              unchecked++;
            }
          }

          const key = file.name + "|" + hash;

          let id;

          if (hash && known && known.has(key)) {

            id = known.get(key);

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
                  Math.max(1, totalBytes)
                );
              }
            );

            id = uploaded.id;

            if (
              hash &&
              uploaded.sha256Checksum &&
              uploaded.sha256Checksum.toLowerCase() !== hash
            ) {

              throw new Error(
                "La comprobación de integridad no coincide."
              );
            }

            if (known && uploaded.sha256Checksum) {

              known.set(
                file.name + "|" +
                uploaded.sha256Checksum.toLowerCase(),
                id
              );
            }

            imported++;
          }

          if (["photo","video"].includes(category)) {

            galleryIds.push(id);
          }

          pending.delete(file);

        } catch (error) {

          if (cancelled || driveToken !== token)
            throw error;

          errors.push(file.name + ": " + error.message);

          if (/HTTP (401|403|429)/.test(error.message))
            throw error;
        }

        processedBytes += file.size;

        progress(
          100 * processedBytes / Math.max(1, totalBytes)
        );

        $("wlSummary").textContent =
          imported + " respaldados · " +
          duplicates + " duplicados omitidos · " +
          pending.size + " pendientes";
      }

      status(
        pending.size
          ? "Importación terminada con archivos pendientes."
          : "Respaldo terminado. Verifica los originales."
      );

    } catch (error) {

      status(error.message);

    } finally {

      files = Array.from(pending);

      if (driveToken === token) {

        try {

          updateAlbum(albumName, galleryIds);

          if (
            typeof window.wandersRefreshGallery === "function"
          ) {

            window.wandersRefreshGallery();
          }

    if (
  pending.size === 0 &&
  typeof loadDriveGallery === "function"
) {

  await loadDriveGallery();

}

        } catch (error) {

          errors.push(
            "Actualizar galería: " + error.message
          );
        }

      } else {

        errors.push(
          "La cuenta cambió. Verifica los archivos en Drive."
        );
      }

      if (unchecked) {

        errors.push(
          unchecked +
          " archivos grandes sin detección previa de duplicados."
        );
      }

      $("wlSummary").textContent =
        imported + " respaldados · " +
        duplicates + " duplicados exactos · " +
        files.length + " pendientes";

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

      if (driveToken !== token)
        throw new Error("La cuenta de Drive cambió.");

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

      .wl-download {
        font-size:11px;
        margin:6px 8px 8px;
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
      <span class="wl-eyebrow">
        WANDERS LIBRARY 12.0
      </span>

      <h2>Smart Import</h2>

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

        <p>
          Canon · GoPro · Insta360 · DJI
        </p>

        <input id="wlFiles"
          type="file" multiple hidden>

        <input id="wlFolders"
          type="file" webkitdirectory multiple hidden>

        <div class="wl-actions">

          <button id="wlChooseFolder">
            Importar memoria SD
          </button>

          <button id="wlChoose">
            Seleccionar archivos
          </button>

          <button id="wlClear">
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
installMemorySelector24();
    $("wlChoose").onclick = () => {
      $("wlFiles").click();
    };

    $("wlChooseFolder").onclick = () => {
      $("wlFolders").click();
    };

    ["wlFiles","wlFolders"].forEach(id => {

      $(id).onchange = event => {

        selectFiles(event.target.files);

        event.target.value = "";
      };
    });

    $("wlComplete").onchange = analyze;

    $("wlClear").onclick = () => {

      selectFiles([]);

      $("wlSummary").textContent =
        "Preparado para importar";
    };

    $("wlStop").onclick = () => {

      cancelled = true;

      if (activeXHR) activeXHR.abort();

      status("Deteniendo importación…");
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

    analyze();

    console.log(
      "Wanders Library 12.0 — Smart Import Ready"
    );
  }


// ==========================================
// WANDERS LIBRARY 15.0
// TURBO IMPORT ENGINE
// ==========================================

const TURBO_CHUNK = 16 * 1024 * 1024;
const TURBO_RETRIES = 4;

const turboWait = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

let turboHashModule = null;

// HASH INCREMENTAL PARA ARCHIVOS GRANDES

checksum = async function(file) {

  if (cancelled) {
    throw new Error("Importación detenida.");
  }

  if (file.size <= 64 * 1024 * 1024) {

    const buffer = await file.arrayBuffer();

    const hash = await crypto.subtle.digest(
      "SHA-256", buffer
    );

    return Array.from(new Uint8Array(hash))
      .map(n => n.toString(16).padStart(2, "0"))
      .join("");
  }

  if (!turboHashModule) {

    turboHashModule = await import(
      "https://cdn.jsdelivr.net/npm/hash-wasm@4.12.0/+esm"
    );
  }

  const hasher =
    await turboHashModule.createSHA256();

  hasher.init();

  for (
    let offset = 0;
    offset < file.size;
    offset += TURBO_CHUNK
  ) {

    if (cancelled) {
      throw new Error("Importación detenida.");
    }

    const chunk = file.slice(
      offset,
      Math.min(offset + TURBO_CHUNK, file.size)
    );

    hasher.update(
      new Uint8Array(await chunk.arrayBuffer())
    );

    status(
      "Verificando duplicados · " +
      file.name + " · " +
      Math.round(
        Math.min(offset + TURBO_CHUNK, file.size)
        / file.size * 100
      ) + "%"
    );
  }

  return hasher.digest("hex");
};

// TRANSFERENCIA POR BLOQUES

function turboPut(
  session, body, range, type, onProgress
) {

  return new Promise((resolve, reject) => {

    const xhr = new XMLHttpRequest();

    activeXHR = xhr;

    xhr.open("PUT", session);

    xhr.timeout = 180000;

    xhr.setRequestHeader(
      "Content-Type", type
    );

    xhr.setRequestHeader(
      "Content-Range", range
    );

    xhr.upload.onprogress = event => {

      if (event.lengthComputable && onProgress) {
        onProgress(event.loaded);
      }
    };

    xhr.onload = () => {

      activeXHR = null;

      resolve({
        status: xhr.status,
        range: xhr.getResponseHeader("Range"),
        body: xhr.responseText
      });
    };

    xhr.onerror = xhr.ontimeout = () => {

      activeXHR = null;

      reject(
        new Error("Conexión interrumpida.")
      );
    };

    xhr.onabort = () => {

      activeXHR = null;

      reject(
        new Error("Importación detenida.")
      );
    };

    xhr.send(body);
  });
}

function turboOffset(range) {

  const match = /bytes=0-(\d+)/i.exec(
    range || ""
  );

  return match ? Number(match[1]) + 1 : 0;
}

function turboVerify(result, file) {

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

// NUEVO MOTOR DE IMPORTACIÓN

uploadFile = async function(
  file, folderId, token, onProgress
) {

  check(token);

  const type = mediaType(file);

  const response = await request(
    UPLOAD +
    "?uploadType=resumable" +
    "&fields=id,name,size,sha256Checksum",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Upload-Content-Type": type,
        "X-Upload-Content-Length":
          String(file.size)
      },
      body: JSON.stringify({
        name: file.name,
        mimeType: type,
        parents: [folderId],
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

  if (file.size === 0) {

    const result = await turboPut(
      session,
      file,
      "bytes */0",
      type
    );

    if (result.status >= 200 &&
        result.status < 300) {

      return turboVerify(result, file);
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
      offset + TURBO_CHUNK,
      file.size
    );

    const chunk = file.slice(
      offset, end, type
    );

    try {

      const result = await turboPut(
        session,
        chunk,
        "bytes " + offset + "-" +
        (end - 1) + "/" + file.size,
        type,
        loaded => {

          const fraction =
            (offset + loaded) / file.size;

          onProgress(
            Math.min(1, fraction)
          );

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

        return turboVerify(result, file);
      }

      if (result.status === 308) {

        const next = turboOffset(result.range);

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

    } catch (error) {

      check(token);

      if (
        /HTTP (400|401|403|404|410)/.test(
          error.message
        )
      ) {
        throw error;
      }

      retries++;

      if (retries > TURBO_RETRIES) {
        throw error;
      }

      status(
        "Recuperando conexión · Intento " +
        retries + " de " + TURBO_RETRIES
      );

      await turboWait(
        Math.min(30000, 1500 * 2 ** retries)
      );

      check(token);

      let recovered;

      try {

        recovered = await turboPut(
          session,
          null,
          "bytes */" + file.size,
          type
        );

      } catch (recoveryError) {

        if (cancelled) throw recoveryError;

        continue;
      }

      if (
        recovered.status >= 200 &&
        recovered.status < 300
      ) {

        onProgress(1);

        return turboVerify(recovered, file);
      }

      if (recovered.status === 308) {

        offset = turboOffset(recovered.range);

        onProgress(offset / file.size);

        continue;
      }

      if (
        [401,403,404,410].includes(
          recovered.status
        )
      ) {

        throw new Error(
          "Subida HTTP " + recovered.status
        );
      }
    }
  }

  throw new Error(
    "Respaldo pendiente de confirmación."
  );
};

// ACTUALIZAR IDENTIDAD DEL IMPORTADOR

const turboOriginalInit = init;

init = function() {

  turboOriginalInit();

  const panel = $("wlLibrary");

  if (!panel) return;

  const eyebrow =
    panel.querySelector(".wl-eyebrow");

  if (eyebrow) {

    eyebrow.textContent =
      "WANDERS LIBRARY 15.0";
  }

  const heading = panel.querySelector("h2");

  if (heading) {

    heading.textContent = "Turbo Import";
  }

  console.log(
    "Wanders Library 15.0 — Turbo Engine Ready"
  );
};


// ==========================================
// WANDERS LIBRARY 15.1
// TURBO SPEED
// ==========================================

const turbo15List = listFiles;
const turbo15Folder = getFolder;
const turbo15Hash = checksum;
const turbo15Upload = uploadFile;
const turbo15Init = init;
const turbo15Progress = progress;

const turbo15Folders = new Map();
const turbo15Candidates = new Map();

let turbo15Bytes = 0;
let turbo15Started = 0;
let turbo15Total = 0;

function turbo15Key(parent, name) {
  return JSON.stringify([parent, name]);
}

function turbo15Add(folder, item) {
  if (!turbo15Candidates.has(folder)) {
    turbo15Candidates.set(folder, new Map());
  }

  const index = turbo15Candidates.get(folder);
  const key = JSON.stringify([
    item.name,
    String(item.size)
  ]);

  if (!index.has(key)) {
    index.set(key, []);
  }

  index.get(key).push(item);
}

getFolder = async function(name, parent, token) {
  const key = turbo15Key(parent, name);

  if (turbo15Folders.has(key)) {
    return turbo15Folders.get(key);
  }

  const id = await turbo15Folder(
    name, parent, token
  );

  turbo15Folders.set(key, id);

  return id;
};

async function turbo15Index(folder, token) {
  if (turbo15Candidates.has(folder)) {
    return turbo15Candidates.get(folder);
  }

  const existing = await turbo15List(
    "trashed = false and '" +
    escapeQuery(folder) + "' in parents",
    "id,name,size,sha256Checksum",
    token
  );

  turbo15Candidates.set(folder, new Map());

  existing.forEach(item => {
    turbo15Add(folder, item);
  });

  return turbo15Candidates.get(folder);
}

function turbo15Time(seconds) {
  if (!Number.isFinite(seconds)) {
    return "Calculando...";
  }

  seconds = Math.max(0, Math.ceil(seconds));

  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  return h
    ? h + " h " + m + " min"
    : m
      ? m + " min " + s + " s"
      : s + " s";
}

function turbo15Metrics(current = 0) {
  const panel = $("wlTurboMetrics");

  if (!panel || !turbo15Started) return;

  const elapsed = Math.max(
    0.1,
    (performance.now() - turbo15Started) / 1000
  );

  const bytes = turbo15Bytes + current;
  const speed = bytes / elapsed;

  panel.textContent =
    (speed / 1048576).toFixed(2) +
    " MB/s · " +
    formatSize(bytes) +
    " transferidos";
}

progress = function(value) {
  turbo15Progress(value);

  const panel = $("wlTurboETA");

  if (!panel || !turbo15Started) return;

  const elapsed =
    (performance.now() - turbo15Started) / 1000;

  if (value > 0 && elapsed > 2) {
    panel.textContent =
      "Tiempo restante estimado: " +
      turbo15Time(
        elapsed * (100 - value) / value
      );
  }
};

let turbo15FolderForFile = null;
   
const unified17Cache = new Map();

function unified17Normalize(value) {
  return String(value || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

async function unified17Folders(parent, token) {
  return listFiles(
    "trashed = false and mimeType = '" +
    FOLDER + "' and '" +
    escapeQuery(parent) + "' in parents",
    "id,name",
    token
  );
}

async function unified17Index(token) {

  const camera = unified17Normalize(
    $("wlCamera").value
  );

  const memory = unified17Normalize(
    $("wlMemory").value
  );

  const key = JSON.stringify([
    token, camera, memory
  ]);

  if (unified17Cache.has(key)) {
    return unified17Cache.get(key);
  }

  const index = new Map();
  const visited = new Set();

  async function scan(parent) {

    check(token);

    if (visited.has(parent)) return;

    visited.add(parent);

    const entries = await listFiles(
      "trashed = false and '" +
      escapeQuery(parent) + "' in parents",
      "id,name,size,mimeType,sha256Checksum",
      token
    );

    for (const item of entries) {

      if (item.mimeType === FOLDER) {
        await scan(item.id);
        continue;
      }

      if (!item.sha256Checksum) continue;

      const hashKey = JSON.stringify([
        item.name,
        String(item.size)
      ]);

      if (!index.has(hashKey)) {
        index.set(hashKey, []);
      }

      index.get(hashKey).push(item);
    }
  }

  const roots = (
    await unified17Folders("root", token)
  ).filter(item =>
    unified17Normalize(item.name) ===
    "wanders studio"
  );

  for (const root of roots) {

    const originals = (
      await unified17Folders(root.id, token)
    ).filter(item =>
      unified17Normalize(item.name) ===
      "originales"
    );

    for (const original of originals) {

      for (const year of await unified17Folders(
        original.id, token
      )) {

        for (const trip of await unified17Folders(
          year.id, token
        )) {

          for (const cam of await unified17Folders(
            trip.id, token
          )) {

            if (
              unified17Normalize(cam.name) !== camera
            ) continue;

            for (const card of await unified17Folders(
              cam.id, token
            )) {

              if (
                unified17Normalize(card.name) !== memory
              ) continue;

              await scan(card.id);
            }
          }
        }
      }
    }
  }

  check(token);

  unified17Cache.set(key, index);

  return index;
}

async function unified17Find(file, hash, token) {

  if (!hash) return null;

  const index = await unified17Index(token);

  const key = JSON.stringify([
    file.name,
    String(file.size)
  ]);

  const candidates = index.get(key) || [];

  return candidates.find(item =>
    item.sha256Checksum.toLowerCase() ===
    hash.toLowerCase()
  ) || null;
}


checksum = async function(file) {
  const token = driveToken;

  if (!turbo15FolderForFile) {
    return turbo15Hash(file);
  }

  const index = await turbo15Index(
    turbo15FolderForFile, token
  );

  const key = JSON.stringify([
    file.name,
    String(file.size)
  ]);

  const candidates = index.get(key) || [];

  if (!candidates.length) {
    return null;
  }

  return turbo15Hash(file);
};

uploadFile = async function(
  file, folderId, token, onProgress
) {
  const result = await turbo15Upload(
    file,
    folderId,
    token,
    fraction => {
      onProgress(fraction);

      turbo15Metrics(
        file.size * fraction
      );
    }
  );

  turbo15Bytes += file.size;

  turbo15Add(folderId, result);

  turbo15Metrics();

  return result;
};

const turbo15GetFolder = getFolder;

getFolder = async function(name, parent, token) {
  const id = await turbo15GetFolder(
    name, parent, token
  );

  turbo15FolderForFile = id;

  return id;
};

init = function() {
  turbo15Init();
   
if ($("wlLibrary") && !$("wlQuickImport")) {

  const quick = document.createElement("div");

  quick.id = "wlQuickImport";

  quick.style.cssText = `
    padding:16px;
    margin:16px 0;
    border:1px solid #648C76;
    border-radius:16px;
    background:#A4C3AD;
    color:#183B40;
  `;

  quick.innerHTML = `
    <small>WANDERS QUICK IMPORT</small>

    <h3>Importación rápida</h3>

    <p>
      Importa fotos y videos desde tu iPhone,
      Archivos o una cámara compatible.
    </p>

    <button id="wlQuickPhotos">
      Fotos y videos
    </button>

    <button id="wlQuickFiles">
      Desde Archivos
    </button>

    <input
      id="wlQuickPicker"
      type="file"
      accept="image/*,video/*"
      multiple
      hidden
    >

    <p>
      Selecciona tu viaje y cámara antes
      de iniciar el respaldo.
    </p>
  `;

  $("wlLibrary").prepend(quick);

  $("wlQuickPhotos").onclick = () => {

    if (busy) return;

    $("wlQuickPicker").click();
  };

  $("wlQuickFiles").onclick = () => {

    if (busy) return;

    $("wlFiles").click();
  };

  $("wlQuickPicker").onchange = event => {

    if (busy) return;

    $("wlComplete").checked = false;

    selectFiles(event.target.files);

    event.target.value = "";

    $("wlAlbum").scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  };
}


  const panel = $("wlLibrary");

  if (!panel) return;

  const eyebrow =
    panel.querySelector(".wl-eyebrow");

  if (eyebrow) {
    eyebrow.textContent =
      "WANDERS LIBRARY 15.1";
  }

  const heading = panel.querySelector("h2");

  if (heading) {
    heading.textContent = "Turbo Speed";
  }

  const metrics = document.createElement("p");

  metrics.id = "wlTurboMetrics";
  metrics.style.fontWeight = "600";
  metrics.textContent = "Velocidad de transferencia";

  const eta = document.createElement("p");

  eta.id = "wlTurboETA";
  eta.textContent = "Tiempo restante: --";

  $("wlProgress").after(metrics, eta);

  const originalImport = $("wlImport").onclick;

  $("wlImport").onclick = async function(event) {
    if (busy) return;

    turbo15Folders.clear();
    turbo15Candidates.clear();
     unified17Cache.clear();

    turbo15FolderForFile = null;
    turbo15Bytes = 0;
    turbo15Started = performance.now();

    turbo15Total = selectedFiles().reduce(
      (sum, file) => sum + file.size, 0
    );

    metrics.textContent =
      "Preparando transferencia...";

    eta.textContent =
      "Calculando tiempo restante...";

    try {
      await originalImport.call(this, event);
    } finally {
      turbo15Metrics();

      turbo15Started = 0;

      eta.textContent =
        files.length
          ? files.length + " archivos pendientes"
          : "Transferencia finalizada";
    }
  };

  console.log(
    "Wanders Library 15.1 — Turbo Speed Ready"
  );
};

  if (document.readyState === "loading") {

    document.addEventListener("DOMContentLoaded", init);

  } else {

    init();
  }

})();
