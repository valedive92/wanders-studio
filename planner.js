/* ==========================================
   WANDERS — PLANEADOR DE INSTAGRAM
   Calendario, vista previa del feed e ideas de contenido.
   Todo se guarda en este navegador (y en el respaldo diario).
========================================== */

(() => {
  "use strict";

  const KEY = "wanders-planner-v1";
  const STATUS = [
    ["idea", "Idea"],
    ["editando", "Editando"],
    ["listo", "Listo"],
    ["publicado", "Publicado"]
  ];
  const FORMATS = ["Foto", "Carrusel", "Reel", "Historia"];
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DAYS = ["L", "M", "X", "J", "V", "S", "D"];

  const IDEAS = [
    ["Especie de la semana", "Carrusel: foto principal, 3 datos curiosos y dónde la viste. Tono educativo y casual.", "Carrusel"],
    ["Un día de buceo en…", "Reel corto: preparación, entrada al agua y el mejor momento. 15 a 30 segundos, con música suave.", "Reel"],
    ["Antes y después del color", "Foto con el color original de la cámara contra la editada. Muestra que el agua tiene colores reales.", "Carrusel"],
    ["Mi mejor foto del viaje", "Una sola foto fuerte con un caption breve y el lugar. Menos es más.", "Foto"],
    ["Cómo la tomé", "Foto + datos de la toma: profundidad, lente, luz y un consejo para quien quiera intentarlo.", "Carrusel"],
    ["Detrás de cámaras", "Historia con el equipo, la lancha, la preparación o el desayuno antes de bucear.", "Historia"],
    ["Pregunta a tu comunidad", "Historia con una pregunta: ¿qué animal te gustaría ver? Genera conversación.", "Historia"],
    ["Conservación en 1 minuto", "Reel o carrusel con un dato claro sobre cuidar el arrecife y una acción pequeña.", "Reel"],
    ["Mini guía de un sitio de buceo", "Carrusel: cuándo ir, qué se ve, nivel recomendado y un tip local.", "Carrusel"],
    ["Recuerdo del año", "Resumen de fin de año: 9 fotos, un reel de los mejores momentos y un agradecimiento.", "Carrusel"]
  ];

  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };

  let data = load();
  let tab = "calendar";
  let cursor = new Date();
  cursor.setDate(1);

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      return { posts: Array.isArray(d?.posts) ? d.posts : [], mine: Array.isArray(d?.mine) ? d.mine : [] };
    } catch (_) {
      return { posts: [], mine: [] };
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (_) {
      alert("No hay espacio para guardar. Quita alguna imagen del planeador.");
    }
  }

  const uid = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const today = () => iso(new Date());

  function nextFreeDate() {
    const taken = new Set(data.posts.map(p => p.date));
    const d = new Date();
    for (let i = 0; i < 400; i++) {
      d.setDate(d.getDate() + (i ? 1 : 0));
      if (!taken.has(iso(d))) return iso(d);
    }
    return today();
  }

  function thumbFromFile(file, width = 360) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, width / img.width);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(""); };
      img.src = url;
    });
  }

  // ----- estilos y estructura -----

  function style() {
    const s = document.createElement("style");
    s.textContent = `
      #home .module:nth-child(5)::before{background-image:url('jellyfish.png')}
      #planner{padding:16px 16px 110px;color:#183B40;font-family:Montserrat,sans-serif}
      #planner h2{margin:0 0 4px}
      #planner .pl-sub{margin:0 0 14px;color:#648C76;font-size:14px}
      #planner .pl-tabs{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
      #planner button{font:600 14px Montserrat,sans-serif;cursor:pointer}
      #planner .pl-tabs button{flex:1;min-height:44px;border-radius:12px;border:1px solid #648C76;background:#F4F3EE;color:#183B40}
      #planner .pl-tabs button.on{background:#183B40;color:#F4F3EE}
      #planner .pl-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
      #planner .pl-head button,#planner .pl-small{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #648C76;background:#F4F3EE;color:#183B40}
      #planner .pl-primary{border:0!important;background:#183B40!important;color:#F4F3EE!important}
      #planner .pl-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
      #planner .pl-dow{text-align:center;font-size:12px;color:#648C76;padding:4px 0}
      #planner .pl-day{min-width:0;min-height:78px;border:1px solid #A4C3AD;border-radius:10px;padding:4px;background:#F4F3EE;display:flex;flex-direction:column;gap:3px;text-align:left;color:#183B40}
      #planner .pl-day.today{border:2px solid #183B40}
      #planner .pl-day.off{opacity:.4}
      #planner .pl-day b{font-size:12px}
      #planner .pl-chip{font-size:10px;line-height:1.2;border-radius:6px;padding:2px 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid #648C76}
      #planner .st-idea{background:#F4F3EE;border-style:dashed}
      #planner .st-editando{background:#A4C3AD}
      #planner .st-listo{background:#648C76;color:#101D20}
      #planner .st-publicado{background:#183B40;color:#F4F3EE}
      #planner .pl-legend{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0;font-size:12px}
      #planner .pl-feed{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;max-width:520px;margin:0 auto}
      #planner .pl-tile{position:relative;aspect-ratio:3/4;border:0;padding:0;background:#183B40;color:#F4F3EE;overflow:hidden;border-radius:4px}
      #planner .pl-tile img{width:100%;height:100%;object-fit:cover;display:block}
      #planner .pl-tile span.t{color:#F4F3EE;position:absolute;inset:auto 0 0 0;padding:6px;font-size:11px;background:linear-gradient(transparent,rgba(16,29,32,.85));text-align:left}
      #planner .pl-tile .b{position:absolute;top:6px;left:6px;font-size:10px;padding:2px 6px;border-radius:8px}
      #planner .pl-tile.plan{outline:2px dashed #A4C3AD;outline-offset:-3px}
      #planner .pl-card{border:1px solid #A4C3AD;border-radius:14px;padding:12px;margin-bottom:10px;background:#F4F3EE;display:grid;gap:6px}
      #planner .pl-card h3{margin:0;font-size:15px}
      #planner .pl-card p{margin:0;font-size:13px}
      #planner .pl-row{display:flex;gap:8px;flex-wrap:wrap}
      #planner .pl-note{font-size:12px;color:#648C76}
      #planner .pl-empty{padding:24px;text-align:center;color:#648C76;font-size:14px}
      .pl-form{display:grid;gap:8px;font-size:14px}
      .pl-form label{display:grid;gap:3px;font-weight:600}
      .pl-form input,.pl-form select,.pl-form textarea{padding:10px;border-radius:10px;border:1px solid #A4C3AD;font:inherit;background:#fff;color:#183B40}
    `;
    document.head.appendChild(s);
  }

  function build() {
    const page = el("section", undefined, "page");
    page.id = "planner";
    page.innerHTML = `
      <h2>Planeador de Instagram</h2>
      <p class="pl-sub">Planea qué publicas, cómo se verá tu perfil y guarda ideas.</p>
      <div class="pl-tabs">
        <button type="button" data-pl-tab="calendar" class="on">Calendario</button>
        <button type="button" data-pl-tab="feed">Mi perfil</button>
        <button type="button" data-pl-tab="ideas">Ideas</button>
      </div>
      <div id="plBody"></div>`;

    const home = $("home");
    home.parentNode.insertBefore(page, home.nextSibling);

    page.querySelectorAll("[data-pl-tab]").forEach(b => {
      b.addEventListener("click", () => {
        tab = b.dataset.plTab;
        page.querySelectorAll("[data-pl-tab]").forEach(x => x.classList.toggle("on", x === b));
        render();
      });
    });

    // Entrada desde Inicio
    const modules = document.querySelector("#home .modules");
    if (modules) {
      const tile = el("button", undefined, "module");
      tile.type = "button";
      tile.innerHTML = '<span class="module-icon"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg></span><strong>Planeador</strong><small>Calendario e ideas de Instagram</small>';
      tile.addEventListener("click", () => { openSection("planner"); render(); });
      modules.appendChild(tile);
    }
  }

  // ----- edición de publicaciones -----

  function editPost(post) {
    const isNew = !post.id;
    const p = Object.assign({ id: "", title: "", date: today(), status: "idea", format: "Foto", place: "", caption: "", note: "", thumb: "" }, post);

    const form = el("div", undefined, "pl-form");
    const field = (label, node) => { const l = el("label", label); l.appendChild(node); return l; };
    const input = (type, value) => { const i = el("input"); i.type = type; i.value = value; return i; };
    const select = (options, value) => {
      const s = el("select");
      options.forEach(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; s.add(new Option(t, v)); });
      s.value = value;
      return s;
    };

    const title = input("text", p.title);
    title.placeholder = "Ej. Manta en Cozumel";
    const date = input("date", p.date);
    const status = select(STATUS, p.status);
    const format = select(FORMATS, p.format);
    const places = window.wandersPlaces ? window.wandersPlaces.list() : [];
    const place = select([["", "Sin lugar"], ...places.map(n => [n, n])], p.place);
    const caption = el("textarea");
    caption.rows = 4;
    caption.value = p.caption;
    caption.placeholder = "Caption y hashtags";
    const note = el("textarea");
    note.rows = 2;
    note.value = p.note;
    note.placeholder = "Notas: música, hora, a quién etiquetar…";
    const file = input("file", "");
    file.accept = "image/*";

    const preview = el("img");
    preview.style.cssText = "max-width:140px;border-radius:8px;display:" + (p.thumb ? "block" : "none");
    preview.src = p.thumb || "";
    let thumb = p.thumb;

    file.addEventListener("change", async () => {
      if (!file.files[0]) return;
      thumb = await thumbFromFile(file.files[0]);
      preview.src = thumb;
      preview.style.display = thumb ? "block" : "none";
    });

    const useCaption = el("button", "Usar el último caption de Creator AI");
    useCaption.type = "button";
    useCaption.style.cssText = "padding:8px;border-radius:10px;border:1px solid #A4C3AD;background:#F4F3EE;font:inherit";
    useCaption.addEventListener("click", () => {
      const last = window.wandersLastCaption || "";
      if (last) caption.value = last;
    });

    form.append(
      field("Título", title), field("Fecha", date), field("Estado", status), field("Formato", format),
      field("Lugar de buceo", place), field("Imagen de portada (para ver tu perfil)", file), preview,
      field("Caption", caption), useCaption, field("Notas", note)
    );

    const buttons = [
      ["Cancelar", false],
      ["Guardar", true, () => {
        const next = {
          id: p.id || uid(), title: title.value.trim() || "Sin título", date: date.value || today(),
          status: status.value, format: format.value, place: place.value,
          caption: caption.value.trim(), note: note.value.trim(), thumb
        };
        const i = data.posts.findIndex(x => x.id === next.id);
        if (i >= 0) data.posts[i] = next; else data.posts.push(next);
        save();
        render();
      }]
    ];

    if (!isNew) {
      buttons.splice(1, 0, ["Eliminar", false, () => {
        window.wandersSimpleModal("¿Eliminar esta publicación?", el("p", "Se quita del planeador. Tus fotos y videos no se tocan."), [
          ["Cancelar", false],
          ["Sí, eliminar", true, () => { data.posts = data.posts.filter(x => x.id !== p.id); save(); render(); }]
        ]);
      }]);
    }

    window.wandersSimpleModal(isNew ? "Nueva publicación" : "Editar publicación", form, buttons);
  }

  // ----- vistas -----

  function renderCalendar(body) {
    const year = cursor.getFullYear(), month = cursor.getMonth();
    const head = el("div", undefined, "pl-head");
    const prev = el("button", "‹"), next = el("button", "›");
    prev.type = next.type = "button";
    prev.setAttribute("aria-label", "Mes anterior");
    next.setAttribute("aria-label", "Mes siguiente");
    prev.onclick = () => { cursor.setMonth(month - 1); render(); };
    next.onclick = () => { cursor.setMonth(month + 1); render(); };
    const add = el("button", "+ Nueva", "pl-small pl-primary");
    add.type = "button";
    add.onclick = () => editPost({ date: today() });
    head.append(prev, el("strong", MONTHS[month] + " " + year), next);
    body.append(head);

    const grid = el("div", undefined, "pl-grid");
    DAYS.forEach(d => grid.append(el("div", d, "pl-dow")));

    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const total = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < offset; i++) grid.append(el("div"));

    for (let day = 1; day <= total; day++) {
      const date = iso(new Date(year, month, day));
      const cell = el("button", undefined, "pl-day" + (date === today() ? " today" : ""));
      cell.type = "button";
      cell.append(el("b", String(day)));
      data.posts.filter(p => p.date === date).forEach(p => {
        const chip = el("span", p.title, "pl-chip st-" + p.status);
        cell.append(chip);
      });
      cell.onclick = event => {
        const chip = event.target.closest(".pl-chip");
        const posts = data.posts.filter(p => p.date === date);

        if (chip) {
          const index = [...cell.querySelectorAll(".pl-chip")].indexOf(chip);
          editPost(posts[index]);
        } else {
          editPost({ date });
        }
      };
      grid.append(cell);
    }

    body.append(grid);

    const legend = el("div", undefined, "pl-legend");
    STATUS.forEach(([k, t]) => legend.append(el("span", t, "pl-chip st-" + k)));
    body.append(legend, add);
  }

  function renderFeed(body) {
    const posts = data.posts.slice().sort((a, b) => b.date.localeCompare(a.date));

    if (!posts.length) {
      body.append(el("p", "Aún no hay publicaciones. Agrégalas en el calendario y ponles una imagen de portada para ver cómo se verá tu perfil.", "pl-empty"));
      return;
    }

    body.append(el("p", "Así se vería tu cuadrícula: lo más nuevo arriba a la izquierda. El borde punteado marca lo que aún no publicas.", "pl-note"));

    const grid = el("div", undefined, "pl-feed");

    posts.forEach(p => {
      const tile = el("button", undefined, "pl-tile" + (p.status === "publicado" ? "" : " plan"));
      tile.type = "button";
      if (p.thumb) { const img = el("img"); img.src = p.thumb; img.alt = p.title; tile.append(img); }
      tile.append(el("span", p.title, "t"));
      const badge = el("span", STATUS.find(s => s[0] === p.status)[1], "b st-" + p.status);
      tile.append(badge);
      tile.onclick = () => editPost(p);
      grid.append(tile);
    });

    body.append(grid);
  }

  function ideaCard(idea, mineIndex) {
    const card = el("div", undefined, "pl-card");
    card.append(el("h3", idea.title), el("p", idea.text));
    if (idea.image) {
      const img = el("img");
      img.src = idea.image;
      img.style.cssText = "max-width:160px;border-radius:8px";
      card.append(img);
    }
    card.append(el("p", idea.format + (idea.source ? " · " + idea.source : ""), "pl-note"));

    const row = el("div", undefined, "pl-row");
    const add = el("button", "Agregar al calendario", "pl-small pl-primary");
    add.type = "button";
    add.onclick = () => {
      data.posts.push({ id: uid(), title: idea.title, date: nextFreeDate(), status: "idea", format: idea.format, place: "", caption: "", note: idea.text, thumb: idea.image || "" });
      save();
      tab = "calendar";
      document.querySelectorAll("#planner [data-pl-tab]").forEach(b => b.classList.toggle("on", b.dataset.plTab === "calendar"));
      render();
    };
    row.append(add);

    if (mineIndex >= 0) {
      const del = el("button", "Quitar", "pl-small");
      del.type = "button";
      del.onclick = () => { data.mine.splice(mineIndex, 1); save(); render(); };
      row.append(del);
    }

    card.append(row);
    return card;
  }

  function addExample() {
    const form = el("div", undefined, "pl-form");
    const title = el("input"); title.placeholder = "Título de la idea";
    const text = el("textarea"); text.rows = 5; text.placeholder = "Pega aquí lo que te recomendó ChatGPT o Claude";
    const source = el("select");
    ["ChatGPT", "Claude", "Instagram", "Otro"].forEach(s => source.add(new Option(s, s)));
    const format = el("select");
    FORMATS.forEach(f => format.add(new Option(f, f)));
    const file = el("input"); file.type = "file"; file.accept = "image/*";
    const l = (t, n) => { const x = el("label", t); x.append(n); return x; };

    form.append(l("Título", title), l("Idea o ejemplo", text), l("De dónde viene", source), l("Formato", format), l("Imagen de ejemplo (opcional)", file));

    window.wandersSimpleModal("Agregar mi ejemplo", form, [
      ["Cancelar", false],
      ["Guardar", true, async () => {
        if (!title.value.trim() && !text.value.trim()) return;
        const image = file.files[0] ? await thumbFromFile(file.files[0]) : "";
        data.mine.push({ title: title.value.trim() || "Mi idea", text: text.value.trim(), source: source.value, format: format.value, image });
        save();
        render();
      }]
    ]);
  }

  function renderIdeas(body) {
    const add = el("button", "+ Agregar mi ejemplo", "pl-small pl-primary");
    add.type = "button";
    add.onclick = addExample;

    const ask = el("button", "Copiar petición para pedir ideas", "pl-small");
    ask.type = "button";
    ask.onclick = async () => {
      const text = "Dame 10 ideas de publicaciones para el Instagram de Wanders by Vale (buceo y fotografía submarina). Para cada una: formato (foto, carrusel, reel o historia), la idea y un gancho para el primer texto.";
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (_) { /* sin acción */ }
      ask.textContent = ok ? "Copiado. Pégalo en ChatGPT o Claude" : "No pude copiar";
      setTimeout(() => { ask.textContent = "Copiar petición para pedir ideas"; }, 3500);
    };

    const row = el("div", undefined, "pl-row");
    row.append(add, ask);
    body.append(row);

    if (data.mine.length) {
      body.append(el("h3", "Mis ejemplos"));
      data.mine.forEach((idea, i) => body.append(ideaCard(idea, i)));
    }

    body.append(el("h3", "Ideas para empezar"));
    IDEAS.forEach(([title, text, format]) => body.append(ideaCard({ title, text, format, source: "Wanders" }, -1)));
  }

  function render() {
    const body = $("plBody");
    if (!body) return;
    body.replaceChildren();

    if (tab === "calendar") renderCalendar(body);
    else if (tab === "feed") renderFeed(body);
    else renderIdeas(body);
  }

  function init() {
    if ($("planner") || !$("home")) return;
    style();
    build();
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.wandersPlanner = { KEY, render };
})();
