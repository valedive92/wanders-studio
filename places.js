// ==========================================
// WANDERS — LUGARES DE BUCEO
// Un lugar por archivo, o por fecha (todo ese día).
// ==========================================

(() => {

  "use strict";

  const KEY = "wanders-places-v1";

  const DEFAULTS = [
    "Cozumel", "Cancún", "Cabo Pulmo", "Manzanillo", "Komodo", "África"
  ];

  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY));

      return {
        names: Array.isArray(data?.names) ? data.names : [],
        byDate: data?.byDate && typeof data.byDate === "object" ? data.byDate : {},
        byFile: data?.byFile && typeof data.byFile === "object" ? data.byFile : {}
      };
    } catch (_) {
      return {names: [], byDate: {}, byFile: {}};
    }
  }

  function write(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {}

    document.dispatchEvent(new CustomEvent("wanders-places-changed"));
  }

  function list() {
    const data = read();
    const used = [...Object.values(data.byDate), ...Object.values(data.byFile)];

    return [...new Set([...DEFAULTS, ...data.names, ...used])].filter(Boolean);
  }

  function placeOf(id, date) {
    const data = read();

    return data.byFile[id] || (date && data.byDate[date]) || "";
  }

  // items: [{id, date}] · place "" quita el lugar · wholeDay aplica a todo el día.
  function assign(items, place, wholeDay) {
    const data = read();

    if (place && !DEFAULTS.includes(place) && !data.names.includes(place)) {
      data.names.push(place);
    }

    items.forEach(({id, date}) => {
      if (place) {
        data.byFile[id] = place;
        if (wholeDay && date) data.byDate[date] = place;
      } else {
        delete data.byFile[id];
        if (date) delete data.byDate[date];
      }
    });

    write(data);
  }

  function ask(items, done) {
    if (!items.length || typeof window.wandersSimpleModal !== "function") return;

    const body = document.createElement("div");
    let chosen = "";

    body.style.cssText = "display:grid;gap:10px;";

    const grid = document.createElement("div");

    grid.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;";

    const other = document.createElement("input");

    other.type = "text";
    other.placeholder = "Otro lugar (ej. Raja Ampat)";
    other.style.cssText =
      "padding:12px;border-radius:12px;border:1px solid #A4C3AD;font:inherit;background:#fff;color:#183B40;";

    const buttons = [];

    const paint = () => buttons.forEach(([name, b]) => {
      const on = name === chosen;

      b.style.background = on ? "#183B40" : "#F4F3EE";
      b.style.color = on ? "#F4F3EE" : "#183B40";
    });

    list().forEach(name => {
      const b = document.createElement("button");

      b.type = "button";
      b.textContent = name;
      b.style.cssText =
        "padding:12px;border-radius:12px;border:1px solid #A4C3AD;font:inherit;cursor:pointer;";
      b.onclick = event => {
        event.stopPropagation();
        chosen = name;
        other.value = "";
        paint();
      };
      buttons.push([name, b]);
      grid.appendChild(b);
    });

    other.oninput = () => { chosen = other.value.trim(); paint(); };

    const days = new Set(items.map(item => item.date).filter(Boolean));
    const dayRow = document.createElement("label");
    const dayCheck = document.createElement("input");

    dayRow.style.cssText = "display:flex;gap:10px;align-items:center;font-size:14px;";
    dayCheck.type = "checkbox";
    dayCheck.checked = true;
    dayRow.append(
      dayCheck,
      document.createTextNode(
        days.size
          ? "Aplicar a todos los archivos de " + (days.size === 1 ? "ese día" : "esos " + days.size + " días")
          : "Aplicar a los archivos seleccionados"
      )
    );

    body.append(grid, other, days.size ? dayRow : document.createElement("span"));

    window.wandersSimpleModal(
      "Lugar de buceo · " + items.length + " archivo(s)",
      body,
      [
        ["Cancelar", false],
        ["Quitar lugar", false, () => { assign(items, "", true); done && done(); }],
        ["Guardar", true, () => {
          const place = (other.value.trim() || chosen).trim();

          if (!place) return;

          assign(items, place, dayCheck.checked);
          done && done();
        }]
      ]
    );
  }

  window.wandersPlaces = {list, placeOf, assign, ask, KEY};

})();
