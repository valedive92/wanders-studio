/* ==========================================
   WANDERS — NEGOCIO · Finanzas
   Ingresos y pagos (de colaboraciones y de otras fuentes), qué falta
   por cobrar, de dónde viene tu dinero, tarifas y un cotizador.
   Los montos se suman por moneda: nunca se mezclan pesos con dólares.
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;
  const P = () => window.wandersPlanner;
  const B = () => window.wandersBiz;
  let U = null;
  let view = "income";
  let filter = "todos";
  let currency = "";
  const qty = {};

  const KINDS = [["colaboracion", "Colaboración con marca"], ["fotos", "Venta de fotos o impresiones"], ["curso", "Curso, taller o tour"], ["afiliados", "Afiliados y comisiones"], ["otro", "Otro"]];
  const KIND_LABEL = Object.fromEntries(KINDS);

  function ok() {
    if (!U && P()) U = P().ui;
    return Boolean(U && O() && B());
  }

  const payments = () => O().list("payments");
  const isPaid = p => p.status === "pagado";
  const when = p => (isPaid(p) ? (p.paidDate || p.date) : p.date) || "";

  // ---------- pagos ----------

  function editPayment(pay) {
    const base = Object.assign({ id: "", dealId: "", brandId: "", concept: "", kind: "colaboracion", amount: "", currency: "MXN", status: "pendiente", date: "", paidDate: "", invoice: "", notes: "" }, pay);
    const form = U.el("div", undefined, "pl-form");
    const dealsList = window.wandersDeals ? window.wandersDeals.deals() : [];
    const deal = U.select([["", "Sin colaboración"], ...dealsList.map(d => [d.id, d.title])], base.dealId);
    const concept = U.input("text", base.concept, "Ej. Anticipo 50 %");
    const kind = U.select(KINDS, base.kind);
    const amount = U.input("number", base.amount, "Monto");
    amount.min = "0";
    amount.inputMode = "decimal";
    const cur = U.select(B().CURRENCIES, base.currency);
    const status = U.select([["pendiente", "Por cobrar"], ["pagado", "Pagado"]], base.status);
    const date = U.input("date", base.date);
    const invoice = U.input("text", base.invoice, "Folio de factura o recibo (opcional)");
    const notes = U.textarea(base.notes, 2, "Notas");

    deal.onchange = () => {
      const d = dealsList.find(x => x.id === deal.value);
      if (d && !concept.value) concept.value = d.title;
      if (d) cur.value = d.currency || cur.value;
    };

    form.append(U.field("Colaboración", deal), U.field("Concepto", concept), U.field("Fuente", kind), U.field("Monto", amount), U.field("Moneda", cur),
      U.field("Estado", status), U.field("Fecha (cuándo se cobra o se cobró)", date), U.field("Factura o recibo", invoice), U.field("Notas", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!(Number(amount.value) > 0)) { U.toast("Escribe un monto mayor a cero."); return false; }
      const d = dealsList.find(x => x.id === deal.value);
      O().put("payments", Object.assign({}, base, {
        dealId: deal.value, brandId: d ? d.brandId : base.brandId, concept: concept.value.trim() || "Pago", kind: kind.value,
        amount: Number(amount.value), currency: cur.value, status: status.value, date: date.value,
        paidDate: status.value === "pagado" ? (base.paidDate || date.value || B().today()) : "", invoice: invoice.value.trim(), notes: notes.value.trim()
      }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("payments", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar pago" : "Nuevo ingreso o pago", form, buttons);
  }

  // ---------- tarifas ----------

  function editRate(rate) {
    const base = Object.assign({ id: "", name: "", price: "", currency: "MXN", unit: "por pieza", notes: "" }, rate);
    const form = U.el("div", undefined, "pl-form");
    const name = U.input("text", base.name, "Ej. Reel patrocinado");
    const price = U.input("number", base.price, "Precio");
    price.min = "0";
    price.inputMode = "decimal";
    const cur = U.select(B().CURRENCIES, base.currency);
    const unit = U.input("text", base.unit, "por pieza, por paquete, por día…");
    const notes = U.textarea(base.notes, 3, "Qué incluye: número de correcciones, derechos de uso, entrega…");

    form.append(U.field("Servicio", name), U.field("Precio", price), U.field("Moneda", cur), U.field("Unidad", unit), U.field("Qué incluye", notes));

    const buttons = [["Cancelar", false], ["Guardar", true, () => {
      if (!name.value.trim()) { U.toast("Escribe el nombre de la tarifa."); return false; }
      O().put("rates", Object.assign({}, base, { name: name.value.trim(), price: Number(price.value) || 0, currency: cur.value, unit: unit.value.trim(), notes: notes.value.trim() }));
    }]];

    if (base.id) buttons.splice(1, 0, ["Quitar", false, () => O().remove("rates", base.id)]);

    window.wandersSimpleModal(base.id ? "Editar tarifa" : "Nueva tarifa", form, buttons);
  }

  function quoteLines() {
    return O().list("rates").filter(r => (qty[r.id] || 0) > 0).map(r => ({ rate: r, n: qty[r.id], total: r.price * qty[r.id] }));
  }

  function quoteText(client) {
    const lines = quoteLines();
    const totals = B().byCurrency(lines.map(l => ({ currency: l.rate.currency, v: l.total })), x => x.v);
    const out = ["COTIZACIÓN" + (client ? " para " + client : ""), ""];
    lines.forEach(l => out.push("- " + l.n + " × " + l.rate.name + " (" + B().money(l.rate.price, l.rate.currency) + " " + (l.rate.unit || "") + "): " + B().money(l.total, l.rate.currency) + (l.rate.notes ? "\n  Incluye: " + l.rate.notes : "")));
    out.push("", "TOTAL: " + B().moneyMap(totals));
    return out.join("\n");
  }

  function renderRates(body) {
    const top = U.el("div", undefined, "pl-row");
    top.append(U.button("+ Tarifa", "pl-small pl-primary", () => editRate({})));
    body.append(top);

    const rates = O().list("rates").sort((a, b) => a.name.localeCompare(b.name));

    if (!rates.length) {
      body.append(U.el("p", "Agrega lo que cobras (por reel, por publicación, por paquete…). Con eso puedes armar cotizaciones en segundos y tu media kit las muestra si quieres.", "pl-empty"));
      return;
    }

    const quote = U.el("div", undefined, "pl-card");
    quote.append(U.el("h3", "Cotizador"));
    const client = U.input("text", "", "Nombre de la marca (opcional)");
    client.style.cssText = "padding:10px;border-radius:10px;border:1px solid #A4C3AD;font:inherit;background:#fff;color:#183B40";
    quote.append(client);
    const totalLine = U.el("p", "", "pl-note");

    const update = () => {
      const lines = quoteLines();
      totalLine.textContent = lines.length ? "Total: " + B().moneyMap(B().byCurrency(lines.map(l => ({ currency: l.rate.currency, v: l.total })), x => x.v)) : "Elige cuántas piezas de cada servicio.";
    };

    rates.forEach(r => {
      const row = U.el("div", undefined, "pl-row");
      const n = U.input("number", qty[r.id] || "", "0");
      n.min = "0";
      n.style.cssText = "width:64px;padding:8px;border-radius:10px;border:1px solid #A4C3AD;font:inherit";
      n.oninput = () => { qty[r.id] = Number(n.value) || 0; update(); };
      row.append(n, U.el("span", r.name + " · " + B().money(r.price, r.currency) + " " + (r.unit || ""), "pl-note"));
      quote.append(row);
    });

    update();
    const actions = U.el("div", undefined, "pl-row");
    actions.append(
      U.button("Copiar cotización", "pl-small pl-primary", async () => {
        if (!quoteLines().length) { U.toast("Elige al menos un servicio."); return; }
        U.toast((await U.copyText(quoteText(client.value.trim()))) ? "Cotización copiada" : "No pude copiar");
      }),
      U.button("Crear colaboración con esta cotización", "pl-small", () => {
        const lines = quoteLines();
        if (!lines.length || !window.wandersDeals) { U.toast("Elige al menos un servicio."); return; }
        const cur = lines[0].rate.currency;
        window.wandersDeals.editDeal({ title: lines.map(l => l.n + " × " + l.rate.name).join(", ").slice(0, 80), stage: "propuesta", value: lines.filter(l => l.rate.currency === cur).reduce((a, l) => a + l.total, 0), currency: cur });
      })
    );
    quote.append(totalLine, actions);
    body.append(quote);

    rates.forEach(r => {
      const card = U.el("div", undefined, "pl-card");
      card.append(U.el("h3", r.name), U.el("p", B().money(r.price, r.currency) + " " + (r.unit || "")));
      if (r.notes) card.append(U.el("p", r.notes, "pl-note"));
      card.append(U.button("Editar", "pl-small", () => editRate(r)));
      body.append(card);
    });
  }

  // ---------- ingresos ----------

  function monthsBack(n) {
    const out = [];
    const d = new Date();
    d.setDate(1);
    for (let i = n - 1; i >= 0; i--) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push(B().iso(x).slice(0, 7));
    }
    return out;
  }

  function totals() {
    const now = B().today();
    const all = payments();
    const paid = all.filter(isPaid);
    const month = now.slice(0, 7);
    const year = now.slice(0, 4);
    return {
      month: B().byCurrency(paid.filter(p => when(p).slice(0, 7) === month), p => p.amount),
      year: B().byCurrency(paid.filter(p => when(p).slice(0, 4) === year), p => p.amount),
      pending: B().byCurrency(all.filter(p => !isPaid(p)), p => p.amount),
      overdue: B().byCurrency(all.filter(p => !isPaid(p) && p.date && p.date < now), p => p.amount),
      overdueList: all.filter(p => !isPaid(p) && p.date && p.date < now)
    };
  }

  function renderIncome(body) {
    const top = U.el("div", undefined, "pl-row");
    top.append(U.button("+ Ingreso o pago", "pl-small pl-primary", () => editPayment({})));
    body.append(top);

    const all = payments();

    if (!all.length) {
      body.append(U.el("p", "Registra cada pago (aunque sea por cobrar) y verás cuánto llevas este mes, este año y qué falta por llegar.", "pl-empty"));
      return;
    }

    const t = totals();
    body.append(B().kpiRow([
      ["Cobrado este mes", B().moneyMap(t.month)],
      ["Cobrado este año", B().moneyMap(t.year)],
      ["Por cobrar", B().moneyMap(t.pending)],
      ["Vencido", B().moneyMap(t.overdue), t.overdueList.length ? t.overdueList.length + " pago(s) atrasado(s)" : "al corriente"]
    ]));

    const currencies = [...new Set(all.map(p => p.currency || "MXN"))];
    if (!currency || !currencies.includes(currency)) currency = currencies[0];

    if (currencies.length > 1) {
      const seg = U.el("div", undefined, "bz-seg");
      currencies.forEach(c => seg.append(U.button(c, c === currency ? "on" : "", () => { currency = c; P().render(); })));
      body.append(seg);
    }

    const paid = all.filter(p => isPaid(p) && (p.currency || "MXN") === currency);
    const months = monthsBack(12);
    body.append(B().card("Cobrado por mes (" + currency + ")", B().bars(months.map(m => ({ label: B().monthLabel(m).split(" ")[0], value: B().sum(paid.filter(p => when(p).slice(0, 7) === m), p => p.amount) })), { format: v => B().int(v) })));

    const kinds = Object.entries(paid.reduce((a, p) => { a[p.kind || "otro"] = (a[p.kind || "otro"] || 0) + p.amount; return a; }, {})).map(([k, v]) => ({ label: KIND_LABEL[k] || k, value: v })).sort((a, b) => b.value - a.value);
    body.append(B().card("De dónde viene tu dinero", B().hbars(kinds, { format: v => B().money(v, currency), empty: "Aún no hay pagos cobrados." })));

    const seg = U.el("div", undefined, "bz-seg");
    [["todos", "Todos"], ["pendiente", "Por cobrar"], ["pagado", "Pagados"]].forEach(([id, l]) => seg.append(U.button(l, id === filter ? "on" : "", () => { filter = id; P().render(); })));
    body.append(seg);

    const list = all.filter(p => filter === "todos" || (filter === "pagado") === isPaid(p)).sort((a, b) => (when(b) || "").localeCompare(when(a) || ""));

    list.forEach(p => {
      const card = U.el("div", undefined, "pl-card");
      const late = !isPaid(p) && p.date && p.date < B().today();
      const deal = p.dealId && O().get("deals", p.dealId);
      const brand = (deal && window.wandersDeals.brandOf(deal.brandId)) || (p.brandId && window.wandersDeals.brandOf(p.brandId));
      card.append(U.el("h3", (p.concept || "Pago") + " · " + B().money(p.amount, p.currency)));
      card.append(U.el("p", [KIND_LABEL[p.kind] || "", brand ? brand.name : "", p.date ? B().shortDate(p.date) : "sin fecha"].filter(Boolean).join(" · "), "pl-note"));
      const row = U.el("div", undefined, "pl-row");
      row.append(U.el("span", isPaid(p) ? "Pagado" : late ? "Vencido" : "Por cobrar", "bz-badge " + (isPaid(p) ? "ok" : late ? "warn" : "")));
      if (!isPaid(p)) row.append(U.button("Marcar pagado", "pl-small pl-primary", () => O().put("payments", Object.assign({}, p, { status: "pagado", paidDate: B().today() }))));
      row.append(U.button("Editar", "pl-small", () => editPayment(p)));
      card.append(row);
      body.append(card);
    });
  }

  function renderFinance(body) {
    const seg = U.el("div", undefined, "bz-seg");
    [["income", "Ingresos y pagos"], ["rates", "Tarifas y cotizador"]].forEach(([id, l]) => seg.append(U.button(l, id === view ? "on" : "", () => { view = id; P().render(); })));
    body.append(seg);

    if (view === "rates") renderRates(body);
    else renderIncome(body);
  }

  function financeText() {
    const t = totals();
    const out = ["FINANZAS (" + B().today() + ")",
      "- Cobrado este mes: " + B().moneyMap(t.month),
      "- Cobrado este año: " + B().moneyMap(t.year),
      "- Por cobrar: " + B().moneyMap(t.pending),
      "- Vencido: " + B().moneyMap(t.overdue)];
    t.overdueList.forEach(p => out.push("  · " + (p.concept || "Pago") + " " + p.amount + " " + (p.currency || "MXN") + " (venció " + p.date + ")"));
    const rates = O().list("rates");
    if (rates.length) { out.push("TARIFAS:"); rates.forEach(r => out.push("- " + r.name + ": " + r.price + " " + r.currency + " " + (r.unit || ""))); }
    return out.join("\n");
  }

  function init() {
    if (!ok() || !document.getElementById("planner")) return false;
    P().addTab("money", "Finanzas", renderFinance, 40, "business");
    return true;
  }

  function start() {
    if (init()) return;
    let tries = 0;
    const timer = setInterval(() => { if (init() || ++tries > 40) clearInterval(timer); }, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.wandersMoney = { editPayment, editRate, totals, financeText, quoteText, KINDS };
})();
