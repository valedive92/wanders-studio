/* WANDERS STUDIO · Cargador de Wanders AI
   Wanders AI (y el SDK de Gemini) pesan bastante, así que no se descargan
   al abrir la app: solo cuando entras a Wanders AI o usas un botón de IA.
   Este archivo es pequeño: crea los accesos y arranca lo demás al usarlos. */

(() => {
  "use strict";

  const SOURCE = "./wanders-ai.js?v=3002";
  const LABEL = "✦ Crear caption con IA";

  let loading = null;

  function load() {
    if (!loading) {
      loading = import(SOURCE).catch(error => {
        loading = null;
        throw new Error(
          "No se pudo cargar Wanders AI. Revisa tu conexión e intenta de nuevo."
        );
      });
    }

    return loading;
  }

  function fail(error) {
    if (typeof window.wandersToast === "function") {
      window.wandersToast(error.message);
    } else {
      console.error(error);
    }
  }

  // --- Funciones que usan otras partes de la app (se completan al cargar) ---

  const identifyStub = async (...args) => {
    await load();

    if (window.wandersIdentifySpecies === identifyStub) {
      throw new Error("Wanders AI no está disponible.");
    }

    return window.wandersIdentifySpecies(...args);
  };

  const openCreatorStub = async (...args) => {
    await load();

    if (window.wandersOpenCreatorAI === openCreatorStub) {
      throw new Error("Wanders AI no está disponible.");
    }

    return window.wandersOpenCreatorAI(...args);
  };

  const openIdentifyStub = async (...args) => {
    await load();

    if (window.wandersOpenIdentifyAI === openIdentifyStub) {
      throw new Error("Wanders AI no está disponible.");
    }

    return window.wandersOpenIdentifyAI(...args);
  };

  const saveStub = () => {
    throw new Error("Wanders AI todavía no está listo. Identifica la especie primero.");
  };

  window.wandersIdentifySpecies = identifyStub;
  window.wandersOpenCreatorAI = openCreatorStub;
  window.wandersOpenIdentifyAI = openIdentifyStub;
  window.wandersSaveMarineResult = saveStub;

  async function sendToCreator(source, button) {
    const label = button.textContent;

    button.disabled = true;
    button.textContent = "Preparando contenido…";

    try {
      await load();
      await window.wandersSendToCreator(source);
    } catch (error) {
      fail(error);
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  }

  // --- Acceso desde Inicio ---

  function installLaunch() {
    const home = document.getElementById("home");

    if (!home || document.getElementById("waiLaunch")) return;

    const button = document.createElement("button");

    button.id = "waiLaunch";
    button.textContent = "✦ Wanders AI — Ocean Intelligence";
    home.appendChild(button);

    button.onclick = async () => {
      button.disabled = true;

      try {
        await load();
        openSection("wandersAI");
      } catch (error) {
        fail(error);
      } finally {
        button.disabled = false;
      }
    };
  }

  // --- Botones "Crear caption con IA" en Foto y Video ---

  function makeButton(id, source) {
    const button = document.createElement("button");

    button.id = id;
    button.type = "button";
    button.className = "wc18Button";
    button.textContent = LABEL;
    button.onclick = () => sendToCreator(source, button);

    return button;
  }

  function installWorkspaceButtons() {
    const editor = document.getElementById("editorWorkspace");
    const sidebar = editor && editor.querySelector(".editor-sidebar");

    if (sidebar && !document.getElementById("wc18PhotoCreator")) {
      sidebar.appendChild(makeButton("wc18PhotoCreator", "editor"));
    }

    const video = document.getElementById("videoWorkspace");

    if (video && !document.getElementById("wc18VideoCreator")) {
      video.appendChild(makeButton("wc18VideoCreator", "video"));
    }
  }

  // --- Botones en cada foto y video de Galería ---

  const GALLERY_STYLE =
    "background:#A4C3AD;color:#183B40;border:1px solid #648C76;" +
    "border-radius:12px;padding:10px 12px;margin:6px 0;" +
    "font-family:inherit;font-size:12px;font-weight:600;" +
    "cursor:pointer;width:100%;";

  function galleryButton(card, className, label, busyLabel, action) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.style.cssText = GALLERY_STYLE;

    button.onclick = async event => {
      event.preventDefault();
      event.stopPropagation();

      if (button.disabled) return;

      button.disabled = true;
      button.textContent = busyLabel;

      try {
        await action();
      } catch (error) {
        fail(error);
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    };

    card.appendChild(button);
  }

  // Abre el video en Video y lleva al panel de identificar fotograma.
  async function identifyInVideo(card) {
    if (typeof openDriveVideo !== "function") {
      throw new Error("Video no está disponible.");
    }

    await openDriveVideo(card.dataset.fileId);

    const panel = document.getElementById("oceanVideoID");

    if (panel) panel.scrollIntoView({behavior: "smooth", block: "center"});

    if (typeof window.wandersToast === "function") {
      window.wandersToast(
        "Pausa el video donde se vea el animal y toca Identificar fotograma."
      );
    }
  }

  function installGalleryButtons() {
    const gallery = document.getElementById("mediaGallery");

    if (!gallery) return;

    function refresh() {
      gallery.querySelectorAll("[data-file-id]").forEach(card => {
        const type = card.dataset.type || "";
        const name = card.dataset.name || "";

        if (/\.(thm|lrv)$/i.test(name)) return;

        if (type.startsWith("image")) {
          if (!card.querySelector(".wandersIdentifyDirect")) {
            galleryButton(
              card, "wandersIdentifyDirect",
              "🐠 ¿Qué animal es?", "Preparando foto…",
              () => window.wandersOpenIdentifyAI(card.dataset.fileId, card.dataset.name)
            );
          }

          if (!card.querySelector(".wandersCreatorDirect")) {
            galleryButton(
              card, "wandersCreatorDirect",
              LABEL, "Preparando foto…",
              () => window.wandersOpenCreatorAI(card.dataset.fileId, card.dataset.name)
            );
          }
        } else if (type.startsWith("video")) {
          if (!card.querySelector(".wandersIdentifyVideo")) {
            galleryButton(
              card, "wandersIdentifyVideo",
              "🐠 ¿Qué animal es?", "Abriendo video…",
              () => identifyInVideo(card)
            );
          }
        }
      });
    }

    refresh();
    new MutationObserver(refresh).observe(gallery, {childList: true});
  }

  function installStyle() {
    const style = document.createElement("style");

    style.textContent = `
      #waiLaunch {
        background: #A4C3AD;
        color: #183B40;
        border: 1px solid #648C76;
        border-radius: 16px;
        padding: 16px;
        width: 100%;
        margin: 16px 0;
        font-family: inherit;
        font-weight: 600;
        cursor: pointer;
      }
      .wc18Button {
        background: #A4C3AD !important;
        color: #183B40 !important;
        border: 1px solid #648C76 !important;
        border-radius: 12px;
        padding: 12px;
        margin: 8px 0;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        width: 100%;
      }
      .wc18Button:disabled { opacity: .5; }
    `;
    document.head.appendChild(style);
  }

  function start() {
    installStyle();
    installLaunch();
    installWorkspaceButtons();
    installGalleryButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
