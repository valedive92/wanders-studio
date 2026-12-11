
// ==========================================
// WANDERS — GUIA 1.0
// Ayuda dentro de la app: bienvenida, primeros
// pasos, guia de la foto y centro de ayuda.
// ==========================================

(() => {

  "use strict";

  const SEEN_KEY = "wanders-guia-vista-v1";
  const HIDE_KEY = "wanders-primeros-pasos-ocultos-v1";

  const $ = id => document.getElementById(id);

  function stored(key) {
    try { return localStorage.getItem(key) === "1"; }
    catch (error) { return false; }
  }

  function store(key, value) {
    try {
      if (value) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
    } catch (error) { /* sin almacenamiento: no pasa nada */ }
  }

  function go(section) {
    if (typeof openSection === "function") openSection(section);
  }

  function installStyles() {

    if ($("wgStyles")) return;

    const style = document.createElement("style");
    style.id = "wgStyles";

    style.textContent = `
      .wg-overlay { position: fixed; inset: 0; z-index: 9999; display: flex;
        align-items: center; justify-content: center; padding: 20px;
        background: rgba(24, 59, 64, .55); }
      .wg-modal { width: 100%; max-width: 420px; max-height: 88vh; overflow-y: auto;
        box-sizing: border-box; padding: 26px 22px 20px; border-radius: 24px;
        background: #F4F3EE; color: #183B40; font-family: inherit;
        box-shadow: 0 18px 50px rgba(16,29,32,.3); }
      .wg-icon { font-size: 34px; line-height: 1; }
      .wg-modal h2 { margin: 12px 0 8px; font-size: 22px; line-height: 1.2; color: #183B40; }
      .wg-modal p { margin: 0; font-size: 16px; line-height: 1.55; color: #183B40; }
      .wg-dots { display: flex; gap: 6px; margin: 18px 0 4px; }
      .wg-dots span { width: 8px; height: 8px; border-radius: 50%; background: #A4C3AD; }
      .wg-dots span.on { background: #183B40; }
      .wg-row { display: flex; gap: 10px; margin-top: 18px; }
      .wg-btn { flex: 1; min-height: 46px; padding: 10px 14px; border-radius: 14px;
        border: 1px solid #648C76; background: #F4F3EE; color: #183B40;
        font-family: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
      .wg-btn.main { background: #A4C3AD; }
      .wg-skip { display: block; margin: 12px auto 0; padding: 8px; border: 0;
        background: none; color: #183B40; font-family: inherit; font-size: 14px;
        text-decoration: underline; cursor: pointer; }
      .wg-card { box-sizing: border-box; margin: 18px 0; padding: 18px;
        border-radius: 20px; border: 1px solid #A4C3AD; background: #F4F3EE; color: #183B40; }
      .wg-card h3 { margin: 0 0 4px; font-size: 18px; }
      .wg-card p { margin: 0 0 10px; font-size: 14px; line-height: 1.5; }
      .wg-steps { display: grid; gap: 8px; }
      .wg-step { display: flex; align-items: center; gap: 12px; width: 100%;
        box-sizing: border-box; padding: 12px 14px; border-radius: 14px;
        border: 1px solid #A4C3AD; background: #F4F3EE; color: #183B40;
        font-family: inherit; font-size: 15px; text-align: left; cursor: pointer; }
      .wg-step b { flex: none; display: inline-flex; align-items: center;
        justify-content: center; width: 28px; height: 28px; border-radius: 50%;
        background: #A4C3AD; font-size: 14px; }
      .wg-step small { display: block; margin-top: 2px; color: #183B40; font-size: 12px; }
      .wg-link { margin-top: 10px; margin-right: 12px; padding: 6px 0; border: 0;
        background: none; color: #183B40; font-family: inherit; font-size: 13px;
        text-decoration: underline; cursor: pointer; }
      .wg-help { box-sizing: border-box; margin: 14px 0; border-radius: 16px;
        border: 1px solid #A4C3AD; background: #F4F3EE; color: #183B40; }
      .wg-help summary { padding: 14px 16px; font-size: 15px; font-weight: 600; cursor: pointer; }
      .wg-help .wg-body { padding: 0 16px 14px; font-size: 14px; line-height: 1.6; }
      .wg-help .wg-body p { margin: 0 0 8px; }
      .wg-help dl { margin: 0; }
      .wg-help dt { margin-top: 10px; font-weight: 700; }
      .wg-help dd { margin: 2px 0 0; }
      .wg-help ol, .wg-help ul { margin: 6px 0 8px; padding-left: 20px; }
      #settings .wg-section-title { margin-top: 26px; }
    `;

    document.head.appendChild(style);
  }

  const STEPS = [
    { icon: "wave", title: "Bienvenida a Wanders",
      text: "Tu estudio para editar, organizar y compartir tus fotos y videos submarinos. En menos de un minuto te muestro cómo usarlo." },
    { icon: "cloud", title: "1 · Conecta tu Google Drive",
      text: "Entra a Galería y conecta Google Drive. Así Wanders puede mostrar tus fotos y videos y guardar tus ediciones.",
      go: ["library", "Ir a Galería"] },
    { icon: "sparkle", title: "2 · Edita una foto",
      text: "Elige una foto y toca “Auto Edit”: corrige el color del agua por ti. Después afina con los deslizadores y usa “Antes / Después” para comparar. Dentro de Foto hay una guía que explica cada ajuste.",
      go: ["editor", "Ir a Foto"] },
    { icon: "calendar", title: "3 · Encuentra tus recuerdos",
      text: "En Galería tus archivos se agrupan por el día en que los tomaste, y puedes ponerle nombre a cada día, por ejemplo “Inmersión en Cozumel”." },
    { icon: "film", title: "4 · Crea y comparte",
      text: "En la pestaña Crear elige fotos o videos y compártelos a CapCut, Edits o Instagram. Al terminar, importa tu edición y guárdala en Drive dentro de un proyecto con el nombre que quieras.",
      go: ["reels", "Ir a Crear"] },
    { icon: "phone", title: "Úsala como app",
      text: "En iPhone o iPad, abre Wanders en Safari, toca Compartir y elige “Añadir a pantalla de inicio”. Después ábrela siempre desde su ícono. Podrás volver a ver esta guía en Mi perfil." }
  ];

  let overlay = null;
  let index = 0;

  function closeGuide() {
    if (overlay) { overlay.remove(); overlay = null; }
    store(SEEN_KEY, true);
    refreshHomeCard();
  }

  function renderStep() {

    if (!overlay) return;

    const step = STEPS[index];
    const last = index === STEPS.length - 1;

    const dots = STEPS.map((_, i) =>
      `<span class="${i === index ? "on" : ""}"></span>`
    ).join("");

    overlay.innerHTML = `
      <div class="wg-modal" role="dialog" aria-modal="true" aria-labelledby="wgTitle">
        <div class="wg-icon" aria-hidden="true">${window.WandersIcons.svg(step.icon, 40)}</div>
        <h2 id="wgTitle"></h2>
        <p id="wgText"></p>
        <div class="wg-dots" aria-hidden="true">${dots}</div>
        <div class="wg-row">
          ${index > 0 ? `<button type="button" class="wg-btn" id="wgBack">Atrás</button>` : ""}
          <button type="button" class="wg-btn main" id="wgNext">${last ? "Empezar" : "Siguiente"}</button>
        </div>
        ${step.go ? `<button type="button" class="wg-skip" id="wgGo"></button>` : ""}
        ${!last ? `<button type="button" class="wg-skip" id="wgSkip">Omitir guía</button>` : ""}
      </div>
    `;

    $("wgTitle").textContent = step.title;
    $("wgText").textContent = step.text;

    $("wgNext").onclick = () => {
      if (last) closeGuide();
      else { index++; renderStep(); }
    };

    if ($("wgBack")) $("wgBack").onclick = () => { index--; renderStep(); };
    if ($("wgSkip")) $("wgSkip").onclick = closeGuide;

    if ($("wgGo")) {
      $("wgGo").textContent = step.go[1];
      $("wgGo").onclick = () => { closeGuide(); go(step.go[0]); };
    }

    $("wgNext").focus();
  }

  function openGuide() {
    installStyles();
    if (overlay) overlay.remove();
    index = 0;
    overlay = document.createElement("div");
    overlay.className = "wg-overlay";
    document.body.appendChild(overlay);
    renderStep();
  }

  function buildHomeCard() {

    const home = $("home");

    if (!home || $("wgHomeCard")) return;

    const card = document.createElement("div");
    card.id = "wgHomeCard";
    card.className = "wg-card";

    card.innerHTML = `
      <h3>Primeros pasos</h3>
      <p>Toca cada paso para ir directo a donde se hace.</p>
      <div class="wg-steps">
        <button type="button" class="wg-step" data-go="library"><b>1</b>
          <span>Conecta Google Drive<small>Galería · ver y guardar tus archivos</small></span></button>
        <button type="button" class="wg-step" data-go="editor"><b>2</b>
          <span>Edita una foto<small>Foto · Auto Edit y ajustes</small></span></button>
        <button type="button" class="wg-step" data-go="reels"><b>3</b>
          <span>Comparte a CapCut o Edits<small>Crear · y guarda tu edición en un proyecto</small></span></button>
      </div>
      <button type="button" class="wg-link" id="wgShowGuide">Ver guía paso a paso</button>
      <button type="button" class="wg-link" id="wgHideCard">Ocultar esta tarjeta</button>
    `;

    const hero = home.querySelector(".hero");
    if (hero) hero.after(card); else home.prepend(card);

    card.querySelectorAll("[data-go]").forEach(button => {
      button.onclick = () => go(button.dataset.go);
    });

    $("wgShowGuide").onclick = openGuide;
    $("wgHideCard").onclick = () => { store(HIDE_KEY, true); refreshHomeCard(); };
  }

  function refreshHomeCard() {
    const card = $("wgHomeCard");
    if (stored(HIDE_KEY)) { if (card) card.remove(); return; }
    if (!card) buildHomeCard();
  }

  function buildEditorGuide() {

    const editor = $("editor");

    if (!editor || $("wgEditorGuide")) return;

    const details = document.createElement("details");
    details.id = "wgEditorGuide";
    details.className = "wg-help";

    details.innerHTML = `
      <summary>¿Qué hace cada ajuste? Guía rápida</summary>
      <div class="wg-body">
        <p><strong>Orden recomendado:</strong></p>
        <ol>
          <li>Toca <strong>✦ Auto Edit</strong>.</li>
          <li>Ajusta <strong>Recuperación de rojos</strong> y <strong>Temperatura</strong>.</li>
          <li>Afina <strong>Sombras</strong> y <strong>Altas luces</strong>.</li>
          <li>Deja <strong>Nitidez</strong> para el final.</li>
          <li>Compara con <strong>Antes / Después</strong>. Si algo no te gusta, usa <strong>Deshacer</strong>.</li>
          <li>Elige la resolución, el formato y la calidad, y toca <strong>Descargar foto</strong> o <strong>Guardar en Drive</strong>.</li>
        </ol>

        <p><strong>Ajustes</strong></p>
        <dl>
          <dt>Exposición</dt><dd>Qué tan clara u oscura se ve la foto.</dd>
          <dt>Contraste</dt><dd>La diferencia entre lo claro y lo oscuro. Más contraste da fuerza; demasiado la vuelve dura.</dd>
          <dt>Saturación</dt><dd>La intensidad de los colores.</dd>
          <dt>Recuperación de rojos</dt><dd>Bajo el agua el rojo es lo primero que desaparece, incluso a pocos metros. Subirlo devuelve rojos y naranjas a corales, peces y piel. Si te pasas, la foto se ve rojiza.</dd>
          <dt>Temperatura</dt><dd>Hacia un tono más cálido (amarillo) o más frío (azul).</dd>
          <dt>Matiz</dt><dd>Mueve el color entre verde y magenta. Útil si el agua se ve demasiado verde: prueba hacia ambos lados y mira cuál se ve más natural.</dd>
          <dt>Ambiente</dt><dd>Da más profundidad y atmósfera a la luz de toda la foto.</dd>
          <dt>Sombras</dt><dd>Aclara u oscurece las zonas oscuras para recuperar detalle.</dd>
          <dt>Altas luces</dt><dd>Baja las zonas muy brillantes (reflejos, superficie) para recuperar detalle.</dd>
          <dt>Estructura</dt><dd>Resalta texturas como escamas o coral. Con exceso se ve áspero.</dd>
          <dt>Nitidez</dt><dd>Enfoque fino de los bordes. Con exceso aparecen halos y grano.</dd>
          <dt>Dehaze</dt><dd>Reduce la neblina del agua turbia para ganar claridad y contraste.</dd>
          <dt>Intensidad de Auto Edit</dt><dd>Cuánto corrige Auto Edit. Más alto, corrección más fuerte.</dd>
        </dl>

        <p style="margin-top:12px;"><strong>Presets (Photography Pro)</strong></p>
        <dl>
          <dt>Natural</dt><dd>Toque suave y colores fieles.</dd>
          <dt>Shark</dt><dd>Más contraste y colores algo más apagados, para un look dramático en azul abierto.</dd>
          <dt>Tropical</dt><dd>Colores vivos y cálidos para arrecifes someros.</dd>
          <dt>Deep Ocean</dt><dd>Recupera bastante rojo y aclara sombras. Para fotos profundas.</dd>
          <dt>Macro</dt><dd>Más textura y nitidez para criaturas pequeñas.</dd>
          <dt>Green Water</dt><dd>Corrige el agua verdosa: recupera rojos y compensa el tinte verde.</dd>
          <dt>Strobe</dt><dd>Para fotos con flash: baja las zonas muy iluminadas y suaviza el contraste.</dd>
          <dt>Cinematic</dt><dd>Contraste fuerte y colores sobrios para un look de película.</dd>
          <dt>Wanders</dt><dd>Tu estilo: contraste y color equilibrados con un poco de textura.</dd>
        </dl>

        <p style="margin-top:12px;">Tip: si no te gusta el resultado, toca <strong>Restablecer ajustes</strong> y vuelve a empezar. Mientras editas, tu archivo original no se modifica.</p>

        <p style="margin-top:12px;"><strong>Guardar tu foto:</strong> <em>Descargar foto</em> y <em>Guardar en Drive</em> usan el mismo exportador. Con “Tamaño: original” sale a tu tamaño real; “Redes” y “Rápida” lo reducen. “Calidad: ligera” hace un archivo que pesa menos. Si la marca de agua está activada, se incluye en el archivo.</p>
      </div>
    `;

    const intro = editor.querySelector("p");
    if (intro) intro.after(details); else editor.prepend(details);
  }

  function buildHelpCenter() {

    const settings = $("settings");

    if (!settings || $("wgHelpCenter")) return;

    const box = document.createElement("div");
    box.id = "wgHelpCenter";

    box.innerHTML = `
      <h3 class="wg-section-title">Ayuda</h3>

      <button type="button" class="wg-btn main" id="wgOpenGuide" style="width:100%;">Ver guía de inicio</button>

      <details class="wg-help"><summary>Instalar en iPhone o iPad</summary>
        <div class="wg-body"><ol>
          <li>Abre Wanders en <strong>Safari</strong>, no desde WhatsApp, Instagram ni otra app.</li>
          <li>Toca <strong>Compartir</strong> (el cuadro con una flecha hacia arriba).</li>
          <li>Elige <strong>Añadir a pantalla de inicio</strong> y toca <strong>Añadir</strong>.</li>
          <li>Abre Wanders siempre desde su ícono.</li>
        </ol></div></details>

      <details class="wg-help"><summary>No puedo conectar Google Drive</summary>
        <div class="wg-body"><ul>
          <li>Abre Wanders en Safari. Los navegadores dentro de otras apps suelen bloquear el inicio de sesión de Google.</li>
          <li>La conexión caduca después de un rato. Si algo deja de cargar, vuelve a conectar desde Galería.</li>
        </ul></div></details>

      <details class="wg-help"><summary>Cómo importar mis fotos y videos</summary>
        <div class="wg-body">
          <p>En <strong>Galería → Importar</strong> hay dos caminos:</p>
          <ul>
            <li><strong>Desde tu iPhone o Archivos:</strong> para fotos y videos que ya tienes en tu dispositivo.</li>
            <li><strong>Desde cámara o memoria SD:</strong> para respaldar la memoria de tu GoPro, Canon, Insta360 o DJI en calidad original. Con <strong>Explorar memoria</strong> puedes ver el contenido antes de importar.</li>
          </ul>
          <p>Lo importado se guarda en tu Google Drive y aparece en <strong>Todas mis fotos</strong> y <strong>Mis videos</strong>.</p>
        </div></details>

      <details class="wg-help"><summary>Cómo exportar un video</summary>
        <div class="wg-body"><ol>
          <li>Entra a <strong>Video</strong> e importa tu clip.</li>
          <li>Ajusta el recorte (Inicio y Fin), el color y el formato (9:16 para reels).</li>
          <li>En la pestaña <strong>Exportar</strong> elige resolución, FPS y procesamiento. <strong>Full HD</strong> es lo recomendado.</li>
          <li>Toca <strong>Exportar Video Pro</strong> y espera con la app abierta. Al terminar se descarga un MP4. Puedes cancelar cuando quieras.</li>
        </ol>
        <p>La primera vez descarga el motor de exportación (unos 30 MB), así que necesita internet.</p>
        <p>En iPhone o iPad, los videos muy pesados (más de unos 400 MB) pueden hacer que Safari se cierre. Si pasa, recorta el video o elige 1080p o 720p.</p></div></details>

      <details class="wg-help"><summary>Cómo mandar un video a CapCut y regresarlo</summary>
        <div class="wg-body"><ol>
          <li>Entra a <strong>Crear</strong> y agrega tus archivos (de tu dispositivo o de Drive).</li>
          <li>Toca <strong>Compartir archivos</strong> y elige CapCut, Edits u otra app. Si no aparece, usa “Guardar video” y ábrelo desde esa app.</li>
          <li>Edita y exporta en tu app de edición.</li>
          <li>Vuelve a Wanders, toca <strong>Importar edición</strong>, elige el archivo y escribe el nombre del proyecto.</li>
          <li>Toca <strong>Guardar edición en Drive</strong>.</li>
        </ol>
        <p>Al compartir o guardar, el límite actual es de 128 MB por vez. Si tu video pesa más, usa <strong>Descargar archivos</strong> o envía menos archivos a la vez.</p></div></details>

      <details class="wg-help"><summary>Colección marina y Wanders IA</summary>
        <div class="wg-body"><ol>
          <li>Abre el botón <strong>✦ Wanders AI</strong> de Inicio y elige <strong>Ocean ID</strong>.</li>
          <li>Sube una foto, toca identificar y revisa el resultado. La IA puede equivocarse: confirma tú la especie.</li>
          <li>Toca <strong>Guardar avistamiento</strong>. Se guarda en tu Google Drive (carpeta Wanders Studio / Colección marina).</li>
          <li>En <strong>Marine Collection</strong> toca <strong>Sincronizar con Drive</strong> para actualizar la colección entre tus dispositivos. Necesitas tener Drive conectado en Galería.</li>
          <li>Para tu <strong>Bitácora de buceo</strong>, baja en Marine Collection, elige qué incluir y toca <strong>Crear bitácora</strong>. Luego ábrela, compártela o guárdala en Drive (carpeta Wanders Studio / Bitácoras).</li>
        </ol>
        <p>Si la IA tarda mucho, toca <strong>Cancelar</strong>. Tus especies guardadas antes siguen ahí.</p></div></details>

      <details class="wg-help"><summary>Mis recuerdos no salen en el día correcto</summary>
        <div class="wg-body"><p>Wanders usa primero la fecha en que se tomó la foto. Si no la tiene, la busca en el nombre del archivo (por ejemplo IMG_20250307) y, como último recurso, usa la fecha de Drive. Los videos de algunas cámaras pueden quedar en la fecha de subida.</p></div></details>

      <button type="button" class="wg-link" id="wgResetCard">Mostrar de nuevo la tarjeta “Primeros pasos”</button>
    `;

    settings.appendChild(box);

    $("wgOpenGuide").onclick = openGuide;
    $("wgResetCard").onclick = () => { store(HIDE_KEY, false); refreshHomeCard(); go("home"); };
  }

  function init() {
    installStyles();
    buildHomeCard();
    buildEditorGuide();
    buildHelpCenter();
    refreshHomeCard();
    if (!stored(SEEN_KEY)) setTimeout(openGuide, 600);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
