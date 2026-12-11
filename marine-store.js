/* WANDERS STUDIO · Almacén de Marine Collection
   Tu colección marina vive en TU Google Drive:
     Wanders Studio / Colección marina / coleccion-marina.json
     Wanders Studio / Colección marina / miniaturas / <id>.jpg
   Este dispositivo guarda una copia para abrir rápido y funcionar
   sin conexión. Cada avistamiento lleva fecha de cambio y los borrados
   se registran, así lo que borras no vuelve y los favoritos no se pierden
   al sincronizar entre dispositivos. */

const FOLDER_PATH = ["Wanders Studio", "Colección marina"];
const THUMBS_FOLDER = "miniaturas";
const FILE_NAME = "coleccion-marina.json";
const KEEP_DELETED_DAYS = 60;
const SYNC_DELAY = 1500;

const drive = () => window.WandersDrive;

// --- Miniaturas en el dispositivo (IndexedDB, con respaldo en memoria) ---

function createThumbDB() {
  const memory = new Map();
  let dbPromise = null;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve) => {
        try {
          const request = indexedDB.open("wanders-marine", 1);

          request.onupgradeneeded = () => {
            request.result.createObjectStore("thumbs");
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    }

    return dbPromise;
  }

  async function run(mode, action) {
    const db = await open();

    if (!db) return undefined;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction("thumbs", mode);
        const request = action(tx.objectStore("thumbs"));

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(undefined);
      } catch (_) {
        resolve(undefined);
      }
    });
  }

  return {
    async get(key) {
      const stored = await run("readonly", (s) => s.get(key));

      return stored || memory.get(key) || null;
    },
    async put(key, blob) {
      memory.set(key, blob);
      await run("readwrite", (s) => s.put(blob, key));
    },
    async delete(key) {
      memory.delete(key);
      await run("readwrite", (s) => s.delete(key));
    }
  };
}

const thumbDB = createThumbDB();

export function dataURLToBlob(dataURL) {
  const [head, body] = String(dataURL).split(",");
  const type = /data:([^;]+)/.exec(head)?.[1] || "image/jpeg";
  const bytes = atob(body);
  const array = new Uint8Array(bytes.length);

  for (let i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);

  return new Blob([array], {type});
}

const time = (value) => {
  const n = Date.parse(value || "");

  return Number.isNaN(n) ? 0 : n;
};

// --- Almacén ---------------------------------------------------------------

export function createMarineStore({uid, onChange}) {
  const KEY = "wanders-marine-v2-" + uid;
  const OLD_KEY = "wanders-marine-v1-" + uid;
  const urls = new Map();

  let data = readLocal();
  const jobs = new Map();
  let syncing = null;
  let timer = null;
  let session = 0;

  const state = {
    message: "",
    lastSync: data.syncedAt || null
  };

  function emptyData() {
    return {version: 2, items: {}, syncedAt: null, dirty: false};
  }

  function readLocal() {
    try {
      const raw = localStorage.getItem(KEY);

      if (!raw) return emptyData();

      const parsed = JSON.parse(raw);

      if (!parsed || typeof parsed.items !== "object") return emptyData();

      return parsed;
    } catch (_) {
      return emptyData();
    }
  }

  function writeLocal() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (error) {
      throw new Error(
        "No hay espacio en este dispositivo para guardar. " +
        "Conecta Google Drive y sincroniza para liberar espacio."
      );
    }
  }

  function changed() {
    if (typeof onChange === "function") onChange();
  }

  function now() {
    return new Date().toISOString();
  }

  // --- Lectura ---

  function items() {
    return Object.values(data.items)
      .filter((item) => !item.deleted && item.data)
      .sort((a, b) => time(b.date) - time(a.date));
  }

  function get(id) {
    const item = data.items[id];

    return item && !item.deleted && item.data ? item : null;
  }

  function pending() {
    return Boolean(data.dirty);
  }

  // --- Escritura local (siempre primero, aunque no haya Drive) ---

  function add(item, thumb) {
    if (!item || typeof item.id !== "string") {
      throw new Error("Avistamiento no válido.");
    }

    if (data.items[item.id] && !data.items[item.id].deleted) return false;

    if (
      item.driveFileId &&
      items().some((existing) => existing.driveFileId === item.driveFileId)
    ) {
      return false;
    }

    const record = {
      id: item.id,
      date: item.date || now(),
      context: item.context || "",
      data: item.data,
      favorite: Boolean(item.favorite),
      updatedAt: now()
    };

    if (item.mediaType) record.mediaType = item.mediaType;
    if (Number.isFinite(item.videoTime)) record.videoTime = item.videoTime;
    if (item.driveFileId) record.driveFileId = item.driveFileId;
    if (item.sourceFileId) record.sourceFileId = item.sourceFileId;
    if (String(item.trip || "").trim()) record.trip = String(item.trip).trim();

    if (thumb) {
      const blob = typeof thumb === "string" ? dataURLToBlob(thumb) : thumb;

      record.hasThumb = true;
      jobs.set(
        record.id,
        thumbDB.put(record.id, blob).finally(() => jobs.delete(record.id))
      );
    }

    data.items[record.id] = record;
    data.dirty = true;
    writeLocal();
    changed();
    schedule();

    return true;
  }

  function update(id, patch) {
    const item = get(id);

    if (!item) return false;

    Object.assign(item, patch, {updatedAt: now()});
    data.dirty = true;
    writeLocal();
    changed();
    schedule();

    return true;
  }

  function remove(id) {
    const item = data.items[id];

    if (!item || item.deleted) return false;

    data.items[id] = {
      id,
      deleted: true,
      thumbId: item.thumbId,
      updatedAt: now()
    };
    data.dirty = true;
    thumbDB.delete(id);

    if (urls.has(id)) {
      URL.revokeObjectURL(urls.get(id));
      urls.delete(id);
    }

    writeLocal();
    changed();
    schedule();

    return true;
  }

  // --- Miniaturas ---

  async function thumbURL(item) {
    if (!item) return null;

    if (urls.has(item.id)) return urls.get(item.id);

    if (jobs.has(item.id)) await jobs.get(item.id);

    let blob = await thumbDB.get(item.id);

    if (!blob && item.thumbId && drive()?.connected()) {
      try {
        blob = await drive().blob(item.thumbId, drive().token());
        await thumbDB.put(item.id, blob);
      } catch (_) {
        blob = null;
      }
    }

    if (!blob) return null;

    const url = URL.createObjectURL(blob);

    urls.set(item.id, url);

    return url;
  }

  // --- Sincronización con Drive ---

  function schedule() {
    clearTimeout(timer);

    if (!drive()?.connected()) return;

    timer = setTimeout(() => sync().catch(() => {}), SYNC_DELAY);
  }

  async function locate(token) {
    const D = drive();
    const root = await D.path(FOLDER_PATH, token);
    const thumbs = await D.folder(THUMBS_FOLDER, root, token);
    const file = await D.findFile(FILE_NAME, root, token);

    return {root, thumbs, file};
  }

  function merge(local, remote) {
    const result = {};
    const ids = new Set([...Object.keys(local), ...Object.keys(remote)]);

    ids.forEach((id) => {
      const a = local[id];
      const b = remote[id];

      if (!a || !b) {
        result[id] = a || b;
        return;
      }

      const winner = time(a.updatedAt) >= time(b.updatedAt) ? a : b;
      const other = winner === a ? b : a;
      const merged = {...winner};

      if (!merged.thumbId && other.thumbId) merged.thumbId = other.thumbId;

      result[id] = merged;
    });

    return result;
  }

  function stable(items) {
    const sorted = {};

    Object.keys(items).sort().forEach((id) => {
      sorted[id] = items[id];
    });

    return JSON.stringify(sorted);
  }

  function clean(items) {
    const limit = Date.now() - KEEP_DELETED_DAYS * 864e5;
    const result = {};

    Object.entries(items).forEach(([id, item]) => {
      if (item.deleted && time(item.updatedAt) < limit) return;

      const copy = {...item};

      delete copy.hasThumb;
      result[id] = copy;
    });

    return result;
  }

  async function sync() {
    if (syncing) return syncing;

    const D = drive();

    if (!D || !D.connected()) {
      state.message = "Guardado en este dispositivo. " +
        "Conecta Google Drive en Galería para respaldarlo.";
      changed();
      return {skipped: true};
    }

    const token = D.token();
    const current = session;

    syncing = (async () => {
      state.message = "Sincronizando con Google Drive…";
      changed();

      try {
        await Promise.all([...jobs.values()]);

        const {root, thumbs, file} = await locate(token);
        let remote = {};

        if (file) {
          const body = await D.readJSON(file.id, token);

          remote = (body && body.items) || {};
        }

        // 1) Subir las miniaturas que Drive todavía no tiene.
        let uploaded = 0;

        for (const item of Object.values(data.items)) {
          if (item.deleted || item.thumbId || !item.hasThumb) continue;

          const blob = await thumbDB.get(item.id);

          if (!blob) continue;

          const created = await D.upload(
            {name: item.id + ".jpg", parentId: thumbs, mimeType: "image/jpeg"},
            blob,
            token
          );

          item.thumbId = created.id;
          uploaded++;
        }

        if (session !== current) return {cancelled: true};

        // 2) Unir lo local con lo de Drive (gana el cambio más reciente).
        const mergedAll = merge(data.items, remote);
        const before = Object.keys(data.items).length;
        const merged = clean(mergedAll);
        const body = JSON.stringify({
          version: 2,
          updatedAt: now(),
          items: merged
        });

        // 3) Escribir en Drive solo si cambió algo.
        if (stable(merged) !== stable(clean(remote))) {
          if (file) {
            await D.replace(file.id, body, "application/json", token);
          } else {
            await D.upload(
              {name: FILE_NAME, parentId: root, mimeType: "application/json"},
              body,
              token
            );
          }
        }

        // 4) Guardar el resultado en este dispositivo.
        const hadThumb = {};

        Object.values(data.items).forEach((i) => {
          if (i.hasThumb) hadThumb[i.id] = true;
        });

        Object.values(merged).forEach((item) => {
          if (!item.deleted && hadThumb[item.id]) item.hasThumb = true;
        });

        const removedHere = Object.keys(data.items).filter(
          (id) => !data.items[id].deleted && merged[id] && merged[id].deleted
        );

        data.items = merged;
        data.dirty = false;
        data.syncedAt = now();
        state.lastSync = data.syncedAt;
        writeLocal();

        removedHere.forEach((id) => thumbDB.delete(id));

        // 5) Miniaturas de avistamientos borrados: a la papelera de Drive.
        for (const item of Object.values(merged)) {
          if (item.deleted && item.thumbId) {
            try {
              await D.trash(item.thumbId, token);
              delete item.thumbId;
            } catch (_) { /* se intentará en la próxima sincronización */ }
          }
        }

        const total = items().length;

        state.message = "✓ Sincronizada con Google Drive · " + total +
          (total === 1 ? " avistamiento" : " avistamientos");
        changed();

        return {uploaded, total, grew: total - before};

      } catch (error) {
        console.error("Marine Collection:", error);
        state.message = "No se pudo sincronizar con Drive: " +
          (error && error.message ? error.message : "intenta de nuevo") +
          ". Tu colección sigue guardada en este dispositivo.";
        changed();
        throw error;

      } finally {
        syncing = null;
      }
    })();

    return syncing;
  }

  // --- Datos de versiones anteriores (se copian; nada se borra) ---

  async function importLegacy() {
    let imported = 0;

    const flagLocal = "wanders-marine-migrated-local-" + uid;

    if (!localStorage.getItem(flagLocal)) {
      try {
        const raw = localStorage.getItem(OLD_KEY);
        const old = raw ? JSON.parse(raw) : [];

        if (Array.isArray(old)) {
          for (const item of old) {
            if (!item || !item.id || !item.data || item.owner !== uid) continue;
            if (data.items[item.id]) continue;

            const added = add(
              {...item, favorite: item.favorite},
              typeof item.image === "string" &&
              item.image.startsWith("data:image/")
                ? item.image
                : null
            );

            if (added) {
              data.items[item.id].updatedAt = item.date || now();
              imported++;
            }
          }
        }

        localStorage.setItem(flagLocal, "1");
        writeLocal();
      } catch (error) {
        console.warn("Colección anterior no importada:", error);
      }
    }

    const flagCloud = "wanders-marine-migrated-cloud-" + uid;

    if (!localStorage.getItem(flagCloud)) {
      try {
        const base = "https://www.gstatic.com/firebasejs/13.4.0/";
        const {getApp} = await import(base + "firebase-app.js");
        const fs = await import(base + "firebase-firestore.js");
        const db = fs.getFirestore(getApp());
        const ref = fs.collection(db, "users", uid, "marine");
        const snapshot = await fs.getDocsFromServer(ref);

        for (const entry of snapshot.docs) {
          const item = entry.data();

          if (!item || !item.data || data.items[entry.id]) continue;

          const added = add(
            {...item, id: entry.id},
            typeof item.image === "string" &&
            item.image.startsWith("data:image/")
              ? item.image
              : null
          );

          if (added) {
            data.items[entry.id].updatedAt = item.date || now();
            imported++;
          }
        }

        localStorage.setItem(flagCloud, "1");
        writeLocal();
      } catch (error) {
        // Sin conexión o sin permiso: se intenta otra vez más adelante.
        console.warn("Colección de Wanders Cloud no importada:", error);
      }
    }

    if (imported) changed();

    return imported;
  }

  function dispose() {
    session++;
    clearTimeout(timer);
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.clear();
  }

  return {
    state,
    items,
    get,
    add,
    update,
    remove,
    pending,
    thumbURL,
    sync,
    importLegacy,
    dispose
  };
}
