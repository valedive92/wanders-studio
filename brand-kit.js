/* ==========================================
   WANDERS — BIBLIOTECA DE MARCA
   Paletas, tipografías, logos, stickers y plantillas editables.
   Cada identidad se guarda por separado: "Wanders Studio" (esta app)
   y "Ocean Playground" (redes sociales). Nada se mezcla.
   Los archivos (logos, stickers) viven en tu Google Drive:
   Wanders Studio / Marca / <identidad>. Aquí solo se guarda el vínculo.
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;
  const P = () => window.wandersPlanner;
  let U = null;

  const IDENTITIES = [["studio", "Wanders Studio"], ["playground", "Ocean Playground"]];
  const TEMPLATE_TYPES = [["caption", "Caption"], ["hashtags", "Hashtags"], ["guion", "Guion de reel"], ["historia", "Historia"], ["otro", "Otro"]];
  const FONT_ROLES = ["Titulares", "Texto", "Detalles"];
  const APP_PALETTE = ["#101D20", "#183B40", "#648C76", "#A4C3AD", "#F4F3EE"];

  const PLAYGROUND_PALETTE = ["#FF713B", "#FFC83D", "#B9DB65", "#073B4C", "#FAFAF5", "#171717"];

  const EXAMPLE_TEMPLATES = [
    ["Especie de la semana", "caption", "{especie}\n\nLa vi en {lugar}. Dato curioso: …\n\nGuarda esta publicación para tu próxima inmersión."],
    ["Hashtags base de buceo", "hashtags", "#buceo #fotografiasubmarina #vidamarina #oceano #scubadiving #underwaterphotography"],
    ["Reel: un día de buceo", "guion", "1. Gancho (0-2 s): la mejor imagen del día.\n2. Preparación (3-8 s).\n3. Entrada al agua (9-15 s).\n4. El momento clave en {lugar} (16-25 s).\n5. Cierre con una pregunta."]
  ];

  let identity = "studio";

  function ok() {
    if (!U && P()) U = P().ui;
    return Boolean(U && O());
  }

  const identityName = id => (IDENTITIES.find(x => x[0] === id) || IDENTITIES[0])[1];
  const items = kind => O().list("brand").filter(b => b.identity === identity && b.kind === kind).sort((a, b) => a.name.localeCompare(b.name));

  // ---------- paletas ----------

  function editPalette(item) {
    const base = Object.assign({ id: "", kind: "palette", identity, name: "", colors: ["#183B40", "#648C76"], notes: "" }, item);
    let colors = base.colors.slice();
    const form = U.el("div", undefined, "pl-form");
    const name = U.input("text", base.name, "Ej. Paleta principal");
    const notes = U.textarea(base.notes, 2, "¿Dónde se usa?");
    const box = U.el("div");
    box.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";

    const draw = () => {
      box.replaceChildren();
      colors.forEach((c, i) => {
        const wrap = U.el("span");
        wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10px";
        const pick = U.input("color", c);
        pick.style.cssText = "width:46px;height:46px;padding:0;border:1px solid #A4C3AD;border-radius:10px;background:none";
        pick.oninput = () => { colors[i] = pick.value.toUpperCase(); hex.textContent = colors[i]; };
        const hex = U.el("span", c.toUpperCase());
        const del = U.button("quitar", "pl-mini", () => { colors.splice(i, 1); draw(); });
        del.style.padding = "2px 6px";
        wrap.append(pick, hex, del);
        box.append(wrap);
      });
      if (colors.length < 10) box.append(U.button("+ Color", "pl-mini", () => { colors.push("#A4C3AD"); draw(); }));
    };
    draw();

    form.append(U.field("Nombre", name), U.el("strong", "Colores"), box, U.field("Notas", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!name.value.trim() || !colors.length) { U.toast(colors.length ? "Escribe el nombre de la paleta." : "Agrega al menos un color."); return false; }
      O().put("brand", Object.assign({}, base, { name: name.value.trim(), colors, notes: notes.value.trim() }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("brand", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar paleta" : "Nueva paleta", form, buttons);
  }

  function paletteCard(item) {
    const card = U.el("div", undefined, "pl-card");
    card.append(U.el("h3", item.name));
    const row = U.el("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";

    item.colors.forEach(c => {
      const sw = U.button(c.toUpperCase(), "", async () => { U.toast((await U.copyText(c.toUpperCase())) ? c.toUpperCase() + " copiado" : "No pude copiar"); });
      sw.style.cssText = "width:78px;height:58px;border-radius:10px;border:1px solid #183B40;background:" + c + "!important;color:" + (lum(c) > 0.55 ? "#101D20" : "#F4F3EE") + "!important;font:600 11px Montserrat,sans-serif;cursor:pointer";
      row.append(sw);
    });

    card.append(row);
    if (item.notes) card.append(U.el("p", item.notes, "pl-note"));
    card.append(U.button("Editar", "pl-small", () => editPalette(item)));
    return card;
  }

  function lum(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    if (!m) return 0;
    const [r, g, b] = [m[1], m[2], m[3]].map(x => parseInt(x, 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // ---------- tipografías ----------

  function editFont(item) {
    const base = Object.assign({ id: "", kind: "font", identity, name: "", role: "Titulares", url: "", notes: "" }, item);
    const form = U.el("div", undefined, "pl-form");
    const name = U.input("text", base.name, "Ej. Montserrat");
    const role = U.select(FONT_ROLES, base.role);
    const url = U.input("url", base.url, "Enlace de descarga o de Google Fonts (opcional)");
    const notes = U.textarea(base.notes, 2, "Pesos, tamaños, dónde se usa");

    form.append(U.field("Nombre de la tipografía", name), U.field("Uso", role), U.field("Enlace", url), U.field("Notas", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!name.value.trim()) { U.toast("Escribe el nombre de la tipografía."); return false; }
      O().put("brand", Object.assign({}, base, { name: name.value.trim(), role: role.value, url: url.value.trim(), notes: notes.value.trim() }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("brand", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar tipografía" : "Nueva tipografía", form, buttons);
  }

  function fontCard(item) {
    const card = U.el("div", undefined, "pl-card");
    card.append(U.el("h3", item.name + " · " + item.role));
    const sample = U.el("p", "Explore. Capture. Create. — Aa Bb 123");
    sample.style.cssText = "font-size:20px;font-family:'" + item.name.replace(/'/g, "") + "',Montserrat,sans-serif";
    card.append(sample);
    if (item.notes) card.append(U.el("p", item.notes, "pl-note"));
    const row = U.el("div", undefined, "pl-row");

    if (/^https?:\/\//i.test(item.url)) {
      const a = U.el("a", "Abrir enlace", "pl-small");
      a.href = item.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.style.cssText = "display:inline-flex;align-items:center;text-decoration:none;color:#183B40";
      row.append(a);
    }

    row.append(U.button("Editar", "pl-small", () => editFont(item)));
    card.append(row);
    return card;
  }

  // ---------- logos y stickers (archivos en Drive) ----------

  function pngThumb(file, size = 160) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width || size;
        const h = img.naturalHeight || img.height || size;
        const scale = Math.min(1, size / Math.max(w, h));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * scale));
        c.height = Math.max(1, Math.round(h * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/png"));
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(""); };
      img.src = url;
    });
  }

  function uploadAsset(kind) {
    const drive = window.WandersDrive;
    const form = U.el("div", undefined, "pl-form");

    if (!drive || !drive.connected()) {
      form.append(U.el("p", "Para guardar logos y stickers hay que conectar Google Drive primero (botón en la Galería). Tus archivos se guardan en tu Drive, en Wanders Studio / Marca."));
      window.wandersSimpleModal("Conecta Google Drive", form, [["Cerrar", false], ["Ir a la Galería", true, () => openSection("library")]]);
      return;
    }

    const name = U.input("text", "", kind === "logo" ? "Ej. Logo horizontal claro" : "Ej. Sticker manta");
    const file = U.input("file", "");
    file.accept = "image/png,image/svg+xml,image/jpeg,image/webp";
    form.append(U.field("Nombre", name), U.field("Archivo (PNG con fondo transparente, SVG o JPG)", file),
      U.el("p", "Se guarda una copia en tu Drive. El archivo original no se modifica.", "pl-note"));

    window.wandersSimpleModal(kind === "logo" ? "Agregar logo" : "Agregar sticker", form, [
      ["Cancelar", false],
      ["Guardar", true, () => {
        const f = file.files[0];
        if (!f) { U.toast("Elige un archivo."); return false; }
        U.toast("Guardando en Drive…");
        saveOne(f, name.value.trim());
      }]
    ]);

    async function saveOne(f, label) {
        try {
          const token = drive.token();
          const parent = await drive.path(["Wanders Studio", "Marca", identityName(identity)], token);
          const up = await drive.upload({ name: f.name, mimeType: f.type || "application/octet-stream", parentId: parent }, f, token);
          const thumb = await pngThumb(f);
          O().put("brand", { kind, identity, name: label || f.name, driveId: up.id, fileName: f.name, mime: f.type, size: f.size, thumb });
          U.toast("Guardado en tu Drive.");
        } catch (error) {
          U.toast("No se pudo guardar: " + (error.message || error));
        }
    }
  }

  // ---------- paquete completo: un ZIP o varios archivos de una vez ----------

  const PACK_NAME = "01_Marca_Logos_Stickers_Plantillas.zip";
  const KIND_LABEL = { sticker: "stickers", logo: "logos", graphic: "portadas, destacadas e historias" };
  const MIME = { png: "image/png", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
  const extOf = path => (/\.([a-z0-9]+)$/i.exec(path) || ["", ""])[1].toLowerCase();
  const plain = text => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  // Lee un ZIP dentro del navegador, sin librerías externas.
  async function readZip(blob, depth) {
    const buf = await blob.arrayBuffer();
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);
    let end = -1;

    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }

    if (end < 0) throw new Error("El ZIP está incompleto o dañado. Descárgalo otra vez.");

    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);
    const out = [];

    for (let i = 0; i < count; i++) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new Error("No pude leer el contenido del ZIP.");

      const method = view.getUint16(at + 10, true);
      const size = view.getUint32(at + 20, true);
      const nameLen = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      const path = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));

      at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);

      const ext = extOf(path);
      const inner = ext === "zip" && !depth;

      if (/(^|\/)(__MACOSX\/|\.)/.test(path) || (!MIME[ext] && !inner)) continue;

      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      let data = new Blob([bytes.subarray(start, start + size)]);

      if (method === 8) {
        if (typeof DecompressionStream !== "function") throw new Error("Este navegador no puede abrir ZIP. Actualízalo o elige los archivos sueltos.");
        data = await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
      } else if (method !== 0) {
        continue;
      }

      if (inner) out.push(...(await readZip(data, 1)).map(x => ({ path: path + "/" + x.path, blob: x.blob })));
      else out.push({ path, blob: new Blob([data], { type: MIME[ext] }) });
    }

    return out;
  }

  const KIND_RULES = [
    ["sticker", /sticker/],
    ["graphic", /portada|destacada|historia|plantilla/],
    ["logo", /logo|isotipo|firma|marca[ _-]?(de[ _-]?)?agua|watermark/]
  ];

  // Manda la carpeta más cercana al archivo. Una carpeta que menciona varias cosas
  // ("Marca_Logos_Stickers_Plantillas") no decide nada.
  function classify(path) {
    const parts = plain(path).split("/").filter(x => !/\.zip$/.test(x));
    const file = parts.pop();
    let kind = "";

    [...parts.reverse(), file].forEach(part => {
      const hits = KIND_RULES.filter(rule => rule[1].test(part));
      if (!kind && hits.length === 1) kind = hits[0][0];
    });

    kind = kind || "graphic";
    return { kind, identity: kind === "logo" && /studio/.test(file) ? "studio" : "playground" };
  }

  const niceName = path => {
    const base = path.split("/").pop().replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    return base.charAt(0).toUpperCase() + base.slice(1);
  };

  // Quita repetidos (si hay PNG y SVG del mismo dibujo se usa el PNG, que es el que acepta Instagram)
  // y lo que ya está en la biblioteca.
  function plan(entries) {
    const best = new Map();

    entries.forEach(entry => {
      const info = classify(entry.path);
      const base = entry.path.split("/").pop();
      const key = info.identity + "|" + info.kind + "|" + plain(base.replace(/\.[^.]+$/, ""));
      const old = best.get(key);

      if (!old || (extOf(old.path) === "svg" && extOf(entry.path) !== "svg")) {
        best.set(key, Object.assign({ fileName: base }, info, entry));
      }
    });

    const have = new Set(O().list("brand").filter(b => b.driveId).map(b => b.identity + "|" + b.kind + "|" + b.fileName));
    const all = [...best.values()];
    const fresh = all.filter(x => !have.has(x.identity + "|" + x.kind + "|" + x.fileName));

    return { fresh, already: all.length - fresh.length };
  }

  async function savePack(list, line) {
    const drive = window.WandersDrive;
    const token = drive.token();
    const parents = {};
    let done = 0;

    for (const item of list) {
      line("Guardando " + (done + 1) + " de " + list.length + "… No cierres esta pantalla.");

      const folder = { sticker: "Stickers", logo: "Logos", graphic: "Portadas e historias" }[item.kind];
      const key = item.identity + "/" + folder;

      if (!parents[key]) parents[key] = await drive.path(["Wanders Studio", "Marca", identityName(item.identity), folder], token);

      // Si un intento anterior ya lo subió, se reutiliza en vez de duplicarlo.
      const file = (await drive.findFile(item.fileName, parents[key], token)) ||
        await drive.upload({ name: item.fileName, mimeType: item.blob.type, parentId: parents[key] }, item.blob, token);

      O().put("brand", {
        kind: item.kind, identity: item.identity, name: niceName(item.path), driveId: file.id,
        fileName: item.fileName, mime: item.blob.type, size: item.blob.size, thumb: await pngThumb(item.blob, 96)
      });
      done++;
    }

    return done;
  }

  const why = error => /failed to fetch|load failed|networkerror/i.test(String(error.message || error))
    ? "se perdió la conexión."
    : String(error.message || error);

  function addPack() {
    const drive = window.WandersDrive;
    const form = U.el("div", undefined, "pl-form");

    if (!drive || !drive.connected()) { uploadAsset("sticker"); return; }

    const status = U.el("p", "", "pl-note");
    const file = U.input("file", "");
    file.multiple = true;
    file.accept = ".zip,application/zip,image/png,image/svg+xml,image/jpeg,image/webp";

    let ready = [];
    let busy = false;
    const line = text => { status.textContent = text; };

    const review = entries => {
      const { fresh, already } = plan(entries);
      ready = fresh;

      if (!fresh.length) {
        line(already ? "Todo esto ya está en tu biblioteca (" + already + " archivos)." : "No encontré imágenes ahí.");
        return;
      }

      const parts = Object.keys(KIND_LABEL).map(k => [fresh.filter(x => x.kind === k).length, KIND_LABEL[k]]).filter(x => x[0]).map(x => x[0] + " " + x[1]);
      line("Encontré " + parts.join(", ") + "." + (already ? " Otros " + already + " ya estaban y se omiten." : "") + " Toca Guardar todo.");
    };

    const work = async fn => {
      if (busy) return;
      busy = true;
      try { await fn(); } catch (error) { ready = []; line("No se pudo: " + why(error)); } finally { busy = false; }
    };

    const find = U.button("Buscar el paquete en mi Google Drive", "pl-mini", () => work(async () => {
      line("Buscando en tu Drive…");
      const found = await drive.list("trashed = false and name = '" + PACK_NAME + "'", drive.token(), "id,name,size");
      if (!found.length) { line("No está en esta cuenta de Drive. Descárgalo a tu computadora y elígelo abajo."); return; }
      line("Descargando el paquete…");
      review(await readZip(await drive.blob(found[0].id, drive.token())));
    }));

    file.onchange = () => work(async () => {
      line("Leyendo archivos…");
      const entries = [];
      const picked = [...file.files];
      file.value = ""; // permite volver a elegir el mismo archivo
      for (const f of picked) {
        if (extOf(f.name) === "zip") entries.push(...(await readZip(f)).map(x => ({ path: f.name + "/" + x.path, blob: x.blob })));
        else if (MIME[extOf(f.name)]) entries.push({ path: f.name, blob: f });
      }
      review(entries);
    });

    form.append(
      U.el("p", "Agrega todos tus stickers, logos, portadas e historias de una vez. Se guarda una copia en tu Drive, en Wanders Studio / Marca."),
      find, U.field("O elige el ZIP o varios archivos", file), status
    );

    window.wandersSimpleModal("Agregar paquete de marca", form, [
      ["Cerrar", false],
      ["Guardar todo", true, () => {
        if (busy) return false;
        if (!ready.length) { line("Primero busca el paquete o elige los archivos."); return false; }

        const list = ready;
        ready = [];
        work(async () => {
          const before = O().list("brand").length;
          try {
            await savePack(list, line);
            line("Listo: " + list.length + " archivos guardados. Ya puedes cerrar.");
            U.toast("Paquete guardado: " + list.length + " archivos.");
          } catch (error) {
            const saved = O().list("brand").length - before;
            line("Se guardaron " + saved + " de " + list.length + " y se detuvo: " + why(error) + " Vuelve a elegir el paquete para seguir donde se quedó.");
          }
        });
        return false;
      }]
    ]);
  }

  // En el teléfono abre el menú de compartir (Instagram, Edits, guardar imagen); en la computadora descarga.
  async function shareAsset(item, button) {
    const drive = window.WandersDrive;

    if (!drive || !drive.connected()) { U.toast("Conecta Google Drive en la Galería para usar este archivo."); return; }

    button.disabled = true;
    try {
      const blob = await drive.blob(item.driveId, drive.token());
      const file = new File([blob], item.fileName || item.name, { type: item.mime || blob.type });
      const touch = matchMedia("(pointer: coarse)").matches;

      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (error) {
          if (error.name === "AbortError") return;
        }
      }

      downloadBlob(file, file.name);
    } catch (error) {
      U.toast("No se pudo abrir: " + (error.message || error));
    } finally {
      button.disabled = false;
    }
  }

  function assetCard(item) {
    const card = U.el("div", undefined, "pl-card");
    card.append(U.el("h3", item.name));

    if (item.thumb) {
      const img = U.el("img");
      img.src = item.thumb;
      img.alt = item.name;
      img.style.cssText = "max-width:140px;max-height:110px;object-fit:contain;background:repeating-conic-gradient(#A4C3AD 0 25%,#F4F3EE 0 50%) 0 0/16px 16px;border-radius:8px";
      card.append(img);
    }

    card.append(U.el("p", (item.fileName || "") + (item.size ? " · " + Math.max(1, Math.round(item.size / 1024)) + " KB" : ""), "pl-note"));
    const row = U.el("div", undefined, "pl-row");
    const a = U.el("a", "Abrir en Drive", "pl-small pl-primary");
    a.href = "https://drive.google.com/file/d/" + encodeURIComponent(item.driveId) + "/view";
    a.target = "_blank";
    a.rel = "noopener";
    a.style.cssText = "display:inline-flex;align-items:center;text-decoration:none";
    const share = U.button("Usar o guardar", "pl-small pl-primary", () => shareAsset(item, share));
    a.className = "pl-small";
    a.style.color = "#183B40";
    row.append(share, a, U.button("Quitar", "pl-small", () => {
      window.wandersSimpleModal("¿Quitar de la biblioteca?", U.el("p", "Solo se quita de esta lista. El archivo sigue en tu Drive."), [
        ["Cancelar", false], ["Quitar", true, () => O().remove("brand", item.id)]
      ]);
    }));
    card.append(row);
    return card;
  }

  // ---------- plantillas ----------

  function fill(body, vars) {
    return body.replace(/\{(\w+)\}/g, (all, key) => (vars && vars[key] ? vars[key] : all));
  }

  function editTemplate(item) {
    const base = Object.assign({ id: "", kind: "template", identity, name: "", type: "caption", body: "", url: "" }, item);
    const form = U.el("div", undefined, "pl-form");
    const name = U.input("text", base.name, "Ej. Especie de la semana");
    const type = U.select(TEMPLATE_TYPES, base.type);
    const body = U.textarea(base.body, 7, "Texto de la plantilla. Puedes usar {lugar}, {titulo}, {fecha} y {especie}.");
    const url = U.input("url", base.url, "Enlace a la plantilla de diseño (Canva, Figma…) — opcional");

    form.append(U.field("Nombre", name), U.field("Tipo", type), U.field("Texto", body),
      U.el("p", "Las palabras entre llaves, como {lugar}, se rellenan solas al usar la plantilla en una publicación.", "pl-note"), U.field("Enlace de diseño", url));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!name.value.trim()) { U.toast("Escribe el nombre de la plantilla."); return false; }
      O().put("brand", Object.assign({}, base, { name: name.value.trim(), type: type.value, body: body.value, url: url.value.trim() }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("brand", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar plantilla" : "Nueva plantilla", form, buttons);
  }

  function templateCard(item) {
    const card = U.el("div", undefined, "pl-card");
    card.append(U.el("h3", item.name), U.el("p", (TEMPLATE_TYPES.find(t => t[0] === item.type) || ["", "Otro"])[1], "pl-note"));
    const pre = U.el("p", item.body);
    pre.style.whiteSpace = "pre-wrap";
    card.append(pre);
    const row = U.el("div", undefined, "pl-row");
    row.append(
      U.button("Copiar texto", "pl-small pl-primary", async () => { U.toast((await U.copyText(item.body)) ? "Texto copiado" : "No pude copiar"); }),
      U.button("Editar", "pl-small", () => editTemplate(item))
    );

    if (/^https?:\/\//i.test(item.url)) {
      const a = U.el("a", "Abrir diseño", "pl-small");
      a.href = item.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.style.cssText = "display:inline-flex;align-items:center;text-decoration:none;color:#183B40";
      row.append(a);
    }

    card.append(row);
    return card;
  }

  // Lo usa el editor de publicaciones: elegir una plantilla y rellenarla.
  function chooseTemplate(type, vars, done) {
    const list = O().list("brand").filter(b => b.kind === "template" && b.type === type);
    const body = U.el("div", undefined, "pl-form");

    if (!list.length) {
      body.append(U.el("p", "Aún no tienes plantillas de este tipo. Créalas en Planeador → Marca."));
      window.wandersSimpleModal("Plantillas", body, [["Cerrar", true]]);
      return;
    }

    let chosen = list[0].id;
    const sel = U.select(list.map(t => [t.id, identityName(t.identity) + " · " + t.name]), chosen);
    sel.onchange = () => { chosen = sel.value; };
    body.append(U.field("Plantilla", sel));

    window.wandersSimpleModal("Usar una plantilla", body, [
      ["Cancelar", false],
      ["Usar", true, () => { const t = list.find(x => x.id === chosen); if (t) done(fill(t.body, vars)); }]
    ]);
  }

  // ---------- pestaña ----------

  function section(body, title, addButtons, cards, emptyText, grid) {
    body.append(U.el("h3", title));
    const row = U.el("div", undefined, "pl-row");
    addButtons.forEach(b => row.append(b));
    body.append(row);
    if (grid && cards.length) {
      const box = U.el("div");
      box.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px;align-items:start";
      cards.forEach(c => box.append(c));
      body.append(box);
    } else {
      cards.forEach(c => body.append(c));
    }
    if (!cards.length) body.append(U.el("p", emptyText, "pl-note"));
  }

  function renderBrand(body) {
    const switcher = U.el("div", undefined, "pl-row");
    IDENTITIES.forEach(([id, label]) => {
      const b = U.button(label, id === identity ? "pl-small pl-primary" : "pl-small", () => { identity = id; P().render(); });
      switcher.append(b);
    });
    body.append(switcher, U.el("p", identity === "playground"
      ? "Ocean Playground es la identidad para redes sociales. Se guarda aparte de la de Wanders Studio."
      : "Wanders Studio es la identidad de esta app.", "pl-note"));

    const palettes = items("palette").map(paletteCard);
    const addPalette = [U.button("+ Paleta", "pl-small pl-primary", () => editPalette({}))];
    if (identity === "studio" && !items("palette").some(p => p.colors.join() === APP_PALETTE.join())) {
      addPalette.push(U.button("Agregar la paleta de la app", "pl-small", () => O().put("brand", { kind: "palette", identity: "studio", name: "Paleta Wanders Studio", colors: APP_PALETTE, notes: "Los cinco colores de la app." })));
    }
    if (identity === "playground" && !items("palette").some(p => p.colors.join() === PLAYGROUND_PALETTE.join())) {
      addPalette.push(U.button("Agregar la paleta Ocean Playground", "pl-small", () => O().put("brand", { kind: "palette", identity: "playground", name: "Ocean Playground", colors: PLAYGROUND_PALETTE, notes: "Un acento dominante y máximo dos colores vivos por pieza." })));
    }
    section(body, "Paletas de color", addPalette, palettes, "Sin paletas todavía.");

    section(body, "Tipografías", [U.button("+ Tipografía", "pl-small pl-primary", () => editFont({}))], items("font").map(fontCard), "Sin tipografías todavía.");

    section(body, "Logos", [U.button("+ Logo", "pl-small pl-primary", () => uploadAsset("logo"))], items("logo").map(assetCard), "Sin logos todavía.", true);

    section(body, "Stickers", [U.button("+ Sticker", "pl-small pl-primary", () => uploadAsset("sticker")), U.button("Agregar paquete completo", "pl-small", addPack)], items("sticker").map(assetCard), "Sin stickers todavía.", true);

    const graphics = items("graphic");
    if (graphics.length) section(body, "Portadas, destacadas e historias", [], graphics.map(assetCard), "", true);

    const tplButtons = [U.button("+ Plantilla", "pl-small pl-primary", () => editTemplate({}))];
    if (!items("template").length) {
      tplButtons.push(U.button("Agregar 3 plantillas de ejemplo", "pl-small", () => {
        EXAMPLE_TEMPLATES.forEach(([name, type, text]) => O().put("brand", { kind: "template", identity, name, type, body: text, url: "" }));
      }));
    }
    section(body, "Plantillas de texto y diseño", tplButtons, items("template").map(templateCard), "Sin plantillas todavía.");
  }

  function init() {
    if (!ok() || !document.getElementById("planner")) return false;
    P().addTab("brand", "Marca", renderBrand, 60);
    return true;
  }

  function start() {
    if (init()) return;
    let tries = 0;
    const timer = setInterval(() => { if (init() || ++tries > 40) clearInterval(timer); }, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.wandersBrand = { chooseTemplate, fill };
})();
