/* WANDERS STUDIO 4.2.2
   SIGNATURE INTERFACE */

(function () {

  const icons = {

    home: `
      <path d="M3 10L12 3L21 10"/>
      <path d="M5 9V21H19V9"/>
      <path d="M9 21V14H15V21"/>
    `,

    gallery: `
      <rect x="3" y="3" width="18"
        height="18" rx="3"/>
      <circle cx="15.5" cy="8.5" r="2"/>
      <path d="M3 17L9 11L14 16L17 13L21 17"/>
    `,

    photo: `
      <path d="M3 7H7L9 4H15L17 7H21
        V20H3Z"/>
      <circle cx="12" cy="13" r="4"/>
    `,

    video: `
      <rect x="3" y="5" width="13"
        height="14" rx="3"/>
      <path d="M16 10L21 7V17L16 14"/>
    `,

    reels: `
      <rect x="3" y="3" width="18"
        height="18" rx="4"/>
      <path d="M3 9H21M8 3L12 9M15 3L19 9"/>
      <path d="M10 12L15 15L10 18Z"/>
    `
  };

  function createIcon(name) {

    const svg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg"
    );

    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none");

    svg.innerHTML = icons[name];

    return svg;
  }

  function cleanArrows() {

    const heroButton = document.querySelector(
      "#home .hero .primary"
    );

    if (heroButton) {
      heroButton.textContent = "Comienza a crear";
    }

    document.querySelectorAll(
      "#home .module"
    ).forEach(module => {

      const walker = document.createTreeWalker(
        module,
        NodeFilter.SHOW_TEXT
      );

      let node;

      while ((node = walker.nextNode())) {

        node.nodeValue = node.nodeValue
          .replace(/\u2197[\uFE0E\uFE0F]?/g, "")
          .replace(/&#xFE0E;/gi, "");

      }

    });

    if (!document.getElementById("signatureArrowFix")) {

      const style = document.createElement("style");

      style.id = "signatureArrowFix";

      style.textContent = `
        #home .module::after,
        #home .hero .primary::after {
          content: none !important;
          display: none !important;
        }
      `;

      document.head.appendChild(style);

    }

  }

  function initSignature() {

    const navButtons = document.querySelectorAll(
      ".bottom-nav button"
    );

    const iconNames = [
      "home",
      "gallery",
      "photo",
      "video",
      "reels"
    ];

    navButtons.forEach((button, index) => {

      if (!iconNames[index]) return;

      if (button.querySelector("svg")) return;

      button.prepend(
        createIcon(iconNames[index])
      );

    });

    const brand = document.querySelector(".brand");

    if (brand) {

      brand.setAttribute(
        "aria-label",
        "Wanders Studio"
      );

      brand.setAttribute("role", "img");

    }

    const profileText = document.querySelector(
      "#settings > p"
    );

    if (profileText) {

      profileText.textContent =
        "Tu espacio creativo";

    }

    const descriptions = [
      "Tus mejores recuerdos",
      "Redescubre tus fotografías",
      "Historias en movimiento",
      "Crea y comparte"
    ];

    document.querySelectorAll(
      "#home .module small"
    ).forEach((element, index) => {

      if (descriptions[index]) {

        element.textContent =
          descriptions[index];

      }

    });

    cleanArrows();

    setTimeout(cleanArrows, 500);
    setTimeout(cleanArrows, 1500);
    setTimeout(cleanArrows, 3000);

    console.log(
      "Wanders Signature Edition 4.2.2 Ready"
    );

  }

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      initSignature
    );

  } else {

    initSignature();

  }

})();
