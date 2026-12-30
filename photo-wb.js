/* Gotero de balance de blancos para fotos (tipo Lightroom).
   Toca un punto que debería ser gris o blanco y ajusta Temperatura y Matiz. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  let armed = false;

  function solve(r, g, b) {
    // Mismas fórmulas que renderPhoto(): r += w; b -= 0.7w; tinte: r += t/2, g -= t, b += t/2
    const w = (b - r) / 1.7;
    const t = (g - r - w) / 1.5;
    return { warmth: w / 0.7, tint: t / 0.45 };
  }

  function sample(ev) {
    const canvas = $("photoCanvas");
    if (typeof originalPixels === "undefined" || !originalPixels) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round((ev.clientX - rect.left) / rect.width * originalPixels.width);
    const y = Math.round((ev.clientY - rect.top) / rect.height * originalPixels.height);
    const radius = Math.max(2, Math.round(originalPixels.width / 300));
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = y - radius; yy <= y + radius; yy++) {
      for (let xx = x - radius; xx <= x + radius; xx++) {
        if (xx < 0 || yy < 0 || xx >= originalPixels.width || yy >= originalPixels.height) continue;
        const i = (yy * originalPixels.width + xx) * 4;
        r += originalPixels.data[i]; g += originalPixels.data[i + 1]; b += originalPixels.data[i + 2]; n++;
      }
    }
    return n ? [r / n, g / n, b / n] : null;
  }

  function set(id, value) {
    const input = $(id);
    const v = Math.max(Number(input.min), Math.min(Number(input.max), Math.round(value)));
    input.value = v;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function setArmed(on) {
    armed = on;
    const button = $("wpbEyedropper");
    button.classList.toggle("active", on);
    $("wpbHint").textContent = on
      ? "Toca en la foto un punto que debería ser gris o blanco (arena, nube, tanque, escudo)."
      : "";
    $("photoCanvas").style.cursor = on ? "crosshair" : "";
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
      #wpbBox button.active{background:#648C76;color:#101D20}
      #wpbBox svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;
        stroke-linecap:round;stroke-linejoin:round}
      #wpbHint{margin:0;font-size:12px;color:#A4C3AD}`;
    document.head.appendChild(style);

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
      set("warmth", 0);
      set("tint", 0);
      setArmed(false);
    });

    // Sobre la foto hay un control de comparar; se intercepta el toque antes de que lo reciba.
    const inside = ev => {
      const r = canvas.getBoundingClientRect();
      return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
    };

    ["pointerdown", "mousedown", "touchstart"].forEach(type => {
      document.addEventListener(type, ev => {
        if (armed && inside(ev.touches ? ev.touches[0] : ev)) ev.stopPropagation();
      }, true);
    });

    document.addEventListener("click", ev => {
      if (!armed || !inside(ev)) return;
      ev.stopPropagation();
      ev.preventDefault();
      const px = sample(ev);
      if (!px) return;
      const s = solve(px[0], px[1], px[2]);
      set("warmth", s.warmth);
      set("tint", s.tint);
      setArmed(false);
    }, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
