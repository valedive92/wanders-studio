/* ==========================================
   WANDERS — NEGOCIO · Resumen
   Una sola pantalla con lo importante: cifras clave, qué requiere
   atención (pagos vencidos, entregables, siguientes pasos) y lo que
   viene esta semana. Copia el estado completo para ChatGPT.
========================================== */

(() => {
  "use strict";

  const O = () => window.wandersOps;
  const P = () => window.wandersPlanner;
  const B = () => window.wandersBiz;
  let U = null;

  function ok() {
    if (!U && P()) U = P().ui;
    return Boolean(U && O() && B());
  }

  function attention() {
    const t = B().today();
    const items = [];
    const D = window.wandersDeals;

    O().list("payments").filter(p => p.status !== "pagado" && p.date && p.date < t).forEach(p => {
      items.push({ text: "Pago vencido: " + (p.concept || "Pago") + " · " + B().money(p.amount, p.currency) + " (" + B().shortDate(p.date) + ")", go: () => { P().goTab("money"); } });
    });

    if (D) {
      D.deals().filter(d => !D.CLOSED.includes(d.stage) && d.nextDate && d.nextDate <= t).forEach(d => {
        items.push({ text: "Siguiente paso vencido: " + d.title + " — " + (d.nextStep || "sin detalle") + " (" + B().shortDate(d.nextDate) + ")", go: () => D.openDeal(d.id) });
      });

      const soon = B().addDays(t, 7);
      O().list("deliverables").filter(x => !["entregado", "aprobado"].includes(x.status) && x.due && x.due <= soon).forEach(x => {
        const deal = O().get("deals", x.dealId);
        if (deal) items.push({ text: (x.due < t ? "Entregable atrasado: " : "Entregable esta semana: ") + x.title + " (" + deal.title + ", " + B().shortDate(x.due) + ")", go: () => D.openDeal(deal.id) });
      });
    }

    O().list("posts").filter(p => p.date && p.date < t && p.stage !== "publicado").slice(0, 5).forEach(p => {
      items.push({ text: "Publicación atrasada: " + p.title + " (" + B().shortDate(p.date) + ")", go: () => P().goTab("production") });
    });

    return items;
  }

  function week() {
    const t = B().today();
    const end = B().addDays(t, 7);
    const rows = [];

    O().list("posts").filter(p => p.date >= t && p.date <= end && p.stage !== "publicado").forEach(p => rows.push([p.date, "Publicar: " + p.title]));
    O().list("deliverables").filter(x => x.due >= t && x.due <= end && !["entregado", "aprobado"].includes(x.status)).forEach(x => rows.push([x.due, "Entregar: " + x.title]));
    O().list("payments").filter(p => p.status !== "pagado" && p.date >= t && p.date <= end).forEach(p => rows.push([p.date, "Cobrar: " + (p.concept || "Pago") + " " + B().money(p.amount, p.currency)]));

    return rows.sort((a, b) => a[0].localeCompare(b[0]));
  }

  function fullText() {
    const parts = [];
    const E = P();

    parts.push("ESTADO DEL NEGOCIO DE WANDERS BY VALE (" + B().today() + ")");
    if (window.wandersMetrics) parts.push(window.wandersMetrics.statsText());
    if (window.wandersDeals) parts.push(window.wandersDeals.dealsText());
    if (window.wandersMoney) parts.push(window.wandersMoney.financeText());
    const att = attention();
    parts.push("REQUIERE ATENCIÓN:\n" + (att.length ? att.map(a => "- " + a.text).join("\n") : "- nada urgente"));
    return E ? parts.join("\n\n") : parts.join("\n\n");
  }

  function renderSummary(body) {
    const M = window.wandersMetrics;
    const D = window.wandersDeals;
    const F = window.wandersMoney;
    const kpis = [];

    if (M) {
      const { s, p } = M.overview(30);
      const acc = M.accountSeries();
      kpis.push(["Alcance (30 días)", B().int(s.reach), B().change(s.reach, p.reach) + " vs. antes"]);
      kpis.push(["Tasa de interacción", B().pct(s.reach ? (s.inter / s.reach) * 100 : 0), s.n + " publicaciones medidas"]);
      kpis.push(["Seguidores", acc.length ? B().int(acc[acc.length - 1].followers) : "—", acc.length ? "al " + B().shortDate(acc[acc.length - 1].date) : "regístralos en Estadísticas"]);
    }

    if (F) {
      const t = F.totals();
      kpis.push(["Cobrado este mes", B().moneyMap(t.month), "este año: " + B().moneyMap(t.year)]);
      kpis.push(["Por cobrar", B().moneyMap(t.pending), t.overdueList.length ? t.overdueList.length + " vencido(s)" : "al corriente"]);
    }

    if (D) {
      const open = D.deals().filter(d => !D.CLOSED.includes(d.stage));
      kpis.push(["Colaboraciones abiertas", open.length, "valor: " + B().moneyMap(B().byCurrency(open, d => d.value))]);
    }

    body.append(B().kpiRow(kpis));

    const att = attention();
    const card = B().card("Requiere atención");

    if (att.length) {
      att.slice(0, 8).forEach(a => {
        const row = U.el("div", undefined, "pl-row");
        row.append(U.el("span", a.text, "pl-note"), U.button("Abrir", "pl-small", a.go));
        card.append(row);
      });
    } else {
      card.append(U.el("p", "Todo al día. No hay pagos vencidos, entregables atrasados ni pasos pendientes.", "pl-note"));
    }

    body.append(card);

    const w = week();
    const wc = B().card("Próximos 7 días");
    w.forEach(([d, t]) => wc.append(U.el("p", B().shortDate(d) + " · " + t)));
    if (!w.length) wc.append(U.el("p", "Nada agendado para esta semana.", "pl-note"));
    body.append(wc);

    if (F) {
      const months = [];
      const d = new Date();
      d.setDate(1);
      for (let i = 5; i >= 0; i--) months.push(B().iso(new Date(d.getFullYear(), d.getMonth() - i, 1)).slice(0, 7));
      const paid = O().list("payments").filter(p => p.status === "pagado" && (p.currency || "MXN") === "MXN");

      if (paid.length) {
        body.append(B().card("Cobrado en los últimos 6 meses (MXN)", B().bars(months.map(m => ({ label: B().monthLabel(m).split(" ")[0], value: B().sum(paid.filter(p => ((p.paidDate || p.date) || "").slice(0, 7) === m), p => p.amount) })), { format: v => B().int(v) })));
      }
    }

    const row = U.el("div", undefined, "pl-row");
    row.append(U.button("Copiar estado del negocio para ChatGPT", "pl-small pl-primary", async () => { U.toast((await U.copyText(fullText())) ? "Copiado. Pégalo en ChatGPT." : "No pude copiar."); }));
    body.append(row);
  }

  function init() {
    if (!ok() || !document.getElementById("planner")) return false;
    P().addTab("summary", "Resumen", renderSummary, 10, "business");
    return true;
  }

  function start() {
    if (init()) return;
    let tries = 0;
    const timer = setInterval(() => { if (init() || ++tries > 40) clearInterval(timer); }, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.wandersBizSummary = { attention, fullText };
})();
