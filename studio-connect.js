
// WANDERS STUDIO 8.0
// Connected Studio

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  let importing = false;

  function status(message) {
    const el = $("sgStatus");
    if (el) el.textContent = message;
  }

  function cards() {
    return Array.from(
      $("mediaGallery")?.children || []
    ).filter(card => card.dataset.fileId);
  }

  function selectedVideos() {
    return cards().filter(card =>
      card.dataset.type === "video" &&
      card.querySelector(".sg-select.active")
    );
  }

  function fileName(card, blob) {
    let name =
      card.querySelector("img")?.alt ||
      card.dataset.name ||
      "Wanders-video";

    if (!/\.[a-z0-9]+$/i.test(name)) {
      name += blob.type === "video/quicktime"
        ? ".mov" : ".mp4";
    }

    return name;
  }

  function updateButtons() {
    document.querySelectorAll(
      ".wc8-reel-button"
    ).forEach(button => {
      button.disabled = importing;
    });

    const prepare = $("sgPrepareReel");

    if (prepare) {
      prepare.disabled = importing;
    }
  }

  async function sendToReels(items) {
    if (importing) return;

    const unique = Array.from(
      new Map(items.map(card => [
        card.dataset.fileId, card
      ])).values()
    );

    if (!unique.length) {
      status("Selecciona al menos un video.");
      return;
    }

    const input = $("wrInput");

    if (!input || typeof input.onchange !== "function") {
      status("Reel Studio no está disponible.");
      return;
    }

    if (input.disabled) {
      status("Reel Studio está procesando otro proyecto.");
      return;
    }

    if (typeof getDriveBlob !== "function" ||
        typeof driveToken === "undefined" ||
        !driveToken) {
      status("Primero conecta Google Drive.");
      return;
    }

    const sessionToken = driveToken;

    importing = true;
    updateButtons();

    const files = [];
    let totalBytes = 0;

    // Limite conservador para equipos con poca RAM.
    const MAX_BYTES = 250 * 1024 * 1024;

    try {
      for (let i = 0; i < unique.length; i++) {
        if (driveToken !== sessionToken) {
          throw new Error("La sesión de Drive cambió.");
        }

        status(
          `Preparando video ${i + 1} de ${unique.length}…`
        );

        const card = unique[i];

        const blob = await getDriveBlob(
          card.dataset.fileId
        );

        if (driveToken !== sessionToken) {
          throw new Error("La sesión de Drive cambió.");
        }

        totalBytes += blob.size;

        if (totalBytes > MAX_BYTES) {
          throw new Error(
            "Selecciona menos videos por importación."
          );
        }

        files.push(new File(
          [blob],
          fileName(card, blob),
          {
            type: blob.type || "video/mp4"
          }
        ));
      }

      if (input.disabled) {
        throw new Error(
          "Reel Studio está ocupado. Intenta nuevamente."
        );
      }

      if (driveToken !== sessionToken) {
        throw new Error("La sesión de Drive cambió.");
      }

      const transfer = new DataTransfer();

      files.forEach(file => {
        transfer.items.add(file);
      });

      input.files = transfer.files;

      openSection("reels");

      status("Enviando videos a Reel Studio…");

      // Utiliza el importador existente de Reel Studio.
      await input.onchange({ target: input });

      status(
        "Importación finalizada. Revisa tu línea de tiempo."
      );

    } catch (error) {
      console.error("Connected Studio:", error);

      status(error.message);

      alert(
        "No se pudo completar la importación: " +
        error.message
      );

    } finally {
      input.value = "";
      importing = false;
      updateButtons();
    }
  }

  function decorate() {
    const prepare = $("sgPrepareReel");

    if (prepare && !prepare.dataset.wc8) {
      prepare.dataset.wc8 = "true";

      prepare.textContent = "Crear reel";

      prepare.onclick = () => {
        sendToReels(selectedVideos());
      };
    }

    cards().forEach(card => {
      if (card.dataset.type !== "video") return;

      const tools = card.querySelector(
        ".sg-card-tools"
      );

      if (!tools) return;

      if (tools.querySelector(
        ".wc8-reel-button"
      )) return;

      const button = document.createElement(
        "button"
      );

      button.type = "button";

      button.className = "wc8-reel-button";

      button.textContent = "▷ Crear reel";

      button.disabled = importing;

      button.onclick = event => {
        event.stopPropagation();
        sendToReels([card]);
      };

      tools.appendChild(button);
    });
  }

  function installStyles() {
    const style = document.createElement("style");

    style.id = "wc8Styles";

    style.textContent = `
      #sgPrepareReel,
      .sg-card-tools .wc8-reel-button {
        background: #A4C3AD !important;
        color: #183B40 !important;
        border: 1px solid #648C76 !important;
        border-radius: 10px;
        font-weight: 600;
        font-family: inherit;
        cursor: pointer;
      }

      #sgPrepareReel:hover,
      .sg-card-tools .wc8-reel-button:hover {
        background: #648C76 !important;
        color: #FFFFFF !important;
      }

      #sgPrepareReel:disabled,
      .wc8-reel-button:disabled {
        opacity: .5;
        cursor: wait;
      }

      #sgStatus {
        color: #183B40 !important;
        font-weight: 500;
      }

      #sgStudio .sg-stat {
        background: #F4F3EE !important;
        border-color: #A4C3AD !important;
      }

      #sgStudio .sg-stat strong {
        color: #183B40 !important;
      }

      #sgStudio .sg-stat small {
        color: #183B40 !important;
      }

      #sgStudio .sg-album {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border-color: #A4C3AD !important;
      }

      #sgStudio .sg-album.active {
        border-color: #648C76 !important;
      }

      #sgStudio .sg-album-info small {
        color: #183B40 !important;
      }

      #sgStudio .sg-album-cover {
        background: #A4C3AD !important;
      }

      #sgStudio .sg-primary {
        background: #648C76 !important;
        color: white !important;
      }

      #sgSearch,
      #sgFolder {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border-color: #A4C3AD !important;
      }

      #sgSelection {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border-color: #648C76 !important;
      }

      #sgStudio .sg-filters button.active {
        background: #A4C3AD !important;
        color: #183B40 !important;
        border-color: #648C76 !important;
      }

      .sg-card-tools .sg-select.active {
        background: #A4C3AD !important;
        color: #183B40 !important;
      }

      .sg-selected-card {
        outline-color: #648C76 !important;
      }

      .sg-tag {
        background: #A4C3AD !important;
        color: #183B40 !important;
      }

      #mediaGallery > div {
        background: #F4F3EE !important;
        color: #183B40 !important;
        border: 1px solid #A4C3AD;
        min-width: 0;
        content-visibility: auto;
        contain-intrinsic-size: auto 300px;
      }

      #mediaGallery img {
        object-fit: cover;
      }

      @media(max-width: 700px) {
        .wc8-reel-button {
          min-height: 36px;
        }

        #mediaGallery > div {
          padding: 8px !important;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function init() {
    if (window.wandersConnectedStudio8) return;

    const gallery = $("mediaGallery");

    if (!gallery) return;

    window.wandersConnectedStudio8 = true;

    installStyles();
    decorate();

    let scheduled = false;

    const observer = new MutationObserver(() => {
      if (scheduled) return;

      scheduled = true;

      requestAnimationFrame(() => {
        scheduled = false;
        decorate();
      });
    });

    observer.observe(gallery, {
      childList: true,
      subtree: true
    });

    console.log(
      "Wanders Connected Studio 8.0 — Ready"
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded", init
    );
  } else {
    init();
  }
})();
