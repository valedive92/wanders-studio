/* ==========================================
   WANDERS — NEGOCIO · Marcas y colaboraciones
   Marcas (contactos), negociaciones por etapa, entregables ligados al
   calendario editorial y pagos de cada colaboración.
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;
  const P = () => window.wandersPlanner;
  const B = () => window.wandersBiz;
  let U = null;
  let view = "deals";
  let detail = "";

  const STAGES = [
    ["contacto", "Primer contacto"],
    ["propuesta", "Propuesta enviada"],
    ["negociacion", "En negociación"],
    ["acordada", "Acordada"],
    ["curso", "En curso"],
    ["entregada", "Entregada"],
    ["pagada", "Pagada"],
    ["perdida", "No se dio"]
  ];
  const STAGE_LABEL = Object.fromEntries(STAGES);
  const CLOSED = ["pagada", "perdida"];
  const BRAND_STATUS = [["prospecto", "Prospecto"], ["contactada", "Contactada"], ["activa", "Activa"], ["pausa", "En pausa"], ["descartada", "Descartada"]];
  const DELIVERABLE_TYPES = ["Reel", "Publicación", "Carrusel", "Historias", "Foto para la marca", "Otro"];
  const D_STATUS = [["pendiente", "Pendiente"], ["produccion", "En producción"], ["entregado", "Entregado"], ["aprobado", "Aprobado"]];

  function ok() {
    if (!U && P()) U = P().ui;
    return Boolean(U && O() && B());
  }

  const brands = () => O().list("brands").sort((a, b) => a.name.localeCompare(b.name));
  const brandOf = id => (id ? O().get("brands", id) : null);
  const deals = () => O().list("deals");
  const deliverablesOf = id => O().list("deliverables").filter(d => d.dealId === id).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const paymentsOf = id => O().list("payments").filter(p => p.dealId === id).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));

  // ---------- marcas ----------

  function editBrand(brand, done) {
    const base = Object.assign({ id: "", name: "", contact: "", email: "", phone: "", instagram: "", web: "", status: "prospecto", notes: "" }, brand);
    const form = U.el("div", undefined, "pl-form");
    const name = U.input("text", base.name, "Nombre de la marca");
    const contact = U.input("text", base.contact, "Persona de contacto");
    const email = U.input("email", base.email, "correo@marca.com");
    const phone = U.input("tel", base.phone, "Teléfono o WhatsApp");
    const ig = U.input("text", base.instagram, "@usuario");
    const web = U.input("url", base.web, "https://…");
    const status = U.select(BRAND_STATUS, base.status);
    const notes = U.textarea(base.notes, 3, "Notas: qué venden, cómo los conociste…");

    form.append(U.field("Marca", name), U.field("Contacto", contact), U.field("Correo", email), U.field("Teléfono", phone),
      U.field("Instagram", ig), U.field("Sitio web", web), U.field("Estado", status), U.field("Notas", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!name.value.trim()) { U.toast("Escribe el nombre de la marca."); return false; }
      const saved = O().put("brands", Object.assign({}, base, { name: name.value.trim(), contact: contact.value.trim(), email: email.value.trim(), phone: phone.value.trim(), instagram: ig.value.trim(), web: web.value.trim(), status: status.value, notes: notes.value.trim() }));
      if (done) done(saved);
    }]];

    if (base.id) {
      buttons.splice(1, 0, ["Quitar", false, () => O().remove("brands", base.id)]);
    }

    window.wandersSimpleModal(base.id ? "Editar marca" : "Nueva marca", form, buttons);
  }

  function brandCard(b) {
    const card = U.el("div", undefined, "pl-card");
    const mine = deals().filter(d => d.brandId === b.id);
    const open = mine.filter(d => !CLOSED.includes(d.stage));
    card.append(U.el("h3", b.name), U.el("p", (BRAND_STATUS.find(s => s[0] === b.status) || ["", b.status])[1] + " · " + mine.length + " colaboración(es)" + (open.length ? ", " + open.length + " abierta(s)" : ""), "pl-note"));
    if (b.contact || b.email || b.phone) card.append(U.el("p", [b.contact, b.email, b.phone].filter(Boolean).join(" · ")));
    if (b.instagram) card.append(U.el("p", b.instagram, "pl-note"));
    if (b.notes) card.append(U.el("p", b.notes, "pl-note"));
    const row = U.el("div", undefined, "pl-row");
    row.append(U.button("+ Colaboración", "pl-small pl-primary", () => editDeal({ brandId: b.id })));

    if (b.email) {
      const a = U.el("a", "Escribir correo", "pl-small");
      a.href = "mailto:" + b.email;
      a.style.cssText = "display:inline-flex;align-items:center;text-decoration:none;color:#183B40";
      row.append(a);
    }

    row.append(U.button("Editar", "pl-small", () => editBrand(b)));
    card.append(row);
    return card;
  }

  // ---------- negociaciones ----------

  function editDeal(deal) {
    const base = Object.assign({ id: "", brandId: "", title: "", stage: "contacto", value: "", currency: "MXN", start: "", end: "", nextStep: "", nextDate: "", notes: "" }, deal);
    const form = U.el("div", undefined, "pl-form");
    const brand = U.select([["", "Elige la marca"], ...brands().map(b => [b.id, b.name]), ["__new", "+ Otra marca (escribir abajo)"]], base.brandId);
    const newBrand = U.input("text", "", "Nombre de la marca nueva");
    const title = U.input("text", base.title, "Ej. 3 reels de lanzamiento");
    const stage = U.select(STAGES, base.stage);
    const value = U.input("number", base.value, "Monto total");
    value.min = "0";
    value.inputMode = "decimal";
    const currency = U.select(B().CURRENCIES, base.currency);
    const start = U.input("date", base.start);
    const end = U.input("date", base.end);
    const nextStep = U.input("text", base.nextStep, "Ej. Enviar propuesta con tarifas");
    const nextDate = U.input("date", base.nextDate);
    const notes = U.textarea(base.notes, 3, "Condiciones, exclusividad, derechos de uso…");

    form.append(U.field("Marca", brand), newBrand, U.field("Colaboración", title), U.field("Etapa", stage), U.field("Monto", value), U.field("Moneda", currency),
      U.field("Inicio", start), U.field("Fin o entrega final", end), U.field("Siguiente paso", nextStep), U.field("Fecha del siguiente paso", nextDate), U.field("Notas", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      let brandId = brand.value;

      if (brandId === "__new" || (!brandId && newBrand.value.trim())) {
        if (!newBrand.value.trim()) { U.toast("Escribe el nombre de la marca nueva."); return false; }
        brandId = O().put("brands", { name: newBrand.value.trim(), contact: "", email: "", phone: "", instagram: "", web: "", status: "contactada", notes: "" }).id;
      }

      if (!brandId && !title.value.trim()) { U.toast("Elige una marca o escribe un título."); return false; }

      const saved = O().put("deals", Object.assign({}, base, {
        brandId, title: title.value.trim() || (brandOf(brandId) ? "Colaboración con " + brandOf(brandId).name : "Colaboración"),
        stage: stage.value, value: Number(value.value) || 0, currency: currency.value, start: start.value, end: end.value,
        nextStep: nextStep.value.trim(), nextDate: nextDate.value, notes: notes.value.trim()
      }));

      if (!base.id) { detail = saved.id; view = "deals"; P().render(); }
    }]];

    if (base.id) {
      buttons.splice(1, 0, ["Quitar", false, () => {
        window.wandersSimpleModal("¿Quitar esta colaboración?", U.el("p", "Se quita la colaboración. Sus entregables y pagos no se borran: se pueden recuperar desde la copia."), [
          ["Cancelar", false], ["Sí, quitar", true, () => { O().remove("deals", base.id); detail = ""; }]
        ]);
      }]);
    }

    window.wandersSimpleModal(base.id ? "Editar colaboración" : "Nueva colaboración", form, buttons);
  }

  function dealProgress(d) {
    const dl = deliverablesOf(d.id);
    const done = dl.filter(x => ["entregado", "aprobado"].includes(x.status)).length;
    return { total: dl.length, done };
  }

  function dealCard(d) {
    const card = U.el("div", undefined, "pl-card");
    const b = brandOf(d.brandId);
    card.append(U.el("h3", d.title), U.el("p", (b ? b.name : "Sin marca") + (d.value ? " · " + B().money(d.value, d.currency) : ""), "pl-note"));
    const pr = dealProgress(d);
    const pays = paymentsOf(d.id);
    const bits = [];

    if (pr.total) bits.push("Entregables " + pr.done + "/" + pr.total);
    if (pays.length) bits.push("Pagos " + pays.filter(p => p.status === "pagado").length + "/" + pays.length);
    if (d.end) bits.push("entrega " + B().shortDate(d.end));
    if (bits.length) card.append(U.el("p", bits.join(" · "), "pl-prog"));

    if (d.nextStep) {
      const late = d.nextDate && d.nextDate < B().today() && !CLOSED.includes(d.stage);
      const p = U.el("p");
      p.append(U.el("span", late ? "Atrasado" : "Siguiente", "bz-badge " + (late ? "warn" : "")), document.createTextNode(" " + d.nextStep + (d.nextDate ? " · " + B().shortDate(d.nextDate) : "")));
      card.append(p);
    }

    const row = U.el("div", undefined, "pl-row");
    row.append(U.button("Abrir", "pl-small pl-primary", () => { detail = d.id; P().render(); }));
    const i = STAGES.findIndex(s => s[0] === d.stage);

    if (i >= 0 && i < STAGES.length - 2) {
      row.append(U.button("→ " + STAGES[i + 1][1], "pl-small", () => O().put("deals", Object.assign({}, d, { stage: STAGES[i + 1][0] }))));
    }

    card.append(row);
    return card;
  }

  function createPostFor(dl, deal) {
    const b = brandOf(deal.brandId);
    const post = O().put("posts", P().newPost({
      title: dl.title + (b ? " · " + b.name : ""),
      date: dl.due || B().today(),
      format: /reel/i.test(dl.type) ? "Reel" : /carrusel/i.test(dl.type) ? "Carrusel" : /historia/i.test(dl.type) ? "Historia" : "Foto",
      note: "Entregable de colaboración: " + deal.title + (b ? " (" + b.name + ")" : "") + ".",
      stage: "idea"
    }));
    O().put("deliverables", Object.assign({}, dl, { postId: post.id }));
    U.toast("Publicación creada en el calendario.");
  }

  function editDeliverable(dl, deal) {
    const base = Object.assign({ id: "", dealId: deal.id, title: "", type: "Reel", due: "", status: "pendiente", notes: "", postId: "" }, dl);
    const form = U.el("div", undefined, "pl-form");
    const title = U.input("text", base.title, "Ej. Reel de unboxing");
    const type = U.select(DELIVERABLE_TYPES, base.type);
    const due = U.input("date", base.due);
    const status = U.select(D_STATUS, base.status);
    const notes = U.textarea(base.notes, 2, "Requisitos: hashtags, etiqueta, guion aprobado…");

    form.append(U.field("Entregable", title), U.field("Tipo", type), U.field("Fecha límite", due), U.field("Estado", status), U.field("Notas", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!title.value.trim()) { U.toast("Escribe qué vas a entregar."); return false; }
      O().put("deliverables", Object.assign({}, base, { title: title.value.trim(), type: type.value, due: due.value, status: status.value, notes: notes.value.trim() }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("deliverables", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar entregable" : "Nuevo entregable", form, buttons);
  }

  function renderDetail(body) {
    const d = O().get("deals", detail);

    if (!d) { detail = ""; P().render(); return; }

    const b = brandOf(d.brandId);
    body.append(U.button("← Volver", "pl-small", () => { detail = ""; P().render(); }));

    const head = U.el("div", undefined, "pl-card");
    head.append(U.el("h3", d.title), U.el("p", (b ? b.name : "Sin marca") + (d.value ? " · " + B().money(d.value, d.currency) : ""), "pl-note"));
    const stage = U.select(STAGES, d.stage);
    stage.onchange = () => O().put("deals", Object.assign({}, d, { stage: stage.value }));
    head.append(U.field("Etapa", stage));
    if (d.start || d.end) head.append(U.el("p", "Del " + (d.start ? B().shortDate(d.start) : "?") + " al " + (d.end ? B().shortDate(d.end) : "?"), "pl-note"));
    if (d.nextStep) head.append(U.el("p", "Siguiente paso: " + d.nextStep + (d.nextDate ? " (" + B().shortDate(d.nextDate) + ")" : "")));
    if (d.notes) head.append(U.el("p", d.notes, "pl-note"));
    const row = U.el("div", undefined, "pl-row");
    row.append(U.button("Editar", "pl-small", () => editDeal(d)));
    row.append(U.button("Copiar resumen", "pl-small", async () => { U.toast((await U.copyText(dealText(d))) ? "Resumen copiado" : "No pude copiar"); }));
    head.append(row);
    body.append(head);

    // Entregables
    const dl = deliverablesOf(d.id);
    const dcard = U.el("div", undefined, "pl-card");
    dcard.append(U.el("h3", "Entregables (" + dl.filter(x => ["entregado", "aprobado"].includes(x.status)).length + "/" + dl.length + ")"));

    dl.forEach(x => {
      const r = U.el("div", undefined, "pl-row");
      const late = x.due && x.due < B().today() && !["entregado", "aprobado"].includes(x.status);
      r.append(U.el("span", x.title + " · " + x.type + (x.due ? " · " + B().shortDate(x.due) : ""), "pl-note"), U.el("span", (D_STATUS.find(s => s[0] === x.status) || ["", x.status])[1], "bz-badge " + (late ? "warn" : x.status === "pendiente" ? "" : "ok")));
      const i = D_STATUS.findIndex(s => s[0] === x.status);
      if (i < D_STATUS.length - 1) r.append(U.button("→ " + D_STATUS[i + 1][1], "pl-small", () => O().put("deliverables", Object.assign({}, x, { status: D_STATUS[i + 1][0] }))));
      r.append(U.button("Editar", "pl-small", () => editDeliverable(x, d)));

      if (x.postId && O().get("posts", x.postId)) r.append(U.button("Ver en calendario", "pl-small", () => P().editPost(O().get("posts", x.postId))));
      else r.append(U.button("Crear publicación", "pl-small", () => createPostFor(x, d)));

      dcard.append(r);
    });

    if (!dl.length) dcard.append(U.el("p", "Aún no hay entregables. Agrega lo que prometiste a la marca.", "pl-note"));
    dcard.append(U.button("+ Entregable", "pl-small pl-primary", () => editDeliverable({}, d)));
    body.append(dcard);

    // Pagos
    const pays = paymentsOf(d.id);
    const pcard = U.el("div", undefined, "pl-card");
    const paid = B().byCurrency(pays.filter(p => p.status === "pagado"), p => p.amount);
    const pending = B().byCurrency(pays.filter(p => p.status !== "pagado"), p => p.amount);
    pcard.append(U.el("h3", "Pagos"), U.el("p", "Cobrado: " + B().moneyMap(paid) + " · Por cobrar: " + B().moneyMap(pending), "pl-note"));

    pays.forEach(p => {
      const r = U.el("div", undefined, "pl-row");
      const late = p.status !== "pagado" && p.date && p.date < B().today();
      r.append(U.el("span", (p.concept || "Pago") + " · " + B().money(p.amount, p.currency) + (p.date ? " · " + B().shortDate(p.date) : ""), "pl-note"), U.el("span", p.status === "pagado" ? "Pagado" : late ? "Vencido" : "Pendiente", "bz-badge " + (p.status === "pagado" ? "ok" : late ? "warn" : "")));
      if (p.status !== "pagado") r.append(U.button("Marcar pagado", "pl-small", () => O().put("payments", Object.assign({}, p, { status: "pagado", paidDate: B().today() }))));
      r.append(U.button("Editar", "pl-small", () => window.wandersMoney && window.wandersMoney.editPayment(p)));
      pcard.append(r);
    });

    if (!pays.length) pcard.append(U.el("p", "Aún no hay pagos registrados.", "pl-note"));
    pcard.append(U.button("+ Pago", "pl-small pl-primary", () => window.wandersMoney && window.wandersMoney.editPayment({ dealId: d.id, brandId: d.brandId, currency: d.currency, concept: d.title, kind: "colaboracion", amount: d.value && !pays.length ? d.value : "" })));
    body.append(pcard);
  }

  function dealText(d) {
    const b = brandOf(d.brandId);
    const lines = ["COLABORACIÓN: " + d.title, "Marca: " + (b ? b.name : "—"), "Etapa: " + STAGE_LABEL[d.stage], "Monto: " + (d.value ? B().money(d.value, d.currency) : "—")];
    if (d.start || d.end) lines.push("Fechas: " + (d.start || "?") + " a " + (d.end || "?"));
    if (d.nextStep) lines.push("Siguiente paso: " + d.nextStep + (d.nextDate ? " (" + d.nextDate + ")" : ""));
    deliverablesOf(d.id).forEach(x => lines.push("- Entregable: " + x.title + " · " + x.type + " · " + (x.due || "sin fecha") + " · " + x.status));
    paymentsOf(d.id).forEach(p => lines.push("- Pago: " + (p.concept || "") + " " + p.amount + " " + (p.currency || "MXN") + " · " + (p.date || "sin fecha") + " · " + p.status));
    if (d.notes) lines.push("Notas: " + d.notes);
    return lines.join("\n");
  }

  function renderDeals(body) {
    if (detail) { renderDetail(body); return; }

    const seg = U.el("div", undefined, "bz-seg");
    [["deals", "Colaboraciones"], ["brands", "Marcas"]].forEach(([id, l]) => seg.append(U.button(l, id === view ? "on" : "", () => { view = id; P().render(); })));
    body.append(seg);

    const top = U.el("div", undefined, "pl-row");
    top.append(U.button("+ Colaboración", "pl-small pl-primary", () => editDeal({})), U.button("+ Marca", "pl-small", () => editBrand({})));
    body.append(top);

    if (view === "brands") {
      const list = brands();
      list.forEach(b => body.append(brandCard(b)));
      if (!list.length) body.append(U.el("p", "Aquí guardas las marcas con las que hablas: contacto, estado y notas.", "pl-empty"));
      return;
    }

    const list = deals();

    if (!list.length) {
      body.append(U.el("p", "Registra cada propuesta o colaboración para no perder el hilo: etapa, monto, siguiente paso, entregables y pagos.", "pl-empty"));
      return;
    }

    const open = list.filter(d => !CLOSED.includes(d.stage));
    const total = B().byCurrency(open, d => d.value);
    body.append(U.el("p", open.length + " abierta(s) · valor en juego: " + B().moneyMap(total), "pl-note"));

    STAGES.forEach(([key, label]) => {
      const items = list.filter(d => d.stage === key).sort((a, b) => (a.nextDate || "9999").localeCompare(b.nextDate || "9999"));
      const det = U.el("details", undefined, "pl-stage");
      det.open = !CLOSED.includes(key) && items.length > 0;
      const s = U.el("summary");
      s.append(U.el("span", label), U.el("span", String(items.length), "pl-note"));
      det.append(s);
      const inner = U.el("div", undefined, "pl-body");
      items.forEach(d => inner.append(dealCard(d)));
      if (!items.length) inner.append(U.el("p", "Nada en esta etapa.", "pl-note"));
      det.append(inner);
      body.append(det);
    });
  }

  function dealsText() {
    const list = deals();
    const out = ["COLABORACIONES (" + B().today() + ")"];
    STAGES.forEach(([k, l]) => {
      const items = list.filter(d => d.stage === k);
      if (!items.length) return;
      out.push(l + ":");
      items.forEach(d => out.push("- " + d.title + " · " + (brandOf(d.brandId) ? brandOf(d.brandId).name : "sin marca") + (d.value ? " · " + B().money(d.value, d.currency) : "") + (d.nextStep ? " · siguiente: " + d.nextStep + (d.nextDate ? " (" + d.nextDate + ")" : "") : "")));
    });
    if (!list.length) out.push("- (ninguna)");
    return out.join("\n");
  }

  function init() {
    if (!ok() || !document.getElementById("planner")) return false;
    P().addTab("deals", "Colaboraciones", renderDeals, 30, "business");
    return true;
  }

  function start() {
    if (init()) return;
    let tries = 0;
    const timer = setInterval(() => { if (init() || ++tries > 40) clearInterval(timer); }, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.wandersDeals = { STAGES, CLOSED, brands, brandOf, deals, deliverablesOf, paymentsOf, dealsText, editBrand, editDeal, openDeal: id => { detail = id; view = "deals"; P().goTab("deals"); } };
})();
