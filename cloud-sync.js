
// ==========================================
// WANDERS STUDIO 3.6
// WANDERS CLOUD - FIRESTORE
// ==========================================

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

const $ = id => document.getElementById(id);

function status(message) {
  const element = $("wcsStatus");

  if (element) {
    element.textContent = message;
  }
}

function readGallery() {
  const saved = JSON.parse(
    localStorage.getItem(STORAGE) || "{}"
  );

  return {
    albums: saved.albums || [],
    favorites: saved.favorites || [],
    tags: saved.tags || {}
  };
}

function galleryRef(uid) {
  return doc(
    db,
    "users",
    uid,
    "studio",
    "gallery"
  );
}

function validSession(uid) {
  return auth.currentUser?.uid === uid;
}

async function saveGallery() {

  const user = auth.currentUser;

  if (!user || busy) return;

  const uid = user.uid;

  if (uid !== activeUid) return;

  if (!confirm(
    "¿Guardar la organización de esta galería " +
    "en la cuenta " + user.email + "?"
  )) return;

  busy = true;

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

      if (!validSession(uid)) {
        throw new Error("La sesión cambió.");
      }

      if (remoteRevision !== expectedRevision) {
        throw new Error(
          "Hay cambios en otro dispositivo. " +
          "Revisa la copia de la nube antes de guardar."
        );
      }

      transaction.set(ref, {
        gallery,
        revision: remoteRevision + 1,
        updatedAt: serverTimestamp(),
        version: "3.6"
      });

    });

    if (!validSession(uid)) return;

    revision++;

    status("✓ Galería guardada en Wanders Cloud.");

  } catch (error) {

    console.error("Wanders Cloud:", error);

    if (validSession(uid)) {
      status("Error: " + error.message);
    }

  } finally {
    busy = false;
  }
}

async function loadGallery() {

  const user = auth.currentUser;

  if (!user || busy) return;

  const uid = user.uid;

  busy = true;

  status("Consultando Wanders Cloud...");

  try {

    const snapshot =
      await getDocFromServer(galleryRef(uid));

    if (!validSession(uid)) return;

    if (!snapshot.exists()) {

      revision = 0;

      status("Todavía no existe una copia en la nube.");

      return;
    }

    const remote = snapshot.data();

    if (!remote.gallery) {
      throw new Error("Copia no válida.");
    }

    if (!confirm(
      "¿Restaurar tus álbumes y favoritos de la nube? " +
      "Se conservará una copia local de seguridad."
    )) return;

    localStorage.setItem(
      "wanders-gallery-backup-" + uid,
      JSON.stringify(readGallery())
    );

    localStorage.setItem(
      STORAGE,
      JSON.stringify(remote.gallery)
    );

    revision = remote.revision || 0;

    location.reload();

  } catch (error) {

    console.error("Wanders Cloud:", error);

    if (validSession(uid)) {
      status("Error: " + error.message);
    }

  } finally {
    busy = false;
  }
}

function installInterface() {

  if ($("wcsPanel")) return;

  const parent = $("sgStudio");

  if (!parent) return;

  const panel = document.createElement("section");

  panel.id = "wcsPanel";

  panel.style.cssText = `
    margin: 18px 0;
    padding: 18px;
    background: #102f40;
    border: 1px solid #315566;
    border-radius: 16px;
  `;

  panel.innerHTML = `
    <div style="
      color:#62dad5;
      font-size:10px;
      letter-spacing:2px;
    ">
      WANDERS STUDIO 3.6
    </div>

    <h3 style="margin:8px 0">
      ☁ Wanders Cloud
    </h3>

    <p style="font-size:13px;color:#91b0bf">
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
      color:#62dad5;
      font-size:12px;
    ">
      Comprobando sesión...
    </div>
  `;

  parent.prepend(panel);

  $("wcsSave").onclick = saveGallery;
  $("wcsLoad").onclick = loadGallery;
}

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
      reject(new Error("Cloud Sync: Smart Gallery no disponible"));
      return;
    }

    setTimeout(waitForGallery, 100);
  }

  waitForGallery();
});

onAuthStateChanged(auth, async user => {

  activeUid = user?.uid || null;
  revision = 0;

  $("wcsSave").disabled = true;
  $("wcsLoad").disabled = true;

  if (!user) {
    status("Inicia sesión para utilizar Wanders Cloud.");
    return;
  }

  const uid = user.uid;

  status("Conectando con Firestore...");

  try {

    const snapshot =
      await getDocFromServer(galleryRef(uid));

    if (!validSession(uid)) return;

    revision = snapshot.exists()
      ? snapshot.data().revision || 0
      : 0;

    $("wcsLoad").disabled = !snapshot.exists();

    // Si ya existe una copia, restaurarla primero
    // evita sobrescribir datos por accidente.

    $("wcsSave").disabled = snapshot.exists();

    if (snapshot.exists()) {

      const sameGallery =
        JSON.stringify(readGallery()) ===
        JSON.stringify(snapshot.data().gallery);

      $("wcsSave").disabled = !sameGallery;

      status(
        sameGallery
          ? "✓ Wanders Cloud conectado."
          : "Existe una copia Cloud. Restáurala antes de guardar."
      );

    } else {

      status("✓ Cloud conectado. Guarda tu primera copia.");

    }

  } catch (error) {

    if (validSession(uid)) {
      status("Error de conexión: " + error.message);
    }

    console.error("Wanders Cloud:", error);
  }

});

console.log("Wanders Cloud 3.6 — Ready");
