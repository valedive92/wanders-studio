
/* WANDERS LIBRARY 19.0
   PERSONAL EDITION */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const FOLDER =
    "application/vnd.google-apps.folder";

  let view = "home";
  let generation = 0;
  let tripIds = null;
  let selectedTrip = null;

  const sections = [
    ["import", "Importar", "Cámara, SD o iPhone", "upload"],
    ["photos", "Todas mis fotos", "Tu colección", "photo"],
    ["videos", "Mis videos", "Todos tus clips", "video"],
    ["trips", "Mis viajes", "Por destino", "folder"],
    ["favorites", "Favoritos", "Tus mejores momentos", "heart"],
    ["memories", "Mis memorias", "Respaldos originales", "memory"]
  ];

  const icons = {
    upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',
    photo: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',
    video: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    folder: '<path d="M3 7V4h7l3 3h8v13H3z"/>',
    heart: '<path d="M12 21 3.5 12.5C-2 6 7 0 12 7c5-7 14-1 8.5 5.5z"/>',
    memory: '<path d="M7 2h10l4 4v16H3V6zM8 3v6m4-6v6m4-6v6"/>'
  };

  function icon(name) {
    return `<svg width="30" height="30"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round">
      ${icons[name] || icons.folder}
      </svg>`;
  }

  function token() {
    return typeof driveToken !== "undefined"
      ? driveToken : null;
  }

  function check(expected, run) {

    if (!expected || token() !== expected) {
      throw new Error(
        "Conecta nuevamente Google Drive."
      );
    }

    if (run !== generation) {
      throw new Error("Vista cancelada.");
    }
  }

  function show(id, value) {

    const element = $(id);

    if (element) {
      element.classList.toggle(
        "ws19-hidden", !value
      );
    }
  }

  function scrollTop() {

    window.scrollTo(0, 0);

    const main = document.querySelector("main");

    if (main) main.scrollTop = 0;

    $("library").scrollTop = 0;
  }

  function installStyles() {

    const style = document.createElement("style");

    style.textContent = `

      #library .ws19-hidden,
      #library .ws19-excluded {
        display:none!important;
      }

      #ws19Home,
      #ws19Header,
      #ws19Trips {
        color:#183B40;
        margin:16px 0;
      }

      #ws19Navigation,
      #ws19TripGrid {
        display:grid;
        grid-template-columns:
          repeat(3,minmax(0,1fr));
        gap:12px;
      }

      #ws19Navigation button,
      #ws19TripGrid button {
        background:#A4C3AD!important;
        color:#183B40!important;
        border:1px solid #648C76!important;
        border-radius:18px;
        padding:18px;
        min-height:120px;
        display:flex;
        flex-direction:column;
        align-items:flex-start;
        justify-content:center;
        text-align:left;
        gap:9px;
        font-family:inherit;
        cursor:pointer;
      }

      #ws19Navigation strong {
        font-size:15px;
      }

      #ws19Navigation small {
        font-size:11px;
      }

      #ws19Advanced,
      #ws19Back,
      #ws19Reload,
      #ws19TripImport,
      #ws19GalleryTools {
        background:#F4F3EE!important;
        color:#183B40!important;
        border:1px solid #648C76!important;
        border-radius:12px;
        padding:10px 14px;
        margin:8px 4px 8px 0;
        font-family:inherit;
        cursor:pointer;
      }

      #ws19Header h2 {
        margin:10px 0;
      }

      #library #sgStudio .sg-stats {
        display:none!important;
      }

      #library #mediaGallery {
        margin-top:12px;
      }

      #ws19TripStatus {
        font-size:13px;
      }

      #ws19Home h2 {
        font-size:26px;
        margin-bottom:6px;
      }

      @media(max-width:767px) {

        #ws19Navigation,
        #ws19TripGrid {
          grid-template-columns:
            repeat(2,minmax(0,1fr));
          gap:9px;
        }

        #ws19Navigation button,
        #ws19TripGrid button {
          padding:14px;
          min-height:112px;
        }

        #ws19Navigation strong {
          font-size:13px;
        }

        #library #mediaGallery {
          grid-template-columns:
            repeat(2,minmax(0,1fr));
        }
      }

    `;

    document.head.appendChild(style);
  }

  function organizePanels() {

    const library = $("library");

    if (!library) return;

    const ids = [
      "drivePanel",
      "wlLibrary",
      "wmoPanel",
      "wscPanel",
      "sgStudio",
      "wcsPanel",
      "mediaGallery"
    ];

    for (const id of ids) {

      const element = $(id);

      if (!element) continue;

      if (element.parentElement !== library) {
        library.appendChild(element);
      }
    }

    const gallery = $("mediaGallery");
    const studio = $("sgStudio");

    if (gallery && studio) {
      gallery.before(studio);
    }
  }

  function applyFilter(filter) {

    const button = document.querySelector(
      '[data-sg-filter="' + filter + '"]'
    );

    if (button) {
      button.click();
      return true;
    }

    return false;
  }

  function resetGalleryFilters() {

    const search = $("gallerySearch");
    const type = $("galleryType");
    const smartSearch = $("sgSearch");
    const folder = $("sgFolder");

    if (search) {

      search.value = "";

      search.dispatchEvent(
        new Event("input", {bubbles:true})
      );
    }

    if (type) {

      type.value = "all";

      type.dispatchEvent(
        new Event("change", {bubbles:true})
      );
    }

    if (smartSearch) {

      smartSearch.value = "";

      smartSearch.dispatchEvent(
        new Event("input", {bubbles:true})
      );
    }

    if (folder) {

      folder.value = "all";

      folder.dispatchEvent(
        new Event("change", {bubbles:true})
      );
    }

    applyFilter("all");
  }

  function filterCards() {

    const gallery = $("mediaGallery");

    if (!gallery) return;

    let count = 0;

    for (const card of gallery.children) {

      if (!card.dataset.fileId) continue;

      const type = card.dataset.type || "";

      let visible = true;

      if (view === "photos") {
        visible = type.startsWith("image");
      }

      if (view === "videos") {
        visible = type.startsWith("video");
      }

      if (view === "trip") {
        visible = !!tripIds?.has(
          card.dataset.fileId
        );
      }

      card.classList.toggle(
        "ws19-excluded", !visible
      );

      if (visible &&
          !card.hidden &&
          card.style.display !== "none") {
        count++;
      }
    }

    if (
      ["photos","videos","favorites","trip"]
        .includes(view)
    ) {

      $("ws19Count").textContent =
        count + " archivos visibles";
    }
  }

  function importBusy() {

    const stop = $("wlStop");

    return !!stop && !stop.disabled;
  }

  function navigate(next) {

    if (view === "import" &&
        next !== "import" &&
        importBusy()) {

      alert(
        "Hay un respaldo en curso. " +
        "Espera a que termine o detenlo primero."
      );

      return;
    }

    generation++;

    view = next;

    if (next !== "trip") {
      tripIds = null;
    }

    organizePanels();

    [
      "ws19Home",
      "ws19Header",
      "ws19Trips",
      "drivePanel",
      "wlLibrary",
      "wmoPanel",
      "wscPanel",
      "sgStudio",
      "wcsPanel",
      "mediaGallery",
      "ws19GalleryTools",
      "ws19TripImport",
      "ws19Reload"
    ].forEach(id => show(id, false));

    const titles = {
      import: "Importar recuerdos",
      photos: "Todas mis fotos",
      videos: "Mis videos",
      trips: "Mis viajes",
      favorites: "Favoritos",
      memories: "Mis memorias",
      advanced: "Herramientas avanzadas",
      trip: selectedTrip?.name || "Viaje"
    };

    $("ws19Title").textContent =
      titles[next] || "Mi biblioteca";

    $("ws19Count").textContent = "";

    if (next === "home") {

      show("ws19Home", true);
      show("drivePanel", true);

    } else {

      show("ws19Header", true);
    }

    if (next === "import") {

      show("wlLibrary", true);

    } else if (next === "memories") {

      show("wmoPanel", true);

      if (token()) $("wmoLoad")?.click();

    } else if (next === "advanced") {

      show("drivePanel", true);
      show("wscPanel", true);
      show("wcsPanel", true);
      show("sgStudio", true);
      show("mediaGallery", true);

      resetGalleryFilters();

    } else if (next === "trips") {

      show("ws19Trips", true);

      loadTrips();

    } else if (
      ["photos","videos","favorites","trip"]
        .includes(next)
    ) {

      show("mediaGallery", true);
      show("ws19GalleryTools", true);
      show("ws19Reload", true);

      resetGalleryFilters();

      if (next === "photos") {
        applyFilter("image");
      }

      if (next === "videos") {
        applyFilter("video");
      }

      if (next === "favorites") {

        const found =
          applyFilter("favorites") ||
          applyFilter("favorite");

        if (!found) {

          show("mediaGallery", false);

          $("ws19Count").textContent =
            "Abre las herramientas de galería " +
            "para consultar tus favoritos.";

          show("sgStudio", true);
        }
      }

      if (next === "trip") {
        show("ws19TripImport", true);
      }
    }

    if (!token() && next !== "home") {
      show("drivePanel", true);
    }

    filterCards();

    scrollTop();
  }

  async function list(query, expected, run) {

    const result = [];

    let pageToken = "";

    do {

      check(expected, run);

      const params = new URLSearchParams({
        q: query,
        pageSize: "1000",
        fields:
          "nextPageToken,files(id,name,mimeType)"
      });

      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const response = await driveFetch(
        "https://www.googleapis.com/drive/v3/files?"
        + params.toString()
      );

      const data = await response.json();

      check(expected, run);

      result.push(...(data.files || []));

      pageToken = data.nextPageToken || "";

    } while (pageToken);

    return result;
  }

  function folders(parent, expected, run) {

    return list(
      "'" + parent + "' in parents" +
      " and trashed = false" +
      " and mimeType = '" + FOLDER + "'",
      expected, run
    );
  }

  async function loadTrips() {

    const expected = token();
    const run = generation;

    const grid = $("ws19TripGrid");
    const status = $("ws19TripStatus");

    grid.replaceChildren();

    if (!expected) {

      status.textContent =
        "Conecta Google Drive primero.";

      return;
    }

    status.textContent = "Buscando tus viajes…";

    try {

      const roots = await list(
        "trashed = false" +
        " and mimeType = '" + FOLDER + "'" +
        " and name = 'Wanders Studio'",
        expected, run
      );

      const trips = new Map();

      for (const root of roots) {

        const originals = (
          await folders(root.id, expected, run)
        ).filter(item =>
          item.name.trim().toLowerCase()
          === "originales"
        );

        for (const original of originals) {

          const years = await folders(
            original.id, expected, run
          );

          for (const year of years) {

            const destinations = await folders(
              year.id, expected, run
            );

            for (const trip of destinations) {

              const key = JSON.stringify([
                year.name,
                trip.name.trim().toLowerCase()
              ]);

              if (!trips.has(key)) {

                trips.set(key, {
                  name: trip.name,
                  year: year.name,
                  ids: []
                });
              }

              trips.get(key).ids.push(trip.id);
            }
          }
        }
      }

      check(expected, run);

      const ordered = [...trips.values()]
        .sort((a,b) =>
          b.year.localeCompare(a.year) ||
          a.name.localeCompare(b.name)
        );

      for (const trip of ordered) {

        const button =
          document.createElement("button");

        button.innerHTML =
          icon("folder") +
          "<strong></strong><small></small>";

        button.querySelector("strong")
          .textContent = trip.name;

        button.querySelector("small")
          .textContent = trip.year;

        button.onclick = () => openTrip(trip);

        grid.appendChild(button);
      }

      status.textContent = ordered.length
        ? ordered.length + " viajes"
        : "Todavía no tienes viajes respaldados.";

    } catch (error) {

      if (run === generation) {
        status.textContent = error.message;
      }
    }
  }

  async function openTrip(trip) {

    const expected = token();
    const run = ++generation;

    const status = $("ws19TripStatus");

    status.textContent =
      "Abriendo " + trip.name + "…";

    try {

      const ids = new Set();
      const pending = [...trip.ids];
      const visited = new Set();

      while (pending.length) {

        check(expected, run);

        const parent = pending.shift();

        if (visited.has(parent)) continue;

        visited.add(parent);

        const entries = await list(
          "'" + parent + "' in parents" +
          " and trashed = false",
          expected, run
        );

        for (const file of entries) {

          if (file.mimeType === FOLDER) {

            pending.push(file.id);

          } else {

            ids.add(file.id);
          }
        }
      }

      check(expected, run);

      selectedTrip = trip;
      tripIds = ids;

      navigate("trip");

    } catch (error) {

      if (run === generation) {
        status.textContent = error.message;
      }
    }
  }

  function importToTrip() {

    if (!selectedTrip) return;

    navigate("import");

    if ($("wlAlbum")) {
      $("wlAlbum").value = selectedTrip.name;
    }

    if ($("wlYear")) {

      const year = selectedTrip.year;

      if (![...$("wlYear").options]
        .some(option => option.value === year)) {

        $("wlYear").add(
          new Option(year,year)
        );
      }

      $("wlYear").value = year;
    }
  }

  function init() {

    if ($("ws19Home")) return true;

    const library = $("library");

    if (
      !library ||
      !$("mediaGallery") ||
      !$("wlLibrary") ||
      !$("wmoPanel") ||
      !$("sgStudio") ||
      !$("wscPanel")
    ) return false;

    installStyles();

    const home =
      document.createElement("section");

    home.id = "ws19Home";

    home.innerHTML = `
      <h2>Mi biblioteca</h2>
      <p>Todas tus aventuras en un solo lugar.</p>
      <div id="ws19Navigation"></div>
      <button id="ws19Advanced">
        Herramientas avanzadas
      </button>
    `;

    const header =
      document.createElement("section");

    header.id = "ws19Header";

    header.innerHTML = `
      <button id="ws19Back">
        Volver a mi biblioteca
      </button>

      <h2 id="ws19Title"></h2>
      <p id="ws19Count"></p>

      <button id="ws19Reload">
        Actualizar
      </button>

      <button id="ws19GalleryTools">
        Álbumes y herramientas
      </button>

      <button id="ws19TripImport">
        Importar a este viaje
      </button>
    `;

    const trips =
      document.createElement("section");

    trips.id = "ws19Trips";

    trips.innerHTML = `
      <p id="ws19TripStatus"></p>
      <div id="ws19TripGrid"></div>
    `;

    library.prepend(home, header, trips);

    for (const [id,label,desc,symbol]
         of sections) {

      const button =
        document.createElement("button");

      button.innerHTML =
        icon(symbol) +
        "<strong></strong><small></small>";

      button.querySelector("strong")
        .textContent = label;

      button.querySelector("small")
        .textContent = desc;

      button.onclick = () => navigate(id);

      $("ws19Navigation").appendChild(button);
    }

    $("ws19Back").onclick = () => {

      if (view === "trip") {

        navigate("trips");

      } else {

        navigate("home");
      }
    };

    $("ws19Advanced").onclick = () =>
      navigate("advanced");

    $("ws19GalleryTools").onclick = () => {

      const studio = $("sgStudio");

      if (studio) {

        studio.classList.toggle(
          "ws19-hidden"
        );
      }
    };

    $("ws19TripImport").onclick =
      importToTrip;

    $("ws19Reload").onclick = async () => {

      if (!token()) return;

      const button = $("ws19Reload");

      button.disabled = true;

      try {

        await loadDriveGallery();

        if (view === "trip" && selectedTrip) {

          await openTrip(selectedTrip);

        } else {

          navigate(view);
        }

      } catch (error) {

        alert(error.message);

      } finally {

        button.disabled = false;
      }
    };

    for (const child of [...library.children]) {

      if (
        child.tagName === "H2" ||
        child.tagName === "P" ||
        child.querySelector("#gallerySearch")
      ) {

        child.classList.add("ws19-hidden");
      }
    }

    organizePanels();

    const observer = new MutationObserver(() => {

      filterCards();

    });

    observer.observe($("mediaGallery"), {
      childList: true
    });

    let previousToken = token();

    setInterval(() => {

      const nextToken = token();

      if (nextToken !== previousToken) {

        previousToken = nextToken;

        generation++;

        tripIds = null;
        selectedTrip = null;

        if (!importBusy()) {
          navigate("home");
        }
      }

      if (
        $("wcsPanel") &&
        $("wcsPanel").parentElement !== library
      ) {

        library.appendChild($("wcsPanel"));

        show(
          "wcsPanel",
          view === "advanced"
        );
      }

    }, 1000);

    navigate("home");

    console.log(
      "Wanders Library 19.0 — Personal Edition Ready"
    );

    return true;
  }

  function start() {

    let attempts = 0;

    const timer = setInterval(() => {

      if (init() || ++attempts >= 150) {
        clearInterval(timer);
      }

    }, 100);
  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded", start
    );

  } else {

    start();
  }

})();
