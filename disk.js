/* ==========================================
   WANDERS — MI DISCO
   Ve las fotos y videos de un disco o carpeta de tu computadora sin
   importar nada. Solo lectura: Wanders nunca modifica ni borra tus originales.
   Funciona en Chrome y Edge (computadora).
========================================== */

(() => {
  "use strict";

  const IMAGE = ["jpg", "jpeg", "png", "webp", "gif", "avif", "heic", "heif"];
  const VIDEO = ["mp4", "mov", "m4v", "webm", "avi", "mkv", "mts", "mpg", "mpeg"];
  const SKIP = ["$recycle.bin", "system volume information", "node_modules"];
  const PAGE = 240;
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const supported = typeof window.showDirectoryPicker === "function";

  let root = null;            // FileSystemDirectoryHandle
  let items = [];             // índice (sin archivos abiertos)
  let rootName = "";
  let filter = { kind: "all", place: "", year: "", text: "", fav: false };
  let shown = PAGE;
  let scanning = false;
  let granted = false;        // permiso de lectura vigente en esta sesión
  const dirCache = new Map();
  const queue = [];
  let running = 0;

  // ----- almacenamiento del acceso (IndexedDB) -----

  function idb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("wanders-disk-v1", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("kv");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function kvGet(key) {
    try {
      const db = await idb();
      return await new Promise(resolve => {
        const r = db.transaction("kv").objectStore("kv").get(key);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => resolve(undefined);
      });
    } catch (_) {
      return undefined;
    }
  }

  async function kvSet(key, value) {
    try {
      const db = await idb();
      await new Promise(resolve => {
        const tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(value, key);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (_) { /* sin acción */ }
  }

  // ----- exploración -----

  const extOf = name => (name.split(".").pop() || "").toLowerCase();

  function dateOf(name, mtime) {
    const m = name.match(/(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    const d = new Date(mtime);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  async function scan(dir, progress) {
    const found = [];
    const stack = [[dir, ""]];
    let seen = 0;

    while (stack.length) {
      const [handle, path] = stack.pop();
      const batch = [];

      try {
        for await (const [name, entry] of handle.entries()) {
          if (name.startsWith(".") || SKIP.includes(name.toLowerCase())) continue;

          if (entry.kind === "directory") {
            stack.push([entry, path + name + "/"]);
          } else {
            const ext = extOf(name);
            const kind = IMAGE.includes(ext) ? "image" : VIDEO.includes(ext) ? "video" : "";
            if (kind) batch.push([entry, name, kind]);
          }
        }
      } catch (_) {
        continue;
      }

      for (let i = 0; i < batch.length; i += 32) {
        const slice = batch.slice(i, i + 32);
        const files = await Promise.all(slice.map(([entry]) => entry.getFile().catch(() => null)));

        files.forEach((file, j) => {
          if (!file) return;
          const [, name, kind] = slice[j];
          found.push({
            id: "disk:" + path + name, path: path + name, name, kind,
            size: file.size, mtime: file.lastModified, date: dateOf(name, file.lastModified)
          });
        });

        seen = found.length;
        progress(seen);
      }
    }

    return found;
  }

  async function dirFor(parts) {
    let handle = root;
    let key = "";

    for (const part of parts) {
      key += part + "/";
      if (!dirCache.has(key)) dirCache.set(key, await handle.getDirectoryHandle(part));
      handle = dirCache.get(key);
    }

    return handle;
  }

  async function fileFor(item) {
    const parts = item.path.split("/");
    const name = parts.pop();
    const dir = await dirFor(parts);
    return (await dir.getFileHandle(name)).getFile();
  }

  function placeOf(item) {
    const saved = window.wandersPlaces ? window.wandersPlaces.placeOf(item.id, item.date) : "";
    if (saved) return saved;

    const folders = norm(item.path.split("/").slice(0, -1).join("/"));
    const names = window.wandersPlaces ? window.wandersPlaces.list() : [];
    return names.find(n => folders.includes(norm(n))) || "";
  }

  // ----- miniaturas -----

  function enqueue(job) {
    queue.push(job);
    pump();
  }

  function pump() {
    while (running < 3 && queue.length) {
      const job = queue.shift();
      running++;
      job().finally(() => { running--; pump(); });
    }
  }

  async function thumb(item, holder) {
    try {
      const file = await fileFor(item);

      if (item.kind === "image") {
        const bitmap = await createImageBitmap(file, { resizeWidth: 260, resizeQuality: "low" });
        const c = el("canvas");
        c.width = bitmap.width;
        c.height = bitmap.height;
        c.getContext("2d").drawImage(bitmap, 0, 0);
        bitmap.close();
        holder.replaceChildren(c);
        return;
      }

      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.muted = true;
      video.preload = "auto";
      video.playsInline = true;

      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("sin vista")), 9000);
        video.onloadeddata = () => { video.currentTime = Math.min(1, (video.duration || 2) / 10); };
        video.onseeked = () => { clearTimeout(timer); resolve(); };
        video.onerror = () => { clearTimeout(timer); reject(new Error("sin vista")); };
        video.src = url;
      }).finally(() => setTimeout(() => URL.revokeObjectURL(url), 500));

      const c = el("canvas");
      c.width = 260;
      c.height = Math.round(260 * (video.videoHeight || 9) / (video.videoWidth || 16));
      c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
      holder.replaceChildren(c);
    } catch (_) {
      holder.replaceChildren(el("span", extOf(item.name).toUpperCase() + " · sin vista previa", "dk-none"));
    }
  }

  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          observer.unobserve(entry.target);
          const item = entry.target._item;
          enqueue(() => thumb(item, entry.target));
        });
      }, { rootMargin: "300px" })
    : null;

  // ----- visor -----

  async function openViewer(item, list) {
    let index = list.findIndex(x => x.id === item.id);
    const overlay = el("div", undefined, "dk-viewer");
    const stage = el("div", undefined, "dk-stage");
    const bar = el("div", undefined, "dk-bar");
    const info = el("p", undefined, "dk-info");
    let url = "";

    const close = () => {
      if (url) URL.revokeObjectURL(url);
      overlay.remove();
      document.removeEventListener("keydown", keys);
      document.removeEventListener("wanders-favorites-changed", onFavorite);
    };

    // Al marcar favorito, se copia a Drive (si está activado en Mi disco).
    async function onFavorite() {
      const cur = list[index];

      if (!cur || !window.wandersFavorites || !window.wandersFavorites.has(cur.id)) return;
      if (!favoriteUpload() || typeof window.wandersUploadFavorite !== "function") return;

      if (typeof driveToken === "undefined" || !driveToken) {
        info.textContent = "Favorito guardado. Conecta Google Drive si quieres que también se copie allá.";
        return;
      }

      try {
        const file = await fileFor(cur);
        info.textContent = "Copiando favorito a Drive…";
        const r = await window.wandersUploadFavorite(file, cur.id, p => {
          info.textContent = "Copiando favorito a Drive… " + Math.round(p * 100) + "%";
        });
        info.textContent = r.already ? "Este favorito ya está en Drive." : "✓ Favorito copiado a Drive (Wanders Studio / Favoritos).";
      } catch (error) {
        info.textContent = "No pude copiarlo a Drive: " + error.message;
      }
    }

    document.addEventListener("wanders-favorites-changed", onFavorite);

    const keys = ev => {
      if (ev.key === "Escape") close();
      if (ev.key === "ArrowRight") go(1);
      if (ev.key === "ArrowLeft") go(-1);
    };

    async function show() {
      const cur = list[index];
      if (url) URL.revokeObjectURL(url);
      stage.replaceChildren(el("p", "Cargando…", "dk-info"));
      bar.replaceChildren();
      info.textContent = cur.path;

      let file;
      try {
        file = await fileFor(cur);
      } catch (_) {
        stage.replaceChildren(el("p", "No pude abrir este archivo. Reconecta tu disco e inténtalo de nuevo.", "dk-info"));
        return;
      }

      if (list[index] !== cur) return;

      url = URL.createObjectURL(file);
      const media = cur.kind === "video" ? el("video") : el("img");
      if (cur.kind === "video") { media.controls = true; media.playsInline = true; media.preload = "auto"; }
      media.src = url;
      media.alt = cur.name;
      stage.replaceChildren(media);

      const place = placeOf(cur);
      info.textContent = cur.path + " · " + cur.date + (place ? " · " + place : "") + " · " + (file.size / 1048576).toFixed(1) + " MB";

      if (window.wandersFavorites) bar.append(window.wandersFavorites.button(cur.id, true));

      const placeBtn = el("button", "Lugar de buceo", "dk-btn");
      placeBtn.type = "button";
      placeBtn.onclick = () => window.wandersPlaces.ask([{ id: cur.id, date: cur.date }], show);

      const edit = el("button", cur.kind === "video" ? "Editar en Video" : "Editar en Foto", "dk-btn");
      edit.type = "button";
      edit.onclick = async () => {
        close();
        try {
          if (cur.kind === "video") await window.loadVideo(file);
          else await window.importPhoto(file, cur.name);
        } catch (_) {
          alert("No pude abrir este archivo en el editor.");
        }
      };

      bar.append(placeBtn, edit);
    }

    function go(step) {
      const next = index + step;
      if (next < 0 || next >= list.length) return;
      index = next;
      show();
    }

    const prev = el("button", "‹", "dk-nav dk-prev");
    const next = el("button", "›", "dk-nav dk-next");
    const x = el("button", "Cerrar", "dk-btn dk-close");
    [prev, next, x].forEach(b => { b.type = "button"; });
    prev.onclick = () => go(-1);
    next.onclick = () => go(1);
    x.onclick = close;

    overlay.append(x, prev, stage, next, bar, info);
    document.body.appendChild(overlay);
    document.addEventListener("keydown", keys);
    show();
  }

  const FAV_UPLOAD_KEY = "wanders-disk-fav-upload-v1";

  function favoriteUpload() {
    try { return localStorage.getItem(FAV_UPLOAD_KEY) !== "0"; } catch (_) { return true; }
  }

  function diskFavoriteCount() {
    try {
      const data = JSON.parse(localStorage.getItem("wanders-gallery-pro-v1")) || {};
      return (data.favorites || []).filter(id => String(id).startsWith("disk:")).length;
    } catch (_) {
      return 0;
    }
  }

  // ----- pantalla -----

  function style() {
    const s = el("style");
    s.textContent = `
      #home .module:nth-child(6)::before{background-image:url('whale.png')}
      #disk{padding:16px 16px 110px;color:#183B40;font-family:Montserrat,sans-serif}
      #disk h2{margin:0 0 4px}
      #disk .dk-sub{margin:0 0 14px;color:#648C76;font-size:14px}
      #disk button,#disk select,#disk input{font:600 14px Montserrat,sans-serif}
      #disk .dk-btn,#disk .dk-chip{min-height:40px!important;width:auto!important;padding:0 14px!important;border-radius:10px!important;border:1px solid #648C76!important;background:#F4F3EE!important;color:#183B40!important;cursor:pointer;box-shadow:none!important}
      #disk .dk-primary{background:#183B40!important;color:#F4F3EE!important;border:0!important}
      #disk .dk-chip.on{background:#183B40!important;color:#F4F3EE!important}
      #disk .dk-row{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px;align-items:center}
      #disk input[type=search],#disk select{min-height:40px;padding:0 10px;border-radius:10px;border:1px solid #A4C3AD;background:#fff;color:#183B40}
      #disk .dk-note{font-size:12px;color:#648C76;margin:0 0 10px}
      #disk h3.dk-month{margin:16px 0 8px;font-size:15px;text-transform:capitalize}
      #disk .dk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
      #disk .dk-tile{position:relative;aspect-ratio:1/1;width:100%!important;min-height:0!important;border-radius:10px!important;overflow:hidden;background:#183B40!important;border:0!important;padding:0!important;box-shadow:none!important;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#A4C3AD}
      #disk .dk-tile canvas{width:100%;height:100%;object-fit:cover;display:block}
      #disk .dk-th{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
      #disk .dk-none{color:#A4C3AD;font-size:11px;padding:6px;text-align:center}
      #disk .dk-tag{position:absolute;left:6px;bottom:6px;font-size:10px;padding:2px 6px;border-radius:8px;background:rgba(16,29,32,.75);color:#F4F3EE}
      #disk .dk-vid{position:absolute;right:6px;top:6px;font-size:10px;padding:2px 6px;border-radius:8px;background:rgba(16,29,32,.75);color:#F4F3EE}
      #disk .dk-empty{padding:28px;text-align:center;color:#648C76}
      .dk-viewer{position:fixed;inset:0;z-index:10000;background:rgba(16,29,32,.96);display:grid;grid-template-columns:56px 1fr 56px;grid-template-rows:auto 1fr auto auto;gap:8px;padding:12px;color:#F4F3EE;font-family:Montserrat,sans-serif}
      .dk-stage{grid-column:2;grid-row:2;display:flex;align-items:center;justify-content:center;min-height:0}
      .dk-stage img,.dk-stage video{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px}
      .dk-bar{grid-column:1/4;display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
      .dk-info{grid-column:1/4;margin:0;text-align:center;font-size:12px;color:#A4C3AD;word-break:break-all}
      .dk-close{grid-column:1/4;justify-self:end}
      .dk-nav{grid-row:2;align-self:center;height:56px;border:0;border-radius:12px;background:#183B40;color:#F4F3EE;font-size:28px;cursor:pointer}
      .dk-prev{grid-column:1}.dk-next{grid-column:3}
      .dk-viewer .dk-btn{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #648C76;background:#183B40;color:#F4F3EE;font:600 14px Montserrat,sans-serif;cursor:pointer}
    `;
    document.head.appendChild(s);
  }

  function build() {
    const page = el("section", undefined, "page");
    page.id = "disk";
    const home = $("home");
    home.parentNode.insertBefore(page, home.nextSibling);

    const modules = document.querySelector("#home .modules");

    if (modules) {
      const tile = el("button", undefined, "module");
      tile.type = "button";
      tile.innerHTML = "<strong>Mi disco</strong><small>Ver tu disco sin importar nada</small>";
      tile.addEventListener("click", () => { openSection("disk"); open(); });
      modules.appendChild(tile);
    }
  }

  function applyFilters() {
    const text = norm(filter.text);

    return items
      .filter(i => filter.kind === "all" || i.kind === filter.kind)
      .filter(i => !filter.year || i.date.startsWith(filter.year))
      .filter(i => !filter.fav || (window.wandersFavorites && window.wandersFavorites.has(i.id)))
      .filter(i => !filter.place || placeOf(i) === filter.place)
      .filter(i => !text || norm(i.path).includes(text) || norm(placeOf(i)).includes(text))
      .sort((a, b) => b.date.localeCompare(a.date) || b.mtime - a.mtime);
  }

  function render() {
    const page = $("disk");
    page.replaceChildren();
    page.append(el("h2", "Mi disco"), el("p", "Mira tu disco duro desde Wanders, sin importar nada. Solo lectura: tus originales no se tocan.", "dk-sub"));

    if (!supported) {
      page.append(el("p", "Este navegador no puede abrir carpetas de tu computadora. Usa Chrome o Edge en la computadora. En iPhone y iPad no está disponible.", "dk-empty"));
      return;
    }

    const top = el("div", undefined, "dk-row");

    if (!root) {
      const connect = el("button", "Conectar mi disco o carpeta", "dk-btn dk-primary");
      connect.type = "button";
      connect.onclick = pick;
      top.append(connect);
      page.append(top, el("p", "Elige la carpeta donde guardas tus fotos y videos (por ejemplo, tu disco externo). Wanders la recuerda para la próxima vez.", "dk-note"));
      return;
    }

    if (!granted) {
      const ask = el("button", "Permitir acceso a " + rootName, "dk-btn dk-primary");
      ask.type = "button";
      ask.onclick = async () => {
        try {
          granted = await ensurePermission(root);
        } catch (_) {
          granted = false;
        }
        if (granted && !items.length) rescan(); else render();
      };
      const change0 = el("button", "Cambiar disco", "dk-btn");
      change0.type = "button";
      change0.onclick = pick;
      top.append(el("strong", rootName), ask, change0);
      page.append(top, el("p", "Chrome pide permiso otra vez cada vez que abres la app. Así protege tu disco.", "dk-note"));
      return;
    }

    const refresh = el("button", "Actualizar", "dk-btn");
    refresh.type = "button";
    refresh.onclick = () => rescan();
    const change = el("button", "Cambiar disco", "dk-btn");
    change.type = "button";
    change.onclick = pick;
    top.append(el("strong", rootName), refresh, change);
    page.append(top);

    const favRow = el("label", undefined, "dk-note");
    const favCheck = el("input");
    favCheck.type = "checkbox";
    favCheck.checked = favoriteUpload();
    favCheck.onchange = () => { try { localStorage.setItem(FAV_UPLOAD_KEY, favCheck.checked ? "1" : "0"); } catch (_) { /* sin acción */ } };
    favRow.style.cssText = "display:flex;gap:8px;align-items:center";
    favRow.append(favCheck, document.createTextNode("Al marcar un favorito aquí, copiarlo también a Drive (Wanders Studio / Favoritos)"));
    page.append(favRow);

    if (scanning) {
      page.append(el("p", "Leyendo tu disco… " + items.length + " archivos encontrados", "dk-note"));
    }

    const controls = el("div", undefined, "dk-row");
    [["all", "Todo"], ["image", "Fotos"], ["video", "Videos"]].forEach(([k, t]) => {
      const b = el("button", t, "dk-chip" + (filter.kind === k ? " on" : ""));
      b.type = "button";
      b.onclick = () => { filter.kind = k; shown = PAGE; render(); };
      controls.append(b);
    });

    const fav = el("button", "Favoritos", "dk-chip" + (filter.fav ? " on" : ""));
    fav.type = "button";
    fav.onclick = () => { filter.fav = !filter.fav; shown = PAGE; render(); };
    controls.append(fav);

    const places = [...new Set(items.map(placeOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
    const placeSel = el("select");
    placeSel.add(new Option("Todos los lugares", ""));
    places.forEach(p => placeSel.add(new Option(p, p)));
    placeSel.value = filter.place;
    placeSel.onchange = () => { filter.place = placeSel.value; shown = PAGE; render(); };

    const years = [...new Set(items.map(i => i.date.slice(0, 4)))].sort().reverse();
    const yearSel = el("select");
    yearSel.add(new Option("Todos los años", ""));
    years.forEach(y => yearSel.add(new Option(y, y)));
    yearSel.value = filter.year;
    yearSel.onchange = () => { filter.year = yearSel.value; shown = PAGE; render(); };

    const search = el("input");
    search.type = "search";
    search.placeholder = "Buscar en carpetas y lugares";
    search.value = filter.text;
    search.onchange = () => { filter.text = search.value; shown = PAGE; render(); };

    controls.append(placeSel, yearSel, search);
    page.append(controls);

    const list = applyFilters();

    page.append(el("p", list.length + " archivos" + (items.length !== list.length ? " de " + items.length : ""), "dk-note"));

    if (!list.length) {
      page.append(el("p", scanning ? "Buscando…" : "No hay archivos con estos filtros.", "dk-empty"));
      return;
    }

    let month = "";
    let grid = null;

    list.slice(0, shown).forEach(item => {
      const key = item.date.slice(0, 7);

      if (key !== month) {
        month = key;
        page.append(el("h3", MONTHS[Number(key.slice(5)) - 1] + " " + key.slice(0, 4), "dk-month"));
        grid = el("div", undefined, "dk-grid");
        page.append(grid);
      }

      const tile = el("button", undefined, "dk-tile");
      tile.type = "button";
      tile.title = item.path;
      const holder = el("span", "…", "dk-th dk-none");
      holder._item = item;
      tile.append(holder);

      const place = placeOf(item);
      if (place) tile.append(el("span", place, "dk-tag"));
      if (item.kind === "video") tile.append(el("span", "Video", "dk-vid"));

      tile.onclick = () => openViewer(item, list);
      grid.append(tile);

      if (observer) observer.observe(holder);
      else enqueue(() => thumb(item, holder));
    });

    if (list.length > shown) {
      const more = el("button", "Mostrar más", "dk-btn");
      more.type = "button";
      more.style.marginTop = "14px";
      more.onclick = () => { shown += PAGE; render(); };
      page.append(more);
    }
  }

  // ----- conexión -----

  async function ensurePermission(handle) {
    const opts = { mode: "read" };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    return (await handle.requestPermission(opts)) === "granted";
  }

  async function rescan() {
    if (!root || scanning) return;
    scanning = true;
    dirCache.clear();
    items = [];
    render();

    let last = 0;

    try {
      const found = await scan(root, n => {
        if (n - last >= 200) { last = n; $("disk").querySelector(".dk-note") && render(); }
      });
      items = found;
      await kvSet("index", { name: rootName, items: found, at: Date.now() });
    } catch (error) {
      console.error("Mi disco:", error);
    } finally {
      scanning = false;
      shown = PAGE;
      render();
    }
  }

  async function pick() {
    try {
      const handle = await window.showDirectoryPicker({ id: "wanders-disk", mode: "read" });
      root = handle;
      granted = true;
      rootName = handle.name;
      await kvSet("handle", handle);
      await rescan();
    } catch (_) { /* cancelado */ }
  }

  async function open() {
    if (!supported) { render(); return; }

    if (!root) {
      const saved = await kvGet("handle");

      if (saved) {
        const cached = await kvGet("index");
        root = saved;
        rootName = saved.name;
        if (cached && cached.items) items = cached.items;
      }
    }

    if (root) {
      try { granted = (await root.queryPermission({ mode: "read" })) === "granted"; } catch (_) { granted = false; }
      if (granted && !items.length) { rescan(); return; }
    }

    render();
  }

  function init() {
    if ($("disk") || !$("home")) return;
    style();
    build();
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  function linkFromGallery() {
    const bar = $("sgPlaceBar");

    if (!bar || $("sgDiskFavs")) return !!$("sgDiskFavs");

    const button = el("button", undefined, "sg-disk-favs");
    button.id = "sgDiskFavs";
    button.type = "button";
    button.style.cssText = "margin:6px 0;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #648C76;background:#F4F3EE;color:#183B40;font:600 13px Montserrat,sans-serif;cursor:pointer";

    const paint = () => { button.textContent = "Favoritos de mi disco (" + diskFavoriteCount() + ")"; };
    paint();
    document.addEventListener("wanders-favorites-changed", paint);

    button.onclick = () => {
      filter = { kind: "all", place: "", year: "", text: "", fav: true };
      shown = PAGE;
      openSection("disk");
      open();
    };

    bar.after(button);
    return true;
  }

  let linkTries = 0;
  const linkTimer = setInterval(() => { if (linkFromGallery() || ++linkTries > 40) clearInterval(linkTimer); }, 500);

  window.wandersDisk = {
    open,
    root: () => (root && granted ? root : null),
    rescanLater: () => { if (root && granted) rescan(); }
  };
})();
