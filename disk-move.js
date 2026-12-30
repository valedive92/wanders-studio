/* ==========================================
   WANDERS — DRIVE ⇄ MI DISCO
   1) "Mandar a mi disco": copia archivos de Drive a tu disco, uno por uno,
      verificando el tamaño. NO borra nada de Drive.
   2) Favoritos del disco → Drive (carpeta Wanders Studio / Favoritos).
========================================== */

(() => {
  "use strict";

  const MOVED_KEY = "wanders-disk-moved-v1";
  const UPLOADED_KEY = "wanders-disk-uploaded-v1";
  const ROOT_DIR = "Wanders desde Drive";
  const FILE_FIELDS = "id,name,mimeType,size,createdTime,modifiedTime,ownedByMe,imageMediaMetadata(time)";

  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };

  const read = key => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (_) { return {}; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* sin acción */ }
  };

  const safe = name => String(name).replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || "archivo";
  const gb = bytes => bytes >= 1073741824 ? (bytes / 1073741824).toFixed(2) + " GB" : (bytes / 1048576).toFixed(1) + " MB";

  function dateOf(meta) {
    const exif = meta.imageMediaMetadata && meta.imageMediaMetadata.time;
    const m = exif && exif.match(/^(\d{4}):(\d{2}):(\d{2})/);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    return String(meta.modifiedTime || meta.createdTime || "").slice(0, 10) || "sin-fecha";
  }

  async function ensureWrite(root) {
    const opts = { mode: "readwrite" };
    if ((await root.queryPermission(opts)) === "granted") return true;
    return (await root.requestPermission(opts)) === "granted";
  }

  async function subdir(root, parts) {
    let dir = root;
    for (const part of parts) dir = await dir.getDirectoryHandle(safe(part), { create: true });
    return dir;
  }

  // ----- panel de avance -----

  function panel(title) {
    const overlay = el("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10001;background:rgba(16,29,32,.6);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Montserrat,sans-serif";
    const box = el("div");
    box.style.cssText = "background:#F4F3EE;color:#183B40;border-radius:20px;padding:20px;width:100%;max-width:480px;max-height:85vh;overflow:auto;display:grid;gap:10px";
    const h = el("h3", title);
    h.style.margin = "0";
    const line = el("p", "Preparando…");
    line.style.cssText = "margin:0;font-size:14px;word-break:break-word";
    const bar = el("div");
    bar.style.cssText = "height:10px;border-radius:6px;background:#A4C3AD;overflow:hidden";
    const fill = el("div");
    fill.style.cssText = "height:100%;width:0;background:#183B40;transition:width .2s";
    bar.append(fill);
    const log = el("div");
    log.style.cssText = "font-size:12px;color:#648C76;display:grid;gap:2px;max-height:30vh;overflow:auto";
    const actions = el("div");
    actions.style.cssText = "display:flex;gap:8px";
    const button = el("button", "Cancelar");
    button.type = "button";
    button.style.cssText = "flex:1;min-height:44px;border-radius:12px;border:1px solid #648C76;background:#F4F3EE;color:#183B40;font:600 14px Montserrat,sans-serif;cursor:pointer";
    actions.append(button);
    box.append(h, line, bar, log, actions);
    overlay.append(box);
    document.body.appendChild(overlay);

    return {
      line: text => { line.textContent = text; },
      progress: ratio => { fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + "%"; },
      add: text => { log.append(el("span", text)); log.scrollTop = log.scrollHeight; },
      onCancel: fn => { button.onclick = fn; },
      finish: () => { button.textContent = "Cerrar"; button.onclick = () => overlay.remove(); },
      remove: () => overlay.remove()
    };
  }

  // ----- Drive → disco -----

  async function copyOne(root, id, ui, signal, totals) {
    const meta = await (await driveFetch(
      "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) +
      "?fields=" + encodeURIComponent(FILE_FIELDS) + "&supportsAllDrives=true"
    )).json();

    if (String(meta.mimeType || "").startsWith("application/vnd.google-apps")) {
      return { status: "skip", name: meta.name, why: "es un documento de Google (no tiene archivo)" };
    }

    const size = Number(meta.size || 0);
    const date = dateOf(meta);
    const place = window.wandersPlaces ? window.wandersPlaces.placeOf(id, date) : "";
    const parts = [ROOT_DIR, date.slice(0, 4) || "sin-fecha", date + (place ? " " + place : "")];
    const dir = await subdir(root, parts);
    let name = safe(meta.name);

    try {
      const existing = await (await dir.getFileHandle(name)).getFile();

      if (existing.size === size) {
        return { status: "had", name, path: parts.join("/") + "/" + name, size };
      }

      const dot = name.lastIndexOf(".");
      name = dot > 0 ? name.slice(0, dot) + " (Drive)" + name.slice(dot) : name + " (Drive)";
    } catch (_) { /* no existe: se crea */ }

    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    let done = 0;

    const response = await driveFetch(
      "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "?alt=media&supportsAllDrives=true",
      { signal }
    );

    try {
      await response.body
        .pipeThrough(new TransformStream({
          transform(chunk, controller) {
            done += chunk.length;
            ui.progress(size ? done / size : 0);
            ui.line(meta.name + " · " + gb(done) + (size ? " de " + gb(size) : ""));
            controller.enqueue(chunk);
          }
        }))
        .pipeTo(writable, { signal });
    } catch (error) {
      try { await writable.abort(); } catch (_) { /* sin acción */ }
      throw error;
    }

    const written = await handle.getFile();

    if (size && written.size !== size) {
      throw new Error("El tamaño no coincide (" + gb(written.size) + " de " + gb(size) + ")");
    }

    totals.bytes += written.size;
    return { status: "ok", name, path: parts.join("/") + "/" + name, size: written.size };
  }

  async function sendToDisk(ids) {
    const disk = window.wandersDisk;
    const root = disk && disk.root && disk.root();

    if (!("showDirectoryPicker" in window)) {
      window.wandersSimpleModal("Mandar a mi disco", el("p", "Esto solo funciona en Chrome o Edge en la computadora."), [["Entendido", true]]);
      return;
    }

    if (!root) {
      window.wandersSimpleModal("Primero conecta tu disco", el("p", "Abre Mi disco, toca “Conectar mi disco o carpeta” y elige dónde quieres guardar. Luego vuelve y repite."), [
        ["Cancelar", false],
        ["Abrir Mi disco", true, () => { openSection("disk"); disk && disk.open(); }]
      ]);
      return;
    }

    const note = el("p", ids.length + " archivo(s) se copiarán a tu disco, dentro de la carpeta “" + ROOT_DIR + "”, ordenados por año y fecha. " +
      "Se verifica el tamaño de cada uno. No se borra nada de Drive.");
    note.style.margin = "0";

    window.wandersSimpleModal("Mandar a mi disco", note, [
      ["Cancelar", false],
      ["Copiar", true, async () => {
        let allowed = false;
        try { allowed = await ensureWrite(root); } catch (_) { /* sin acción */ }

        if (!allowed) {
          window.wandersSimpleModal("Falta permiso", el("p", "Chrome necesita tu permiso para escribir en el disco. Vuelve a intentarlo y elige “Permitir”."), [["Entendido", true]]);
          return;
        }

        const ui = panel("Copiando a tu disco");
        const controller = new AbortController();
        let cancelled = false;
        ui.onCancel(() => { cancelled = true; controller.abort(); ui.line("Cancelando…"); });

        const moved = read(MOVED_KEY);
        const totals = { bytes: 0 };
        const out = { ok: 0, had: 0, skip: 0, fail: [] };

        for (let i = 0; i < ids.length && !cancelled; i++) {
          ui.progress(0);
          ui.add((i + 1) + " de " + ids.length + "…");

          try {
            const r = await copyOne(root, ids[i], ui, controller.signal, totals);

            if (r.status === "skip") { out.skip++; ui.add("Omitido: " + r.name + " (" + r.why + ")"); continue; }

            moved[ids[i]] = { path: r.path, size: r.size, at: Date.now() };
            write(MOVED_KEY, moved);
            out[r.status]++;
            ui.add((r.status === "had" ? "Ya estaba: " : "Copiado: ") + r.name);
          } catch (error) {
            if (cancelled || error.name === "AbortError") break;
            out.fail.push(ids[i]);
            ui.add("No se pudo: " + ids[i] + " · " + error.message);
            if (/expir/i.test(error.message)) { ui.add("La sesión de Drive expiró. Vuelve a conectar y repite: lo ya copiado se omite."); break; }
          }
        }

        ui.progress(cancelled ? 0 : 1);
        ui.line(
          (cancelled ? "Cancelado. " : "Listo. ") + out.ok + " copiado(s), " + out.had + " ya estaban, " +
          out.fail.length + " con error" + (out.skip ? ", " + out.skip + " omitido(s)" : "") +
          " · " + gb(totals.bytes) + ". No se borró nada de Drive."
        );
        ui.finish();
        if (window.wandersDisk && window.wandersDisk.rescanLater) window.wandersDisk.rescanLater();
      }]
    ]);
  }

  // ----- disco → Drive (favoritos) -----

  async function findOrCreateFolder(name, parent) {
    const q = "name = '" + name.replace(/'/g, "\\'") + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false" +
      (parent ? " and '" + parent + "' in parents" : "");
    const list = await (await driveFetch(
      "https://www.googleapis.com/drive/v3/files?fields=files(id)&q=" + encodeURIComponent(q)
    )).json();

    if (list.files && list.files[0]) return list.files[0].id;

    const created = await (await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name, mimeType: "application/vnd.google-apps.folder", parents: parent ? [parent] : undefined
      })
    })).json();

    return created.id;
  }

  async function uploadFavorite(file, key, onProgress) {
    const uploaded = read(UPLOADED_KEY);
    if (uploaded[key]) return { id: uploaded[key], already: true };

    const wanders = await findOrCreateFolder("Wanders Studio");
    const folder = await findOrCreateFolder("Favoritos", wanders);

    const start = await driveFetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Upload-Content-Type": file.type || "application/octet-stream",
          "X-Upload-Content-Length": String(file.size)
        },
        body: JSON.stringify({
          name: file.name, parents: [folder], modifiedTime: new Date(file.lastModified).toISOString()
        })
      }
    );

    const session = start.headers.get("Location");
    if (!session) throw new Error("Drive no inició la transferencia.");

    const CHUNK = 8 * 1048576;
    let offset = 0;
    let result = null;

    while (offset < file.size || (!file.size && !result)) {
      const end = Math.min(offset + CHUNK, file.size);
      const response = await fetch(session, {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + driveToken,
          "Content-Range": file.size ? "bytes " + offset + "-" + (end - 1) + "/" + file.size : "bytes */0"
        },
        body: file.slice(offset, end)
      });

      if (response.status === 308) {
        const range = response.headers.get("Range");
        offset = range ? Number(range.split("-")[1]) + 1 : end;
        onProgress && onProgress(offset / file.size);
        continue;
      }

      if (response.ok) {
        result = await response.json();
        break;
      }

      throw new Error("Drive: HTTP " + response.status);
    }

    if (!result || (file.size && String(result.size) !== String(file.size))) {
      throw new Error("No pude verificar la copia en Drive.");
    }

    uploaded[key] = result.id;
    write(UPLOADED_KEY, uploaded);
    return { id: result.id, already: false };
  }

  window.wandersMoveToDisk = sendToDisk;
  window.wandersUploadFavorite = uploadFavorite;
  window.wandersMovedToDisk = () => read(MOVED_KEY);
})();
