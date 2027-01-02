/* ==========================================
   WANDERS · ALMACÉN DE DATOS DE OPERACIONES
   Un solo lugar para guardar lo que Vale escribe en el Centro editorial
   (y, después, en el Centro comercial): publicaciones, ideas, pilares,
   campañas y recursos de marca.

   - Primero local: todo funciona sin internet y sin sesión.
   - Sincroniza con Firestore (plan gratuito) cuando hay sesión de Wanders Cloud.
   - Cada elemento es su propio documento: users/{uid}/studio/ops_{colección}_{id}
     (así nunca se acerca al límite de 1 MiB por documento).
   - Gana el cambio más reciente de cada elemento. Borrar deja una marca
     ("tombstone"): nada se pierde por sincronizar.
   - No borra nunca la clave antigua del planeador (wanders-planner-v1).
========================================== */

(() => {
  "use strict";

  const KEY = "wanders-ops-v1";
  const OLD_PLANNER = "wanders-planner-v1";
  const FB = "https://www.gstatic.com/firebasejs/13.4.0/";

  // Cuotas del plan gratuito (Spark): 50 000 lecturas y 20 000 escrituras al día.
  // Se frena muy por debajo para no acercarse nunca.
  const MAX_READS_DAY = 30000;
  const MAX_WRITES_DAY = 12000;
  const MAX_DOC_CHARS = 900000; // Firestore permite ~1 MiB por documento
  const OVERLAP_MS = 10 * 60 * 1000;
  const FULL_EVERY_MS = 24 * 60 * 60 * 1000;

  const COLLECTIONS = ["posts", "ideas", "pillars", "campaigns", "brand", "metrics", "brands", "deals", "deliverables", "payments", "rates", "settings"];

  const STAGE_FROM_OLD = { idea: "idea", editando: "edicion", listo: "listo", publicado: "publicado" };

  const SEED_IDEAS = [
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

  const now = () => Date.now();
  const dayKey = () => new Date().toISOString().slice(0, 10);
  const newId = prefix => (prefix || "x") + now().toString(36) + Math.random().toString(36).slice(2, 6);

  function emptyState() {
    const c = {};
    COLLECTIONS.forEach(name => { c[name] = {}; });
    return {
      v: 1,
      c,
      meta: { since: 0, lastFull: 0, migrated: false, seeded: false, dirty: {}, usage: { day: dayKey(), reads: 0, writes: 0 } }
    };
  }

  function normalize(raw) {
    const base = emptyState();

    if (!raw || typeof raw !== "object") return base;

    COLLECTIONS.forEach(name => {
      if (raw.c && raw.c[name] && typeof raw.c[name] === "object") base.c[name] = raw.c[name];
    });

    if (raw.meta && typeof raw.meta === "object") {
      Object.assign(base.meta, raw.meta);
      base.meta.dirty = raw.meta.dirty && typeof raw.meta.dirty === "object" ? raw.meta.dirty : {};
      base.meta.usage = raw.meta.usage && raw.meta.usage.day ? raw.meta.usage : base.meta.usage;
    }

    return base;
  }

  let state = (() => {
    try {
      return normalize(JSON.parse(localStorage.getItem(KEY)));
    } catch (_) {
      // Dato dañado: se guarda una copia aparte antes de empezar limpio (nunca se pierde).
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) localStorage.setItem(KEY + "-danado-" + Date.now(), raw);
      } catch (_2) {}
      return emptyState();
    }
  })();

  const listeners = new Set();
  let storageWarned = false;

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (_) {
      if (!storageWarned) {
        storageWarned = true;
        setStatus({ state: "error", error: "No hay espacio en este navegador. Descarga una copia y quita imágenes de portada." });
        if (typeof alert === "function") {
          alert("No hay espacio para guardar en este navegador. Descarga una copia del Centro editorial y quita algunas imágenes de portada.");
        }
      }
      return false;
    }
  }

  // Guardar 300 cambios seguidos (por ejemplo al importar un plan) no debe
  // reescribir todo 300 veces: se agrupa y se asegura al cerrar o cambiar de pestaña.
  let saveTimer = null;

  function saveSoon() {
    if (saveTimer) return;
    saveTimer = setTimeout(flush, 150);
  }

  function flush() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    return save();
  }

  function emit() {
    listeners.forEach(fn => { try { fn(); } catch (_) { /* un oyente roto no detiene a los demás */ } });
    document.dispatchEvent(new Event("wanders-ops-changed"));
  }

  // ---------- lectura / escritura ----------

  function check(coll) {
    if (!COLLECTIONS.includes(coll)) throw new Error("Colección desconocida: " + coll);
  }

  function list(coll) {
    check(coll);
    return Object.values(state.c[coll]).filter(item => !item.deleted);
  }

  function get(coll, id) {
    check(coll);
    const item = state.c[coll][id];
    return item && !item.deleted ? item : null;
  }

  function put(coll, item) {
    check(coll);
    const next = Object.assign({}, item);

    if (!next.id) next.id = newId(coll[0]);

    next.updatedAt = now();
    delete next.deleted;
    state.c[coll][next.id] = next;
    state.meta.dirty[coll + "/" + next.id] = 1;
    saveSoon();
    emit();
    pushSoon();

    return next;
  }

  function remove(coll, id) {
    check(coll);
    const old = state.c[coll][id];

    if (!old) return;

    // Marca de borrado: se conserva el contenido por si hay que recuperarlo.
    state.c[coll][id] = Object.assign({}, old, { deleted: true, updatedAt: now() });
    state.meta.dirty[coll + "/" + id] = 1;
    saveSoon();
    emit();
    pushSoon();
  }

  function restoreItem(coll, id) {
    check(coll);
    const old = state.c[coll][id];

    if (!old || !old.deleted) return null;

    const next = Object.assign({}, old);
    delete next.deleted;
    return put(coll, next);
  }

  function deleted(coll) {
    check(coll);
    return Object.values(state.c[coll]).filter(item => item.deleted);
  }

  // ---------- migración y semillas (nunca destruye nada) ----------

  function hash(text) {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function checklistEmpty() {
    return { guion: false, material: false, edicion: false, caption: false, portada: false, listo: false };
  }

  function migrate() {
    if (state.meta.migrated) return;

    let old = null;

    try {
      old = JSON.parse(localStorage.getItem(OLD_PLANNER));
    } catch (_) { /* sin datos antiguos */ }

    let posts = 0;
    let ideas = 0;

    if (old && typeof old === "object") {
      (Array.isArray(old.posts) ? old.posts : []).forEach(p => {
        if (!p || !p.id || state.c.posts[p.id]) return;

        state.c.posts[p.id] = {
          id: p.id,
          title: p.title || "Sin título",
          date: p.date || "",
          stage: STAGE_FROM_OLD[p.status] || "idea",
          format: p.format || "Foto",
          place: p.place || "",
          caption: p.caption || "",
          note: p.note || "",
          thumb: p.thumb || "",
          pillarId: "",
          campaignId: "",
          ideaId: "",
          media: [],
          checklist: checklistEmpty(),
          updatedAt: now()
        };
        state.meta.dirty["posts/" + p.id] = 1;
        posts++;
      });

      (Array.isArray(old.mine) ? old.mine : []).forEach(m => {
        if (!m) return;

        const id = "mine-" + hash((m.title || "") + "|" + (m.text || ""));

        if (state.c.ideas[id]) return;

        state.c.ideas[id] = {
          id,
          title: m.title || "Mi idea",
          text: m.text || "",
          format: m.format || "Foto",
          source: m.source || "Otro",
          image: m.image || "",
          pillarId: "",
          priority: 2,
          status: "nueva",
          tags: [],
          place: "",
          species: "",
          updatedAt: now()
        };
        state.meta.dirty["ideas/" + id] = 1;
        ideas++;
      });
    }

    state.meta.migrated = true;
    state.meta.migratedFrom = { posts, ideas, at: now() };
    save();
  }

  function seed() {
    if (state.meta.seeded) return;

    // updatedAt 0: cualquier versión real (de este u otro dispositivo) gana siempre.
    SEED_IDEAS.forEach(([title, text, format], i) => {
      const id = "seed-" + (i + 1);

      if (state.c.ideas[id]) return;

      state.c.ideas[id] = {
        id, title, text, format, source: "Wanders", image: "", pillarId: "", priority: 2,
        status: "nueva", tags: [], place: "", species: "", updatedAt: 0
      };
    });

    state.meta.seeded = true;
    save();
  }

  // ---------- estado de la sincronización ----------

  let status = { state: "local", error: "", lastSync: 0 };

  function usage() {
    if (state.meta.usage.day !== dayKey()) state.meta.usage = { day: dayKey(), reads: 0, writes: 0 };
    return state.meta.usage;
  }

  function setStatus(patch) {
    status = Object.assign({}, status, patch);
    document.dispatchEvent(new Event("wanders-ops-status"));
  }

  function getStatus() {
    const u = usage();
    return Object.assign({}, status, {
      pending: Object.keys(state.meta.dirty).length,
      readsToday: u.reads,
      writesToday: u.writes,
      maxReads: MAX_READS_DAY,
      maxWrites: MAX_WRITES_DAY,
      signedIn: Boolean(uid)
    });
  }

  // ---------- Firestore ----------

  let fs = null;
  let db = null;
  let uid = null;
  let booting = false;
  let pulling = false;
  let pushing = false;
  let pushTimer = null;
  let lastTry = 0;

  const docId = (coll, id) => "ops_" + coll + "_" + String(id).replace(/[^A-Za-z0-9_-]/g, "_");

  async function boot() {
    if (booting || fs) return;
    booting = true;

    try {
      const [appM, authM, fsM] = await Promise.all([
        import(FB + "firebase-app.js"),
        import(FB + "firebase-auth.js"),
        import(FB + "firebase-firestore.js")
      ]);

      let app = null;

      for (let i = 0; i < 40 && !app; i++) {
        try {
          app = appM.getApp();
        } catch (_) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      if (!app) throw new Error("Wanders Cloud no está disponible.");

      const auth = authM.getAuth(app);

      db = fsM.getFirestore(app);
      fs = fsM;

      authM.onAuthStateChanged(auth, user => {
        uid = user ? user.uid : null;

        // Si en este equipo ya hay datos de OTRA cuenta, no se mezclan.
        if (uid && state.meta.uid && state.meta.uid !== uid) {
          const other = uid;
          uid = null;
          setStatus({ state: "error", error: "Este equipo tiene datos de otra cuenta de Wanders Cloud (" + other.slice(0, 6) + "…). No se mezclaron. Inicia sesión con la cuenta de siempre." });
          return;
        }

        if (uid && !state.meta.uid) {
          state.meta.uid = uid;
          save();
        }

        if (uid) {
          setStatus({ state: "syncing", error: "" });
          syncNow();
        } else {
          setStatus({ state: "signed-out", error: "" });
        }
      });
    } catch (error) {
      setStatus({ state: "local", error: /import|fetch|load/i.test(String(error.message || error)) ? "Sin conexión con Wanders Cloud. Tus cambios se suben cuando vuelva el internet." : "Sin sincronización: " + (error.message || error) });
    } finally {
      booting = false;
    }
  }

  function colRef() {
    return fs.collection(db, "users", uid, "studio");
  }

  function friendly(error) {
    const code = error && (error.code || "");
    const text = String((error && error.message) || error);

    if (/permission|insufficient/i.test(code + " " + text)) {
      return "permiso";
    }

    if (/quota|resource-exhausted/i.test(code + " " + text)) {
      return "cuota";
    }

    return text;
  }

  function applyRemote(docs) {
    let changed = false;
    let maxSeen = state.meta.since;
    const seen = new Set();

    docs.forEach(snap => {
      const d = snap.data();

      if (!d || !d.opsColl || !COLLECTIONS.includes(d.opsColl)) return;

      let item = null;

      try {
        item = JSON.parse(d.json);
      } catch (_) {
        return;
      }

      if (!item || !item.id) return;

      seen.add(d.opsColl + "/" + item.id);
      maxSeen = Math.max(maxSeen, d.opsUpdated || 0);

      const local = state.c[d.opsColl][item.id];
      const remoteAt = d.opsUpdated || item.updatedAt || 0;

      if (!local || remoteAt > (local.updatedAt || 0)) {
        item.updatedAt = remoteAt;
        state.c[d.opsColl][item.id] = item;
        delete state.meta.dirty[d.opsColl + "/" + item.id];
        changed = true;
      } else if (remoteAt < (local.updatedAt || 0)) {
        state.meta.dirty[d.opsColl + "/" + item.id] = 1; // lo local es más nuevo: se sube
      }
    });

    state.meta.since = maxSeen;
    return { changed, seen };
  }

  async function pull() {
    if (!fs || !uid || pulling) return;

    const u = usage();

    if (u.reads >= MAX_READS_DAY) {
      setStatus({ state: "paused", error: "Se alcanzó el límite diario de protección de lecturas. Se reanuda mañana." });
      return;
    }

    pulling = true;

    try {
      const full = now() - (state.meta.lastFull || 0) > FULL_EVERY_MS;
      const since = full ? 0 : Math.max(0, state.meta.since - OVERLAP_MS);
      const q = fs.query(colRef(), fs.where("opsUpdated", ">", since));
      const snap = await fs.getDocs(q);
      const docs = snap.docs || [];

      u.reads += Math.max(1, docs.length);

      const { changed, seen } = applyRemote(docs);

      if (full) {
        // Lo que solo existe aquí (p. ej. tras restaurar una copia) se sube.
        COLLECTIONS.forEach(coll => {
          Object.values(state.c[coll]).forEach(item => {
            if ((item.updatedAt || 0) > 0 && !seen.has(coll + "/" + item.id)) {
              state.meta.dirty[coll + "/" + item.id] = 1;
            }
          });
        });
        state.meta.lastFull = now();
      }

      save();
      if (changed) emit();
    } finally {
      pulling = false;
    }
  }

  async function push() {
    if (!fs || !uid || pushing) return;

    const keys = Object.keys(state.meta.dirty);

    if (!keys.length) return;

    pushing = true;

    try {
      for (const key of keys) {
        const u = usage();

        if (u.writes >= MAX_WRITES_DAY) {
          setStatus({ state: "paused", error: "Se alcanzó el límite diario de protección de escrituras. Se reanuda mañana." });
          break;
        }

        const [coll, ...rest] = key.split("/");
        const id = rest.join("/");
        const item = state.c[coll] && state.c[coll][id];

        if (!item) {
          delete state.meta.dirty[key];
          continue;
        }

        const json = JSON.stringify(item);

        if (json.length > MAX_DOC_CHARS) {
          // Demasiado grande para un documento: se sube sin las imágenes embebidas.
          const slim = Object.assign({}, item, { thumb: "", image: "" });
          const slimJson = JSON.stringify(slim);

          if (slimJson.length > MAX_DOC_CHARS) {
            delete state.meta.dirty[key];
            continue;
          }

          await write(coll, item, slimJson);
        } else {
          await write(coll, item, json);
        }

        delete state.meta.dirty[key];
        u.writes += 1;
        if (u.writes % 25 === 0) save();
      }
    } finally {
      pushing = false;
      save();
    }
  }

  async function write(coll, item, json) {
    await fs.setDoc(fs.doc(db, "users", uid, "studio", docId(coll, item.id)), {
      opsColl: coll,
      opsId: item.id,
      opsUpdated: item.updatedAt || now(),
      opsDeleted: Boolean(item.deleted),
      json
    });
  }

  async function syncNow() {
    if (!navigator.onLine) {
      setStatus({ state: "offline" });
      return getStatus();
    }

    if (!fs) {
      await boot();
    }

    if (!fs || !uid) return getStatus();

    lastTry = now();
    setStatus({ state: "syncing", error: "" });

    try {
      await pull();
      await push();

      if (status.state !== "paused") {
        setStatus({ state: "ok", lastSync: now(), error: "" });
      }
    } catch (error) {
      const kind = friendly(error);

      if (kind === "permiso") {
        setStatus({
          state: "rules",
          error: "Firestore no deja guardar aquí todavía. Hay que permitir la ruta en las reglas (ver Ajustes del Centro editorial)."
        });
      } else if (kind === "cuota") {
        setStatus({ state: "paused", error: "Firestore indica que se acabó la cuota gratuita de hoy. Tus datos siguen guardados aquí y se suben mañana." });
      } else {
        setStatus({ state: "error", error: String(kind).slice(0, 160) });
      }
    }

    save();
    return getStatus();
  }

  function pushSoon() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { if (uid && fs) syncNow(); }, 2500);
  }

  // ---------- copia manual (independiente de Drive y Firestore) ----------

  function exportAll() {
    return JSON.stringify({
      app: "wanders-ops",
      version: 1,
      createdAt: new Date().toISOString(),
      c: state.c
    }, null, 1);
  }

  function importAll(text) {
    const data = JSON.parse(text);

    if (!data || data.app !== "wanders-ops" || !data.c) {
      throw new Error("El archivo no es una copia del Centro editorial.");
    }

    let added = 0;
    let updated = 0;

    COLLECTIONS.forEach(coll => {
      Object.values(data.c[coll] || {}).forEach(item => {
        if (!item || !item.id) return;

        const local = state.c[coll][item.id];

        if (!local) {
          state.c[coll][item.id] = item;
          state.meta.dirty[coll + "/" + item.id] = 1;
          added++;
        } else if ((item.updatedAt || 0) > (local.updatedAt || 0)) {
          state.c[coll][item.id] = item;
          state.meta.dirty[coll + "/" + item.id] = 1;
          updated++;
        }
      });
    });

    flush();
    emit();
    pushSoon();

    return { added, updated };
  }

  // ---------- arranque ----------

  migrate();
  seed();

  window.addEventListener("online", () => { if (uid) syncNow(); });
  window.addEventListener("pagehide", flush);
  window.addEventListener("beforeunload", flush);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
    if (document.visibilityState === "visible" && uid && now() - lastTry > 90000) syncNow();
  });

  setInterval(() => {
    if (document.visibilityState === "visible" && uid && now() - lastTry > 300000) syncNow();
  }, 60000);

  boot();

  window.wandersOps = {
    KEY,
    COLLECTIONS,
    list,
    get,
    put,
    remove,
    restore: restoreItem,
    deleted,
    newId,
    on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    syncNow,
    status: getStatus,
    exportAll,
    importAll,
    flush,
    storageBytes: () => (localStorage.getItem(KEY) || "").length,
    checklistEmpty
  };
})();
