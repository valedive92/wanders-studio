
/* WANDERS LIBRARY 14.0
   MEMORY ORGANIZER */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const API = "https://www.googleapis.com/drive/v3/files";
  const FOLDER = "application/vnd.google-apps.folder";

  let memories = [];
  let items = [];
  let visible = [];
  let activeMemory = null;
  let activeToken = null;
  let page = 0;
  let current = 0;
  let previewURL = null;
  let previewVersion = 0;
  let session = 0;

  const PAGE_SIZE = 36;

  function status(message) {
    $("wmoStatus").textContent = message;
  }

  // Funciones de Drive compartidas (ver drive.js)
  const D = window.WandersDrive;
  const FIELDS =
    "id,name,mimeType,size,modifiedTime,createdTime," +
    "imageMediaMetadata(time),thumbnailLink,appProperties,sha256Checksum";
  const token = () => D.token();
  const check = expected => D.check(expected);
  const escapeQuery = value => D.escapeQuery(value);
  const request = (url, options, expected) =>
    D.request(url, options, expected);
  const list = (query, expected) => D.list(query, expected, FIELDS);
  const children = (id, expected) => D.children(id, expected, FIELDS);
  const folders = (id, expected) => D.subfolders(id, expected, FIELDS);
  function formatSize(bytes) {

    const n = Number(bytes || 0);

    return n >= 1073741824
      ? (n / 1073741824).toFixed(2) + " GB"
      : (n / 1048576).toFixed(1) + " MB";
  }

  function mediaType(file) {

    const ext = file.name.split(".").pop().toLowerCase();

    if (["lrv","thm","lrf","wav","srt",
         "xml","xmp","aae"].includes(ext))
      return "aux";

    if (["cr2","cr3","dng","arw","nef",
         "raf","insv","insp"].includes(ext))
      return "raw";

    if (file.mimeType.startsWith("image/"))
      return "photo";

    if (file.mimeType.startsWith("video/"))
      return "video";

    return "other";
  }

  // ------------------------------------------------------
  // FECHA REAL DE CAPTURA
  // Prioridad: 1) fecha EXIF de la foto
  //            2) fecha escrita en el nombre del archivo
  //            3) fecha de modificacion en Drive
  // ------------------------------------------------------

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function validDate(y, m, d) {
    const year = Number(y), month = Number(m), day = Number(d);
    const maxYear = new Date().getFullYear() + 1;

    if (year < 1990 || year > maxYear) return false;
    if (month < 1 || month > 12) return false;
    if (day < 1 || day > 31) return false;

    return true;
  }

  function captureInfo(file) {

    if (file._capture) return file._capture;

    let info = null;

    // 1) EXIF (formato "2026:01:15 14:30:22")
    const exif = file.imageMediaMetadata?.time;

    if (typeof exif === "string") {
      const m = exif.match(
        /^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/
      );

      if (m && validDate(m[1], m[2], m[3])) {
        info = {
          stamp: m[1] + "-" + m[2] + "-" + m[3] +
                 "T" + m[4] + ":" + m[5] + ":" + m[6],
          source: "exif"
        };
      }
    }

    // 2) Fecha en el nombre (IMG_20260115_143022, 2026-01-15 14.30.22...)
    if (!info && file.name) {
      const m = file.name.match(
        /(^|\D)((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)(?:[-_. T]?([01]\d|2[0-3])[-_.:]?([0-5]\d)[-_.:]?([0-5]\d))?/
      );

      if (m && validDate(m[2], m[3], m[4])) {
        info = {
          stamp: m[2] + "-" + m[3] + "-" + m[4] + "T" +
                 (m[5] || "00") + ":" + (m[6] || "00") + ":" +
                 (m[7] || "00"),
          source: "name"
        };
      }
    }

    // 3) Fecha de Drive
    if (!info && file.modifiedTime) {
      const d = new Date(file.modifiedTime);

      if (!Number.isNaN(d.getTime())) {
        info = {
          stamp:
            d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" +
            pad2(d.getDate()) + "T" + pad2(d.getHours()) + ":" +
            pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()),
          source: "drive"
        };
      }
    }

    if (!info) info = { stamp: "", source: "none" };

    file._capture = info;

    return info;
  }

  // Fecha de captura compartida con la Galería (un solo cálculo, sin duplicarlo).
  window.wandersCaptureDate = file => captureInfo(file).stamp || "";

  function dateKey(file) {

    const stamp = captureInfo(file).stamp;

    return stamp ? stamp.slice(0, 10) : "Sin fecha";
  }

  function dateLabel(key) {

    if (key === "Sin fecha")
      return key;

    return new Date(key + "T12:00:00")
      .toLocaleDateString("es-MX", {
        day: "numeric",
        month: "long",
        year: "numeric"
      });
  }

  function monthLabel(key) {

    if (key === "Sin fecha")
      return key;

    return new Date(key + "-01T12:00:00")
      .toLocaleDateString("es-MX", {
        month: "long",
        year: "numeric"
      });
  }

  async function quota() {

    const expected = token();

    if (!expected) {
      status("Conecta Google Drive primero.");
      return;
    }

    try {

      const data = await request(
        "https://www.googleapis.com/drive/v3/about" +
        "?fields=storageQuota",
        {},
        expected
      );

      const q = data.storageQuota || {};

      const used = Number(q.usage || 0);
      const limit = Number(q.limit || 0);

      $("wmoQuota").textContent = limit
        ? formatSize(Math.max(0,limit-used)) +
          " disponibles de " + formatSize(limit)
        : formatSize(used) +
          " utilizados · límite no informado";

    } catch (error) {
      status(error.message);
    }
  }

  function clearLibrary() {
selectionReset();
    session++;
    previewVersion++;

    memories = [];
    items = [];
    visible = [];

    activeMemory = null;
    activeToken = null;

    page = 0;

    if ($("wmoDialog").open)
      $("wmoDialog").close();

    clearPreview();

    $("wmoMemories").replaceChildren();
    $("wmoGrid").replaceChildren();
    $("wmoFolders").replaceChildren();

    $("wmoWorkspace").hidden = true;
    $("wmoQuota").textContent = "";
  }

  async function loadMemories() {

    clearLibrary();

    const expected = token();

    if (!expected) {
      status("Conecta Google Drive primero.");
      return;
    }

    const run = session;

    activeToken = expected;

    status("Buscando tus memorias respaldadas…");

    try {

   const roots = await list(
  "trashed = false and mimeType = '" + FOLDER + "'",
  expected
);

const candidates = roots.filter(item =>
  item.name.trim().toLowerCase() === "wanders studio"
);

let root = null;

for (const candidate of candidates) {
  const subfolders = await folders(candidate.id, expected);

  if (subfolders.some(item =>
    item.name.trim().toLowerCase() === "originales"
  )) {
    root = candidate;
    break;
  }
}

      if (!root) {
        status("Todavía no tienes memorias respaldadas.");
        return;
      }

      const originals = (
        await folders(root.id,expected)
      ).find(item => item.name === "Originales");

      if (!originals) {
        status("No se encontró la carpeta Originales.");
        return;
      }

     
const started = performance.now();
const found = [];

async function parallelFolders(parents) {

  const result = [];
  const batchSize = 4;

  for (
    let i = 0;
    i < parents.length;
    i += batchSize
  ) {

    check(expected);

    if (run !== session) {
      throw new Error("Consulta cancelada.");
    }

    const batch = parents.slice(
      i, i + batchSize
    );

    const groups = await Promise.all(
      batch.map(async parent => {

        const entries = await folders(
          parent.id,
          expected
        );

        return entries.map(entry => ({
          ...entry,
          parentData: parent
        }));

      })
    );

    result.push(...groups.flat());
  }

  return result;
}

const years = await folders(
  originals.id,
  expected
);

const trips = await parallelFolders(years);

const cameras = await parallelFolders(trips);

const cards = await parallelFolders(cameras);

for (const card of cards) {

  const camera = card.parentData;
  const trip = camera.parentData;
  const year = trip.parentData;

  const { parentData, ...file } = card;

  found.push({
    ...file,
    year: year.name,
    trip: trip.name,
    camera: camera.name
  });
}

console.log(
  "Wanders Memory Turbo:",
  ((performance.now() - started) / 1000)
    .toFixed(2) + " segundos"
);

      if (run !== session) return;

      
const grouped = new Map();

const normalizeMemory = value =>
  String(value || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

for (const card of found) {

  const key = JSON.stringify([
    normalizeMemory(card.camera),
    normalizeMemory(card.name)
  ]);

  if (!grouped.has(key)) {

    grouped.set(key, {
      ...card,
      sourceIds: [],
      years: [],
      trips: []
    });
  }

  const memory = grouped.get(key);

  memory.sourceIds.push(card.id);

  if (!memory.years.includes(card.year)) {
    memory.years.push(card.year);
  }

  if (!memory.trips.includes(card.trip)) {
    memory.trips.push(card.trip);
  }
}

memories = [...grouped.values()].map(memory => ({
  ...memory,
  year: memory.years.sort().join(" / "),
  trip: memory.trips.join(" · ")
}));


      renderMemories();

      status(
        memories.length + " memorias encontradas."
      );

      await quota();

    } catch (error) {

      if (run === session)
        status(error.message);
    }
  }

  // Título corto: una tarjeta puede reunir varios viajes.
  // El nombre y el año que tú escribes (guardados en Drive) mandan.
  function tripTitle(memory) {
    const own = memory.appProperties?.memory_name;

    if (own) return own;

    const trips = memory.trips?.length ? memory.trips : [memory.trip];

    return trips.length > 1
      ? trips[0] + " + " + (trips.length - 1) +
        (trips.length === 2 ? " viaje más" : " viajes más")
      : trips[0];
  }

  function memoryYear(memory) {
    return memory.appProperties?.memory_year || memory.year;
  }

  function showMemoryHeader(memory) {
    $("wmoMemoryTitle").textContent =
      tripTitle(memory) + " · " + memory.camera;

    $("wmoMemoryInfo").textContent =
      (memory.trips?.length > 1 && !memory.appProperties?.memory_name
        ? memory.trips.join(", ") + " · " : "") +
      memoryYear(memory) + " · " +
      items.length + " originales visibles";
  }

  // Crea un enlace de solo lectura para las carpetas de esta memoria.
  async function shareMemory() {
    if (!activeMemory) return;

    const memory = activeMemory;
    const expected = activeToken;
    const ids = (memory.sourceIds?.length ? memory.sourceIds : [memory.id]).slice(0, 6);

    if (!confirm(
      "Se creará un enlace: cualquier persona que lo tenga podrá ver y " +
      "descargar los archivos de esta memoria. Tus archivos no se mueven " +
      "ni se borran.\n\n¿Crear el enlace?"
    )) return;

    const button = $("wmoShareMemory");

    button.disabled = true;
    status("Creando enlace…");

    try {
      const lines = [];

      for (const [index, id] of ids.entries()) {
        await request(
          API + "/" + encodeURIComponent(id) + "/permissions?fields=id",
          {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({role: "reader", type: "anyone"})
          },
          expected
        );

        const info = await request(
          API + "/" + encodeURIComponent(id) + "?fields=name,webViewLink",
          {},
          expected
        );

        lines.push((ids.length > 1 ? "Carpeta " + (index + 1) + ": " : "") + info.webViewLink);
      }

      const text = lines.join("\n");

      if (navigator.share) {
        try {
          await navigator.share({title: tripTitle(memory), text});
          status("✓ Enlace listo para compartir.");

          return;
        } catch (error) {
          if (error.name === "AbortError") {
            status("Enlace creado. Puedes volver a tocar el botón para compartirlo.");

            return;
          }
        }
      }

      await navigator.clipboard.writeText(text);
      status("✓ Enlace copiado. Pégalo en tu mensaje.");
    } catch (error) {
      status(
        "Google no permitió compartir esta carpeta desde la app. " +
        "Compártela desde la app de Google Drive (carpeta → Compartir)."
      );
    } finally {
      button.disabled = false;
    }
  }

  async function editMemory() {
    if (!activeMemory) return;

    const memory = activeMemory;
    const expected = activeToken;

    const name = prompt(
      "Nombre de esta memoria (déjalo vacío para el nombre automático):",
      memory.appProperties?.memory_name || ""
    );

    if (name === null) return;

    const year = prompt(
      "Año de esta memoria (déjalo vacío para el automático):",
      memory.appProperties?.memory_year || memory.year
    );

    if (year === null) return;

    const cleanName = name.trim();
    const cleanYear = year.trim();

    if (
      new TextEncoder().encode("memory_name" + cleanName).length > 124 ||
      new TextEncoder().encode("memory_year" + cleanYear).length > 124
    ) {
      alert("Elige un nombre o año más corto.");
      return;
    }

    try {
      const updated = await request(
        API + "/" + encodeURIComponent(memory.id) +
        "?fields=id,appProperties",
        {
          method: "PATCH",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({
            appProperties: {
              memory_name: cleanName || null,
              memory_year: cleanYear && cleanYear !== memory.year
                ? cleanYear : null
            }
          })
        },
        expected
      );

      memory.appProperties = updated.appProperties || {};

      renderMemories();

      if (activeMemory?.id === memory.id) showMemoryHeader(memory);

      status("Nombre y año guardados en Google Drive.");
    } catch (error) {
      status("No se guardó: " + error.message);
    }
  }

  function renderMemories() {

    const container = $("wmoMemories");

    container.replaceChildren();

    memories.forEach(memory => {

      const button = document.createElement("button");

      button.className = "wmo-memory";

      const title = document.createElement("strong");

      title.textContent = tripTitle(memory);

      const detail = document.createElement("small");

      detail.textContent =
        memory.camera + " · SD " +
        memory.name + " · " + memoryYear(memory);

      button.append(title,detail);

      button.onclick = () => openMemory(memory);

      container.appendChild(button);
    });
  }

  async function walk(id, expected, visited) {

    if (visited.has(id)) return [];

    visited.add(id);

    const result = [];

    const entries = await children(id,expected);

    for (const file of entries) {

      check(expected);

      if (file.mimeType === FOLDER) {

        result.push(
          ...await walk(file.id,expected,visited)
        );

      } else {

        result.push(file);
      }
    }

    return result;
  }

  async function openMemory(memory) {
     selectionReset();

    const expected = activeToken;

    const run = ++session;

    activeMemory = null;

    items = [];

    $("wmoWorkspace").hidden = true;

    status("Leyendo archivos de " + tripTitle(memory) + "…");

    try {


const visited = new Set();
const allFiles = [];

for (const id of memory.sourceIds || [memory.id]) {

  check(expected);

  allFiles.push(
    ...await walk(id, expected, visited)
  );
}

const uniqueFiles = new Map();

for (const file of allFiles) {

  const key = file.sha256Checksum
    ? JSON.stringify([
        file.name,
        file.sha256Checksum,
        file.size
      ])
    : file.id;

  if (!uniqueFiles.has(key)) {
    uniqueFiles.set(key, file);
  }
}

const files = [...uniqueFiles.values()];


      if (run !== session) return;

      activeMemory = memory;

      items = files.filter(file =>
        ["photo","video","raw"]
          .includes(mediaType(file))
      );

      showMemoryHeader(memory);

      $("wmoWorkspace").hidden = false;

      $("wmoDate").value = "all";
      $("wmoType").value = "all";
      $("wmoSearch").value = "";

      page = 0;

      renderFolders();
      render();

      status("Memoria preparada.");

    } catch (error) {

      if (run === session)
        status(error.message);
    }
  }

  function customName(date) {

    return activeMemory?.appProperties?.[
      "day_" + date
    ] || "";
  }

  function renderFolders() {

    const container = $("wmoFolders");

    container.replaceChildren();

    const dates = new Map();

    items.forEach(file => {

      const key = dateKey(file);

      dates.set(key,(dates.get(key) || 0)+1);
    });

    const select = $("wmoDate");

    const previous = select.value;

    select.replaceChildren(
      new Option("Todas las fechas","all")
    );

    const groups = new Map();

    [...dates.keys()].sort().reverse()
      .forEach(date => {

        const month = date === "Sin fecha"
          ? date : date.slice(0,7);

        if (!groups.has(month))
          groups.set(month,[]);

        groups.get(month).push(date);

        select.add(new Option(
          customName(date) || dateLabel(date),
          date
        ));
      });

    groups.forEach((days,month) => {

      const group = document.createElement("details");

      const heading = document.createElement("summary");

      heading.textContent =
        monthLabel(month) + " · " +
        days.length + (days.length === 1 ? " fecha" : " fechas");

      group.appendChild(heading);

      days.forEach(date => {

        const row = document.createElement("div");

        row.className = "wmo-day";

        const button = document.createElement("button");

        button.textContent =
          (customName(date) || dateLabel(date)) +
          " · " + dates.get(date);

        button.onclick = () => {

          $("wmoDate").value = date;

          page = 0;

          render();
        };

        row.appendChild(button);

        if (date !== "Sin fecha") {

          const rename = document.createElement("button");

          rename.textContent = "Renombrar";

          rename.onclick = () => renameDate(date);

          row.appendChild(rename);
        }

        group.appendChild(row);
      });

      container.appendChild(group);
    });

    if ([...select.options].some(o =>
      o.value === previous
    )) select.value = previous;
  }

  async function renameDate(date) {

    if (!activeMemory) return;

    const memory = activeMemory;
    const expected = activeToken;

    const name = prompt(
      "Nombre del viaje o de esta fecha:",
      customName(date) || dateLabel(date)
    );

    if (name === null) return;

    const clean = name.trim();

    const key = "day_" + date;

    if (new TextEncoder().encode(key+clean).length > 124) {

      alert("Elige un nombre más corto.");

      return;
    }

    try {

      const updated = await request(
        API + "/" + encodeURIComponent(memory.id) +
        "?fields=id,appProperties",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            appProperties: {
              [key]: clean || null
            }
          })
        },
        expected
      );

      memory.appProperties =
        updated.appProperties || {};

      if (activeMemory?.id !== memory.id)
        return;

      renderFolders();
      render();

      status("Nombre guardado en Google Drive.");

    } catch (error) {

      status("No se guardó el nombre: " + error.message);
    }
  }

  function render() {

    if (!activeMemory) return;

    if (token() !== activeToken) {
      clearLibrary();
      status("La cuenta de Drive cambió.");
      return;
    }

    const date = $("wmoDate").value;
    const type = $("wmoType").value;
    const search = $("wmoSearch").value.toLowerCase();

    visible = items.filter(file =>

      (date === "all" || dateKey(file) === date) &&

      (type === "all" || mediaType(file) === type) &&

      [
  file.name,
  file.appProperties?.marineSpecies,
  file.appProperties?.marineScientific
]
.join(" ")
.normalize("NFD")
.replace(/[\u0300-\u036f]/g, "")
.toLowerCase()
.includes(
  search
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
)

    ).sort((a,b) =>
      captureInfo(b).stamp
        .localeCompare(captureInfo(a).stamp)
    );

    const grid = $("wmoGrid");

    grid.replaceChildren();

    const pages = Math.max(
      1,Math.ceil(visible.length/PAGE_SIZE)
    );

    page = Math.min(page,pages-1);

    const start = page*PAGE_SIZE;

    let previousDate = "";

    visible.slice(start,start+PAGE_SIZE)
      .forEach((file,index) => {

        const date = dateKey(file);

        if (date !== previousDate) {

          const heading = document.createElement("h3");

          heading.className = "wmo-heading";

          heading.textContent =
            customName(date) || dateLabel(date);

          grid.appendChild(heading);

          previousDate = date;
        }

        const card = document.createElement("button");

        card.className = "wmo-card";

        const thumb = document.createElement("div");

        thumb.className = "wmo-thumb";

        const kind = mediaType(file);

        if (file.thumbnailLink) {

          const img = document.createElement("img");

          img.loading = "lazy";

          img.referrerPolicy = "no-referrer";

          
const originalThumbnail = file.thumbnailLink;

const smallThumbnail = originalThumbnail.replace(
  /([?&]sz=)s\d+/,
  "$1s320"
).replace(
  /=s\d+(-[a-z0-9-]+)?$/i,
  "=s320"
);

img.onerror = () => {

  if (img.src !== originalThumbnail) {
    img.src = originalThumbnail;
    return;
  }

  img.remove();
};

img.src = smallThumbnail;
img.decoding = "async";

          thumb.appendChild(img);
        }

        const icon = document.createElement("span");

        icon.textContent = kind === "video"
          ? "VIDEO"
          : kind === "raw" ? "RAW" : "FOTO";

        thumb.appendChild(icon);

        const name = document.createElement("small");

        name.textContent = file.name;

        const info = document.createElement("small");

        info.textContent = formatSize(file.size);

        card.append(thumb,name,info);

        if (window.wandersFavorites) {
          thumb.appendChild(window.wandersFavorites.button(file.id));
        }

        
card.dataset.mediaId = file.id;

const mark = document.createElement("div");

mark.className = "wmo-select-mark";
mark.hidden = !selectionMode;

mark.textContent =
  selectedMedia.has(file.id) ? "✓" : "○";

thumb.appendChild(mark);

card.classList.toggle(
  "wmo-selected",
  selectionMode && selectedMedia.has(file.id)
);

card.onclick = () => {

  if (selectionBusy) return;

  if (selectionMode) {
    selectionToggle(file);
  } else {
    openPreview(start+index);
  }
};


        grid.appendChild(card);
      });

    $("wmoCount").textContent =
      visible.length + " archivos";

    $("wmoPage").textContent =
      "Página " + (page+1) + " de " + pages;

    $("wmoPrev").disabled = page === 0;

    $("wmoNext").disabled = page >= pages-1;
  }

  function clearPreview() {

    const viewer = $("wmoViewer");

    const video = viewer.querySelector("video");

    if (video) {

      video.onerror = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    }

    viewer.replaceChildren();

    if (previewURL) {

      URL.revokeObjectURL(previewURL);

      previewURL = null;
    }
  }

/* WANDERS CONNECTED LIBRARY 17.2 */

let connected17Busy = false;

async function connected17Edit(file, expected) {

  if (connected17Busy) return;

  const button = $("wmoEditOriginal");

  try {

    check(expected);

    connected17Busy = true;

    button.disabled = true;
    button.textContent = "Abriendo editor...";

    const kind = mediaType(file);

    if (kind === "photo") {

      const blob = await getDriveBlob(file.id);

      check(expected);

      $("wmoDialog").close();

      await importPhoto(blob, file.name);

    } else if (kind === "video") {

      const blob = await getDriveBlob(file.id);

      check(expected);

      $("wmoDialog").close();

      await loadVideo(blob);

      $("videoSource").dataset.driveId = file.id;

    } else {

      throw new Error(
        "Este formato todavía no es compatible."
      );
    }

  } catch (error) {

    alert(error.message);

  } finally {

    connected17Busy = false;

    button.disabled = false;
    button.textContent = "Editar original";
  }
}

  // Identificar el animal en el fotograma que estás viendo.
  // Solo se puede en videos que se abren aquí mismo; los más grandes se ven
  // con el reproductor de Drive, del que no se puede sacar un fotograma.
  function installVideoID(file, expected) {

    const panel = document.createElement("div");

    panel.id = "wmoOceanID";

    panel.style.cssText = `
      padding:14px;
      margin:12px 0;
      border:1px solid #A4C3AD;
      border-radius:14px;
      background:#F4F3EE;
      color:#183B40;
    `;

    const button = document.createElement("button");

    window.WandersIcons.label(button, "fish", "¿Qué animal es?");

    const info = document.createElement("p");

    info.style.fontSize = "13px";
    info.textContent =
      "Pausa el video donde se vea el animal y toca el botón.";

    const resultBox = document.createElement("div");

    const shot = document.createElement("button");

    window.WandersIcons.label(shot, "camera", "Usar una captura");
    shot.style.marginLeft = "8px";

    const picker = document.createElement("input");

    picker.type = "file";
    picker.accept = "image/*";
    picker.hidden = true;

    shot.onclick = () => picker.click();

    picker.onchange = () => {

      const image = picker.files[0];

      picker.value = "";

      if (!image) return;

      if (typeof window.wandersIdentifyScreenshot !== "function") {
        info.textContent = "Wanders AI no está disponible.";
        return;
      }

      window.wandersIdentifyScreenshot(image, {
        button: shot,
        info,
        box: resultBox,
        sourceFileId: file.id,
        active: () =>
          token() === expected &&
          visible[current]?.id === file.id &&
          $("wmoDialog").open
      });

    };

    panel.append(button, shot, picker, info, resultBox);

    $("wmoDetails").after(panel);

    // Los videos grandes se ven con el reproductor de Drive. No se descargan
    // completos para sacar un fotograma: el iPhone se queda sin memoria.
    function bigVideoHelp(info) {

      info.textContent =
        "Este video no se pudo abrir aquí. Ábrelo con “Abrir original " +
        "en Drive”, toma una captura de pantalla cuando se vea el animal " +
        "y toca “Usar una captura”.";
    }

    button.onclick = () => {

      const video = $("wmoViewer").querySelector("video");

      if (!video) {

        bigVideoHelp(info);

        return;
      }

      if (typeof window.wandersIdentifyVideoFrame !== "function") {

        info.textContent = "Wanders AI no está disponible.";

        return;
      }

      window.wandersIdentifyVideoFrame(video, {
        button,
        info,
        box: resultBox,
        sourceFileId: file.id,
        active: () =>
          token() === expected &&
          visible[current]?.id === file.id &&
          $("wmoDialog").open
      });

    };

  }

  function installOceanID(file, expected) {

    document.getElementById(
      "wmoOceanID"
    )?.remove();

    const kind = mediaType(file);

    if (kind === "video") {
      installVideoID(file, expected);
      return;
    }

    if (kind !== "photo") return;

    const panel = document.createElement("div");

    panel.id = "wmoOceanID";

    panel.style.cssText = `
      padding:14px;
      margin:12px 0;
      border:1px solid #A4C3AD;
      border-radius:14px;
      background:#F4F3EE;
      color:#183B40;
    `;

    const button = document.createElement("button");

    button.textContent = "✦ Identificar especie";

    const info = document.createElement("p");

    info.style.fontSize = "13px";

    const resultBox = document.createElement("div");

    panel.append(button, info, resultBox);

    $("wmoDetails").after(panel);

    if (file.appProperties?.marineSpecies) {

      info.textContent =
        "Especie registrada: " +
        file.appProperties.marineSpecies;
    }

    function verify() {

      check(expected);

      if (
        visible[current]?.id !== file.id ||
        !$("wmoDialog").open ||
        !panel.isConnected
      ) {
        throw new Error(
          "La fotografía activa cambió."
        );
      }

    }

    button.onclick = async () => {

      if (
        typeof window.wandersIdentifySpecies
          !== "function"
      ) {
        info.textContent =
          "Wanders AI todavía no está disponible.";
        return;
      }

      if (!confirm(
        "¿Enviar una copia reducida de esta " +
        "fotografía a Gemini para identificarla?"
      )) return;

      button.disabled = true;

      resultBox.replaceChildren();

      try {

        verify();

        if (
          Number(file.size || 0) >
          64 * 1024 * 1024
        ) {
          throw new Error(
            "Fotografía demasiado grande para " +
            "el análisis directo."
          );
        }

        info.textContent =
          "Preparando fotografía...";

        const blob = await getDriveBlob(file.id);

        verify();

        info.textContent =
          "Identificando especie...";

        const result =
          await window.wandersIdentifySpecies(
            blob,
            ""
          );

        verify();

        result.driveFileId = file.id;

        const name = document.createElement("h3");

        name.textContent =
          result.data.commonName ||
          "No identificada";

        const scientific =
          document.createElement("em");

        scientific.textContent =
          result.data.scientificName || "";

        const confidence =
          document.createElement("p");

        confidence.textContent =
          "Confianza estimada: " +
          (result.data.confidence || "No determinada");

        const description =
          document.createElement("p");

        description.textContent =
          result.data.identification || "";

        resultBox.append(
          name,
          scientific,
          confidence,
          description
        );

        const save = document.createElement("button");

        save.textContent =
          "Guardar identificación";

        save.onclick = async () => {

          save.disabled = true;

          try {

            verify();

            if (!confirm(
              "¿Guardar esta identificación " +
              "propuesta por IA en tu colección " +
              "y en los metadatos de Drive?"
            )) return;

            if (
              typeof window.wandersSaveMarineResult
                !== "function"
            ) {
              throw new Error(
                "Marine Collection no disponible."
              );
            }

            const data = result.data;

            const properties = {};

            function addProperty(key, value) {

              let text = String(value || "").trim();

              while (
                new TextEncoder()
                  .encode(key + text).length > 124
              ) {
                text = Array.from(text)
                  .slice(0, -1).join("");
              }

              if (text) properties[key] = text;
            }

            addProperty(
              "marineSpecies",
              data.commonName
            );

            addProperty(
              "marineScientific",
              data.scientificName
            );

            addProperty(
              "marineConfidence",
              data.confidence
            );

            const saved =
              window.wandersSaveMarineResult(
                result
              );

            verify();

            try {

              const updated = await request(
                API + "/" +
                encodeURIComponent(file.id) +
                "?fields=id,appProperties",
                {
                  method: "PATCH",
                  headers: {
                    "Content-Type": "application/json"
                  },
                  body: JSON.stringify({
                    appProperties: properties
                  })
                },
                expected
              );

              verify();

              file.appProperties =
                updated.appProperties || {};

              info.textContent =
                "✓ Identificación guardada " +
                "en Drive y Marine Collection.";

            } catch (error) {

              info.textContent =
                "Colección local conservada. " +
                "No se confirmó el guardado " +
                "en Drive: " + error.message;

            }

          } catch (error) {

            info.textContent = error.message;

          } finally {

            save.disabled = false;

          }

        };

        resultBox.appendChild(save);

        info.textContent =
          "Revisa la identificación antes de guardarla.";

      } catch (error) {

        info.textContent =
          "No se pudo identificar: " +
          error.message;

      } finally {

        button.disabled = false;

      }

    };

  }

  // Abre un archivo de Drive en el visor de memorias (por ejemplo desde
  // Marine Collection) y, si es video, salta al segundo guardado.
  window.wandersOpenMemoryFile = async function (fileId, seconds) {

    const expected = token();

    if (!expected) throw new Error("Conecta Google Drive primero.");

    const file = await request(
      API + "/" + encodeURIComponent(fileId) + "?fields=" + FIELDS,
      {},
      expected
    );

    if (file.trashed) throw new Error("El archivo está en la papelera de Drive.");

    const saved = {visible, current};

    visible = [file];
    activeToken = expected;

    $("wmoDialog").addEventListener("close", () => {
      visible = saved.visible;
      current = saved.current;
    }, {once: true});

    await openPreview(0);

    if (!Number.isFinite(seconds) || seconds <= 0) return;

    const label = " · Fotograma guardado: segundo " + seconds.toFixed(1);

    const addLabel = () => {
      if (!$("wmoDetails").textContent.includes("Fotograma guardado")) {
        $("wmoDetails").textContent += label;
      }
    };

    addLabel();

    const viewer = $("wmoViewer");

    const seek = () => {

      const video = viewer.querySelector("video");

      if (!video) return false;

      const go = () => {
        video.currentTime = seconds;
        setTimeout(addLabel, 500);
      };

      if (video.readyState >= 1) go();
      else video.addEventListener("loadedmetadata", go, {once: true});

      return true;
    };

    if (!seek()) {

      const watcher = new MutationObserver(() => {
        if (seek()) watcher.disconnect();
      });

      watcher.observe(viewer, {childList: true});

      $("wmoDialog").addEventListener(
        "close", () => watcher.disconnect(), {once: true}
      );
    }

  };

  // Reproduce desde Drive por pedazos (ver sw.js), sin bajar el video completo.
  function canStream() {

    return Boolean(
      token() &&
      "serviceWorker" in navigator &&
      navigator.serviceWorker.controller
    );
  }

  function streamURL(file) {

    const url = new URL("drive-stream/" + encodeURIComponent(file.id), document.baseURI);

    url.searchParams.set("t", token());
    url.searchParams.set("s", file.size || "");
    url.searchParams.set("m", file.mimeType || "video/mp4");

    return url.href;
  }

  // Reproductor de Drive (respaldo).
  function showDriveIframe(file, keep) {

    const viewer = $("wmoViewer");

    if (!keep) viewer.replaceChildren();

    const player = document.createElement("iframe");

    player.src =
      "https://drive.google.com/file/d/" +
      encodeURIComponent(file.id) +
      "/preview";

    player.title = file.name;
    player.allow = "autoplay; fullscreen";
    player.allowFullscreen = true;
    player.referrerPolicy = "no-referrer";

    player.style.cssText = `
      display:block;
      width:100%;
      height:min(70vh,640px);
      min-height:220px;
      border:0;
      border-radius:12px;
      background:#101D20;
    `;

    viewer.appendChild(player);

    return player;
  }

  async function openPreview(index) {

    const file = visible[index];

    if (!file) return;

    const expected = activeToken;

    const run = ++previewVersion;

    current = index;

    clearPreview();

    $("wmoTitle").textContent = file.name;

    $("wmoDetails").textContent =
      dateLabel(dateKey(file)) + " · " +
      formatSize(file.size);

    // Favorito dentro del visor, sin salir del video.
    $("wmoFavorite")?.remove();

    if (window.wandersFavorites) {
      const fav = window.wandersFavorites.button(file.id, true);

      fav.id = "wmoFavorite";
      $("wmoDetails").insertAdjacentElement("afterend", fav);
    }

    // Lugar de buceo del archivo que estás viendo.
    $("wmoPlaceFile")?.remove();

    if (window.wandersPlaces) {
      const day = dateKey(file) === "Sin fecha" ? "" : dateKey(file);
      const current = window.wandersPlaces.placeOf(file.id, day);
      const place = document.createElement("button");

      place.id = "wmoPlaceFile";
      place.type = "button";
      place.className = "wmo-place-file";
      place.textContent = current ? "Lugar: " + current : "Lugar de buceo";
      place.onclick = () => window.wandersPlaces.ask(
        [{ id: file.id, date: day }],
        () => {
          const now = window.wandersPlaces.placeOf(file.id, day);
          place.textContent = now ? "Lugar: " + now : "Lugar de buceo";
        }
      );

      ($("wmoFavorite") || $("wmoDetails")).insertAdjacentElement("afterend", place);
    }

    $("wmoBack").disabled = index === 0;

    $("wmoForward").disabled =
      index >= visible.length-1;

    $("wmoDownload").textContent = "Abrir original en Drive";

    $("wmoDownload").onclick = () => {

      if (token() !== expected) return;

      window.open(
        "https://drive.google.com/open?id=" +
        encodeURIComponent(file.id),
        "_blank","noopener"
      );
    };

    if (!$("wmoDialog").open)
      $("wmoDialog").showModal();

    const viewer = $("wmoViewer");

    const kind = mediaType(file);
 installOceanID(file, expected);    
const editButton = $("wmoEditOriginal");

editButton.hidden =
  !["photo", "video"].includes(kind);

editButton.disabled = connected17Busy;

editButton.textContent = kind === "video"
  ? "Editar video"
  : "Editar fotografía";

editButton.onclick = () =>
  connected17Edit(file, expected);


    if (kind === "raw") {

      viewer.textContent =
        "Original conservado. Vista previa no compatible.";

      return;
    }

    
    if (kind === "video" && canStream()) {

      check(expected);

      viewer.replaceChildren();

      const player = document.createElement("video");

      player.controls = true;
      player.playsInline = true;
      player.preload = "metadata";

      // Si el reproductor propio falla, se usa el de Drive.
      player.onerror = () => {

        if (run !== previewVersion || !$("wmoDialog").open) return;

        showDriveIframe(file);
      };

      player.preload = "auto";

      player.src = streamURL(file);

      viewer.appendChild(player);

      const hint = document.createElement("p");
      const toggle = document.createElement("button");

      hint.style.cssText = "margin:8px 0 0;font-size:13px;";
      toggle.type = "button";
      toggle.textContent = "Reproducción rápida (Drive)";
      toggle.style.marginTop = "8px";

      // Alternar entre el original (calidad completa) y el reproductor de Drive (más ligero).
      let fast = false;

      toggle.onclick = () => {

        if (run !== previewVersion || !$("wmoDialog").open) return;

        fast = !fast;

        if (fast) {

          player.pause();
          player.style.display = "none";
          hint.textContent = "Reproducción rápida: Drive ajusta la calidad a tu internet. Tu archivo original no cambia.";
          toggle.textContent = "Ver original (calidad completa)";

          let frame = viewer.querySelector("iframe");

          if (!frame) {
            frame = showDriveIframe(file, true);
            viewer.insertBefore(frame, hint);
          }

          frame.style.display = "block";

        } else {

          const frame = viewer.querySelector("iframe");

          if (frame) frame.style.display = "none";

          player.style.display = "";
          hint.textContent = "";
          toggle.textContent = "Reproducción rápida (Drive)";
        }
      };

      // Si el internet no alcanza para el video, avisarlo en vez de dejarlo trabado sin explicación.
      player.addEventListener("waiting", () => {
        if (!fast) {
          hint.textContent =
            "Cargando más video… este archivo es pesado. Si se traba, prueba “Reproducción rápida”.";
        }
      });

      player.addEventListener("playing", () => {
        if (!fast) hint.textContent = "";
      });

      viewer.append(hint, toggle);

      // Calidad real del original: resolución, duración y velocidad de internet necesaria.
      request(
        API + "/" + encodeURIComponent(file.id) +
        "?fields=videoMediaMetadata(width,height,durationMillis)",
        {},
        expected
      ).then(info => {

        const meta = info.videoMediaMetadata;

        if (!meta || run !== previewVersion) return;

        const seconds = Number(meta.durationMillis || 0) / 1000;
        const mbps = seconds && file.size
          ? (Number(file.size) * 8 / seconds / 1048576)
          : 0;
        const time = seconds
          ? Math.floor(seconds / 60) + ":" + String(Math.round(seconds % 60)).padStart(2, "0")
          : "";

        $("wmoDetails").textContent =
          dateLabel(dateKey(file)) + " · " +
          formatSize(file.size) + " · " +
          (meta.width && meta.height ? meta.width + " × " + meta.height + " · " : "") +
          (time ? time + " · " : "") +
          (mbps ? "necesita ~" + Math.round(mbps) + " Mbps de internet · " : "") +
          "Archivo original";

      }).catch(() => {});

      return;
    }

    if (
      Number(file.size || 0) > 67108864
    ) {

      check(expected);

      showDriveIframe(file);

      return;
    }


    viewer.textContent = "Cargando original…";

    try {

      check(expected);

      const blob = await getDriveBlob(file.id);

      check(expected);

      if (
        run !== previewVersion ||
        !$("wmoDialog").open
      ) return;

      viewer.replaceChildren();

      previewURL = URL.createObjectURL(blob);

      const element = document.createElement(
        kind === "video" ? "video" : "img"
      );

      if (kind === "video") {

        element.controls = true;
        element.playsInline = true;
        element.preload = "metadata";
      }

      element.onerror = () => {

        viewer.textContent =
          "Formato no compatible con este navegador.";
      };

      
      // WANDERS ORIGINAL QUALITY

      const showQuality = () => {

        if (
          run !== previewVersion ||
          !$("wmoDialog").open
        ) return;

        const width = kind === "video"
          ? element.videoWidth
          : element.naturalWidth;

        const height = kind === "video"
          ? element.videoHeight
          : element.naturalHeight;

        if (!width || !height) return;

        $("wmoDetails").textContent =
          dateLabel(dateKey(file)) +
          " · " + formatSize(blob.size) +
          " · " + width + " × " + height +
          " · Archivo original";

      };

      element.addEventListener(
        kind === "video"
          ? "loadedmetadata"
          : "load",
        showQuality,
        {once: true}
      );

      element.style.width = "100%";
      element.style.height = "auto";
      element.style.objectFit = "contain";
      element.style.maxHeight = "70vh";

      element.src = previewURL;


      viewer.appendChild(element);

    } catch (error) {

      if (run === previewVersion)
        viewer.textContent = error.message;
    }
  }

/* WANDERS SMART SELECTION 17.1 */

let selectionMode = false;
let selectionBusy = false;
const selectedMedia = new Map();

function selectionReset() {
  selectionMode = false;
  selectedMedia.clear();
  selectionUpdate();
}

function selectionUpdate() {

  if (!$("wmoSelectionCount")) return;

  const count = selectedMedia.size;

  const bytes = [...selectedMedia.values()]
    .reduce((sum, file) =>
      sum + Number(file.size || 0), 0);

  $("wmoSelectionCount").textContent =
    count + " seleccionados · " + formatSize(bytes);

  $("wmoSelectionTools").hidden = !selectionMode;

  $("wmoSelectMode").textContent =
    selectionMode ? "Cancelar selección" : "Seleccionar";

  $("wmoTrashSelected").disabled =
    !count || selectionBusy;

  $("wmoSelectMode").disabled = selectionBusy;
  $("wmoSelectAll").disabled = selectionBusy;
  $("wmoClearSelection").disabled = selectionBusy;

  document.querySelectorAll("#wmoGrid .wmo-card")
    .forEach(card => {

      const selected =
        selectedMedia.has(card.dataset.mediaId);

      card.classList.toggle(
        "wmo-selected",
        selectionMode && selected
      );

      const mark = card.querySelector(".wmo-select-mark");

      if (mark) {
        mark.hidden = !selectionMode;
        mark.textContent = selected ? "✓" : "○";
      }
    });
}

function selectionToggle(file) {

  if (selectionBusy) return;

  if (selectedMedia.has(file.id)) {
    selectedMedia.delete(file.id);
  } else {
    selectedMedia.set(file.id, file);
  }

  selectionUpdate();
}

async function selectionTrash(filesToTrash) {

  if (selectionBusy || !filesToTrash.length) return;

  const expected = activeToken;
  const memory = activeMemory;

  if (!expected || token() !== expected || !memory) {
    alert("Reconecta Google Drive.");
    return;
  }

  const allowed = new Set(items.map(file => file.id));

  const batch = [...new Map(
    filesToTrash
      .filter(file => allowed.has(file.id))
      .map(file => [file.id, file])
  ).values()];

  if (!batch.length) return;

  const bytes = batch.reduce(
    (sum, file) => sum + Number(file.size || 0), 0
  );

  const confirmed = confirm(
    "¿Enviar " + batch.length +
    " archivos a la papelera de Google Drive?\n\n" +
    "Tamaño: " + formatSize(bytes) + "\n\n" +
    "Los álbumes y favoritos asociados podrían " +
    "dejar de mostrar estos archivos.\n\n" +
    "Podrás recuperarlos desde la papelera."
  );

  if (!confirmed) return;

  selectionBusy = true;
  selectionUpdate();

  const removed = new Set();
  const errors = [];
  const noPermission = [];

  try {

    for (const file of batch) {

      check(expected);

      status(
        "Enviando a papelera " +
        file.name + "…"
      );

      try {

        const url = API + "/" +
          encodeURIComponent(file.id);

        const metadata = await request(
          url +
          "?fields=id,name,size,trashed,mimeType,capabilities(canTrash)",
          {},
          expected
        );

        if (metadata.trashed) {
          removed.add(file.id);
          continue;
        }

        if (
          metadata.mimeType === FOLDER ||
          !metadata.capabilities?.canTrash
        ) {
          throw new Error("Sin permiso para eliminar.");
        }

        if (
          metadata.name !== file.name ||
          String(metadata.size) !== String(file.size)
        ) {
          throw new Error("El archivo cambió.");
        }

        check(expected);

        const result = await request(
          url + "?fields=id,trashed",
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              trashed: true
            })
          },
          expected
        );

        if (!result.trashed) {
          throw new Error("Drive no confirmó el cambio.");
        }

        removed.add(file.id);

      } catch (error) {

        errors.push(
          file.name + ": " + error.message
        );

        if (/HTTP 403|Sin permiso/.test(error.message)) {
          noPermission.push(file);
        }

        if (
          token() !== expected ||
          /HTTP (401|403|429)/.test(error.message)
        ) break;
      }
    }

  } catch (error) {

    errors.push(error.message);

  } finally {

    selectionBusy = false;

    if (
      token() === expected &&
      activeMemory === memory
    ) {

      items = items.filter(
        file => !removed.has(file.id)
      );

      selectionReset();

      if ($("wmoDialog").open) {
        $("wmoDialog").close();
      }

      try {

        await openMemory(memory);

        if (typeof loadDriveGallery === "function") {
          await loadDriveGallery();
        }

      } catch (error) {

        errors.push(
          "Actualizar biblioteca: " + error.message
        );
      }

      status(
        removed.size + " archivos enviados a papelera · " +
        (batch.length - removed.size) +
        " no confirmados"
      );
    }

    if (noPermission.length) {

      // Wanders solo puede borrar lo que creó, salvo que la persona le dé permiso.
      const first = noPermission[0];
      const msg = document.createElement("p");
      const canAsk =
        typeof window.wandersEnableDelete === "function" &&
        typeof window.wandersSimpleModal === "function" &&
        !window.wandersCanDelete?.();

      msg.style.margin = "0";
      msg.textContent = canAsk
        ? "Wanders aún no tiene permiso para borrar tus archivos. Puedes dárselo ahora: Google te lo pedirá una sola vez. " +
          "Todo va a la papelera de Drive y se recupera durante 30 días. Después vuelve a tocar Eliminar."
        : "Wanders no pudo borrar " + first.name + ". Puedes borrarlo desde Google Drive.";

      const open = () => window.open(
        "https://drive.google.com/file/d/" + encodeURIComponent(first.id) + "/view",
        "_blank",
        "noopener"
      );

      if (typeof window.wandersSimpleModal === "function") {
        const buttons = [];

        if (canAsk) {
          buttons.push(["Dar permiso", true, async () => {
            const granted = await window.wandersEnableDelete();

            status(granted
              ? "✓ Permiso dado. Vuelve a tocar Eliminar."
              : "No se dio el permiso. No se borró nada.");
          }]);
        }

        buttons.push(["Abrir en Drive", false, open]);
        buttons.push(["Cerrar", false]);
        window.wandersSimpleModal("No se pudo borrar", msg, buttons);
      } else if (confirm(msg.textContent + "\n\n¿Abrir Google Drive?")) {
        open();
      }

    } else if (errors.length) {

      alert(
        "Resultado de la operación:\n\n" +
        removed.size + " archivos confirmados.\n\n" +
        errors.join("\n")
      );
    }
  }
}

function installSelection() {

  if ($("wmoSelectionBar")) return;

  const bar = document.createElement("div");

  bar.id = "wmoSelectionBar";

  bar.innerHTML = `
    <button id="wmoSelectMode">
      Seleccionar
    </button>

    <div id="wmoSelectionTools" hidden>

      <p id="wmoSelectionCount"></p>

      <button id="wmoSelectAll">
        Seleccionar todos los filtrados
      </button>

      <button id="wmoClearSelection">
        Deseleccionar todos
      </button>

      <button id="wmoTrashSelected">
        Enviar a papelera
      </button>

    </div>
  `;

  $("wmoGrid").before(bar);

  $("wmoSelectMode").onclick = () => {

    if (selectionBusy) return;

    selectionMode = !selectionMode;

    if (!selectionMode) {
      selectedMedia.clear();
    }

    selectionUpdate();
  };

  $("wmoSelectAll").onclick = () => {

    if (selectionBusy) return;

    visible.forEach(file =>
      selectedMedia.set(file.id, file)
    );

    selectionUpdate();
  };

  $("wmoClearSelection").onclick = () => {

    if (selectionBusy) return;

    selectedMedia.clear();
    selectionUpdate();
  };

  $("wmoTrashSelected").onclick = () =>
    selectionTrash([...selectedMedia.values()]);

  const trashPreview = document.createElement("button");

  trashPreview.id = "wmoTrashPreview";
  trashPreview.textContent = "Enviar a papelera";

  trashPreview.onclick = () => {

    const file = visible[current];

    if (file) selectionTrash([file]);
  };

  $("wmoDownload").after(trashPreview);

  const style = document.createElement("style");

  style.textContent = `
    #wmoSelectionBar {
      margin:12px 0;
      padding:12px;
      border:1px solid #A4C3AD;
      border-radius:14px;
    }

    #wmoSelectionTools button {
      margin:4px 2px;
    }

    #wmoPanel .wmo-selected {
      outline:3px solid #648C76;
      background:#A4C3AD;
    }

    .wmo-select-mark {
      position:absolute;
      top:8px;
      left:8px;
      z-index:2;
      background:#183B40;
      color:#F4F3EE;
      border-radius:50%;
      width:30px;
      height:30px;
      display:grid;
      place-items:center;
      font-size:20px;
    }

    .wmo-select-mark[hidden] {
      display:none!important;
    }

    #wmoTrashSelected,
    #wmoTrashPreview {
      background:#183B40!important;
      color:#F4F3EE!important;
    }
  `;

  document.head.appendChild(style);

  selectionUpdate();

  console.log(
    "Wanders Smart Selection 17.1 — Ready"
  );
}

  function installStyles() {

    const style = document.createElement("style");

    style.textContent = `
      #wmoPanel {
        background:#F4F3EE;
        color:#183B40;
        border:1px solid #A4C3AD;
        border-radius:20px;
        padding:18px;
        margin:18px 0;
      }

      #wmoPanel [hidden] {
        display:none!important;
      }

      #wmoPanel button,
      #wmoDialog button {
        background:#F4F3EE;
        color:#183B40;
        border:1px solid #648C76;
        border-radius:10px;
        padding:10px;
        font:inherit;
        cursor:pointer;
      }

      #wmoPanel button:disabled {
        opacity:.4;
      }

      #wmoMemories {
        display:grid;
        grid-template-columns:
          repeat(auto-fit,minmax(150px,1fr));
        gap:10px;
        margin:14px 0;
      }

      #wmoPanel .wmo-memory {
        text-align:left;
        background:#A4C3AD;
        padding:16px;
      }

      .wmo-memory small,
      .wmo-card small {
        display:block;
        margin-top:6px;
        overflow-wrap:anywhere;
      }

      #wmoFolders details {
        border:1px solid #A4C3AD;
        border-radius:10px;
        padding:12px;
        margin:8px 0;
      }

      #wmoFolders summary {
        cursor:pointer;
        font-weight:600;
      }

      .wmo-day {
        display:flex;
        flex-wrap:wrap;
        gap:6px;
        margin-top:8px;
      }

      .wmo-day button:first-child {
        flex:1;
        text-align:left;
      }

      .wmo-controls {
        display:flex;
        flex-wrap:wrap;
        align-items:center;
        gap:8px;
        margin:12px 0;
      }

      #wmoPanel select,
      #wmoPanel input {
        min-width:0;
        padding:10px;
        border:1px solid #A4C3AD;
        border-radius:10px;
        background:#F4F3EE;
        color:#183B40;
        font:inherit;
      }

      #wmoGrid {
        flex:1 1 100%;
        width:100%;
        display:grid;
        grid-template-columns:
          repeat(auto-fill,minmax(170px,1fr));
        gap:10px;
      }

      #wmoPanel .wmo-card {
        padding:0 0 10px;
        overflow:hidden;
        text-align:left;
        min-width:0;
      }

      .wmo-card small {
        padding:0 8px;
        font-size:11px;
      }

      .wmo-heading {
        grid-column:1/-1;
        font-size:15px;
      }

      .wmo-thumb {
        position:relative;
        aspect-ratio:4/3;
        background:#183B40;
        display:flex;
        align-items:center;
        justify-content:center;
        overflow:hidden;
      }

      .wmo-thumb img {
        width:100%;
        height:100%;
        object-fit:cover;
      }

      .wmo-thumb span {
        position:absolute;
        bottom:6px;
        right:6px;
        background:#101D20;
        color:#F4F3EE;
        border-radius:6px;
        padding:5px;
        font-size:10px;
      }

      #wmoDialog {
        width:min(92vw,1000px);
        max-height:85vh;
        overflow:auto;
        background:#101D20;
        color:#F4F3EE;
        border:1px solid #648C76;
        border-radius:16px;
        padding:16px 16px 28px;
      }

      #wmoPlaceFile {
        min-height:40px;padding:0 14px;margin:6px 0 0 8px;border-radius:10px;
        border:1px solid #A4C3AD;background:#F4F3EE;color:#183B40;
        font:600 14px Montserrat,sans-serif;cursor:pointer;
      }

      #wmoDialog #wmoTitle,
      #wmoDialog #wmoDetails {
        color:#F4F3EE !important;
      }

      #wmoDialog::backdrop {
        background:rgba(16,29,32,.85);
      }

      #wmoViewer {
        display:flex;
        align-items:center;
        justify-content:center;
        min-height:120px;
      }

      #wmoViewer img,
      #wmoViewer video {
        max-width:100%;
        max-height:65vh;
        object-fit:contain;
      }

      @media(max-width:600px) {

        #wmoGrid {
          grid-template-columns:
            repeat(2,minmax(0,1fr));
        }

        #wmoPanel {
          padding:12px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function init() {

    if (!$("wlLibrary") || $("wmoPanel"))
      return;

    installStyles();

    const panel = document.createElement("section");

    panel.id = "wmoPanel";

    panel.innerHTML = `
      <small>POR FECHA</small>

      <h2>Mis memorias</h2>

      <p>
        Tus tarjetas de memoria, con sus fotos y videos ordenados por fecha.
      </p>

      <div class="wmo-controls">

        <button id="wmoLoad">
          ↻ Actualizar memorias
        </button>

        <button id="wmoCheckQuota">
          Consultar espacio
        </button>

      </div>

      <p id="wmoQuota"></p>

      <p id="wmoStatus">
        Conecta Drive para consultar tu biblioteca.
      </p>

      <div id="wmoMemories"></div>

      <div id="wmoWorkspace" hidden>

        <h2 id="wmoMemoryTitle"></h2>

        <p id="wmoMemoryInfo"></p>

        <div class="wmo-controls">
          <button id="wmoEditMemory">✎ Editar nombre y año</button>
          <button id="wmoPlaceMemory">Lugar de buceo</button>
          <button id="wmoShareMemory">${window.WandersIcons.svg("link")}Compartir enlace</button>
        </div>

        <h3>Carpetas por fecha</h3>

        <div id="wmoFolders"></div>

        <div class="wmo-controls">

          <select id="wmoDate">
            <option value="all">Todas las fechas</option>
          </select>

          <select id="wmoType">
            <option value="all">Todos los originales</option>
            <option value="photo">Fotografías</option>
            <option value="video">Videos</option>
            <option value="raw">RAW e Insta360</option>
          </select>

          <input id="wmoSearch"
            placeholder="Buscar archivo o especie..."

        </div>

        <p id="wmoCount"></p>

        <div id="wmoGrid"></div>

        <div class="wmo-controls">

          <button id="wmoPrev">Anterior</button>

          <span id="wmoPage"></span>

          <button id="wmoNext">Siguiente</button>

        </div>

        <small>
          Organización virtual por fecha de modificación.
          Los archivos originales no se mueven.
        </small>

      </div>
    `;

    $("wlLibrary").before(panel);

    const dialog = document.createElement("dialog");

    dialog.id = "wmoDialog";

    dialog.innerHTML = `
      <button id="wmoClose">Cerrar</button>

      <h3 id="wmoTitle"></h3>

      <div id="wmoViewer"></div>

      <p id="wmoDetails"></p>

      <div class="wmo-controls">

        <button id="wmoBack">Anterior</button>

        <button id="wmoForward">Siguiente</button>

        <button id="wmoDownload">
          Abrir original en Drive
        </button>

      </div>
    `;

    document.body.appendChild(dialog);
installSelection();
     
const editOriginal = document.createElement("button");

editOriginal.id = "wmoEditOriginal";

editOriginal.textContent = "Editar original";

editOriginal.style.cssText = `
  background:#648C76!important;
  color:#F4F3EE!important;
  border:0!important;
  font-weight:600;
`;

$("wmoDownload").before(editOriginal);

    $("wmoLoad").onclick = loadMemories;
    $("wmoEditMemory").onclick = editMemory;

    $("wmoPlaceMemory").onclick = () => {
      if (!window.wandersPlaces || !items.length) return;

      window.wandersPlaces.ask(
        items.map(f => ({ id: f.id, date: dateKey(f) === "Sin fecha" ? "" : dateKey(f) })),
        () => status("✓ Lugar de buceo guardado. Ya aparece en la Galería y en Mi disco.")
      );
    };
    $("wmoShareMemory").onclick = shareMemory;

    $("wmoCheckQuota").onclick = quota;

    ["wmoDate","wmoType"].forEach(id => {

      $(id).onchange = () => {

        page = 0;

        render();
      };
    });

    $("wmoSearch").oninput = () => {

      page = 0;

      render();
    };

    $("wmoPrev").onclick = () => {

      page--;

      render();
    };

    $("wmoNext").onclick = () => {

      page++;

      render();
    };

    $("wmoClose").onclick = () => dialog.close();

    $("wmoBack").onclick = () =>
      openPreview(current-1);

    $("wmoForward").onclick = () =>
      openPreview(current+1);

    dialog.addEventListener("close",() => {

      previewVersion++;

      clearPreview();
    });

    setInterval(() => {

      if (activeToken && token() !== activeToken) {

        clearLibrary();

        status("Conecta Drive y abre tus memorias.");
      }

    },1000);

    console.log(
      "Wanders Memory Organizer 14.0 — Ready"
    );
  }

  function start() {

    if ($("wlLibrary")) {

      init();

      return;
    }

    const observer = new MutationObserver(() => {

      if ($("wlLibrary")) {

        observer.disconnect();

        init();
      }
    });

    observer.observe(document.body,{
      childList:true,
      subtree:true
    });
  }

  if (document.readyState === "loading") {

    document.addEventListener("DOMContentLoaded",start);

  } else {

    start();
  }

})();
