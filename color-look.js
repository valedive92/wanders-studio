/* ==========================================
   WANDERS COLOR LOOK
   Histograma, curvas y mezclador de color (tipo Lightroom)
   Se usa igual en Foto y en Video (vista previa y exportación).
========================================== */

(() => {
  "use strict";

  const NAMES = ["Rojos", "Naranjas", "Amarillos", "Verdes", "Aguamarina", "Azules", "Morados", "Magentas"];
  const CENTERS = [0, 30, 60, 120, 180, 240, 275, 320];
  const GRID = 33;

  const clamp255 = v => v < 0 ? 0 : v > 255 ? 255 : v;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

  const freshCurves = () => ({
    m: [[0, 0], [255, 255]],
    r: [[0, 0], [255, 255]],
    g: [[0, 0], [255, 255]],
    b: [[0, 0], [255, 255]]
  });

  const freshHsl = () => NAMES.map(() => ({ h: 0, s: 0, l: 0 }));

  const state = { curves: freshCurves(), hsl: freshHsl() };

  const listeners = [];
  let tablesCache = null;
  let lutCache = null;

  // ----- curvas (spline monótona) -----

  function curveTable(points) {
    const pts = points.slice().sort((a, b) => a[0] - b[0]);
    const n = pts.length;
    const table = new Uint8Array(256);

    if (n < 2) {
      for (let i = 0; i < 256; i++) table[i] = i;
      return table;
    }

    const dx = [], dy = [], m = [];

    for (let i = 0; i < n - 1; i++) {
      dx[i] = Math.max(0.0001, pts[i + 1][0] - pts[i][0]);
      dy[i] = pts[i + 1][1] - pts[i][1];
      m[i] = dy[i] / dx[i];
    }

    const t = [m[0]];

    for (let i = 1; i < n - 1; i++) {
      t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    }

    t[n - 1] = m[n - 2];

    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i] / m[i];
      const b = t[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const k = 3 / Math.sqrt(s);
        t[i] = k * a * m[i];
        t[i + 1] = k * b * m[i];
      }
    }

    let seg = 0;

    for (let x = 0; x < 256; x++) {
      let y;

      if (x <= pts[0][0]) y = pts[0][1];
      else if (x >= pts[n - 1][0]) y = pts[n - 1][1];
      else {
        while (seg < n - 2 && x > pts[seg + 1][0]) seg++;
        const h = dx[seg];
        const u = (x - pts[seg][0]) / h;
        const u2 = u * u, u3 = u2 * u;
        y = (2 * u3 - 3 * u2 + 1) * pts[seg][1] +
            (u3 - 2 * u2 + u) * h * t[seg] +
            (-2 * u3 + 3 * u2) * pts[seg + 1][1] +
            (u3 - u2) * h * t[seg + 1];
      }

      table[x] = Math.round(clamp255(y));
    }

    return table;
  }

  const isIdentityPoints = pts =>
    pts.length === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 255 && pts[1][1] === 255;

  function curvesActive() {
    return ["m", "r", "g", "b"].some(k => !isIdentityPoints(state.curves[k]));
  }

  function hslActive() {
    return state.hsl.some(c => c.h || c.s || c.l);
  }

  function active() {
    return curvesActive() || hslActive();
  }

  // Tablas finales por canal: primero la curva general, luego la del canal.
  function tables() {
    if (tablesCache) return tablesCache;

    const master = curveTable(state.curves.m);
    const make = key => {
      const own = curveTable(state.curves[key]);
      const t = new Uint8Array(256);
      for (let i = 0; i < 256; i++) t[i] = own[master[i]];
      return t;
    };

    tablesCache = { r: make("r"), g: make("g"), b: make("b") };
    return tablesCache;
  }

  // ----- mezclador de color (HSL por bandas) -----

  function rgbToHsl(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r, g, b;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [r + m, g + m, b + m];
  }

  function bandWeights(h) {
    const w = new Array(8).fill(0);
    for (let i = 0; i < 8; i++) {
      const a = CENTERS[i];
      const b = i === 7 ? 360 : CENTERS[i + 1];
      const hh = h < a && i === 7 ? h + 360 : h;
      if (hh >= a && hh < b) {
        let t = (hh - a) / (b - a);
        t = t * t * (3 - 2 * t);
        w[i] += 1 - t;
        w[(i + 1) % 8] += t;
        break;
      }
    }
    return w;
  }

  function hslAdjust(r, g, b) {
    const [h, s, l] = rgbToHsl(r, g, b);
    if (s < 0.01) return [r, g, b];

    const w = bandWeights(h);
    let dh = 0, ds = 0, dl = 0;

    for (let i = 0; i < 8; i++) {
      if (!w[i]) continue;
      dh += w[i] * state.hsl[i].h;
      ds += w[i] * state.hsl[i].s;
      dl += w[i] * state.hsl[i].l;
    }

    const ramp = clamp01((s - 0.02) / 0.23);

    const nh = h + dh / 100 * 30 * ramp;
    const ns = clamp01(s * (1 + ds / 100 * ramp));
    const nl = dl >= 0
      ? l + (1 - l) * (dl / 100) * 0.5 * ramp
      : l * (1 + dl / 100 * 0.5 * ramp);

    return hslToRgb(nh, ns, clamp01(nl));
  }

  function lut3d() {
    if (lutCache) return lutCache;

    const lut = new Float32Array(GRID * GRID * GRID * 3);
    let p = 0;

    for (let bi = 0; bi < GRID; bi++) {
      for (let gi = 0; gi < GRID; gi++) {
        for (let ri = 0; ri < GRID; ri++) {
          const out = hslAdjust(ri / (GRID - 1), gi / (GRID - 1), bi / (GRID - 1));
          lut[p++] = out[0];
          lut[p++] = out[1];
          lut[p++] = out[2];
        }
      }
    }

    lutCache = lut;
    return lut;
  }

  // ----- aplicar a los pixeles (RGBA, en el mismo arreglo) -----

  function apply(data) {
    const useCurves = curvesActive();
    const useHsl = hslActive();

    if (!useCurves && !useHsl) return;

    const t = useCurves ? tables() : null;
    const lut = useHsl ? lut3d() : null;
    const k = (GRID - 1) / 255;
    const sg = GRID, sb = GRID * GRID;

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i], g = data[i + 1], b = data[i + 2];

      if (t) { r = t.r[r]; g = t.g[g]; b = t.b[b]; }

      if (lut) {
        const x = r * k, y = g * k, z = b * k;
        let x0 = x | 0, y0 = y | 0, z0 = z | 0;
        if (x0 > GRID - 2) x0 = GRID - 2;
        if (y0 > GRID - 2) y0 = GRID - 2;
        if (z0 > GRID - 2) z0 = GRID - 2;
        const fx = x - x0, fy = y - y0, fz = z - z0;
        const base = (z0 * sb + y0 * sg + x0) * 3;

        for (let c = 0; c < 3; c++) {
          const o = base + c;
          const c000 = lut[o], c100 = lut[o + 3];
          const c010 = lut[o + sg * 3], c110 = lut[o + sg * 3 + 3];
          const c001 = lut[o + sb * 3], c101 = lut[o + sb * 3 + 3];
          const c011 = lut[o + sb * 3 + sg * 3], c111 = lut[o + sb * 3 + sg * 3 + 3];
          const c00 = c000 + (c100 - c000) * fx;
          const c10 = c010 + (c110 - c010) * fx;
          const c01 = c001 + (c101 - c001) * fx;
          const c11 = c011 + (c111 - c011) * fx;
          const c0 = c00 + (c10 - c00) * fy;
          const c1 = c01 + (c11 - c01) * fy;
          const v = (c0 + (c1 - c0) * fz) * 255;
          if (c === 0) r = v; else if (c === 1) g = v; else b = v;
        }
      }

      data[i] = clamp255(Math.round(r));
      data[i + 1] = clamp255(Math.round(g));
      data[i + 2] = clamp255(Math.round(b));
    }
  }

  // ----- exportación a ffmpeg -----

  function curveString(table) {
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const x = Math.min(255, Math.round(i * 255 / 32));
      pts.push((x / 255).toFixed(4) + "/" + (table[x] / 255).toFixed(4));
    }
    return pts.join(" ");
  }

  function curveFilter() {
    if (!curvesActive()) return null;
    const t = tables();
    return "curves=r='" + curveString(t.r) + "':g='" + curveString(t.g) + "':b='" + curveString(t.b) + "'";
  }

  function cube() {
    if (!hslActive()) return null;
    const lut = lut3d();
    const lines = ['TITLE "Wanders"', "LUT_3D_SIZE " + GRID, ""];
    for (let i = 0; i < lut.length; i += 3) {
      lines.push(lut[i].toFixed(5) + " " + lut[i + 1].toFixed(5) + " " + lut[i + 2].toFixed(5));
    }
    return lines.join("\n");
  }

  // ----- cambios -----

  function snapshot() {
    return JSON.stringify({ curves: state.curves, hsl: state.hsl });
  }

  function restore(text) {
    try {
      const d = JSON.parse(text);
      state.curves = d.curves || freshCurves();
      state.hsl = d.hsl || freshHsl();
    } catch (_) {
      state.curves = freshCurves();
      state.hsl = freshHsl();
    }
    changed();
  }

  function changed() {
    tablesCache = null;
    lutCache = null;
    document.dispatchEvent(new Event("wanders-look-changed"));
    listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  }

  function reset() {
    state.curves = freshCurves();
    state.hsl = freshHsl();
    changed();
  }

  // ==========================================
  // INTERFAZ
  // ==========================================

  const PAL = { dark: "#101D20", deep: "#183B40", mid: "#648C76", soft: "#A4C3AD", light: "#F4F3EE" };

  function injectStyle() {
    if (document.getElementById("wlkStyle")) return;
    const style = document.createElement("style");
    style.id = "wlkStyle";
    style.textContent = `
      .wlk{border:1px solid ${PAL.mid};border-radius:16px;background:${PAL.dark};color:${PAL.light};
        padding:12px;margin:0 0 14px;display:grid;gap:10px;font-family:Montserrat,sans-serif}
      .wlk h3{margin:0!important;font-size:14px!important;letter-spacing:.04em;color:${PAL.light}!important}
      .wlk canvas{width:100%;display:block;border-radius:10px;background:${PAL.dark};border:1px solid ${PAL.deep}}
      .wlk .wlk-hist{height:92px!important}
      .wlk .wlk-curve{aspect-ratio:1/1;width:100%!important;max-width:240px!important;height:auto!important;margin:0 auto;touch-action:none;cursor:crosshair}
      .wlk .wlk-legend{font-size:11px;color:${PAL.soft};margin:0}
      .wlk .wlk-tabs,.wlk .wlk-chan{display:flex;gap:6px;flex-wrap:wrap}
      .wlk button{min-height:40px!important;width:auto!important;padding:0 12px!important;border-radius:10px!important;border:1px solid ${PAL.mid}!important;
        background:${PAL.deep}!important;color:${PAL.light}!important;font:600 13px Montserrat,sans-serif!important;cursor:pointer;box-shadow:none!important}
      .wlk button.on{background:${PAL.mid}!important;color:${PAL.dark}!important}
      .wlk label{display:grid!important;margin:0!important;grid-template-columns:96px 1fr 34px;gap:8px;align-items:center;font-size:12px;color:${PAL.light}}
      .wlk label output{text-align:right;color:${PAL.soft}}
      .wlk .wlk-band{display:grid;gap:4px;padding:8px;border:1px solid ${PAL.deep};border-radius:10px}
      .wlk .wlk-band strong{font-size:12px;color:${PAL.soft}}
      .wlk .wlk-sw{display:flex;gap:6px;flex-wrap:wrap}
      .wlk .wlk-sw button{min-height:34px;padding:0 10px;font-size:12px}
      .wlk [hidden]{display:none!important}
    `;
    document.head.appendChild(style);
  }

  function mount(host, options) {
    if (!host || host.querySelector(".wlk")) return;
    injectStyle();

    const source = typeof options.canvas === "function" ? options.canvas : () => options.canvas;
    const redraw = options.redraw || (() => {});

    const root = document.createElement("div");
    root.className = "wlk";
    root.innerHTML = `
      <h3>Histograma</h3>
      <canvas class="wlk-hist" width="512" height="184"></canvas>
      <p class="wlk-legend">Gris claro: luz total · líneas: rojo, verde y azul. Si se pega a un lado, esa zona está quemada u oscura.</p>
      <div class="wlk-tabs">
        <button type="button" data-tab="curve" class="on">Curva</button>
        <button type="button" data-tab="color">Color por tonos</button>
      </div>
      <div data-panel="curve">
        <div class="wlk-chan">
          <button type="button" data-chan="m" class="on">Todo</button>
          <button type="button" data-chan="r">Rojo</button>
          <button type="button" data-chan="g">Verde</button>
          <button type="button" data-chan="b">Azul</button>
          <button type="button" data-curve-reset>Reiniciar curva</button>
        </div>
        <canvas class="wlk-curve" width="520" height="520"></canvas>
        <p class="wlk-legend">Toca la línea para crear un punto y arrástralo. Doble toque sobre un punto lo quita.</p>
      </div>
      <div data-panel="color" hidden>
        <p class="wlk-legend">Elige un color y cámbiale el tono, la intensidad o la luz sin tocar los demás.</p>
        <div class="wlk-sw"></div>
        <div class="wlk-band">
          <strong data-band-name></strong>
          <label>Tono <input type="range" min="-100" max="100" value="0" data-k="h"><output>0</output></label>
          <label>Saturación <input type="range" min="-100" max="100" value="0" data-k="s"><output>0</output></label>
          <label>Luminosidad <input type="range" min="-100" max="100" value="0" data-k="l"><output>0</output></label>
        </div>
        <button type="button" data-hsl-reset>Reiniciar colores</button>
      </div>
    `;

    if (options.before && options.before.parentNode === host) host.insertBefore(root, options.before);
    else host.prepend(root);

    // ----- histograma -----
    const hist = root.querySelector(".wlk-hist");
    const hctx = hist.getContext("2d");
    const probe = document.createElement("canvas");
    probe.width = 192;
    probe.height = 108;
    const pctx = probe.getContext("2d", { willReadFrequently: true });

    function drawHistogram() {
      const src = source();
      hctx.clearRect(0, 0, hist.width, hist.height);

      if (!src || !src.width || !src.height) return;

      let data;
      try {
        pctx.drawImage(src, 0, 0, probe.width, probe.height);
        data = pctx.getImageData(0, 0, probe.width, probe.height).data;
      } catch (e) {
        return;
      }

      const R = new Float32Array(256), G = new Float32Array(256), B = new Float32Array(256), L = new Float32Array(256);

      for (let i = 0; i < data.length; i += 4) {
        R[data[i]]++; G[data[i + 1]]++; B[data[i + 2]]++;
        L[Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114)]++;
      }

      const smooth = arr => arr.map((v, i) => (arr[i - 1] || 0) * .25 + v * .5 + (arr[i + 1] || 0) * .25);
      const [sR, sG, sB, sL] = [R, G, B, L].map(smooth);
      const peak = Math.max(1, ...sL, ...sR, ...sG, ...sB) * 1.05;
      const w = hist.width, h = hist.height;

      hctx.fillStyle = "rgba(244,243,238,.28)";
      hctx.beginPath();
      hctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) hctx.lineTo(i / 255 * w, h - sL[i] / peak * h);
      hctx.lineTo(w, h);
      hctx.fill();

      [[sR, PAL.light], [sG, PAL.soft], [sB, PAL.mid]].forEach(([arr, color]) => {
        hctx.strokeStyle = color;
        hctx.lineWidth = 2;
        hctx.beginPath();
        for (let i = 0; i < 256; i++) {
          const x = i / 255 * w, y = h - arr[i] / peak * h;
          if (i) hctx.lineTo(x, y); else hctx.moveTo(x, y);
        }
        hctx.stroke();
      });
    }

    // ----- curva -----
    const cv = root.querySelector(".wlk-curve");
    const cctx = cv.getContext("2d");
    let chan = "m";
    let dragging = -1;

    const size = cv.width;
    const toX = v => v / 255 * size;
    const toY = v => size - v / 255 * size;

    function drawCurve() {
      cctx.clearRect(0, 0, size, size);
      cctx.strokeStyle = PAL.deep;
      cctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        cctx.beginPath(); cctx.moveTo(i * size / 4, 0); cctx.lineTo(i * size / 4, size); cctx.stroke();
        cctx.beginPath(); cctx.moveTo(0, i * size / 4); cctx.lineTo(size, i * size / 4); cctx.stroke();
      }
      cctx.strokeStyle = PAL.mid;
      cctx.setLineDash([8, 8]);
      cctx.beginPath(); cctx.moveTo(0, size); cctx.lineTo(size, 0); cctx.stroke();
      cctx.setLineDash([]);

      const pts = state.curves[chan];
      const table = curveTable(pts);
      cctx.strokeStyle = chan === "m" ? PAL.light : chan === "r" ? PAL.light : chan === "g" ? PAL.soft : PAL.mid;
      cctx.lineWidth = 4;
      cctx.beginPath();
      for (let x = 0; x < 256; x++) {
        const px = toX(x), py = toY(table[x]);
        if (x) cctx.lineTo(px, py); else cctx.moveTo(px, py);
      }
      cctx.stroke();

      cctx.fillStyle = PAL.light;
      pts.forEach(p => {
        cctx.beginPath();
        cctx.arc(toX(p[0]), toY(p[1]), 11, 0, Math.PI * 2);
        cctx.fill();
        cctx.strokeStyle = PAL.dark;
        cctx.lineWidth = 3;
        cctx.stroke();
      });
    }

    function position(ev) {
      const r = cv.getBoundingClientRect();
      return [
        clamp255((ev.clientX - r.left) / r.width * 255),
        clamp255(255 - (ev.clientY - r.top) / r.height * 255)
      ];
    }

    function nearest(pos) {
      const pts = state.curves[chan];
      let best = -1, bestD = 22;
      pts.forEach((p, i) => {
        const d = Math.hypot(p[0] - pos[0], p[1] - pos[1]);
        if (d < bestD) { best = i; bestD = d; }
      });
      return best;
    }

    cv.addEventListener("pointerdown", ev => {
      ev.preventDefault();
      cv.setPointerCapture(ev.pointerId);
      const pos = position(ev);
      const pts = state.curves[chan];
      let i = nearest(pos);

      if (i < 0 && pts.length < 10) {
        pts.push([Math.round(pos[0]), Math.round(pos[1])]);
        pts.sort((a, b) => a[0] - b[0]);
        i = nearest(pos);
      }

      dragging = i;
    });

    cv.addEventListener("pointermove", ev => {
      if (dragging < 0) return;
      const pts = state.curves[chan];
      const pos = position(ev);
      const p = pts[dragging];
      const first = dragging === 0, last = dragging === pts.length - 1;
      const lo = first ? 0 : pts[dragging - 1][0] + 2;
      const hi = last ? 255 : pts[dragging + 1][0] - 2;

      p[0] = Math.round(first ? Math.min(pos[0], hi) : last ? Math.max(pos[0], lo) : Math.min(hi, Math.max(lo, pos[0])));
      p[1] = Math.round(pos[1]);
      changed();
    });

    const stop = () => { dragging = -1; };
    cv.addEventListener("pointerup", stop);
    cv.addEventListener("pointercancel", stop);

    cv.addEventListener("dblclick", ev => {
      const pts = state.curves[chan];
      const i = nearest(position(ev));
      if (i > 0 && i < pts.length - 1) {
        pts.splice(i, 1);
        changed();
      }
    });

    root.querySelectorAll("[data-chan]").forEach(btn => {
      btn.addEventListener("click", () => {
        chan = btn.dataset.chan;
        root.querySelectorAll("[data-chan]").forEach(b => b.classList.toggle("on", b === btn));
        drawCurve();
      });
    });

    root.querySelector("[data-curve-reset]").addEventListener("click", () => {
      state.curves = freshCurves();
      changed();
    });

    // ----- color por tonos -----
    const sw = root.querySelector(".wlk-sw");
    let band = 0;

    NAMES.forEach((name, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = name;
      b.addEventListener("click", () => { band = i; syncBand(); });
      sw.appendChild(b);
    });

    function syncBand() {
      [...sw.children].forEach((b, i) => b.classList.toggle("on", i === band));
      root.querySelector("[data-band-name]").textContent = NAMES[band];
      root.querySelectorAll("[data-k]").forEach(input => {
        const v = state.hsl[band][input.dataset.k];
        input.value = v;
        input.nextElementSibling.textContent = v;
      });
    }

    root.querySelectorAll("[data-k]").forEach(input => {
      input.addEventListener("input", () => {
        state.hsl[band][input.dataset.k] = Number(input.value);
        input.nextElementSibling.textContent = input.value;
        changed();
      });
    });

    root.querySelector("[data-hsl-reset]").addEventListener("click", () => {
      state.hsl = freshHsl();
      syncBand();
      changed();
    });

    // ----- pestañas -----
    root.querySelectorAll("[data-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        root.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b === btn));
        root.querySelectorAll("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== btn.dataset.tab; });
        if (btn.dataset.tab === "curve") drawCurve(); else syncBand();
      });
    });

    // ----- redibujar -----
    let timer = null;

    const refresh = () => {
      drawCurve();
      syncBand();
      redraw();
      clearTimeout(timer);
      timer = setTimeout(drawHistogram, 120);
    };

    listeners.push(refresh);

    // El histograma sigue a la imagen mientras la editas o reproduces el video.
    setInterval(() => {
      if (root.offsetParent !== null) drawHistogram();
    }, options.interval || 500);

    drawCurve();
    syncBand();
    setTimeout(drawHistogram, 300);

    return root;
  }

  function mountPhoto() {
    const first = document.getElementById("brightness");
    const host = first && first.closest("label") && first.closest("label").parentElement;

    mount(host, {
      canvas: () => document.getElementById("photoCanvas"),
      redraw: () => { if (typeof renderPhoto === "function") renderPhoto(); },
      interval: 800
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountPhoto);
  else mountPhoto();

  // Presets submarinos compartidos por Foto y Video (una sola definición).
  const presets = {
    agua: {
      label: "Agua azul",
      values: { brightness: 1, contrast: 6, saturation: 4, red: 16, warmth: 12, tint: 0, dehaze: 8, shadows: 6, highlights: -10 }
    },
    rojos: {
      label: "Rojos vivos",
      values: { brightness: 1, contrast: 8, saturation: 8, red: 30, warmth: 6, tint: 3, dehaze: 4, highlights: -12 }
    }
  };

  window.wandersLook = {
    presets,
    state, active, curvesActive, hslActive,
    apply, tables, curveFilter, cube, reset, mount, changed, snapshot, restore
  };
})();
