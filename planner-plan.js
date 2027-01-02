/* ==========================================
   WANDERS — CENTRO EDITORIAL · Ideas, Pilares y Campañas
   Se agrega a planner.js con wandersPlanner.addTab().
   Incluye el importador de planes (ChatGPT, Claude, etc.):
   pega texto o JSON y se convierte en ideas, publicaciones,
   pilares o campañas. Volver a importar lo mismo no duplica nada.
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;
  const P = () => window.wandersPlanner;
  let U = null;
  const ideaFilter = { pillar: "", status: "nueva" };

  const PRIORITY = [[1, "Alta"], [2, "Media"], [3, "Baja"]];
  const IDEA_STATUS = [["nueva", "Nueva"], ["usada", "Usada"], ["descartada", "Descartada"]];
  const TONES = [[0, "Verde claro"], [1, "Verde"], [2, "Verde oscuro"], [3, "Casi negro"], [4, "Crema"]];

  const EXAMPLE_PILLARS = [
    ["Especies marinas", "Quién vive ahí: fotos y datos de un animal.", 1],
    ["Viajes y sitios de buceo", "Lugares, temporadas y cómo se siente estar ahí.", 1],
    ["Detrás de cámaras", "Equipo, preparación y la persona detrás de las fotos.", 1],
    ["Técnica y edición", "Cómo tomé la foto y cómo corregí el color.", 1],
    ["Conservación", "Cuidar el mar con datos y acciones pequeñas.", 1]
  ];

  function ok() {
    if (!U) U = P().ui;
    return Boolean(O() && P());
  }

  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

  // ---------- análisis de texto pegado ----------

  function cleanLine(line) {
    return line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim();
  }

  function rowsFrom(text) {
    const t = String(text || "").trim();

    if (!t) return [];

    if (t[0] === "[" || t[0] === "{") {
      try {
        const parsed = JSON.parse(t);
        const list = Array.isArray(parsed) ? parsed : (parsed.items || parsed.ideas || parsed.posts || parsed.publicaciones || parsed.pilares || parsed.campanas || []);
        return list.map(o => ({ obj: o }));
      } catch (_) { /* si no es JSON válido se lee como líneas */ }
    }

    return t.split(/\r?\n/)
      .map(cleanLine)
      .filter(l => l && !/^#+\s/.test(l) && !/^[-|:\s]+$/.test(l))
      .map(l => ({ cols: l.split("|").map(x => x.trim()) }));
  }

  function pick(obj, names) {
    const keys = Object.keys(obj);

    for (const name of names) {
      const k = keys.find(x => norm(x) === name);

      if (k !== undefined && obj[k] !== null && obj[k] !== "") return obj[k];
    }

    return "";
  }

  function toFormat(value) {
    const v = norm(value);
    const f = U.FORMATS.find(x => norm(x) === v || (v && norm(x).startsWith(v.slice(0, 4))));
    return f || (v.includes("carru") ? "Carrusel" : v.includes("reel") || v.includes("video") ? "Reel" : v.includes("histor") || v.includes("story") ? "Historia" : "Foto");
  }

  function toPriority(value) {
    const v = norm(value);

    if (v === "1" || v.startsWith("alta") || v === "p1") return 1;
    if (v === "3" || v.startsWith("baja") || v === "p3") return 3;
    return 2;
  }

  function toDate(value) {
    const v = String(value || "").trim();
    let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);

    if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");

    m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);

    if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");

    return "";
  }

  const PARSERS = {
    ideas: {
      label: "Ideas",
      hint: "Una por línea: título | formato | pilar | descripción | prioridad (alta/media/baja). Solo el título es obligatorio.",
      parse(row) {
        if (row.obj) {
          const o = row.obj;
          return { title: pick(o, ["titulo", "title", "idea", "nombre"]), format: pick(o, ["formato", "format"]), pillar: pick(o, ["pilar", "pillar"]), text: pick(o, ["descripcion", "text", "texto", "detalle", "nota"]), priority: pick(o, ["prioridad", "priority"]), place: pick(o, ["lugar", "place"]), species: pick(o, ["especie", "species"]) };
        }
        const c = row.cols;
        return { title: c[0], format: c[1], pillar: c[2], text: c[3], priority: c[4] };
      },
      valid: r => Boolean(r.title)
    },
    posts: {
      label: "Publicaciones del calendario",
      hint: "Una por línea: fecha (2027-01-15 o 15/01/2027) | formato | título | pilar | campaña | nota.",
      parse(row) {
        if (row.obj) {
          const o = row.obj;
          return { date: pick(o, ["fecha", "date"]), format: pick(o, ["formato", "format"]), title: pick(o, ["titulo", "title", "idea"]), pillar: pick(o, ["pilar", "pillar"]), campaign: pick(o, ["campana", "campaign"]), text: pick(o, ["nota", "descripcion", "text", "caption"]) };
        }
        const c = row.cols;
        return { date: c[0], format: c[1], title: c[2], pillar: c[3], campaign: c[4], text: c[5] };
      },
      valid: r => Boolean(r.title)
    },
    pillars: {
      label: "Pilares de contenido",
      hint: "Uno por línea: nombre | descripción | meta de publicaciones por semana.",
      parse(row) {
        if (row.obj) {
          const o = row.obj;
          return { name: pick(o, ["nombre", "name", "pilar"]), description: pick(o, ["descripcion", "description"]), goal: pick(o, ["meta", "goal", "semana"]) };
        }
        const c = row.cols;
        return { name: c[0], description: c[1], goal: c[2] };
      },
      valid: r => Boolean(r.name)
    },
    campaigns: {
      label: "Campañas",
      hint: "Una por línea: nombre | inicio | fin | objetivo (fechas como 2027-02-01).",
      parse(row) {
        if (row.obj) {
          const o = row.obj;
          return { name: pick(o, ["nombre", "name", "campana"]), start: pick(o, ["inicio", "start"]), end: pick(o, ["fin", "end"]), goal: pick(o, ["objetivo", "goal"]) };
        }
        const c = row.cols;
        return { name: c[0], start: c[1], end: c[2], goal: c[3] };
      },
      valid: r => Boolean(r.name)
    }
  };

  function findByName(list, name) {
    const n = norm(name);
    return n ? list.find(x => norm(x.name) === n) : null;
  }

  // Aplica las filas ya revisadas. Vuelve a importar lo mismo: no duplica.
  function apply(type, rows, createMissing) {
    const added = { n: 0, skipped: 0, pillars: 0, campaigns: 0 };

    const ensurePillar = name => {
      if (!name) return "";
      const found = findByName(U.pillars(), name);
      if (found) return found.id;
      if (!createMissing) return "";
      const item = O().put("pillars", { name: String(name).trim(), description: "", goal: 0, tone: U.pillars().length % 4, order: U.pillars().length + 1 });
      added.pillars++;
      return item.id;
    };

    const ensureCampaign = name => {
      if (!name) return "";
      const found = findByName(U.campaigns(), name);
      if (found) return found.id;
      if (!createMissing) return "";
      const item = O().put("campaigns", { name: String(name).trim(), start: "", end: "", goal: "", notes: "" });
      added.campaigns++;
      return item.id;
    };

    rows.forEach(r => {
      if (type === "ideas") {
        if (O().list("ideas").some(i => norm(i.title) === norm(r.title))) { added.skipped++; return; }
        O().put("ideas", { title: r.title, text: r.text || "", format: toFormat(r.format), source: "Importada", image: "", pillarId: ensurePillar(r.pillar), priority: toPriority(r.priority), status: "nueva", tags: [], place: r.place || "", species: r.species || "" });
      } else if (type === "posts") {
        const date = toDate(r.date);
        if (O().list("posts").some(p => norm(p.title) === norm(r.title) && p.date === date)) { added.skipped++; return; }
        O().put("posts", P().newPost({ title: r.title, date, format: toFormat(r.format), note: r.text || "", pillarId: ensurePillar(r.pillar), campaignId: ensureCampaign(r.campaign) }));
      } else if (type === "pillars") {
        if (findByName(U.pillars(), r.name)) { added.skipped++; return; }
        O().put("pillars", { name: r.name, description: r.description || "", goal: Number(r.goal) || 0, tone: U.pillars().length % 4, order: U.pillars().length + 1 });
      } else if (type === "campaigns") {
        if (findByName(U.campaigns(), r.name)) { added.skipped++; return; }
        O().put("campaigns", { name: r.name, start: toDate(r.start), end: toDate(r.end), goal: r.goal || "", notes: "" });
      }
      added.n++;
    });

    return added;
  }

  function importDialog(startType) {
    if (!ok()) return;

    const form = U.el("div", undefined, "pl-form");
    const type = U.select(Object.entries(PARSERS).map(([k, v]) => [k, v.label]), startType || "ideas");
    const hint = U.el("p", "", "pl-note");
    const text = U.textarea("", 8, "Pega aquí el texto o JSON");
    const create = U.input("checkbox", "");
    create.checked = true;
    create.style.width = "auto";
    const createRow = U.el("label");
    createRow.style.cssText = "display:flex;gap:8px;align-items:center;font-weight:500";
    createRow.append(create, document.createTextNode("Crear los pilares y campañas que no existan"));

    const setHint = () => { hint.textContent = PARSERS[type.value].hint; };
    type.onchange = setHint;
    setHint();

    form.append(U.field("¿Qué vas a importar?", type), hint, text, createRow,
      U.el("p", "Pega lo que te dio ChatGPT o Claude. Antes de guardar verás un resumen. Si algo ya existe, se omite.", "pl-note"));

    window.wandersSimpleModal("Importar desde ChatGPT o Claude", form, [
      ["Cancelar", false],
      ["Revisar", true, () => {
        const kind = type.value;
        const parser = PARSERS[kind];
        const rows = rowsFrom(text.value).map(parser.parse).filter(parser.valid);

        if (!rows.length) {
          window.wandersSimpleModal("No encontré nada para importar", U.el("p", "Revisa que cada elemento esté en su propia línea, separado por “|”, o pega un JSON."), [["Entendido", true]]);
          return false;
        }

        const body = U.el("div", undefined, "pl-form");
        body.append(U.el("p", "Se agregarán " + rows.length + " elemento(s) de “" + parser.label + "”. Lo que ya exista se omitirá."));
        rows.slice(0, 8).forEach(r => body.append(U.el("p", "• " + (r.title || r.name) + (r.date ? " · " + r.date : ""), "pl-note")));
        if (rows.length > 8) body.append(U.el("p", "… y " + (rows.length - 8) + " más.", "pl-note"));

        window.wandersSimpleModal("Revisar importación", body, [
          ["Cancelar", false],
          ["Agregar", true, () => {
            const r = apply(kind, rows, create.checked);
            U.toast("Importado: " + r.n + " nuevo(s)" + (r.skipped ? ", " + r.skipped + " ya existían" : "") + (r.pillars ? ", " + r.pillars + " pilar(es) creado(s)" : "") + (r.campaigns ? ", " + r.campaigns + " campaña(s) creada(s)" : "") + ".");
          }]
        ]);
      }]
    ]);
  }

  // ---------- ideas ----------

  function editIdea(idea) {
    const base = Object.assign({ id: "", title: "", text: "", format: "Foto", source: "Mi idea", image: "", pillarId: "", priority: 2, status: "nueva", tags: [], place: "", species: "" }, idea);
    const form = U.el("div", undefined, "pl-form");
    const title = U.input("text", base.title, "Título de la idea");
    const text = U.textarea(base.text, 5, "Describe la idea o pega lo que recomendó ChatGPT o Claude");
    const format = U.select(U.FORMATS, base.format);
    const pillar = U.select([["", "Sin pilar"], ...U.pillars().map(x => [x.id, x.name])], base.pillarId);
    const priority = U.select(PRIORITY, base.priority);
    const status = U.select(IDEA_STATUS, base.status);
    const tags = U.input("text", (base.tags || []).join(", "), "Etiquetas separadas por coma");
    const places = window.wandersPlaces ? window.wandersPlaces.list() : [];
    const place = U.select([["", "Sin lugar"], ...places.map(n => [n, n])], base.place);
    const species = U.input("text", base.species, "Especie (opcional)");
    const source = U.select(["Mi idea", "ChatGPT", "Claude", "Instagram", "Otro", "Wanders", "Importada"], base.source);
    const file = U.input("file", "");
    file.accept = "image/*";
    let image = base.image;

    form.append(U.field("Título", title), U.field("Idea", text), U.field("Formato", format), U.field("Pilar", pillar),
      U.field("Prioridad", priority), U.field("Estado", status), U.field("Lugar de buceo", place), U.field("Especie", species),
      U.field("Etiquetas", tags), U.field("De dónde viene", source), U.field("Imagen de ejemplo (opcional)", file));

    file.onchange = async () => { if (file.files[0]) image = await U.thumbFromFile(file.files[0]); };

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!title.value.trim() && !text.value.trim()) { U.toast("Escribe un título o una descripción."); return false; }
      O().put("ideas", Object.assign({}, base, {
        title: title.value.trim() || "Mi idea", text: text.value.trim(), format: format.value, pillarId: pillar.value,
        priority: Number(priority.value), status: status.value, place: place.value, species: species.value.trim(),
        tags: tags.value.split(",").map(x => x.trim()).filter(Boolean), source: source.value, image
      }));
    }]];

    if (base.id) {
      buttons.splice(1, 0, ["Quitar", false, () => O().remove("ideas", base.id)]);
    }

    window.wandersSimpleModal(base.id ? "Editar idea" : "Nueva idea", form, buttons);
  }

  function toCalendar(idea) {
    const post = O().put("posts", P().newPost({
      title: idea.title, date: U.nextFreeDate(), stage: "idea", format: idea.format, note: idea.text,
      thumb: idea.image || "", pillarId: idea.pillarId, place: idea.place, ideaId: idea.id
    }));

    O().put("ideas", Object.assign({}, idea, { status: "usada", postId: post.id }));
    P().goTab("calendar");
  }

  function ideaCard(idea) {
    const card = U.el("div", undefined, "pl-card");
    const head = U.el("div", undefined, "pl-row");
    const tag = U.pillarTag(idea.pillarId);
    if (tag) head.append(tag);
    head.append(U.el("h3", idea.title));
    card.append(head, U.el("p", idea.text));

    if (idea.image) {
      const img = U.el("img");
      img.src = idea.image;
      img.style.cssText = "max-width:160px;border-radius:8px";
      card.append(img);
    }

    const bits = [idea.format, "Prioridad " + (PRIORITY.find(x => x[0] === idea.priority) || PRIORITY[1])[1].toLowerCase()];
    if (idea.place) bits.push(idea.place);
    if (idea.species) bits.push(idea.species);
    if (idea.source) bits.push(idea.source);
    if ((idea.tags || []).length) bits.push("#" + idea.tags.join(" #"));
    card.append(U.el("p", bits.join(" · "), "pl-note"));

    const row = U.el("div", undefined, "pl-row");

    if (idea.status === "nueva") {
      row.append(U.button("Agregar al calendario", "pl-small pl-primary", () => toCalendar(idea)));
    } else {
      row.append(U.el("span", idea.status === "usada" ? "Ya está en el calendario" : "Descartada", "pl-note"));
    }

    row.append(U.button("Editar", "pl-small", () => editIdea(idea)));

    if (idea.status === "nueva") {
      row.append(U.button("Descartar", "pl-small", () => O().put("ideas", Object.assign({}, idea, { status: "descartada" }))));
    } else {
      row.append(U.button("Volver a nueva", "pl-small", () => O().put("ideas", Object.assign({}, idea, { status: "nueva" }))));
    }

    card.append(row);
    return card;
  }

  function renderIdeas(body) {
    const top = U.el("div", undefined, "pl-row");
    top.append(
      U.button("+ Nueva idea", "pl-small pl-primary", () => editIdea({})),
      U.button("Importar de ChatGPT o Claude", "pl-small", () => importDialog("ideas")),
      U.button("Copiar petición para pedir ideas", "pl-small", async function () {
        const names = U.pillars().map(x => x.name).join(", ");
        const text = "Dame 10 ideas de publicaciones para el Instagram de Wanders by Vale (buceo y fotografía submarina)" +
          (names ? ", repartidas entre estos pilares de contenido: " + names : "") +
          ". Respóndeme UNA idea por línea con este formato exacto: título | formato (foto, carrusel, reel o historia) | pilar | descripción breve con gancho | prioridad (alta, media o baja).";
        const done = await U.copyText(text);
        U.toast(done ? "Copiado. Pégalo en ChatGPT o Claude y luego usa “Importar”." : "No pude copiar.");
      })
    );
    body.append(top);

    const bar = U.el("div", undefined, "pl-filters");
    const fp = U.select([["", "Todos los pilares"], ...U.pillars().map(x => [x.id, x.name])], ideaFilter.pillar);
    const fs = U.select([["", "Todas"], ...IDEA_STATUS], ideaFilter.status);
    fp.onchange = () => { ideaFilter.pillar = fp.value; P().render(); };
    fs.onchange = () => { ideaFilter.status = fs.value; P().render(); };
    if (U.pillars().length) bar.append(fp);
    bar.append(fs);
    body.append(bar);

    const ideas = O().list("ideas")
      .filter(i => (!ideaFilter.pillar || i.pillarId === ideaFilter.pillar) && (!ideaFilter.status || i.status === ideaFilter.status))
      .sort((a, b) => (a.priority || 2) - (b.priority || 2) || (b.updatedAt || 0) - (a.updatedAt || 0));

    body.append(U.el("p", ideas.length + " idea(s)", "pl-note"));
    ideas.forEach(i => body.append(ideaCard(i)));

    if (!ideas.length) body.append(U.el("p", "No hay ideas con este filtro.", "pl-empty"));
  }

  // ---------- pilares ----------

  function editPillar(pillar) {
    const base = Object.assign({ id: "", name: "", description: "", goal: 0, tone: 1, order: U.pillars().length + 1 }, pillar);
    const form = U.el("div", undefined, "pl-form");
    const name = U.input("text", base.name, "Ej. Especies marinas");
    const desc = U.textarea(base.description, 3, "¿De qué trata este pilar?");
    const goal = U.input("number", base.goal || "", "Publicaciones por semana");
    goal.min = "0";
    goal.max = "14";
    const tone = U.select(TONES, base.tone);

    form.append(U.field("Nombre", name), U.field("Descripción", desc), U.field("Meta: publicaciones por semana", goal), U.field("Color en el calendario", tone));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!name.value.trim()) { U.toast("Escribe el nombre del pilar."); return false; }
      O().put("pillars", Object.assign({}, base, { name: name.value.trim(), description: desc.value.trim(), goal: Number(goal.value) || 0, tone: Number(tone.value) }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("pillars", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar pilar" : "Nuevo pilar", form, buttons);
  }

  function renderPillars(body) {
    const top = U.el("div", undefined, "pl-row");
    top.append(
      U.button("+ Nuevo pilar", "pl-small pl-primary", () => editPillar({})),
      U.button("Importar de ChatGPT o Claude", "pl-small", () => importDialog("pillars"))
    );
    body.append(top);

    const list = U.pillars();

    if (!list.length) {
      body.append(U.el("p", "Los pilares son los grandes temas de tu contenido. Ayudan a balancear qué publicas. Crea los tuyos, impórtalos de ChatGPT o empieza con estos ejemplos (los puedes editar o quitar).", "pl-empty"));
      body.append(U.button("Usar 5 pilares de ejemplo", "pl-small", () => {
        EXAMPLE_PILLARS.forEach(([name, description, goal], i) => O().put("pillars", { name, description, goal, tone: i % 4, order: i + 1 }));
      }));
      return;
    }

    const t = U.today();
    const back = U.iso(new Date(Date.now() - 30 * 86400000));
    const limit = U.iso(new Date(Date.now() + 30 * 86400000));
    const posts = O().list("posts");
    const max = Math.max(1, ...list.map(x => posts.filter(p => p.pillarId === x.id && p.date >= back && p.date <= limit).length));

    list.forEach(x => {
      const card = U.el("div", undefined, "pl-card");
      const head = U.el("div", undefined, "pl-row");
      head.append(U.pillarTag(x.id), U.el("h3", x.name));
      card.append(head);
      if (x.description) card.append(U.el("p", x.description));
      const past = posts.filter(p => p.pillarId === x.id && p.date >= back && p.date < t).length;
      const next = posts.filter(p => p.pillarId === x.id && p.date >= t && p.date <= limit).length;
      const bar = U.el("div", undefined, "pl-bar");
      const fill = U.el("i");
      fill.style.width = Math.round(((past + next) / max) * 100) + "%";
      bar.append(fill);
      card.append(bar, U.el("p", past + " en los últimos 30 días · " + next + " en los próximos 30" + (x.goal ? " · meta " + x.goal + "/semana (≈ " + Math.round(x.goal * 4.3) + " al mes)" : ""), "pl-note"));
      card.append(U.button("Editar", "pl-small", () => editPillar(x)));
      body.append(card);
    });
  }

  // ---------- campañas ----------

  function campaignState(c) {
    const t = U.today();

    if (c.end && c.end < t) return "Terminada";
    if (c.start && c.start > t) return "Planeada";
    return "Activa";
  }

  function editCampaign(campaign) {
    const base = Object.assign({ id: "", name: "", start: "", end: "", goal: "", notes: "" }, campaign);
    const form = U.el("div", undefined, "pl-form");
    const name = U.input("text", base.name, "Ej. Temporada de mantas");
    const start = U.input("date", base.start);
    const end = U.input("date", base.end);
    const goal = U.textarea(base.goal, 2, "¿Qué quieres lograr? (seguidores, ventas, visibilidad…)");
    const notes = U.textarea(base.notes, 3, "Notas");

    form.append(U.field("Nombre", name), U.field("Inicio", start), U.field("Fin", end), U.field("Objetivo", goal), U.field("Notas", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!name.value.trim()) { U.toast("Escribe el nombre de la campaña."); return false; }
      O().put("campaigns", Object.assign({}, base, { name: name.value.trim(), start: start.value, end: end.value, goal: goal.value.trim(), notes: notes.value.trim() }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("campaigns", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar campaña" : "Nueva campaña", form, buttons);
  }

  function renderCampaigns(body) {
    const top = U.el("div", undefined, "pl-row");
    top.append(
      U.button("+ Nueva campaña", "pl-small pl-primary", () => editCampaign({})),
      U.button("Importar de ChatGPT o Claude", "pl-small", () => importDialog("campaigns"))
    );
    body.append(top);

    const list = U.campaigns();

    if (!list.length) {
      body.append(U.el("p", "Una campaña agrupa publicaciones con un mismo objetivo y fechas (por ejemplo, un viaje o un lanzamiento). Crea la primera o impórtala de ChatGPT.", "pl-empty"));
      return;
    }

    const posts = O().list("posts");

    list.forEach(c => {
      const mine = posts.filter(p => p.campaignId === c.id);
      const done = mine.filter(p => p.stage === "publicado").length;
      const card = U.el("div", undefined, "pl-card");
      card.append(U.el("h3", c.name));
      card.append(U.el("p", campaignState(c) + " · " + (c.start ? U.prettyDate(c.start) : "sin inicio") + " a " + (c.end ? U.prettyDate(c.end) : "sin fin"), "pl-note"));
      if (c.goal) card.append(U.el("p", "Objetivo: " + c.goal));
      const bar = U.el("div", undefined, "pl-bar");
      const fill = U.el("i");
      fill.style.width = (mine.length ? Math.round(done / mine.length * 100) : 0) + "%";
      bar.append(fill);
      card.append(bar, U.el("p", done + " de " + mine.length + " publicaciones ya salieron", "pl-note"));

      const row = U.el("div", undefined, "pl-row");
      row.append(
        U.button("Ver producción", "pl-small pl-primary", () => { P().setFilter({ campaign: c.id }); P().goTab("production"); }),
        U.button("+ Publicación", "pl-small", () => P().editPost(P().newPost({ campaignId: c.id, date: c.start && c.start > U.today() ? c.start : U.today() }))),
        U.button("Editar", "pl-small", () => editCampaign(c))
      );
      card.append(row);
      body.append(card);
    });
  }

  function init() {
    if (!ok() || !document.getElementById("planner")) return false;
    P().addTab("ideas", "Ideas", renderIdeas, 30);
    P().addTab("pillars", "Pilares", renderPillars, 40);
    P().addTab("campaigns", "Campañas", renderCampaigns, 50);
    return true;
  }

  function start() {
    if (init()) return;
    let tries = 0;
    const timer = setInterval(() => { if (init() || ++tries > 40) clearInterval(timer); }, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.wandersPlan = { importDialog, apply, rowsFrom, PARSERS };
})();
