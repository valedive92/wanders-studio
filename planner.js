/* ==========================================
   WANDERS — CENTRO EDITORIAL (antes “Planeador de Instagram”)
   Calendario, producción, perfil y edición de publicaciones.
   Los datos viven en ops-store.js (local + sincronización con Firestore).
   Otras pestañas se agregan desde planner-plan.js (ideas, pilares,
   campañas) y brand-kit.js (marca) con wandersPlanner.addTab().
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;

  // Etapas de producción: de idea a publicado.
  const STAGES = [
    ["idea", "Idea"],
    ["guion", "Guion"],
    ["material", "Material"],
    ["edicion", "Edición"],
    ["listo", "Listo"],
    ["publicado", "Publicado"]
  ];
  const STAGE_LABEL = Object.fromEntries(STAGES);
  const CHECKS = [
    ["guion", "Guion o idea clara"],
    ["material", "Material elegido"],
    ["edicion", "Edición terminada"],
    ["caption", "Caption escrito"],
    ["portada", "Portada lista"],
    ["listo", "Revisado y listo para publicar"]
  ];
  const FORMATS = ["Foto", "Carrusel", "Reel", "Historia"];
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DAYS = ["L", "M", "X", "J", "V", "S", "D"];

  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };

  const tabs = [];
  let tab = "calendar";
  let group = "editorial";
  const lastTab = { editorial: "calendar", business: "summary" };
  let cursor = new Date();
  cursor.setDate(1);
  const filters = { pillar: "", campaign: "" };

  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const today = () => iso(new Date());

  function prettyDate(value) {
    if (!value) return "Sin fecha";
    const [y, m, d] = value.split("-").map(Number);
    return d + " " + MONTHS[m - 1].slice(0, 3) + " " + y;
  }

  // ---------- utilidades compartidas ----------

  function thumbFromFile(file, width = 200) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, width / (img.width || width));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.62));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(""); };
      img.src = url;
    });
  }

  function field(label, node) {
    const l = el("label", label);
    l.appendChild(node);
    return l;
  }

  function input(type, value, placeholder) {
    const i = el("input");
    i.type = type;
    i.value = value || "";
    if (placeholder) i.placeholder = placeholder;
    return i;
  }

  function textarea(value, rows, placeholder) {
    const t = el("textarea");
    t.rows = rows || 3;
    t.value = value || "";
    if (placeholder) t.placeholder = placeholder;
    return t;
  }

  function select(options, value) {
    const s = el("select");
    options.forEach(o => {
      const [v, t] = Array.isArray(o) ? o : [o, o];
      s.add(new Option(t, v));
    });
    s.value = value === undefined ? "" : value;
    if (s.value !== String(value === undefined ? "" : value)) s.selectedIndex = 0;
    return s;
  }

  function button(text, cls, fn) {
    const b = el("button", text, cls === undefined ? "pl-small" : cls);
    b.type = "button";
    if (fn) b.onclick = fn;
    return b;
  }

  function pillars() {
    return O().list("pillars").sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
  }

  function campaigns() {
    return O().list("campaigns").sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  }

  const pillarOf = id => (id ? O().get("pillars", id) : null);
  const campaignOf = id => (id ? O().get("campaigns", id) : null);

  function pillarTag(id) {
    const p = pillarOf(id);
    if (!p) return null;
    const t = el("span", (p.name || "?").slice(0, 1).toUpperCase(), "pl-dot c" + (p.tone || 0));
    t.title = "Pilar: " + p.name;
    return t;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      return false;
    }
  }

  function toast(message) {
    if (typeof window.wandersToast === "function") window.wandersToast(message);
  }

  // ---------- estilos ----------

  function style() {
    const s = document.createElement("style");
    s.textContent = `
      #home .module:nth-child(5)::before{background-image:url('jellyfish.png')}
      #home .module:nth-child(7)::before{background-image:url('manta.png')}
      #planner{padding:16px 16px 110px;color:#183B40;font-family:Montserrat,sans-serif}
      #planner h2{margin:0 0 4px}
      #planner h3{margin:14px 0 6px;font-size:16px}
      #planner .pl-sub{margin:0 0 10px;color:#648C76;font-size:14px}
      #planner button{font:600 14px Montserrat,sans-serif;cursor:pointer}
      #planner .pl-groups{display:flex;gap:8px;margin-bottom:10px}
      #planner .pl-groups button{flex:1;min-height:44px;border-radius:12px;border:1px solid #183B40;background:#F4F3EE;color:#183B40}
      #planner .pl-groups button.on{background:#183B40!important;color:#F4F3EE!important}
      #planner .pl-tabs{display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap}
      #planner .pl-tabs::-webkit-scrollbar{display:none}
      #planner .pl-tabs button{flex:0 0 auto;min-height:38px;padding:0 12px;font-size:13px;border-radius:12px;border:1px solid #648C76;background:#F4F3EE;color:#183B40}
      #planner .pl-tabs button.on{background:#183B40!important;color:#F4F3EE!important}
      #planner .pl-sync{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:#648C76;margin:0 0 10px}
      #planner .pl-sync b{color:#183B40}
      #planner .pl-sync.bad{color:#183B40;background:#A4C3AD;border-radius:10px;padding:8px 10px}
      #planner .pl-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px}
      #planner .pl-head button,#planner .pl-small{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #648C76;background:#F4F3EE;color:#183B40}
      #planner .pl-primary{border:0!important;background:#183B40!important;color:#F4F3EE!important}
      #planner .pl-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
      #planner .pl-dow{text-align:center;font-size:12px;color:#648C76;padding:4px 0}
      #planner .pl-day{min-width:0;min-height:78px;border:1px solid #A4C3AD;border-radius:10px;padding:4px;background:#F4F3EE;display:flex;flex-direction:column;gap:3px;text-align:left;color:#183B40}
      #planner .pl-day.today{border:2px solid #183B40}
      #planner .pl-day b{font-size:12px}
      #planner .pl-chip{font-size:10px;line-height:1.2;border-radius:6px;padding:2px 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid #648C76;display:block}
      #planner .st-idea{background:#F4F3EE;color:#183B40;border-style:dashed}
      #planner .st-guion{background:#F4F3EE;color:#183B40;border-color:#183B40}
      #planner .st-material{background:#A4C3AD;color:#101D20}
      #planner .st-edicion{background:#648C76;color:#101D20}
      #planner .st-listo{background:#183B40;color:#F4F3EE}
      #planner .st-publicado{background:#101D20;color:#F4F3EE;border-color:#101D20}
      #planner .pl-legend{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0;font-size:12px}
      #planner .pl-legend .pl-chip{display:inline-block}
      #planner .pl-dot{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;font-size:10px;font-weight:700;flex:none;border:1px solid #183B40}
      #planner .c0{background:#A4C3AD;color:#101D20}
      #planner .c1{background:#648C76;color:#101D20}
      #planner .c2{background:#183B40;color:#F4F3EE}
      #planner .c3{background:#101D20;color:#F4F3EE}
      #planner .c4{background:#F4F3EE;color:#183B40}
      #planner .pl-feed{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;max-width:520px;margin:0 auto}
      #planner .pl-tile{position:relative;aspect-ratio:3/4;border:0;padding:0;background:#183B40;color:#F4F3EE;overflow:hidden;border-radius:4px}
      #planner .pl-tile img{width:100%;height:100%;object-fit:cover;display:block}
      #planner .pl-tile span.t{color:#F4F3EE;position:absolute;inset:auto 0 0 0;padding:6px;font-size:11px;background:linear-gradient(transparent,rgba(16,29,32,.85));text-align:left}
      #planner .pl-tile .b{position:absolute;top:6px;left:6px;font-size:10px;padding:2px 6px;border-radius:8px}
      #planner .pl-tile.plan{outline:2px dashed #A4C3AD;outline-offset:-3px}
      #planner .pl-card{border:1px solid #A4C3AD;border-radius:14px;padding:12px;margin-bottom:10px;background:#F4F3EE;display:grid;gap:6px}
      #planner .pl-card h3{margin:0;font-size:15px}
      #planner .pl-card p{margin:0;font-size:13px}
      #planner .pl-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
      #planner .pl-note{font-size:12px;color:#648C76}
      #planner .pl-empty{padding:24px;text-align:center;color:#648C76;font-size:14px}
      #planner .pl-filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
      #planner .pl-filters select{padding:8px;border-radius:10px;border:1px solid #A4C3AD;background:#fff;color:#183B40;font:inherit;font-size:13px;max-width:48%}
      #planner .pl-bar{height:8px;border-radius:6px;background:#A4C3AD;overflow:hidden}
      #planner .pl-bar i{display:block;height:100%;background:#183B40}
      #planner details.pl-stage{border:1px solid #A4C3AD;border-radius:14px;margin-bottom:8px;background:#F4F3EE}
      #planner details.pl-stage>summary{padding:10px 12px;font-weight:700;cursor:pointer;display:flex;gap:8px;align-items:center;list-style:none}
      #planner details.pl-stage>summary::-webkit-details-marker{display:none}
      #planner details.pl-stage .pl-body{padding:0 10px 8px}
      #planner .pl-prog{font-size:11px;color:#648C76}
      .pl-form{display:grid;gap:8px;font-size:14px;color:#183B40}
      .pl-form label{display:grid;gap:3px;font-weight:600}
      .pl-form input,.pl-form select,.pl-form textarea{padding:10px;border-radius:10px;border:1px solid #A4C3AD;font:inherit;background:#fff;color:#183B40}
      .pl-form input[type=file]::file-selector-button{background:#183B40;color:#F4F3EE;border:0;border-radius:8px;padding:6px 10px;margin-right:8px;font:600 13px Montserrat,sans-serif;cursor:pointer}
      .pl-form .pl-checks{display:grid;gap:4px}
      .pl-form .pl-checks label{display:flex;gap:8px;align-items:center;font-weight:500}
      .pl-form .pl-checks input{width:auto}
      .pl-form .pl-mini{padding:8px;border-radius:10px;border:1px solid #A4C3AD;background:#F4F3EE;font:inherit;color:#183B40;cursor:pointer}
      .pl-form .pl-media{display:flex;flex-wrap:wrap;gap:6px}
      .pl-form .pl-media span{border:1px solid #648C76;border-radius:8px;padding:4px 8px;font-size:12px;display:flex;gap:6px;align-items:center}
      .pl-form .pl-media span button{border:0;background:none;color:#183B40;cursor:pointer;font-size:14px}
    `;
    document.head.appendChild(s);
  }

  // ---------- estructura ----------

  function build() {
    const page = el("section", undefined, "page");
    page.id = "planner";
    page.innerHTML = `
      <h2>Planeador</h2>
      <p class="pl-sub">Centro de operaciones: contenido, estadísticas, colaboraciones y cobros.</p>
      <div id="plSync" class="pl-sync"></div>
      <div class="pl-groups" id="plGroups"></div>
      <div class="pl-tabs" id="plTabs"></div>
      <div id="plBody"></div>`;

    const home = $("home");
    home.parentNode.insertBefore(page, home.nextSibling);

    const modules = document.querySelector("#home .modules");

    if (modules) {
      const tile = el("button", undefined, "module");
      tile.type = "button";
      tile.innerHTML = '<span class="module-icon"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg></span><strong>Planeador</strong><small>Ideas, calendario y producción</small>';
      tile.addEventListener("click", () => { openSection("planner"); setGroup("editorial"); });
      modules.appendChild(tile);

      // Se agrega al final, cuando ya existen los demás accesos de Inicio
      // (así conserva su lugar y cada icono su imagen).
      const addBusiness = () => {
        if ($("homeBusinessTile")) return;
        const biz = el("button", undefined, "module");
        biz.type = "button";
        biz.id = "homeBusinessTile";
        biz.innerHTML = '<span class="module-icon"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span><strong>Negocio</strong><small>Estadísticas, marcas y cobros</small>';
        biz.addEventListener("click", () => { openSection("planner"); setGroup("business"); });
        modules.appendChild(biz);
      };

      if (document.readyState === "complete") addBusiness();
      else window.addEventListener("load", addBusiness);
    }
  }

  function addTab(id, label, renderFn, order, tabGroup) {
    const i = tabs.findIndex(t => t.id === id);
    const entry = { id, label, render: renderFn, order: order === undefined ? 50 : order, group: tabGroup || "editorial" };

    if (i >= 0) tabs[i] = entry; else tabs.push(entry);

    tabs.sort((a, b) => a.order - b.order);
    drawTabs();
  }

  function drawTabs() {
    const bar = $("plTabs");

    if (!bar) return;

    bar.replaceChildren();

    tabs.filter(t => t.group === group).forEach(t => {
      const b = button(t.label, t.id === tab ? "on" : "pl-tabbtn", () => { tab = t.id; lastTab[group] = t.id; drawTabs(); render(); });
      b.dataset.plTab = t.id;
      bar.appendChild(b);
    });
  }

  function setFilter(patch) {
    Object.assign(filters, patch);
  }

  function goTab(id) {
    const t = tabs.find(x => x.id === id);
    if (t) group = t.group;
    tab = id;
    lastTab[group] = id;
    drawGroups();
    drawTabs();
    render();
  }

  function setGroup(next) {
    group = next === "business" ? "business" : "editorial";
    tab = lastTab[group];
    if (!tabs.some(t => t.id === tab && t.group === group)) {
      const first = tabs.find(t => t.group === group);
      tab = first ? first.id : tab;
    }
    drawGroups();
    drawTabs();
    render();
  }

  function drawGroups() {
    const bar = $("plGroups");
    if (!bar) return;
    bar.replaceChildren();
    [["editorial", "Editorial"], ["business", "Negocio"]].forEach(([id, label]) => {
      bar.append(button(label, id === group ? "on" : "pl-groupbtn", () => setGroup(id)));
    });
  }

  // ---------- estado de sincronización y copia ----------

  function ago(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return "hace un momento";
    if (s < 3600) return "hace " + Math.round(s / 60) + " min";
    return "hace " + Math.round(s / 3600) + " h";
  }

  function drawSync() {
    const box = $("plSync");

    if (!box || !O()) return;

    const st = O().status();
    box.replaceChildren();
    box.classList.toggle("bad", ["rules", "error", "paused"].includes(st.state));

    let text;

    if (st.state === "ok") text = ["Sincronizado ", st.lastSync ? ago(st.lastSync) : ""];
    else if (st.state === "syncing") text = ["Sincronizando…", ""];
    else if (st.state === "signed-out") text = ["Solo en este dispositivo. ", "Inicia sesión en Wanders Cloud (botón de arriba a la derecha) para verlo también en tus otros equipos."];
    else if (st.state === "offline") text = ["Sin internet. ", "Tus cambios se suben al volver."];
    else if (st.state === "rules") text = ["Falta un permiso para sincronizar. ", st.error];
    else if (st.state === "paused" || st.state === "error") text = [st.state === "paused" ? "Sincronización en pausa. " : "Error de sincronización. ", st.error];
    else text = ["Guardado en este dispositivo. ", st.error || "Sin sincronización todavía."];

    box.append(el("b", text[0]), document.createTextNode(text[1]));

    if (st.pending) box.append(document.createTextNode(" · " + st.pending + " cambio(s) por subir"));

    box.append(button("Respaldo y sincronización", "pl-small", openSettings));
  }

  const RULES_TEXT =
    "rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n" +
    "    match /users/{userId}/studio/{docId} {\n      allow read, write: if request.auth != null && request.auth.uid == userId;\n    }\n  }\n}";

  function openSettings() {
    const st = O().status();
    const body = el("div", undefined, "pl-form");

    body.append(
      el("p", "Estado: " + ({ ok: "sincronizado", syncing: "sincronizando", "signed-out": "sin sesión", offline: "sin internet", rules: "falta permiso", paused: "en pausa", error: "con error", local: "solo local" }[st.state] || st.state) + (st.signedIn ? " · sesión iniciada" : "")),
      el("p", "Espacio usado en este navegador: " + (O().storageBytes() / 1048576).toFixed(1) + " MB de unos 5 MB disponibles.", "pl-note"),
      el("p", "Hoy se usaron " + st.readsToday + " de " + st.maxReads + " lecturas y " + st.writesToday + " de " + st.maxWrites + " escrituras (el plan gratuito permite 50 000 y 20 000 al día; la app se frena antes).", "pl-note")
    );

    const now = button("Sincronizar ahora", "pl-mini", async () => {
      now.textContent = "Sincronizando…";
      await O().syncNow();
      now.textContent = "Listo";
      drawSync();
    });

    const down = button("Descargar copia (.json)", "pl-mini", () => {
      const blob = new Blob([O().exportAll()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "wanders-centro-editorial-" + today() + ".json";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });

    const file = input("file", "");
    file.accept = "application/json,.json";
    const up = button("Restaurar desde una copia", "pl-mini", () => file.click());
    file.style.display = "none";
    file.onchange = async () => {
      if (!file.files[0]) return;
      try {
        const r = O().importAll(await file.files[0].text());
        toast("Copia incorporada: " + r.added + " nuevos, " + r.updated + " actualizados. No se borró nada.");
        render();
      } catch (error) {
        alert(error.message);
      }
    };

    const rules = el("details");
    rules.append(el("summary", "Si dice “falta un permiso” (reglas de Firestore)"));
    const pre = el("pre", RULES_TEXT);
    pre.style.cssText = "white-space:pre-wrap;font-size:11px;background:#fff;border:1px solid #A4C3AD;border-radius:8px;padding:8px";
    rules.append(
      el("p", "En Firebase → Firestore Database → Reglas, asegúrate de que exista una regla como esta (solo tú puedes leer y escribir lo tuyo):", "pl-note"),
      pre,
      button("Copiar reglas", "pl-mini", async () => { toast((await copyText(RULES_TEXT)) ? "Reglas copiadas" : "No pude copiar"); })
    );

    body.append(now, down, up, file, rules);
    window.wandersSimpleModal("Respaldo y sincronización", body, [["Cerrar", true]]);
  }

  // ---------- producción: edición de publicaciones ----------

  function nextFreeDate() {
    const taken = new Set(O().list("posts").map(p => p.date));
    const d = new Date();

    for (let i = 0; i < 400; i++) {
      if (!taken.has(iso(d))) return iso(d);
      d.setDate(d.getDate() + 1);
    }

    return today();
  }

  function newPost(base) {
    return Object.assign({
      id: "", title: "", date: today(), stage: "idea", format: "Foto", place: "", caption: "", note: "", thumb: "",
      pillarId: "", campaignId: "", ideaId: "", media: [], checklist: O().checklistEmpty(), url: ""
    }, base);
  }

  function readGalleryCards() {
    return [...document.querySelectorAll("#mediaGallery [data-file-id]")].map(card => ({
      id: card.dataset.fileId,
      name: card.dataset.name || card.dataset.fileId,
      type: (card.dataset.type || "").startsWith("video") ? "video" : "image",
      src: card.querySelector("img")?.src || ""
    }));
  }

  function pickMedia(current, done) {
    const cards = readGalleryCards();
    const body = el("div", undefined, "pl-form");

    if (!cards.length) {
      body.append(el("p", "Primero abre la Galería y conecta Google Drive. Después vuelve aquí y elige los archivos."));
      window.wandersSimpleModal("Vincular fotos y videos", body, [
        ["Cerrar", false],
        ["Ir a la Galería", true, () => openSection("library")]
      ]);
      return;
    }

    const chosen = new Map(current.map(m => [m.id, m]));
    const search = input("search", "", "Buscar por nombre");
    const list = el("div");
    list.style.cssText = "display:grid;gap:6px;max-height:42vh;overflow:auto";

    const draw = () => {
      list.replaceChildren();
      const q = search.value.trim().toLowerCase();

      cards.filter(c => !q || c.name.includes(q)).slice(0, 150).forEach(c => {
        const row = el("label");
        row.style.cssText = "display:flex;gap:8px;align-items:center;font-weight:500";
        const box = input("checkbox", "");
        box.style.width = "auto";
        box.checked = chosen.has(c.id);
        box.onchange = () => { box.checked ? chosen.set(c.id, { id: c.id, name: c.name, type: c.type }) : chosen.delete(c.id); };
        row.append(box);

        if (c.src) {
          const im = el("img");
          im.src = c.src;
          im.style.cssText = "width:38px;height:38px;object-fit:cover;border-radius:6px";
          row.append(im);
        }

        row.append(document.createTextNode((c.type === "video" ? "Video · " : "Foto · ") + c.name));
        list.append(row);
      });
    };

    search.oninput = draw;
    draw();
    body.append(search, list, el("p", "Solo se guarda el vínculo: tus archivos no se mueven ni se copian.", "pl-note"));

    window.wandersSimpleModal("Vincular fotos y videos", body, [
      ["Cancelar", false],
      ["Listo", true, () => done([...chosen.values()])]
    ]);
  }

  function editPost(post) {
    const isNew = !post.id;
    const p = newPost(post);
    p.checklist = Object.assign(O().checklistEmpty(), p.checklist || {});
    let media = (p.media || []).slice();
    let thumb = p.thumb;

    const form = el("div", undefined, "pl-form");
    const title = input("text", p.title, "Ej. Manta en Cozumel");
    const date = input("date", p.date);
    const stage = select(STAGES, p.stage);
    const format = select(FORMATS, p.format);
    const pillar = select([["", "Sin pilar"], ...pillars().map(x => [x.id, x.name])], p.pillarId);
    const campaign = select([["", "Sin campaña"], ...campaigns().map(x => [x.id, x.name])], p.campaignId);
    const places = window.wandersPlaces ? window.wandersPlaces.list() : [];
    const place = select([["", "Sin lugar"], ...places.map(n => [n, n])], p.place);
    const caption = textarea(p.caption, 4, "Caption y hashtags");
    const note = textarea(p.note, 2, "Notas: música, hora, a quién etiquetar…");
    const url = input("url", p.url, "Enlace de la publicación (cuando ya salió)");
    const file = input("file", "");
    file.accept = "image/*";

    const preview = el("img");
    preview.style.cssText = "max-width:120px;border-radius:8px;display:" + (thumb ? "block" : "none");
    preview.src = thumb || "";
    file.onchange = async () => {
      if (!file.files[0]) return;
      thumb = await thumbFromFile(file.files[0]);
      preview.src = thumb;
      preview.style.display = thumb ? "block" : "none";
    };

    const mediaBox = el("div", undefined, "pl-media");
    const drawMedia = () => {
      mediaBox.replaceChildren();
      media.forEach((m, i) => {
        const chip = el("span", (m.type === "video" ? "Video · " : "Foto · ") + m.name);
        chip.append(button("×", "", () => { media.splice(i, 1); drawMedia(); }));
        chip.lastChild.setAttribute("aria-label", "Quitar vínculo");
        mediaBox.append(chip);
      });
      if (!media.length) mediaBox.append(el("span", "Sin archivos vinculados", "pl-note"));
    };
    drawMedia();

    const link = button("Vincular fotos o videos de la Galería", "pl-mini", () => pickMedia(media, list => { media = list; drawMedia(); }));

    const lastCaption = button("Usar el último caption de Creator AI", "pl-mini", () => {
      const last = window.wandersLastCaption || localStorage.getItem("wanders-last-caption-v1") || "";
      if (last) caption.value = last;
      else toast("Todavía no hay un caption guardado. Crea uno en Wanders AI.");
    });

    const tpl = button("Usar una plantilla de caption", "pl-mini", () => {
      if (!window.wandersBrand) return;
      window.wandersBrand.chooseTemplate("caption", { lugar: place.value, titulo: title.value, fecha: prettyDate(date.value) }, text => { caption.value = text; });
    });

    const checks = el("div", undefined, "pl-checks");
    const boxes = {};
    CHECKS.forEach(([k, t]) => {
      const l = el("label");
      const b = input("checkbox", "");
      b.checked = Boolean(p.checklist[k]);
      boxes[k] = b;
      l.append(b, document.createTextNode(t));
      checks.append(l);
    });

    form.append(
      field("Título", title), field("Fecha (déjala vacía si aún no la decides)", date), field("Etapa", stage), field("Formato", format),
      field("Pilar de contenido", pillar), field("Campaña", campaign), field("Lugar de buceo", place),
      field("Portada (para ver tu perfil)", file), preview,
      el("strong", "Fotos y videos de esta publicación"), mediaBox, link,
      field("Caption", caption), lastCaption, tpl, field("Notas", note), field("Enlace publicado", url),
      el("strong", "Lista de producción"), checks
    );

    const buttons = [
      ["Cancelar", false],
      ["Guardar", true, () => {
        const checklist = {};
        CHECKS.forEach(([k]) => { checklist[k] = boxes[k].checked; });
        O().put("posts", Object.assign({}, p, {
          title: title.value.trim() || "Sin título", date: date.value, stage: stage.value, format: format.value,
          pillarId: pillar.value, campaignId: campaign.value, place: place.value, caption: caption.value.trim(),
          note: note.value.trim(), url: url.value.trim(), thumb, media, checklist
        }));
      }]
    ];

    if (!isNew) {
      buttons.splice(1, 0, ["Eliminar", false, () => {
        window.wandersSimpleModal("¿Eliminar esta publicación?", el("p", "Se quita del planeador. Tus fotos y videos no se tocan."), [
          ["Cancelar", false],
          ["Sí, eliminar", true, () => O().remove("posts", p.id)]
        ]);
      }]);
    }

    window.wandersSimpleModal(isNew ? "Nueva publicación" : "Editar publicación", form, buttons);
  }

  // ---------- vistas ----------

  function filteredPosts() {
    return O().list("posts").filter(p =>
      (!filters.pillar || p.pillarId === filters.pillar) &&
      (!filters.campaign || p.campaignId === filters.campaign)
    );
  }

  function filterBar(body) {
    const bar = el("div", undefined, "pl-filters");
    const fp = select([["", "Todos los pilares"], ...pillars().map(x => [x.id, x.name])], filters.pillar);
    const fc = select([["", "Todas las campañas"], ...campaigns().map(x => [x.id, x.name])], filters.campaign);
    fp.onchange = () => { filters.pillar = fp.value; render(); };
    fc.onchange = () => { filters.campaign = fc.value; render(); };
    if (pillars().length) bar.append(fp);
    if (campaigns().length) bar.append(fc);
    if (bar.children.length) body.append(bar);
  }

  function weekRange() {
    const d = new Date();
    const offset = (d.getDay() + 6) % 7;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return [iso(start), iso(end)];
  }

  function renderSummary(body) {
    const [a, b] = weekRange();
    const posts = O().list("posts");
    const week = posts.filter(p => p.date >= a && p.date <= b);
    const late = posts.filter(p => p.date && p.date < today() && p.stage !== "publicado");
    const box = el("div", undefined, "pl-card");

    box.append(el("h3", "Esta semana"));
    box.append(el("p", week.length ? week.length + " publicación(es): " + STAGES.map(([k, t]) => [t, week.filter(p => p.stage === k).length]).filter(x => x[1]).map(x => x[1] + " " + x[0].toLowerCase()).join(", ") + "." : "Sin publicaciones esta semana."));

    if (late.length) box.append(el("p", late.length + " publicación(es) con fecha pasada que no se han publicado.", "pl-note"));

    const row = el("div", undefined, "pl-row");
    row.append(button("Copiar estado para ChatGPT", "pl-small", async () => {
      toast((await copyText(statusText())) ? "Copiado. Pégalo en ChatGPT." : "No pude copiar.");
    }));
    box.append(row);
    body.append(box);
  }

  function statusText() {
    const t = today();
    const limit = iso(new Date(Date.now() + 30 * 86400000));
    const back = iso(new Date(Date.now() - 30 * 86400000));
    const posts = O().list("posts");
    const line = p => "- " + (p.date || "sin fecha") + " · " + STAGE_LABEL[p.stage] + " · " + p.format + " · " + p.title +
      (pillarOf(p.pillarId) ? " · pilar: " + pillarOf(p.pillarId).name : "") +
      (campaignOf(p.campaignId) ? " · campaña: " + campaignOf(p.campaignId).name : "") + (p.place ? " · " + p.place : "");
    const out = ["ESTADO DEL CENTRO EDITORIAL DE WANDERS (" + t + ")", ""];

    out.push("PILARES:");
    pillars().forEach(x => {
      const n = posts.filter(p => p.pillarId === x.id && p.date >= back && p.date <= limit).length;
      out.push("- " + x.name + (x.goal ? " (meta " + x.goal + "/semana)" : "") + ": " + n + " publicaciones entre -30 y +30 días" + (x.description ? " — " + x.description : ""));
    });
    if (!pillars().length) out.push("- (aún sin pilares)");

    out.push("", "CAMPAÑAS:");
    campaigns().forEach(x => out.push("- " + x.name + " (" + (x.start || "?") + " a " + (x.end || "?") + ")" + (x.goal ? " — objetivo: " + x.goal : "") + ": " + posts.filter(p => p.campaignId === x.id).length + " publicaciones"));
    if (!campaigns().length) out.push("- (aún sin campañas)");

    out.push("", "PRÓXIMOS 30 DÍAS:");
    const next = posts.filter(p => p.date >= t && p.date <= limit).sort((a, b) => a.date.localeCompare(b.date));
    next.forEach(p => out.push(line(p)));
    if (!next.length) out.push("- (nada programado)");

    out.push("", "ÚLTIMOS 30 DÍAS:");
    const last = posts.filter(p => p.date >= back && p.date < t).sort((a, b) => a.date.localeCompare(b.date));
    last.forEach(p => out.push(line(p)));
    if (!last.length) out.push("- (nada)");

    const undated = posts.filter(p => !p.date);
    if (undated.length) out.push("", "SIN FECHA:", ...undated.map(line));

    const ideas = O().list("ideas").filter(i => i.status === "nueva");
    out.push("", "BANCO DE IDEAS: " + ideas.length + " nuevas");
    ideas.sort((a, b) => (a.priority || 2) - (b.priority || 2)).slice(0, 15).forEach(i => out.push("- [P" + (i.priority || 2) + "] " + i.title + " (" + i.format + ")"));

    return out.join("\n");
  }

  function renderCalendar(body) {
    renderSummary(body);
    filterBar(body);

    const year = cursor.getFullYear(), month = cursor.getMonth();
    const head = el("div", undefined, "pl-head");
    const prev = button("‹", "", () => { cursor.setMonth(month - 1); render(); });
    const next = button("›", "", () => { cursor.setMonth(month + 1); render(); });
    prev.setAttribute("aria-label", "Mes anterior");
    next.setAttribute("aria-label", "Mes siguiente");
    head.append(prev, el("strong", MONTHS[month] + " " + year), next);
    body.append(head);

    const grid = el("div", undefined, "pl-grid");
    DAYS.forEach(d => grid.append(el("div", d, "pl-dow")));

    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const total = new Date(year, month + 1, 0).getDate();
    const posts = filteredPosts();

    for (let i = 0; i < offset; i++) grid.append(el("div"));

    for (let day = 1; day <= total; day++) {
      const date = iso(new Date(year, month, day));
      const cell = el("button", undefined, "pl-day" + (date === today() ? " today" : ""));
      cell.type = "button";
      cell.append(el("b", String(day)));
      const list = posts.filter(p => p.date === date);
      list.forEach(p => cell.append(el("span", p.title, "pl-chip st-" + p.stage)));
      cell.onclick = event => {
        const chip = event.target.closest(".pl-chip");
        if (chip) editPost(list[[...cell.querySelectorAll(".pl-chip")].indexOf(chip)]);
        else editPost(newPost({ date, pillarId: filters.pillar, campaignId: filters.campaign }));
      };
      grid.append(cell);
    }

    body.append(grid);

    const legend = el("div", undefined, "pl-legend");
    STAGES.forEach(([k, t]) => legend.append(el("span", t, "pl-chip st-" + k)));
    const actions = el("div", undefined, "pl-row");
    actions.append(
      button("+ Nueva publicación", "pl-small pl-primary", () => editPost(newPost({ pillarId: filters.pillar, campaignId: filters.campaign }))),
      button("Importar plan de ChatGPT o Claude", "pl-small", () => window.wandersPlan && window.wandersPlan.importDialog("posts"))
    );
    body.append(legend, actions);
  }

  function progress(p) {
    const done = CHECKS.filter(([k]) => p.checklist && p.checklist[k]).length;
    return done + "/" + CHECKS.length;
  }

  function postCard(p) {
    const card = el("div", undefined, "pl-card");
    const row = el("div", undefined, "pl-row");
    const tag = pillarTag(p.pillarId);
    if (tag) row.append(tag);
    row.append(el("strong", p.title));
    card.append(row);
    const bits = [p.date ? prettyDate(p.date) : "Sin fecha", p.format];
    if (p.place) bits.push(p.place);
    if (campaignOf(p.campaignId)) bits.push("Campaña: " + campaignOf(p.campaignId).name);
    card.append(el("p", bits.join(" · "), "pl-note"));
    card.append(el("p", "Lista " + progress(p) + (p.media && p.media.length ? " · " + p.media.length + " archivo(s) vinculado(s)" : ""), "pl-prog"));

    const actions = el("div", undefined, "pl-row");
    actions.append(button("Abrir", "pl-small", () => editPost(p)));
    const i = STAGES.findIndex(s => s[0] === p.stage);

    if (i < STAGES.length - 1) {
      actions.append(button("→ " + STAGES[i + 1][1], "pl-small pl-primary", () => {
        O().put("posts", Object.assign({}, p, { stage: STAGES[i + 1][0] }));
      }));
    }

    card.append(actions);
    return card;
  }

  function renderProduction(body) {
    filterBar(body);
    const posts = filteredPosts();

    if (!posts.length) {
      body.append(el("p", "Aquí verás cada publicación avanzando de idea a publicado. Agrega la primera en el calendario o pasa una idea al calendario.", "pl-empty"));
    }

    STAGES.forEach(([key, label]) => {
      const list = posts.filter(p => p.stage === key).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
      const d = el("details", undefined, "pl-stage");
      d.open = key !== "publicado" && list.length > 0;
      const s = el("summary");
      s.append(el("span", label, "pl-chip st-" + key), el("span", String(list.length), "pl-note"));
      d.append(s);
      const inner = el("div", undefined, "pl-body");
      list.forEach(p => inner.append(postCard(p)));
      if (!list.length) inner.append(el("p", "Nada en esta etapa.", "pl-note"));
      d.append(inner);
      body.append(d);
    });

    body.append(button("+ Nueva publicación", "pl-small pl-primary", () => editPost(newPost({ pillarId: filters.pillar, campaignId: filters.campaign }))));
  }

  function renderFeed(body) {
    const posts = filteredPosts().slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    if (!posts.length) {
      body.append(el("p", "Aún no hay publicaciones. Agrégalas en el calendario y ponles una imagen de portada para ver cómo se verá tu perfil.", "pl-empty"));
      return;
    }

    body.append(el("p", "Así se vería tu cuadrícula: lo más nuevo arriba a la izquierda. El borde punteado marca lo que aún no publicas.", "pl-note"));
    const grid = el("div", undefined, "pl-feed");

    posts.forEach(p => {
      const tile = el("button", undefined, "pl-tile" + (p.stage === "publicado" ? "" : " plan"));
      tile.type = "button";
      if (p.thumb) { const img = el("img"); img.src = p.thumb; img.alt = p.title; tile.append(img); }
      tile.append(el("span", p.title, "t"), el("span", STAGE_LABEL[p.stage] || "", "b st-" + p.stage));
      tile.onclick = () => editPost(p);
      grid.append(tile);
    });

    body.append(grid);
  }

  function render() {
    const body = $("plBody");

    if (!body || !O()) return;

    drawSync();
    body.replaceChildren();

    const current = tabs.find(t => t.id === tab && t.group === group) || tabs.find(t => t.group === group);

    if (current) current.render(body);
  }

  function init() {
    if ($("planner") || !$("home") || !O()) return;
    style();
    build();
    addTab("calendar", "Calendario", renderCalendar, 10);
    addTab("production", "Producción", renderProduction, 20);
    addTab("feed", "Mi perfil", renderFeed, 90);
    drawGroups();
    render();

    // Cualquier cambio (aquí o llegado de otro dispositivo) repinta si la pantalla está abierta.
    document.addEventListener("wanders-ops-changed", () => {
      if ($("planner") && $("planner").classList.contains("active")) render();
    });
    document.addEventListener("wanders-ops-status", drawSync);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.wandersPlanner = {
    KEY: "wanders-ops-v1",
    render,
    addTab,
    goTab,
    setGroup,
    setFilter,
    editPost,
    newPost,
    ui: { el, field, input, textarea, select, button, thumbFromFile, copyText, toast, pillarTag, pillars, campaigns, pillarOf, campaignOf, prettyDate, iso, today, nextFreeDate, FORMATS, STAGES, STAGE_LABEL }
  };
})();
