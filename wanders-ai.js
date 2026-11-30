
// WANDERS AI 9.0
// Ocean Intelligence

import {
  getApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";

const $ = id => document.getElementById(id);

let mode = "species";
let photo = null;
let previewURL = null;
let busy = false;
let model = null;

const tools = {
  species: {
    name: "Ocean ID",
    icon: "🐠",
    description: "Identifica especies marinas",
    placeholder: "Lugar de avistamiento, profundidad u otros detalles...",
    image: true,
    prompt: `
      Actúa como especialista en biología marina.
      Analiza la fotografía proporcionada.
      Indica nombre común, nombre científico,
      familia, distribución, hábitat,
      alimentación y comportamiento.
      Explica los rasgos visibles que sustentan
      la identificación.
      Indica el nivel de confianza cualitativo
      y posibles especies similares.
      Si no puedes identificarla, dilo.
      No inventes información.
    `
  },

  caption: {
    name: "Creator AI",
    icon: "✍",
    description: "Crea captions para tus publicaciones",
    placeholder: "Describe tu experiencia, destino o publicación...",
    image: false,
    prompt: `
      Actúa como creador de contenido especializado
      en viajes, buceo y naturaleza.
      Escribe tres opciones de caption para Instagram:
      una breve, una educativa y una divertida.
      Usa un tono auténtico, ligero y positivo.
      Evita frases dramáticas y clichés.
      Agrega cinco hashtags relevantes.
      No inventes experiencias personales.
    `
  },

  editing: {
    name: "Magic Advisor",
    icon: "📸",
    description: "Mejora tus fotografías",
    placeholder: "Describe el resultado que buscas...",
    image: true,
    prompt: `
      Actúa como fotógrafo submarino profesional.
      Analiza la iluminación, balance de blancos,
      dominante de color, contraste y composición.
      Recomienda ajustes conservadores para
      brillo, contraste, saturación, recuperación
      de rojo, temperatura, sombras, altas luces,
      nitidez y reducción de neblina.
      Explica qué ajustes son prioritarios.
      Busca un resultado natural, no exagerado.
      No afirmes haber modificado la fotografía.
    `
  },

  facts: {
    name: "Ocean Facts",
    icon: "🌊",
    description: "Explora el mundo marino",
    placeholder: "Ej. Tiburón toro, mantarraya, pez payaso...",
    image: false,
    prompt: `
      Actúa como divulgador de biología marina.
      Explica el animal o tema solicitado.
      Incluye nombre científico cuando corresponda,
      distribución, características, comportamiento,
      alimentación, conservación y curiosidades.
      Distingue hechos de información incierta.
      No inventes datos ni referencias.
      Utiliza un lenguaje claro y educativo.
    `
  }
};

function status(message) {
  $("waiStatus").textContent = message;
}

async function getModel() {
  if (model) return model;

  let app;

  for (let i = 0; i < 40; i++) {
    try {
      app = getApp();
      break;
    } catch (_) {
      await new Promise(r => setTimeout(r, 250));
    }
  }

  if (!app) {
    throw new Error(
      "Firebase no está conectado."
    );
  }

  const ai = getAI(app, {
    backend: new GoogleAIBackend()
  });

  model = getGenerativeModel(ai, {
    model: "gemini-4-hydrogen"
  });

  return model;
}

function selectMode(value) {
  if (busy) return;

  mode = value;

  const tool = tools[value];

  document.querySelectorAll(
    "[data-wai-mode]"
  ).forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.waiMode === value
    );
  });

  $("waiTitle").textContent = tool.name;

  $("waiDescription").textContent =
    tool.description;

  $("waiText").placeholder =
    tool.placeholder;

  $("waiResult").textContent = "";

  status("");
}

function clearPhoto() {
  if (previewURL) {
    URL.revokeObjectURL(previewURL);
  }

  photo = null;
  previewURL = null;

  $("waiPhoto").value = "";
  $("waiPreview").removeAttribute("src");
  $("waiPreview").hidden = true;
  $("waiRemove").hidden = true;
}

function selectPhoto(file) {
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    status("Selecciona una imagen JPG o PNG.");
    return;
  }

  clearPhoto();

  photo = file;
  previewURL = URL.createObjectURL(file);

  $("waiPreview").src = previewURL;
  $("waiPreview").hidden = false;
  $("waiRemove").hidden = false;

  status("Fotografía preparada.");
}

async function prepareImage(file) {
  const bitmap = await createImageBitmap(file);

  try {
    const scale = Math.min(
      1,
      1600 / Math.max(
        bitmap.width,
        bitmap.height
      )
    );

    const canvas = document.createElement(
      "canvas"
    );

    canvas.width = Math.max(
      1, Math.round(bitmap.width * scale)
    );

    canvas.height = Math.max(
      1, Math.round(bitmap.height * scale)
    );

    canvas.getContext("2d").drawImage(
      bitmap,
      0,
      0,
      canvas.width,
      canvas.height
    );

    return {
      inlineData: {
        mimeType: "image/jpeg",
        data: canvas
          .toDataURL("image/jpeg", .85)
          .split(",")[1]
      }
    };

  } finally {
    bitmap.close();
  }
}

function setBusy(value) {
  busy = value;

  $("waiStudio").querySelectorAll(
    "button,input,textarea"
  ).forEach(el => {
    el.disabled = value;
  });

  $("waiGenerate").textContent = value
    ? "Analizando..."
    : "Generar con Wanders AI";
}

async function generate() {
  if (busy) return;

  const tool = tools[mode];
  const message = $("waiText").value.trim();

  if (tool.image && !photo) {
    status("Agrega una fotografía primero.");
    return;
  }

  if (!photo && !message) {
    status("Escribe una descripción o pregunta.");
    return;
  }

  if (!getAuth().currentUser) {
    status("Inicia sesión en Wanders Cloud.");
    return;
  }

  setBusy(true);

  $("waiResult").textContent = "";

  try {
    status("Conectando con Ocean Intelligence...");

    const aiModel = await getModel();

    const prompt = `
      Responde en español.
      ${tool.prompt}

      Contexto proporcionado por el usuario:
      ${message || "Sin contexto adicional."}

      Organiza la respuesta en secciones breves.
    `;

    const parts = [prompt];

    if (photo) {
      parts.push(await prepareImage(photo));
    }

    const result = await aiModel.generateContent(
      parts
    );

    const answer = result.response.text();

    $("waiResult").textContent =
      answer || "No se recibió una respuesta.";

    status("✓ Análisis terminado.");

  } catch (error) {
    console.error("Wanders AI:", error);

    status(
      "No se pudo completar: " + error.message
    );

  } finally {
    setBusy(false);
  }
}

function installStyles() {
  const style = document.createElement("style");

  style.textContent = `
    #waiStudio {
      color: #183B40;
      font-family: inherit;
      max-width: 1000px;
      margin: 0 auto;
      padding: 20px 0;
    }

    #waiStudio * {
      box-sizing: border-box;
    }

    .waiHero {
      background: #183B40;
      color: #F4F3EE;
      border-radius: 24px;
      padding: 28px;
      margin-bottom: 20px;
    }

    .waiHero small {
      letter-spacing: 3px;
      color: #A4C3AD;
    }

    .waiHero h1 {
      color: #F4F3EE;
      margin: 10px 0;
      font-size: 30px;
    }

    .waiTools {
      display: grid;
      grid-template-columns: repeat(4,1fr);
      gap: 10px;
      margin-bottom: 20px;
    }

    #waiStudio button {
      font-family: inherit;
      cursor: pointer;
      border-radius: 12px;
      border: 1px solid #A4C3AD;
      background: #F4F3EE;
      color: #183B40;
      padding: 12px;
    }

    .waiTool {
      min-height: 90px;
      text-align: left;
    }

    .waiTool span {
      display: block;
      font-size: 24px;
      margin-bottom: 8px;
    }

    #waiStudio .waiTool.active {
      background: #A4C3AD;
      border-color: #648C76;
    }

    .waiCard {
      background: #F4F3EE;
      border: 1px solid #A4C3AD;
      border-radius: 20px;
      padding: 20px;
      margin-bottom: 16px;
    }

    #waiText {
      width: 100%;
      min-height: 110px;
      resize: vertical;
      padding: 15px;
      background: #F4F3EE;
      color: #183B40;
      border: 1px solid #A4C3AD;
      border-radius: 12px;
      font-family: inherit;
      font-size: 16px;
      margin: 12px 0;
    }

    #waiPreview {
      width: 100%;
      max-height: 340px;
      object-fit: contain;
      border-radius: 14px;
      background: #101D20;
      margin: 12px 0;
    }

    #waiStudio [hidden] {
      display: none !important;
    }

    #waiStudio #waiGenerate {
      background: #183B40;
      color: #F4F3EE;
      width: 100%;
      font-weight: 600;
      padding: 16px;
      margin-top: 12px;
    }

    #waiStudio button:disabled {
      opacity: .55;
      cursor: wait;
    }

    #waiResult {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      line-height: 1.8;
      font-size: 14px;
      color: #183B40;
    }

    #waiStatus {
      color: #183B40;
      font-size: 13px;
      margin: 12px 0;
    }

    .waiActions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    #waiLaunch {
      background: #A4C3AD;
      color: #183B40;
      border: 1px solid #648C76;
      border-radius: 16px;
      padding: 16px;
      width: 100%;
      margin: 16px 0;
      font-family: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    @media(max-width:700px) {
      .waiTools {
        grid-template-columns: repeat(2,1fr);
      }

      .waiHero {
        padding: 20px;
      }

      .waiCard {
        padding: 15px;
      }
    }
  `;

  document.head.appendChild(style);
}

function init() {
  if ($("waiStudio")) return;

  const home = $("home");

  if (!home) {
    console.warn("Wanders AI: Home no encontrado.");
    return;
  }

  installStyles();

  const page = document.createElement("section");

  page.id = "wandersAI";
  page.className = "page";

  page.innerHTML = `
    <div id="waiStudio">

      <button id="waiBack">
        ← Volver al inicio
      </button>

      <div class="waiHero">
        <small>WANDERS STUDIO 9.0</small>
        <h1>Ocean Intelligence</h1>
        <p>Explore. Discover. Create.</p>
      </div>

      <div class="waiTools">
        ${Object.entries(tools).map(
          ([key, tool]) => `
            <button
              class="waiTool"
              data-wai-mode="${key}">
              <span>${tool.icon}</span>
              ${tool.name}
            </button>
          `
        ).join("")}
      </div>

      <div class="waiCard">
        <h2 id="waiTitle"></h2>
        <p id="waiDescription"></p>

        <div class="waiActions">
          <button id="waiUpload">
            ＋ Agregar fotografía
          </button>

          <button id="waiRemove" hidden>
            Quitar fotografía
          </button>
        </div>

        <input
          id="waiPhoto"
          type="file"
          accept="image/*"
          hidden>

        <img id="waiPreview" hidden
          alt="Fotografía para analizar">

        <textarea id="waiText"></textarea>

        <small>
          Al generar, la imagen y el texto
          se envían a Gemini para su análisis.
          No incluyas información confidencial.
        </small>

        <button id="waiGenerate">
          Generar con Wanders AI
        </button>

        <div id="waiStatus"></div>
      </div>

      <div class="waiCard">
        <h3>Resultado</h3>

        <div id="waiResult"></div>

        <div class="waiActions">
          <button id="waiCopy">
            Copiar resultado
          </button>

          <button id="waiClear">
            Nuevo análisis
          </button>
        </div>
      </div>

      <small>
        La inteligencia artificial puede cometer
        errores. Verifica las identificaciones
        de especies con fuentes especializadas.
      </small>

    </div>
  `;

  home.after(page);

  const launch = document.createElement("button");

  launch.id = "waiLaunch";

  launch.textContent =
    "✦ Wanders AI — Ocean Intelligence";

  home.appendChild(launch);

  launch.onclick = () => {
    openSection("wandersAI");
  };

  $("waiBack").onclick = () => {
    openSection("home");
  };

  $("waiUpload").onclick = () => {
    $("waiPhoto").click();
  };

  $("waiPhoto").onchange = event => {
    selectPhoto(event.target.files[0]);
  };

  $("waiRemove").onclick = clearPhoto;

  $("waiGenerate").onclick = generate;

  $("waiCopy").onclick = async () => {
    const answer = $("waiResult").textContent;

    if (!answer) return;

    try {
      await navigator.clipboard.writeText(answer);
      status("✓ Resultado copiado.");
    } catch (_) {
      status("Selecciona y copia el texto manualmente.");
    }
  };

  $("waiClear").onclick = () => {
    clearPhoto();
    $("waiText").value = "";
    $("waiResult").textContent = "";
    status("");
  };

  page.querySelectorAll(
    "[data-wai-mode]"
  ).forEach(button => {
    button.onclick = () => {
      selectMode(button.dataset.waiMode);
    };
  });

  selectMode("species");

  console.log("Wanders AI 9.0 — Ready");
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded", init
  );
} else {
  init();
}
