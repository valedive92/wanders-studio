
/* ==========================================
   WANDERS PHOTOGRAPHY 5.2
   Mobile Editor
========================================== */

(() => {
  "use strict";

  const mobile = window.matchMedia("(max-width: 767px)");
  const $ = id => document.getElementById(id);

  let active = false;
  let workspace = null;
  let preview = null;
  let marker = null;
  let shell = null;
  let previousOverflow = "";

  const css = document.createElement("style");

  css.textContent = `
    #wmOpen {
      display: none;
    }

    @media (max-width: 767px) {

      #wmOpen {
        display: block;
        width: 100%;
        margin: 12px 0;
        padding: 14px;
        border: 0;
        border-radius: 14px;
        background: #183B40;
        color: #F4F3EE;
        font-family: Montserrat, sans-serif;
        font-weight: 600;
      }

      #editorWorkspace.wm-active {
        position: fixed !important;
        inset: 0 !important;
        z-index: 99999 !important;
        display: block !important;
        width: 100% !important;
        height: 100dvh !important;
        max-width: none !important;
        margin: 0 !important;
        padding: 0 12px 24px !important;
        box-sizing: border-box !important;
        overflow-y: auto !important;
        overflow-x: hidden !important;
        overscroll-behavior: contain;
        background: #F4F3EE !important;
        color: #183B40;
      }

      .wm-active #wmOpen {
        display: none;
      }

      #wmShell {
        position: sticky;
        top: 0;
        z-index: 100;
        background: #F4F3EE;
        padding-top: env(safe-area-inset-top, 0px);
        padding-bottom: 8px;
      }

      #wmHeader {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        min-height: 48px;
      }

      #wmHeader strong {
        font-size: 15px;
        color: #183B40;
      }

      #wmShell button {
        font-family: Montserrat, sans-serif;
        border: 1px solid #A4C3AD;
        border-radius: 10px;
        background: #F4F3EE;
        color: #183B40;
        padding: 9px 12px;
        font-size: 11px;
        font-weight: 600;
      }

      #wmShell #wmExport {
        background: #183B40;
        color: #F4F3EE;
        border-color: #183B40;
      }

      #wmPreview {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 34dvh;
        min-height: 120px;
        max-height: 340px;
        background: #101D20;
        border-radius: 16px;
        overflow: hidden;
      }

      #wmPreview > * {
        max-width: 100% !important;
        max-height: 100% !important;
        margin: 0 !important;
      }

      #wmPreview canvas,
      #wmPreview img {
        max-width: 100% !important;
        max-height: 34dvh !important;
        object-fit: contain !important;
      }

      #wmTools {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding: 8px 0 2px;
        scrollbar-width: none;
      }

      #wmTools button {
        flex: 1 0 auto;
        white-space: nowrap;
      }

      .wm-active #wpStudio {
        margin-top: 10px !important;
        padding: 12px !important;
      }

      .wm-active #wpStudio .wp-heading {
        gap: 6px;
      }

      .wm-active #wpStudio h3 {
        font-size: 17px;
      }

      .wm-active #wpStudio .wp-export > * {
        flex: 1 1 40%;
      }

      .wm-active input[type="range"] {
        width: 100%;
        min-height: 28px;
        accent-color: #648C76;
      }

      .wm-active input,
      .wm-active select {
        font-size: 16px;
      }

      .wm-active > * {
        min-width: 0;
      }

      body.wm-editing .bottom-nav {
        visibility: hidden !important;
      }
    }
  `;

  document.head.appendChild(css);

  function findPreview() {

    const photoCanvas =
      typeof canvas !== "undefined"
        ? canvas
        : workspace.querySelector("canvas");

    if (!photoCanvas ||
        !workspace.contains(photoCanvas)) {
      return null;
    }

    let node = photoCanvas;

    const controlSelector = [
      "#brightness",
      "#contrast",
      "#saturation",
      "#red",
      "#warmth",
      "#wpStudio",
      "input[type=file]",
      "select"
    ].join(",");

    while (
      node.parentElement &&
      node.parentElement !== workspace
    ) {

      const parent = node.parentElement;

      if (parent.querySelector(controlSelector)) {
        break;
      }

      if (parent.querySelectorAll("button").length > 3) {
        break;
      }

      node = parent;
    }

    return node;
  }

  function jumpTo(target) {

    if (!target || !active || !shell) return;

    const top =
      target.getBoundingClientRect().top -
      workspace.getBoundingClientRect().top +
      workspace.scrollTop -
      shell.offsetHeight - 12;

    workspace.scrollTo({
      top: Math.max(0, top),
      behavior: "smooth"
    });
  }

  function findHeading(word) {

    return Array.from(
      workspace.querySelectorAll("h2,h3,h4")
    ).find(node =>
      node.textContent
        .toLowerCase()
        .includes(word.toLowerCase())
    );
  }

  function openEditor() {

    if (active || !mobile.matches) return;

    if (
      typeof originalPixels !== "undefined" &&
      !originalPixels
    ) {
      alert("Importa una fotografía primero.");
      return;
    }

    preview = findPreview();

    if (!preview) {
      alert("No se encontró la vista de fotografía.");
      return;
    }

    marker = document.createComment(
      "Wanders original preview"
    );

    preview.parentNode.insertBefore(marker, preview);

    shell = document.createElement("section");
    shell.id = "wmShell";

    shell.innerHTML = `
      <div id="wmHeader">
        <button id="wmClose" type="button">
          Volver
        </button>

        <strong>Magic Edit</strong>

        <button id="wmExport" type="button">
          Exportar
        </button>
      </div>

      <div id="wmPreview"></div>

      <div id="wmTools">

        <button id="wmMagic" type="button">
          Magic
        </button>

        <button id="wmAdjust" type="button">
          Ajustes
        </button>

        <button id="wmCrop" type="button">
          Composición
        </button>

        <button id="wmLogo" type="button">
          Logo
        </button>

      </div>
    `;

    workspace.prepend(shell);

    $("wmPreview").appendChild(preview);

    previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    document.body.classList.add("wm-editing");
    workspace.classList.add("wm-active");

    active = true;
    workspace.scrollTop = 0;

    $("wmClose").onclick = closeEditor;

    $("wmExport").onclick = () => {
      $("wpExport")?.click();
    };

    $("wmMagic").onclick = () => {
      jumpTo($("wpStudio"));
    };

    $("wmAdjust").onclick = () => {
      jumpTo($("brightness"));
    };

    $("wmCrop").onclick = () => {
      jumpTo(findHeading("composición"));
    };

    $("wmLogo").onclick = () => {
      const target =
        findHeading("marca de agua") ||
        findHeading("watermark") ||
        findHeading("logo");

      if (target) {
        jumpTo(target);
      } else {
        alert("Busca la marca de agua en los controles.");
      }
    };

    console.log("Wanders Mobile Editor — Open");
  }

  function closeEditor() {

    if (!active) return;

    if (marker && marker.parentNode && preview) {
      marker.parentNode.insertBefore(preview, marker);
      marker.remove();
    }

    shell?.remove();

    workspace.classList.remove("wm-active");

    document.body.classList.remove("wm-editing");
    document.body.style.overflow = previousOverflow;

    active = false;
    shell = null;
    marker = null;
    preview = null;

    console.log("Wanders Mobile Editor — Closed");
  }

  function init() {

    workspace = $("editorWorkspace");

    const studio = $("wpStudio");

    if (!workspace || !studio || $("wmOpen")) {
      return;
    }

    const button = document.createElement("button");

    button.id = "wmOpen";
    button.type = "button";
    button.textContent = "Abrir editor móvil";

    button.onclick = openEditor;

    studio.prepend(button);

    mobile.addEventListener("change", event => {
      if (!event.matches) closeEditor();
    });

    console.log(
      "Wanders Photography Mobile 5.2 — Ready"
    );
  }

  function start() {

    let attempts = 0;

    const timer = setInterval(() => {

      attempts++;

      if ($("wpStudio") && $("editorWorkspace")) {
        clearInterval(timer);
        init();
      }

      if (attempts >= 80) {
        clearInterval(timer);
      }

    }, 150);
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      start
    );
  } else {
    start();
  }

})();

