/* ==========================================
   WANDERS — NEGOCIO · Media kit
   Una página lista para enviar a marcas: quién eres, tu audiencia,
   colaboraciones anteriores, servicios y tarifas (si quieres mostrarlas).
   Se abre en una pestaña nueva: ahí eliges “Imprimir → Guardar como PDF”.
   Las cifras de audiencia se pueden rellenar desde tus estadísticas.
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;
  const P = () => window.wandersPlanner;
  const B = () => window.wandersBiz;
  let U = null;
  const ID = "mediakit";

  function ok() {
    if (!U && P()) U = P().ui;
    return Boolean(U && O() && B());
  }

  const esc = s => String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lines = s => String(s || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean);

  function kit() {
    return Object.assign({
      id: ID, name: "", handle: "", tagline: "", bio: "", location: "", email: "", web: "",
      followers: "", reach: "", er: "", topCountries: "", ageRange: "", genderSplit: "",
      highlights: "", brandsManual: "", showRates: true, showBrands: true, photos: []
    }, O().get("settings", ID) || {});
  }

  function suggestedFromStats() {
    const M = window.wandersMetrics;

    if (!M) return {};

    const acc = M.accountSeries();
    const { s } = M.overview(90);
    const out = {};

    if (acc.length) out.followers = acc[acc.length - 1].followers;
    if (s.n) {
      out.reach = Math.round(s.reach / s.n);
      out.er = s.reach ? Number(((s.inter / s.reach) * 100).toFixed(1)) : "";
    }

    return out;
  }

  function collaborationNames() {
    if (!window.wandersDeals) return [];
    const names = new Set();
    window.wandersDeals.deals().filter(d => ["entregada", "pagada", "curso"].includes(d.stage)).forEach(d => {
      const b = window.wandersDeals.brandOf(d.brandId);
      if (b) names.add(b.name);
    });
    return [...names];
  }

  // ---------- documento ----------

  function build(k) {
    const brands = [...(k.showBrands ? collaborationNames() : []), ...lines(k.brandsManual)];
    const uniq = [...new Set(brands)];
    const rates = k.showRates ? O().list("rates").sort((a, b) => a.name.localeCompare(b.name)) : [];
    const stat = (label, value, suffix) => (value === "" || value === undefined ? "" : `<div class="st"><b>${esc(B().int(value))}${suffix || ""}</b><span>${esc(label)}</span></div>`);

    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Media kit · ${esc(k.name || "Wanders by Vale")}</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700&display=swap" rel="stylesheet">
<style>
@page{size:A4;margin:14mm}
*{box-sizing:border-box}
body{margin:0;font-family:Montserrat,Arial,sans-serif;color:#101D20;background:#F4F3EE;line-height:1.55}
.wrap{max-width:820px;margin:0 auto;padding:28px 22px 60px}
header{background:#183B40;color:#F4F3EE;border-radius:22px;padding:34px 28px}
header small{letter-spacing:.18em;text-transform:uppercase;color:#A4C3AD;font-size:11px}
h1{margin:6px 0 4px;font-size:34px}
header p{margin:0;color:#A4C3AD}
h2{font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#648C76;margin:30px 0 10px;border-bottom:1px solid #A4C3AD;padding-bottom:6px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
.st{border:1px solid #A4C3AD;border-radius:14px;padding:14px;text-align:center;background:#fff}
.st b{display:block;font-size:24px;color:#183B40}
.st span{font-size:12px;color:#648C76}
.photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px}
.photos img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:12px}
ul{margin:0;padding-left:20px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden}
td,th{padding:10px 12px;border-bottom:1px solid #A4C3AD;text-align:left;font-size:14px;vertical-align:top}
th{background:#A4C3AD;color:#101D20}
.brands span{display:inline-block;border:1px solid #648C76;border-radius:20px;padding:4px 12px;margin:3px 4px 3px 0;font-size:13px}
footer{margin-top:34px;padding:20px;border-radius:16px;background:#183B40;color:#F4F3EE}
footer a{color:#A4C3AD}
.bar{position:sticky;top:0;background:#101D20;padding:10px;text-align:center}
.bar button{font:600 14px Montserrat,Arial,sans-serif;padding:10px 18px;border-radius:10px;border:0;background:#A4C3AD;color:#101D20;cursor:pointer}
@media print{.bar{display:none}body{background:#fff}}
</style></head><body>
<div class="bar"><button onclick="window.print()">Imprimir o guardar como PDF</button></div>
<div class="wrap">
<header><small>Media kit</small><h1>${esc(k.name || "Tu nombre")}</h1><p>${esc(k.tagline)}${k.handle ? " · " + esc(k.handle) : ""}${k.location ? " · " + esc(k.location) : ""}</p></header>
${k.bio ? `<h2>Sobre mí</h2><p>${esc(k.bio).replace(/\n/g, "<br>")}</p>` : ""}
${k.photos && k.photos.length ? `<h2>Mi trabajo</h2><div class="photos">${k.photos.map(p => `<img src="${esc(p)}" alt="">`).join("")}</div>` : ""}
${(k.followers !== "" || k.reach !== "" || k.er !== "") ? `<h2>Audiencia</h2><div class="stats">${stat("seguidores", k.followers)}${stat("alcance medio por publicación", k.reach)}${k.er === "" ? "" : `<div class="st"><b>${esc(k.er)} %</b><span>tasa de interacción</span></div>`}</div>` : ""}
${(k.topCountries || k.ageRange || k.genderSplit) ? `<p>${[k.topCountries && "Países principales: " + esc(k.topCountries), k.ageRange && "Edad: " + esc(k.ageRange), k.genderSplit && "Género: " + esc(k.genderSplit)].filter(Boolean).join(" · ")}</p>` : ""}
${lines(k.highlights).length ? `<h2>Lo que me distingue</h2><ul>${lines(k.highlights).map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
${uniq.length ? `<h2>Han trabajado conmigo</h2><div class="brands">${uniq.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
${rates.length ? `<h2>Servicios y tarifas</h2><table><tr><th>Servicio</th><th>Incluye</th><th>Tarifa</th></tr>${rates.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.notes)}</td><td>${esc(B().money(r.price, r.currency))} ${esc(r.unit)}</td></tr>`).join("")}</table>` : ""}
<footer><b>Trabajemos juntos</b><br>${k.email ? `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a><br>` : ""}${k.web ? `<a href="${esc(k.web)}">${esc(k.web)}</a>` : ""}${k.handle ? `<br>${esc(k.handle)}` : ""}</footer>
</div></body></html>`;
  }

  function openKit(k) {
    const html = build(k);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const win = window.open(url, "_blank");

    if (!win) {
      const a = document.createElement("a");
      a.href = url;
      a.download = "media-kit.html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      U.toast("Tu navegador bloqueó la ventana: se descargó el archivo media-kit.html. Ábrelo e imprime como PDF.");
    }

    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function kitText(k) {
    const out = ["MEDIA KIT", k.name + (k.handle ? " (" + k.handle + ")" : ""), k.tagline, "", k.bio, ""];
    if (k.followers !== "") out.push("Seguidores: " + k.followers);
    if (k.reach !== "") out.push("Alcance medio por publicación: " + k.reach);
    if (k.er !== "") out.push("Tasa de interacción: " + k.er + " %");
    if (k.topCountries) out.push("Países: " + k.topCountries);
    lines(k.highlights).forEach(x => out.push("- " + x));
    if (k.showRates) O().list("rates").forEach(r => out.push("Tarifa · " + r.name + ": " + B().money(r.price, r.currency) + " " + (r.unit || "")));
    if (k.email) out.push("Contacto: " + k.email);
    return out.filter(x => x !== undefined).join("\n");
  }

  // ---------- pantalla ----------

  function renderKit(body) {
    const k = kit();
    const form = U.el("div", undefined, "pl-form");
    const f = {};
    const text = (key, label, ph) => { f[key] = U.input("text", k[key], ph); form.append(U.field(label, f[key])); };
    const area = (key, label, rows, ph) => { f[key] = U.textarea(k[key], rows, ph); form.append(U.field(label, f[key])); };
    const num = (key, label, ph) => { f[key] = U.input("number", k[key], ph); f[key].inputMode = "decimal"; form.append(U.field(label, f[key])); };

    text("name", "Nombre", "Tu nombre o el de tu marca");
    text("handle", "Usuario de Instagram", "@usuario");
    text("tagline", "Frase que te describe", "Ej. Fotógrafa submarina y buzo");
    text("location", "Ubicación", "Ciudad, país");
    area("bio", "Sobre ti", 4, "Quién eres, qué haces y por qué te siguen.");
    text("email", "Correo de contacto", "correo@ejemplo.com");
    text("web", "Sitio web", "https://…");

    const auto = U.button("Rellenar cifras desde mis estadísticas", "pl-mini", () => {
      const s = suggestedFromStats();
      Object.entries(s).forEach(([key, v]) => { if (f[key] && v !== "") f[key].value = v; });
      U.toast(Object.keys(s).length ? "Cifras actualizadas. Revísalas y guarda." : "Aún no hay estadísticas que usar.");
    });
    form.append(U.el("strong", "Audiencia"), auto);
    num("followers", "Seguidores", "4200");
    num("reach", "Alcance medio por publicación", "1800");
    num("er", "Tasa de interacción (%)", "5.2");
    text("topCountries", "Países principales", "México 60 %, EE. UU. 15 %");
    text("ageRange", "Edad principal", "25–34");
    text("genderSplit", "Género", "55 % mujeres");

    area("highlights", "Lo que te distingue (una cosa por línea)", 4, "Más de 300 inmersiones documentadas\nColor real bajo el agua");
    area("brandsManual", "Marcas con las que ya trabajaste (una por línea)", 3, "Se suman a las de tus colaboraciones entregadas");

    const opts = U.el("div", undefined, "pl-checks");
    const rateBox = U.input("checkbox", ""); rateBox.checked = k.showRates;
    const brandBox = U.input("checkbox", ""); brandBox.checked = k.showBrands;
    const l1 = U.el("label"); l1.append(rateBox, document.createTextNode("Mostrar mis tarifas"));
    const l2 = U.el("label"); l2.append(brandBox, document.createTextNode("Mostrar marcas de mis colaboraciones"));
    opts.append(l1, l2);
    form.append(opts);

    let photos = (k.photos || []).slice();
    const photoBox = U.el("div");
    photoBox.style.cssText = "display:flex;gap:6px;flex-wrap:wrap";
    const drawPhotos = () => {
      photoBox.replaceChildren();
      photos.forEach((p, i) => {
        const wrap = U.el("span");
        wrap.style.cssText = "position:relative";
        const im = U.el("img");
        im.src = p;
        im.style.cssText = "width:70px;height:90px;object-fit:cover;border-radius:8px";
        const x = U.button("×", "pl-mini", () => { photos.splice(i, 1); drawPhotos(); });
        x.style.cssText += ";position:absolute;top:0;right:0;padding:0 6px";
        wrap.append(im, x);
        photoBox.append(wrap);
      });
    };
    drawPhotos();
    const file = U.input("file", "");
    file.accept = "image/*";
    file.multiple = true;
    file.onchange = async () => {
      for (const fl of [...file.files].slice(0, 4 - photos.length)) photos.push(await U.thumbFromFile(fl, 520));
      drawPhotos();
    };
    form.append(U.el("strong", "Fotos (hasta 4)"), photoBox, file);

    const save = () => {
      const data = Object.assign({}, k, { photos, showRates: rateBox.checked, showBrands: brandBox.checked });
      Object.entries(f).forEach(([key, node]) => { data[key] = node.type === "number" ? (node.value === "" ? "" : Number(node.value)) : node.value.trim(); });
      return O().put("settings", data);
    };

    const actions = U.el("div", undefined, "pl-row");
    actions.append(
      U.button("Guardar", "pl-small pl-primary", () => { save(); U.toast("Media kit guardado."); }),
      U.button("Ver media kit (PDF)", "pl-small", () => openKit(save())),
      U.button("Copiar como texto", "pl-small", async () => { U.toast((await U.copyText(kitText(save()))) ? "Texto copiado" : "No pude copiar"); })
    );

    body.append(U.el("p", "Llena lo que quieras: lo que dejes vacío no aparece. Guarda y abre “Ver media kit” para imprimirlo como PDF.", "pl-note"), form, actions);
  }

  function init() {
    if (!ok() || !document.getElementById("planner")) return false;
    P().addTab("mediakit", "Media kit", renderKit, 50, "business");
    return true;
  }

  function start() {
    if (init()) return;
    let tries = 0;
    const timer = setInterval(() => { if (init() || ++tries > 40) clearInterval(timer); }, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.wandersMediaKit = { build, kit, kitText };
})();
