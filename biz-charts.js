/* ==========================================
   WANDERS — NEGOCIO · utilidades compartidas
   Formato de dinero y números, fechas, tarjetas de cifras y gráficas SVG
   sencillas (solo con la paleta de Wanders). Las usan las pestañas de
   estadísticas, colaboraciones, finanzas y resumen.
========================================== */

(() => {
  "use strict";

  const CURRENCIES = ["MXN", "USD", "EUR"];
  const INK = "#183B40";
  const MID = "#648C76";
  const SOFT = "#A4C3AD";
  const BG = "#F4F3EE";

  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };

  function money(amount, currency) {
    const n = Number(amount) || 0;
    const cur = currency || "MXN";

    try {
      return new Intl.NumberFormat("es-MX", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n) + (cur === "MXN" ? "" : " " + cur);
    } catch (_) {
      return Math.round(n).toLocaleString("es-MX") + " " + cur;
    }
  }

  function int(value) {
    const n = Number(value) || 0;
    if (Math.abs(n) >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + " M";
    if (Math.abs(n) >= 10000) return Math.round(n / 1000) + " mil";
    return Math.round(n).toLocaleString("es-MX");
  }

  function pct(value, digits = 1) {
    return (Number(value) || 0).toFixed(digits).replace(/\.0+$/, "") + " %";
  }

  function change(now, before) {
    if (!before) return now ? "nuevo" : "—";
    const d = ((now - before) / before) * 100;
    return (d >= 0 ? "+" : "") + Math.round(d) + " %";
  }

  const pad = n => String(n).padStart(2, "0");
  const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => iso(new Date());
  const monthKey = date => String(date || "").slice(0, 7);

  function addDays(date, days) {
    const d = date ? new Date(date + "T12:00:00") : new Date();
    d.setDate(d.getDate() + days);
    return iso(d);
  }

  function weekStart(date) {
    const d = new Date(date + "T12:00:00");
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return iso(d);
  }

  const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

  function shortDate(date) {
    if (!date) return "—";
    const [y, m, d] = date.split("-").map(Number);
    return d + " " + MONTHS[m - 1] + (y !== new Date().getFullYear() ? " " + y : "");
  }

  function monthLabel(key) {
    const [y, m] = key.split("-").map(Number);
    return MONTHS[m - 1] + " " + String(y).slice(2);
  }

  function sum(list, fn) {
    return list.reduce((a, x) => a + (Number(fn(x)) || 0), 0);
  }

  // Totales agrupados por moneda: { MXN: 1200, USD: 50 }
  function byCurrency(list, amountFn) {
    const out = {};
    list.forEach(x => { const c = x.currency || "MXN"; out[c] = (out[c] || 0) + (Number(amountFn(x)) || 0); });
    return out;
  }

  function moneyMap(map) {
    const keys = Object.keys(map).filter(k => map[k]);
    return keys.length ? keys.map(k => money(map[k], k)).join(" + ") : money(0, "MXN");
  }

  // Tarjeta de cifra
  function kpi(label, value, sub) {
    const box = el("div", undefined, "bz-kpi");
    box.append(el("small", label), el("strong", String(value)));
    if (sub) box.append(el("span", sub));
    return box;
  }

  function kpiRow(items) {
    const row = el("div", undefined, "bz-kpis");
    items.forEach(([l, v, s]) => row.append(kpi(l, v, s)));
    return row;
  }

  const NS = "http://www.w3.org/2000/svg";

  function svg(w, h) {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 " + w + " " + h);
    s.setAttribute("width", "100%");
    s.setAttribute("role", "img");
    s.style.cssText = "display:block;max-width:100%;height:auto";
    return s;
  }

  function node(tag, attrs, text) {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    if (text !== undefined) n.textContent = text;
    return n;
  }

  // Barras verticales. items: [{label, value}]
  function bars(items, opts = {}) {
    const w = 360, h = opts.height || 150, padL = 6, padB = 22, padT = 16;
    const s = svg(w, h);
    s.setAttribute("aria-label", opts.title || "Gráfica de barras");
    const max = Math.max(1, ...items.map(i => i.value));
    const slot = (w - padL * 2) / Math.max(1, items.length);
    const bw = Math.min(34, slot * 0.62);

    s.append(node("line", { x1: padL, x2: w - padL, y1: h - padB, y2: h - padB, stroke: SOFT, "stroke-width": 1 }));

    items.forEach((it, i) => {
      const bh = Math.round(((h - padB - padT) * it.value) / max);
      const x = padL + slot * i + (slot - bw) / 2;
      const y = h - padB - bh;
      s.append(node("rect", { x, y, width: bw, height: Math.max(it.value ? 2 : 0, bh), rx: 4, fill: it.alt ? MID : INK }));
      if (items.length <= 14) s.append(node("text", { x: x + bw / 2, y: Math.max(10, y - 3), "text-anchor": "middle", "font-size": 9, fill: INK }, opts.format ? opts.format(it.value) : int(it.value)));
      if (items.length <= 16 || i % Math.ceil(items.length / 10) === 0) {
        s.append(node("text", { x: x + bw / 2, y: h - 7, "text-anchor": "middle", "font-size": 8.5, fill: MID }, it.label));
      }
    });

    return s;
  }

  // Línea. items: [{label, value}]
  function line(items, opts = {}) {
    const w = 360, h = opts.height || 150, padL = 8, padR = 8, padB = 22, padT = 14;
    const s = svg(w, h);
    s.setAttribute("aria-label", opts.title || "Gráfica de línea");

    if (items.length < 2) {
      s.append(node("text", { x: w / 2, y: h / 2, "text-anchor": "middle", "font-size": 11, fill: MID }, "Necesitas al menos 2 puntos"));
      return s;
    }

    const vals = items.map(i => i.value);
    const min = Math.min(...vals), max = Math.max(...vals);
    const span = Math.max(1, max - min);
    const x = i => padL + ((w - padL - padR) * i) / (items.length - 1);
    const y = v => padT + (h - padT - padB) * (1 - (v - min) / span);

    s.append(node("line", { x1: padL, x2: w - padR, y1: h - padB, y2: h - padB, stroke: SOFT, "stroke-width": 1 }));
    s.append(node("polyline", { points: items.map((it, i) => x(i) + "," + y(it.value)).join(" "), fill: "none", stroke: INK, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    items.forEach((it, i) => s.append(node("circle", { cx: x(i), cy: y(it.value), r: 2.6, fill: BG, stroke: INK, "stroke-width": 1.5 })));

    const last = items[items.length - 1];
    s.append(node("text", { x: w - padR, y: Math.max(10, y(last.value) - 6), "text-anchor": "end", "font-size": 10, fill: INK }, int(last.value)));
    s.append(node("text", { x: padL, y: h - 7, "font-size": 8.5, fill: MID }, items[0].label));
    s.append(node("text", { x: w - padR, y: h - 7, "text-anchor": "end", "font-size": 8.5, fill: MID }, last.label));

    return s;
  }

  // Barras horizontales con etiqueta. items: [{label, value, note}]
  function hbars(items, opts = {}) {
    const box = el("div", undefined, "bz-hbars");
    const max = Math.max(1, ...items.map(i => i.value));

    items.forEach(it => {
      const row = el("div", undefined, "bz-hrow");
      const head = el("div", undefined, "bz-hhead");
      head.append(el("span", it.label), el("b", opts.format ? opts.format(it.value) : int(it.value)));
      const bar = el("div", undefined, "bz-hbar");
      const fill = el("i");
      fill.style.width = Math.round((it.value / max) * 100) + "%";
      bar.append(fill);
      row.append(head, bar);
      if (it.note) row.append(el("small", it.note));
      box.append(row);
    });

    if (!items.length) box.append(el("p", opts.empty || "Sin datos todavía.", "pl-note"));

    return box;
  }

  function card(title, ...children) {
    const c = el("div", undefined, "pl-card");
    if (title) c.append(el("h3", title));
    children.forEach(x => { if (x) c.append(x); });
    return c;
  }

  function style() {
    if (document.getElementById("bzStyle")) return;
    const s = document.createElement("style");
    s.id = "bzStyle";
    s.textContent = `
      #planner .bz-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px}
      #planner .bz-kpi{border:1px solid #A4C3AD;border-radius:14px;padding:10px 12px;background:#F4F3EE;display:grid;gap:2px}
      #planner .bz-kpi small{color:#648C76;font-size:11px}
      #planner .bz-kpi strong{font-size:20px;color:#183B40}
      #planner .bz-kpi span{font-size:11px;color:#648C76}
      #planner .bz-hbars{display:grid;gap:8px}
      #planner .bz-hhead{display:flex;justify-content:space-between;font-size:12px;gap:8px}
      #planner .bz-hbar{height:8px;border-radius:6px;background:#A4C3AD;overflow:hidden}
      #planner .bz-hbar i{display:block;height:100%;background:#183B40}
      #planner .bz-hrow small{font-size:11px;color:#648C76}
      #planner .bz-seg{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}
      #planner .bz-seg button{min-height:36px;padding:0 12px;border-radius:10px;border:1px solid #648C76;background:#F4F3EE;color:#183B40}
      #planner .bz-seg button.on{background:#183B40!important;color:#F4F3EE!important}
      #planner .bz-table{width:100%;border-collapse:collapse;font-size:12px}
      #planner .bz-table td,#planner .bz-table th{padding:6px 4px;border-bottom:1px solid #A4C3AD;text-align:left;vertical-align:top}
      #planner .bz-table th{color:#648C76;font-weight:600}
      #planner .bz-badge{display:inline-block;padding:2px 8px;border-radius:8px;font-size:11px;border:1px solid #648C76}
      #planner .bz-badge.ok{background:#183B40;color:#F4F3EE}
      #planner .bz-badge.warn{background:#A4C3AD;color:#101D20}
    `;
    document.head.appendChild(s);
  }

  style();

  window.wandersBiz = {
    CURRENCIES, money, int, pct, change, iso, today, addDays, weekStart, monthKey, shortDate, monthLabel,
    sum, byCurrency, moneyMap, kpi, kpiRow, bars, line, hbars, card
  };
})();
