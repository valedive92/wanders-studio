/* ==========================================
   WANDERS — LISTO PARA INSTAGRAM
   Un botón en Foto y en Video: elige el formato, exporta con la
   mejor calidad y deja el caption copiado.
========================================== */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const KEY = "wanders-last-caption-v1";

  const FORMATS = [
    ["4:5", "Feed vertical 4:5 (el que más espacio ocupa)"],
    ["9:16", "Reel o historia 9:16"],
    ["1:1", "Cuadrada 1:1"]
  ];

  function savedCaption() {
    try { return window.wandersLastCaption || localStorage.getItem(KEY) || ""; } catch (_) { return window.wandersLastCaption || ""; }
  }

  function copy(text) {
    if (!text) return Promise.resolve(false);

    const fallback = () => {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (_) { /* sin acción */ }
      area.remove();
      return ok;
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true, () => fallback());
    }

    return Promise.resolve(fallback());
  }

  function ask(kind) {
    const body = document.createElement("div");
    body.style.cssText = "display:grid;gap:10px;font-size:14px";

    const label = (text, node) => {
      const l = document.createElement("label");
      l.style.cssText = "display:grid;gap:4px;font-weight:600";
      l.append(text, node);
      return l;
    };

    const format = document.createElement("select");
    FORMATS.forEach(([v, t]) => format.add(new Option(t, v)));
    format.style.cssText = "padding:10px;border-radius:10px;border:1px solid #A4C3AD;font:inherit";

    const size = document.createElement("select");
    size.add(new Option("Calidad máxima (tamaño original)", "original"));
    size.add(new Option("Instagram (1080 px, más rápido)", "1080"));
    size.style.cssText = format.style.cssText;

    const caption = document.createElement("textarea");
    caption.rows = 5;
    caption.value = savedCaption();
    caption.placeholder = "Pega o escribe tu caption. También puedes crearlo con Creator AI.";
    caption.style.cssText = "padding:10px;border-radius:10px;border:1px solid #A4C3AD;font:inherit;resize:vertical";

    const note = document.createElement("p");
    note.style.cssText = "margin:0;font-size:12px;color:#648C76";
    note.textContent = kind === "photo"
      ? "Se guarda como JPG con calidad máxima. El caption queda copiado para pegarlo en Instagram."
      : "Se exporta en MP4 con la mejor calidad. Puede tardar unos minutos. El caption queda copiado para pegarlo en Instagram.";

    body.append(label("Formato", format), label("Tamaño", size), label("Caption (opcional)", caption), note);

    return new Promise(resolve => {
      window.wandersSimpleModal("Listo para Instagram", body, [
        ["Cancelar", false, () => resolve(null)],
        ["Exportar y copiar caption", true, () => resolve({
          ratio: format.value, size: size.value, caption: caption.value.trim()
        })]
      ]);
    });
  }

  function remember(text) {
    window.wandersLastCaption = text;
    try { localStorage.setItem(KEY, text); } catch (_) { /* sin acción */ }
  }

  async function run(kind) {
    const choice = await ask(kind);
    if (!choice) return;

    remember(choice.caption);
    const copied = await copy(choice.caption);
    const say = kind === "photo" ? $("wpStatus") : $("ovlStatus");
    const tail = choice.caption ? (copied ? " Caption copiado." : " No pude copiar el caption: selecciónalo en el cuadro.") : "";

    if (kind === "photo") {
      if (typeof cropPhoto !== "function" || typeof window.wandersExportOriginal !== "function") return;

      cropPhoto(choice.ratio);

      if ($("wpFormat")) $("wpFormat").value = "image/jpeg";
      if ($("wpQuality")) $("wpQuality").value = "1";
      if ($("wpeResolution")) $("wpeResolution").value = choice.size;

      await window.wandersExportOriginal();
      if (say) say.textContent = "Listo para Instagram (" + choice.ratio + ")." + tail;
      return;
    }

    const ratioButton = document.querySelector('[data-ovl-ratio="' + choice.ratio + '"]');
    if (ratioButton) ratioButton.click();

    if ($("wvResolution")) $("wvResolution").value = choice.size;
    if ($("wvEncoding")) $("wvEncoding").value = "quality";
    if ($("cinemaFPS")) $("cinemaFPS").value = "original";

    if (say) say.textContent = "Exportando para Instagram (" + choice.ratio + ")…" + tail;
    $("ovlExport").click();
  }

  function style() {
    if ($("igReadyStyle")) return;
    const s = document.createElement("style");
    s.id = "igReadyStyle";
    s.textContent = `
      .ig-ready{min-height:44px;padding:0 16px;border-radius:12px;border:1px solid #648C76;
        background:#648C76;color:#101D20;font:700 14px Montserrat,sans-serif;cursor:pointer}`;
    document.head.appendChild(s);
  }

  function install() {
    style();

    const make = kind => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ig-ready";
      b.id = kind === "photo" ? "igReadyPhoto" : "igReadyVideo";
      b.textContent = "Listo para Instagram";
      b.addEventListener("click", () => run(kind));
      return b;
    };

    if ($("wpExport") && !$("igReadyPhoto")) $("wpExport").before(make("photo"));
    if ($("ovlExport") && !$("igReadyVideo")) $("ovlExport").before(make("video"));

    return !!$("igReadyPhoto") && !!$("igReadyVideo");
  }

  let tries = 0;
  const timer = setInterval(() => {
    if (install() || ++tries > 40) clearInterval(timer);
  }, 400);
})();
