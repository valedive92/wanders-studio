/* WANDERS STUDIO · Bitácora de buceo
   Arma una página HTML completa (sin servicios externos de pago) con los
   avistamientos de la colección marina, agrupada por destino y, dentro de
   cada destino, por especie. Solo construye el texto: quién la guarda,
   abre o comparte es wanders-ai.js. */

const esc = text => String(text ?? "").replace(/[&<>"']/g, ch => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[ch]));

const clean = text => {
  const v = String(text ?? "").trim();

  return /^(no determinad|desconocid|no disponible|sin datos)/i.test(v) ? "" : v;
};

const MONTHS = new Intl.DateTimeFormat("es-MX", {month: "long", year: "numeric"});
const DAYS = new Intl.DateTimeFormat("es-MX", {day: "numeric", month: "short", year: "numeric"});

function parse(date) {
  const d = new Date(date);

  return Number.isNaN(d.getTime()) ? null : d;
}

function period(dates) {
  const valid = dates.map(parse).filter(Boolean).sort((a, b) => a - b);

  if (!valid.length) return "";

  const first = MONTHS.format(valid[0]);
  const last = MONTHS.format(valid[valid.length - 1]);

  return first === last ? first : first + " – " + last;
}

const ICON = path =>
  '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#183B40" ' +
  'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  path + "</svg>";

const FISH = ICON('<path d="M2 12c3-6 9-8 13-3l5-3v12l-5-3c-4 5-10 3-13-3z"/><circle cx="7.5" cy="11" r=".9"/>');
const BULB = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#648C76" stroke-width="1.8" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px">' +
  '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>';

const CSS = `
*{box-sizing:border-box}
body{margin:0;background:#F4F3EE;color:#101D20;font-family:Montserrat,system-ui,sans-serif;line-height:1.5}
main{max-width:860px;margin:0 auto;padding:0 18px 48px}
.cover{background:#101D20;color:#F4F3EE;padding:64px 24px 48px;text-align:center}
.cover small{letter-spacing:.2em;color:#A4C3AD;font-size:12px}
.cover h1{font-size:34px;margin:14px 0 6px;font-weight:700}
.cover p{margin:4px 0;color:#A4C3AD}
.stats{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:28px}
.stats div{background:#183B40;border-radius:16px;padding:14px 22px;min-width:120px}
.stats b{display:block;font-size:26px;color:#F4F3EE}
.stats span{font-size:12px;color:#A4C3AD}
section.trip{margin-top:40px}
section.trip>h2{font-size:24px;margin:0;color:#183B40;border-bottom:2px solid #648C76;padding-bottom:6px}
section.trip>p{margin:6px 0 16px;color:#648C76;font-size:14px}
.sp{display:flex;gap:16px;background:#fff;border:1px solid #A4C3AD;border-radius:18px;padding:14px;margin:14px 0;break-inside:avoid;page-break-inside:avoid}
.sp .ph{flex:0 0 150px;height:150px;border-radius:12px;background:#A4C3AD;overflow:hidden;display:grid;place-items:center;font-size:40px}
.sp .ph img{width:100%;height:100%;object-fit:cover}
.sp h3{margin:0;font-size:18px;color:#183B40}
.sp em{display:block;color:#648C76;font-size:14px;margin-bottom:6px}
.sp .tag{display:inline-block;background:#F4F3EE;border:1px solid #A4C3AD;border-radius:999px;padding:1px 10px;font-size:12px;margin:0 6px 6px 0}
.sp ul{margin:6px 0 0;padding-left:18px;font-size:13px}
.sp p{margin:6px 0 0;font-size:13px}
footer{text-align:center;color:#648C76;font-size:12px;margin-top:40px}
@media(max-width:560px){.sp{flex-direction:column}.sp .ph{flex-basis:auto;width:100%;height:200px}.cover h1{font-size:26px}}
@media print{body{background:#fff}.cover{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

/* trips: [{place, species:[{common, scientific, family, category, habitat,
   curiosity, thumb(dataURL|""), sightings:[{date, depth, notes}]}]}] */
export function buildLogbook({title, owner, trips}) {
  const speciesTotal = trips.reduce((n, t) => n + t.species.length, 0);
  const sightingsTotal = trips.reduce(
    (n, t) => n + t.species.reduce((m, s) => m + s.sightings.length, 0), 0
  );
  const allDates = trips.flatMap(t => t.species.flatMap(s => s.sightings.map(x => x.date)));

  const body = trips.map(trip => {
    const dates = trip.species.flatMap(s => s.sightings.map(x => x.date));
    const cards = trip.species.map(sp => {
      const lines = sp.sightings.map(x => {
        const d = parse(x.date);
        const parts = [d ? DAYS.format(d) : "Sin fecha", clean(x.depth)]
          .filter(Boolean).join(" · ");

        return "<li>" + esc(parts) + (clean(x.notes) ? " — " + esc(x.notes) : "") + "</li>";
      }).join("");

      return `<article class="sp">
<div class="ph">${sp.thumb ? `<img src="${esc(sp.thumb)}" alt="${esc(sp.common)}">` : FISH}</div>
<div><h3>${esc(sp.common)}</h3>${clean(sp.scientific) ? `<em>${esc(sp.scientific)}</em>` : ""}
${clean(sp.category) ? `<span class="tag">${esc(sp.category)}</span>` : ""}${clean(sp.family) ? `<span class="tag">${esc(sp.family)}</span>` : ""}
${clean(sp.habitat) ? `<p><b>Hábitat:</b> ${esc(sp.habitat)}</p>` : ""}
<ul>${lines}</ul>
${clean(sp.curiosity) ? `<p>${BULB} ${esc(sp.curiosity)}</p>` : ""}</div></article>`;
    }).join("");

    return `<section class="trip"><h2>${esc(trip.place)}</h2>
<p>${esc(trip.sites ? trip.sites + " · " : "")}${esc(period(dates))}${period(dates) ? " · " : ""}${trip.species.length} especie${trip.species.length === 1 ? "" : "s"}</p>${cards}</section>`;
  }).join("");

  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap">
<style>${CSS}</style></head><body>
<header class="cover"><small>BITÁCORA DE BUCEO</small><h1>${esc(title)}</h1>
${owner ? `<p>${esc(owner)}</p>` : ""}<p>${esc(period(allDates))}</p>
<div class="stats"><div><b>${speciesTotal}</b><span>especies</span></div><div><b>${sightingsTotal}</b><span>avistamientos</span></div><div><b>${trips.length}</b><span>viajes y destinos</span></div></div></header>
<main>${body}<footer>Hecho con Wanders Studio · Las identificaciones con IA pueden contener errores.</footer></main></body></html>`;
}
