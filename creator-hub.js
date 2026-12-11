
// ==========================================
// WANDERS — CREATOR HUB 1.0
// SHARE · CREATE · SAVE
// ==========================================

(() => {

  "use strict";

  const $ = id => document.getElementById(id);

  const API =
    "https://www.googleapis.com/drive/v3/files";

  const UPLOAD =
    "https://www.googleapis.com/upload/drive/v3/files";

  const FOLDER =
    "application/vnd.google-apps.folder";

  let selected = [];
  let edited = [];
  let remoteFiles = [];
  let remoteToken = null;
  let busy = false;
  let showSave = false;      // se muestra el paso 3 (guardar edición)
  let autoLoaded = false;    // "Mis creaciones" se carga sola una vez
  let sharedAt = 0;

  const MAX_SHARE = 128 * 1024 * 1024;

  function token() {

    return typeof driveToken !== "undefined"
      ? driveToken : null;

  }

  function check(expected) {

    if (!expected || token() !== expected) {

      throw new Error(
        "Conecta nuevamente Google Drive."
      );

    }

  }

  function status(message) {

    $("wchStatus").textContent = message;

  }

  function make(tag, text, className) {

    const node = document.createElement(tag);

    if (text !== undefined) {
      node.textContent = text;
    }

    if (className) {
      node.className = className;
    }

    return node;

  }

  function sizeText(bytes) {

    return (Number(bytes || 0) /
      1024 / 1024).toFixed(1) + " MB";

  }

  function mime(file) {

    if (/^(image|video)\//.test(file.type || "")) {
      return file.type;
    }

    const extension = String(file.name || "")
      .split(".").pop().toLowerCase();

    return ({
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      heic: "image/heic",
      heif: "image/heif",
      webp: "image/webp",
      mp4: "video/mp4",
      mov: "video/quicktime",
      m4v: "video/mp4",
      webm: "video/webm"
    })[extension] || "";

  }

  function validFiles(files) {

    return [...files].filter(file =>
      file.size > 0 && Boolean(mime(file))
    );

  }

  function shareFile(file) {

    if (file.type === mime(file)) {
      return file;
    }

    return new File(
      [file],
      file.name,
      {
        type: mime(file),
        lastModified: file.lastModified
      }
    );

  }

  function lock(value) {

    busy = value;

    $("wchStudio").querySelectorAll(
      "button,input,select"
    ).forEach(node => {
      node.disabled = value;
    });

    if (!value) updateSelection();

  }

  function updateSelection() {

    const total = selected.reduce(
      (sum, file) => sum + file.size, 0
    );

    $("wchSelectedInfo").textContent =
      selected.length + " archivos · " +
      sizeText(total);

    $("wchEditedInfo").textContent =
      edited.length + " ediciones seleccionadas";

    // Pantalla dinámica: cada paso aparece cuando toca.
    const haveEdit = showSave || edited.length > 0;

    $("wchSharePanel").hidden = !selected.length;
    $("wchSavePanel").hidden = !haveEdit;
    $("wchHaveEdit").hidden = haveEdit;
    $("wchSelectedList").hidden = !selected.length;
    $("wchClear").hidden = !selected.length;

    $("wchShare").disabled =
      busy || !selected.length;

    $("wchDownload").disabled =
      busy || !selected.length;

    $("wchSave").disabled =
      busy || !edited.length;

    const list = $("wchSelectedList");

    list.replaceChildren();

    selected.forEach((file, index) => {

      const row = make(
        "div", undefined, "wchFile"
      );

      const info = make(
        "div", undefined, "wchFileInfo"
      );

      info.append(
        make("strong", file.name),
        make("small", sizeText(file.size))
      );

      const remove = make("button", "×");

      remove.type = "button";
      remove.disabled = busy;

      remove.onclick = () => {

        selected.splice(index, 1);
        updateSelection();

      };

      row.append(info, remove);
      list.appendChild(row);

    });

  }

  function download(file) {

    const url = URL.createObjectURL(file);

    const a = document.createElement("a");

    a.href = url;
    a.download = file.name || "wanders";

    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 60000);

  }

  async function shareSelected() {

    if (busy || !selected.length) return;

    const total = selected.reduce(
      (sum, file) => sum + file.size, 0
    );

    if (total > MAX_SHARE) {

      status(
        "La selección supera 128 MB. " +
        "Comparte menos archivos a la vez " +
        "o utiliza Descargar."
      );

      return;

    }

    const files = selected.map(shareFile);

    try {

      if (
        !navigator.share ||
        !navigator.canShare ||
        !navigator.canShare({files})
      ) {

        status(
          "Este navegador no permite compartir " +
          "estos archivos directamente. " +
          "Descárgalos y ábrelos en tu editor."
        );

        return;

      }

      await navigator.share({files});

      sharedAt = Date.now();
      showSave = true;
      updateSelection();

      status(
        "Archivos entregados al menú de compartir. " +
        "Guarda tu edición y vuelve a Wanders."
      );

    } catch (error) {

      if (error.name === "AbortError") {

        sharedAt = Date.now();
        showSave = true;
        updateSelection();

        status("Se cerró el menú de compartir. Si ya editaste, guarda tu edición abajo.");

      } else {

        status(
          "No se pudieron compartir los archivos. " +
          "Utiliza Descargar como alternativa."
        );

      }

    }

  }

  const escapeQuery = value =>
    window.WandersDrive.escapeQuery(value);

  async function request(url, options, expected) {

    check(expected);

    if (typeof driveFetch !== "function") {

      throw new Error(
        "La conexión de Drive no está disponible."
      );

    }

    const response = await driveFetch(
      url, options || {}
    );

    check(expected);

    if (!response.ok) {

      throw new Error(
        "Google Drive HTTP " + response.status
      );

    }

    return response;

  }

  async function listFiles(query, fields, expected) {

    let pageToken = "";
    const result = [];

    do {

      const params = new URLSearchParams({
        q: query,
        fields:
          "nextPageToken,files(" + fields + ")",
        pageSize: "100"
      });

      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const response = await request(
        API + "?" + params,
        {},
        expected
      );

      const data = await response.json();

      result.push(...(data.files || []));

      pageToken = data.nextPageToken || "";

    } while (pageToken);

    check(expected);

    return result;

  }

  async function getFolder(
    name, parent, expected, create = true
  ) {

    const query =
      "trashed = false and " +
      "mimeType = '" + FOLDER + "' and " +
      "name = '" + escapeQuery(name) + "' and '" +
      escapeQuery(parent) + "' in parents";

    const folders = await listFiles(
      query, "id,name", expected
    );

    if (folders.length > 1) {

      throw new Error(
        "Hay varias carpetas llamadas " +
        name + ". Revisa Google Drive."
      );

    }

    if (folders.length) {

      return folders[0].id;

    }

    if (!create) return null;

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
      expected
    );

    const folder = await response.json();

    if (!folder.id) {

      throw new Error(
        "No se pudo crear la carpeta."
      );

    }

    return folder.id;

  }

  async function editsFolder(expected, create) {

    const root = await getFolder(
      "Wanders Studio",
      "root",
      expected,
      create
    );

    if (!root) return null;

    return getFolder(
      "Ediciones",
      root,
      expected,
      create
    );

  }

  async function uploadEdition(
    file, parent, expected, origin
  ) {

    check(expected);

    const contentType = mime(file);

    const metadata = {

      name: file.name,
      mimeType: contentType,
      parents: [parent],

      appProperties: {
        wandersCreation: "true",
        wandersEditor: origin
      }

    };

    const boundary =
      "wanders_creation_" +
      crypto.randomUUID();

    const body = new Blob([

      "--" + boundary + "\r\n",

      "Content-Type: application/json; " +
      "charset=UTF-8\r\n\r\n",

      JSON.stringify(metadata),

      "\r\n--" + boundary + "\r\n",

      "Content-Type: " +
      contentType + "\r\n\r\n",

      file,

      "\r\n--" + boundary + "--\r\n"

    ]);

    const response = await request(

      UPLOAD +
      "?uploadType=multipart&fields=id,name,size",

      {
        method: "POST",
        headers: {
          "Content-Type":
            "multipart/related; boundary=" +
            boundary
        },
        body
      },

      expected

    );

    const data = await response.json();

    if (!data.id) {

      throw new Error(
        "Drive no confirmó el archivo."
      );

    }

    if (
      data.size !== undefined &&
      Number(data.size) !== file.size
    ) {

      throw new Error(
        "El tamaño guardado no coincide."
      );

    }

    return data;

  }

  function cleanProject(value) {

    return String(value || "")
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);

  }

  let projectsToken = null;

  async function refreshProjects() {

    const expected = token();

    const list = $("wchProjectList");

    if (!expected || !list) return;

    try {

      const studio = await getFolder(
        "Wanders Studio", "root", expected, false
      );

      const projects = studio
        ? await getFolder(
            "Proyectos", studio, expected, false
          )
        : null;

      if (!projects) return;

      const folders = await listFiles(
        "trashed = false and mimeType = '" +
        FOLDER + "' and '" +
        escapeQuery(projects) + "' in parents",
        "id,name",
        expected
      );

      check(expected);

      list.replaceChildren();

      folders
        .map(folder => folder.name)
        .sort((a, b) => a.localeCompare(b))
        .forEach(name => {

          const option =
            document.createElement("option");

          option.value = name;

          list.appendChild(option);

        });

      projectsToken = expected;

    } catch (error) {

      // La lista de proyectos es opcional.

    }

  }

  async function saveEditions() {

    if (busy || !edited.length) return;

    const expected = token();

    if (!expected) {

      status(
        "Conecta Google Drive desde Galería."
      );

      return;

    }

    const batch = [...edited];

    const origin =
      $("wchOrigin").value;

    let saved = 0;

    const errors = [];

    lock(true);

    try {

      const projectName = cleanProject(
        $("wchProject") ? $("wchProject").value : ""
      );

      let folder;

      if (projectName) {

        const studio = await getFolder(
          "Wanders Studio", "root", expected, true
        );

        const projects = await getFolder(
          "Proyectos", studio, expected, true
        );

        folder = await getFolder(
          projectName, projects, expected, true
        );

      } else {

        folder = await editsFolder(
          expected, true
        );

      }

      const destinations = {};

      for (const file of batch) {

        check(expected);

        status(
          "Guardando " + file.name +
          " · " + (saved + 1) +
          " de " + batch.length
        );

        try {

          if (file.size > MAX_SHARE) {

            throw new Error(
              "Supera el límite inicial de 128 MB."
            );

          }

          const category =
            mime(file).startsWith("image/")
              ? "Fotografías editadas"
              : "Videos editados";

          if (!projectName && !destinations[category]) {

            destinations[category] =
              await getFolder(
                category, folder, expected
              );

          }

          await uploadEdition(
            file,
            projectName
              ? folder
              : destinations[category],
            expected,
            origin
          );

          saved++;

          edited = edited.filter(
            entry => entry !== file
          );

        } catch (error) {

          check(expected);

          errors.push(
            file.name + ": " + error.message
          );

        }

      }

      if (projectName && saved) {
        refreshProjects();
      }

      status(
        saved + " ediciones guardadas" +
        (projectName
          ? " en el proyecto " + projectName
          : "") + "." +
        (errors.length
          ? " Pendientes: " +
            errors.join(" · ")
          : "")
      );

    } catch (error) {

      status(
        saved + " guardadas. " +
        error.message
      );

    } finally {

      lock(false);

    }

  }

  function drawRemote(files, container, expected) {

    container.replaceChildren();

    files.forEach(file => {

      const card = make(
        "article", undefined, "wchCard"
      );

      const picture = make("div", undefined, "wchPlaceholder");

      window.WandersIcons.label(
        picture,
        file.mimeType.startsWith("video/") ? "film" : "camera",
        ""
      );

      if (file.thumbnailLink) {

        const img = make("img");

        img.src = file.thumbnailLink;
        img.alt = file.name;
        img.loading = "lazy";

        img.onerror = () => {
          img.replaceWith(picture);
        };

        card.appendChild(img);

      } else {

        card.appendChild(picture);

      }

      const body = make(
        "div", undefined, "wchCardBody"
      );

      body.append(
        make("strong", file.name),
        make("small", sizeText(file.size))
      );

      const open = make(
        "button", "Ver original"
      );

      open.onclick = () => {

        if (token() !== expected) {

          status("Actualiza tu biblioteca.");

          return;

        }

        window.open(
          "https://drive.google.com/open?id=" +
          encodeURIComponent(file.id),
          "_blank",
          "noopener,noreferrer"
        );

      };

      const prepare = make(
        "button", "Preparar para compartir"
      );

      prepare.onclick = async () => {

        if (busy) return;

        if (Number(file.size) > MAX_SHARE) {

          status(
            "Archivo grande. Utiliza Ver original " +
            "para descargarlo desde Drive."
          );

          return;

        }

        lock(true);

        try {

          check(expected);

          const total = selected.reduce(
            (sum, item) => sum + item.size, 0
          );

          if (
            total + Number(file.size || 0) >
            MAX_SHARE
          ) {

            throw new Error(
              "La selección supera 128 MB."
            );

          }

          status(
            "Preparando " + file.name + "…"
          );

          const response = await request(
            API + "/" +
            encodeURIComponent(file.id) +
            "?alt=media",
            {},
            expected
          );

          const blob = await response.blob();

          check(expected);

          if (
            total + blob.size > MAX_SHARE
          ) {

            throw new Error(
              "La selección supera 128 MB."
            );

          }

          const prepared = new File(
            [blob],
            file.name,
            {type: file.mimeType}
          );

          selected.push(prepared);

          status(
            "Archivo preparado. Presiona Compartir."
          );

          $("wchSelectedInfo").scrollIntoView({
            behavior: "smooth",
            block: "center"
          });

        } catch (error) {

          status(error.message);

        } finally {

          lock(false);

        }

      };

      body.append(open, prepare);

      card.appendChild(body);
      container.appendChild(card);

    });

    if (!files.length) {

      container.appendChild(
        make("p", "No hay archivos para mostrar.")
      );

    }

  }

  async function loadRemote(creationsOnly) {

    if (busy) return;

    const expected = token();

    if (!expected) {

      status(
        "Conecta Google Drive desde Galería."
      );

      return;

    }

    lock(true);

    remoteFiles = [];
    remoteToken = null;

    $("wchRemoteGrid").replaceChildren();

    try {

      status("Consultando Google Drive…");

      let query =
        "trashed = false and " +
        "(mimeType contains 'image/' or " +
        "mimeType contains 'video/')";

      if (creationsOnly) {

        query +=
          " and appProperties has " +
          "{ key='wandersCreation' " +
          "and value='true' }";

      }

      const files = await listFiles(
        query,
        "id,name,size,mimeType,thumbnailLink," +
        "modifiedTime",
        expected
      );

      check(expected);

      remoteToken = expected;

      remoteFiles = files.sort((a,b) =>

        String(b.modifiedTime || "")
          .localeCompare(
            String(a.modifiedTime || "")
          )

      );

      $("wchRemoteTitle").textContent =
        creationsOnly
          ? "Mis creaciones"
          : "Archivos de Google Drive";

      $("wchSearch").value = "";

      renderRemote();

      status(
        files.length + " archivos disponibles."
      );

    } catch (error) {

      status(error.message);

    } finally {

      lock(false);

    }

  }

  let visibleLimit = 24;

  function renderRemote() {

    if (remoteToken !== token()) {

      remoteFiles = [];

      $("wchRemoteGrid").replaceChildren();

      $("wchMore").hidden = true;

      return;

    }

    const query = $("wchSearch").value
      .toLowerCase().trim();

    const filtered = remoteFiles.filter(file =>
      file.name.toLowerCase().includes(query)
    );

    drawRemote(
      filtered.slice(0, visibleLimit),
      $("wchRemoteGrid"),
      remoteToken
    );

    $("wchMore").hidden =
      filtered.length <= visibleLimit;

  }

  function installStyles() {

    const style = make("style");

    style.textContent = `

      #wchStudio {
        max-width:1000px;
        margin:0 auto;
        padding:16px 0 40px;
        color:#183B40;
      }

      .wchHero {
        background:#A4C3AD;
        border-radius:24px;
        padding:24px;
        margin-bottom:16px;
      }

      .wchHero small {
        letter-spacing:2px;
      }

      .wchHero h1 {
        margin:12px 0;
        font-size:32px;
      }

      .wchPanel[hidden] { display:none; }

      #wchStudio button.wchLink {
        width:100%;
        margin-top:12px;
        border:0;
        background:transparent;
        color:#648C76;
        font-weight:600;
        text-decoration:underline;
      }

      #wchStudio button.wchLink[hidden] { display:none; }

      .wchPanel {
        border:1px solid #A4C3AD;
        border-radius:18px;
        background:#F4F3EE;
        padding:16px;
        margin:14px 0;
      }

      #wchStudio button {
        font:inherit;
        border:1px solid #A4C3AD;
        border-radius:12px;
        padding:12px;
        color:#183B40;
        background:#F4F3EE;
        cursor:pointer;
      }

      #wchStudio button:disabled {
        opacity:.45;
        cursor:default;
      }

      #wchStudio .wchPrimary {
        width:100%;
        background:#183B40;
        color:#F4F3EE;
        font-weight:600;
      }

      .wchActions {
        display:flex;
        flex-wrap:wrap;
        gap:8px;
        margin:12px 0;
      }

      .wchActions button {
        flex:1;
      }

      #wchStudio input,
      #wchStudio select {
        width:100%;
        padding:12px;
        border:1px solid #A4C3AD;
        border-radius:12px;
        background:#F4F3EE;
        color:#183B40;
        font:inherit;
      }

      .wchFile {
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:10px;
        border-bottom:1px solid #A4C3AD;
        padding:10px 0;
      }

      .wchFileInfo {
        min-width:0;
        overflow-wrap:anywhere;
      }

      .wchFileInfo small {
        display:block;
      }

      #wchRemoteGrid {
        display:grid;
        grid-template-columns:
          repeat(3,minmax(0,1fr));
        gap:12px;
        margin:14px 0;
      }

      .wchCard {
        overflow:hidden;
        min-width:0;
        border:1px solid #A4C3AD;
        border-radius:16px;
      }

      .wchCard img,
      .wchPlaceholder {
        width:100%;
        aspect-ratio:4/3;
        object-fit:cover;
        background:#A4C3AD;
      }

      .wchPlaceholder {
        display:grid;
        place-items:center;
        font-size:30px;
      }

      .wchCardBody {
        padding:12px;
        overflow-wrap:anywhere;
        font-size:12px;
      }

      .wchCardBody small {
        display:block;
        margin:6px 0;
      }

      .wchCardBody button {
        width:100%;
        margin-top:6px;
        font-size:11px !important;
      }

      #wchStatus {
        font-size:13px;
        line-height:1.6;
        white-space:pre-wrap;
        overflow-wrap:anywhere;
      }

      #wchMore {
        width:100%;
      }

      @media(max-width:600px) {

        #wchRemoteGrid {
          grid-template-columns:
            repeat(2,minmax(0,1fr));
        }

        .wchHero {
          padding:18px;
        }

        .wchHero h1 {
          font-size:26px;
        }

      }

    `;

    document.head.appendChild(style);

  }

  // ========================================
  // WANDERS — DIRECT EXPORT CONNECTION
  // ========================================

  window.wandersReceiveEdition = function (
    blob, filename, origin = "Foto"
  ) {

    if (busy) {
      throw new Error(
        "Creator Hub está ocupado."
      );
    }

    if (!$("wchStudio")) {
      throw new Error(
        "Creator Hub no está disponible."
      );
    }

    if (!(blob instanceof Blob) || !blob.size) {
      throw new Error(
        "No se recibió el archivo."
      );
    }

    const file = new File(
      [blob],
      filename || "wanders-edited.jpg",
      {
        type: blob.type,
        lastModified: Date.now()
      }
    );

    if (!mime(file)) {
      throw new Error(
        "Formato no compatible."
      );
    }

    selected = [file];
    edited = [file];

    $("wchOrigin").value = origin;

    openSection("reels");

    updateSelection();

    status(
      "✓ Edición recibida · " +
      sizeText(file.size) +
      ". Lista para compartir o guardar."
    );

    window.scrollTo(0, 0);

  };

  function init() {

    const section = $("reels");

    if (!section || $("wchStudio")) return;

    installStyles();

    section.innerHTML = `

      <div id="wchStudio">

        <div class="wchHero">

          <small>WANDERS CREATOR HUB</small>

          <h1>Crea a tu manera.</h1>

          <p>
            Selecciona, comparte y guarda
            tus mejores recuerdos.
          </p>

        </div>

        <div class="wchPanel" id="wchPickPanel">

          <h2>1. Elige tus archivos</h2>

          <input
            id="wchLocalInput"
            type="file"
            accept="image/*,video/*,.mov,.mp4"
            multiple hidden>

          <button
            id="wchChoose"
            class="wchPrimary">

            + Agregar fotos y videos

          </button>

          <div class="wchActions">

            <button id="wchDrive">
              Buscar en Google Drive
            </button>

            <button id="wchClear">
              Limpiar selección
            </button>

          </div>

          <p id="wchSelectedInfo">
            0 archivos
          </p>

          <div id="wchSelectedList"></div>

          <button id="wchHaveEdit" class="wchLink">
            Ya edité mi reel: guardar mi edición →
          </button>

        </div>

        <div class="wchPanel" id="wchSharePanel" hidden>

          <h2>2. Edita y comparte</h2>

          <p>
            Envía tus archivos a CapCut, Edits
            o Instagram. Primero elígelos en el paso 1.
          </p>

          <button
            id="wchShare"
            class="wchPrimary">

            Compartir archivos

          </button>

          <div class="wchActions">

            <button id="wchDownload">
              Descargar archivos
            </button>

          </div>

        </div>

        <div class="wchPanel" id="wchSavePanel" hidden>

          <h2>3. Guarda tu edición</h2>

          <p>
            Cuando termines en tu editor, vuelve y
            elige aquí el archivo que exportaste.
          </p>

          <select id="wchOrigin">

            <option>CapCut</option>
            <option>Edits</option>
            <option>Instagram</option>
            <option>Foto</option>
            <option>Video</option>
            <option>Otro editor</option>

          </select>

          <input
            id="wchProject"
            type="text"
            list="wchProjectList"
            placeholder="Proyecto o reel (opcional)"
            maxlength="80"
            autocomplete="off">

          <datalist id="wchProjectList"></datalist>

          <input
            id="wchEditedInput"
            type="file"
            accept="image/*,video/*,.mov,.mp4"
            multiple hidden>

          <div class="wchActions">

            <button id="wchChooseEdited">
              + Importar edición
            </button>

          </div>

          <p id="wchEditedInfo">
            0 ediciones seleccionadas
          </p>

          <button
            id="wchSave"
            class="wchPrimary">

            Guardar edición en Drive

          </button>

          <p>
            Tus originales no se sobrescriben.
          </p>

        </div>

        <p id="wchStatus" role="status"></p>

        <div class="wchPanel" id="wchRemotePanel">

          <h2 id="wchRemoteTitle">
            Mis creaciones
          </h2>

          <button
            id="wchCreations"
            class="wchPrimary">

            Actualizar

          </button>

          <div class="wchActions">

            <input
              id="wchSearch"
              type="search"
              placeholder="Buscar archivo...">

          </div>

          <div id="wchRemoteGrid"></div>

          <button id="wchMore" hidden>
            Mostrar más
          </button>

        </div>

      </div>

    `;

    $("wchChoose").onclick = () =>
      $("wchLocalInput").click();

    $("wchLocalInput").onchange = event => {

      selected.push(
        ...validFiles(event.target.files)
      );

      event.target.value = "";

      updateSelection();

    };

    $("wchClear").onclick = () => {

      selected = [];
      updateSelection();

    };

    $("wchShare").onclick = shareSelected;

    $("wchDownload").onclick = () => {

      if (busy || !selected.length) return;

      // En iPhone es más confiable
      // descargar un archivo a la vez.

      if (selected.length > 1) {

        status(
          "Selecciona un archivo a la vez " +
          "para descargarlo, o comparte todos " +
          "desde el menú nativo."
        );

        return;

      }

      download(selected[0]);

    };

    $("wchHaveEdit").onclick = () => {

      showSave = true;
      updateSelection();
      $("wchSavePanel").scrollIntoView({behavior: "smooth", block: "start"});

    };

    $("wchChooseEdited").onclick = () =>
      $("wchEditedInput").click();

    $("wchEditedInput").onchange = event => {

      edited = validFiles(event.target.files);

      event.target.value = "";

      updateSelection();

      if (edited.length) {
        $("wchSave").scrollIntoView({behavior: "smooth", block: "center"});
      }

    };

    $("wchSave").onclick = saveEditions;

    $("wchProject").addEventListener("focus", () => {
      if (projectsToken !== token()) refreshProjects();
    });

    $("wchDrive").onclick = () => {

      visibleLimit = 24;
      loadRemote(false);

    };

    $("wchCreations").onclick = () => {

      visibleLimit = 24;
      loadRemote(true);

    };

    $("wchSearch").oninput = () => {

      visibleLimit = 24;
      renderRemote();

    };

    $("wchMore").onclick = () => {

      visibleLimit += 24;
      renderRemote();

    };

    updateSelection();

    let lastToken = token();

    // Al volver de CapCut o Edits, ofrece guardar la edición.
    document.addEventListener("visibilitychange", () => {

      if (
        document.visibilityState === "visible" &&
        sharedAt && Date.now() - sharedAt < 3600000 &&
        !showSave
      ) {

        showSave = true;
        updateSelection();
        status("¿Ya editaste? Elige tu archivo exportado en el paso 3.");

      }

    });

    setInterval(() => {

      const current = token();

      // "Mis creaciones" se carga sola al entrar a Crear.
      if (
        current && !autoLoaded && !busy &&
        $("reels").classList.contains("active")
      ) {

        autoLoaded = true;
        visibleLimit = 24;
        loadRemote(true);

      }

      if (current !== lastToken) {

        lastToken = current;
        autoLoaded = false;

        selected = [];
        remoteFiles = [];
        remoteToken = null;

        $("wchRemoteGrid").replaceChildren();

        $("wchMore").hidden = true;

        updateSelection();

      }

    }, 1500);

    console.log(
      "Wanders Creator Hub 1.0 — Ready"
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
