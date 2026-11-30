
/* WANDERS STUDIO 4.3
   FINAL TOUCH */

(function () {

  const style = document.createElement("style");

  style.textContent = `

    /* ENCABEZADO */

    body > header {
      min-height: 76px !important;
      padding: 8px 5% !important;
    }

    .brand {
      width: 195px !important;
      height: 65px !important;
    }

    #home {
      padding-top: 14px !important;
    }

    /* PORTADA */

    #home .hero {
      min-height: 275px !important;
      padding: 32px 40px !important;
      border-radius: 28px !important;
    }

    #home .hero h2 {
      font-size: clamp(30px, 3.4vw, 46px);
      font-weight: 500 !important;
    }

    #home .hero::after {
      width: 46%;
      height: 94%;
      top: 3%;
      right: 4%;
    }

    #home .hero .eyebrow {
      margin-bottom: 14px;
    }

    #home .hero p {
      margin-bottom: 18px;
    }

    /* TARJETAS */

    #home .section-title {
      margin-top: 24px !important;
      margin-bottom: 14px !important;
    }

    #home .module {
      min-height: 205px !important;
      padding: 18px !important;
    }

    #home .module::before {
      height: 110px !important;
      margin-bottom: 10px !important;
    }

    /* PERFIL UNIFICADO */

    #wcAccountButton {
      position: relative !important;
      top: auto !important;
      right: auto !important;
      width: 42px !important;
      height: 42px !important;
      flex-shrink: 0;
      background: #A4C3AD !important;
      color: #183B40 !important;
      border: 1px solid #648C76 !important;
      font-size: 16px !important;
      font-weight: 600 !important;
      box-shadow: none !important;
    }

    #wcAccountButton img {
      display: none !important;
    }

    #wcAccountButton::after {
      content: attr(data-initial);
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      background: #A4C3AD;
      color: #183B40;
      border-radius: 50%;
    }

    /* PANEL DE CUENTA */

    #wcOverlay {
      background: rgba(16,29,32,.65) !important;
      backdrop-filter: blur(6px);
    }

    #wcPanel {
      background: #F4F3EE !important;
      color: #183B40 !important;
      border: 1px solid #A4C3AD !important;
      border-radius: 28px !important;
      box-shadow: none !important;
      padding: 28px !important;
    }

    #wcPanel h2,
    #wcPanel p,
    #wcPanel strong,
    #wcPanel span,
    #wcStatus,
    #wcClose,
    .wcEyebrow {
      color: #183B40 !important;
    }

    #wcPanel .wcInfo {
      background: #A4C3AD !important;
      border: 1px solid #648C76 !important;
      border-radius: 16px !important;
    }

    #wcPanel .wcButton {
      background: #F4F3EE !important;
      color: #183B40 !important;
      border: 1px solid #648C76 !important;
      border-radius: 16px !important;
    }

    #wcPanel .wcPrimary {
      background: #183B40 !important;
      color: #F4F3EE !important;
    }

    #wcAvatar {
      border-color: #648C76 !important;
    }

    #wcClose {
      border: none !important;
    }

    .wcBrandLogo {
      display: block;
      width: 190px;
      max-width: 75%;
      height: auto;
      margin: 12px auto 24px;
    }

    /* IPHONE */

    @media (max-width: 600px) {

      body > header {
        min-height: 65px !important;
        padding: 8px 18px !important;
      }

      .brand {
        width: 155px !important;
        height: 52px !important;
      }

      #home .hero {
        min-height: 355px !important;
        padding: 22px !important;
      }

      #home .hero::after {
        width: 84%;
        height: 43%;
        top: 5px;
        right: 8%;
      }

      #home .hero h2 {
        font-size: 32px !important;
        max-width: 100%;
      }

      #home .module {
        min-height: 175px !important;
        padding: 14px !important;
      }

      #home .module::before {
        height: 85px !important;
      }

    }

  `;

  document.head.appendChild(style);

  function updateInitial() {

    const button = document.getElementById(
      "wcAccountButton"
    );

    if (!button) return;

    const user = window.WandersCloud?.getUser?.();

    const initial = user
      ? (user.displayName || user.email || "W")[0]
      : "W";

    button.dataset.initial = initial.toUpperCase();

  }

  function integrateAccount() {

    const account = document.getElementById(
      "wcAccountButton"
    );

    const panel = document.getElementById(
      "wcPanel"
    );

    const header = document.querySelector(
      "body > header"
    );

    if (!account || !panel || !header) {
      return false;
    }

    if (account.dataset.integrated === "true") {
      return true;
    }

    const oldProfile = header.querySelector(
      ".profile"
    );

    /* Conservar acceso a ajustes anteriores */

    if (oldProfile && oldProfile !== account) {

      const settings = document.createElement(
        "button"
      );

      settings.type = "button";
      settings.className = "wcButton";
      settings.textContent = "Ajustes del Studio";

      settings.onclick = () => {

        document.getElementById(
          "wcOverlay"
        ).hidden = true;

        oldProfile.click();

      };

      panel.appendChild(settings);

      oldProfile.after(account);
      oldProfile.style.setProperty(
        "display", "none", "important"
      );

    } else {

      header.appendChild(account);

    }

    account.dataset.integrated = "true";

    /* Logotipo en panel de cuenta */

    const logo = document.createElement("img");

    logo.src = "logo-studio.png";
    logo.alt = "Wanders Studio";
    logo.className = "wcBrandLogo";

    const close = document.getElementById("wcClose");

    if (close) {
      close.after(logo);
    } else {
      panel.prepend(logo);
    }

    const eyebrow = panel.querySelector(
      ".wcEyebrow"
    );

    if (eyebrow) {
      eyebrow.textContent = "MI CUENTA WANDERS";
    }

    const title = panel.querySelector("h2");

    if (title) {
      title.textContent = "Mi espacio creativo";
    }

    updateInitial();

    console.log(
      "Wanders Final Touch 4.3 — Ready"
    );

    return true;

  }

  function init() {

    window.addEventListener(
      "wanders:auth-changed",
      updateInitial
    );

    if (integrateAccount()) return;

    const observer = new MutationObserver(() => {

      if (integrateAccount()) {
        observer.disconnect();
      }

    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    setTimeout(() => {
      observer.disconnect();
    }, 15000);

  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded", init
    );

  } else {

    init();

  }

})();

