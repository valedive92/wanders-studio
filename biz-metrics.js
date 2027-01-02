/* ==========================================
   WANDERS — NEGOCIO · Estadísticas
   - Registro manual de métricas por publicación y seguidores.
   - Importador de archivos CSV de Meta Business Suite (Instagram):
     detecta columnas en español o inglés y deja corregirlas antes de guardar.
   - Tablero: alcance, interacciones, guardados, seguidores, mejores
     publicaciones y qué formato o pilar funciona mejor.
   Volver a importar el mismo archivo actualiza, no duplica.
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;
  const P = () => window.wandersPlanner;
  const B = () => window.wandersBiz;
  let U = null;
  let period = 30;

  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

  function ok() {
    if (!U && P()) U = P().ui;
    return Boolean(U && O() && B());
  }

  // ---------- CSV ----------

  function parseCSV(text) {
    let t = String(text || "").replace(/^\uFEFF/, "");
    let delim = null;
    const sep = /^sep=(.)\s*\r?\n/i.exec(t);

    if (sep) {
      delim = sep[1];
      t = t.slice(sep[0].length);
    }

    if (!delim) {
      const first = t.split(/\r?\n/).find(l => l.trim()) || "";
      const counts = [",", ";", "\t"].map(d => [d, first.split(d).length]);
      delim = counts.sort((a, b) => b[1] - a[1])[0][0];
    }

    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;

    for (let i = 0; i < t.length; i++) {
      const c = t[i];

      if (quoted) {
        if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') {
        quoted = true;
      } else if (c === delim) {
        row.push(cell);
        cell = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && t[i + 1] === "\n") i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += c;
      }
    }

    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }

    return rows.filter(r => r.some(x => String(x).trim() !== "")).map(r => r.map(x => String(x).trim()));
  }

  function toNumber(value) {
    let v = String(value === undefined || value === null ? "" : value).trim();

    if (!v || v === "-" || v === "—") return 0;

    v = v.replace(/[\s%$€]/g, "");

    if (/^-?\d{1,3}([.,]\d{3})+$/.test(v)) v = v.replace(/[.,]/g, "");
    else if (/,/.test(v) && /\./.test(v)) v = v.replace(/,/g, "");
    else v = v.replace(",", ".");

    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  }

  function toDate(value, order) {
    const v = String(value || "").trim();
    let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);

    if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");

    m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);

    if (m) {
      const y = m[3].length === 2 ? "20" + m[3] : m[3];
      const [d, mo] = order === "mdy" ? [m[2], m[1]] : [m[1], m[2]];
      return y + "-" + mo.padStart(2, "0") + "-" + d.padStart(2, "0");
    }

    return "";
  }

  function guessOrder(values) {
    let dmy = false, mdy = false;

    values.forEach(v => {
      const m = String(v).match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/);
      if (!m) return;
      if (Number(m[1]) > 12) dmy = true;
      if (Number(m[2]) > 12) mdy = true;
    });

    return mdy && !dmy ? "mdy" : "dmy";
  }

  // ---------- detección de columnas ----------

  const FIELDS = [
    ["date", "Fecha de publicación", ["date", "fecha", "dia", "day", "publish time", "hora de publicacion", "fecha de publicacion", "publication time", "time", "hora"]],
    ["extId", "Identificador", ["post id", "identificador de la publicacion", "id de la publicacion", "id", "identificador"]],
    ["link", "Enlace", ["permalink", "enlace permanente", "enlace", "url"]],
    ["title", "Texto o descripción", ["description", "descripcion", "title", "titulo", "caption", "texto", "leyenda"]],
    ["type", "Tipo", ["post type", "tipo de publicacion", "tipo", "type", "media type"]],
    ["reach", "Alcance", ["reach", "alcance", "cuentas alcanzadas", "accounts reached"]],
    ["views", "Visualizaciones", ["views", "visualizaciones", "impressions", "impresiones", "plays", "reproducciones"]],
    ["likes", "Me gusta", ["likes", "me gusta", "reacciones", "reactions"]],
    ["comments", "Comentarios", ["comments", "comentarios"]],
    ["shares", "Compartidos", ["shares", "compartidos", "veces que se compartio", "veces compartido", "compartidas"]],
    ["saves", "Guardados", ["saves", "guardados", "veces que se guardo", "guardadas"]],
    ["follows", "Seguidores nuevos", ["follows", "seguidores nuevos", "nuevos seguidores", "seguidores", "follows gained"]]
  ];

  const DAILY_METRICS = [["reach", "Alcance"], ["views", "Visualizaciones"], ["follows", "Seguidores nuevos"], ["visits", "Visitas al perfil"], ["other", "Otra"]];

  function analyze(rows) {
    // El encabezado es la primera fila con 2+ columnas que incluye una columna de fecha.
    let h = -1;

    for (let i = 0; i < Math.min(rows.length, 12); i++) {
      const cells = rows[i].map(norm);
      if (cells.filter(Boolean).length >= 2 && cells.some(c => FIELDS[0][2].includes(c))) { h = i; break; }
    }

    if (h < 0) return null;

    const headers = rows[h];
    const data = rows.slice(h + 1);
    const nh = headers.map(norm);
    const mapping = {};

    FIELDS.forEach(([key, , aliases]) => {
      const i = nh.findIndex(c => aliases.includes(c));
      if (i >= 0 && !Object.values(mapping).includes(i)) mapping[key] = i;
    });

    const postLike = ["extId", "link", "title", "type"].some(k => mapping[k] !== undefined);
    const title = h > 0 && rows[h - 1].filter(Boolean).length === 1 ? rows[h - 1][0] : "";
    let metric = "other";
    const nt = norm(title);

    if (/alcance|reach/.test(nt)) metric = "reach";
    else if (/visualiz|views|impres/.test(nt)) metric = "views";
    else if (/seguid|follow/.test(nt)) metric = "follows";
    else if (/visita|visit/.test(nt)) metric = "visits";

    return { kind: postLike ? "posts" : "daily", headers, data, mapping, metric, title, dateSamples: data.slice(0, 40).map(r => r[mapping.date]) };
  }

  // ---------- guardado ----------

  function hash(text) {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function normLink(link) {
    return String(link || "").split("?")[0].replace(/\/+$/, "").toLowerCase();
  }

  function guessPostId(rec) {
    const posts = O().list("posts");
    const l = normLink(rec.link);

    if (l) {
      const byUrl = posts.find(p => p.url && normLink(p.url) === l);
      if (byUrl) return byUrl.id;
    }

    const sameDay = posts.filter(p => p.date === rec.date && p.stage === "publicado");
    return sameDay.length === 1 ? sameDay[0].id : "";
  }

  function saveMetric(rec) {
    O().put("metrics", rec);
  }

  function importPosts(info, map, order, source) {
    let n = 0;

    info.data.forEach(r => {
      const get = k => (map[k] === undefined || map[k] === "" ? "" : r[map[k]]);
      const date = toDate(get("date"), order);

      if (!date) return;

      const title = String(get("title") || "").replace(/\s+/g, " ").slice(0, 140) || "Publicación del " + date;
      const key = get("extId") || normLink(get("link")) || date + "|" + title.slice(0, 40);
      const rec = {
        id: "m-" + hash(String(key)),
        kind: "post",
        date,
        title,
        type: get("type"),
        extId: get("extId"),
        link: get("link"),
        reach: toNumber(get("reach")),
        views: toNumber(get("views")),
        likes: toNumber(get("likes")),
        comments: toNumber(get("comments")),
        shares: toNumber(get("shares")),
        saves: toNumber(get("saves")),
        follows: toNumber(get("follows")),
        source
      };
      const prev = O().get("metrics", rec.id);

      rec.postId = (prev && prev.postId) || guessPostId(rec);
      saveMetric(rec);
      n++;
    });

    return n;
  }

  function importDaily(info, map, order, metric) {
    const valueCol = info.headers.findIndex((h, i) => i !== map.date);
    const byMonth = {};
    let n = 0;

    info.data.forEach(r => {
      const date = toDate(r[map.date], order);

      if (!date) return;

      const v = toNumber(r[valueCol < 0 ? 1 : valueCol]);
      const mk = date.slice(0, 7);
      (byMonth[mk] = byMonth[mk] || {})[date] = v;
      n++;
    });

    Object.entries(byMonth).forEach(([mk, vals]) => {
      const id = "d-" + metric + "-" + mk;
      const prev = O().get("metrics", id);
      saveMetric({ id, kind: "daily", metric, month: mk, values: Object.assign({}, prev ? prev.values : {}, vals), date: mk + "-01", source: "meta" });
    });

    return n;
  }

  // ---------- diálogos ----------

  function importDialog() {
    if (!ok()) return;

    const form = U.el("div", undefined, "pl-form");
    const file = U.input("file", "");
    file.accept = ".csv,text/csv,text/plain";
    const text = U.textarea("", 5, "…o pega aquí el contenido del archivo");

    form.append(
      U.el("p", "En Meta Business Suite: Estadísticas → Exportar datos → elige el periodo y el formato CSV. Luego súbelo aquí.", "pl-note"),
      U.field("Archivo CSV", file), text,
      U.el("p", "Si Meta te dio un archivo de Excel (.xlsx), ábrelo y guárdalo como CSV.", "pl-note")
    );

    window.wandersSimpleModal("Importar estadísticas de Meta", form, [
      ["Cancelar", false],
      ["Revisar", true, async () => {
        let raw = text.value;

        if (file.files[0]) {
          if (/\.xlsx?$/i.test(file.files[0].name)) {
            window.wandersSimpleModal("Formato no compatible", U.el("p", "Guárdalo como CSV desde Excel (Archivo → Guardar como → CSV) y vuelve a intentarlo."), [["Entendido", true]]);
            return;
          }
          raw = await file.files[0].text();
        }

        const info = analyze(parseCSV(raw));

        if (!info || !info.data.length) {
          window.wandersSimpleModal("No reconocí el archivo", U.el("p", "No encontré una columna de fecha. Revisa que sea el CSV de Meta Business Suite, o usa “+ Registrar a mano”."), [["Entendido", true]]);
          return;
        }

        reviewDialog(info, file.files[0] ? file.files[0].name : "pegado");
      }]
    ]);
  }

  function reviewDialog(info, sourceName) {
    const form = U.el("div", undefined, "pl-form");
    const kind = U.select([["posts", "Estadísticas por publicación"], ["daily", "Serie diaria (un dato por día)"]], info.kind);
    const order = U.select([["dmy", "Día/Mes/Año (15/01/2027)"], ["mdy", "Mes/Día/Año (01/15/2027)"]], guessOrder(info.dateSamples));
    const colOptions = [["", "(no usar)"], ...info.headers.map((h, i) => [String(i), h || "Columna " + (i + 1)])];
    const selects = {};
    const mapBox = U.el("div", undefined, "pl-form");

    FIELDS.forEach(([key, label]) => {
      const s = U.select(colOptions, info.mapping[key] === undefined ? "" : String(info.mapping[key]));
      selects[key] = s;
      mapBox.append(U.field(label, s));
    });

    const metric = U.select(DAILY_METRICS, info.metric);
    const metricRow = U.field("¿Qué mide la serie?", metric);
    const preview = U.el("p", "", "pl-note");

    const update = () => {
      const isPosts = kind.value === "posts";
      mapBox.style.display = isPosts ? "grid" : "none";
      metricRow.style.display = isPosts ? "none" : "grid";
      const di = selects.date.value;
      const good = info.data.filter(r => di !== "" && toDate(r[Number(di)], order.value)).length;
      preview.textContent = good + " de " + info.data.length + " filas tienen una fecha válida y se importarán.";
    };

    [kind, order, selects.date].forEach(s => { s.onchange = update; });
    update();

    form.append(
      U.el("p", "Archivo: " + sourceName + " · " + info.data.length + " filas. Revisa que las columnas estén bien reconocidas.", "pl-note"),
      U.field("Tipo de archivo", kind), U.field("Formato de fecha", order), metricRow, mapBox, preview
    );

    window.wandersSimpleModal("Revisar importación", form, [
      ["Cancelar", false],
      ["Importar", true, () => {
        const map = {};
        Object.entries(selects).forEach(([k, s]) => { if (s.value !== "") map[k] = Number(s.value); });

        if (map.date === undefined) { U.toast("Elige cuál columna es la fecha."); return; }

        const n = kind.value === "posts" ? importPosts(info, map, order.value, "meta") : importDaily(info, map, order.value, metric.value);
        U.toast("Importadas " + n + " filas. Si vuelves a importar el mismo archivo se actualizan, no se duplican.");
      }]
    ]);
  }

  function manualPost(rec) {
    const base = Object.assign({ id: "", kind: "post", date: B().today(), title: "", postId: "", reach: "", views: "", likes: "", comments: "", shares: "", saves: "", follows: "" }, rec);
    const form = U.el("div", undefined, "pl-form");
    const posts = O().list("posts").filter(p => p.stage === "publicado" || p.date <= B().today()).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const link = U.select([["", "Sin vincular"], ...posts.slice(0, 120).map(p => [p.id, (p.date || "") + " · " + p.title])], base.postId);
    const title = U.input("text", base.title, "Título de la publicación");
    const date = U.input("date", base.date);
    const nums = {};
    const numRow = U.el("div");
    numRow.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px";

    [["reach", "Alcance"], ["views", "Visualizaciones"], ["likes", "Me gusta"], ["comments", "Comentarios"], ["shares", "Compartidos"], ["saves", "Guardados"], ["follows", "Seguidores nuevos"]].forEach(([k, l]) => {
      const i = U.input("number", base[k], "0");
      i.min = "0";
      i.inputMode = "numeric";
      nums[k] = i;
      numRow.append(U.field(l, i));
    });

    link.onchange = () => {
      const p = O().get("posts", link.value);
      if (p) { title.value = p.title; if (p.date) date.value = p.date; }
    };

    form.append(U.field("Publicación del planeador", link), U.field("Título", title), U.field("Fecha de publicación", date), numRow,
      U.el("p", "Copia los números de Instagram (Ver estadísticas).", "pl-note"));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      const out = Object.assign({}, base, { title: title.value.trim() || "Publicación", date: date.value || B().today(), postId: link.value, source: base.source || "manual" });
      Object.keys(nums).forEach(k => { out[k] = Number(nums[k].value) || 0; });
      if (!out.id) out.id = "m-" + hash(out.postId || out.date + "|" + out.title);
      saveMetric(out);
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("metrics", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar métricas" : "Registrar métricas", form, buttons);
  }

  function manualFollowers() {
    const form = U.el("div", undefined, "pl-form");
    const date = U.input("date", B().today());
    const n = U.input("number", "", "Ej. 4200");
    n.inputMode = "numeric";
    form.append(U.field("Fecha", date), U.field("Seguidores hoy", n), U.el("p", "Anótalo una vez por semana y verás cómo crece tu cuenta.", "pl-note"));

    window.wandersSimpleModal("Registrar seguidores", form, [["Cancelar", false], ["Guardar", true, () => {
      if (!n.value) { U.toast("Escribe cuántos seguidores tienes."); return false; }
      saveMetric({ id: "a-" + date.value, kind: "account", date: date.value, followers: Number(n.value) || 0, source: "manual" });
    }]]);
  }

  // ---------- cálculos ----------

  const interactions = m => (m.likes || 0) + (m.comments || 0) + (m.shares || 0) + (m.saves || 0);
  const rate = m => ((m.reach || m.views) ? (interactions(m) / (m.reach || m.views)) * 100 : 0);

  function formatOf(m) {
    const post = m.postId ? O().get("posts", m.postId) : null;
    if (post) return post.format;
    const t = norm(m.type);
    if (/reel|video/.test(t)) return "Reel";
    if (/carou|carru/.test(t)) return "Carrusel";
    if (/stor|histor/.test(t)) return "Historia";
    return "Foto";
  }

  function range(days, offset = 0) {
    const end = B().addDays(B().today(), -offset);
    return [B().addDays(end, -days + 1), end];
  }

  function stats(list) {
    return {
      n: list.length,
      reach: B().sum(list, m => m.reach),
      views: B().sum(list, m => m.views),
      inter: B().sum(list, interactions),
      saves: B().sum(list, m => m.saves),
      follows: B().sum(list, m => m.follows),
      shares: B().sum(list, m => m.shares)
    };
  }

  function postMetrics() {
    return O().list("metrics").filter(m => m.kind === "post");
  }

  function accountSeries() {
    return O().list("metrics").filter(m => m.kind === "account" && m.followers).sort((a, b) => a.date.localeCompare(b.date));
  }

  function dailySeries(metric) {
    const out = {};
    O().list("metrics").filter(m => m.kind === "daily" && m.metric === metric).forEach(m => Object.assign(out, m.values));
    return out;
  }

  function overview(days) {
    const [a, b] = range(days);
    const [pa, pb] = range(days, days);
    const all = postMetrics();
    const cur = all.filter(m => m.date >= a && m.date <= b);
    const prev = all.filter(m => m.date >= pa && m.date <= pb);
    return { cur, prev, s: stats(cur), p: stats(prev), a, b };
  }

  // ---------- pantalla ----------

  function bucketBars(list, days) {
    const monthly = days > 120;
    const buckets = new Map();
    const [a, b] = range(days);
    let d = monthly ? a.slice(0, 7) : B().weekStart(a);

    while (d <= b) {
      buckets.set(d, 0);
      d = monthly ? (() => { const x = new Date(d + "-01T12:00:00"); x.setMonth(x.getMonth() + 1); return B().iso(x).slice(0, 7); })() : B().addDays(d, 7);
    }

    list.forEach(m => {
      const k = monthly ? m.date.slice(0, 7) : B().weekStart(m.date);
      if (buckets.has(k)) buckets.set(k, buckets.get(k) + (m.reach || m.views || 0));
    });

    return [...buckets.entries()].map(([k, v]) => ({ label: monthly ? B().monthLabel(k) : B().shortDate(k).replace(/ \d{4}$/, ""), value: v }));
  }

  function groupStats(list, keyFn) {
    const g = {};
    list.forEach(m => { const k = keyFn(m); if (k) (g[k] = g[k] || []).push(m); });
    return Object.entries(g).map(([k, arr]) => ({ k, n: arr.length, reach: B().sum(arr, m => m.reach || m.views) / arr.length, er: B().sum(arr, rate) / arr.length }))
      .sort((a, b) => b.er - a.er);
  }

  function renderStats(body) {
    const seg = U.el("div", undefined, "bz-seg");
    [[30, "30 días"], [90, "90 días"], [365, "12 meses"]].forEach(([d, l]) => seg.append(U.button(l, d === period ? "on" : "", () => { period = d; P().render(); })));
    body.append(seg);

    const top = U.el("div", undefined, "pl-row");
    top.append(
      U.button("Importar de Meta (CSV)", "pl-small pl-primary", importDialog),
      U.button("+ Registrar a mano", "pl-small", () => manualPost({})),
      U.button("+ Seguidores", "pl-small", manualFollowers)
    );
    body.append(top);

    const all = postMetrics();
    const { cur, prev, s, p } = overview(period);

    if (!all.length && !accountSeries().length) {
      body.append(U.el("p", "Aún no hay estadísticas. Importa el CSV de Meta Business Suite o registra una publicación a mano. Con 5 o más publicaciones empiezan a verse tendencias.", "pl-empty"));
      return;
    }

    const er = s.reach ? (s.inter / s.reach) * 100 : 0;
    const erPrev = p.reach ? (p.inter / p.reach) * 100 : 0;
    const acc = accountSeries();
    const growth = acc.length >= 2 ? acc[acc.length - 1].followers - acc[0].followers : 0;

    body.append(B().kpiRow([
      ["Publicaciones medidas", s.n, "antes: " + p.n],
      ["Alcance total", B().int(s.reach), B().change(s.reach, p.reach) + " vs. periodo anterior"],
      ["Interacciones", B().int(s.inter), B().change(s.inter, p.inter)],
      ["Tasa de interacción", B().pct(er), "antes: " + B().pct(erPrev)],
      ["Guardados", B().int(s.saves), B().change(s.saves, p.saves)],
      ["Seguidores nuevos", B().int(s.follows + 0), acc.length >= 2 ? "cuenta: " + (growth >= 0 ? "+" : "") + B().int(growth) + " en total" : "desde publicaciones"]
    ]));

    body.append(B().card("Alcance de tus publicaciones", B().bars(bucketBars(cur, period), { title: "Alcance por " + (period > 120 ? "mes" : "semana") }),
      U.el("p", "Suma del alcance de lo publicado en cada " + (period > 120 ? "mes" : "semana") + ".", "pl-note")));

    const reachDaily = dailySeries("reach");
    const dailyKeys = Object.keys(reachDaily).sort();

    if (dailyKeys.length > 3) {
      const [a, b] = range(Math.min(period, 90));
      const pts = dailyKeys.filter(k => k >= a && k <= b).map(k => ({ label: B().shortDate(k), value: reachDaily[k] }));
      if (pts.length > 2) body.append(B().card("Alcance diario de la cuenta", B().line(pts, { title: "Alcance diario" })));
    }

    if (acc.length >= 2) {
      body.append(B().card("Seguidores", B().line(acc.map(x => ({ label: B().shortDate(x.date), value: x.followers })), { title: "Seguidores" }),
        U.el("p", "De " + B().int(acc[0].followers) + " a " + B().int(acc[acc.length - 1].followers) + " (" + B().shortDate(acc[0].date) + " → " + B().shortDate(acc[acc.length - 1].date) + ").", "pl-note")));
    }

    const fmt = groupStats(cur.length >= 3 ? cur : all, formatOf);

    if (fmt.length) {
      body.append(B().card("Qué formato funciona mejor", B().hbars(fmt.map(f => ({ label: f.k + " (" + f.n + ")", value: f.er, note: "alcance medio " + B().int(f.reach) })), { format: v => B().pct(v) }),
        U.el("p", "Tasa de interacción media (interacciones ÷ alcance). Con pocas publicaciones es solo una pista.", "pl-note")));
    }

    const pil = groupStats(cur.length >= 3 ? cur : all, m => { const post = m.postId && O().get("posts", m.postId); const pl = post && post.pillarId && O().get("pillars", post.pillarId); return pl ? pl.name : ""; });

    if (pil.length) {
      body.append(B().card("Qué pilar funciona mejor", B().hbars(pil.map(f => ({ label: f.k + " (" + f.n + ")", value: f.er, note: "alcance medio " + B().int(f.reach) })), { format: v => B().pct(v) })));
    } else if (all.length) {
      body.append(U.el("p", "Vincula tus métricas a publicaciones del Planeador (con pilar) para ver qué pilar rinde más.", "pl-note"));
    }

    const top5 = (cur.length ? cur : all).slice().sort((a, b) => interactions(b) - interactions(a)).slice(0, 5);

    if (top5.length) {
      const table = U.el("table", undefined, "bz-table");
      table.innerHTML = "<tr><th>Publicación</th><th>Alcance</th><th>Interac.</th><th>Tasa</th></tr>";
      top5.forEach(m => {
        const tr = U.el("tr");
        const td = U.el("td");
        td.append(U.button(m.title.slice(0, 40), "", () => manualPost(m)));
        td.firstChild.style.cssText = "border:0;background:none;color:#183B40;text-align:left;padding:0;text-decoration:underline";
        td.append(U.el("br"), U.el("small", B().shortDate(m.date) + " · " + formatOf(m)));
        tr.append(td, U.el("td", B().int(m.reach || m.views)), U.el("td", B().int(interactions(m))), U.el("td", B().pct(rate(m))));
        table.append(tr);
      });
      body.append(B().card("Tus mejores publicaciones", table));
    }

    const recent = all.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
    const det = U.el("details", undefined, "pl-stage");
    det.append(U.el("summary", "Todos los registros (" + all.length + ")"));
    const inner = U.el("div", undefined, "pl-body");
    recent.forEach(m => {
      const r = U.el("div", undefined, "pl-row");
      r.append(U.el("span", B().shortDate(m.date) + " · " + m.title.slice(0, 34) + (m.postId ? " · vinculada" : ""), "pl-note"), U.button("Editar", "pl-small", () => manualPost(m)));
      inner.append(r);
    });
    det.append(inner);
    body.append(det);
  }

  function statsText() {
    const { s, p } = overview(period);
    const er = s.reach ? (s.inter / s.reach) * 100 : 0;
    const acc = accountSeries();
    const lines = ["ESTADÍSTICAS (últimos " + period + " días)",
      "- Publicaciones medidas: " + s.n + " (antes " + p.n + ")",
      "- Alcance total: " + s.reach + " (" + B().change(s.reach, p.reach) + ")",
      "- Interacciones: " + s.inter + " · tasa " + B().pct(er),
      "- Guardados: " + s.saves + " · Compartidos: " + s.shares + " · Seguidores nuevos: " + s.follows];

    if (acc.length) lines.push("- Seguidores: " + acc[acc.length - 1].followers + " al " + acc[acc.length - 1].date);

    const fmt = groupStats(overview(period).cur, formatOf);
    fmt.forEach(f => lines.push("- Formato " + f.k + ": " + f.n + " publicaciones, tasa media " + B().pct(f.er) + ", alcance medio " + Math.round(f.reach)));
    overview(period).cur.slice().sort((a, b) => interactions(b) - interactions(a)).slice(0, 5).forEach(m => lines.push("- Top: " + m.title + " (" + m.date + ") alcance " + (m.reach || m.views) + ", interacciones " + interactions(m)));

    return lines.join("\n");
  }

  function init() {
    if (!ok() || !document.getElementById("planner")) return false;
    P().addTab("stats", "Estadísticas", renderStats, 20, "business");
    return true;
  }

  function start() {
    if (init()) return;
    let tries = 0;
    const timer = setInterval(() => { if (init() || ++tries > 40) clearInterval(timer); }, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.wandersMetrics = { parseCSV, analyze, toNumber, toDate, importPosts, importDaily, overview, stats, interactions, rate, statsText, postMetrics, accountSeries, formatOf };
})();
