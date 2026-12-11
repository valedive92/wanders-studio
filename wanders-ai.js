/* WANDERS STUDIO · Wanders AI (Ocean Intelligence)
   Un solo archivo ordenado. Se carga cuando abres Wanders AI
   (lo inicia ai-loader.js), no al abrir la app.

   Herramientas:  Ocean ID · Marine Collection · Creator AI ·
                  Photo Advisor · Ocean Facts · Smart Tags
   La colección marina se guarda en tu Google Drive (marine-store.js). */

import { getApp } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth, onAuthStateChanged } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { getAI, getGenerativeModel, GoogleAIBackend } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";

import { createMarineStore } from "./marine-store.js?v=3";
import { buildLogbook } from "./bitacora.js?v=3";

const $ = id => document.getElementById(id);

const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
const AI_TIMEOUT = 120000;

// ---------------------------------------------------------------------
// Herramientas y textos para la IA
// ---------------------------------------------------------------------

const SPECIES_PROMPT = `
Actúa como especialista en biología marina.
Analiza la fotografía y utiliza el contexto geográfico
y la profundidad proporcionados por el usuario.
No inventes datos ni asegures una especie si no
hay evidencia suficiente.

Devuelve exclusivamente un objeto JSON válido:
{
  "commonName": "",
  "scientificName": "",
  "family": "",
  "category": "",
  "confidence": "Alta, Media, Baja o No identificada",
  "location": "",
  "depth": "",
  "habitat": "",
  "distribution": "",
  "diet": "",
  "behavior": "",
  "identification": "",
  "similarSpecies": "",
  "conservation": "",
  "curiosity": "",
  "tags": []
}

Si un dato no puede determinarse, indica
"No determinado". No inventes porcentajes
de confianza ni estados de conservación.
`;

const CREATOR_PROMPT = `
Eres un creador de contenido especializado
en buceo, viajes y fotografía submarina.
Escribe contenido auténtico, natural,
positivo y profesional.
Evita clichés, dramatismo y frases
motivacionales exageradas.
No inventes experiencias, destinos,
profundidades ni especies observadas.
Si hay una fotografía, utiliza sus
características visibles sin inventar
detalles.
Respeta el formato, idioma y tono
solicitados por el usuario.
Para reels, incluye gancho inicial,
secuencia de escenas y cierre.
Para publicaciones educativas, diferencia
hechos de información incierta.
Entrega contenido listo para copiar.

PERSONALIDAD WANDERS BY VALE:
Escribe como una creadora de contenido
apasionada por el buceo, la fotografía,
los viajes y la vida marina.
El texto debe sentirse humano, espontáneo,
interesante, ligero y con personalidad.
No incluyas eslóganes de Wanders Studio.
No utilices "Explore. Capture. Create."
No repitas literalmente la descripción
del usuario.
Evita sonar como folleto turístico,
documental o anuncio publicitario.
Para el estilo natural y positivo,
escribe entre una y tres frases breves.
Para el estilo divertido, utiliza humor
sutil y referencias auténticas al buceo.
Para el estilo cinematográfico, sé visual
sin caer en dramatismos.
Para el estilo educativo, combina datos
interesantes con un lenguaje casual.
Usa máximo cinco hashtags relevantes.
No agregues hashtags genéricos por obligación.
Entrega únicamente el contenido solicitado.

REGLAS PRIORITARIAS DE ESTILO:
Escribe como una persona real que disfruta
viajar, bucear y compartir sus aventuras.
Utiliza un lenguaje natural, casual,
espontáneo y contemporáneo.
En español, utiliza un tono mexicano
natural, sin exagerar los modismos.
Respeta el idioma, formato y tono
seleccionados por el usuario.
Para captions de Instagram:
- Prefiere textos breves.
- Evita introducciones innecesarias.
- Evita sonar como una agencia de publicidad.
- Evita frases motivacionales genéricas.
- No seas dramático ni demasiado poético.
- No inventes especies, destinos o experiencias.
- Usa entre cero y tres emojis naturales.
- Incluye hashtags solo si son pertinentes.
- No expliques cómo escribiste el caption.
- Entrega contenido listo para publicar.
Evita expresiones como:
"Sumérgete en la magia"
"La majestuosidad del océano"
"Un viaje transformador"
"Una experiencia inolvidable"
"Conectar con la naturaleza"
"Un mundo lleno de maravillas"
Ejemplos del estilo deseado:
"Un día más haciendo lo que más me gusta. 🤿"
"Siempre hay algo nuevo bajo el agua."
"Mi tipo de oficina. 🌊"
"Más burbujas, menos pendientes."
"Qué bonito coincidir con estos gigantes."
"Definitivamente necesito más días así."
Los ejemplos son referencias de tono.
No los repitas automáticamente.
Crea textos originales según la imagen.
`;

const FACTS_PROMPT = `
Actúa como divulgador de biología marina
especializado en educación para buzos.
Explica los temas de manera clara,
interesante y científicamente prudente.
Cuando corresponda, incluye:
- Nombre común y científico.
- Características físicas.
- Hábitat y distribución.
- Alimentación y comportamiento.
- Reproducción.
- Conservación y amenazas.
- Curiosidades.
- Cómo reconocer la especie durante un buceo.
No inventes cifras ni referencias.
No afirmes haber consultado fuentes externas.
Aclara qué información necesita verificación.
Adapta la extensión al formato solicitado.
Promueve la observación responsable,
sin tocar ni perseguir fauna marina.
`;

const TAGS_PROMPT = `
Analiza la fotografía y su contexto.
Genera etiquetas útiles para una biblioteca
de fotografía de viajes y naturaleza.
Organízalas en:
Especies, ubicación, ambiente, actividad,
tipo de fotografía y colores predominantes.
No inventes ubicaciones ni identificaciones.
Marca las especies inciertas como probables.
Incluye una lista final de etiquetas
separadas por comas, lista para copiar.
`;

const ADVISOR_SETTINGS = [
  ["brightness", "Brillo", -25, 25],
  ["contrast", "Contraste", -20, 25],
  ["saturation", "Saturación", -20, 20],
  ["red", "Recuperación de rojos", 0, 40],
  ["warmth", "Temperatura", -25, 25],
  ["tint", "Matiz", -20, 20],
  ["shadows", "Sombras", -20, 30],
  ["highlights", "Altas luces", -30, 20],
  ["structure", "Estructura", 0, 20],
  ["sharpness", "Nitidez", 0, 20],
  ["dehaze", "Eliminar neblina", 0, 20],
  ["ambiance", "Ambiente", -15, 20]
];

const FORMATS = {
  caption: [
    "Caption corto",
    "Caption educativo",
    "Guion para Reel de 15 segundos",
    "Guion para Reel de 30 segundos",
    "Carrusel de Instagram",
    "Historia de Instagram",
    "Tres opciones de caption"
  ],
  facts: [
    "Ficha educativa completa",
    "Cinco datos curiosos",
    "Guía de identificación para buzos",
    "Comparación entre especies",
    "Explicación breve",
    "Preguntas de aprendizaje con respuestas"
  ]
};

const TONES = {
  caption: [
    "Natural y positivo",
    "Cinematográfico",
    "Educativo",
    "Divertido",
    "Profesional",
    "Minimalista"
  ],
  facts: ["Claro y educativo", "Científico", "Principiante", "Avanzado"]
};

// Íconos de línea (hereda el color del botón).
const ICON = path =>
  '<svg viewBox="0 0 24 24" aria-hidden="true">' + path + "</svg>";

const TOOL_ICONS = {
  species: ICON('<path d="M2 12c3-6 9-8 13-3l5-3v12l-5-3c-4 5-10 3-13-3z"/><circle cx="7.5" cy="11" r=".9"/>'),
  collection: ICON('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
  caption: ICON('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>'),
  editing: ICON('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  facts: ICON('<path d="M2 9c3-3 5-3 8 0s5 3 8 0l4 0M2 15c3-3 5-3 8 0s5 3 8 0l4 0"/>'),
  tags: ICON('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>')
};

const tools = {
  species: {
    name: "Ocean ID",
    icon: TOOL_ICONS.species,
    description: "Descubre las especies que encuentras bajo el agua.",
    placeholder: "Lugar, profundidad y detalles del avistamiento...",
    image: true,
    prompt: SPECIES_PROMPT
  },
  collection: {
    name: "Marine Collection",
    icon: TOOL_ICONS.collection,
    description: "Tu colección personal de encuentros marinos."
  },
  caption: {
    name: "Creator AI",
    icon: TOOL_ICONS.caption,
    description: "Transforma tus experiencias en publicaciones.",
    placeholder: "Describe tu experiencia, destino o publicación...",
    image: false,
    prompt: CREATOR_PROMPT
  },
  editing: {
    name: "Photo Advisor",
    icon: TOOL_ICONS.editing,
    description: "Descubre cómo mejorar tus fotografías.",
    placeholder: "¿Qué resultado te gustaría conseguir?",
    image: true
  },
  facts: {
    name: "Ocean Facts",
    icon: TOOL_ICONS.facts,
    description: "Aprende sobre el mundo marino.",
    placeholder: "Ej. Tiburón toro, mantarrayas, arrecifes...",
    image: false,
    prompt: FACTS_PROMPT
  },
  tags: {
    name: "Smart Tags",
    icon: TOOL_ICONS.tags,
    description: "Genera etiquetas para organizar tus imágenes.",
    placeholder: "Destino, actividad o contexto adicional...",
    image: true,
    prompt: TAGS_PROMPT
  }
};

// ---------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------

let mode = "species";
let photo = null;
let previewURL = null;
let auth = null;
let session = 0;
let store = null;
let task = null;          // análisis en curso (solo uno a la vez)
let lastResult = null;
let lastText = "";
let view = "species";     // vista de la colección: species | all
let favoritesOnly = false;
let returnSection = null; // de dónde llegó el flujo "Crear caption"
let workflowUser = null;
let advisor = null;       // {recommendations, photo, uid, session}
let aiClient = null;

class Cancelled extends Error {}

// Se cumple cuando Firebase ya dijo si hay sesión iniciada o no.
let authKnown;
const authReady = new Promise(resolve => { authKnown = resolve; });

function whenAuthReady() {
  return Promise.race([
    authReady,
    new Promise(resolve => setTimeout(resolve, 8000))
  ]);
}

const uid = () => auth?.currentUser?.uid || null;

function el(tag, text, className) {
  const node = document.createElement(tag);

  if (text !== undefined) node.textContent = String(text);
  if (className) node.className = className;

  return node;
}

function value(data, key) {
  const v = data?.[key];

  return typeof v === "string" && v.trim() ? v.trim() : "No determinado";
}

function normalize(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function status(message) {
  const node = $("waiStatus");

  if (node) node.textContent = message;
}

function notify(message) {
  if (typeof window.wandersToast === "function") {
    window.wandersToast(message);
  } else {
    status(message);
  }
}

function needLogin() {
  status(
    "Inicia sesión en Wanders Cloud (Mi perfil) para usar Wanders AI."
  );
}

// ---------------------------------------------------------------------
// Conexión con la IA: modelos de respaldo, tiempo máximo y cancelar
// ---------------------------------------------------------------------

function modelFor(name) {
  if (!aiClient) {
    aiClient = getAI(getApp(), {backend: new GoogleAIBackend()});
  }

  return getGenerativeModel(aiClient, {model: name});
}

const NETWORK_ERROR =
  /load failed|failed to fetch|networkerror|error fetching|network request failed/i;

async function callModels(parts) {
  let network = false;

  for (let i = 0; i < MODELS.length; i++) {
    // Si la conexión se corta, se reintenta una vez con el mismo modelo.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await modelFor(MODELS[i]).generateContent(parts);
      } catch (error) {
        const message = String(error?.message || error);
        const cut = NETWORK_ERROR.test(message);
        const temporary = cut ||
          /\b(500|502|503|504|429|404)\b|high demand|overloaded|unavailable|not found/i
            .test(message);

        if (!temporary) throw error;

        network = cut;

        await new Promise(resolve => setTimeout(resolve, 1500));

        if (!cut) break;
      }
    }
  }

  throw new Error(network
    ? "No se pudo conectar con la IA. Revisa tu internet (Wi-Fi o datos) " +
      "e intenta de nuevo. Si sigue igual, cierra Safari por completo y " +
      "vuelve a abrir Wanders."
    : "Los modelos de Ocean Intelligence no están disponibles " +
      "temporalmente. Intenta nuevamente más tarde.");
}

function startTask() {
  if (task) throw new Error("Hay otro análisis en proceso.");

  task = {
    uid: uid(),
    session,
    cancelled: false,
    cancel: null,
    timer: null
  };

  setBusy(true);

  return task;
}

function endTask(current) {
  if (task !== current) return;

  clearTimeout(current.timer);
  task = null;
  setBusy(false);
}

function cancelTask() {
  if (!task) return;

  task.cancelled = true;

  if (task.cancel) task.cancel();
}

function guard(current) {
  if (current.cancelled) throw new Cancelled("Cancelado.");

  if (uid() !== current.uid || session !== current.session) {
    throw new Error("La sesión cambió.");
  }
}

// Pide una respuesta a la IA. Se detiene si pasan 60 s o si cancelas.
async function ask(parts, current) {
  const limit = new Promise((_, reject) => {
    current.timer = setTimeout(() => reject(new Error(
      "La IA tardó demasiado en responder. " +
      "Revisa tu conexión e intenta de nuevo."
    )), AI_TIMEOUT);
  });

  const cancel = new Promise((_, reject) => {
    current.cancel = () => reject(new Cancelled("Cancelado."));
  });

  try {
    const response = await Promise.race([callModels(parts), limit, cancel]);

    guard(current);

    const text = response.response.text();

    if (!text || !text.trim()) throw new Error("No se recibió una respuesta.");

    return text;
  } finally {
    clearTimeout(current.timer);
  }
}

function setBusy(state) {
  const studio = $("waiStudio");

  if (!studio) return;

  studio.querySelectorAll("button,input,textarea,select").forEach(node => {
    if (node.id === "waiCancel" || node.id === "waiBack") return;

    node.disabled = state;
  });

  $("waiCancel").hidden = !state;
  $("waiGenerate").textContent = state
    ? "Explorando..."
    : "Generar con Wanders AI";
}

// ---------------------------------------------------------------------
// Imágenes
// ---------------------------------------------------------------------

async function resizeImage(file, size = 1600, quality = .85) {
  const bitmap = await createImageBitmap(file);

  try {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");

    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#F4F3EE";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    bitmap.close();
  }
}

async function prepareImage(file, size) {
  const image = await resizeImage(file, size);

  return {inlineData: {mimeType: "image/jpeg", data: image.split(",")[1]}};
}

// ---------------------------------------------------------------------
// Resultados (texto y ficha de especie)
// ---------------------------------------------------------------------

function parseSpecies(text) {
  const clean = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");

  if (start < 0 || end < start) {
    throw new Error("No se recibió una ficha estructurada.");
  }

  const data = JSON.parse(clean.slice(start, end + 1));

  if (
    !data || typeof data !== "object" || Array.isArray(data) ||
    typeof data.commonName !== "string" || !data.commonName.trim()
  ) {
    throw new Error("Ficha de especie inválida.");
  }

  return data;
}

function inlineFormat(parent, text) {
  text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).forEach(part => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      parent.appendChild(el("strong", part.slice(2, -2)));
    } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      parent.appendChild(el("em", part.slice(1, -1)));
    } else if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      parent.appendChild(el("code", part.slice(1, -1)));
    } else {
      parent.appendChild(document.createTextNode(part));
    }
  });
}

function renderText(text, target) {
  target.replaceChildren();

  let list = null;

  text.split(/\r?\n/).forEach(raw => {
    const line = raw.trim();

    if (!line) {
      list = null;
      return;
    }

    if (/^[-*_]{3,}$/.test(line)) {
      target.appendChild(el("hr"));
      list = null;
      return;
    }

    if (/^#{1,6}\s/.test(line)) {
      const heading = el("h3");

      inlineFormat(heading, line.replace(/^#{1,6}\s+/, ""));
      target.appendChild(heading);
      list = null;
      return;
    }

    if (/^[-*•]\s/.test(line)) {
      if (!list || list.tagName !== "UL") {
        list = el("ul");
        target.appendChild(list);
      }

      const item = el("li");

      inlineFormat(item, line.replace(/^[-*•]\s+/, ""));
      list.appendChild(item);
      return;
    }

    if (/^\d+\.\s/.test(line)) {
      if (!list || list.tagName !== "OL") {
        list = el("ol");
        target.appendChild(list);
      }

      const item = el("li");

      inlineFormat(item, line.replace(/^\d+\.\s+/, ""));
      list.appendChild(item);
      return;
    }

    list = null;

    const p = el("p");

    inlineFormat(p, line.replace(/^>\s*/, ""));
    target.appendChild(p);
  });
}

function addInfo(parent, title, content) {
  const box = el("div", undefined, "waiInfo");

  box.append(el("small", title), el("p", content));
  parent.appendChild(box);
}

function addSection(parent, title, content) {
  const section = el("div", undefined, "waiDetail");

  section.append(el("h3", title), el("p", content));
  parent.appendChild(section);
}

// Dibuja la ficha. Devuelve la <img> para poder ponerle la foto después.
function renderSpecies(data, imageURL, target) {
  target.replaceChildren();

  const header = el("div", undefined, "waiSpeciesHeader");
  const image = el("img");

  image.alt = value(data, "commonName");
  image.hidden = true;

  if (imageURL) {
    image.src = imageURL;
    image.hidden = false;
  }

  header.appendChild(image);

  const info = el("div");

  info.append(
    el("small", "WANDERS · OCEAN ID", "waiEyebrow"),
    el("h2", value(data, "commonName")),
    el("em", value(data, "scientificName")),
    el("div", "Confianza estimada: " + value(data, "confidence"), "waiConfidence"),
    el("p", value(data, "location") + " · " + value(data, "depth"))
  );
  header.appendChild(info);
  target.appendChild(header);

  const grid = el("div", undefined, "waiInfoGrid");

  addInfo(grid, "Familia", value(data, "family"));
  addInfo(grid, "Categoría", value(data, "category"));
  addInfo(grid, "Hábitat", value(data, "habitat"));
  addInfo(grid, "Alimentación", value(data, "diet"));
  target.appendChild(grid);

  addSection(target, "¿Cómo se identificó?", value(data, "identification"));
  addSection(target, "Distribución", value(data, "distribution"));
  addSection(target, "Comportamiento", value(data, "behavior"));
  addSection(target, "Especies similares", value(data, "similarSpecies"));
  addSection(target, "Conservación", value(data, "conservation"));

  const curiosity = el("div", undefined, "waiCuriosity");

  curiosity.append(el("h3", "✦ Dato curioso"), el("p", value(data, "curiosity")));
  target.appendChild(curiosity);

  if (Array.isArray(data.tags)) {
    const tags = el("div", undefined, "waiTags");

    data.tags
      .filter(tag => typeof tag === "string")
      .slice(0, 20)
      .forEach(tag => tags.appendChild(el("span", tag)));
    target.appendChild(tags);
  }

  profileButton(data, target);

  return image;
}

// "Conocer más sobre esta especie": ficha científica ampliada.
function profileButton(data, target) {
  const name = String(data?.scientificName || "").trim();

  if (!name || /desconocid|sin identificar|no determinad|no disponible|unknown|inciert/i.test(name)) {
    return;
  }

  const panel = el("div", undefined, "waiProfile");
  const button = el("button", "✦ Conocer más sobre esta especie");
  const output = el("div", undefined, "waiProfileText");
  const note = el(
    "small",
    "Información educativa generada por IA. " +
    "Verifica los datos con fuentes especializadas."
  );
  const owner = uid();
  const startSession = session;

  output.hidden = true;
  panel.append(button, output, note);
  target.appendChild(panel);

  let profile = data.extendedProfile || "";

  if (profile) {
    button.textContent = "✦ Ver ficha científica";
  }

  button.onclick = async () => {
    if (!owner || uid() !== owner || session !== startSession || !panel.isConnected) {
      return;
    }

    if (profile) {
      output.hidden = !output.hidden;

      if (!output.hidden) renderText(profile, output);

      button.textContent = output.hidden
        ? "✦ Ver ficha científica"
        : "Ocultar ficha científica";
      return;
    }

    let current;

    try {
      current = startTask();
    } catch (error) {
      notify(error.message);
      return;
    }

    button.textContent = "Consultando información marina…";
    output.hidden = false;
    output.textContent = "Preparando ficha científica ampliada…";

    const stop = el("button", "Cancelar");

    stop.onclick = cancelTask;
    panel.insertBefore(stop, output);

    try {
      const answer = await ask([`
Actúa como especialista en biología marina.
Elabora una ficha educativa en español sobre
el siguiente taxón propuesto:
${JSON.stringify({
  commonName: data.commonName,
  scientificName: name,
  confidence: data.confidence
})}
La identificación procede de una IA y no
debe considerarse una confirmación científica.
Incluye:
1. Taxonomía y características físicas.
2. Tamaño habitual y máximo conocido.
3. Hábitat y rango de profundidad.
4. Distribución geográfica.
5. Alimentación.
6. Comportamiento y reproducción.
7. Cómo reconocerlo durante un buceo.
8. Diferencias con especies similares.
9. Conservación y amenazas.
10. Tres curiosidades interesantes.
Usa lenguaje claro para buzos y fotógrafos.
No inventes cifras, fuentes ni referencias.
Si desconoces un dato, indícalo.
No afirmes haber consultado fuentes externas.
Aclara cualquier incertidumbre taxonómica.
Responde en secciones de texto con encabezados.
`], current);

      profile = answer;
      data.extendedProfile = answer;
      output.replaceChildren();
      renderText(answer, output);
      button.textContent = "Ocultar ficha científica";

      // Guarda la ficha en todos los avistamientos de esa especie.
      if (store) {
        store.items()
          .filter(item => item.data?.scientificName === data.scientificName)
          .forEach(item => {
            store.update(item.id, {data: {...item.data, extendedProfile: answer}});
          });
      }
    } catch (error) {
      if (!(error instanceof Cancelled) && panel.isConnected) {
        output.textContent = error.message;
        button.textContent = "Volver a intentar";
      } else if (panel.isConnected) {
        output.hidden = true;
        button.textContent = "✦ Conocer más sobre esta especie";
      }
    } finally {
      stop.remove();
      endTask(current);
    }
  };
}

// ---------------------------------------------------------------------
// Pantalla: modos, foto y resultado
// ---------------------------------------------------------------------

function resetResult() {
  lastResult = null;
  lastText = "";

  $("waiResult").replaceChildren();
  showSave(false);
  $("waiResultCard").hidden = true;
}

function clearPhoto() {
  if (previewURL) URL.revokeObjectURL(previewURL);

  photo = null;
  previewURL = null;

  $("waiPhoto").value = "";
  $("waiPreview").removeAttribute("src");
  $("waiPreview").hidden = true;
  $("waiRemove").hidden = true;
  clearAdvisor();
}

function selectPhoto(file) {
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    status("Selecciona una fotografía válida.");
    return;
  }

  clearPhoto();
  resetResult();

  photo = file;
  previewURL = URL.createObjectURL(file);

  $("waiPreview").src = previewURL;
  $("waiPreview").hidden = false;
  $("waiRemove").hidden = false;

  status("Fotografía preparada.");
}

function fillSelect(node, options) {
  node.replaceChildren();
  options.forEach(option => node.add(new Option(option, option)));
}

function loadMarineChoices() {
  const select = $("wcoMarine");

  select.replaceChildren(new Option("Elegir especie", ""));

  if (!store) return;

  const species = new Map();

  store.items().forEach(item => {
    const common = item.data?.commonName;
    const scientific = item.data?.scientificName;

    if (!common) return;

    species.set(
      scientific || common,
      scientific ? common + " (" + scientific + ")" : common
    );
  });

  [...species.values()]
    .sort((a, b) => a.localeCompare(b, "es"))
    .forEach(label => select.add(new Option(label, label)));
}

function selectMode(next) {
  if (task || !tools[next]) return;

  mode = next;

  const tool = tools[next];

  document.querySelectorAll("[data-wai-mode]").forEach(button => {
    const active = button.dataset.waiMode === next;

    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  resetResult();
  status("");

  const isCollection = next === "collection";
  const options = next === "caption" || next === "facts";

  $("waiForm").hidden = isCollection;
  $("waiCollection").hidden = !isCollection;

  if (isCollection) {
    openCollection();
    return;
  }

  $("waiTitle").textContent = tool.name;
  $("waiDescription").textContent = tool.description;
  $("waiText").placeholder = tool.placeholder;
  $("waiUpload").textContent = tool.image
    ? "＋ Agregar fotografía"
    : "＋ Agregar fotografía opcional";

  $("wcoPanel").hidden = !options;

  if (options) {
    fillSelect($("wcoFormat"), FORMATS[next]);
    fillSelect($("wcoTone"), TONES[next]);
    loadMarineChoices();
  }

  // Photo Advisor tiene su propio botón de análisis.
  const advising = next === "editing";

  $("wpaPanel").hidden = !advising;
  $("waiGenerate").hidden = advising;
  clearAdvisor();
}

function buildPrompt() {
  const tool = tools[mode];
  let prompt = tool.prompt;

  if (mode === "caption" || mode === "facts") {
    prompt += `
Formato solicitado:
${$("wcoFormat").value}
Estilo:
${$("wcoTone").value}
Idioma:
${$("wcoLanguage").value}
Utiliza el idioma solicitado, incluso
si otra instrucción general pide español.
`;
  }

  return prompt;
}

async function generate() {
  if (task || mode === "collection" || mode === "editing") return;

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

  if (!uid()) {
    needLogin();
    return;
  }

  const currentMode = mode;
  const currentPhoto = photo;
  const current = startTask();

  resetResult();

  try {
    status("Conectando con Ocean Intelligence...");

    const parts = [`
Responde en español.
${buildPrompt()}

Contexto proporcionado por el usuario:
${message || "Sin contexto adicional."}

Considera el contexto junto con la imagen.
No inventes datos que el usuario no proporcionó.
`];

    if (currentPhoto) parts.push(await prepareImage(currentPhoto));

    guard(current);

    const answer = await ask(parts, current);

    $("waiResultCard").hidden = false;

    if (currentMode === "species") {
      let data;

      try {
        data = parseSpecies(answer);
      } catch (_) {
        renderText(answer, $("waiResult"));
        lastText = $("waiResult").innerText;
        status("Análisis terminado. La respuesta no tiene formato de ficha.");
        return;
      }

      const thumbnail = await resizeImage(currentPhoto, 420, .75);

      guard(current);

      lastResult = {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        context: message,
        data,
        image: thumbnail,
        owner: current.uid
      };

      renderSpecies(data, thumbnail, $("waiResult"));
      lastText = $("waiResult").innerText;
      showSave(true);
    } else {
      renderText(answer, $("waiResult"));
      lastText = $("waiResult").innerText;
    }

    status("✓ Análisis terminado.");
  } catch (error) {
    if (error instanceof Cancelled) {
      status("Análisis cancelado.");
    } else {
      console.error("Wanders AI:", error);

      if (current.session === session) {
        status("No se pudo completar: " + error.message);
      }
    }
  } finally {
    endTask(current);
  }
}

// Muestra u oculta "Guardar avistamiento" junto con su campo de viaje.
function showSave(on) {
  $("waiSave").hidden = !on;
  $("waiTripBox").hidden = !on;

  if (on && store) {
    const trips = tripNames(store.items());

    $("waiTripList").replaceChildren(...trips.map(name => new Option(name)));
    $("waiTrip").value = store.items().find(item => item.trip)?.trip || "";
  }
}

function tripNames(all) {
  return [...new Set(all.map(item => item.trip).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es"));
}

function saveSighting() {
  if (!lastResult) return;

  if (!store || lastResult.owner !== uid()) {
    status("La sesión cambió. Realiza un nuevo análisis.");
    return;
  }

  try {
    const added = store.add({...lastResult, trip: $("waiTrip").value}, lastResult.image);

    if (!added) {
      status("Este avistamiento ya está guardado.");
      return;
    }

    showSave(false);
    status(
      window.WandersDrive?.connected()
        ? "✓ Avistamiento guardado en Marine Collection."
        : "✓ Avistamiento guardado en este dispositivo. " +
          "Conecta Google Drive para respaldarlo."
    );
  } catch (error) {
    status("No se pudo guardar: " + error.message);
  }
}

// ---------------------------------------------------------------------
// Marine Collection
// ---------------------------------------------------------------------

const UNKNOWN = /desconocid|unknown|no determinad|no disponible|sin identificar|inciert|no identificad/;

function speciesKey(item) {
  const scientific = normalize(item.data?.scientificName);

  return scientific && !UNKNOWN.test(scientific)
    ? scientific
    : "unconfirmed:" + item.id;
}

function placeOf(item) {
  const place = String(item.data?.location || "").trim();

  return /desconocid|no especificad|no disponible|sin datos|no indicad|no determinad/i
    .test(place) ? "" : place;
}

function dateText(item) {
  const date = new Date(item.date);

  return Number.isNaN(date.getTime())
    ? "Sin fecha registrada"
    : date.toLocaleDateString("es-MX");
}

function thumbBox(item, className) {
  const box = el("div", undefined, className || "waiThumb");

  box.innerHTML = window.WandersIcons.svg("fish", 26);

  if (store) {
    store.thumbURL(item).then(url => {
      if (!url || !box.isConnected) return;

      const image = el("img");

      image.src = url;
      image.alt = value(item.data, "commonName");
      image.loading = "lazy";
      box.replaceChildren(image);
      box.classList.add("hasImage");
    });
  }

  return box;
}

function updateFilterOptions(id, values, title) {
  const select = $(id);
  const previous = select.value;

  select.replaceChildren(new Option(title, ""));

  [...new Set(values.filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es"))
    .forEach(v => select.add(new Option(v, v)));

  if ([...select.options].some(o => o.value === previous)) {
    select.value = previous;
  }
}

function filteredItems() {
  const all = store ? store.items() : [];
  const search = normalize($("waiSearch").value);
  const category = $("marineCategory").value;
  const place = $("marineDestination").value;

  return all.filter(item => {
    const data = item.data;
    const haystack = normalize([
      data.commonName,
      data.scientificName,
      data.category,
      data.family,
      placeOf(item),
      item.context,
      ...(Array.isArray(data.tags) ? data.tags : [])
    ].join(" "));

    return haystack.includes(search) &&
      (!category || data.category === category) &&
      (!place || placeOf(item) === place) &&
      (!favoritesOnly || item.favorite);
  });
}

function drawStats(all) {
  const species = new Set(
    all.map(speciesKey).filter(key => !key.startsWith("unconfirmed:"))
  );
  const places = new Set(all.map(placeOf).map(normalize).filter(Boolean));
  const box = $("marineProStats");

  box.replaceChildren();

  [
    [species.size, "Especies propuestas"],
    [all.length, "Avistamientos"],
    [places.size, "Destinos"]
  ].forEach(([number, label]) => {
    const cell = el("div");

    cell.append(el("strong", number), el("small", label));
    box.appendChild(cell);
  });
}

function setFavorite(items, on) {
  items.forEach(item => store.update(item.id, {favorite: on}));
}

function removeSighting(item) {
  if (!confirm("¿Eliminar este avistamiento?")) return;

  try {
    store.remove(item.id);
  } catch (error) {
    $("marineStatus").textContent = error.message;
  }
}

function openDetail(items) {
  if (!items.length) return;

  const detail = $("waiCollectionDetail");
  const body = $("waiCollectionDetailBody");
  const first = items[0];
  const image = renderSpecies(first.data, null, body);

  store.thumbURL(first).then(url => {
    if (url && image.isConnected) {
      image.src = url;
      image.hidden = false;
    }
  });

  body.appendChild(el("h3", "Mis avistamientos (" + items.length + ")"));

  items.forEach(item => {
    const row = el("div", undefined, "waiSighting");
    const info = el("div", undefined, "waiSightingInfo");

    info.append(
      el("strong", item.mediaType === "video" ? "Video" : "Fotografía"),
      el("p", dateText(item)),
      el("p", placeOf(item) || "Ubicación no registrada")
    );

    if (item.context) info.appendChild(el("p", item.context));

    const tripRow = el("div", undefined, "waiTripRow");
    const tripInput = el("input");

    tripInput.setAttribute("list", "waiTripList");
    tripInput.maxLength = 60;
    tripInput.placeholder = "Viaje (opcional)";
    tripInput.value = item.trip || "";
    tripInput.setAttribute("aria-label", "Viaje");

    const tripSave = el("button", "Guardar viaje");

    tripSave.onclick = () => {
      store.update(item.id, {trip: tripInput.value.trim()});
      tripSave.textContent = "✓ Guardado";
      renderCollection();
    };
    tripRow.append(tripInput, tripSave);
    info.appendChild(tripRow);

    if (item.mediaType === "video" && Number.isFinite(item.videoTime)) {
      info.appendChild(
        el("small", "Fotograma: " + item.videoTime.toFixed(1) + " segundos")
      );
    }

    row.append(thumbBox(item, "waiSightingThumb"), info);

    const actions = el("div", undefined, "waiActions");

    if (item.mediaType === "video" && item.sourceFileId) {
      const back = el("button", "Ver en mis memorias");

      back.onclick = async () => {
        back.disabled = true;

        try {
          if (typeof window.wandersOpenMemoryFile !== "function") {
            throw new Error("Mis memorias no está disponible.");
          }

          await window.wandersOpenMemoryFile(item.sourceFileId, item.videoTime);
        } catch (error) {
          window.wandersToast?.(error.message);
        } finally {
          back.disabled = false;
        }
      };
      actions.appendChild(back);
    }

    if (item.driveFileId) {
      const open = el("button", "Ver original");

      open.onclick = () => window.open(
        "https://drive.google.com/open?id=" + encodeURIComponent(item.driveFileId),
        "_blank",
        "noopener,noreferrer"
      );
      actions.appendChild(open);
    }

    const remove = el("button", "Eliminar");

    remove.onclick = () => {
      removeSighting(item);
      $("waiCollectionDetail").hidden = true;
      body.replaceChildren();
    };
    actions.appendChild(remove);
    row.appendChild(actions);
    body.appendChild(row);
  });

  detail.hidden = false;
  detail.scrollIntoView({behavior: "smooth", block: "start"});
}

function speciesCard(group) {
  const first = group[0];
  const card = el("article", undefined, "waiSpeciesCard");
  const withThumb = group.find(item => item.hasThumb || item.thumbId) || first;

  card.appendChild(thumbBox(withThumb));

  const body = el("div", undefined, "waiCardBody");
  const places = [...new Set(group.map(placeOf).filter(Boolean))];

  body.append(
    el("h3", value(first.data, "commonName")),
    el("em", value(first.data, "scientificName")),
    el(
      "p",
      group.length + (group.length === 1 ? " avistamiento" : " avistamientos") +
      (places.length ? " · " + places.slice(0, 2).join(", ") : "")
    )
  );

  const actions = el("div", undefined, "waiActions");
  const isFavorite = group.some(item => item.favorite);
  const favorite = el("button", isFavorite ? "★ Favorito" : "☆ Favorito");

  favorite.classList.toggle("waiFavorite", isFavorite);
  favorite.onclick = () => setFavorite(group, !isFavorite);

  const open = el("button", "Ver ficha y encuentros");

  open.onclick = () => openDetail(group);
  actions.append(favorite, open);
  body.appendChild(actions);
  card.appendChild(body);

  return card;
}

function sightingCard(item) {
  const card = el("article", undefined, "waiSpeciesCard");

  card.appendChild(thumbBox(item));

  const body = el("div", undefined, "waiCardBody");

  body.append(
    el("h3", value(item.data, "commonName")),
    el("em", value(item.data, "scientificName")),
    el("p", (placeOf(item) || "Ubicación no registrada") + " · " + dateText(item))
  );

  const actions = el("div", undefined, "waiActions");
  const favorite = el("button", item.favorite ? "★ Favorito" : "☆ Favorito");

  favorite.classList.toggle("waiFavorite", Boolean(item.favorite));
  favorite.onclick = () => setFavorite([item], !item.favorite);

  const open = el("button", "Ver ficha");

  open.onclick = () => openDetail([item]);

  const remove = el("button", "Eliminar");

  remove.onclick = () => removeSighting(item);
  actions.append(favorite, open, remove);
  body.appendChild(actions);
  card.appendChild(body);

  return card;
}

function renderCollection() {
  const list = $("waiCollectionList");

  if (!$("waiCollection") || $("waiCollection").hidden) return;

  list.replaceChildren();

  if (!uid() || !store) {
    $("marineProStats").replaceChildren();
    list.appendChild(el("p", "Inicia sesión en Wanders Cloud (Mi perfil) para ver tu colección."));
    return;
  }

  const all = store.items();

  drawStats(all);
  updateFilterOptions("marineCategory", all.map(i => i.data?.category), "Categorías");
  updateFilterOptions("marineDestination", all.map(placeOf), "Destinos");
  fillLogbookScope(all);
  $("waiTripList").replaceChildren(...tripNames(all).map(name => new Option(name)));

  $("marineSyncStatus").textContent = store.state.message ||
    (window.WandersDrive?.connected()
      ? "Tu colección se guarda en tu Google Drive."
      : "Guardada en este dispositivo. Conecta Google Drive en Galería para respaldarla.");

  const items = filteredItems();
  const byName = $("marineOrder").value === "name";

  let cards;

  if (view === "species") {
    const groups = new Map();

    items.forEach(item => {
      const key = speciesKey(item);

      if (!groups.has(key)) groups.set(key, []);

      groups.get(key).push(item);
    });

    cards = [...groups.values()];
    cards.sort((a, b) => byName
      ? value(a[0].data, "commonName").localeCompare(value(b[0].data, "commonName"), "es")
      : String(b[0].date).localeCompare(String(a[0].date)));

    $("waiCollectionCount").textContent =
      cards.length + (cards.length === 1 ? " ficha" : " fichas");
  } else {
    cards = [...items];
    cards.sort((a, b) => byName
      ? value(a.data, "commonName").localeCompare(value(b.data, "commonName"), "es")
      : String(b.date).localeCompare(String(a.date)));

    $("waiCollectionCount").textContent =
      cards.length + (cards.length === 1 ? " avistamiento" : " avistamientos");
  }

  if (!cards.length) {
    list.appendChild(el("p", all.length
      ? "No se encontraron coincidencias. Prueba con otra búsqueda o quita los filtros."
      : "Tu colección comienza con tu primer avistamiento. " +
        "Usa Ocean ID, identifica una especie y toca “Guardar avistamiento”."));
    return;
  }

  cards.forEach(entry => {
    list.appendChild(view === "species" ? speciesCard(entry) : sightingCard(entry));
  });
}

// --- Bitácora de buceo ---------------------------------------------------

let logbook = null;   // {html, name}

function fillLogbookScope(all) {
  const select = $("marineLogScope");
  const current = select.value;
  const places = [...new Set(all.map(placeOf).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es"));
  const trips = tripNames(all);

  select.replaceChildren(new Option("Toda la colección", ""));

  [["Viajes", "trip:", trips], ["Destinos", "place:", places]].forEach(([label, prefix, names]) => {
    if (!names.length) return;

    const group = document.createElement("optgroup");

    group.label = label;
    names.forEach(name => group.appendChild(new Option(name, prefix + name)));
    select.appendChild(group);
  });

  if ([...select.options].some(option => option.value === current)) select.value = current;
}

function blobDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function logbookThumb(group) {
  const item = group.find(x => x.hasThumb || x.thumbId);

  if (!item) return "";

  try {
    const url = await store.thumbURL(item);

    return url ? await blobDataURL(await (await fetch(url)).blob()) : "";
  } catch (_) {
    return "";
  }
}

async function makeLogbook() {
  const out = $("marineLogOut");
  const note = $("marineLogStatus");
  const scope = $("marineLogScope").value;

  out.hidden = true;
  logbook = null;

  if (!store) {
    needLogin();
    return;
  }

  const scopeName = scope.replace(/^(trip|place):/, "");
  const items = store.items().filter(item =>
    !scope || (scope.startsWith("trip:") ? item.trip === scopeName : placeOf(item) === scopeName));

  if (!items.length) {
    note.textContent = "Todavía no hay avistamientos para incluir.";
    return;
  }

  $("marineLogMake").disabled = true;
  note.textContent = "Armando tu bitácora…";

  try {
    const places = new Map();

    items.forEach(item => {
      const place = item.trip || placeOf(item) || "Ubicación no registrada";

      if (!places.has(place)) places.set(place, new Map());

      const species = places.get(place);
      const key = speciesKey(item);

      if (!species.has(key)) species.set(key, []);
      species.get(key).push(item);
    });

    const trips = [];

    for (const [place, species] of places) {
      const list = [];

      for (const group of species.values()) {
        const first = group[0];

        group.sort((a, b) => String(a.date).localeCompare(String(b.date)));

        list.push({
          common: value(first.data, "commonName"),
          scientific: first.data?.scientificName,
          family: first.data?.family,
          category: first.data?.category,
          habitat: first.data?.habitat,
          curiosity: first.data?.curiosity,
          thumb: await logbookThumb(group),
          sightings: group.map(item => ({
            date: item.date,
            depth: item.data?.depth,
            notes: item.context
          })),
          first: group[0].date
        });
      }

      list.sort((a, b) => a.common.localeCompare(b.common, "es"));
      const sites = [...new Set([...species.values()].flat()
        .filter(item => item.trip).map(placeOf).filter(Boolean))];

      trips.push({place, sites: sites.slice(0, 4).join(", "), species: list});
    }

    // Destinos con avistamientos más recientes primero; sin lugar, al final.
    trips.sort((a, b) => {
      if (a.place === "Ubicación no registrada") return 1;
      if (b.place === "Ubicación no registrada") return -1;

      const last = t => t.species.flatMap(s => s.sightings.map(x => String(x.date))).sort().pop();

      return last(b).localeCompare(last(a));
    });

    const title = scope ? "Bitácora · " + scopeName : "Mi bitácora de buceo";
    const owner = auth?.currentUser?.displayName || "";
    const day = new Date().toISOString().slice(0, 10);
    const label = (scopeName || "completa").replace(/[^\p{L}\p{N} ._-]/gu, "").trim();

    logbook = {
      html: buildLogbook({title, owner, trips}),
      name: "Bitacora " + label + " " + day + ".html"
    };

    const total = trips.reduce((n, t) => n + t.species.length, 0);

    note.textContent = "✓ Lista: " + total + (total === 1 ? " especie" : " especies") +
      " en " + trips.length + (trips.length === 1 ? " sección." : " secciones.");
    $("marineLogShare").hidden = !navigator.canShare;
    out.hidden = false;
  } catch (error) {
    note.textContent = "No se pudo crear la bitácora: " + error.message;
  } finally {
    $("marineLogMake").disabled = false;
  }
}

function logbookFile() {
  return new File([logbook.html], logbook.name, {type: "text/html"});
}

function openLogbook() {
  if (!logbook) return;

  const url = URL.createObjectURL(logbookFile());

  window.open(url, "_blank") || (location.href = url);
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

async function shareLogbook() {
  if (!logbook) return;

  try {
    const file = logbookFile();

    if (!navigator.canShare?.({files: [file]})) {
      $("marineLogStatus").textContent = "Este dispositivo no permite compartir; usa “Guardar en Drive”.";
      return;
    }

    await navigator.share({files: [file], title: logbook.name});
  } catch (error) {
    if (error.name !== "AbortError") {
      $("marineLogStatus").textContent = "No se pudo compartir: " + error.message;
    }
  }
}

async function saveLogbook() {
  const note = $("marineLogStatus");
  const api = window.WandersDrive;

  if (!logbook) return;

  if (!api?.connected()) {
    note.textContent = "Primero conecta Google Drive en Galería y vuelve aquí.";
    return;
  }

  $("marineLogDrive").disabled = true;
  note.textContent = "Guardando en tu Drive…";

  try {
    const token = api.token();
    const folder = await api.path(["Wanders Studio", "Bitácoras"], token);
    const existing = await api.findFile(logbook.name, folder, token);

    if (existing) {
      await api.replace(existing.id, logbook.html, "text/html", token);
    } else {
      await api.upload(
        {name: logbook.name, parentId: folder, mimeType: "text/html"},
        logbook.html,
        token
      );
    }

    note.textContent = "✓ Guardada en Drive: Wanders Studio / Bitácoras.";
  } catch (error) {
    note.textContent = "No se pudo guardar en Drive: " + error.message;
  } finally {
    $("marineLogDrive").disabled = false;
  }
}

async function syncNow() {
  const button = $("marineSync");

  if (!store) {
    needLogin();
    return;
  }

  if (!window.WandersDrive?.connected()) {
    $("marineSyncStatus").textContent =
      "Primero conecta Google Drive en Galería y vuelve aquí.";
    return;
  }

  button.disabled = true;

  try {
    await store.sync();
  } catch (_) {
    /* el mensaje ya quedó en store.state.message */
  } finally {
    button.disabled = false;
    renderCollection();
  }
}

function openCollection() {
  $("waiCollectionDetail").hidden = true;
  $("waiCollectionDetailBody").replaceChildren();
  renderCollection();

  if (!store || !window.WandersDrive?.connected()) return;

  // Evita repetir la sincronización si acaba de hacerse y no hay cambios.
  const last = store.state.lastSync ? Date.parse(store.state.lastSync) : 0;

  if (!store.pending() && Date.now() - last < 60000) return;

  store.sync().catch(() => {}).finally(renderCollection);
}

// ---------------------------------------------------------------------
// Photo Advisor
// ---------------------------------------------------------------------

function clearAdvisor() {
  advisor = null;

  if (!$("wpaResults")) return;

  $("wpaResults").hidden = true;
  $("wpaDiagnosis").replaceChildren();
  $("wpaSettings").replaceChildren();
  $("wpaStatus").textContent = "";
}

function bounds(id, low, high) {
  const input = $(id);

  if (input) {
    if (input.min !== "" && Number.isFinite(Number(input.min))) {
      low = Math.max(low, Number(input.min));
    }

    if (input.max !== "" && Number.isFinite(Number(input.max))) {
      high = Math.min(high, Number(input.max));
    }
  }

  if (low > high) throw new Error("Rango no compatible: " + id);

  return [low, high];
}

function safeValue(number, low, high) {
  const n = Number(number);

  return Number.isFinite(n)
    ? Math.max(low, Math.min(high, Math.round(n)))
    : Math.max(low, Math.min(high, 0));
}

function parseAdvisor(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start < 0 || end <= start) {
    throw new Error("La IA no devolvió ajustes válidos.");
  }

  const data = JSON.parse(text.slice(start, end + 1));

  if (!data?.adjustments || typeof data.adjustments !== "object" ||
      Array.isArray(data.adjustments)) {
    throw new Error("No se recibieron recomendaciones.");
  }

  return data;
}

function advisorSection(parent, title, text) {
  if (typeof text !== "string" || !text.trim()) return;

  const section = el("div", undefined, "wpaSection");

  section.append(el("h3", title), el("p", text));
  parent.appendChild(section);
}

function showAdvisor(data, recommendations) {
  const diagnosis = $("wpaDiagnosis");
  const sliders = $("wpaSettings");

  diagnosis.replaceChildren();
  sliders.replaceChildren();

  advisorSection(diagnosis, "Evaluación general", data.summary);
  advisorSection(diagnosis, "Color e iluminación", data.color);
  advisorSection(diagnosis, "Composición y enfoque", data.composition);
  advisorSection(diagnosis, "Consejos para tu próximo buceo", data.captureAdvice);

  ADVISOR_SETTINGS.forEach(([id, label, lowest, highest]) => {
    if (!$(id)) return;

    const [low, high] = bounds(id, lowest, highest);
    const current = safeValue(data.adjustments[id], low, high);

    recommendations[id] = current;

    const row = el("div", undefined, "wpaSetting");
    const heading = el("div");
    const output = el("strong", current);
    const slider = el("input");

    slider.type = "range";
    slider.min = low;
    slider.max = high;
    slider.step = 1;
    slider.value = current;
    slider.setAttribute("aria-label", label);
    slider.oninput = () => {
      recommendations[id] = Number(slider.value);
      output.textContent = slider.value;
    };

    heading.append(el("span", label), output);
    row.append(heading, slider);
    sliders.appendChild(row);
  });

  $("wpaResults").hidden = false;
}

async function analyzePhoto() {
  if (task) return;

  if (!photo) {
    $("wpaStatus").textContent = "Agrega una fotografía primero.";
    return;
  }

  if (!uid()) {
    $("wpaStatus").textContent =
      "Inicia sesión en Wanders Cloud (Mi perfil) para usar Wanders AI.";
    return;
  }

  clearAdvisor();

  const currentPhoto = photo;
  const current = startTask();

  $("wpaStatus").textContent = "Analizando luz, color y composición…";

  try {
    const ranges = {};

    ADVISOR_SETTINGS.forEach(([id, , low, high]) => {
      if ($(id)) ranges[id] = bounds(id, low, high);
    });

    const prompt = `
Eres especialista en fotografía submarina.
Analiza esta fotografía y recomienda
una edición natural, moderada y realista.
Respeta los colores de los animales,
la transparencia del agua y la iluminación.
No apliques cambios extremos.
No inventes información EXIF.
No afirmes conocer el enfoque exacto
a partir de una imagen reducida.
Contexto:
${JSON.stringify($("waiText").value.trim())}
Rangos permitidos de edición:
${JSON.stringify(ranges)}
Todos los valores son ajustes absolutos
con respecto a la fotografía original.
Cero significa no aplicar ese ajuste.
Devuelve exclusivamente JSON válido
con esta estructura:
{
  "summary": "Evaluación general",
  "color": "Consejos de color e iluminación",
  "composition": "Composición y enfoque",
  "captureAdvice": "Consejos para futuras fotografías",
  "adjustments": {
${ADVISOR_SETTINGS.map(([id]) => `    "${id}": 0`).join(",\n")}
  }
}
Responde en español.
Usa exclusivamente valores dentro
de los rangos permitidos.
Prioriza la naturalidad.
`;

    const text = await ask([prompt, await prepareImage(currentPhoto, 1024)], current);

    if (photo !== currentPhoto) return;

    const data = parseAdvisor(text);
    const recommendations = {};

    showAdvisor(data, recommendations);
    advisor = {recommendations, photo: currentPhoto, uid: current.uid, session: current.session};
    $("wpaStatus").textContent = "✓ Análisis terminado.";
  } catch (error) {
    $("wpaStatus").textContent = error instanceof Cancelled
      ? "Análisis cancelado."
      : "No se pudo analizar: " + error.message;
  } finally {
    endTask(current);
  }
}

async function applyAdvisor() {
  if (task) return;

  if (!advisor || advisor.photo !== photo || advisor.uid !== uid() || advisor.session !== session) {
    $("wpaStatus").textContent = "Realiza un nuevo análisis.";
    return;
  }

  if (typeof importPhoto !== "function" || typeof updateProValues !== "function" ||
      typeof scheduleRender !== "function") {
    $("wpaStatus").textContent = "El editor de Foto no está disponible.";
    return;
  }

  if (!confirm(
    "¿Abrir esta fotografía en Foto? " +
    "Se reemplazará la edición activa, pero no el archivo original."
  )) return;

  const chosen = advisor;
  const values = {...chosen.recommendations};

  $("wpaApply").disabled = true;

  try {
    await importPhoto(chosen.photo, chosen.photo.name || "wanders-photo.jpg");

    ADVISOR_SETTINGS.forEach(([id, , low, high]) => {
      const input = $(id);

      if (!input || !Object.hasOwn(values, id)) return;

      const [lowest, highest] = bounds(id, low, high);

      input.value = safeValue(values[id], lowest, highest);
    });

    if (typeof showingOriginal !== "undefined") showingOriginal = false;

    updateProValues();
    scheduleRender();
    openSection("editor");
  } catch (error) {
    $("wpaStatus").textContent =
      "No se pudieron aplicar los ajustes: " + error.message;
  } finally {
    $("wpaApply").disabled = false;
  }
}

// ---------------------------------------------------------------------
// Conexiones con el resto de la app
// ---------------------------------------------------------------------

// Identifica una especie a partir de una imagen (memorias, video, etc.).
window.wandersIdentifySpecies = async function (blob, context = "") {
  await whenAuthReady();

  if (!uid()) throw new Error("Inicia sesión en Wanders Cloud.");

  const current = startTask();

  try {
    const image = await prepareImage(blob);

    guard(current);

    const text = await ask([`
Responde en español.
${SPECIES_PROMPT}
Contexto del avistamiento:
${context || "Sin contexto adicional."}
No inventes ubicación ni profundidad.
Si existe incertidumbre, indícala.
`, image], current);

    const data = parseSpecies(text);
    const thumbnail = await resizeImage(blob, 420, .75);

    guard(current);

    return {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      context,
      data,
      image: thumbnail,
      owner: current.uid
    };
  } finally {
    endTask(current);
  }
};

// Guarda un resultado de identificación en Marine Collection.
window.wandersSaveMarineResult = function (result) {
  if (!result || !store || result.owner !== uid()) {
    throw new Error("Sesión no válida.");
  }

  return store.add(result, result.image);
};

// Abre una foto de Galería en Creator AI.
// Trae una foto de Drive y la deja lista en la herramienta pedida.
async function openFromDrive(fileId, filename, mode, message) {
  await whenAuthReady();

  if (task) throw new Error("Hay un análisis en proceso.");
  if (!uid()) throw new Error("Inicia sesión en Wanders Cloud.");
  if (!window.WandersDrive?.connected()) throw new Error("Conecta Google Drive.");

  const owner = uid();
  const startSession = session;
  const blob = await getDriveBlob(fileId);

  if (session !== startSession || uid() !== owner) {
    throw new Error("La sesión cambió.");
  }

  if (task) throw new Error("Hay un análisis en proceso.");
  if (!blob.type.startsWith("image/")) {
    throw new Error("Formato de imagen no compatible.");
  }

  openSection("wandersAI");
  selectMode(mode);
  $("waiText").value = "";
  resetResult();
  selectPhoto(new File([blob], filename || "wanders.jpg", {type: blob.type}));
  status(message);
}

window.wandersOpenCreatorAI = (fileId, filename) => openFromDrive(
  fileId, filename, "caption",
  "✓ Fotografía importada desde Galería. " +
  "Selecciona el estilo y genera tu caption."
);

window.wandersOpenIdentifyAI = (fileId, filename) => openFromDrive(
  fileId, filename, "species",
  "✓ Fotografía importada desde Galería. " +
  "Toca el botón para identificar el animal."
);

function canvasBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob
      ? resolve(blob)
      : reject(new Error("No se pudo preparar la imagen.")), "image/jpeg", .92);
  });
}

function scaledCanvas(source, width, height) {
  const scale = Math.min(1, 1600 / Math.max(width, height));
  const output = document.createElement("canvas");

  output.width = Math.max(1, Math.round(width * scale));
  output.height = Math.max(1, Math.round(height * scale));
  output.getContext("2d").drawImage(source, 0, 0, output.width, output.height);

  return output;
}

async function editedPhotoFile() {
  const workspace = $("editorWorkspace");
  const canvas = $("photoCanvas");

  if (!workspace || workspace.hidden || !canvas || !canvas.width || !canvas.height) {
    throw new Error("Abre y edita una fotografía primero.");
  }

  if (typeof showingOriginal !== "undefined") showingOriginal = false;
  if (typeof renderPhoto === "function") renderPhoto();

  const output = scaledCanvas(canvas, canvas.width, canvas.height);

  if (typeof window.wandersApplyWatermark === "function") {
    await window.wandersApplyWatermark(output);
  }

  return new File([await canvasBlob(output)], "wanders-edited-preview.jpg", {type: "image/jpeg"});
}

async function videoFrameFile() {
  const video = $("videoSource");

  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    throw new Error("Reproduce un video primero.");
  }

  video.pause();

  const seconds = video.currentTime;
  const output = scaledCanvas(video, video.videoWidth, video.videoHeight);
  const file = new File([await canvasBlob(output)], "wanders-video-frame.jpg", {type: "image/jpeg"});

  return {file, seconds};
}

// Foto o Video → Creator AI. Lo usan los botones "Crear caption con IA".
window.wandersSendToCreator = async function (source) {
  await whenAuthReady();

  if (task) throw new Error("Hay otro análisis en proceso.");
  if (!uid()) throw new Error("Inicia sesión en Wanders Cloud.");

  const owner = uid();
  const startSession = session;
  let file;
  let context;

  if (source === "editor") {
    file = await editedPhotoFile();
    context = "Crea contenido para Instagram basado en esta fotografía submarina editada.";
  } else {
    const frame = await videoFrameFile();

    file = frame.file;
    context =
      "Crea un caption para un video submarino. La imagen adjunta es " +
      "un fotograma del segundo " + frame.seconds.toFixed(1) +
      ". No inventes lo que sucede en el resto del video.";
  }

  if (session !== startSession || uid() !== owner) {
    throw new Error("La sesión cambió.");
  }

  returnSection = source;
  workflowUser = owner;

  openSection("wandersAI");
  selectMode("caption");
  selectPhoto(file);
  $("waiText").value = context;

  const back = $("wc18Return");

  back.hidden = false;
  back.textContent = source === "editor" ? "← Regresar a Foto" : "← Regresar a Video";
  status(source === "editor"
    ? "✓ Fotografía editada preparada."
    : "✓ Fotograma de video preparado.");
};

// ---------------------------------------------------------------------
// Estilos y pantalla
// ---------------------------------------------------------------------

function installStyles() {
  const style = document.createElement("style");

  style.textContent = `
#waiStudio {
  color: #183B40;
  font-family: Montserrat, sans-serif;
  max-width: 1050px;
  margin: 0 auto;
  padding: 18px 0 100px;
}
#waiStudio * { box-sizing: border-box; }
#waiStudio [hidden] { display: none !important; }
#waiStudio h2, #waiStudio h3, #waiStudio p {
  color: #183B40;
  overflow-wrap: anywhere;
}
#waiStudio p { line-height: 1.7; }
.waiHero {
  background: #A4C3AD;
  border-radius: 24px;
  padding: 28px;
  margin: 16px 0;
}
.waiHero h1 { color: #183B40; font-size: 30px; margin: 10px 0; }
.waiHero small, .waiEyebrow {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 2px;
}
.waiTools {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 20px;
}
#waiStudio button {
  font-family: inherit;
  cursor: pointer;
  border: 1px solid #A4C3AD;
  border-radius: 12px;
  background: #F4F3EE;
  color: #183B40;
  padding: 12px;
  font-size: 13px;
}
#waiStudio button:disabled { opacity: .55; cursor: wait; }
#waiStudio .waiTool {
  min-height: 100px;
  text-align: left;
  font-weight: 600;
}
.waiTool span { display: block; margin-bottom: 8px; }
.waiTool svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
#waiStudio .waiTool.active { background: #A4C3AD; border-color: #648C76; }
.waiCard {
  background: #F4F3EE;
  border: 1px solid #A4C3AD;
  border-radius: 20px;
  padding: 20px;
  margin-bottom: 16px;
}
#waiText, #waiSearch, #waiStudio select {
  width: 100%;
  padding: 15px;
  background: #F4F3EE;
  color: #183B40;
  border: 1px solid #A4C3AD;
  border-radius: 12px;
  font-family: inherit;
  font-size: 16px;
  margin: 12px 0;
}
#waiStudio select { margin: 4px 0 12px; padding: 12px; font-size: 14px; }
#waiText { min-height: 100px; resize: vertical; }
#waiPreview {
  width: 100%;
  max-height: 320px;
  object-fit: contain;
  background: #101D20;
  border-radius: 16px;
  margin: 12px 0;
}
#waiStudio #waiGenerate {
  width: 100%;
  padding: 16px;
  margin-top: 15px;
  background: #183B40;
  color: #F4F3EE;
  font-weight: 600;
}
#waiStudio #waiCancel, #waiStudio #wc18Return { width: 100%; margin-top: 10px; }
#waiStudio #waiSave { background: #A4C3AD; color: #183B40; font-weight: 600; }
#waiStatus, #wpaStatus { font-size: 13px; line-height: 1.6; margin: 12px 0; }
.waiActions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
#wcoPanel {
  border: 1px solid #A4C3AD;
  border-radius: 16px;
  padding: 14px;
  margin: 12px 0;
}
#wcoPanel label { display: block; font-size: 12px; font-weight: 600; }
.waiSpeciesHeader {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 20px;
  align-items: center;
  padding-bottom: 20px;
  border-bottom: 1px solid #A4C3AD;
}
.waiSpeciesHeader:has(> img[hidden]) { grid-template-columns: minmax(0, 1fr); }
.waiSpeciesHeader > img {
  width: 100%;
  aspect-ratio: 3/4;
  object-fit: cover;
  border-radius: 16px;
}
.waiSpeciesHeader h2 { font-size: 25px; line-height: 1.3; margin: 10px 0; }
.waiConfidence {
  display: inline-block;
  border-radius: 30px;
  background: #A4C3AD;
  padding: 7px 12px;
  margin-top: 12px;
  font-size: 11px;
}
.waiInfoGrid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 20px 0;
}
.waiInfo { border: 1px solid #A4C3AD; padding: 14px; border-radius: 14px; }
.waiInfo small { font-size: 11px; font-weight: 600; }
.waiInfo p { font-size: 13px; margin: 6px 0 0; }
.waiDetail { border-bottom: 1px solid #A4C3AD; padding: 8px 0 14px; }
.waiDetail h3 { font-size: 16px; }
.waiDetail p { font-size: 14px; white-space: pre-wrap; }
.waiCuriosity { background: #A4C3AD; padding: 18px; border-radius: 16px; margin: 18px 0; }
.waiCuriosity h3 { margin-top: 0; }
.waiTags { display: flex; flex-wrap: wrap; gap: 7px; margin: 16px 0; }
.waiTags span {
  background: #A4C3AD;
  color: #183B40;
  border-radius: 20px;
  padding: 7px 12px;
  font-size: 11px;
}
.waiProfile {
  margin: 18px 0;
  padding: 16px;
  border: 1px solid #A4C3AD;
  border-radius: 16px;
  background: #F4F3EE;
}
#waiStudio .waiProfile > button {
  display: block;
  width: 100%;
  padding: 14px;
  border-color: #648C76;
  background: #A4C3AD;
  font-weight: 600;
}
.waiProfileText { margin-top: 14px; font-size: 14px; line-height: 1.75; }
.waiProfile small { display: block; margin-top: 12px; }
#waiResult { line-height: 1.8; overflow-wrap: anywhere; font-size: 14px; }
#waiResult h3 { margin-top: 22px; font-size: 17px; }
#waiResult hr { border: 0; border-top: 1px solid #A4C3AD; margin: 20px 0; }
.marineFilters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px; }
.marineFilters .wide { grid-column: 1 / -1; }
#waiStudio #marineFavOnly[aria-pressed="true"] { background: #A4C3AD; border-color: #648C76; font-weight: 600; }
#marineProStats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 12px 0;
}
#marineProStats > div {
  background: #A4C3AD;
  color: #183B40;
  padding: 15px 8px;
  border-radius: 14px;
  text-align: center;
}
#marineProStats strong { display: block; font-size: 26px; }
#marineProStats small { font-size: 10px; }
#marineProView { display: flex; gap: 8px; margin: 16px 0; }
#marineProView button { flex: 1; }
#waiStudio #marineProView button.active { background: #A4C3AD; border-color: #648C76; }
.marineSync { border: 1px solid #A4C3AD; border-radius: 16px; padding: 14px; margin: 12px 0; }
.marineSync p { font-size: 13px; margin: 0 0 10px; }
.marineSync button { width: 100%; }
.marineLog { border: 1px solid #A4C3AD; border-radius: 16px; padding: 14px; margin: 12px 0; }
.waiTripRow { display: flex; gap: 6px; margin-top: 6px; }
.waiTripRow input { flex: 1; min-width: 0; }
#waiTripBox input { width: 100%; margin: 8px 0; }
.marineLog h3 { margin: 0 0 4px; }
.marineLog p { font-size: 13px; margin: 0 0 10px; }
.marineLog select, .marineLog > button { width: 100%; margin-bottom: 10px; }
#waiCollectionList {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
#waiCollectionList > p { grid-column: 1 / -1; }
.waiSpeciesCard {
  background: #F4F3EE;
  border: 1px solid #A4C3AD;
  border-radius: 18px;
  overflow: hidden;
  min-width: 0;
}
.waiThumb {
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 4/3;
  background: #A4C3AD;
  font-size: 32px;
}
.waiThumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.waiCardBody { padding: 12px; overflow-wrap: anywhere; }
.waiCardBody h3 { font-size: 16px; margin: 0 0 6px; }
.waiCardBody em { font-size: 12px; }
.waiCardBody p { font-size: 12px; margin: 8px 0; }
.waiCardBody button { width: 100%; }
#waiStudio button.waiFavorite { background: #A4C3AD; border-color: #648C76; font-weight: 600; }
#waiCollectionDetail { margin-top: 20px; scroll-margin-top: 20px; }
.waiSighting {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  border: 1px solid #A4C3AD;
  padding: 12px;
  border-radius: 12px;
  margin: 10px 0;
}
.waiSighting .waiActions { grid-column: 1 / -1; margin-top: 0; }
.waiSightingThumb { width: 80px; height: 80px; border-radius: 9px; overflow: hidden; display: grid; place-items: center; background: #A4C3AD; }
.waiSightingThumb img { width: 100%; height: 100%; object-fit: cover; }
.waiSightingInfo { font-size: 13px; overflow-wrap: anywhere; }
.waiSightingInfo p { margin: 2px 0; font-size: 13px; }
#wpaPanel { border: 1px solid #A4C3AD; border-radius: 18px; padding: 16px; margin: 16px 0; }
#wpaAnalyze, #wpaApply { width: 100%; background: #A4C3AD !important; font-weight: 600; margin-top: 12px; }
.wpaSetting { padding: 10px 0; border-bottom: 1px solid #A4C3AD; }
.wpaSetting > div { display: flex; justify-content: space-between; font-size: 14px; }
.wpaSetting input { width: 100%; }
.wpaSection h3 { font-size: 16px; margin: 0 0 6px; }
.wpaSection p { font-size: 14px; line-height: 1.65; white-space: pre-wrap; }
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
@media (max-width: 700px) {
  .waiTools { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .waiCard { padding: 15px; }
  .waiHero { padding: 20px; }
  .waiSpeciesHeader { grid-template-columns: 95px minmax(0, 1fr); gap: 12px; }
  .waiSpeciesHeader h2 { font-size: 19px; }
  #waiCollectionList { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .waiCardBody { padding: 10px; }
  .waiCardBody h3 { font-size: 14px; }
}
@media (max-width: 380px) {
  #waiCollectionList { grid-template-columns: 1fr; }
}
`;
  document.head.appendChild(style);
}

function buildPage() {
  const page = document.createElement("section");

  page.id = "wandersAI";
  page.className = "page";
  page.innerHTML = `
<div id="waiStudio">
  <button id="waiBack">← Volver al inicio</button>

  <div class="waiHero">
    <small>INTELIGENCIA SUBMARINA</small>
    <h1>Ocean Intelligence</h1>
    <p>Explore. Capture. Create.</p>
  </div>

  <div class="waiTools">
    ${Object.entries(tools).map(([key, tool]) => `
      <button class="waiTool" data-wai-mode="${key}">
        <span>${tool.icon}</span>
        ${tool.name}
      </button>
    `).join("")}
  </div>

  <div id="waiForm" class="waiCard">
    <h2 id="waiTitle"></h2>
    <p id="waiDescription"></p>

    <div id="wcoPanel" hidden>
      <label>Formato
        <select id="wcoFormat"></select>
      </label>
      <label>Estilo
        <select id="wcoTone"></select>
      </label>
      <label>Idioma
        <select id="wcoLanguage">
          <option value="Español">Español</option>
          <option value="Inglés">Inglés</option>
          <option value="Español e inglés">Bilingüe</option>
        </select>
      </label>
      <label>Mi colección marina
        <select id="wcoMarine"><option value="">Elegir especie</option></select>
      </label>
    </div>

    <div class="waiActions">
      <button id="waiUpload">＋ Agregar fotografía</button>
      <button id="waiRemove" hidden>Quitar fotografía</button>
    </div>
    <input id="waiPhoto" type="file" accept="image/*" hidden>
    <img id="waiPreview" hidden alt="Fotografía para analizar">
    <textarea id="waiText"></textarea>
    <small>
      Al generar, la imagen y el texto se envían a Gemini.
      No incluyas información confidencial.
    </small>

    <button id="waiGenerate">Generar con Wanders AI</button>
    <button id="waiCancel" hidden>Cancelar</button>

    <div id="wpaPanel" hidden>
      <small>WANDERS · PHOTO ADVISOR</small>
      <h3>Tu asesor de fotografía submarina</h3>
      <p>Analiza la imagen y obtén ajustes naturales para tu foto.</p>
      <button id="wpaAnalyze">✦ Analizar fotografía</button>
      <p id="wpaStatus" role="status"></p>
      <div id="wpaResults" hidden>
        <div id="wpaDiagnosis"></div>
        <h3>Ajustes recomendados</h3>
        <div id="wpaSettings"></div>
        <button id="wpaApply">Aplicar en Foto</button>
        <small>
          Puedes modificar los valores antes de aplicarlos.
          No se sobrescribe el archivo original.
        </small>
      </div>
    </div>

    <button id="wc18Return" hidden>← Regresar</button>
    <div id="waiStatus" role="status"></div>
  </div>

  <div id="waiResultCard" class="waiCard" hidden>
    <small>OCEAN INTELLIGENCE · RESULTADO</small>
    <div id="waiResult"></div>
    <div class="waiActions">
      <div id="waiTripBox" hidden>
        <input id="waiTrip" list="waiTripList" maxlength="60"
          placeholder="Viaje (opcional), ej. Cancún dic 2026" aria-label="Viaje">
        <datalist id="waiTripList"></datalist>
      </div>
      <button id="waiSave" hidden>＋ Guardar avistamiento</button>
      <button id="waiCopy">Copiar resultado</button>
      <button id="waiClear">Nuevo análisis</button>
    </div>
  </div>

  <div id="waiCollection" hidden>
    <div class="waiCard">
      <small>WANDERS · MARINE COLLECTION</small>
      <h2>Mi colección marina</h2>
      <p>Cada inmersión, un nuevo descubrimiento.</p>
      <strong id="waiCollectionCount"></strong>

      <input id="waiSearch" type="search" placeholder="Buscar especie o destino...">

      <div class="marineFilters">
        <select id="marineCategory" aria-label="Categoría"></select>
        <select id="marineDestination" aria-label="Destino"></select>
        <select id="marineOrder" aria-label="Orden">
          <option value="recent">Más recientes</option>
          <option value="name">Nombre A-Z</option>
        </select>
        <button id="marineFavOnly" aria-pressed="false">☆ Solo favoritos</button>
      </div>

      <div id="marineProStats"></div>

      <div id="marineProView">
        <button data-view="species" class="active">Especies</button>
        <button data-view="all">Todos los avistamientos</button>
      </div>

      <div class="marineSync">
        <p id="marineSyncStatus" role="status"></p>
        <button id="marineSync">${window.WandersIcons.svg("cloud")}Sincronizar con Drive</button>
      </div>

      <div class="marineLog">
        <h3>${window.WandersIcons.svg("book")}Bitácora de buceo</h3>
        <p>Una página con tus avistamientos, agrupada por destino y especie.</p>
        <select id="marineLogScope" aria-label="Qué incluir"></select>
        <button id="marineLogMake">Crear bitácora</button>
        <p id="marineLogStatus" role="status"></p>
        <div id="marineLogOut" class="waiActions" hidden>
          <button id="marineLogOpen">Abrir / imprimir</button>
          <button id="marineLogShare">Compartir</button>
          <button id="marineLogDrive">Guardar en Drive</button>
        </div>
      </div>

      <div class="waiActions">
        <button id="waiNewSighting">＋ Nuevo avistamiento</button>
      </div>
    </div>

    <div id="waiCollectionList"></div>

    <div id="waiCollectionDetail" class="waiCard" hidden>
      <button id="waiCloseDetail">Cerrar ficha</button>
      <div id="waiCollectionDetailBody"></div>
    </div>
  </div>

  <small>
    Las identificaciones y los datos generados por IA
    pueden contener errores. Verifica la información
    con fuentes especializadas.
  </small>
</div>
`;

  return page;
}

function wire() {
  $("waiBack").onclick = () => {
    cancelTask();
    openSection("home");
  };
  $("waiUpload").onclick = () => $("waiPhoto").click();
  $("waiPhoto").onchange = event => selectPhoto(event.target.files[0]);
  $("waiRemove").onclick = () => {
    clearPhoto();
    resetResult();
    status("");
  };
  $("waiGenerate").onclick = generate;
  $("waiCancel").onclick = cancelTask;
  $("waiSave").onclick = saveSighting;

  $("waiCopy").onclick = async () => {
    if (!lastText) return;

    try {
      await navigator.clipboard.writeText(lastText);
      status("✓ Resultado copiado.");
    } catch (_) {
      status("Selecciona y copia el resultado manualmente.");
    }
  };

  $("waiClear").onclick = () => {
    clearPhoto();
    $("waiText").value = "";
    resetResult();
    status("");
  };

  $("wcoMarine").onchange = () => {
    const selected = $("wcoMarine").value;

    if (!selected || !uid()) return;

    const text = $("waiText").value.trim();

    if (text.includes("Especie: " + selected)) return;

    $("waiText").value = text
      ? text + "\nEspecie: " + selected
      : "Especie: " + selected;
  };

  document.querySelectorAll("[data-wai-mode]").forEach(button => {
    button.onclick = () => selectMode(button.dataset.waiMode);
  });

  $("wpaAnalyze").onclick = analyzePhoto;
  $("wpaApply").onclick = applyAdvisor;

  $("wc18Return").onclick = () => {
    if (!returnSection || uid() !== workflowUser) {
      $("wc18Return").hidden = true;
      return;
    }

    openSection(returnSection);
  };

  // Colección
  $("waiSearch").oninput = renderCollection;
  $("marineCategory").onchange = renderCollection;
  $("marineDestination").onchange = renderCollection;
  $("marineOrder").onchange = renderCollection;

  $("marineFavOnly").onclick = () => {
    favoritesOnly = !favoritesOnly;
    $("marineFavOnly").setAttribute("aria-pressed", String(favoritesOnly));
    $("marineFavOnly").textContent = favoritesOnly ? "★ Solo favoritos" : "☆ Solo favoritos";
    renderCollection();
  };

  document.querySelectorAll("#marineProView button").forEach(button => {
    button.onclick = () => {
      view = button.dataset.view;
      document.querySelectorAll("#marineProView button").forEach(other => {
        other.classList.toggle("active", other === button);
      });
      renderCollection();
    };
  });

  $("marineSync").onclick = syncNow;
  $("marineLogMake").onclick = makeLogbook;
  $("marineLogOpen").onclick = openLogbook;
  $("marineLogShare").onclick = shareLogbook;
  $("marineLogDrive").onclick = saveLogbook;

  $("waiNewSighting").onclick = () => {
    clearPhoto();
    $("waiText").value = "";
    selectMode("species");
  };

  $("waiCloseDetail").onclick = () => {
    $("waiCollectionDetail").hidden = true;
    $("waiCollectionDetailBody").replaceChildren();
  };
}

async function connectAuth() {
  for (let i = 0; i < 40; i++) {
    try {
      auth = getAuth(getApp());
      break;
    } catch (_) {
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }

  if (!auth) {
    status("Firebase no está conectado.");
    return;
  }

  onAuthStateChanged(auth, user => {
    session++;
    cancelTask();

    if (store) store.dispose();

    store = user
      ? createMarineStore({uid: user.uid, onChange: renderCollection})
      : null;

    resetResult();
    clearPhoto();
    $("waiText").value = "";
    $("waiSearch").value = "";
    $("waiCollectionList").replaceChildren();
    $("waiCollectionDetailBody").replaceChildren();
    $("waiCollectionDetail").hidden = true;
    status("");

    if (store) {
      store.importLegacy().then(count => {
        if (count) renderCollection();
      });
    }

    if (mode === "collection") openCollection();

    authKnown();
  });
}

function init() {
  if ($("waiStudio")) return;

  const home = $("home");

  if (!home) {
    console.warn("Wanders AI: no se encontró la pantalla de inicio.");
    return;
  }

  installStyles();
  home.after(buildPage());
  wire();
  selectMode("species");
  connectAuth();
}

init();

// Avisa a ai-loader.js que ya está listo.
window.dispatchEvent(new Event("wanders-ai-ready"));
