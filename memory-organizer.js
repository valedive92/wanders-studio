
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

  function token() {
    return typeof driveToken !== "undefined"
      ? driveToken : null;
  }

  function check(expected) {
    if (!expected || token() !== expected)
      throw new Error("Conecta nuevamente Google Drive.");
  }

  function escapeQuery(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'");
  }

  async function request(url, options, expected) {
    check(expected);

    const response = await driveFetch(
      url, options || {}
    );

    check(expected);

    if (!response.ok)
      throw new Error("Drive HTTP " + response.status);

    return response.json();
  }

  async function list(query, expected) {

    let next = "";
    const result = [];

    do {

      const params = new URLSearchParams({
        q: query,
        pageSize: "1000",
        fields:
          "nextPageToken,files(id,name,mimeType,size," +
          "modifiedTime,thumbnailLink,appProperties,sha256Checksum)"
      });

      if (next)
        params.set("pageToken", next);

      const data = await request(
        API + "?" + params, {}, expected
      );

      result.push(...(data.files || []));

      next = data.nextPageToken || "";

    } while (next);

    return result;
  }

  async function children(id, expected) {

    return list(
      "trashed = false and '" +
      escapeQuery(id) + "' in parents",
      expected
    );
  }

  async function folders(id, expected) {

    return list(
      "trashed = false and mimeType = '" +
      FOLDER + "' and '" +
      escapeQuery(id) + "' in parents",
      expected
    );
  }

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

  function dateKey(file) {

    if (!file.modifiedTime)
      return "Sin fecha";

    const d = new Date(file.modifiedTime);

    if (Number.isNaN(d.getTime()))
      return "Sin fecha";

    return [
      d.getFullYear(),
      String(d.getMonth()+1).padStart(2,"0"),
      String(d.getDate()).padStart(2,"0")
    ].join("-");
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

      const found = [];

      const years = await folders(
        originals.id,expected
      );

      for (const year of years) {

        const trips = await folders(
          year.id,expected
        );

        for (const trip of trips) {

          const cameras = await folders(
            trip.id,expected
          );

          for (const camera of cameras) {

            const cards = await folders(
              camera.id,expected
            );

            for (const card of cards) {

              found.push({
                ...card,
                year: year.name,
                trip: trip.name,
                camera: camera.name
              });
            }
          }
        }
      }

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

  function renderMemories() {

    const container = $("wmoMemories");

    container.replaceChildren();

    memories.forEach(memory => {

      const button = document.createElement("button");

      button.className = "wmo-memory";

      const title = document.createElement("strong");

      title.textContent = memory.trip;

      const detail = document.createElement("small");

      detail.textContent =
        memory.camera + " · SD " +
        memory.name + " · " + memory.year;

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

    const expected = activeToken;

    const run = ++session;

    activeMemory = null;

    items = [];

    $("wmoWorkspace").hidden = true;

    status("Leyendo archivos de " + memory.trip + "…");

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

      $("wmoMemoryTitle").textContent =
        memory.trip + " · " + memory.camera;

      $("wmoMemoryInfo").textContent =
        items.length + " originales visibles · " +
        files.length + " archivos respaldados";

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
        days.length + " fechas";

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

      file.name.toLowerCase().includes(search)

    ).sort((a,b) =>
      String(b.modifiedTime || "")
        .localeCompare(String(a.modifiedTime || ""))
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

          img.src = file.thumbnailLink;

          img.onerror = () => img.remove();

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

        card.onclick = () => openPreview(start+index);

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

    $("wmoBack").disabled = index === 0;

    $("wmoForward").disabled =
      index >= visible.length-1;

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

    if (kind === "raw") {

      viewer.textContent =
        "Original conservado. Vista previa no compatible.";

      return;
    }

    
    if (
      kind === "video" ||
      Number(file.size || 0) > 134217728
    ) {

      check(expected);

      viewer.replaceChildren();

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
        height:min(60vh,540px);
        min-height:220px;
        border:0;
        border-radius:12px;
        background:#101D20;
      `;

      viewer.appendChild(player);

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

      element.src = previewURL;

      viewer.appendChild(element);

    } catch (error) {

      if (run === previewVersion)
        viewer.textContent = error.message;
    }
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
        display:grid;
        grid-template-columns:
          repeat(auto-fill,minmax(140px,1fr));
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
        max-height:90vh;
        background:#101D20;
        color:#F4F3EE;
        border:1px solid #648C76;
        border-radius:16px;
        padding:16px;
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
      <small>WANDERS LIBRARY 14.0</small>

      <h2>Mis memorias</h2>

      <p>
        Tus aventuras organizadas por fecha.
      </p>

      <div class="wmo-controls">

        <button id="wmoLoad">
          Abrir mis memorias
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
            placeholder="Buscar archivo">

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

    $("wmoLoad").onclick = loadMemories;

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
