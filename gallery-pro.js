
// ==========================================
// WANDERS STUDIO 3.3
// SMART GALLERY PRO
// ==========================================

(() => {

  "use strict";

  const $ = id => document.getElementById(id);

  const STORAGE = "wanders-gallery-pro-v1";

  let selected = new Set();

  let currentAlbum = "all";

  let currentFolder = "all";

  let currentFilter = "all";

  let search = "";

  let observer = null;

  let folders = [];

  let fileFolders = {};

  let folderAccount = null;

  // ==========================================
  // ALMACENAMIENTO LOCAL
  // ==========================================

  function readStorage() {

    try {

      const saved = JSON.parse(
        localStorage.getItem(STORAGE) || "{}"
      );

      return {

        favorites: saved.favorites || [],

        albums: saved.albums || [],

        tags: saved.tags || {}

      };

    } catch (_) {

      return {

        favorites: [],

        albums: [],

        tags: {}

      };

    }

  }

  let data = readStorage();

  // ==========================================
  // CARPETAS OCULTAS (solo en Mi colección)
  // ==========================================

  let currentPlace = "all";
  let currentYear = "all";

  const HIDDEN_KEY = "wanders-hidden-folders-v1";
  const SHARED_KEY = "wanders-hide-shared-v1";
  const HIDDEN_FILES_KEY = "wanders-hidden-files-v1";

  const readHiddenFiles = () => {
    try {
      const list = JSON.parse(localStorage.getItem(HIDDEN_FILES_KEY));
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  };

  const writeHiddenFiles = list => {
    try { localStorage.setItem(HIDDEN_FILES_KEY, JSON.stringify(list)); } catch (_) {}
  };

  const hideShared = () => {
    try { return localStorage.getItem(SHARED_KEY) === "1"; } catch (_) { return false; }
  };

  function readHidden() {
    try {
      const list = JSON.parse(localStorage.getItem(HIDDEN_KEY));
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function writeHidden(list) {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  // Un archivo se oculta si su carpeta, o cualquier carpeta que la contiene, está oculta.
  function inHiddenFolder(id) {
    const hidden = readHidden();

    if (!hidden.length) return false;

    const seen = new Set();
    const stack = [...(fileFolders[id] || [])];

    while (stack.length) {
      const parent = stack.pop();

      if (seen.has(parent)) continue;

      seen.add(parent);

      if (hidden.includes(parent)) return true;

      stack.push(...(fileFolders[parent] || []));
    }

    return false;
  }

  function simpleModal(title, bodyNode, buttons) {
    const overlay = document.createElement("div");
    const box = document.createElement("div");
    const h = document.createElement("h3");
    const actions = document.createElement("div");

    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:rgba(16,29,32,.55);" +
      "display:flex;align-items:center;justify-content:center;padding:16px;";
    box.style.cssText =
      "background:#F4F3EE;color:#183B40;border-radius:20px;padding:20px;" +
      "width:100%;max-width:440px;max-height:80vh;overflow:auto;display:flex;flex-direction:column;gap:12px;";
    h.style.margin = "0";
    h.textContent = title;
    actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;";

    buttons.forEach(([label, primary, fn]) => {
      const b = document.createElement("button");

      b.type = "button";
      b.textContent = label;
      b.style.cssText =
        "flex:1;padding:12px;border-radius:12px;font:inherit;" +
        (primary
          ? "border:0;background:#183B40!important;color:#F4F3EE!important;"
          : "border:1px solid #A4C3AD;background:#F4F3EE;color:#183B40;");
      b.onclick = () => {
        // Si la acción devuelve false (falta un dato), la ventana sigue abierta
        // y no se pierde lo escrito.
        if (fn && fn() === false) return;
        overlay.remove();
      };
      actions.appendChild(b);
    });

    box.append(h, bodyNode, actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }

  window.wandersSimpleModal = (title, node, buttons) => simpleModal(title, node, buttons);

  function folderPath(id, depth = 0) {
    const folder = folders.find(f => f.id === id);

    if (!folder || depth > 8) return "";

    const parent = (fileFolders[id] || [])[0];
    const up = parent ? folderPath(parent, depth + 1) : "";

    return (up ? up + " / " : "") + folder.name;
  }

  async function showDetails() {
    const ids = [...selected].slice(0, 5);

    if (!ids.length) return;

    const body = document.createElement("div");

    body.style.cssText = "display:grid;gap:10px;font-size:14px;";
    body.textContent = "Consultando Drive…";
    simpleModal("Detalles del archivo", body, [["Cerrar", true]]);

    const rows = [];

    for (const id of ids) {
      try {
        const response = await driveFetch(
          "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) +
          "?fields=" + encodeURIComponent(
            "id,name,mimeType,size,createdTime,ownedByMe,owners(displayName,emailAddress)," +
            "parents,appProperties,originalFilename,imageMediaMetadata(cameraModel,width,height)"
          )
        );
        const f = await response.json();
        const place = (f.parents || []).map(p => folderPath(p) || "(carpeta compartida o no visible)").join(", ");
        const owner = (f.owners || []).map(o => o.emailAddress || o.displayName).join(", ");

        rows.push([
          f.name,
          "Tipo: " + f.mimeType,
          "Tamaño: " + (f.size ? (f.size / 1048576).toFixed(2) + " MB" : "—"),
          "Creado: " + (f.createdTime || "").slice(0, 10),
          "Carpeta: " + (place || "Mi unidad (sin carpeta)"),
          "Dueño: " + (f.ownedByMe === false ? "otra persona · " : "tú · ") + (owner || "—"),
          f.imageMediaMetadata?.cameraModel ? "Cámara: " + f.imageMediaMetadata.cameraModel : "Cámara: sin datos (no parece foto tomada con cámara)"
        ]);
      } catch (error) {
        rows.push([id, "No se pudo consultar: " + error.message]);
      }
    }

    body.replaceChildren();

    rows.forEach(lines => {
      const card = document.createElement("div");

      card.style.cssText = "border:1px solid #A4C3AD;border-radius:12px;padding:10px 12px;display:grid;gap:2px;";
      lines.forEach((line, i) => {
        const p = document.createElement("div");

        p.textContent = line;
        p.style.overflowWrap = "anywhere";
        if (i === 0) p.style.fontWeight = "700";
        card.appendChild(p);
      });
      body.appendChild(card);
    });
  }

  function dropCards(ids) {
    const set = new Set(ids);

    getCards().forEach(card => {
      if (set.has(card.dataset.fileId)) card.remove();
    });

    ids.forEach(id => selected.delete(id));
    refresh();
  }

  async function trashIds(ids) {
    const done = [];
    const failed = [];

    for (const id of ids) {
      try {
        await driveFetch(
          "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id),
          {
            method: "PATCH",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({trashed: true})
          }
        );
        done.push(id);
      } catch (error) {
        failed.push(id);
      }
    }

    return {done, failed};
  }

  function afterTrash(done, failed) {
    dropCards(done);

    if (done.length) status("✓ " + done.length + " archivo(s) en la papelera de Drive.");

    if (!failed.length) return;

    const msg = document.createElement("p");
    const canAsk = typeof window.wandersEnableDelete === "function" && !window.wandersCanDelete?.();

    msg.style.margin = "0";
    msg.textContent = canAsk
      ? failed.length + " archivo(s) no se pudieron borrar porque Wanders aún no tiene permiso de borrar. " +
        "Puedes dárselo ahora: Google te lo pedirá una sola vez. Todo va a la papelera de Drive y se recupera durante 30 días."
      : failed.length + " archivo(s) no se pudieron borrar desde Wanders. " +
        "Puedes borrarlos desde Google Drive, o solo ocultarlos de Mi colección (no se borra nada).";

    const buttons = [];

    if (canAsk) {
      buttons.push(["Dar permiso y borrar", true, async () => {
        const granted = await window.wandersEnableDelete();

        if (!granted) {
          status("No se dio el permiso. No se borró nada más.");
          return;
        }

        status("Moviendo a la papelera…");

        const retry = await trashIds(failed);

        afterTrash(retry.done, retry.failed);
      }]);
    }

    buttons.push(["Abrir en Drive", false, () => {
      window.open(
        "https://drive.google.com/file/d/" + encodeURIComponent(failed[0]) + "/view",
        "_blank",
        "noopener"
      );
    }]);

    buttons.push(["Ocultar de Mi colección", false, () => {
      writeHiddenFiles([...new Set([...readHiddenFiles(), ...failed])]);
      dropCards(failed);
      status("✓ " + failed.length + " archivo(s) ocultos de Mi colección.");
    }]);

    buttons.push(["Dejarlos", false]);

    simpleModal("No se pudieron borrar", msg, buttons);
  }

  function deleteSelected() {
    const ids = [...selected];

    if (!ids.length) return;

    const note = document.createElement("p");

    note.style.margin = "0";
    note.textContent =
      ids.length + " archivo(s) irán a la papelera de Google Drive, donde puedes recuperarlos durante 30 días. " +
      "Nada se borra para siempre desde Wanders.";

    simpleModal("¿Eliminar archivos?", note, [
      ["Cancelar", false],
      ["Mover a la papelera", true, async () => {
        status("Moviendo a la papelera…");

        const result = await trashIds(ids);

        afterTrash(result.done, result.failed);
      }]
    ]);
  }

  function openFolderPicker() {
    const hidden = new Set(readHidden());
    const overlay = document.createElement("div");

    overlay.style.cssText =
      "position:fixed;inset:0;z-index:9999;background:rgba(16,29,32,.55);" +
      "display:flex;align-items:center;justify-content:center;padding:16px;";

    const box = document.createElement("div");

    box.style.cssText =
      "background:#F4F3EE;color:#183B40;border-radius:20px;padding:20px;" +
      "width:100%;max-width:440px;max-height:80vh;display:flex;flex-direction:column;gap:12px;";

    box.innerHTML =
      '<h3 style="margin:0">Carpetas en Mi colección</h3>' +
      '<p style="margin:0;font-size:14px">Quita la palomita de las carpetas que no quieres ver aquí (por ejemplo, fotos de tu celular). No se borra nada de Drive.</p>';

    const list = document.createElement("div");

    list.style.cssText = "overflow:auto;display:grid;gap:6px;";

    const sharedRow = document.createElement("label");
    const sharedCheck = document.createElement("input");

    sharedRow.style.cssText =
      "display:flex;gap:10px;align-items:center;padding:10px 12px;" +
      "border:1px solid #648C76;border-radius:12px;cursor:pointer;font-weight:600;";
    sharedCheck.type = "checkbox";
    sharedCheck.checked = !hideShared();
    sharedRow.append(sharedCheck, document.createTextNode("Archivos que otras personas compartieron conmigo"));
    list.appendChild(sharedRow);

    const hiddenCount = readHiddenFiles().length;

    if (hiddenCount) {
      const restore = document.createElement("button");

      restore.type = "button";
      restore.textContent = "Volver a mostrar " + hiddenCount + " archivo(s) ocultados";
      restore.style.cssText =
        "padding:10px 12px;border-radius:12px;border:1px solid #648C76;background:#F4F3EE;color:#183B40;font:inherit;";
      restore.onclick = () => {
        writeHiddenFiles([]);
        restore.remove();
        status("✓ Archivos ocultos restaurados. Toca “Actualizar biblioteca” para verlos.");
      };
      list.appendChild(restore);
    }

    folders.forEach(folder => {
      const row = document.createElement("label");
      const check = document.createElement("input");

      row.style.cssText =
        "display:flex;gap:10px;align-items:center;padding:10px 12px;" +
        "border:1px solid #A4C3AD;border-radius:12px;cursor:pointer;";
      check.type = "checkbox";
      check.checked = !hidden.has(folder.id);
      check.onchange = () => {
        check.checked ? hidden.delete(folder.id) : hidden.add(folder.id);
      };
      row.append(check, document.createTextNode(folder.name));
      list.appendChild(row);
    });

    const actions = document.createElement("div");
    const save = document.createElement("button");
    const cancel = document.createElement("button");

    actions.style.cssText = "display:flex;gap:8px;";
    save.type = cancel.type = "button";
    save.textContent = "Guardar";
    cancel.textContent = "Cancelar";
    save.style.cssText =
      "flex:1;padding:12px;border-radius:12px;border:0;background:#183B40;color:#F4F3EE;font:inherit;";
    cancel.style.cssText =
      "flex:1;padding:12px;border-radius:12px;border:1px solid #A4C3AD;background:#F4F3EE;color:#183B40;font:inherit;";
    cancel.onclick = () => overlay.remove();
    save.onclick = () => {
      writeHidden([...hidden]);
      try { localStorage.setItem(SHARED_KEY, sharedCheck.checked ? "0" : "1"); } catch (_) {}
      overlay.remove();
      applyFilters();
      status("✓ Carpetas actualizadas en Mi colección.");
    };
    actions.append(cancel, save);
    box.append(list, actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }
  window.wandersRefreshGallery = function () {
  data = readStorage();
  selected.clear();
  currentAlbum = "all";
  refresh();

  status("✓ Organización restaurada desde Wanders Cloud.");
};

  function saveStorage() {

    try {

      localStorage.setItem(
        STORAGE,
        JSON.stringify(data)
      );

    } catch (error) {

      status("No se pudo guardar la organización local.");

    }

  }

  function status(message) {

    const element = $("sgStatus");

    if (element) element.textContent = message;

  }

  function makeId() {

    return crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now() + "-" + Math.random();

  }

  function getCards() {

    const gallery = $("mediaGallery");

    if (!gallery) return [];

    return [...gallery.children].filter(
      card => card.dataset.fileId
    );

  }

  // ==========================================
  // DISEÑO SMART GALLERY
  // ==========================================

  function installStyles() {

    const style = document.createElement("style");

    style.textContent = `

      #sgStudio {

        --sg-accent: #A4C3AD;
        --sg-card: #183B40;
        --sg-muted: #A4C3AD;
        --sg-border: rgba(164,195,173,.18);

        margin: 20px 0;

      }

      #sgStudio * {
        box-sizing: border-box;
      }

      #sgStudio button,
      .sg-card-tools button {

        color: #F4F3EE;
        background: #183B40;
        border: 1px solid rgba(164,195,173,.18);
        border-radius: 10px;
        padding: 10px 13px;
        font-family: inherit;
        cursor: pointer;

      }

      #sgStudio button:hover,
      .sg-card-tools button:hover {

        border-color: #A4C3AD;

      }

      #sgStudio .sg-primary {

        background: #A4C3AD;
        color: #101D20;
        font-weight: 600;

      }

      .sg-heading {

        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 16px;

      }

      .sg-heading h2 {

        margin: 4px 0;
        font-size: 26px;

      }

      .sg-eyebrow {

        color: #A4C3AD;
        font-size: 10px;
        letter-spacing: 2px;

      }

      .sg-stats {

        display: grid;
        grid-template-columns: repeat(4,minmax(0,1fr));
        gap: 10px;
        margin: 16px 0;

      }

      .sg-stat {

        background: #183B40;
        border: 1px solid rgba(164,195,173,.18);
        border-radius: 14px;
        padding: 16px;

      }

      .sg-stat strong {

        display: block;
        font-size: 24px;
        color: #A4C3AD;

      }

      .sg-stat small {

        color: #A4C3AD;
        font-size: 11px;

      }

      .wfav {
        position:absolute;
        top:8px;
        right:8px;
        z-index:3;
        width:38px;
        height:38px;
        display:flex;
        align-items:center;
        justify-content:center;
        border-radius:50%;
        background:rgba(244,243,238,.92);
        color:#183B40;
        font-size:20px;
        line-height:1;
        cursor:pointer;
        user-select:none;
      }

      .wfav.active { color:#648C76; background:#183B40; }

      .wfav.wfav-label {
        position:static;
        width:auto;
        height:auto;
        display:inline-flex;
        margin:10px 0;
        padding:12px 18px;
        border-radius:999px;
        font-size:15px;
        border:1px solid #648C76;
      }

      .wfav.wfav-label.active { color:#F4F3EE; }

      #sgFolderBox {
        margin:14px 0 6px;
      }

      #sgFolderBox > summary {
        cursor:pointer;
        font-size:14px;
        color:#183B40;
        padding:8px 0;
      }

      #sgPlaceBar {
        display:flex;
        gap:8px;
        align-items:center;
        margin:12px 0 4px;
      }

      #sgPlaces {
        display:flex;
        gap:8px;
        overflow-x:auto;
        flex:1;
        padding-bottom:4px;
        scrollbar-width:none;
      }

      #sgPlaces::-webkit-scrollbar { display:none; }

      .sg-place {
        flex:0 0 auto;
        padding:10px 14px;
        border-radius:999px;
        border:1px solid #648C76;
        background:#F4F3EE;
        color:#183B40;
        font:inherit;
        font-size:13px;
        cursor:pointer;
        white-space:nowrap;
      }

      .sg-place.active {
        background:#183B40 !important;
        color:#F4F3EE !important;
        border-color:#183B40 !important;
      }

      #sgYear {
        flex:0 0 auto;
        width:auto;
        max-width:42%;
        padding:10px;
        border-radius:12px;
        border:1px solid #648C76;
        background:#F4F3EE;
        color:#183B40;
        font:inherit;
        font-size:13px;
      }

      #sgSearch,
      #sgFolder {

        width: 100%;
        background: #101D20;
        color: #F4F3EE;
        border: 1px solid rgba(164,195,173,.18);
        border-radius: 12px;
        padding: 13px;
        font-size: 16px;
        font-family: inherit;

      }

      .sg-filters {

        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 12px 0 20px;

      }

      #sgStudio .sg-filters button.active {

        color: #A4C3AD;
        border-color: #A4C3AD;
        background: rgba(164,195,173,.08);

      }

      .sg-section-title {

        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: space-between;
        align-items: center;
        margin: 20px 0 12px;

      }

      .sg-section-title h3 {

        margin: 0;
        font-size: 17px;

      }

      #sgAlbums {

        display: grid;
        grid-template-columns:
          repeat(auto-fill,minmax(160px,1fr));
        gap: 12px;

      }

      .sg-album {

        position: relative;
        overflow: hidden;
        background: #183B40;
        border: 1px solid rgba(164,195,173,.18);
        border-radius: 15px;
        cursor: pointer;

      }

      .sg-album.active {

        border: 2px solid #A4C3AD;

      }

      .sg-album-cover {

        height: 100px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 35px;
        background: linear-gradient(
          135deg,#648C76,#101D20
        );

      }

      .sg-album-cover img {

        width: 100%;
        height: 100%;
        object-fit: cover;

      }

      .sg-album-info {

        padding: 12px;

      }

      .sg-album-info strong {

        display: block;
        overflow-wrap: anywhere;
        font-size: 13px;

      }

      .sg-album-info small {

        color: #A4C3AD;
        font-size: 11px;

      }

      #sgStudio .sg-album-menu {

        position: absolute;
        top: 7px;
        right: 7px;
        background: rgba(16,29,32,.85);
        padding: 5px 9px;

      }

      .sg-card-tools {

        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 8px;

      }

      .sg-card-tools button {

        font-size: 11px;
        padding: 7px 10px;

      }

      .sg-card-tools .sg-favorite.active {

        color: #F4F3EE;
        border-color: #F4F3EE;

      }

      .sg-card-tools .sg-select.active {

        color: #A4C3AD;
        border-color: #A4C3AD;

      }

      .sg-selected-card {

        outline: 2px solid #A4C3AD;
        outline-offset: -2px;

      }

      .sg-tags {

        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        padding: 0 8px 8px;

      }

      .sg-tag {

        color: #A4C3AD;
        background: rgba(164,195,173,.08);
        padding: 4px 8px;
        border-radius: 20px;
        font-size: 10px;

      }

      #sgSelection {

        position: sticky;
        top: 10px;
        z-index: 25;
        background: #183B40;
        border: 1px solid #A4C3AD;
        border-radius: 14px;
        padding: 12px;
        margin: 15px 0;

      }

      #sgSelection[hidden] {

        display: none !important;

      }

      .sg-selection-actions {

        display: flex;
        flex-wrap: wrap;
        gap: 7px;
        margin-top: 10px;

      }

      #sgStatus {

        color: #A4C3AD;
        font-size: 12px;
        margin: 10px 0;

      }

      .sg-empty {

        color: #A4C3AD;
        font-size: 12px;
        padding: 16px 0;

      }

      .sg-dialog {

        color: #F4F3EE;
        background: #101D20;
        border: 1px solid #648C76;
        border-radius: 18px;
        padding: 22px;
        width: min(420px,90vw);
        max-height: 80vh;
        overflow: auto;

      }

      .sg-dialog::backdrop {

        background: rgba(16,29,32,.7);

      }

      .sg-dialog input,
      .sg-dialog select {

        width: 100%;
        background: #101D20;
        color: #F4F3EE;
        border: 1px solid #648C76;
        padding: 12px;
        border-radius: 10px;
        font-size: 16px;
        margin: 12px 0;

      }

      .sg-dialog button {

        padding: 10px 15px;
        border-radius: 10px;
        border: 1px solid #648C76;
        background: #183B40;
        color: #F4F3EE;
        margin: 4px;

      }

      .sg-dialog .sg-primary {

        background: #A4C3AD;
        color: #101D20;

      }

      @media(max-width:700px) {

        .sg-heading h2 {

          font-size: 21px;

        }

        .sg-stats {

          grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 7px;

        }

        .sg-stat {

          padding: 12px;

        }

        #sgAlbums {

          grid-template-columns: repeat(2,minmax(0,1fr));

        }

        .sg-album-cover {

          height: 85px;

        }

        #sgStudio button {

          font-size: 11px;
          padding: 9px;

        }

        #mediaGallery {

          grid-template-columns: repeat(2,minmax(0,1fr));

        }

        #mediaGallery > * {

          min-width: 0;

        }

      }

    `;

    document.head.appendChild(style);

  }

  // ==========================================
  // INTERFAZ PRINCIPAL
  // ==========================================

  function installInterface() {

    const gallery = $("mediaGallery");

    if (!gallery) return;

    const studio = document.createElement("div");

    studio.id = "sgStudio";

    studio.innerHTML = `

      <div class="sg-heading">

        <div>

          <span class="sg-eyebrow">
            TUS ARCHIVOS
          </span>

          <h2>Smart Gallery</h2>

        </div>

        <button id="sgNewAlbum" class="sg-primary">
          ＋ Álbum
        </button>

      </div>

      <div class="sg-stats">

        <div class="sg-stat">
          <strong id="sgTotal">0</strong>
          <small>Archivos</small>
        </div>

        <div class="sg-stat">
          <strong id="sgPhotos">0</strong>
          <small>Fotografías</small>
        </div>

        <div class="sg-stat">
          <strong id="sgVideos">0</strong>
          <small>Videos</small>
        </div>

        <div class="sg-stat">
          <strong id="sgFavorites">0</strong>
          <small>Favoritos</small>
        </div>

      </div>

      <input id="sgSearch"
        type="search"
        placeholder="Buscar archivos, especies, destinos...">

      <div id="sgPlaceBar">

        <div id="sgPlaces" role="group" aria-label="Lugares de buceo"></div>

        <select id="sgYear" aria-label="Año">
          <option value="all">Todos los años</option>
        </select>

      </div>

      <div class="sg-filters" style="display:none" aria-hidden="true">

        <button data-sg-filter="all" class="active">
          Todos
        </button>

        <button data-sg-filter="image">
          Fotografías
        </button>

        <button data-sg-filter="video">
          Videos
        </button>

        <button data-sg-filter="favorites">
          ♥ Favoritos
        </button>

      </div>

      <div class="sg-section-title">

        <h3>Mis álbumes</h3>

        <button id="sgAllAlbums">
          Ver todos
        </button>

      </div>

      <div id="sgAlbums"></div>

      <details id="sgFolderBox">

        <summary>Filtrar por carpeta de Drive</summary>

      <div class="sg-section-title">

        <h3>Carpetas de Drive</h3>

        <button id="sgLoadFolders">
          Actualizar carpetas
        </button>

        <button id="sgPickFolders">
          Elegir carpetas
        </button>

      </div>

      <select id="sgFolder">

        <option value="all">
          Todas las carpetas
        </option>

      </select>

      </details>

      <div id="sgSelection" hidden>

        <strong id="sgSelectedCount">
          0 seleccionados
        </strong>

        <div class="sg-selection-actions">

          <button id="sgAddToAlbum">
            ＋ Agregar a álbum
          </button>

          <button id="sgPlace">
            Lugar de buceo
          </button>

          <button id="sgTagSelected">
            Etiquetas
          </button>

          <button id="sgRemoveFromAlbum">
            Quitar del álbum
          </button>

          <button id="sgToDisk">
            Mandar a mi disco
          </button>

          <button id="sgDetails">
            Detalles
          </button>

          <button id="sgDelete">
            Eliminar
          </button>

          <button id="sgClearSelection">
            Cancelar
          </button>

        </div>

      </div>

      <div class="sg-section-title">

        <h3 id="sgCollectionTitle">
          Todos los archivos
        </h3>

        <button id="sgSelectVisible">
          Seleccionar visibles
        </button>

      </div>

      <div id="sgStatus"></div>

    `;

    gallery.before(studio);

    const oldSearch = $("gallerySearch");

    const oldType = $("galleryType");

    if (oldSearch) oldSearch.hidden = true;

    if (oldType) oldType.hidden = true;

    $("sgNewAlbum").onclick = createAlbum;

    $("sgAllAlbums").onclick = () => {

      currentAlbum = "all";

      refresh();

    };

    $("sgSearch").oninput = event => {

      search = event.target.value.toLowerCase().trim();

      applyFilters();

    };

    $("sgFolder").onchange = event => {

      currentFolder = event.target.value;

      applyFilters();

    };

    $("sgLoadFolders").onclick = loadFolders;

    $("sgPickFolders").onclick = openFolderPicker;

    $("sgAddToAlbum").onclick = addToAlbum;

    $("sgTagSelected").onclick = () => {

      editTags([...selected]);

    };


    $("sgRemoveFromAlbum").onclick = removeFromAlbum;

    $("sgToDisk").onclick = () => {
      if (typeof window.wandersMoveToDisk === "function") window.wandersMoveToDisk([...selected]);
    };

    $("sgDetails").onclick = showDetails;

    $("sgPlace").onclick = assignPlaceToSelection;

    $("sgYear").onchange = event => {
      currentYear = event.target.value;
      applyFilters();
    };

    $("sgDelete").onclick = deleteSelected;

    $("sgClearSelection").onclick = () => {

      selected.clear();

      refresh();

    };

    $("sgSelectVisible").onclick = () => {

      getCards().forEach(card => {

        if (!card.hidden && card.style.display !== "none") {

          selected.add(card.dataset.fileId);

        }

      });

      refresh();

    };

    studio.querySelectorAll("[data-sg-filter]").forEach(button => {

      button.onclick = () => {

        currentFilter = button.dataset.sgFilter;

        studio.querySelectorAll("[data-sg-filter]").forEach(b => {

          b.classList.toggle("active", b === button);

        });

        applyFilters();

      };

    });

  }

  // ==========================================
  // VENTANAS DE EDICION
  // ==========================================

  function showDialog(title, content, onSave) {

    const dialog = document.createElement("dialog");

    dialog.className = "sg-dialog";

    const heading = document.createElement("h3");

    heading.textContent = title;

    dialog.appendChild(heading);

    dialog.appendChild(content);

    const save = document.createElement("button");

    save.textContent = "Guardar";

    save.className = "sg-primary";

    save.onclick = () => {

      const result = onSave();

      if (result !== false) dialog.close();

    };

    const cancel = document.createElement("button");

    cancel.textContent = "Cancelar";

    cancel.onclick = () => dialog.close();

    dialog.append(save, cancel);

    dialog.addEventListener("close", () => {

      dialog.remove();

    });

    document.body.appendChild(dialog);

    dialog.showModal();

    return dialog;

  }

  // ==========================================
  // CREAR ALBUMES
  // ==========================================

  function createAlbum() {

    const input = document.createElement("input");

    input.placeholder = "Ej. Cabo Pulmo 2026";

    showDialog("Nuevo álbum", input, () => {

      const name = input.value.trim();

      if (!name) {

        input.focus();

        return false;

      }

      const album = {

        id: makeId(),

        name,

        files: [],

        created: Date.now()

      };

      data.albums.push(album);

      saveStorage();

      currentAlbum = album.id;

      refresh();

      status("✓ Álbum creado: " + name);

    });

    input.focus();

  }

  function renderAlbums() {

    const container = $("sgAlbums");

    if (!container) return;

    container.replaceChildren();

    if (!data.albums.length) {

      const empty = document.createElement("p");

      empty.className = "sg-empty";

      empty.textContent =
        "Crea tu primer álbum de viaje o expedición.";

      container.appendChild(empty);

      return;

    }

    data.albums.forEach(album => {

      const element = document.createElement("div");

      element.className = "sg-album";

      element.classList.toggle(
        "active",
        currentAlbum === album.id
      );

      const cover = document.createElement("div");

      cover.className = "sg-album-cover";

      const card = getCards().find(item =>

        album.files.includes(item.dataset.fileId) &&
        item.querySelector("img")

      );

      const image = card?.querySelector("img");

      if (image?.src) {

        const img = document.createElement("img");

        img.src = image.src;

        img.alt = album.name;

        cover.appendChild(img);

      } else {

        window.WandersIcons.label(cover, "wave", "");

      }

      const info = document.createElement("div");

      info.className = "sg-album-info";

      const name = document.createElement("strong");

      name.textContent = album.name;

      const count = document.createElement("small");

      count.textContent = album.files.length + " archivos";

      info.append(name, count);

      const menu = document.createElement("button");

      menu.className = "sg-album-menu";

      menu.textContent = "•••";

      menu.onclick = event => {

        event.stopPropagation();

        editAlbum(album);

      };

      element.append(cover, info, menu);

      element.onclick = () => {

        currentAlbum = album.id;

        selected.clear();

        refresh();

      };

      container.appendChild(element);

    });

  }

  function editAlbum(album) {

    const content = document.createElement("div");

    const input = document.createElement("input");

    input.value = album.name;

    const remove = document.createElement("button");

    remove.textContent = "Eliminar álbum";

    remove.style.color = "#F4F3EE";

    content.append(input, remove);

    const dialog = showDialog(

      "Editar álbum",

      content,

      () => {

        const name = input.value.trim();

        if (!name) return false;

        album.name = name;

        saveStorage();

        refresh();

      }

    );

    remove.onclick = () => {

      if (!confirm(

        "¿Eliminar este álbum? " +
        "Los archivos originales permanecerán en Drive."

      )) return;

      data.albums = data.albums.filter(

        item => item.id !== album.id

      );

      currentAlbum = "all";

      saveStorage();

      refresh();

      dialog.close();

    };

  }

  // ==========================================
  // AGREGAR ARCHIVOS A ALBUMES
  // ==========================================

  function addToAlbum() {

    if (!selected.size) return;

    const content = document.createElement("div");

    const select = document.createElement("select");

    const first = document.createElement("option");

    first.value = "new";

    first.textContent = "＋ Crear nuevo álbum";

    select.appendChild(first);

    data.albums.forEach(album => {

      const option = document.createElement("option");

      option.value = album.id;

      option.textContent = album.name;

      select.appendChild(option);

    });

    const input = document.createElement("input");

    input.placeholder = "Nombre del nuevo álbum";

    select.onchange = () => {

      input.hidden = select.value !== "new";

    };

    content.append(select, input);

    showDialog("Agregar a álbum", content, () => {

      let album;

      if (select.value === "new") {

        const name = input.value.trim();

        if (!name) return false;

        album = {

          id: makeId(),

          name,

          files: [],

          created: Date.now()

        };

        data.albums.push(album);

      } else {

        album = data.albums.find(

          item => item.id === select.value

        );

      }

      if (!album) return false;

      album.files = [

        ...new Set([

          ...album.files,

          ...selected

        ])

      ];

      const count = selected.size;

      selected.clear();

      saveStorage();

      refresh();

      status(

        "✓ " + count +

        " archivos agregados a " +

        album.name

      );

    });

  }

  function removeFromAlbum() {

    const album = data.albums.find(

      item => item.id === currentAlbum

    );

    if (!album) {

      status("Abre un álbum primero.");

      return;

    }

    album.files = album.files.filter(

      id => !selected.has(id)

    );

    selected.clear();

    saveStorage();

    refresh();

    status("✓ Archivos retirados del álbum.");

  }

  // ==========================================
  // FAVORITOS
  // ==========================================

  // Corazón reutilizable (lo usa también Mis memorias), con la misma lista de favoritos.
  window.wandersFavorites = {

    has: id => data.favorites.includes(id),

    toggle: id => toggleFavorite(id),

    button(id, labeled) {

      const heart = document.createElement("span");

      heart.setAttribute("role", "button");
      heart.tabIndex = 0;

      const paint = () => {
        const on = data.favorites.includes(id);

        heart.className = "wfav" + (labeled ? " wfav-label" : "") + (on ? " active" : "");
        heart.textContent = labeled
          ? (on ? "♥ Favorito" : "♡ Marcar favorito")
          : (on ? "♥" : "♡");
        heart.setAttribute("aria-pressed", on ? "true" : "false");
        heart.setAttribute("aria-label", on ? "Quitar de favoritos" : "Marcar como favorito");
      };

      const flip = event => {
        event.stopPropagation();
        event.preventDefault();
        toggleFavorite(id);
        paint();
      };

      heart.onclick = flip;
      heart.onkeydown = event => {
        if (event.key === "Enter" || event.key === " ") flip(event);
      };

      paint();

      // Si se marca en otro lugar (tarjeta o visor), este corazón se actualiza.
      const sync = () => {
        if (!heart.isConnected) {
          document.removeEventListener("wanders-favorites-changed", sync);
          return;
        }

        paint();
      };

      document.addEventListener("wanders-favorites-changed", sync);

      return heart;
    }
  };

  function toggleFavorite(id) {

    if (data.favorites.includes(id)) {

      data.favorites = data.favorites.filter(

        item => item !== id

      );

    } else {

      data.favorites.push(id);

    }

    saveStorage();

    refresh();

    document.dispatchEvent(new CustomEvent("wanders-favorites-changed"));

  }

  // ==========================================
  // ETIQUETAS
  // ==========================================

  function editTags(ids) {

    if (!ids.length) return;

    const content = document.createElement("div");

    const description = document.createElement("p");

    description.textContent =

      "Separa las etiquetas con comas. " +

      "Ejemplo: tiburón, Cabo Pulmo, macro.";

    const input = document.createElement("input");

    input.placeholder = "Tiburones, mantas, tortugas...";

    if (ids.length === 1) {

      input.value = (data.tags[ids[0]] || []).join(", ");

    }

    content.append(description, input);

    showDialog("Etiquetas", content, () => {

      const tags = [

        ...new Set(

          input.value.split(",")

            .map(tag => tag.trim().toLowerCase())

            .filter(Boolean)

        )

      ];

      ids.forEach(id => {

        data.tags[id] = ids.length === 1

          ? tags

          : [...new Set([

              ...(data.tags[id] || []),

              ...tags

            ])];

      });

      saveStorage();

      refresh();

      status("✓ Etiquetas guardadas.");

    });

  }

  // ==========================================
  // HERRAMIENTAS DE CADA ARCHIVO
  // ==========================================

  function decorateCard(card) {

    const id = card.dataset.fileId;

    if (!id) return;

    let tools = card.querySelector(".sg-card-tools");

    if (!tools) {

      tools = document.createElement("div");

      tools.className = "sg-card-tools";

      const favorite = document.createElement("button");

      favorite.className = "sg-favorite";

      favorite.onclick = event => {

        event.stopPropagation();

        toggleFavorite(id);

      };

      const select = document.createElement("button");

      select.className = "sg-select";

      select.onclick = event => {

        event.stopPropagation();

        if (selected.has(id)) {

          selected.delete(id);

        } else {

          selected.add(id);

        }

        refresh();

      };

      const tag = document.createElement("button");

      tag.textContent = "# Etiquetas";

      tag.onclick = event => {

        event.stopPropagation();

        editTags([id]);

      };

      tools.append(favorite, select, tag);

      card.appendChild(tools);

      const tags = document.createElement("div");

      tags.className = "sg-tags";

      card.appendChild(tags);

    }

    const favorite = tools.querySelector(".sg-favorite");

    const isFavorite = data.favorites.includes(id);

    favorite.textContent = isFavorite ? "♥" : "♡";

    favorite.title = isFavorite

      ? "Quitar de favoritos"

      : "Agregar a favoritos";

    favorite.classList.toggle("active", isFavorite);

    const select = tools.querySelector(".sg-select");

    select.textContent = selected.has(id)

      ? "✓"

      : "Seleccionar";

    select.classList.toggle(

      "active",

      selected.has(id)

    );

    card.classList.toggle(

      "sg-selected-card",

      selected.has(id)

    );

    const tagContainer = card.querySelector(".sg-tags");

    tagContainer.replaceChildren();

    (data.tags[id] || []).forEach(tag => {

      const element = document.createElement("span");

      element.className = "sg-tag";

      element.textContent = "#" + tag;

      tagContainer.appendChild(element);

    });

  }

  // ==========================================
  // CARPETAS DE GOOGLE DRIVE
  // ==========================================

  async function loadFolders() {

    if (

      typeof driveToken === "undefined" ||

      !driveToken ||

      typeof driveFetch !== "function"

    ) {

      status("Conecta Google Drive primero.");

      return;

    }

    try {

      status("Consultando carpetas de Google Drive…");

      const accountToken = driveToken;

      const allFiles = [];

      let pageToken = "";

      do {

        const params = new URLSearchParams({

          q: "trashed = false",

          fields:

            "nextPageToken,files(id,name,mimeType,parents)",

          pageSize: "1000"

        });

        if (pageToken) {

          params.set("pageToken", pageToken);

        }

        const response = await driveFetch(

          "https://www.googleapis.com/drive/v3/files?" +

          params.toString()

        );

        const result = typeof response.json === "function"

          ? await response.json()

          : response;

        allFiles.push(...(result.files || []));

        pageToken = result.nextPageToken || "";

      } while (pageToken);

      if (accountToken !== driveToken) return;

      folderAccount = accountToken;

      folders = allFiles.filter(file =>

        file.mimeType === "application/vnd.google-apps.folder"

      );

      fileFolders = {};

      allFiles.forEach(file => {

        fileFolders[file.id] = file.parents || [];

      });

      const select = $("sgFolder");

      select.replaceChildren();

      const first = document.createElement("option");

      first.value = "all";

      first.textContent = "Todas las carpetas";

      select.appendChild(first);

      folders.sort((a, b) =>

        a.name.localeCompare(b.name)

      );

      folders.forEach(folder => {

        const option = document.createElement("option");

        option.value = folder.id;

        option.textContent = folder.name;

        select.appendChild(option);

      });

      currentFolder = "all";

      applyFilters();

      status(

        "✓ " + folders.length +

        " carpetas encontradas."

      );

    } catch (error) {

      status("Error al cargar carpetas: " + error.message);

    }

  }

  // ==========================================
  // BUSCADOR Y FILTROS
  // ==========================================

  // ==========================================
  // LUGARES DE BUCEO (barra de chips y año)
  // ==========================================

  const placeOfCard = card =>
    window.wandersPlaces?.placeOf(card.dataset.fileId, card.dataset.date) || "";

  function renderPlaces() {

    const bar = $("sgPlaces");
    const yearSelect = $("sgYear");

    if (!bar || !yearSelect) return;

    const counts = new Map();
    const years = new Set();
    let none = 0;
    let total = 0;

    getCards().forEach(card => {

      // Los números respetan la vista actual (fotos o videos).
      const type = card.dataset.type || "";

      if (currentFilter === "image" && !type.startsWith("image")) return;
      if (currentFilter === "video" && !type.startsWith("video")) return;

      total++;

      const place = placeOfCard(card);

      if (place) counts.set(place, (counts.get(place) || 0) + 1);
      else none++;

      if (card.dataset.date) years.add(card.dataset.date.slice(0, 4));
    });

    const order = window.wandersPlaces ? window.wandersPlaces.list() : [];
    const names = [
      ...order.filter(name => counts.has(name)),
      ...[...counts.keys()].filter(name => !order.includes(name))
    ];

    const chips = [["all", "Todos", total]];

    names.forEach(name => chips.push([name, name, counts.get(name)]));

    if (none && names.length) chips.push(["none", "Sin lugar", none]);

    bar.replaceChildren();

    chips.forEach(([value, label, count]) => {

      const chip = document.createElement("button");

      chip.type = "button";
      chip.className = "sg-place" + (currentPlace === value ? " active" : "");
      chip.textContent = label + " · " + count;
      chip.onclick = () => {
        currentPlace = currentPlace === value ? "all" : value;
        applyFilters();
      };
      bar.appendChild(chip);
    });

    const sorted = [...years].sort().reverse();
    const previous = currentYear;

    yearSelect.replaceChildren(new Option("Todos los años", "all"));
    sorted.forEach(year => yearSelect.appendChild(new Option(year, year)));
    yearSelect.value = sorted.includes(previous) ? previous : "all";
    currentYear = yearSelect.value;
  }

  function assignPlaceToSelection() {

    const items = getCards()
      .filter(card => selected.has(card.dataset.fileId))
      .map(card => ({id: card.dataset.fileId, date: card.dataset.date}));

    window.wandersPlaces?.ask(items, () => {
      status("✓ Lugar guardado.");
      applyFilters();
    });
  }

  function applyFilters() {

    renderPlaces();

    // Mover Wanders Cloud debajo de la colección para llegar antes a tus archivos.
    const cloud = $("wcsPanel");
    const gal = $("mediaGallery");

    if (cloud && gal && gal.nextElementSibling !== cloud) {
      gal.insertAdjacentElement("afterend", cloud);
    }

    const hiddenFiles = new Set(readHiddenFiles());
    
    // WANDERS — CERRAR ÁLBUM

    const gallery = $("mediaGallery");
    const title = $("sgCollectionTitle");

    let closeAlbum = $("sgCloseAlbum");

    if (!closeAlbum && title) {

      closeAlbum = document.createElement("button");

      closeAlbum.id = "sgCloseAlbum";

      closeAlbum.style.cssText = `
        background:#183B40;
        color:#F4F3EE;
        border:0;
        border-radius:12px;
        padding:12px 18px;
        margin:12px 0;
        cursor:pointer;
        font-family:inherit;
      `;

      title.insertAdjacentElement(
        "afterend", closeAlbum
      );

    }

    const isOpen = currentAlbum !== "all";

    // Los archivos siempre se ven; las pestañas de Mi biblioteca ya
    // separan fotos y videos. El botón solo sirve para salir de un álbum.
    if (gallery) gallery.style.display = "";

    if (closeAlbum) {

      closeAlbum.hidden = !isOpen;

      closeAlbum.textContent = "← Cerrar álbum";

      closeAlbum.onclick = () => {

        currentAlbum = "all";
        selected.clear();
        refresh();

      };

    }


    const album = data.albums.find(

      item => item.id === currentAlbum

    );

    let visible = 0;

    getCards().forEach(card => {

      const id = card.dataset.fileId;

      const name = (

        card.dataset.name || card.textContent

      ).toLowerCase();

      const type = card.dataset.type || "";

      const tags = (data.tags[id] || []).join(" ") + " " +
        placeOfCard(card).toLowerCase();

      const albumNames = data.albums

        .filter(item => item.files.includes(id))

        .map(item => item.name)

        .join(" ")

        .toLowerCase();

      const folderNames = folders

        .filter(folder =>

          (fileFolders[id] || []).includes(folder.id)

        )

        .map(folder => folder.name)

        .join(" ")

        .toLowerCase();

      let show = true;

      if (currentFilter === "image") {

        show = type.startsWith("image");

      }

      if (currentFilter === "video") {

        show = type.startsWith("video");

      }

      if (currentFilter === "favorites") {

        show = data.favorites.includes(id);

      }

      if (hiddenFiles.has(id)) show = false;

      if (currentPlace !== "all") {
        const place = placeOfCard(card);

        show = show && (currentPlace === "none" ? !place : place === currentPlace);
      }

      if (currentYear !== "all") {
        show = show && (card.dataset.date || "").startsWith(currentYear);
      }

      if (album) {

        show = show && album.files.includes(id);

      }

      if (currentFolder !== "all") {

        show = show &&

          (fileFolders[id] || []).includes(currentFolder);

      } else if (!album && !search) {

        if (hideShared() && card.dataset.shared === "1") show = false;


        // Vista general: no mostrar carpetas que elegiste ocultar.
        show = show && !inHiddenFolder(id);

      }

      if (search) {

        show = show &&

          (

            name + " " +

            tags + " " +

            albumNames + " " +

            folderNames

          ).includes(search);

      }

      card.hidden = !show;

      card.style.display = show ? "" : "none";

      if (show) visible++;

    });

    $("sgCollectionTitle").textContent =

      (album ? album.name : "Mi colección") +

      " · " + visible;

    // Aviso cuando no hay nada que mostrar con el filtro actual.
    if (gallery) {

      let none = $("sgNoMatch");

      if (!none) {

        none = document.createElement("p");

        none.id = "sgNoMatch";
        none.className = "sg-empty";
        none.style.gridColumn = "1 / -1";

        gallery.prepend(none);
      }

      const total = getCards().length;

      none.hidden = visible > 0 || total === 0;

      none.textContent = search
        ? "No encontré archivos con esa búsqueda."
        : currentFilter === "favorites"
          ? "Todavía no tienes favoritos. Toca ♡ en una foto o un video."
          : currentFilter === "image"
            ? "No hay fotos para mostrar."
            : currentFilter === "video"
              ? "No hay videos para mostrar."
              : "No hay archivos para mostrar.";
    }

  }

  // ==========================================
  // SELECCION PARA REEL STUDIO
  // ==========================================

  // ==========================================
  // ESTADISTICAS
  // ==========================================

  function updateStats() {

    const cards = getCards();

    $("sgTotal").textContent = cards.length;

    $("sgPhotos").textContent = cards.filter(card =>

      (card.dataset.type || "").startsWith("image")

    ).length;

    $("sgVideos").textContent = cards.filter(card =>

      (card.dataset.type || "").startsWith("video")

    ).length;

    $("sgFavorites").textContent = cards.filter(card =>

      data.favorites.includes(card.dataset.fileId)

    ).length;

    $("sgSelection").hidden = selected.size === 0;

    $("sgSelectedCount").textContent =

      selected.size + " seleccionados";

    $("sgRemoveFromAlbum").hidden =

      currentAlbum === "all";

  }

  function refresh() {

    const cards = getCards();

    const available = new Set(

      cards.map(card => card.dataset.fileId)

    );

    selected = new Set(

      [...selected].filter(id => available.has(id))

    );

    if (

      typeof driveToken !== "undefined" &&

      folderAccount &&

      folderAccount !== driveToken

    ) {

      folders = [];

      fileFolders = {};

      folderAccount = null;

      currentFolder = "all";

      $("sgFolder").innerHTML =

        '<option value="all">Todas las carpetas</option>';

    }

    cards.forEach(decorateCard);

    renderAlbums();

    updateStats();

    applyFilters();

  }

  // ==========================================
  // INTEGRACION CON GOOGLE DRIVE
  // ==========================================

  function init() {

    const gallery = $("mediaGallery");

    if (!gallery || $("sgStudio")) return;

    installStyles();

    installInterface();

    observer = new MutationObserver(() => {

      refresh();

    });

    observer.observe(gallery, {

      childList: true

    });

    refresh();

    console.log(

      "Wanders Smart Gallery 3.3 — Ready"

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
