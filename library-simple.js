
/* WANDERS LIBRARY 18.0
   SIMPLE EDITION */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  let currentView = "photos";
  let requestVersion = 0;

  const views = [
    ["import", "Importar", "upload"],
    ["photos", "Todas mis fotos", "photo"],
    ["videos", "Mis videos", "video"],
    ["trips", "Mis viajes", "folder"],
    ["favorites", "Favoritos", "heart"],
    ["memories", "Mis memorias", "memory"]
  ];

  const paths = {
    upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',
    photo: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',
    video: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    folder: '<path d="M3 7V4h7l3 3h8v13H3z"/>',
    heart: '<path d="M12 21 3.5 12.5C-2 6 7 0 12 7c5-7 14-1 8.5 5.5z"/>',
    memory: '<path d="M7 2h10l4 4v16H3V6zM8 3v6m4-6v6m4-6v6"/>'
  };

  function icon(name) {
    return `<svg width="25" height="25"
      viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round">
      ${paths[name] || paths.folder}
      </svg>`;
  }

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

  async function list(query, expected) {

    const result = [];
    let pageToken = "";

    do {

      check(expected);

      const params = new URLSearchParams({
        q: query,
        pageSize: "1000",
        fields:
          "nextPageToken,files(id,name,mimeType,parents)"
      });

      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const response = await driveFetch(
        "https://www.googleapis.com/drive/v3/files?"
        + params.toString()
      );

      const data = await response.json();

      check(expected);

      result.push(...(data.files || []));

      pageToken = data.nextPageToken || "";

    } while (pageToken);

    return result;
  }

  function folderQuery(parent) {

    return "'" + parent + "' in parents"
      + " and trashed = false"
      + " and mimeType = "
      + "'application/vnd.google-apps.folder'";
  }

  function setVisible(id, show) {

    const element = $(id);

    if (element) {
      element.classList.toggle(
        "ws18-hidden", !show
      );
    }
  }

  function applyFilter(filter) {

    const button = document.querySelector(
      '[data-sg-filter="' + filter + '"]'
    );

    if (button) button.click();
  }

  function showGallery(filter) {

  setVisible("sgStudio", true);
  setVisible("mediaGallery", true);

  applyFilter(filter);

  const gallery = $("mediaGallery");

  if (gallery) {

    requestAnimationFrame(() => {

      gallery.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

    });
  }
}

    setVisible("sgStudio", true);
    setVisible("mediaGallery", true);

    applyFilter(filter);
  }

  async function openTrip(trip, expected) {

    const version = ++requestVersion;
    const info = $("ws18TripStatus");

    info.textContent =
      "Abriendo " + trip.name + "…";

    try {

      const ids = new Set();
      const pending = [trip.id];
      const visited = new Set();

      while (pending.length) {

        check(expected);

        if (version !== requestVersion) return;

        const parent = pending.shift();

        if (visited.has(parent)) continue;

        visited.add(parent);

        const entries = await list(
          "'" + parent + "' in parents"
          + " and trashed = false",
          expected
        );

        for (const file of entries) {

          if (
            file.mimeType ===
            "application/vnd.google-apps.folder"
          ) {

            pending.push(file.id);

          } else {

            ids.add(file.id);
          }
        }
      }

      check(expected);

      if (version !== requestVersion) return;

      showGallery("all");

      const gallery = $("mediaGallery");

      let count = 0;

      for (const card of gallery.children) {

        const matches =
          ids.has(card.dataset.fileId);

        card.classList.toggle(
          "ws18-trip-hidden", !matches
        );

        if (matches) count++;
      }

      info.textContent =
        trip.name + " · " + count
        + " archivos en la galería";

    } catch (error) {

      if (version === requestVersion) {
        info.textContent = error.message;
      }
    }
  }

  async function loadTrips() {

    const expected = token();
    const version = ++requestVersion;

    const container = $("ws18Trips");
    const info = $("ws18TripStatus");

    container.replaceChildren();

    if (!expected) {

      info.textContent =
        "Conecta Google Drive primero.";

      return;
    }

    info.textContent = "Buscando tus viajes…";

    try {

      const roots = await list(
        "trashed = false and mimeType = "
        + "'application/vnd.google-apps.folder'"
        + " and name = 'Wanders Studio'",
        expected
      );

      const trips = [];

      for (const root of roots) {

        const folders = await list(
          folderQuery(root.id), expected
        );

        const originals = folders.find(
          file =>
            file.name.toLowerCase() === "originales"
        );

        if (!originals) continue;

        const years = await list(
          folderQuery(originals.id), expected
        );

        for (const year of years) {

          const entries = await list(
            folderQuery(year.id), expected
          );

          for (const trip of entries) {

            trips.push({
              ...trip,
              year: year.name
            });
          }
        }
      }

      check(expected);

      if (version !== requestVersion) return;

      trips.sort((a,b) =>
        b.year.localeCompare(a.year)
        || a.name.localeCompare(b.name)
      );

      for (const trip of trips) {

        const button =
          document.createElement("button");

        button.className = "ws18-trip";

        button.innerHTML =
          icon("folder")
          + "<strong></strong><small></small>";

        button.querySelector("strong")
          .textContent = trip.name;

        button.querySelector("small")
          .textContent = trip.year;

        button.onclick = () =>
          openTrip(trip, expected);

        container.appendChild(button);
      }

      info.textContent = trips.length
        ? trips.length + " viajes encontrados."
        : "Todavía no hay viajes respaldados.";

    } catch (error) {

      if (version === requestVersion) {
        info.textContent = error.message;
      }
    }
  }

  function switchView(view) {

    requestVersion++;

    currentView = view;

    document.querySelectorAll(
      "[data-ws18-view]"
    ).forEach(button => {

      const active =
        button.dataset.ws18View === view;

      button.classList.toggle("active", active);

      button.setAttribute(
        "aria-pressed", String(active)
      );
    });

    document.querySelectorAll(
      ".ws18-trip-hidden"
    ).forEach(card => {

      card.classList.remove(
        "ws18-trip-hidden"
      );
    });

    [
      "wlLibrary",
      "wmoPanel",
      "wscPanel",
      "sgStudio",
      "mediaGallery",
      "ws18Travel"
    ].forEach(id => setVisible(id, false));

    if (view === "import") {

      setVisible("wlLibrary", true);

    } else if (view === "photos") {

      showGallery("image");

    } else if (view === "videos") {

      showGallery("video");

    } else if (view === "favorites") {

      showGallery("favorites");

    } else if (view === "memories") {

      setVisible("wmoPanel", true);

      if (token()) $("wmoLoad")?.click();

    } else if (view === "trips") {

      setVisible("ws18Travel", true);

      loadTrips();

    } else if (view === "advanced") {

      setVisible("wscPanel", true);
      setVisible("sgStudio", true);
      setVisible("mediaGallery", true);

      applyFilter("all");
    }
  }

  function installStyles() {

    const style =
      document.createElement("style");

    style.textContent = `

      .ws18-hidden,
      .ws18-trip-hidden {
        display:none!important;
      }

      #ws18Panel {
        background:#F4F3EE;
        color:#183B40;
        padding:20px;
        border-radius:20px;
        margin:16px 0;
      }

      #ws18Panel h2 {
        color:#183B40;
        margin:0 0 6px;
      }

      #ws18Panel p {
        color:#183B40;
        font-size:13px;
        margin:0 0 16px;
      }

      #ws18Navigation,
      #ws18Trips {
        display:grid;
        grid-template-columns:
          repeat(3,minmax(0,1fr));
        gap:10px;
      }

      #ws18Navigation button,
      .ws18-trip {
        display:flex;
        flex-direction:column;
        align-items:flex-start;
        justify-content:center;
        gap:9px;
        min-height:90px;
        background:#A4C3AD!important;
        color:#183B40!important;
        border:1px solid transparent!important;
        border-radius:14px;
        padding:14px;
        text-align:left;
        font-family:inherit;
        cursor:pointer;
      }

      #ws18Navigation button.active {
        background:#648C76!important;
        color:#101D20!important;
        border-color:#183B40!important;
      }

      #ws18Navigation strong {
        font-size:13px;
      }

      #ws18Advanced {
        background:transparent!important;
        color:#183B40!important;
        border:0!important;
        margin-top:15px;
        padding:8px 0;
        font-size:12px;
      }

      #ws18Travel {
        background:#F4F3EE;
        color:#183B40;
        padding:18px;
        border-radius:18px;
        margin-bottom:16px;
      }

      .ws18-trip small {
        font-size:11px;
      }

      @media(max-width:767px) {

        #ws18Panel {
          padding:14px;
        }

        #ws18Navigation,
        #ws18Trips {
          grid-template-columns:
            repeat(2,minmax(0,1fr));
        }

        #ws18Navigation button {
          min-height:82px;
          padding:12px;
        }
      }
    `;
style.textContent += `

  #library #mediaGallery {
    scroll-margin-top: 90px;
  }

  #library #sgStudio .sg-stats,
  #library #sgStudio .sg-heading {
    display: none !important;
  }

  #library #sgStudio {
    margin: 8px 0 !important;
  }

  #library #ws18Panel {
    margin: 12px 0 !important;
  }

`;
    document.head.appendChild(style);
  }

  function init() {

    if ($("ws18Panel")) return;

    const gallery = $("mediaGallery");
    const library = $("library");

    if (
      !gallery || !library ||
      !$("wlLibrary") || !$("wmoPanel") ||
      !$("sgStudio")
    ) return;

    installStyles();

    const panel =
      document.createElement("section");

    panel.id = "ws18Panel";

    panel.innerHTML = `
      <h2>Mi biblioteca</h2>
      <p>Todas tus aventuras en un solo lugar.</p>
      <div id="ws18Navigation"></div>
      <button id="ws18Advanced">
        Herramientas avanzadas
      </button>
    `;

    const travel =
      document.createElement("section");

    travel.id = "ws18Travel";

    travel.innerHTML = `
      <h3>Mis viajes</h3>
      <p id="ws18TripStatus"></p>
      <div id="ws18Trips"></div>
    `;

    const candidates = [
      $("wlLibrary"),
      $("wmoPanel"),
      $("sgStudio"),
      $("wscPanel")
    ].filter(Boolean);

    const first = candidates.sort((a,b) =>
      a.compareDocumentPosition(b) & 4 ? -1 : 1
    )[0];

    first.before(panel);
    panel.after(travel);

    for (const [view,label,symbol] of views) {

      const button =
        document.createElement("button");

      button.dataset.ws18View = view;

      button.innerHTML =
        icon(symbol) + "<strong></strong>";

      button.querySelector("strong")
        .textContent = label;

      button.onclick = () => switchView(view);

      $("ws18Navigation").appendChild(button);
    }

    $("ws18Advanced").onclick = () =>
      switchView("advanced");

    let previousToken = token();

    setInterval(() => {

      const nextToken = token();

      if (previousToken !== nextToken) {

        previousToken = nextToken;

        switchView(currentView);
      }

    }, 1000);

    switchView("photos");

    console.log(
      "Wanders Library 18.0 — Simple Edition Ready"
    );
  }

  function start() {

    let attempts = 0;

    const timer = setInterval(() => {

      init();

      if ($("ws18Panel") || ++attempts >= 100) {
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
