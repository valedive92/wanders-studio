
// WANDERS PHOTO FIT
// Desktop preview only

(() => {

  "use strict";

  function init() {

    const compare =
      document.getElementById("oceanCompare");

    const canvas =
      document.getElementById("photoCanvas");

    const editor =
      document.getElementById("editor");

    const preview = document.querySelector(
      "#editorWorkspace .editor-preview"
    );

    if (
      !compare || !canvas ||
      !preview || !editor
    ) return;

    const style =
      document.createElement("style");

    style.textContent = `
      @media (min-width:768px) {

        #editorWorkspace #oceanCompare {

          width:var(--desktop-photo-width, auto)
            !important;

          height:var(--desktop-photo-height, auto)
            !important;

          max-width:100% !important;
          margin:auto !important;
        }

        #editorWorkspace #oceanCompare #photoCanvas,
        #editorWorkspace #oceanCompare #originalCanvas {

          width:100% !important;
          height:100% !important;

          max-width:none !important;
          max-height:none !important;

          object-fit:contain !important;
        }

      }
    `;

    document.head.appendChild(style);

    function fit() {

      if (
        window.innerWidth < 768 ||
        !editor.classList.contains("active")
      ) return;

      const css = getComputedStyle(preview);

      const width =
        preview.clientWidth -
        parseFloat(css.paddingLeft || 0) -
        parseFloat(css.paddingRight || 0);

      const height = window.innerHeight * .62;

      if (
        width <= 0 ||
        !canvas.width ||
        !canvas.height
      ) return;

      const scale = Math.min(
        width / canvas.width,
        height / canvas.height
      );

      compare.style.setProperty(
        "--desktop-photo-width",
        Math.floor(canvas.width * scale) + "px"
      );

      compare.style.setProperty(
        "--desktop-photo-height",
        Math.floor(canvas.height * scale) + "px"
      );

    }

    let scheduled = false;

    function schedule() {

      if (scheduled) return;

      scheduled = true;

      requestAnimationFrame(() => {

        scheduled = false;
        fit();

      });

    }

    new ResizeObserver(schedule)
      .observe(preview);

    new MutationObserver(schedule)
      .observe(canvas, {

        attributes:true,
        attributeFilter:["width","height"]

      });

    new MutationObserver(schedule)
      .observe(editor, {

        attributes:true,
        attributeFilter:["class"]

      });

    window.addEventListener(
      "resize", schedule
    );

    schedule();

    console.log(
      "Wanders Desktop Photo Fit — Ready"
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
