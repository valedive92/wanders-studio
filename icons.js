/* WANDERS STUDIO · Íconos de línea
   Un solo lugar para los íconos de la app: dibujados con trazo fino y el
   color del texto, en lugar de los emojis del sistema (que cambian de
   aspecto en cada teléfono y no combinan con la paleta). */

(() => {
  "use strict";

  const PATHS = {
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    fish: '<path d="M2 12c3-6 9-8 13-3l5-3v12l-5-3c-4 5-10 3-13-3z"/><circle cx="7.5" cy="11" r=".9"/>',
    wave: '<path d="M2 9c3-3 5-3 8 0s5 3 8 0l4 0M2 15c3-3 5-3 8 0s5 3 8 0l4 0"/>',
    folder: '<path d="M3 7V4h7l3 3h8v13H3z"/>',
    cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.9A6 6 0 0 1 18 10a4 4 0 0 1-.5 8z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6M20 4v14h-6"/>',
    scissors: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5 20 18M8 16.5 20 6"/>',
    flip: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
    play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'
  };

  function svg(name, size) {
    const path = PATHS[name];

    if (!path) return "";

    const px = size ? ' style="width:' + size + "px;height:" + size + 'px"' : "";

    return '<svg class="wi" viewBox="0 0 24 24" aria-hidden="true"' + px + ">" + path + "</svg>";
  }

  // Ícono + texto en un elemento, sin interpretar el texto como HTML.
  function label(element, name, text) {
    element.replaceChildren();
    element.insertAdjacentHTML("afterbegin", svg(name));

    if (text) element.appendChild(document.createTextNode(text));

    return element;
  }

  window.WandersIcons = {svg, label};

  const style = document.createElement("style");

  style.textContent = `
    svg.wi {
      display: inline-block;
      width: 1.15em;
      height: 1.15em;
      vertical-align: -0.2em;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.7;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    button svg.wi:not(:last-child), .wi-gap { margin-right: .45em; }
  `;

  document.head.appendChild(style);
})();
