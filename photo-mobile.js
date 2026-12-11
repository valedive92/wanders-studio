
// WANDERS STUDIO 5.5
// MOBILE PHOTO WORKSPACE
// Unified mobile layout

(function () {

  "use strict";

  const mobile = window.matchMedia(
    "(max-width: 767px)"
  );

  const css = `

    @media (max-width: 767px) {

      #editor.has-photo > .upload-area {
        display: none;
      }

      #editor.active #editorWorkspace:not([hidden]) {

        position: fixed !important;

        inset: auto !important;
        top: var(--wm-top, 0px) !important;
        left: 0 !important;
        right: 0 !important;

        width: 100% !important;
        height: var(--wm-height, 80dvh) !important;

        min-height: 0 !important;
        max-height: none !important;

        margin: 0 !important;
        padding: 8px !important;

        box-sizing: border-box !important;

        display: grid !important;

        grid-template-columns: minmax(0, 1fr) !important;

        grid-template-rows:
          44px
          minmax(0, 43%)
          minmax(0, 1fr) !important;

        gap: 8px !important;

        overflow: hidden !important;

        background: #F4F3EE !important;

        z-index: 40 !important;

      }

      #editor.active #editorWorkspace
      > #mobilePhotoToolbar {

        grid-row: 1 !important;
        grid-column: 1 !important;

        position: relative !important;
        inset: auto !important;

        display: flex !important;

        align-items: center !important;
        justify-content: space-between !important;

        gap: 6px !important;

        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;

      }

      #mobilePhotoToolbar button {

        border: 1px solid #A4C3AD;
        border-radius: 12px;

        background: #F4F3EE;
        color: #183B40;

        padding: 9px 10px;

        font: inherit;
        font-size: 12px;

      }

      #mobilePhotoToolbar strong {

        font-size: 14px;
        color: #183B40;

      }

      #mobilePhotoToolbar .mobile-export {

        background: #183B40 !important;
        color: #F4F3EE !important;

      }

      #editor.active #editorWorkspace
      > .editor-preview {

        grid-row: 2 !important;
        grid-column: 1 !important;

        position: relative !important;
        inset: auto !important;

        width: 100% !important;
        height: 100% !important;

        min-height: 0 !important;
        max-height: 100% !important;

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

        width: var(--wm-photo-width, 100%) !important;
        height: var(--wm-photo-height, 100%) !important;

        max-width: 100% !important;
        max-height: 100% !important;

        flex: none !important;

        margin: 0 !important;

        overflow: hidden !important;

      }

      #editorWorkspace #photoCanvas,
      #editorWorkspace #originalCanvas {

        width: 100% !important;
        height: 100% !important;

        object-fit: contain !important;

      }

      #editor.active #editorWorkspace
      > #wandersMobileTools {

        grid-row: 3 !important;
        grid-column: 1 !important;

        position: relative !important;
        inset: auto !important;

        display: block !important;

        width: 100% !important;
        height: 100% !important;

        min-height: 0 !important;
        max-height: 100% !important;

        margin: 0 !important;
        padding: 0 0 16px !important;

        box-sizing: border-box !important;

        overflow-y: auto !important;
        overflow-x: hidden !important;

        overscroll-behavior: contain;

        -webkit-overflow-scrolling: touch;

        background: #F4F3EE !important;

        border-radius: 12px !important;

      }

      #wandersMobileTools .editor-sidebar {

        position: relative !important;
        inset: auto !important;

        display: block !important;

        width: 100% !important;
        height: auto !important;

        min-height: 0 !important;
        max-height: none !important;

        max-width: none !important;

        margin: 0 !important;
        padding: 0 !important;

        overflow: visible !important;

      }

      #wandersMobileTools > :not([hidden]),
      #wandersMobileTools
      .editor-sidebar > :not([hidden]) {

        position: relative !important;
        inset: auto !important;

        height: auto !important;

        min-height: 0 !important;
        max-height: none !important;

        flex-shrink: 0 !important;

      }

      #wandersMobileTools h3 {

        font-size: 17px !important;
        margin: 10px 0 !important;

      }

      #wandersMobileTools button {

        min-height: 38px !important;

        font-size: 12px !important;

        padding: 8px 10px !important;

      }

      #wandersMobileTools label {

        font-size: 13px !important;

      }

      #wandersMobileTools input[type="range"] {

        width: 100% !important;
        touch-action: pan-y;

      }

      body.wanders-mobile-editing {

        overflow: hidden !important;

      }

      body.wanders-mobile-editing
      .bottom-nav {

        z-index: 60 !important;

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

    const workspace = document.getElementById(
      "editorWorkspace"
    );

    const editor = document.getElementById(
      "editor"
    );

    const preview = workspace?.querySelector(
      ".editor-preview"
    );

    const sidebar = workspace?.querySelector(
      ".editor-sidebar"
    );

    const compare = document.getElementById(
      "oceanCompare"
    );

    const canvas = document.getElementById(
      "photoCanvas"
    );

    if (
      !workspace ||
      !editor ||
      !preview ||
      !sidebar ||
      !compare ||
      !canvas
    ) {

      console.warn(
        "Wanders Mobile 5.5: faltan elementos."
      );

      return;

    }

    // Remove previous mobile styles

    [
      "wandersMobilePhoto53",
      "mobilePhotoFix54",
      "wandersMobilePhoto55"
    ].forEach(id => {

      document.getElementById(id)?.remove();

    });

    const style = document.createElement("style");

    style.id = "wandersMobilePhoto55";
    style.textContent = css;

    document.head.appendChild(style);

    // Create compact toolbar

    let toolbar = document.getElementById(
      "mobilePhotoToolbar"
    );

    if (!toolbar) {

      toolbar = document.createElement("div");

      toolbar.id = "mobilePhotoToolbar";

      toolbar.innerHTML = `
        <button id="mobileChangePhoto">
          Cambiar foto
        </button>

        <strong>Magic Edit</strong>

        <button
          class="mobile-export"
          id="mobileExportPhoto">
          Descargar foto
        </button>
      `;

      workspace.prepend(toolbar);

      toolbar.querySelector(
        "#mobileChangePhoto"
      ).onclick = () => {

        document.getElementById(
          "photoInput"
        )?.click();

      };

      toolbar.querySelector(
        "#mobileExportPhoto"
      ).onclick = () => {

        if (typeof exportPhoto === "function") {

          exportPhoto();

        }

      };

    }

    // Independent scrolling tools container

    const tools = document.createElement("div");

    tools.id = "wandersMobileTools";

    const originalPositions = new Map();

    let scheduled = false;

    function moveToTools(element) {

      if (element.parentNode === tools) return;

      if (!originalPositions.has(element)) {

        const marker = document.createComment(
          "wanders-original-position"
        );

        element.before(marker);

        originalPositions.set(
          element,
          marker
        );

      }

      tools.appendChild(element);

    }

    function restoreDesktop() {

      originalPositions.forEach(
        (marker, element) => {

          if (marker.parentNode) {

            marker.replaceWith(element);

          }

        }
      );

      originalPositions.clear();

      tools.remove();

      document.body.classList.remove(
        "wanders-mobile-editing"
      );

      workspace.style.removeProperty(
        "--wm-height"
      );

      workspace.style.removeProperty(
        "--wm-top"
      );

    }

    function fitPhoto() {

      if (!mobile.matches) return;

      const width = preview.clientWidth - 10;

      const height = preview.clientHeight - 10;

      if (
        width <= 0 ||
        height <= 0 ||
        !canvas.width ||
        !canvas.height
      ) return;

      const scale = Math.min(
        width / canvas.width,
        height / canvas.height
      );

      compare.style.setProperty(

        "--wm-photo-width",

        Math.floor(
          canvas.width * scale
        ) + "px"

      );

      compare.style.setProperty(

        "--wm-photo-height",

        Math.floor(
          canvas.height * scale
        ) + "px"

      );

    }

    function fitWorkspace() {

      if (!mobile.matches) return;

      const viewport = window.visualViewport;

      const top = viewport?.offsetTop || 0;

      const bottom = top + (
        viewport?.height || window.innerHeight
      );

      const nav = document.querySelector(
        ".bottom-nav"
      );

      const navRect = nav?.getBoundingClientRect();

      const availableBottom = navRect &&
        navRect.height > 0 &&
        navRect.top > top

        ? Math.min(bottom, navRect.top)

        : bottom - 85;

      workspace.style.setProperty(

        "--wm-top",

        top + "px"

      );

      workspace.style.setProperty(

        "--wm-height",

        Math.max(
          0,
          availableBottom - top - 4
        ) + "px"

      );

      fitPhoto();

    }

    function organize() {

      if (!mobile.matches) {

        restoreDesktop();

        return;

      }

      const active =

        editor.classList.contains("active") &&

        !workspace.hidden;

      document.body.classList.toggle(
        "wanders-mobile-editing",
        active
      );

      if (!active) return;

      if (tools.parentNode !== workspace) {

        workspace.appendChild(tools);

      }

      // Move all editing panels into
      // the independent scrolling area.

      Array.from(workspace.children)
        .forEach(element => {

          if (
            element === toolbar ||
            element === preview ||
            element === tools ||
            element.matches(
              "script, style, input, [hidden]"
            )
          ) return;

          moveToTools(element);

        });

      // Keep original controls accessible.

      if (!tools.contains(sidebar)) {

        moveToTools(sidebar);

      }

      fitWorkspace();

    }

    function schedule() {

      if (scheduled) return;

      scheduled = true;

      requestAnimationFrame(() => {

        scheduled = false;

        organize();

      });

    }

    const workspaceObserver =
      new MutationObserver(schedule);

    workspaceObserver.observe(workspace, {

      childList: true,

      attributes: true,

      attributeFilter: [
        "hidden",
        "class"
      ]

    });

    const editorObserver =
      new MutationObserver(schedule);

    editorObserver.observe(editor, {

      attributes: true,

      attributeFilter: ["class", "hidden"]

    });

    const photoObserver =
      new ResizeObserver(fitPhoto);

    photoObserver.observe(preview);

    const canvasObserver =
      new MutationObserver(fitPhoto);

    canvasObserver.observe(canvas, {

      attributes: true,

      attributeFilter: ["width", "height"]

    });

    window.addEventListener(
      "resize",
      schedule
    );

    window.visualViewport?.addEventListener(
      "resize",
      schedule
    );

    window.visualViewport?.addEventListener(
      "scroll",
      schedule
    );

    mobile.addEventListener(
      "change",
      schedule
    );

    schedule();

    console.log(
      "Wanders Mobile Photo 5.5 - Ready"
    );

  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      init
    );

  } else {

    init();

  }

})();
