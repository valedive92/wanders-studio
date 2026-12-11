
// ==========================================
// WANDERS STUDIO 3.5
// CLOUD CONNECT
// ==========================================

import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// CONFIGURACION FIREBASE

const firebaseConfig = {
  apiKey: "AIzaSyAkPV88VSrHZRswR2LZRaLO5-EPZbuTkqQ",
  authDomain: "wanders-by-vale.firebaseapp.com",
  projectId: "wanders-by-vale",
  storageBucket: "wanders-by-vale.firebasestorage.app",
  messagingSenderId: "540745541619",
  appId: "1:540745541619:web:2de3bace96110ed8111486"
};

import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  getToken
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js";

const app = initializeApp(firebaseConfig);

// WANDERS APP CHECK 3.5.1

const appCheck = initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(
    "6LfmnzouAAAAADrzeBsSQZG_UYUitw6f04RzFKXn"
  ),
  isTokenAutoRefreshEnabled: true
});

getToken(appCheck, false)
  .then(() => {
    console.log("Wanders App Check — Ready");
  })
  .catch(error => {
    console.error("Wanders App Check:", error);
  });

const auth = getAuth(app);
const provider = new GoogleAuthProvider();

provider.setCustomParameters({
  prompt: "select_account"
});

let currentUser = null;
let persistenceReady = false;

// ==========================================
// ESTILOS
// ==========================================

function installStyles() {

  const style = document.createElement("style");

  style.textContent = `

    #wcAccountButton {
      position: fixed;
      top: 15px;
      right: 18px;
      z-index: 9000;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: #183B40;
      color: #A4C3AD;
      border: 1px solid #A4C3AD;
      cursor: pointer;
      font-size: 18px;
      font-weight: 600;
      overflow: hidden;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    #wcAccountButton img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    #wcOverlay {
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: rgba(16,29,32,.75);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      box-sizing: border-box;
    }

    #wcOverlay[hidden] {
      display: none !important;
    }

    #wcPanel {
      width: 100%;
      max-width: 420px;
      max-height: 90vh;
      overflow: auto;
      background: #183B40;
      color: #F4F3EE;
      border: 1px solid #648C76;
      border-radius: 24px;
      padding: 26px;
      box-sizing: border-box;
      font-family: inherit;
      box-shadow: 0 20px 80px rgba(16,29,32,.4);
    }

    #wcPanel h2 {
      margin: 10px 0;
      font-size: 27px;
      color: #F4F3EE;
    }

    #wcPanel p {
      font-size: 13px;
      color: #A4C3AD;
      line-height: 1.6;
    }

    .wcEyebrow {
      color: #A4C3AD;
      font-size: 10px;
      letter-spacing: 2px;
      font-weight: 600;
    }

    #wcClose {
      float: right;
      border: 0;
      background: transparent;
      color: #F4F3EE;
      font-size: 23px;
      cursor: pointer;
    }

    #wcPanel .wcButton {
      width: 100%;
      border-radius: 12px;
      padding: 14px;
      margin-top: 12px;
      cursor: pointer;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      border: 1px solid #648C76;
      background: #183B40;
      color: #F4F3EE;
    }

    #wcPanel .wcPrimary {
      background: #A4C3AD;
      color: #101D20;
    }

    #wcPanel button:disabled {
      opacity: .5;
      cursor: wait;
    }

    #wcAvatar {
      width: 78px;
      height: 78px;
      border-radius: 50%;
      object-fit: cover;
      margin: 15px auto;
      display: block;
      border: 2px solid #A4C3AD;
    }

    #wcPanel [hidden] {
      display: none !important;
    }

    .wcInfo {
      padding: 14px;
      border: 1px solid #648C76;
      border-radius: 12px;
      margin: 12px 0;
      background: #101D20;
    }

    .wcInfo span {
      display: block;
      font-size: 11px;
      color: #A4C3AD;
      margin-bottom: 6px;
    }

    .wcInfo strong {
      color: #A4C3AD;
      font-size: 13px;
      overflow-wrap: anywhere;
    }

    #wcStatus {
      color: #A4C3AD;
      font-size: 12px;
      margin-top: 15px;
      overflow-wrap: anywhere;
    }

  `;

  document.head.appendChild(style);

}

// ==========================================
// INTERFAZ DE USUARIO
// ==========================================

function installInterface() {

  const button = document.createElement("button");

  button.id = "wcAccountButton";
  button.type = "button";
  button.textContent = "V";
  button.title = "Mi cuenta Wanders";
  button.setAttribute("aria-label", "Mi cuenta Wanders");

  document.body.appendChild(button);

  const overlay = document.createElement("div");

  overlay.id = "wcOverlay";
  overlay.hidden = true;

  overlay.innerHTML = `

    <section id="wcPanel">

      <button id="wcClose" type="button">×</button>

      <div class="wcEyebrow">
        TU CUENTA
      </div>

      <h2>Cloud Connect</h2>

      <p>
        Tu espacio creativo, conectado contigo.
      </p>

      <div id="wcGuest">

        <div class="wcInfo">

          <span>Estado de tu cuenta</span>

          <strong>Sin iniciar sesión</strong>

        </div>

        <button id="wcLogin"
          type="button"
          class="wcButton wcPrimary"
          disabled>

          Iniciar sesión con Google

        </button>

        <p>
          Accede a tu cuenta personal de Wanders Studio.
        </p>

      </div>

      <div id="wcUser" hidden>

        <img id="wcAvatar" alt="Foto de perfil" hidden>

        <h2 id="wcName"></h2>

        <p id="wcEmail"></p>

        <div class="wcInfo">

          <span>Cuenta Wanders Studio</span>

          <strong>✓ Sesión activa</strong>

        </div>

        <div class="wcInfo">

          <span>Google Drive</span>

          <strong>
            Conexión independiente desde Galería
          </strong>

        </div>

        <button id="wcContinue"
          type="button"
          class="wcButton wcPrimary">

          Continuar al Studio

        </button>

        <button id="wcLogout"
          type="button"
          class="wcButton">

          Cerrar sesión de Wanders

        </button>

      </div>

      <div id="wcStatus">
        Preparando conexión...
      </div>

    </section>

  `;

  document.body.appendChild(overlay);

  button.onclick = openAccount;

  document.getElementById("wcClose").onclick =
    closeAccount;

  document.getElementById("wcContinue").onclick =
    closeAccount;

  document.getElementById("wcLogin").onclick =
    loginGoogle;

  document.getElementById("wcLogout").onclick =
    logoutGoogle;

  overlay.addEventListener("click", event => {

    if (event.target === overlay) {

      closeAccount();

    }

  });

  document.addEventListener("keydown", event => {

    if (event.key === "Escape") {

      closeAccount();

    }

  });

}

// ==========================================
// CONTROLES
// ==========================================

function openAccount() {

  document.getElementById("wcOverlay").hidden = false;

}

function closeAccount() {

  document.getElementById("wcOverlay").hidden = true;

}

function status(message) {

  const element = document.getElementById("wcStatus");

  if (element) {

    element.textContent = message;

  }

}

// ==========================================
// INICIAR SESION
// ==========================================

async function loginGoogle() {

  if (!persistenceReady) return;

  const button = document.getElementById("wcLogin");

  button.disabled = true;

  status("Conectando con Google...");

  try {

    await signInWithPopup(auth, provider);

    status("✓ Sesión iniciada correctamente.");

  } catch (error) {

    console.error("Cloud Connect:", error);

    const messages = {

      "auth/popup-closed-by-user":
        "Se cerró la ventana de Google.",

      "auth/popup-blocked":
        "Permite las ventanas emergentes del navegador.",

      "auth/unauthorized-domain":
        "El dominio no está autorizado en Firebase.",

      "auth/network-request-failed":
        "Comprueba tu conexión a internet.",

      "auth/operation-not-allowed":
        "Activa Google en Firebase Authentication."

    };

    status(messages[error.code] ||
      "Error: " + error.message);

  } finally {

    button.disabled = false;

  }

}

// ==========================================
// CERRAR SESION
// ==========================================

async function logoutGoogle() {

  try {

    await signOut(auth);

    status(
      "Sesión Wanders cerrada. " +
      "Para desconectar Drive, utiliza Galería."
    );

  } catch (error) {

    status("Error al cerrar sesión: " + error.message);

  }

}

// ==========================================
// ACTUALIZAR PERFIL
// ==========================================

function updateAccount(user) {

  currentUser = user;

  const guest = document.getElementById("wcGuest");

  const profile = document.getElementById("wcUser");

  const button = document.getElementById("wcAccountButton");

  const avatar = document.getElementById("wcAvatar");

  guest.hidden = !!user;
  profile.hidden = !user;

  button.replaceChildren();

  if (user) {

    document.getElementById("wcName").textContent =
      user.displayName || "Mi cuenta";

    document.getElementById("wcEmail").textContent =
      user.email || "";

    if (user.photoURL) {

      avatar.src = user.photoURL;
      avatar.hidden = false;

      const image = document.createElement("img");

      image.src = user.photoURL;
      image.alt = "Mi cuenta";

      image.onerror = () => {

        button.textContent =
          (user.displayName || "W")[0].toUpperCase();

      };

      button.appendChild(image);

    } else {

      avatar.hidden = true;

      button.textContent =
        (user.displayName || "W")[0].toUpperCase();

    }

    status("✓ Sesión de Wanders activa.");

  } else {

    avatar.hidden = true;
    avatar.removeAttribute("src");

    document.getElementById("wcName").textContent = "";
    document.getElementById("wcEmail").textContent = "";

    button.textContent = "V";

    status("Inicia sesión para conectar tu cuenta.");

  }

  window.dispatchEvent(

    new CustomEvent("wanders:auth-changed", {

      detail: {

        uid: user ? user.uid : null,
        signedIn: !!user

      }

    })

  );

}

// ==========================================
// INTEGRACION PARA FUTUROS MODULOS
// ==========================================

window.WandersCloud = {

  getUser() {

    return currentUser;

  },

  getUserId() {

    return currentUser ? currentUser.uid : null;

  },

  async getIdToken() {

    return currentUser
      ? currentUser.getIdToken()
      : null;

  },

  openAccount,

  login: loginGoogle,

  logout: logoutGoogle

};

// ==========================================
// INICIALIZAR CLOUD CONNECT
// ==========================================

async function init() {

  if (document.getElementById("wcOverlay")) return;

  installStyles();

  installInterface();

  try {

    await setPersistence(
      auth,
      browserLocalPersistence
    );

    persistenceReady = true;

    onAuthStateChanged(auth, user => {

      updateAccount(user);

      document.getElementById("wcLogin").disabled = false;

    }, error => {

      status("Error de sesión: " + error.message);

    });

    console.log(
      "Wanders Cloud Connect 3.5 — Ready"
    );

  } catch (error) {

    console.error("Cloud Connect:", error);

    status("Error de configuración: " + error.message);

  }

}

if (document.readyState === "loading") {

  document.addEventListener("DOMContentLoaded", init);

} else {

  init();

}
