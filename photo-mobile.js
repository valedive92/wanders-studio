
/* WANDERS STUDIO 5.3
   MOBILE PHOTO WORKSPACE */

(function () {

  const css = `
    @media (max-width: 767px) {

      #editor.active #editorWorkspace:not([hidden]) {
        position: fixed !important;
        top: env(safe-area-inset-top, 0px) !important;
        bottom: calc(85px + env(safe-area-inset-bottom, 0px)) !important;
        left: 0 !important;
        right: 0 !important;
        width: 100% !important;
        height: auto !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 10px !important;
        box-sizing: border-box !important;
        display: flex !important;
        flex-direction: column !important;
        gap: 10px !important;
        overflow: hidden !important;
        background: #F4F3EE !important;
        z-index: 40;
      }

      #editorWorkspace .editor-preview {
        position: relative !important;
        top: auto !important;
        flex: 0 0 43% !important;
        width: 100% !important;
        min-height: 0 !important;
        height: auto !important;
        margin: 0 !important;
        padding: 5px !important;
        box-sizing: border-box !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        overflow: hidden !important;
        background: #101D20 !important;
        border-radius: 16px !important;
      }

      #editorWorkspace #oceanCompare {
        position: relative !important;
        flex: none !important;
        width: var(--mobile-photo-width, 100%) !important;
        height: var(--mobile-photo-height, 100%) !important;
        max-width: 100% !important;
        max-height: 100% !important;
        margin: 0 !important;
        overflow: hidden !important;
      }

      #editorWorkspace #photoCanvas,
      #editorWorkspace #originalCanvas {
        width: 100% !important;
        height: 100% !important;
        object-fit: contain !important;
      }

      #editorWorkspace .editor-sidebar {
        position: relative !important;
        top: auto !important;
        flex: 1 1 0 !important;
        min-height: 0 !important;
        width: 100% !important;
        max-width: none !important;
        height: auto !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 12px !important;
        box-sizing: border-box !important;
        overflow-y: auto !important;
        overflow-x: hidden !important;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        background: #F4F3EE !important;
        border-radius: 16px !important;
      }

      #editorWorkspace .editor-sidebar h3 {
        margin: 12px 0 !important;
        font-size: 17px !important;
      }

      #editorWorkspace .editor-sidebar button {
        min-height: 38px !important;
        font-size: 12px !important;
        padding: 8px 10px !important;
      }

      #editorWorkspace .editor-sidebar label {
        margin-bottom: 8px !important;
        font-size: 13px !important;
      }

      #editorWorkspace .presets {
        gap: 6px !important;
      }

      #editorWorkspace .adjustments {
        gap: 8px !important;
      }

      #mobilePhotoToolbar {
        display: flex !important;
        flex: 0 0 auto !important;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 4px 0;
      }

      #mobilePhotoToolbar button {
        border: 1px solid #A4C3AD;
        border-radius: 12px;
        background: #F4F3EE;
        color: #183B40;
        padding: 9px 12px;
        font: inherit;
        font-size: 12px;
      }

      #mobilePhotoToolbar strong {
        color: #183B40;
        font-size: 14px;
      }

      #mobilePhotoToolbar .mobile-export {
        background: #183B40;
        color: #F4F3EE;
      }

      body:has(#editor.active #editorWorkspace:not([hidden]))
      .bottom-nav {
        z-index: 60 !important;
      }

      body:has(#editor.active #editorWorkspace:not([hidden])) {
        overflow: hidden !important;
      }

      #compareDivider span {
        font-size: 0 !important;
      }

      #compareDivider span::after {
        content: "\\2194\\FE0E";
        font-size: 20px;
        color: #183B40;
      }

    }

    @media (min-width: 768px) {
      #mobilePhotoToolbar {
        display: none !important;
      }
    }
  `;

  function init() {

    const workspace =
      document.getElementById("editorWorkspace");

    const preview =
      workspace?.querySelector(".editor-preview");

    const compare =
      document.getElementById("oceanCompare");

    const canvas =
      document.getElementById("photoCanvas");

    if (!workspace || !preview || !compare || !canvas) {
      return;
    }

    const style = document.createElement("style");
    style.id = "wandersMobilePhoto53";
    style.textContent = css;
    document.head.appendChild(style);

    if (!document.getElementById("mobilePhotoToolbar")) {

      const toolbar = document.createElement("div");
      toolbar.id = "mobilePhotoToolbar";

      toolbar.innerHTML = `
        <button id="mobileChangePhoto">
          Cambiar foto
        </button>
        <strong>Magic Edit</strong>
        <button class="mobile-export"
          id="mobileExportPhoto">
          Exportar
        </button>
      `;

      workspace.prepend(toolbar);

      document.getElementById("mobileChangePhoto")
        .addEventListener("click", () => {
          document.getElementById("photoInput").click();
        });

      document.getElementById("mobileExportPhoto")
        .addEventListener("click", () => {
          exportPhoto();
        });

    }

    function fitPhoto() {

      if (!window.matchMedia(
        "(max-width: 767px)"
      ).matches) return;

      const availableWidth = preview.clientWidth - 10;
      const availableHeight = preview.clientHeight - 10;

      if (
        availableWidth <= 0 ||
        availableHeight <= 0 ||
        !canvas.width ||
        !canvas.height
      ) return;

      const scale = Math.min(
        availableWidth / canvas.width,
        availableHeight / canvas.height
      );

      compare.style.setProperty(
        "--mobile-photo-width",
        Math.floor(canvas.width * scale) + "px"
      );

      compare.style.setProperty(
        "--mobile-photo-height",
        Math.floor(canvas.height * scale) + "px"
      );

    }

    const observer = new ResizeObserver(fitPhoto);
    observer.observe(preview);

    const canvasObserver = new MutationObserver(fitPhoto);

    canvasObserver.observe(canvas, {
      attributes: true,
      attributeFilter: ["width", "height"]
    });

    window.addEventListener("resize", fitPhoto);

    fitPhoto();

    console.log(
      "Wanders Mobile Photo 5.3 - Ready"
    );

  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();

/* WANDERS MOBILE PHOTO 5.4
   SCROLL PANEL FIX */

(function () {

  function fixMobileLayout() {

    const workspace =
      document.getElementById("editorWorkspace");

    if (!workspace) return;

    const preview =
      workspace.querySelector(".editor-preview");

    const sidebar =
      workspace.querySelector(".editor-sidebar");

    const toolbar =
      document.getElementById("mobilePhotoToolbar");

    if (!preview || !sidebar || !toolbar) return;

    if (!document.getElementById("mobilePhotoFix54")) {

      const style = document.createElement("style");

      style.id = "mobilePhotoFix54";

      style.textContent = `
        @media (max-width: 767px) {

          #editorWorkspace #mobilePhotoToolbar {
            order: 0 !important;
            flex-shrink: 0 !important;
          }

          #editorWorkspace .editor-preview {
            order: 1 !important;
            flex: 0 0 40% !important;
            min-height: 0 !important;
          }

          #editorWorkspace .editor-sidebar {
            order: 2 !important;
            flex: 1 1 0 !important;
            min-height: 0 !important;
            overflow-y: auto !important;
            display: block !important;
          }

          #editorWorkspace .editor-sidebar > * {
            position: relative !important;
            top: auto !important;
            bottom: auto !important;
            flex-shrink: 0 !important;
          }

        }
      `;

      document.head.appendChild(style);

    }

    function organize() {

      if (!window.matchMedia(
        "(max-width: 767px)"
      ).matches) return;

      const extras = Array.from(workspace.children)
        .filter(el =>
          el !== preview &&
          el !== sidebar &&
          el !== toolbar &&
          el.tagName !== "SCRIPT" &&
          el.tagName !== "STYLE"
        );

      extras.reverse().forEach(el => {
        sidebar.prepend(el);
      });

    }

    organize();

    const observer = new MutationObserver(organize);

    observer.observe(workspace, {
      childList: true
    });

    window.addEventListener("resize", organize);

    console.log("Wanders Mobile Photo 5.4 Ready");

  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      fixMobileLayout
    );

  } else {

    fixMobileLayout();

  }

})();

