/* Gotero de balance de blancos para fotos (tipo Lightroom).
   Toca un punto que debería ser gris o blanco: se calculan ganancias por canal
   (como en la cámara) y se aplican en luz lineal, sin saturar la foto. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  let armed = false;
  let gains = null;          // [r, g, b] o null
  let tablesCache = null;
  let forPixels = null;      // la foto a la que pertenecen las ganancias

  const toLinear = v => Math.pow(v / 255, 2.2);
  const fromLinear = v => Math.round(Math.max(0, Math.min(1, v)) ** (1 / 2.2) * 255);

  function tables() {
    // Si cargaste otra foto, el balance anterior ya no aplica.
    if (typeof originalPixels !== "undefined" && originalPixels !== forPixels) {
      forPixels = originalPixels;
      gains = null;
      tablesCache = null;
    }

    if (!gains) return null;

    if (!tablesCache) {
      tablesCache = gains.map(gain => {
        const t = new Uint8ClampedArray(256);
        for (let i = 0; i < 256; i++) t[i] = fromLinear(toLinear(i) * gain);
        return t;
      });
    }

    return tablesCache;
  }

  window.wandersPhotoWB = {
    tables,
    active: () => !!gains,
    snapshot: () => JSON.stringify(gains),
    restore: text => {
      try { gains = JSON.parse(text); } catch (_) { gains = null; }
      tablesCache = null;
      forPixels = typeof originalPixels !== "undefined" ? originalPixels : null;
    }
  };

  function redraw() {
    if (typeof renderPhoto === "function") renderPhoto();
  }

  function sample(ev) {
    if (typeof originalPixels === "undefined" || !originalPixels) return null;
    const rect = $("photoCanvas").getBoundingClientRect();
    const x = Math.round((ev.clientX - rect.left) / rect.width * originalPixels.width);
    const y = Math.round((ev.clientY - rect.top) / rect.height * originalPixels.height);
    const radius = Math.max(4, Math.round(originalPixels.width / 200));
    const rs = [], gs = [], bs = [];

    for (let yy = y - radius; yy <= y + radius; yy++) {
      for (let xx = x - radius; xx <= x + radius; xx++) {
        if (xx < 0 || yy < 0 || xx >= originalPixels.width || yy >= originalPixels.height) continue;
        const i = (yy * originalPixels.width + xx) * 4;
        rs.push(originalPixels.data[i]);
        gs.push(originalPixels.data[i + 1]);
        bs.push(originalPixels.data[i + 2]);
      }
    }

    if (!rs.length) return null;

    const median = arr => arr.sort((a, b) => a - b)[arr.length >> 1];
    return [median(rs), median(gs), median(bs)];
  }

  function solve(px) {
    const lin = px.map(v => Math.max(toLinear(v), 0.002));
    const mean = (lin[0] + lin[1] + lin[2]) / 3;
    return lin.map(v => Math.max(0.35, Math.min(3, mean / v)));
  }

  function setArmed(on) {
    armed = on;
    document.body.classList.toggle("wpb-armed", on);
    $("wpbEyedropper").classList.toggle("active", on);
    $("wpbHint").textContent = on
      ? "Toca en la foto un punto que debería ser gris o blanco (arena, nube, tanque, escudo). Evita zonas con mucho color, como el cielo."
      : "";
    if (!on) $("wpbLoupe").style.display = "none";
    if (on) $("photoCanvas").scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function init() {
    const warmth = $("warmth");
    const canvas = $("photoCanvas");
    if (!warmth || !canvas || $("wpbEyedropper")) return;

    const style = document.createElement("style");
    style.textContent = `
      #wpbBox{display:grid;gap:6px;margin:4px 0 10px}
      #wpbBox .wpb-row{display:flex;gap:8px}
      #wpbBox button{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;
        min-height:44px;border-radius:12px;border:1px solid #648C76;background:#183B40;
        color:#F4F3EE;font:600 14px Montserrat,sans-serif;cursor:pointer}
      #wpbBox button.active{background:#648C76!important;color:#101D20!important}
      #wpbBox svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;
        stroke-linecap:round;stroke-linejoin:round}
      #wpbHint{margin:0;font-size:12px;color:#648C76}
      .wpb-armed #photoCanvas,.wpb-armed #compareSlider,.wpb-armed #originalCanvas{cursor:crosshair!important}
      #wpbLoupe{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;
        border:2px solid #F4F3EE;box-shadow:0 0 0 2px #101D20,inset 0 0 0 2px #101D20;
        pointer-events:none;display:none;z-index:9999}`;
    document.head.appendChild(style);

    const loupe = document.createElement("div");
    loupe.id = "wpbLoupe";
    document.body.appendChild(loupe);

    const box = document.createElement("div");
    box.id = "wpbBox";
    box.innerHTML = `
      <div class="wpb-row">
        <button type="button" id="wpbEyedropper">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4l6 6-3 3-6-6z"/><path d="M11 7L4 14v4l-1 3 3-1h4l7-7"/></svg>
          Balance de blancos con gotero
        </button>
        <button type="button" id="wpbReset" style="flex:0 0 auto;padding:0 14px">Reiniciar</button>
      </div>
      <p id="wpbHint"></p>`;
    warmth.closest("label").parentElement.prepend(box);

    $("wpbEyedropper").addEventListener("click", () => setArmed(!armed));

    $("wpbReset").addEventListener("click", () => {
      gains = null;
      tablesCache = null;
      setArmed(false);
      redraw();
      document.dispatchEvent(new Event("wanders-look-changed"));
    });

    const inside = ev => {
      const r = canvas.getBoundingClientRect();
      return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
    };

    // Sobre la foto hay un control de comparar; se intercepta el toque antes de que lo reciba.
    ["pointerdown", "mousedown", "touchstart"].forEach(type => {
      document.addEventListener(type, ev => {
        if (armed && inside(ev.touches ? ev.touches[0] : ev)) ev.stopPropagation();
      }, true);
    });

    document.addEventListener("pointermove", ev => {
      if (!armed) return;
      const on = inside(ev);
      loupe.style.display = on ? "block" : "none";
      loupe.style.left = ev.clientX + "px";
      loupe.style.top = ev.clientY + "px";
    });

    document.addEventListener("click", ev => {
      if (!armed || !inside(ev)) return;
      ev.stopPropagation();
      ev.preventDefault();

      const px = sample(ev);
      if (!px) return;

      const top = Math.max(...px), low = Math.min(...px);
      const saturation = top ? (top - low) / top : 0;

      gains = solve(px);
      tablesCache = null;
      forPixels = typeof originalPixels !== "undefined" ? originalPixels : null;
      setArmed(false);
      redraw();
      document.dispatchEvent(new Event("wanders-look-changed"));

      if (saturation > 0.45) {
        $("wpbHint").textContent =
          "Ese punto tiene mucho color, así que el resultado puede verse raro. Prueba con algo gris o blanco, o toca Reiniciar.";
      }
    }, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
