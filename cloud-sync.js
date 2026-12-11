
/* ==========================================
   WANDERS STUDIO 3.6.2
   WANDERS CLOUD - LIVE RESTORE
   ========================================== */

import {
  getApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDocFromServer,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const app = getApp();
const auth = getAuth(app);
const db = getFirestore(app);

const STORAGE = "wanders-gallery-pro-v1";

let activeUid = null;
let revision = 0;
let busy = false;
let canSave = false;
let hasBackup = false;
let sessionVersion = 0;

const $ = id => document.getElementById(id);

function status(message) {
  const element = $("wcsStatus");

  if (element) {
    element.textContent = message;
  }
}

function updateButtons() {
  const save = $("wcsSave");
  const load = $("wcsLoad");

  if (save) {
    save.disabled = busy || !activeUid || !canSave;
  }

  if (load) {
    load.disabled = busy || !activeUid || !hasBackup;
  }
}

function normalizeGallery(saved = {}) {
  return {
    albums: Array.isArray(saved.albums)
      ? saved.albums : [],

    favorites: Array.isArray(saved.favorites)
      ? saved.favorites : [],

    tags: saved.tags &&
      typeof saved.tags === "object" &&
      !Array.isArray(saved.tags)
      ? saved.tags : {}
  };
}

function readGallery() {
  const saved = JSON.parse(
    localStorage.getItem(STORAGE) || "{}"
  );

  return normalizeGallery(saved);
}

function galleryRef(uid) {
  return doc(db, "users", uid, "studio", "gallery");
}

function validSession(uid, version) {
  return auth.currentUser?.uid === uid &&
    activeUid === uid &&
    sessionVersion === version;
}

function canonical(value) {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).sort().map(key => [
        key,
        canonical(value[key])
      ])
    );
  }

  return value;
}

function sameGallery(a, b) {
  return JSON.stringify(canonical(normalizeGallery(a))) ===
    JSON.stringify(canonical(normalizeGallery(b)));
}

// ==========================================
// GUARDAR EN CLOUD
// ==========================================

async function saveGallery() {
  const user = auth.currentUser;

  if (!user || busy || !canSave) return;

  const uid = user.uid;
  const version = sessionVersion;

  if (!validSession(uid, version)) return;

  if (!confirm(
    "¿Guardar la organización de esta galería " +
    "en la cuenta " + user.email + "?"
  )) return;

  busy = true;
  updateButtons();

  status("Guardando en Wanders Cloud...");

  try {
    const gallery = readGallery();
    const expectedRevision = revision;

    await runTransaction(db, async transaction => {

      const ref = galleryRef(uid);
      const snapshot = await transaction.get(ref);

      const remoteRevision = snapshot.exists()
        ? snapshot.data().revision || 0
        : 0;

      if (!validSession(uid, version)) {
        throw new Error("La sesión cambió.");
      }

      if (remoteRevision !== expectedRevision) {
        throw new Error("REVISION_CONFLICT");
      }

      transaction.set(ref, {
        gallery,
        revision: remoteRevision + 1,
        updatedAt: serverTimestamp(),
        version: "3.6.2"
      });

    });

    if (!validSession(uid, version)) return;

    revision = expectedRevision + 1;
    hasBackup = true;
    canSave = true;

    status("✓ Galería guardada en Wanders Cloud.");

  } catch (error) {

    console.error("Wanders Cloud:", error);

    if (validSession(uid, version)) {

      if (error.message === "REVISION_CONFLICT") {
        canSave = false;
        hasBackup = true;

        status(
          "Hay cambios en otro dispositivo. " +
          "Restaura la copia antes de guardar."
        );

      } else {
        status("Error: " + error.message);
      }
    }

  } finally {

    if (validSession(uid, version)) {
      busy = false;
      updateButtons();
    }
  }
}

// ==========================================
// RESTAURAR SIN RECARGAR LA APP
// ==========================================

async function loadGallery() {

  const user = auth.currentUser;

  if (!user || busy) return;

  const uid = user.uid;
  const version = sessionVersion;

  if (!validSession(uid, version)) return;

  busy = true;
  updateButtons();

  status("Consultando Wanders Cloud...");

  try {

    const snapshot =
      await getDocFromServer(galleryRef(uid));

    if (!validSession(uid, version)) return;

    if (!snapshot.exists()) {

      revision = 0;
      hasBackup = false;
      canSave = true;

      status("Todavía no existe una copia en la nube.");
      return;
    }

    const remote = snapshot.data();

    if (!remote.gallery) {
      throw new Error("Copia no válida.");
    }

    hasBackup = true;

    if (!confirm(
      "¿Restaurar tus álbumes y favoritos de la nube? " +
      "Se conservará una copia local de seguridad."
    )) {
      status("Restauración cancelada.");
      return;
    }

    if (typeof window.wandersRefreshGallery !== "function") {

      throw new Error(
        "Actualiza Smart Gallery antes de restaurar."
      );
    }

    const previous = readGallery();
    const restored = normalizeGallery(remote.gallery);

    localStorage.setItem(
      "wanders-gallery-backup-" + uid,
      JSON.stringify(previous)
    );

    try {

      localStorage.setItem(
        STORAGE,
        JSON.stringify(restored)
      );

      window.wandersRefreshGallery();

    } catch (error) {

      localStorage.setItem(
        STORAGE,
        JSON.stringify(previous)
      );

      window.wandersRefreshGallery();

      throw error;
    }

    revision = remote.revision || 0;
    canSave = true;

    status(
      "✓ Restauración completada. " +
      restored.albums.length + " álbumes y " +
      restored.favorites.length + " favoritos."
    );

  } catch (error) {

    console.error("Wanders Cloud:", error);

    if (validSession(uid, version)) {
      status("Error: " + error.message);
    }

  } finally {

    if (validSession(uid, version)) {
      busy = false;
      updateButtons();
    }
  }
}

// ==========================================
// INTERFAZ
// ==========================================

function installInterface() {

  if ($("wcsPanel")) return;

  const parent = $("sgStudio");

  if (!parent) return;

  const panel = document.createElement("section");

  panel.id = "wcsPanel";

  panel.style.cssText = `
    margin:18px 0;
    padding:18px;
    background:#183B40;
    border:1px solid #648C76;
    border-radius:16px;
  `;

  panel.innerHTML = `
    <div style="
      color:#A4C3AD;
      font-size:10px;
      letter-spacing:2px;
    ">
      SINCRONIZACIÓN
    </div>

    <h3 style="margin:8px 0">
      ${window.WandersIcons.svg("cloud")}Wanders Cloud
    </h3>

    <p style="font-size:13px;color:#A4C3AD">
      Tu organización, en todos tus dispositivos.
    </p>

    <div style="
      display:flex;
      gap:8px;
      flex-wrap:wrap;
      margin:12px 0;
    ">
      <button id="wcsSave" disabled>
        Guardar en Cloud
      </button>

      <button id="wcsLoad" disabled>
        Restaurar desde Cloud
      </button>
    </div>

    <div id="wcsStatus" style="
      color:#A4C3AD;
      font-size:12px;
    ">
      Comprobando sesión...
    </div>
  `;

  parent.prepend(panel);

  $("wcsSave").onclick = saveGallery;
  $("wcsLoad").onclick = loadGallery;
}

// ==========================================
// ESPERAR SMART GALLERY
// ==========================================

await new Promise((resolve, reject) => {

  const start = Date.now();

  function waitForGallery() {

    if ($("sgStudio")) {

      installInterface();

      if ($("wcsSave") && $("wcsLoad")) {
        resolve();
        return;
      }
    }

    if (Date.now() - start > 10000) {
      reject(new Error(
        "Cloud Sync: Smart Gallery no disponible"
      ));
      return;
    }

    setTimeout(waitForGallery, 100);
  }

  waitForGallery();
});

// ==========================================
// SESIÓN FIREBASE
// ==========================================

onAuthStateChanged(auth, async user => {

  const version = ++sessionVersion;

  activeUid = user?.uid || null;

  revision = 0;
  busy = false;
  canSave = false;
  hasBackup = false;

  updateButtons();

  if (!user) {

    status("Inicia sesión para utilizar Wanders Cloud.");
    return;
  }

  const uid = user.uid;

  busy = true;
  updateButtons();

  status("Conectando con Firestore...");

  try {

    const snapshot =
      await getDocFromServer(galleryRef(uid));

    if (!validSession(uid, version)) return;

    hasBackup = snapshot.exists();

    revision = hasBackup
      ? snapshot.data().revision || 0
      : 0;

    if (hasBackup) {

      canSave = sameGallery(
        readGallery(),
        snapshot.data().gallery
      );

      status(
        canSave
          ? "✓ Wanders Cloud conectado."
          : "Existe una copia Cloud. Restáurala antes de guardar."
      );

    } else {

      canSave = true;

      status(
        "✓ Cloud conectado. Guarda tu primera copia."
      );
    }

  } catch (error) {

    if (validSession(uid, version)) {
      status("Error de conexión: " + error.message);
    }

    console.error("Wanders Cloud:", error);

  } finally {

    if (validSession(uid, version)) {
      busy = false;
      updateButtons();
    }
  }

});

console.log(
  "Wanders Cloud 3.6.2 — Live Restore Ready ☁"
);
