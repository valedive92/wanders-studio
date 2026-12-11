
/* WANDERS MEDIA EXPLORER 13.0 */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  let media = [];
  let selected = new Set();
  let urls = [];
  let filtered = [];
  let page = 0;
  let current = 0;

  const PAGE_SIZE = 36;

  function type(file) {
    const ext = file.name.split(".").pop().toLowerCase();

    if (["jpg","jpeg","png","webp","gif","bmp",
         "heic","heif","tif","tiff"].includes(ext))
      return "photo";

    if (["mp4","mov","m4v","webm","avi","mkv"]
        .includes(ext))
      return "video";

    if (["cr2","cr3","dng","arw","nef","raf",
         "insv","insp"].includes(ext))
      return "original";

    return "aux";
  }

  function dateKey(file) {
    const d = new Date(file.lastModified);

    return [
      d.getFullYear(),
      String(d.getMonth()+1).padStart(2,"0"),
      String(d.getDate()).padStart(2,"0")
    ].join("-");
  }

  function dateLabel(file) {
    return new Date(file.lastModified)
      .toLocaleDateString("es-MX", {
        day:"numeric",
        month:"long",
        year:"numeric"
      });
  }

  function size(file) {
    return (file.size / 1048576).toFixed(1) + " MB";
  }

  function releaseURLs() {
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
  }

  function urlFor(file) {
    const url = URL.createObjectURL(file);
    urls.push(url);
    return url;
  }

  function refreshCount() {
    $("wmeCount").textContent =
      selected.size + " de " + media.length +
      " archivos seleccionados";

    $("wmeApply").disabled = !selected.size;
  }

  function loadFiles(files) {
    media = Array.from(files);

    selected = new Set(media);

    page = 0;

    const dates = [...new Set(media
      .filter(f => type(f) !== "aux")
      .map(dateKey))].sort().reverse();

    $("wmeDate").replaceChildren(
      new Option("Todas las fechas","all")
    );

    dates.forEach(date => {
      $("wmeDate").add(new Option(date,date));
    });

    $("wmePanel").hidden = !media.length;

    render();
  }

  function getFiltered() {
    const category = $("wmeType").value;
    const date = $("wmeDate").value;
    const search = $("wmeSearch").value.toLowerCase();

    return media.filter(file => {

      const categoryMatch =
        category === "all"
          ? type(file) !== "aux"
          : type(file) === category;

      return categoryMatch &&
        (date === "all" || dateKey(file) === date) &&
        file.name.toLowerCase().includes(search);

    }).sort((a,b) => {

      return $("wmeSort").value === "old"
        ? a.lastModified - b.lastModified
        : b.lastModified - a.lastModified;
    });
  }

  function createThumbnail(file) {

    const preview = document.createElement("div");
    preview.className = "wme-thumb";

    if (type(file) === "photo") {

      const img = document.createElement("img");

      img.loading = "lazy";
      img.src = urlFor(file);

      img.onerror = () => {
        preview.textContent = "Vista no disponible";
      };

      preview.appendChild(img);

    } else if (type(file) === "video") {

      const companion = media.find(item =>
        item.name.toLowerCase() ===
          file.name.replace(/\.[^.]+$/, ".THM")
            .toLowerCase() &&
        (item.webkitRelativePath || "").split("/")
          .slice(0,-1).join("/") ===
        (file.webkitRelativePath || "").split("/")
          .slice(0,-1).join("/")
      );

      if (companion) {

        const img = document.createElement("img");

        img.loading = "lazy";
        img.src = urlFor(companion);

        img.onerror = () => {
          img.remove();
        };

        preview.appendChild(img);
      }

      const play = document.createElement("span");
      play.className = "wme-play";
      play.innerHTML = window.WandersIcons.svg("play");
      preview.appendChild(play);

    } else {

      preview.textContent =
        file.name.split(".").pop().toUpperCase();
    }

    return preview;
  }

  function render() {

    releaseURLs();

    filtered = getFiltered();

    const grid = $("wmeGrid");

    grid.replaceChildren();

    const pages = Math.max(
      1, Math.ceil(filtered.length / PAGE_SIZE)
    );

    page = Math.min(page,pages-1);

    const visible = filtered.slice(
      page * PAGE_SIZE,
      (page+1) * PAGE_SIZE
    );

    let previousDate = "";

    visible.forEach((file,index) => {

      const date = dateKey(file);

      if (date !== previousDate) {

        const heading = document.createElement("h3");

        heading.className = "wme-date";
        heading.textContent = dateLabel(file);

        grid.appendChild(heading);

        previousDate = date;
      }

      const card = document.createElement("article");
      card.className = "wme-card";

      const preview = createThumbnail(file);

      preview.onclick = () => {
        openPreview(page * PAGE_SIZE + index);
      };

      const name = document.createElement("div");
      name.className = "wme-name";
      name.textContent = file.name;

      const info = document.createElement("small");
      info.textContent = size(file);

      const label = document.createElement("label");

      const checkbox = document.createElement("input");

      checkbox.type = "checkbox";
      checkbox.checked = selected.has(file);

      checkbox.onchange = () => {

        if (checkbox.checked)
          selected.add(file);
        else
          selected.delete(file);

        refreshCount();
      };

      label.append(
        checkbox,
        document.createTextNode(" Seleccionar")
      );

      card.append(preview,name,info,label);

      grid.appendChild(card);
    });

    $("wmePage").textContent =
      "Página " + (page+1) + " de " + pages;

    $("wmePrev").disabled = page === 0;
    $("wmeNext").disabled = page >= pages-1;

    refreshCount();
  }

  let previewURL = null;

  function clearPreview() {

    const video = $("wmeViewer").querySelector("video");

    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }

    $("wmeViewer").replaceChildren();

    if (previewURL) {
      URL.revokeObjectURL(previewURL);
      previewURL = null;
    }
  }

  function openPreview(index) {

    const file = filtered[index];

    if (!file) return;

    current = index;

    clearPreview();

    $("wmeTitle").textContent = file.name;

    $("wmeDetails").textContent =
      dateLabel(file) + " · " + size(file);

    const category = type(file);

    if (category === "photo" ||
        category === "video") {

      previewURL = URL.createObjectURL(file);

      const element = document.createElement(
        category === "photo" ? "img" : "video"
      );

      if (category === "video") {
        element.controls = true;
        element.playsInline = true;
        element.preload = "metadata";
      }

      element.onerror = () => {
        $("wmeDetails").textContent =
          "Este formato no puede reproducirse " +
          "en el navegador. El original se conserva.";
      };

      element.src = previewURL;

      $("wmeViewer").appendChild(element);

    } else {

      $("wmeViewer").textContent =
        "Formato original sin vista previa compatible.";
    }

    $("wmeBack").disabled = current === 0;

    $("wmeForward").disabled =
      current >= filtered.length-1;

    if (!$("wmeDialog").open)
      $("wmeDialog").showModal();
  }

  function applySelection() {

    if ($("wlStop") && !$("wlStop").disabled) {
      alert("Espera a que termine la importación.");
      return;
    }

    const input = $("wlFiles");

    const transfer = new DataTransfer();

    selected.forEach(file => {
      transfer.items.add(file);
    });

    input.files = transfer.files;

    input.dispatchEvent(
      new Event("change",{bubbles:true})
    );

    $("wmePanel").hidden = true;

    $("wlAlbum").scrollIntoView({
      behavior:"smooth",
      block:"center"
    });
  }

  function installStyles() {

    const style = document.createElement("style");

    style.textContent = `
      #wmePanel {
        background:#F4F3EE;
        color:#183B40;
        border:1px solid #A4C3AD;
        border-radius:20px;
        padding:16px;
        margin:16px 0;
      }

      #wmePanel[hidden] {
        display:none!important;
      }

      #wmePanel h2 {
        margin:0 0 10px;
        color:#183B40;
      }

      #wmePanel button,
      #wmeDialog button {
        background:#F4F3EE;
        color:#183B40;
        border:1px solid #648C76;
        padding:10px;
        border-radius:10px;
        cursor:pointer;
        font:inherit;
      }

      #wmePanel button:disabled,
      #wmeDialog button:disabled {
        opacity:.4;
      }

      .wme-controls {
        display:flex;
        flex-wrap:wrap;
        gap:8px;
        margin:12px 0;
      }

      #wmePanel select,
      #wmeSearch {
        background:#F4F3EE;
        color:#183B40;
        border:1px solid #A4C3AD;
        border-radius:10px;
        padding:10px;
        font:inherit;
        min-width:0;
      }

      #wmeGrid {
        display:grid;
        grid-template-columns:
          repeat(auto-fill,minmax(140px,1fr));
        gap:10px;
      }

      .wme-date {
        grid-column:1/-1;
        font-size:15px;
        margin:14px 0 4px;
      }

      .wme-card {
        border:1px solid #A4C3AD;
        border-radius:12px;
        overflow:hidden;
        padding-bottom:8px;
        min-width:0;
      }

      .wme-thumb {
        position:relative;
        aspect-ratio:4/3;
        background:#183B40;
        color:#F4F3EE;
        display:flex;
        align-items:center;
        justify-content:center;
        cursor:pointer;
        overflow:hidden;
        font-size:12px;
      }

      .wme-thumb img {
        width:100%;
        height:100%;
        object-fit:cover;
      }

      .wme-play {
        position:absolute;
        background:#101D20;
        color:#F4F3EE;
        border-radius:50%;
        padding:10px 13px;
      }

      .wme-name {
        font-size:11px;
        padding:8px 6px 3px;
        overflow-wrap:anywhere;
      }

      .wme-card small,
      .wme-card label {
        display:block;
        padding:3px 6px;
        font-size:11px;
      }

      .wme-card input {
        accent-color:#648C76;
      }

      #wmeApply {
        width:100%;
        background:#183B40!important;
        color:#F4F3EE!important;
        margin-top:10px;
      }

      #wmeDialog {
        width:min(94vw,1000px);
        max-height:92vh;
        border:1px solid #648C76;
        border-radius:16px;
        background:#101D20;
        color:#F4F3EE;
        padding:16px;
      }

      #wmeDialog::backdrop {
        background:rgba(16,29,32,.85);
      }

      #wmeViewer {
        display:flex;
        justify-content:center;
        align-items:center;
        min-height:120px;
      }

      #wmeViewer img,
      #wmeViewer video {
        max-width:100%;
        max-height:65vh;
        object-fit:contain;
      }

      @media(max-width:600px) {
        #wmeGrid {
          grid-template-columns:repeat(2,minmax(0,1fr));
        }
      }
    `;

    document.head.appendChild(style);
  }

  function init() {

    const library = $("wlLibrary");

    if (!library || $("wmePanel")) return;

    installStyles();

    const panel = document.createElement("section");

    panel.id = "wmePanel";
    panel.hidden = true;

    panel.innerHTML = `
      <small>PASO OPCIONAL</small>

      <h2>Explorar memoria</h2>

      <p>
        Visualiza tus recuerdos antes de importarlos.
      </p>

      <div class="wme-controls">

        <select id="wmeType">
          <option value="all">Fotos y videos</option>
          <option value="photo">Fotografías</option>
          <option value="video">Videos</option>
          <option value="original">RAW y originales</option>
          <option value="aux">Archivos auxiliares</option>
        </select>

        <select id="wmeDate">
          <option value="all">Todas las fechas</option>
        </select>

        <select id="wmeSort">
          <option value="new">Más recientes</option>
          <option value="old">Más antiguos</option>
        </select>

        <input id="wmeSearch"
          placeholder="Buscar archivo">

      </div>

      <div class="wme-controls">

        <button id="wmeAll">
          Seleccionar visibles
        </button>

        <button id="wmeNone">
          Deseleccionar todo
        </button>

        <button id="wmeOriginals">
          Solo originales
        </button>

      </div>

      <p id="wmeCount"></p>

      <div id="wmeGrid"></div>

      <div class="wme-controls">

        <button id="wmePrev">Anterior</button>

        <span id="wmePage"></span>

        <button id="wmeNext">Siguiente</button>

      </div>

      <button id="wmeApply">
        Usar selección para importar
      </button>

      <small>
        Las fechas corresponden a la modificación
        de los archivos.
      </small>
    `;

    $("wlAnalysis").after(panel);

    const dialog = document.createElement("dialog");

    dialog.id = "wmeDialog";

    dialog.innerHTML = `
      <div class="wme-controls">
        <button id="wmeClose">Cerrar</button>
      </div>

      <h3 id="wmeTitle"></h3>

      <div id="wmeViewer"></div>

      <p id="wmeDetails"></p>

      <div class="wme-controls">
        <button id="wmeBack">Anterior</button>
        <button id="wmeForward">Siguiente</button>
      </div>
    `;

    document.body.appendChild(dialog);

    ["wlFiles","wlFolders"].forEach(id => {

      $(id).addEventListener("change",event => {

        loadFiles(Array.from(event.target.files));

      },true);
    });

    ["wmeType","wmeDate","wmeSort"]
      .forEach(id => {

        $(id).onchange = () => {
          page = 0;
          render();
        };
      });

    $("wmeSearch").oninput = () => {
      page = 0;
      render();
    };

    $("wmeAll").onclick = () => {
      filtered.forEach(file => selected.add(file));
      render();
    };

    $("wmeNone").onclick = () => {
      selected.clear();
      render();
    };

    $("wmeOriginals").onclick = () => {
      selected = new Set(
        media.filter(file => type(file) !== "aux")
      );
      render();
    };

    $("wmePrev").onclick = () => {
      page--;
      render();
    };

    $("wmeNext").onclick = () => {
      page++;
      render();
    };

    $("wmeApply").onclick = applySelection;

    $("wmeClose").onclick = () => dialog.close();

    $("wmeBack").onclick = () => {
      openPreview(current-1);
    };

    $("wmeForward").onclick = () => {
      openPreview(current+1);
    };

    dialog.addEventListener("close",clearPreview);

    $("wlClear").addEventListener("click",() => {
      loadFiles([]);
    });

    console.log("Wanders Media Explorer 13.0 — Ready");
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
