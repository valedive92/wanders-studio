
/* WANDERS LIBRARY 16.0
   SMART CLEANUP - SAFE ANALYSIS */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const API = "https://www.googleapis.com/drive/v3/files";
  const FOLDER = "application/vnd.google-apps.folder";

  let busy = false;

  function token() {
    return typeof driveToken !== "undefined"
      ? driveToken : null;
  }

  function check(expected) {
    if (!expected || token() !== expected) {
      throw new Error("Reconecta Google Drive.");
    }
  }

  function size(bytes) {
    return bytes >= 1e9
      ? (bytes / 1e9).toFixed(2) + " GB"
      : (bytes / 1e6).toFixed(2) + " MB";
  }

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  async function children(id, expected) {
    let result = [];
    let page = "";

    do {
      check(expected);

      const params = new URLSearchParams({
        q: "'" + id + "' in parents and trashed = false",
        fields: "nextPageToken,files(id,name,mimeType,size,sha256Checksum,md5Checksum,parents)",
        pageSize: "1000"
      });

      if (page) params.set("pageToken", page);

      const response = await fetch(API + "?" + params, {
        headers: {
          Authorization: "Bearer " + expected
        }
      });

      check(expected);

      if (!response.ok) {
        throw new Error("Drive: " + response.status);
      }

      const data = await response.json();

      result.push(...(data.files || []));
      page = data.nextPageToken || "";

    } while (page);

    return result;
  }

  async function folders(id, expected) {
    return (await children(id, expected))
      .filter(file => file.mimeType === FOLDER);
  }

  async function walk(id, expected, visited) {
    if (visited.has(id)) return [];
    visited.add(id);

    const result = [];

    for (const file of await children(id, expected)) {
      check(expected);

      if (file.mimeType === FOLDER) {
        result.push(
          ...await walk(file.id, expected, visited)
        );
      } else {
        result.push(file);
      }
    }

    return result;
  }

  function line(parent, value, strong = false) {
    const element = document.createElement(
      strong ? "h3" : "p"
    );

    element.textContent = value;
    parent.appendChild(element);
  }

  async function analyze() {
    if (busy) return;

    const expected = token();

    if (!expected) {
      $("wscStatus").textContent =
        "Conecta Google Drive primero.";
      return;
    }

    busy = true;
    $("wscAnalyze").disabled = true;
    $("wscResults").replaceChildren();

    try {
      $("wscStatus").textContent =
        "Buscando memorias...";

      const roots = (await folders("root", expected))
        .filter(f => normalize(f.name) === "wanders studio");

      const memories = [];

      for (const root of roots) {
        const originals = (await folders(root.id, expected))
          .filter(f => normalize(f.name) === "originales");

        for (const original of originals) {
          for (const year of await folders(original.id, expected)) {
            for (const trip of await folders(year.id, expected)) {
              for (const camera of await folders(trip.id, expected)) {
                for (const card of await folders(camera.id, expected)) {

                  memories.push({
                    id: card.id,
                    name: card.name,
                    trip: trip.name,
                    camera: camera.name,
                    year: year.name
                  });

                }
              }
            }
          }
        }
      }

      const groups = new Map();

      for (const memory of memories) {

        const key = [
          memory.trip,
          memory.camera,
          memory.name
        ].map(normalize).join("|");

        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(memory);
      }

      let duplicateCount = 0;
      let duplicateBytes = 0;
      let repeatedGroups = 0;
      let unverified = 0;

      const results = $("wscResults");

      for (const group of groups.values()) {
        check(expected);

        if (group.length < 2) continue;

        repeatedGroups++;

        $("wscStatus").textContent =
          "Comparando " + group[0].trip + "...";

        const hashes = new Map();
        const visited = new Set();

        const section = document.createElement("div");
        section.className = "wscGroup";

        line(
          section,
          group[0].trip + " · " + group[0].camera,
          true
        );

        let total = 0;
        let copies = 0;
        let bytes = 0;
        let unknown = 0;

        for (const memory of group) {
          const files = await walk(
            memory.id, expected, visited
          );

          line(
            section,
            memory.year + " · " +
            files.length + " archivos"
          );

          for (const file of files) {
            total++;

            if (!file.sha256Checksum || !file.size) {
              unknown++;
              continue;
            }

            const key =
              file.sha256Checksum + ":" + file.size;

            if (!hashes.has(key)) {
              hashes.set(key, file);
            } else {
              copies++;
              bytes += Number(file.size);
            }
          }
        }

        duplicateCount += copies;
        duplicateBytes += bytes;
        unverified += unknown;

        line(section, "Archivos analizados: " + total);
        line(section, "Copias exactas: " + copies);
        line(section, "Espacio recuperable: " + size(bytes));
        line(section, "Sin verificar: " + unknown);

        results.appendChild(section);
      }

      check(expected);

      $("wscStatus").textContent =
        "Análisis terminado. Ningún archivo modificado.";

      $("wscSummary").textContent =
        repeatedGroups + " memorias posiblemente repetidas · " +
        duplicateCount + " copias exactas · " +
        size(duplicateBytes) + " recuperables · " +
        unverified + " sin verificar";

    } catch (error) {
      $("wscResults").replaceChildren();
      $("wscSummary").textContent = "";
      $("wscStatus").textContent = error.message;
    } finally {
      busy = false;
      $("wscAnalyze").disabled = false;
    }
  }

  function init() {
    if ($("wscPanel")) return;

    const gallery = $("wmoMemories") || $("wlLibrary");

    if (!gallery) return;

    const panel = document.createElement("section");

    panel.id = "wscPanel";

    panel.innerHTML = `
      <small>HERRAMIENTA AVANZADA</small>
      <h2>Smart Cleanup</h2>
      <p>Organiza tus memorias y detecta copias exactas.</p>

      <button id="wscAnalyze">
        Analizar duplicados
      </button>

      <p id="wscStatus">
        Listo para analizar.
      </p>

      <p id="wscSummary"></p>
      <div id="wscResults"></div>
    `;

    const style = document.createElement("style");

    style.textContent = `
      #wscPanel {
        padding:20px;
        margin:18px 0;
        border:1px solid #A4C3AD;
        border-radius:20px;
        background:#F4F3EE;
        color:#183B40;
      }

      #wscPanel button {
        background:#183B40;
        color:#F4F3EE;
        border:0;
        border-radius:12px;
        padding:13px 18px;
        font:inherit;
        cursor:pointer;
      }

      #wscPanel button:disabled {
        opacity:.5;
      }

      #wscSummary {
        font-weight:600;
        overflow-wrap:anywhere;
      }

      .wscGroup {
        border:1px solid #A4C3AD;
        border-radius:14px;
        padding:14px;
        margin:10px 0;
      }

      .wscGroup p {
        font-size:13px;
        margin:6px 0;
      }
    `;

    document.head.appendChild(style);
    gallery.before(panel);

    $("wscAnalyze").onclick = analyze;

    console.log(
      "Wanders Smart Cleanup 16.0 — Ready"
    );
  }

  function start() {
    let attempts = 0;

    const timer = setInterval(() => {
      init();

      if ($("wscPanel") || ++attempts >= 40) {
        clearInterval(timer);
      }
    }, 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }

})();
