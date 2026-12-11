/* WANDERS STUDIO · Avisos suaves
   Un solo lugar para los mensajes de la app.
   Reemplaza las ventanas emergentes del navegador (alert) por un aviso
   dentro de la pantalla que no interrumpe y se cierra con un toque. */

(function () {

  const COLORS = {
    night: "#101D20",
    deep: "#183B40",
    forest: "#648C76",
    sea: "#A4C3AD",
    pearl: "#F4F3EE"
  };

  const style = document.createElement("style");

  style.textContent = `
    #wuToasts {
      position: fixed;
      left: 0;
      right: 0;
      bottom: calc(92px + env(safe-area-inset-bottom, 0px));
      z-index: 2147483000;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 0 16px;
      pointer-events: none;
    }

    .wuToast {
      pointer-events: auto;
      box-sizing: border-box;
      width: min(100%, 440px);
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 16px;
      background: ${COLORS.deep};
      color: ${COLORS.pearl};
      border: 1px solid ${COLORS.forest};
      box-shadow: 0 10px 28px rgba(16, 29, 32, .35);
      font-family: Montserrat, sans-serif;
      font-size: 14px;
      line-height: 1.45;
      font-weight: 500;
      white-space: pre-line;
      overflow-wrap: anywhere;
      cursor: pointer;
      animation: wuIn .22s ease-out;
    }

    .wuToast::before {
      content: "✦";
      color: ${COLORS.sea};
      flex: none;
    }

    .wuToast small {
      display: block;
      margin-top: 4px;
      color: ${COLORS.sea};
      font-size: 11px;
      font-weight: 600;
    }

    .wuToast.wuOut {
      opacity: 0;
      transform: translateY(8px);
      transition: opacity .2s ease, transform .2s ease;
    }

    @keyframes wuIn {
      from { opacity: 0; transform: translateY(10px); }
      to   { opacity: 1; transform: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      .wuToast, .wuToast.wuOut { animation: none; transition: none; }
    }
  `;

  document.head.appendChild(style);

  let host = null;

  function getHost() {

    if (host && host.isConnected) return host;

    host = document.createElement("div");
    host.id = "wuToasts";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    (document.body || document.documentElement).appendChild(host);

    return host;
  }

  function close(toast) {

    if (!toast || toast.dataset.closing) return;

    toast.dataset.closing = "1";
    toast.classList.add("wuOut");

    setTimeout(() => toast.remove(), 220);
  }

  // Cuanto más largo el mensaje, más tiempo se queda (4 a 14 segundos).
  function duration(text) {
    return Math.min(14000, Math.max(4000, text.length * 70));
  }

  function toast(message) {

    const text = String(
      message === undefined || message === null ? "" : message
    ).trim();

    if (!text) return;

    const box = getHost();

    // Evita repetir exactamente el mismo aviso.
    const twin = [...box.children].find(
      node => node.dataset.msg === text
    );

    if (twin) close(twin);

    // Máximo 3 avisos a la vez.
    while (box.children.length >= 3) {
      box.firstChild.remove();
    }

    const node = document.createElement("div");

    node.className = "wuToast";
    node.dataset.msg = text;

    const body = document.createElement("div");
    body.appendChild(document.createTextNode(text));

    const hint = document.createElement("small");
    hint.textContent = "Toca para cerrar";
    body.appendChild(hint);

    node.appendChild(body);

    node.addEventListener("click", () => close(node));

    box.appendChild(node);

    setTimeout(() => close(node), duration(text));
  }

  window.wandersToast = toast;

  // alert() ahora muestra un aviso suave dentro de la app.
  window.alert = toast;

})();
