/* WANDERS STUDIO · Continuar donde me quedé
   Guarda en este dispositivo las últimas fotos y videos que abriste
   para editar, y los muestra en Inicio para retomarlos con un toque.
   Solo guarda el nombre y el identificador de Drive, nunca el archivo. */

(() => {
  "use strict";

  const KEY = "wanders-recientes-v1";
  const MAX = 4;

  const read = () => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY));

      return Array.isArray(list) ? list : [];
    } catch (error) {
      return [];
    }
  };

  const write = list => {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch (error) {
      /* sin almacenamiento: simplemente no se recuerda */
    }
  };

  function ago(time) {
    const minutes = Math.round((Date.now() - time) / 60000);

    if (minutes < 1) return "hace un momento";
    if (minutes < 60) return "hace " + minutes + " min";

    const hours = Math.round(minutes / 60);

    if (hours < 24) return "hace " + hours + " h";

    const days = Math.round(hours / 24);

    return days === 1 ? "ayer" : "hace " + days + " días";
  }

  function open(item) {
    if (typeof driveToken === "undefined" || !driveToken) {
      window.wandersToast?.("Conecta Google Drive en Galería para retomar este archivo.");
      openSection("library");
      return;
    }

    if (item.kind === "video") {
      openDriveVideo(item.id, item.name);
    } else {
      openDrivePhoto({id: item.id, name: item.name}, true);
    }
  }

  function render() {
    const box = document.getElementById("wrRecientes");

    if (!box) return;

    const list = read();

    box.hidden = !list.length;

    const grid = box.querySelector(".wrList");

    grid.replaceChildren();

    list.forEach(item => {
      const button = document.createElement("button");
      const title = document.createElement("strong");
      const detail = document.createElement("small");

      button.type = "button";
      button.className = "wrItem";
      title.textContent = (item.kind === "video" ? "▷ " : "✦ ") + item.name;
      detail.textContent =
        (item.kind === "video" ? "Video" : "Foto") + " · " + ago(item.at);
      button.append(title, detail);
      button.onclick = () => open(item);
      grid.appendChild(button);
    });
  }

  window.wandersRemember = item => {
    if (!item || !item.id) return;

    const list = read().filter(x => x.id !== item.id);

    list.unshift({
      id: String(item.id),
      name: String(item.name || "Archivo").slice(0, 60),
      kind: item.kind === "video" ? "video" : "photo",
      at: Date.now()
    });

    write(list.slice(0, MAX));
    render();
  };

  function install() {
    const home = document.getElementById("home");
    const hero = home?.querySelector(".hero");

    if (!hero || document.getElementById("wrRecientes")) return;

    const box = document.createElement("section");

    box.id = "wrRecientes";
    box.hidden = true;
    box.innerHTML = `
      <div class="section-title"><h2>Continuar donde me quedé</h2></div>
      <div class="wrList"></div>
    `;

    hero.after(box);

    const style = document.createElement("style");

    style.textContent = `
      #wrRecientes[hidden] { display: none; }
      #wrRecientes .wrList { display: grid; gap: 10px; margin: 0 0 18px; }
      #wrRecientes .wrItem {
        display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
        width: 100%; text-align: left; padding: 14px 16px;
        background: #F4F3EE; color: #183B40;
        border: 1px solid #A4C3AD; border-radius: 16px;
        font-family: inherit; cursor: pointer;
      }
      #wrRecientes .wrItem strong {
        max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      #wrRecientes .wrItem small { color: #648C76; }
    `;

    document.head.appendChild(style);

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install);
  } else {
    install();
  }
})();
