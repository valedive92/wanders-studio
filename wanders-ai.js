
 // WANDERS AI 9.1
 // Ocean Intelligence - Marine Collection

import { getApp } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth, onAuthStateChanged } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";

const $ = id => document.getElementById(id);

let mode = "species";
let photo = null;
let previewURL = null;
let busy = false;
let model = null;
let lastResult = null;
let lastText = "";
let auth = null;
let session = 0;

const tools = {
  species: {
    name: "Ocean ID",
    icon: "🐠",
    description: "Descubre las especies que encuentras bajo el agua.",
    placeholder: "Lugar, profundidad y detalles del avistamiento...",
    image: true,
    prompt: `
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
`
  },

  collection: {
    name: "Marine Collection",
    icon: "🐚",
    description: "Tu colección personal de encuentros marinos."
  },

  caption: {
    name: "Creator AI",
    icon: "✦",
    description: "Transforma tus experiencias en publicaciones.",
    placeholder: "Describe tu experiencia, destino o publicación...",
    image: false,
    prompt: `
Actúa como creador de contenido de viajes,
buceo, aventura y naturaleza.
Escribe tres captions para Instagram:
uno breve, uno educativo y uno divertido.
Usa un tono natural, positivo y auténtico.
Evita dramatismo, clichés y frases motivacionales
genéricas. No inventes experiencias personales.
Agrega cinco hashtags relevantes.
Usa títulos y párrafos breves.
`
  },

  editing: {
    name: "Photo Advisor",
    icon: "📸",
    description: "Descubre cómo mejorar tus fotografías.",
    placeholder: "¿Qué resultado te gustaría conseguir?",
    image: true,
    prompt: `
Actúa como fotógrafo submarino profesional.
Analiza exposición, balance de blancos,
dominantes de color, contraste y composición.
Recomienda ajustes conservadores de brillo,
contraste, saturación, recuperación de rojo,
temperatura, sombras, altas luces, nitidez
y reducción de neblina.
Prioriza un resultado natural.
Explica qué ajustes realizar primero.
No afirmes haber editado la fotografía.
No supongas que todos los editores usan
la misma escala de ajustes.
`
  },

  facts: {
    name: "Ocean Facts",
    icon: "🌊",
    description: "Aprende sobre el mundo marino.",
    placeholder: "Ej. Tiburón toro, mantarrayas, arrecifes...",
    image: false,
    prompt: `
Actúa como divulgador de biología marina.
Explica el tema solicitado incluyendo,
cuando corresponda, nombre científico,
distribución, hábitat, alimentación,
comportamiento, conservación y curiosidades.
Distingue hechos de información incierta.
No inventes referencias ni datos.
Utiliza lenguaje claro y educativo.
`
  },

  tags: {
    name: "Smart Tags",
    icon: "🏷",
    description: "Genera etiquetas para organizar tus imágenes.",
    placeholder: "Destino, actividad o contexto adicional...",
    image: true,
    prompt: `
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
    throw new Error("Firebase no está conectado.");
  }

  const ai = getAI(app, {
    backend: new GoogleAIBackend()
  });

  model = getGenerativeModel(ai, {
    model: "gemini-3.5-flash",
});

  return model;
}

function element(tag, text, className) {
  const el = document.createElement(tag);

  if (text !== undefined) {
    el.textContent = String(text);
  }

  if (className) {
    el.className = className;
  }

  return el;
}

function value(data, key) {
  const v = data[key];

  return typeof v === "string" && v.trim()
    ? v.trim()
    : "No determinado";
}

function storageKey() {
  const user = auth?.currentUser;

  return user
    ? "wanders-marine-v1-" + user.uid
    : null;
}

function readCollection() {
  const key = storageKey();

  if (!key) return [];

  const raw = localStorage.getItem(key);

  if (!raw) return [];

  const data = JSON.parse(raw);

  if (!Array.isArray(data)) {
    throw new Error("Colección local inválida.");
  }

  return data;
}

function writeCollection(data) {
  const key = storageKey();

  if (!key) {
    throw new Error("Inicia sesión en Wanders Cloud.");
  }

  localStorage.setItem(key, JSON.stringify(data));
}

function resetResult() {
  lastResult = null;
  lastText = "";

  $("waiResult").replaceChildren();
  $("waiSave").hidden = true;
  $("waiResultCard").hidden = true;
}

function selectMode(next) {
  if (busy || !tools[next]) return;

  mode = next;

  const tool = tools[next];

  document.querySelectorAll("[data-wai-mode]")
    .forEach(button => {
      const active = button.dataset.waiMode === next;

      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

  resetResult();
  status("");

  $("waiForm").hidden = next === "collection";
  $("waiCollection").hidden = next !== "collection";

  if (next === "collection") {
    renderCollection();
    return;
  }

  $("waiTitle").textContent = tool.name;
  $("waiDescription").textContent = tool.description;
  $("waiText").placeholder = tool.placeholder;

  $("waiUpload").textContent = tool.image
    ? "＋ Agregar fotografía"
    : "＋ Agregar fotografía opcional";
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

async function resizeImage(file, size = 1600, quality = .85) {
  const bitmap = await createImageBitmap(file);

  try {
    const scale = Math.min(
      1,
      size / Math.max(bitmap.width, bitmap.height)
    );

    const canvas = document.createElement("canvas");

    canvas.width = Math.max(
      1, Math.round(bitmap.width * scale)
    );

    canvas.height = Math.max(
      1, Math.round(bitmap.height * scale)
    );

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#F4F3EE";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.drawImage(
      bitmap,
      0,
      0,
      canvas.width,
      canvas.height
    );

    return canvas.toDataURL("image/jpeg", quality);

  } finally {
    bitmap.close();
  }
}

async function prepareImage(file) {
  const image = await resizeImage(file);

  return {
    inlineData: {
      mimeType: "image/jpeg",
      data: image.split(",")[1]
    }
  };
}

function setBusy(state) {
  busy = state;

  $("waiStudio")
    .querySelectorAll("button,input,textarea")
    .forEach(el => {
      el.disabled = state;
    });

  $("waiGenerate").textContent = state
    ? "Explorando..."
    : "Generar con Wanders AI";
}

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

  if (!data || typeof data !== "object" ||
      Array.isArray(data) ||
      typeof data.commonName !== "string" ||
      !data.commonName.trim()) {
    throw new Error("Ficha de especie inválida.");
  }

  return data;
}

function addInfo(parent, title, content) {
  const box = element("div", undefined, "waiInfo");

  box.append(
    element("small", title),
    element("p", content)
  );

  parent.appendChild(box);
}

function addSection(parent, title, content) {
  const section = element("div", undefined, "waiDetail");

  section.append(
    element("h3", title),
    element("p", content)
  );

  parent.appendChild(section);
}

function renderSpecies(data, imageURL, target) {
  target.replaceChildren();

  const header = element("div", undefined, "waiSpeciesHeader");

  if (imageURL) {
    const image = element("img");

    image.src = imageURL;
    image.alt = value(data, "commonName");

    header.appendChild(image);
  }

  const info = element("div");

  info.append(
    element("small", "WANDERS · OCEAN ID", "waiEyebrow"),
    element("h2", value(data, "commonName")),
    element("em", value(data, "scientificName")),
    element(
      "div",
      "Confianza estimada: " + value(data, "confidence"),
      "waiConfidence"
    ),
    element(
      "p",
      value(data, "location") + " · " + value(data, "depth")
    )
  );

  header.appendChild(info);
  target.appendChild(header);

  const grid = element("div", undefined, "waiInfoGrid");

  addInfo(grid, "Familia", value(data, "family"));
  addInfo(grid, "Categoría", value(data, "category"));
  addInfo(grid, "Hábitat", value(data, "habitat"));
  addInfo(grid, "Alimentación", value(data, "diet"));

  target.appendChild(grid);

  addSection(
    target,
    "¿Cómo se identificó?",
    value(data, "identification")
  );

  addSection(
    target,
    "Distribución",
    value(data, "distribution")
  );

  addSection(
    target,
    "Comportamiento",
    value(data, "behavior")
  );

  addSection(
    target,
    "Especies similares",
    value(data, "similarSpecies")
  );

  addSection(
    target,
    "Conservación",
    value(data, "conservation")
  );

  const curiosity = element(
    "div", undefined, "waiCuriosity"
  );

  curiosity.append(
    element("h3", "✦ Dato curioso"),
    element("p", value(data, "curiosity"))
  );

  target.appendChild(curiosity);

  if (Array.isArray(data.tags)) {
    const tags = element("div", undefined, "waiTags");

    data.tags
      .filter(tag => typeof tag === "string")
      .slice(0, 20)
      .forEach(tag => {
        tags.appendChild(element("span", tag));
      });

    target.appendChild(tags);
  }
}

function inlineFormat(parent, text) {
  const parts = text.split(
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g
  );

  parts.forEach(part => {
    if (part.startsWith("**") && part.endsWith("**")) {
      parent.appendChild(
        element("strong", part.slice(2, -2))
      );

    } else if (part.startsWith("*") && part.endsWith("*")) {
      parent.appendChild(
        element("em", part.slice(1, -1))
      );

    } else if (part.startsWith("`") && part.endsWith("`")) {
      parent.appendChild(
        element("code", part.slice(1, -1))
      );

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
      target.appendChild(element("hr"));
      list = null;
      return;
    }

    if (/^#{1,6}\s/.test(line)) {
      const heading = element("h3");

      inlineFormat(
        heading,
        line.replace(/^#{1,6}\s+/, "")
      );

      target.appendChild(heading);
      list = null;
      return;
    }

    if (/^[-*•]\s/.test(line)) {
      if (!list || list.tagName !== "UL") {
        list = element("ul");
        target.appendChild(list);
      }

      const item = element("li");

      inlineFormat(item, line.replace(/^[-*•]\s+/, ""));
      list.appendChild(item);
      return;
    }

    if (/^\d+\.\s/.test(line)) {
      if (!list || list.tagName !== "OL") {
        list = element("ol");
        target.appendChild(list);
      }

      const item = element("li");

      inlineFormat(item, line.replace(/^\d+\.\s+/, ""));
      list.appendChild(item);
      return;
    }

    list = null;

    const p = element("p");

    inlineFormat(p, line.replace(/^>\s*/, ""));
    target.appendChild(p);
  });
}

async function generate() {
  if (busy || mode === "collection") return;

  const tool = tools[mode];
  const message = $("waiText").value.trim();
  const user = auth?.currentUser;

  if (tool.image && !photo) {
    status("Agrega una fotografía primero.");
    return;
  }

  if (!photo && !message) {
    status("Escribe una descripción o pregunta.");
    return;
  }

  if (!user) {
    status("Inicia sesión en Wanders Cloud.");
    return;
  }

  const currentSession = session;
  const currentMode = mode;
  const currentPhoto = photo;

  setBusy(true);
  resetResult();

  try {
    status("Conectando con Ocean Intelligence...");

    const aiModel = await getModel();

    const prompt = `
Responde en español.
${tool.prompt}

Contexto proporcionado por el usuario:
${message || "Sin contexto adicional."}

Considera el contexto junto con la imagen.
No inventes datos que el usuario no proporcionó.
`;

    const parts = [prompt];

    if (currentPhoto) {
      parts.push(await prepareImage(currentPhoto));
    }

    const result = await aiModel.generateContent(parts);

    if (
      currentSession !== session ||
      auth?.currentUser?.uid !== user.uid
    ) {
      return;
    }

    const answer = result.response.text();

    if (!answer || !answer.trim()) {
      throw new Error("No se recibió una respuesta.");
    }

    lastText = answer;

    $("waiResultCard").hidden = false;

    if (currentMode === "species") {
      let data;

      try {
        data = parseSpecies(answer);
      } catch (_) {
        renderText(answer, $("waiResult"));

        status(
          "Análisis terminado. La respuesta no tiene formato de ficha."
        );

        return;
      }

      const thumbnail = await resizeImage(
        currentPhoto, 420, .75
      );

      if (
        currentSession !== session ||
        auth?.currentUser?.uid !== user.uid
      ) {
        return;
      }

      lastResult = {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        context: message,
        data,
        image: thumbnail,
        owner: user.uid
      };

      renderSpecies(
        data,
        thumbnail,
        $("waiResult")
      );

      lastText = $("waiResult").innerText;
      $("waiSave").hidden = false;

    } else {
      renderText(answer, $("waiResult"));
      lastText = $("waiResult").innerText;
    }

    status("✓ Análisis terminado.");

  } catch (error) {
    console.error("Wanders AI:", error);

    if (currentSession === session) {
      status("No se pudo completar: " + error.message);
    }

  } finally {
    setBusy(false);
  }
}

function saveSighting() {
  if (!lastResult) return;

  if (lastResult.owner !== auth?.currentUser?.uid) {
    status("La sesión cambió. Realiza un nuevo análisis.");
    return;
  }

  try {
    const collection = readCollection();

    if (collection.some(item => item.id === lastResult.id)) {
      status("Este avistamiento ya está guardado.");
      return;
    }

    collection.unshift(lastResult);

    writeCollection(collection);

    $("waiSave").hidden = true;

    status("✓ Avistamiento guardado en Marine Collection.");

  } catch (error) {
    status("No se pudo guardar: " + error.message);
  }
}

function renderCollection() {
  const container = $("waiCollectionList");

  container.replaceChildren();

  if (!auth?.currentUser) {
    $("waiCollectionCount").textContent = "";

    container.appendChild(
      element("p", "Inicia sesión en Wanders Cloud.")
    );

    return;
  }

  let collection;

  try {
    collection = readCollection();
  } catch (error) {
    container.appendChild(
      element("p", "No se pudo leer la colección: " + error.message)
    );
    return;
  }

  const search = $("waiSearch").value
    .trim()
    .toLocaleLowerCase("es");

  const filtered = collection.filter(item => {
    const text = [
      item.data?.commonName,
      item.data?.scientificName,
      item.data?.location,
      item.context
    ].join(" ").toLocaleLowerCase("es");

    return text.includes(search);
  });

  $("waiCollectionCount").textContent =
    collection.length + " avistamientos guardados";

  if (!filtered.length) {
    container.appendChild(
      element(
        "p",
        collection.length
          ? "No se encontraron coincidencias."
          : "Tu colección comienza con tu primer avistamiento."
      )
    );

    return;
  }

  filtered.forEach(item => {
    if (!item.data) return;

    const card = element("article", undefined, "waiMarineCard");

    if (
      typeof item.image === "string" &&
      item.image.startsWith("data:image/jpeg;base64,")
    ) {
      const img = element("img");

      img.src = item.image;
      img.alt = value(item.data, "commonName");
      img.loading = "lazy";

      card.appendChild(img);
    }

    const body = element("div", undefined, "waiMarineBody");

    body.append(
      element("h3", value(item.data, "commonName")),
      element("em", value(item.data, "scientificName")),
      element("p", value(item.data, "location")),
      element("small", new Date(item.date).toLocaleDateString("es-MX"))
    );

    const actions = element("div", undefined, "waiActions");

    const view = element("button", "Ver ficha");

    view.onclick = () => {
      $("waiCollectionDetail").hidden = false;

      renderSpecies(
        item.data,
        typeof item.image === "string" &&
        item.image.startsWith("data:image/jpeg;base64,")
          ? item.image
          : null,
        $("waiCollectionDetailBody")
      );

      $("waiCollectionDetail").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    };

    const remove = element("button", "Eliminar");

    remove.onclick = () => {
      if (!confirm("¿Eliminar este avistamiento?")) return;

      try {
        writeCollection(
          readCollection().filter(entry => entry.id !== item.id)
        );

        $("waiCollectionDetail").hidden = true;
        $("waiCollectionDetailBody").replaceChildren();

        renderCollection();

      } catch (error) {
        alert("No se pudo eliminar: " + error.message);
      }
    };

    actions.append(view, remove);
    body.appendChild(actions);
    card.appendChild(body);

    container.appendChild(card);
  });
}

function installStyles() {
  const style = document.createElement("style");

  style.textContent = `
#waiStudio {
  color: #183B40;
  font-family: Montserrat, inherit;
  max-width: 1050px;
  margin: 0 auto;
  padding: 18px 0 100px;
}

#waiStudio * {
  box-sizing: border-box;
}

#waiStudio [hidden] {
  display: none !important;
}

#waiStudio h2,
#waiStudio h3,
#waiStudio p {
  color: #183B40;
  overflow-wrap: anywhere;
}

#waiStudio p {
  line-height: 1.7;
}

.waiHero {
  background: #A4C3AD;
  border-radius: 24px;
  padding: 28px;
  margin: 16px 0;
}

.waiHero h1 {
  color: #183B40;
  font-size: 30px;
  margin: 10px 0;
}

.waiHero small,
.waiEyebrow {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 2px;
}

.waiTools {
  display: grid;
  grid-template-columns: repeat(3, minmax(0,1fr));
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

#waiStudio button:disabled {
  opacity: .55;
  cursor: wait;
}

#waiStudio .waiTool {
  min-height: 100px;
  text-align: left;
  font-weight: 600;
}

.waiTool span {
  display: block;
  font-size: 25px;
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

#waiText,
#waiSearch {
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

#waiText {
  min-height: 100px;
  resize: vertical;
}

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

#waiStudio #waiSave {
  background: #A4C3AD;
  color: #183B40;
  font-weight: 600;
}

#waiStatus {
  font-size: 13px;
  line-height: 1.6;
  margin: 12px 0;
}

.waiActions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.waiSpeciesHeader {
  display: grid;
  grid-template-columns: 150px minmax(0,1fr);
  gap: 20px;
  align-items: center;
  padding-bottom: 20px;
  border-bottom: 1px solid #A4C3AD;
}

.waiSpeciesHeader > img {
  width: 100%;
  aspect-ratio: 3/4;
  object-fit: cover;
  border-radius: 16px;
}

.waiSpeciesHeader h2 {
  font-size: 25px;
  line-height: 1.3;
  margin: 10px 0;
}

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
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 12px;
  margin: 20px 0;
}

.waiInfo {
  border: 1px solid #A4C3AD;
  padding: 14px;
  border-radius: 14px;
}

.waiInfo small {
  font-size: 11px;
  font-weight: 600;
}

.waiInfo p {
  font-size: 13px;
  margin: 6px 0 0;
}

.waiDetail {
  border-bottom: 1px solid #A4C3AD;
  padding: 8px 0 14px;
}

.waiDetail h3 {
  font-size: 16px;
}

.waiDetail p {
  font-size: 14px;
  white-space: pre-wrap;
}

.waiCuriosity {
  background: #A4C3AD;
  padding: 18px;
  border-radius: 16px;
  margin: 18px 0;
}

.waiCuriosity h3 {
  margin-top: 0;
}

.waiTags {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin: 16px 0;
}

.waiTags span {
  background: #A4C3AD;
  color: #183B40;
  border-radius: 20px;
  padding: 7px 12px;
  font-size: 11px;
}

#waiResult {
  line-height: 1.8;
  overflow-wrap: anywhere;
  font-size: 14px;
}

#waiResult h3 {
  margin-top: 22px;
  font-size: 17px;
}

#waiResult hr {
  border: 0;
  border-top: 1px solid #A4C3AD;
  margin: 20px 0;
}

#waiCollectionList {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 14px;
}

.waiMarineCard {
  border: 1px solid #A4C3AD;
  border-radius: 18px;
  overflow: hidden;
}

.waiMarineCard > img {
  width: 100%;
  height: 190px;
  object-fit: cover;
}

.waiMarineBody {
  padding: 14px;
}

.waiMarineBody h3 {
  font-size: 16px;
  margin: 0 0 6px;
}

.waiMarineBody em {
  font-size: 12px;
}

.waiMarineBody p {
  font-size: 13px;
}

#waiCollectionDetail {
  margin-top: 20px;
  scroll-margin-top: 20px;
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
    grid-template-columns: repeat(2,minmax(0,1fr));
  }

  .waiCard {
    padding: 15px;
  }

  .waiHero {
    padding: 20px;
  }

  .waiSpeciesHeader {
    grid-template-columns: 95px minmax(0,1fr);
    gap: 12px;
  }

  .waiSpeciesHeader h2 {
    font-size: 19px;
  }

  #waiCollectionList {
    grid-template-columns: repeat(2,minmax(0,1fr));
  }

  .waiMarineCard > img {
    height: 150px;
  }
}

@media(max-width:380px) {
  #waiCollectionList {
    grid-template-columns: 1fr;
  }
}
`;

  document.head.appendChild(style);
}

async function connectAuth() {
  for (let i = 0; i < 40; i++) {
    try {
      auth = getAuth(getApp());
      break;
    } catch (_) {
      await new Promise(r => setTimeout(r, 250));
    }
  }

  if (!auth) {
    status("Firebase no está conectado.");
    return;
  }

  onAuthStateChanged(auth, () => {
    session++;

    resetResult();
    clearPhoto();

    $("waiText").value = "";
    $("waiSearch").value = "";
    $("waiCollectionList").replaceChildren();
    $("waiCollectionDetailBody").replaceChildren();
    $("waiCollectionDetail").hidden = true;

    status("");

    if (mode === "collection") {
      renderCollection();
    }
  });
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

    <div id="waiStatus" role="status"></div>
  </div>

  <div id="waiResultCard" class="waiCard" hidden>
    <small>OCEAN INTELLIGENCE · RESULTADO</small>

    <div id="waiResult"></div>

    <div class="waiActions">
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

      <input id="waiSearch"
        type="search"
        placeholder="Buscar especie o destino...">

      <small>
        Colección guardada en este navegador.
        Todavía no está sincronizada con Wanders Cloud.
      </small>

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

  home.after(page);

  const launch = document.createElement("button");

  launch.id = "waiLaunch";
  launch.textContent = "✦ Wanders AI — Ocean Intelligence";

  home.appendChild(launch);

  launch.onclick = () => openSection("wandersAI");

  $("waiBack").onclick = () => openSection("home");

  $("waiUpload").onclick = () => $("waiPhoto").click();

  $("waiPhoto").onchange = event => {
    selectPhoto(event.target.files[0]);
  };

  $("waiRemove").onclick = () => {
    clearPhoto();
    resetResult();
    status("");
  };

  $("waiGenerate").onclick = generate;

  $("waiSave").onclick = saveSighting;

  $("waiSearch").oninput = renderCollection;

  $("waiNewSighting").onclick = () => {
    clearPhoto();
    $("waiText").value = "";
    selectMode("species");
  };

  $("waiCloseDetail").onclick = () => {
    $("waiCollectionDetail").hidden = true;
    $("waiCollectionDetailBody").replaceChildren();
  };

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

  page.querySelectorAll("[data-wai-mode]")
    .forEach(button => {
      button.onclick = () => {
        selectMode(button.dataset.waiMode);
      };
    });

  selectMode("species");
  connectAuth();

  console.log("Wanders AI 9.1 — Ready");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

// ==========================================
// WANDERS MARINE COLLECTION 10.0
// Collection Upgrade
// ==========================================

function marineUpgrade() {
  if (!$("waiCollection") || $("marineFilters")) return;

  const filters = document.createElement("div");

  filters.id = "marineFilters";

  filters.innerHTML = `
    <div class="marineStats">
      <div>
        <strong id="marineTotal">0</strong>
        <small>Avistamientos</small>
      </div>
      <div>
        <strong id="marineSpecies">0</strong>
        <small>Especies registradas</small>
      </div>
      <div>
        <strong id="marineFavorites">0</strong>
        <small>Favoritos</small>
      </div>
    </div>

    <div class="marineFiltersRow">
      <select id="marineCategory">
        <option value="">Todas las categorías</option>
      </select>

      <select id="marineDestination">
        <option value="">Todos los destinos</option>
      </select>

      <select id="marineOrder">
        <option value="recent">Más recientes</option>
        <option value="name">Nombre A-Z</option>
        <option value="favorite">Solo favoritos</option>
      </select>
    </div>

    <p id="marineStatus" role="status"></p>
  `;

  $("waiSearch").after(filters);

  const style = document.createElement("style");

  style.textContent = `
    .marineStats {
      display: grid;
      grid-template-columns: repeat(3,minmax(0,1fr));
      gap: 10px;
      margin: 16px 0;
    }

    .marineStats > div {
      background: #A4C3AD;
      color: #183B40;
      border-radius: 16px;
      padding: 16px 8px;
      text-align: center;
    }

    .marineStats strong {
      display: block;
      font-size: 26px;
      margin-bottom: 6px;
    }

    .marineStats small {
      font-size: 11px;
    }

    .marineFiltersRow {
      display: grid;
      grid-template-columns: repeat(3,minmax(0,1fr));
      gap: 8px;
      margin-bottom: 14px;
    }

    .marineFiltersRow select {
      width: 100%;
      min-width: 0;
      padding: 12px;
      border: 1px solid #A4C3AD;
      border-radius: 12px;
      background: #F4F3EE;
      color: #183B40;
      font-family: inherit;
      font-size: 14px;
    }

    .marineFavorite {
      background: #A4C3AD !important;
      color: #183B40 !important;
    }

    #marineStatus {
      font-size: 12px;
    }

    @media(max-width:600px) {
      .marineFiltersRow {
        grid-template-columns: 1fr;
      }

      .marineStats strong {
        font-size: 22px;
      }
    }
  `;

  document.head.appendChild(style);

  function normalize(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function updateOptions(id, values, title) {
    const select = $(id);
    const previous = select.value;

    select.replaceChildren(new Option(title, ""));

    [...new Set(values.filter(Boolean))]
      .sort((a,b) => a.localeCompare(b, "es"))
      .forEach(v => select.add(new Option(v, v)));

    if ([...select.options].some(o => o.value === previous)) {
      select.value = previous;
    }
  }

  renderCollection = function () {
    const container = $("waiCollectionList");

    container.replaceChildren();

    $("waiCollectionDetail").hidden = true;
    $("waiCollectionDetailBody").replaceChildren();

    $("marineTotal").textContent = "0";
    $("marineSpecies").textContent = "0";
    $("marineFavorites").textContent = "0";
    $("waiCollectionCount").textContent = "";
    $("marineStatus").textContent = "";

    if (!auth?.currentUser) {
      updateOptions(
        "marineCategory", [], "Todas las categorías"
      );

      updateOptions(
        "marineDestination", [], "Todos los destinos"
      );

      container.appendChild(
        element("p", "Inicia sesión en Wanders Cloud.")
      );

      return;
    }

    let collection;

    try {
      collection = readCollection()
        .filter(item =>
          item &&
          item.data &&
          item.owner === auth.currentUser.uid
        );
    } catch (error) {
      $("marineStatus").textContent = error.message;
      return;
    }

    const uniqueSpecies = new Set(
      collection
        .map(item => normalize(item.data.scientificName))
        .filter(name =>
          name &&
          ![
            "no determinado",
            "no identificada",
            "desconocido"
          ].includes(name)
        )
    );

    $("marineTotal").textContent = collection.length;
    $("marineSpecies").textContent = uniqueSpecies.size;

    $("marineFavorites").textContent =
      collection.filter(item => item.favorite).length;

    updateOptions(
      "marineCategory",
      collection.map(item => item.data.category),
      "Todas las categorías"
    );

    updateOptions(
      "marineDestination",
      collection.map(item => item.data.location),
      "Todos los destinos"
    );

    const search = normalize($("waiSearch").value);
    const category = $("marineCategory").value;
    const destination = $("marineDestination").value;
    const order = $("marineOrder").value;

    const filtered = collection.filter(item => {
      const data = item.data;

      const searchable = normalize([
        data.commonName,
        data.scientificName,
        data.family,
        data.category,
        data.location,
        item.context,
        ...(Array.isArray(data.tags) ? data.tags : [])
      ].join(" "));

      return searchable.includes(search) &&
        (!category || data.category === category) &&
        (!destination || data.location === destination) &&
        (order !== "favorite" || item.favorite);
    });

    filtered.sort((a,b) => {
      if (order === "name") {
        return value(a.data, "commonName")
          .localeCompare(
            value(b.data, "commonName"), "es"
          );
      }

      return new Date(b.date) - new Date(a.date);
    });

    $("marineStatus").textContent =
      filtered.length + " resultados";

    if (!filtered.length) {
      container.appendChild(
        element("p", collection.length
          ? "No se encontraron coincidencias."
          : "Tu colección comienza con tu primer avistamiento."
        )
      );

      return;
    }

    filtered.forEach(item => {
      const card = element(
        "article", undefined, "waiMarineCard"
      );

      if (
        typeof item.image === "string" &&
        item.image.startsWith("data:image/jpeg;base64,")
      ) {
        const img = element("img");

        img.src = item.image;
        img.alt = value(item.data, "commonName");
        img.loading = "lazy";

        card.appendChild(img);
      }

      const body = element(
        "div", undefined, "waiMarineBody"
      );

      body.append(
        element("h3", value(item.data, "commonName")),
        element("em", value(item.data, "scientificName")),
        element("p", value(item.data, "location")),
        element("small", value(item.data, "category")),
        element(
          "p",
          new Date(item.date).toLocaleDateString("es-MX")
        )
      );

      const actions = element(
        "div", undefined, "waiActions"
      );

      const favorite = element(
        "button",
        item.favorite ? "★ Favorito" : "☆ Favorito"
      );

      favorite.classList.toggle(
        "marineFavorite", Boolean(item.favorite)
      );

      favorite.onclick = () => {
        try {
          if (auth?.currentUser?.uid !== item.owner) return;

          const updated = readCollection().map(entry =>
            entry.id === item.id
              ? {...entry, favorite: !entry.favorite}
              : entry
          );

          writeCollection(updated);
          renderCollection();

        } catch (error) {
          $("marineStatus").textContent = error.message;
        }
      };

      const view = element("button", "Ver ficha");

      view.onclick = () => {
        $("waiCollectionDetail").hidden = false;

        renderSpecies(
          item.data,
          typeof item.image === "string" &&
          item.image.startsWith("data:image/jpeg;base64,")
            ? item.image : null,
          $("waiCollectionDetailBody")
        );

        $("waiCollectionDetail").scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      };

      const remove = element("button", "Eliminar");

      remove.onclick = () => {
        if (!confirm("¿Eliminar este avistamiento?")) return;

        try {
          if (auth?.currentUser?.uid !== item.owner) return;

          writeCollection(
            readCollection().filter(
              entry => entry.id !== item.id
            )
          );

          renderCollection();

        } catch (error) {
          $("marineStatus").textContent = error.message;
        }
      };

      actions.append(favorite, view, remove);
      body.appendChild(actions);
      card.appendChild(body);
      container.appendChild(card);
    });
  };

  $("waiSearch").oninput = renderCollection;
  $("marineCategory").onchange = renderCollection;
  $("marineDestination").onchange = renderCollection;
  $("marineOrder").onchange = renderCollection;

  if (mode === "collection") renderCollection();

  console.log("Wanders Marine Collection 10.0 — Ready");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", marineUpgrade);
} else {
  marineUpgrade();
}
// ==========================================
// WANDERS MARINE CLOUD 10.1
// ==========================================

import {
  getFirestore,
  collection as marineCollection,
  doc as marineDoc,
  getDocsFromServer,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

let marineCloudBusy = false;

async function syncMarineCloud() {

  if (marineCloudBusy) return;

  const user = auth?.currentUser;

  if (!user) {
    alert("Inicia sesión en Wanders Cloud.");
    return;
  }

  const uid = user.uid;
  const button = $("marineCloudSync");
  const info = $("marineCloudStatus");

  marineCloudBusy = true;
  button.disabled = true;

  info.textContent = "Sincronizando colección...";

  try {

    const db = getFirestore(getApp());

    const ref = marineCollection(
      db, "users", uid, "marine"
    );

    const local = readCollection();

    for (const item of local) {

      if (auth?.currentUser?.uid !== uid) {
        throw new Error("La sesión cambió.");
      }

      if (
        item.owner !== uid ||
        typeof item.id !== "string" ||
        !/^[a-zA-Z0-9_-]+$/.test(item.id)
      ) {
        continue;
      }

      const target = marineDoc(ref, item.id);

      await runTransaction(db, async tx => {

        const existing = await tx.get(target);

        if (!existing.exists()) {
          tx.set(target, item);
        }

      });

    }

    const snapshot = await getDocsFromServer(ref);

    if (auth?.currentUser?.uid !== uid) {
      throw new Error("La sesión cambió.");
    }

    const merged = new Map();

    readCollection().forEach(item => {
      if (item.owner === uid) {
        merged.set(item.id, item);
      }
    });

    snapshot.forEach(entry => {

      const item = entry.data();

      if (item.owner === uid) {
        merged.set(entry.id, item);
      }

    });

    const result = [...merged.values()].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );

    writeCollection(result);

    renderCollection();

    info.textContent =
      "✓ Colección sincronizada · " +
      result.length + " avistamientos";

  } catch (error) {

    console.error("Marine Cloud:", error);

    info.textContent =
      "No se completó la sincronización. " +
      "Intenta nuevamente.";

  } finally {

    marineCloudBusy = false;
    button.disabled = false;

  }

}

function installMarineCloud() {

  if ($("marineCloudSync")) return true;

  const list = $("waiCollectionList");

  if (!list) return false;

  const panel = document.createElement("div");

  panel.style.cssText = `
    background:#F4F3EE;
    border:1px solid #A4C3AD;
    border-radius:18px;
    padding:18px;
    margin:16px 0;
    color:#183B40;
  `;

  panel.innerHTML = `
    <strong>Marine Cloud</strong>

    <p>
      Sincroniza tus avistamientos
      entre tus dispositivos.
    </p>

    <button id="marineCloudSync"
      style="
        background:#648C76;
        color:#101D20;
        width:100%;
        padding:12px;
        border-radius:12px;
      ">
      ☁ Sincronizar colección
    </button>

    <p id="marineCloudStatus"
       style="font-size:12px;">
      Tus avistamientos, contigo.
    </p>
  `;

  list.before(panel);

  $("marineCloudSync").onclick =
    syncMarineCloud;

  console.log("Marine Cloud 10.1 — Ready");

  return true;

}

const marineCloudTimer = setInterval(() => {

  if (installMarineCloud()) {
    clearInterval(marineCloudTimer);
  }

}, 500);

setTimeout(() => {
  clearInterval(marineCloudTimer);
}, 20000);

// ==========================================
// WANDERS AI CONNECT 11.0
// ==========================================

window.wandersIdentifySpecies = async function (
  blob,
  context = ""
) {

  if (!auth?.currentUser) {
    throw new Error(
      "Inicia sesión en Wanders Cloud."
    );
  }

  if (busy) {
    throw new Error(
      "Wanders AI está realizando otro análisis."
    );
  }

  const uid = auth.currentUser.uid;
  const currentSession = session;

  function verifySession() {

    if (
      auth?.currentUser?.uid !== uid ||
      session !== currentSession
    ) {
      throw new Error("La sesión cambió.");
    }
  }

  setBusy(true);

  try {

    const aiModel = await getModel();

    const image = await prepareImage(blob);

    verifySession();

    const prompt = `
      Responde en español.

      ${tools.species.prompt}

      Contexto del avistamiento:
      ${context || "Sin contexto adicional."}

      No inventes ubicación ni profundidad.
      Si existe incertidumbre, indícala.
    `;

    const result = await aiModel.generateContent([
      prompt,
      image
    ]);

    verifySession();

    const data = parseSpecies(
      result.response.text()
    );

    const thumbnail = await resizeImage(
      blob, 420, .75
    );

    verifySession();

    return {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      context,
      data,
      image: thumbnail,
      owner: uid
    };

  } finally {

    setBusy(false);

  }

};

window.wandersSaveMarineResult = function (
  result
) {

  if (
    !result ||
    result.owner !== auth?.currentUser?.uid
  ) {
    throw new Error("Sesión no válida.");
  }

  if (marineCloudBusy) {
    throw new Error(
      "La colección se está sincronizando."
    );
  }

  const collection = readCollection();

  if (
    collection.some(item =>
      item.id === result.id ||
      (
        result.driveFileId &&
        item.driveFileId === result.driveFileId
      )
    )
  ) {
    return false;
  }

  collection.unshift(result);

  writeCollection(collection);

  if (mode === "collection") {
    renderCollection();
  }

  return true;
};

console.log(
  "Wanders AI Connect 11.0 — Ready"
);

// ==========================================
// WANDERS — OCEAN ID PRO 12.0
// FICHA CIENTIFICA AMPLIADA
// ==========================================

window.wandersMarineProfile = async function(data) {

  const uid = auth?.currentUser?.uid;
  const currentSession = session;

  if (!uid) {
    throw new Error("Inicia sesión en Wanders Cloud.");
  }

  if (busy) {
    throw new Error("Hay otro análisis en proceso.");
  }

  const name = String(data?.scientificName || "").trim();

  if (!name || /desconocid|sin identificar|no determinad|no disponible|unknown|inciert/i.test(name)) {
    throw new Error("Identifica primero una especie concreta.");
  }

  setBusy(true);

  try {

    const aiModel = await getModel();

    const prompt = `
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
`;

    const response = await aiModel.generateContent(
      [prompt]
    );

    if (
      auth?.currentUser?.uid !== uid ||
      session !== currentSession
    ) {
      throw new Error("La sesión cambió.");
    }

    const answer = response.response.text();

    if (!answer?.trim()) {
      throw new Error("No se recibió información.");
    }

    return answer;

  } finally {

    setBusy(false);

  }

};


function wandersProfileButton(data, target) {

  if (!data || !target) return;

  if (target.querySelector(".wmpProfile")) return;

  const panel = document.createElement("div");
  panel.className = "wmpProfile";

  panel.style.cssText = `
    margin:18px 0;
    padding:16px;
    border:1px solid #A4C3AD;
    border-radius:16px;
    background:#F4F3EE;
    color:#183B40;
  `;

  const button = document.createElement("button");

  button.type = "button";

  button.textContent =
    "✦ Conocer más sobre esta especie";

  button.style.cssText = `
    display:block;
    width:100%;
    padding:14px;
    border:1px solid #648C76;
    border-radius:12px;
    background:#A4C3AD;
    color:#183B40;
    font:inherit;
    font-weight:600;
    cursor:pointer;
  `;

  const output = document.createElement("div");

  output.style.cssText = `
    margin-top:14px;
    font-size:14px;
    line-height:1.75;
    overflow-wrap:anywhere;
  `;

  output.hidden = true;

  const note = document.createElement("small");

  note.textContent =
    "Información educativa generada por IA. " +
    "Verifica los datos con fuentes especializadas.";

  note.style.cssText =
    "display:block;margin-top:12px;";

  panel.append(button, output, note);

  target.appendChild(panel);

  const owner = auth?.currentUser?.uid;
  const initialSession = session;

  let profile = data.extendedProfile || "";
  let loading = false;

  button.onclick = async () => {

    if (
      !owner ||
      auth?.currentUser?.uid !== owner ||
      session !== initialSession ||
      !panel.isConnected
    ) {
      return;
    }

    if (loading) return;

    if (profile) {

      output.hidden = !output.hidden;

      if (!output.hidden) {
        renderText(profile, output);
      }

      button.textContent = output.hidden
        ? "✦ Ver ficha científica"
        : "Ocultar ficha científica";

      return;
    }

    loading = true;

    button.disabled = true;

    button.textContent =
      "Consultando información marina…";

    output.hidden = false;

    output.textContent =
      "Preparando ficha científica ampliada…";

    try {

      profile = await window.wandersMarineProfile(
        data
      );

      if (
        !panel.isConnected ||
        auth?.currentUser?.uid !== owner ||
        session !== initialSession
      ) return;

      data.extendedProfile = profile;

      output.replaceChildren();

      renderText(profile, output);

      button.textContent =
        "Ocultar ficha científica";

      try {

        const collection = readCollection();

        const stored = collection.filter(item =>
          item.owner === owner &&
          item.data?.scientificName ===
          data.scientificName
        );

        if (stored.length && !marineCloudBusy) {

          stored.forEach(item => {
            item.data.extendedProfile = profile;
          });

          writeCollection(collection);

        }

      } catch (error) {

        console.warn(
          "Ficha visible; guardado local no confirmado.",
          error
        );

      }

    } catch (error) {

      if (panel.isConnected) {

        output.textContent = error.message;

        button.textContent =
          "Volver a intentar";

      }

    } finally {

      loading = false;
      button.disabled = false;

    }

  };

}


// Integración con fichas existentes

const renderSpeciesBeforePro = renderSpecies;

renderSpecies = function(data, imageURL, target) {

  renderSpeciesBeforePro(
    data,
    imageURL,
    target
  );

  wandersProfileButton(data, target);

};


// Disponible para fotografías y videos

window.wandersAddProfileButton =
  wandersProfileButton;


console.log(
  "Wanders Ocean ID Pro 12.0 — Ready"
);

// ==========================================
// WANDERS AI — SMART FALLBACK 12.1
// ==========================================

getModel = async function() {

  const ai = getAI(getApp(), {
    backend: new GoogleAIBackend()
  });

  const models = [
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite"
  ];

  return {

    async generateContent(...args) {

      const owner = auth?.currentUser?.uid;
      const activeSession = session;

      if (!owner) {
        throw new Error(
          "Inicia sesión en Wanders Cloud."
        );
      }

      for (let i = 0; i < models.length; i++) {

        if (
          auth?.currentUser?.uid !== owner ||
          session !== activeSession
        ) {
          throw new Error("La sesión cambió.");
        }

        try {

          const activeModel = getGenerativeModel(
            ai,
            { model: models[i] }
          );

          console.log(
            "Wanders AI — Modelo:",
            models[i]
          );

          const response =
            await activeModel.generateContent(
              ...args
            );

          if (
            auth?.currentUser?.uid !== owner ||
            session !== activeSession
          ) {
            throw new Error("La sesión cambió.");
          }

          return response;

        } catch (error) {

          const message = String(
            error?.message || error
          );

          const temporary =
            /\b(500|502|503|504|429|404)\b|high demand|overloaded|unavailable|not found/i
              .test(message);

          if (!temporary) throw error;

          console.warn(
            "Modelo no disponible:",
            models[i]
          );

          if (i === models.length - 1) {

            throw new Error(
              "Los modelos de Ocean Intelligence " +
              "no están disponibles temporalmente. " +
              "Intenta nuevamente más tarde."
            );

          }

          await new Promise(resolve =>
            setTimeout(resolve, 1500)
          );

        }

      }

    }

  };

};

console.log(
  "Wanders AI Smart Fallback 12.1 — Ready"
);

// ==========================================
// WANDERS — MARINE COLLECTION PRO 13.0
// ==========================================

function marineCollectionPro() {

  if (!$("waiCollectionList")) return;
  if ($("marineProView")) return;

  const list = $("waiCollectionList");

  const normalize = value => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  const photoURL = item =>
    typeof item.image === "string" &&
    /^data:image\/(jpeg|png|webp);base64,/.test(item.image)
      ? item.image
      : null;

  const dateText = item => {
    const date = new Date(item.date);
    return Number.isNaN(date.getTime())
      ? "Sin fecha registrada"
      : date.toLocaleDateString("es-MX");
  };

  const destination = item => {
    const value = String(
      item.data?.location || ""
    ).trim();

    return /desconocid|no especificad|no disponible|sin datos|no indicad/i
      .test(value) ? "" : value;
  };

  const speciesKey = item => {

    const scientific = normalize(
      item.data?.scientificName
    );

    if (
      scientific &&
      !/desconocid|unknown|no determinad|no disponible|sin identificar|inciert/
        .test(scientific)
    ) {
      return scientific;
    }

    return "unconfirmed:" + item.id;

  };

  const style = make("style");

  style.textContent = `
    #marineProView {
      display:flex;
      gap:8px;
      flex-wrap:wrap;
      margin:16px 0;
    }

    #marineProView button {
      flex:1;
    }

    #marineProView button.active {
      background:#A4C3AD;
      border-color:#648C76;
    }

    #marineProStats {
      display:grid;
      grid-template-columns:
        repeat(3,minmax(0,1fr));
      gap:8px;
      margin:12px 0;
    }

    #marineProStats > div {
      background:#A4C3AD;
      color:#183B40;
      padding:15px 8px;
      border-radius:14px;
      text-align:center;
    }

    #marineProStats strong {
      display:block;
      font-size:26px;
    }

    #marineProStats small {
      font-size:10px;
    }

    .mpSpeciesCard {
      background:#F4F3EE;
      color:#183B40;
      border:1px solid #A4C3AD;
      border-radius:18px;
      overflow:hidden;
      min-width:0;
    }

    .mpSpeciesCard > img,
    .mpPlaceholder {
      width:100%;
      aspect-ratio:4/3;
      object-fit:cover;
      display:block;
    }

    .mpPlaceholder {
      display:grid;
      place-items:center;
      background:#A4C3AD;
      font-size:32px;
    }

    .mpBody {
      padding:12px;
      overflow-wrap:anywhere;
    }

    .mpBody h3 {
      font-size:16px;
      margin:0 0 6px;
    }

    .mpBody em {
      font-size:12px;
    }

    .mpBody p {
      font-size:12px;
      margin:10px 0;
    }

    .mpBody button {
      width:100%;
      margin-top:8px;
    }

    .mpSighting {
      display:flex;
      gap:12px;
      align-items:center;
      flex-wrap:wrap;
      border:1px solid #A4C3AD;
      padding:12px;
      border-radius:12px;
      margin:10px 0;
    }

    .mpSighting img {
      width:80px;
      height:80px;
      object-fit:cover;
      border-radius:9px;
    }

    .mpSightingInfo {
      flex:1;
      min-width:120px;
      overflow-wrap:anywhere;
      font-size:13px;
    }

    #marineProHome {
      background:#A4C3AD;
      color:#183B40;
      border:1px solid #648C76;
      border-radius:16px;
      width:100%;
      padding:16px;
      margin:8px 0 16px;
      font:inherit;
      font-weight:600;
      cursor:pointer;
    }

    @media(max-width:600px) {
      #waiCollectionList.mpGrouped {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
        gap:10px;
      }

      .mpBody {
        padding:10px;
      }

      .mpBody h3 {
        font-size:14px;
      }
    }
  `;

  document.head.appendChild(style);

  const stats = make("div");
  stats.id = "marineProStats";

  const tabs = make("div");
  tabs.id = "marineProView";

  const speciesButton = make(
    "button", "Especies"
  );

  const sightingsButton = make(
    "button", "Todos los avistamientos"
  );

  tabs.append(speciesButton, sightingsButton);

  list.before(stats, tabs);

  let grouped = true;

  const previousRender = renderCollection;

  function records() {

    const uid = auth?.currentUser?.uid;

    if (!uid) return [];

    return readCollection().filter(item =>
      item.owner === uid && item.data
    );

  }

  function filtered(items) {

    const search = normalize(
      $("waiSearch")?.value
    );

    const category =
      $("marineCategory")?.value || "";

    const place =
      $("marineDestination")?.value || "";

    const order =
      $("marineOrder")?.value || "recent";

    return items.filter(item => {

      const data = item.data;

      const haystack = normalize([
        data.commonName,
        data.scientificName,
        data.category,
        data.family,
        destination(item),
        item.context,
        ...(Array.isArray(data.tags)
          ? data.tags : [])
      ].join(" "));

      return (
        haystack.includes(search) &&
        (!category ||
          data.category === category) &&
        (!place ||
          destination(item) === place) &&
        (order !== "favorite" ||
          item.favorite)
      );

    });

  }

  function drawStats(items) {

    const species = new Set(
      items.map(speciesKey).filter(
        key => !key.startsWith("unconfirmed:")
      )
    );

    const places = new Set(
      items.map(destination)
        .map(normalize)
        .filter(Boolean)
    );

    stats.replaceChildren();

    [
      [species.size, "Especies propuestas"],
      [items.length, "Avistamientos"],
      [places.size, "Destinos"]
    ].forEach(([number, label]) => {

      const box = make("div");

      box.append(
        make("strong", number),
        make("small", label)
      );

      stats.appendChild(box);

    });

  }

  function showSpecies(items) {

    const owner = auth?.currentUser?.uid;

    if (!owner || !items.length) return;

    const detail = $("waiCollectionDetail");
    const body = $("waiCollectionDetailBody");

    if (!detail || !body) return;

    const first = items[0];

    detail.hidden = false;

    renderSpecies(
      first.data,
      photoURL(first),
      body
    );

    body.appendChild(
      make("h3",
        "Mis avistamientos (" +
        items.length + ")"
      )
    );

    items.forEach(item => {

      const row = make(
        "div", undefined, "mpSighting"
      );

      const imageURL = photoURL(item);

      if (imageURL) {

        const image = make("img");
        image.src = imageURL;
        image.alt = item.data.commonName || "";
        row.appendChild(image);

      }

      const info = make(
        "div", undefined, "mpSightingInfo"
      );

      info.append(
        make("strong",
          item.mediaType === "video"
            ? "Video"
            : "Fotografía"
        ),
        make("p", dateText(item)),
        make("p",
          destination(item) ||
          "Ubicación no registrada"
        )
      );

      if (item.context) {
        info.appendChild(
          make("p", item.context)
        );
      }

      if (
        item.mediaType === "video" &&
        Number.isFinite(item.videoTime)
      ) {
        info.appendChild(
          make("small",
            "Fotograma: " +
            item.videoTime.toFixed(1) +
            " segundos"
          )
        );
      }

      row.appendChild(info);

      if (item.driveFileId) {

        const open = make(
          "button", "Ver original"
        );

        open.onclick = () => {

          if (
            auth?.currentUser?.uid !== owner
          ) return;

          window.open(
            "https://drive.google.com/open?id=" +
            encodeURIComponent(item.driveFileId),
            "_blank",
            "noopener,noreferrer"
          );

        };

        row.appendChild(open);

      }

      body.appendChild(row);

    });

    detail.scrollIntoView({
      behavior:"smooth",
      block:"start"
    });

  }

  function drawGrouped(items) {

    const owner = auth?.currentUser?.uid;

    const groups = new Map();

    filtered(items).forEach(item => {

      const key = speciesKey(item);

      if (!groups.has(key)) {
        groups.set(key, []);
      }

      groups.get(key).push(item);

    });

    const entries = [...groups.values()];

    entries.forEach(group =>
      group.sort((a,b) =>
        String(b.date || "")
          .localeCompare(String(a.date || ""))
      )
    );

    const order =
      $("marineOrder")?.value || "recent";

    entries.sort((a,b) =>

      order === "name"

        ? String(a[0].data.commonName || "")
            .localeCompare(
              String(b[0].data.commonName || ""),
              "es"
            )

        : String(b[0].date || "")
            .localeCompare(String(a[0].date || ""))

    );

    list.replaceChildren();

    $("waiCollectionCount").textContent =
      entries.length + " fichas";

    if (!entries.length) {

      list.appendChild(
        make("p",
          "Todavía no hay avistamientos para mostrar."
        )
      );

      return;

    }

    entries.forEach(group => {

      const first = group[0];

      const card = make(
        "article", undefined, "mpSpeciesCard"
      );

      const withPhoto = group.find(photoURL);

      if (withPhoto) {

        const img = make("img");

        img.src = photoURL(withPhoto);
        img.alt = first.data.commonName || "";
        img.loading = "lazy";

        card.appendChild(img);

      } else {

        card.appendChild(
          make("div", "🐠", "mpPlaceholder")
        );

      }

      const body = make(
        "div", undefined, "mpBody"
      );

      body.append(
        make("h3",
          first.data.commonName ||
          "Especie sin identificar"
        ),
        make("em",
          first.data.scientificName || ""
        ),
        make("p",
          group.length +
          (group.length === 1
            ? " avistamiento"
            : " avistamientos")
        )
      );

      const view = make(
        "button", "Ver ficha y encuentros"
      );

      view.onclick = () => {

        if (
          auth?.currentUser?.uid !== owner
        ) return;

        const key = speciesKey(first);

        const all = records()
          .filter(item =>
            speciesKey(item) === key
          )
          .sort((a,b) =>
            String(b.date || "")
              .localeCompare(
                String(a.date || "")
              )
          );

        showSpecies(all);

      };

      body.appendChild(view);
      card.appendChild(body);
      list.appendChild(card);

    });

  }

  renderCollection = function() {

    // Conserva los filtros y funciones anteriores.
    previousRender();

    list.classList.toggle(
      "mpGrouped", grouped
    );

    speciesButton.classList.toggle(
      "active", grouped
    );

    sightingsButton.classList.toggle(
      "active", !grouped
    );

    const items = records();

    drawStats(items);

    if (grouped) {
      drawGrouped(items);
    }

  };

  function refresh() {

    $("waiCollectionDetail").hidden = true;

    $("waiCollectionDetailBody")
      .replaceChildren();

    renderCollection();

  }

  speciesButton.onclick = () => {

    grouped = true;
    refresh();

  };

  sightingsButton.onclick = () => {

    grouped = false;
    refresh();

  };

  [
    "waiSearch",
    "marineCategory",
    "marineDestination",
    "marineOrder"
  ].forEach(id => {

    const node = $(id);

    if (!node) return;

    if (id === "waiSearch") {
      node.oninput = refresh;
    } else {
      node.onchange = refresh;
    }

  });

  // Acceso directo desde Inicio.

  const homeButton = make(
    "button", "🐚 Marine Collection"
  );

  homeButton.id = "marineProHome";

  $("waiLaunch")?.after(homeButton);

  homeButton.onclick = () => {

    if (busy) return;

    openSection("wandersAI");
    selectMode("collection");

  };

  // Evita estadísticas duplicadas.

  if ($("marineTotal")) {

    const oldStats =
      $("marineTotal").closest(".marineStats");

    if (oldStats) {
      oldStats.style.display = "none";
    }

  }

  if (mode === "collection") {
    renderCollection();
  }

  console.log(
    "Wanders Marine Collection Pro 13.0 — Ready"
  );

}

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    marineCollectionPro
  );

} else {

  marineCollectionPro();

}

// ==========================================
// WANDERS — SMART TAGS PRO 14.0
// BUSQUEDA GLOBAL DE FAUNA MARINA
// ==========================================

function smartTagsPro() {

  if ($("wstPanel")) return;

  const anchor = $("waiTitle")?.closest(".waiCard");

  if (!anchor) return;

  const normalize = value =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  const style = document.createElement("style");

  style.textContent = `
    #wstPanel {
      border:1px solid #A4C3AD;
      border-radius:20px;
      padding:20px;
      margin:16px 0;
      background:#F4F3EE;
      color:#183B40;
    }

    #wstPanel[hidden] {
      display:none !important;
    }

    #wstPanel input,
    #wstPanel select {
      width:100%;
      min-width:0;
      padding:12px;
      border:1px solid #A4C3AD;
      border-radius:12px;
      color:#183B40;
      background:#F4F3EE;
      font:inherit;
    }

    .wstControls {
      display:grid;
      grid-template-columns:2fr 1fr;
      gap:8px;
      margin:12px 0;
    }

    #wstLoad {
      width:100%;
      background:#A4C3AD;
      font-weight:600;
    }

    #wstGrid {
      display:grid;
      grid-template-columns:
        repeat(3,minmax(0,1fr));
      gap:12px;
      margin-top:16px;
    }

    .wstCard {
      overflow:hidden;
      border:1px solid #A4C3AD;
      border-radius:16px;
      background:#F4F3EE;
      min-width:0;
    }

    .wstCard img,
    .wstPlaceholder {
      display:block;
      width:100%;
      aspect-ratio:4/3;
      object-fit:cover;
      background:#A4C3AD;
    }

    .wstPlaceholder {
      display:grid;
      place-items:center;
      font-size:30px;
    }

    .wstBody {
      padding:12px;
      overflow-wrap:anywhere;
    }

    .wstBody h3 {
      font-size:15px;
      margin:0 0 5px;
    }

    .wstBody em,
    .wstBody small {
      display:block;
      font-size:11px;
      margin-bottom:6px;
    }

    .wstBody button {
      width:100%;
      margin-top:8px;
    }

    #wstMore {
      width:100%;
      margin-top:14px;
    }

    @media(max-width:600px) {
      #wstGrid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }

      .wstControls {
        grid-template-columns:1fr;
      }

      #wstPanel {
        padding:14px;
      }
    }
  `;

  document.head.appendChild(style);

  const panel = document.createElement("section");

  panel.id = "wstPanel";
  panel.hidden = true;

  panel.innerHTML = `
    <small>WANDERS · SMART TAGS PRO</small>

    <h2>Explora tu fauna marina</h2>

    <p>
      Encuentra fotografías y videos
      por especie en Google Drive.
    </p>

    <button id="wstLoad">
      Actualizar etiquetas de Drive
    </button>

    <div class="wstControls">

      <input id="wstSearch"
        type="search"
        placeholder="Tiburón, jurel, manta...">

      <select id="wstType">
        <option value="all">
          Todos los archivos
        </option>
        <option value="image">
          Fotografías
        </option>
        <option value="video">
          Videos
        </option>
      </select>

    </div>

    <select id="wstSpecies">
      <option value="">
        Todas las especies
      </option>
    </select>

    <p id="wstStatus" role="status">
      Conecta Google Drive para consultar
      tus archivos etiquetados.
    </p>

    <strong id="wstCount"></strong>

    <div id="wstGrid"></div>

    <button id="wstMore" hidden>
      Mostrar más archivos
    </button>
  `;

  anchor.before(panel);

  let files = [];
  let loadedToken = null;
  let loadedOwner = null;
  let run = 0;
  let limit = 24;

  const token = () =>
    typeof driveToken !== "undefined"
      ? driveToken
      : null;

  const owner = () =>
    auth?.currentUser?.uid || null;

  function clearResults() {

    run++;
    files = [];
    loadedToken = null;
    loadedOwner = null;
    limit = 24;

    $("wstGrid").replaceChildren();
    $("wstCount").textContent = "";
    $("wstMore").hidden = true;
    $("wstLoad").disabled = false;

    $("wstSpecies").replaceChildren(
      new Option("Todas las especies", "")
    );

  }

  function check(expected, uid, currentRun) {

    return (
      expected &&
      token() === expected &&
      owner() === uid &&
      run === currentRun
    );

  }

  function make(tag, text) {

    const node = document.createElement(tag);

    if (text !== undefined) {
      node.textContent = text;
    }

    return node;

  }

  function render() {

    if (
      loadedToken !== token() ||
      loadedOwner !== owner()
    ) {

      clearResults();

      $("wstStatus").textContent =
        "Actualiza las etiquetas de Drive.";

      return;

    }

    const query = normalize(
      $("wstSearch").value
    );

    const type = $("wstType").value;
    const species = $("wstSpecies").value;

    const filtered = files.filter(file => {

      const p = file.appProperties || {};

      const haystack = normalize([
        file.name,
        p.marineSpecies,
        p.marineScientific,
        p.marineCategory,
        p.marineLocation,
        p.marineFamily
      ].join(" "));

      const key = normalize(
        p.marineScientific ||
        p.marineSpecies
      );

      return (
        haystack.includes(query) &&
        (type === "all" ||
          file.mimeType.startsWith(type + "/")) &&
        (!species || species === key)
      );

    });

    const grid = $("wstGrid");

    grid.replaceChildren();

    $("wstCount").textContent =
      filtered.length + " archivos encontrados";

    $("wstMore").hidden =
      filtered.length <= limit;

    const expected = loadedToken;
    const uid = loadedOwner;

    filtered.slice(0, limit).forEach(file => {

      const p = file.appProperties || {};

      const card = make("article");
      card.className = "wstCard";

      const placeholder = make(
        "div",
        file.mimeType.startsWith("video/")
          ? "🎬" : "🐠"
      );

      placeholder.className = "wstPlaceholder";

      if (file.thumbnailLink) {

        const img = make("img");

        img.src = file.thumbnailLink;
        img.loading = "lazy";
        img.alt = file.name;

        img.onerror = () =>
          img.replaceWith(placeholder);

        card.appendChild(img);

      } else {

        card.appendChild(placeholder);

      }

      const body = make("div");
      body.className = "wstBody";

      body.append(
        make("h3",
          p.marineSpecies ||
          "Especie registrada"
        ),
        make("em", p.marineScientific || ""),
        make("small", file.name),
        make("small",
          file.mimeType.startsWith("video/")
            ? "Video" : "Fotografía"
        )
      );

      if (p.marineLocation) {
        body.appendChild(
          make("small", p.marineLocation)
        );
      }

      if (p.marineConfidence) {
        body.appendChild(
          make("small",
            "Confianza IA: " +
            p.marineConfidence
          )
        );
      }

      const view = make(
        "button", "Ver original"
      );

      view.onclick = () => {

        if (
          token() !== expected ||
          owner() !== uid
        ) return;

        window.open(
          "https://drive.google.com/open?id=" +
          encodeURIComponent(file.id),
          "_blank",
          "noopener,noreferrer"
        );

      };

      body.appendChild(view);

      card.appendChild(body);
      grid.appendChild(card);

    });

    if (!filtered.length) {
      grid.appendChild(
        make("p",
          "No hay archivos con esas etiquetas."
        )
      );
    }

  }

  async function load() {

    const expected = token();
    const uid = owner();

    if (!expected || !uid) {

      clearResults();

      $("wstStatus").textContent =
        "Conecta Google Drive e inicia " +
        "sesión en Wanders Cloud.";

      return;

    }

    clearResults();

    const currentRun = run;

    $("wstLoad").disabled = true;

    $("wstStatus").textContent =
      "Consultando etiquetas existentes...";

    try {

      let next = "";
      const found = new Map();

      do {

        const params = new URLSearchParams({

          q:
            "trashed = false and " +
            "(mimeType contains 'image/' or " +
            "mimeType contains 'video/')",

          fields:
            "nextPageToken,files(" +
            "id,name,mimeType,thumbnailLink," +
            "appProperties,modifiedTime)",

          pageSize: "1000",
          orderBy: "modifiedTime desc"

        });

        if (next) {
          params.set("pageToken", next);
        }

        const response = await driveFetch(
          "https://www.googleapis.com/drive/v3/files?" +
          params
        );

        const data = await response.json();

        if (!check(
          expected, uid, currentRun
        )) return;

        (data.files || []).forEach(file => {

          const p = file.appProperties || {};

          if (
            p.marineSpecies ||
            p.marineScientific
          ) {
            found.set(file.id, file);
          }

        });

        next = data.nextPageToken || "";

        $("wstStatus").textContent =
          found.size +
          " archivos etiquetados encontrados...";

      } while (next);

      if (!check(
        expected, uid, currentRun
      )) return;

      files = [...found.values()];

      loadedToken = expected;
      loadedOwner = uid;

      const species = new Map();

      files.forEach(file => {

        const p = file.appProperties || {};

        const key = normalize(
          p.marineScientific ||
          p.marineSpecies
        );

        if (key) {
          species.set(
            key,
            p.marineSpecies ||
            p.marineScientific
          );
        }

      });

      [...species.entries()]
        .sort((a,b) =>
          a[1].localeCompare(b[1], "es")
        )
        .forEach(([key, name]) => {

          $("wstSpecies").add(
            new Option(name, key)
          );

        });

      $("wstStatus").textContent =
        files.length
          ? "Biblioteca de especies actualizada."
          : "Todavía no tienes archivos " +
            "con etiquetas marinas en Drive.";

      render();

    } catch (error) {

      if (run !== currentRun) return;

      $("wstStatus").textContent =
        "No se pudo consultar Drive: " +
        error.message;

    } finally {

      if (run === currentRun) {
        $("wstLoad").disabled = false;
      }

    }

  }

  $("wstLoad").onclick = load;

  $("wstSearch").oninput = () => {
    limit = 24;
    render();
  };

  $("wstType").onchange = () => {
    limit = 24;
    render();
  };

  $("wstSpecies").onchange = () => {
    limit = 24;
    render();
  };

  $("wstMore").onclick = () => {
    limit += 24;
    render();
  };

  const previousSelect = selectMode;

  selectMode = function(nextMode) {

    previousSelect(nextMode);

    panel.hidden = mode !== "tags";

    if (panel.hidden) {
      clearResults();
      return;
    }

    if (
      loadedToken !== token() ||
      loadedOwner !== owner()
    ) {
      clearResults();
    }

  };

  panel.hidden = mode !== "tags";

  setInterval(() => {

    if (loadedToken && (
      loadedToken !== token() ||
      loadedOwner !== owner()
    )) {

      clearResults();

      $("wstStatus").textContent =
        "La conexión cambió. Actualiza Drive.";

    }

  }, 1500);

  console.log(
    "Wanders Smart Tags Pro 14.0 — Ready"
  );

}

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    smartTagsPro
  );

} else {

  smartTagsPro();

}

// ==========================================
// WANDERS — PHOTO ADVISOR PRO 15.0
// AI + MAGIC EDIT INTEGRATION
// ==========================================

function photoAdvisorPro() {

  if ($("wpaPanel")) return;

  const generateButton = $("waiGenerate");
  const result = $("waiResult");

  if (!generateButton || !result) return;

  const settings = [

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

  const style = document.createElement("style");

  style.textContent = `

    #wpaPanel {
      border:1px solid #A4C3AD;
      border-radius:18px;
      padding:16px;
      margin:16px 0;
      background:#F4F3EE;
      color:#183B40;
    }

    #wpaPanel[hidden] {
      display:none !important;
    }

    #wpaAnalyze,
    #wpaApply {
      width:100%;
      background:#A4C3AD !important;
      color:#183B40 !important;
      font-weight:600;
      margin-top:12px;
    }

    .wpaSetting {
      padding:10px 0;
      border-bottom:1px solid #A4C3AD;
    }

    .wpaSetting div {
      display:flex;
      justify-content:space-between;
      gap:8px;
      font-size:14px;
    }

    .wpaSetting input {
      width:100%;
      margin-top:8px;
      accent-color:#648C76;
    }

    .wpaSection {
      margin:16px 0;
      overflow-wrap:anywhere;
    }

    .wpaSection h3 {
      font-size:16px;
      margin:0 0 6px;
    }

    .wpaSection p {
      font-size:14px;
      line-height:1.65;
      white-space:pre-wrap;
    }

  `;

  document.head.appendChild(style);

  const panel = document.createElement("div");

  panel.id = "wpaPanel";
  panel.hidden = true;

  panel.innerHTML = `

    <small>WANDERS · PHOTO ADVISOR PRO</small>

    <h3>Tu asesor de fotografía submarina</h3>

    <p>
      Analiza la imagen y obtén ajustes
      naturales para Magic Edit.
    </p>

    <button id="wpaAnalyze">
      ✦ Analizar fotografía
    </button>

    <p id="wpaStatus" role="status"></p>

    <div id="wpaResults" hidden>

      <div id="wpaDiagnosis"></div>

      <h3>Ajustes recomendados</h3>

      <div id="wpaSettings"></div>

      <button id="wpaApply">
        Aplicar en Magic Edit
      </button>

      <small>
        Puedes modificar los valores antes
        de aplicarlos. No se sobrescribe
        el archivo original.
      </small>

    </div>

  `;

  generateButton.after(panel);

  let recommendations = null;
  let analyzedPhoto = null;
  let analyzedOwner = null;
  let analyzedSession = null;
  let running = false;
  let applying = false;

  function active() {

    const button = document.querySelector(
      "[data-wai-mode].active"
    );

    return /photo advisor/i.test(
      button?.textContent || ""
    );

  }

  function clearAdvisor() {

    recommendations = null;
    analyzedPhoto = null;
    analyzedOwner = null;
    analyzedSession = null;

    $("wpaResults").hidden = true;
    $("wpaDiagnosis").replaceChildren();
    $("wpaSettings").replaceChildren();
    $("wpaStatus").textContent = "";

  }

  function validResult() {

    return (
      recommendations &&
      analyzedPhoto === photo &&
      analyzedOwner === auth?.currentUser?.uid &&
      analyzedSession === session
    );

  }

  function bounds(id, low, high) {

    const input = $(id);

    if (input) {

      if (input.min !== "") {

        const min = Number(input.min);

        if (Number.isFinite(min)) {
          low = Math.max(low, min);
        }

      }

      if (input.max !== "") {

        const max = Number(input.max);

        if (Number.isFinite(max)) {
          high = Math.min(high, max);
        }

      }

    }

    if (low > high) {
      throw new Error(
        "Rango no compatible: " + id
      );
    }

    return [low, high];

  }

  function safeValue(value, low, high) {

    const number = Number(value);

    return Number.isFinite(number)
      ? Math.max(
          low,
          Math.min(high, Math.round(number))
        )
      : Math.max(low, Math.min(high, 0));

  }

  function parseAdvisor(text) {

    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");

    if (start < 0 || end <= start) {

      throw new Error(
        "La IA no devolvió ajustes válidos."
      );

    }

    const data = JSON.parse(
      text.slice(start, end + 1)
    );

    if (
      !data ||
      !data.adjustments ||
      typeof data.adjustments !== "object" ||
      Array.isArray(data.adjustments)
    ) {

      throw new Error(
        "No se recibieron recomendaciones."
      );

    }

    return data;

  }

  function addSection(parent, title, text) {

    if (
      typeof text !== "string" ||
      !text.trim()
    ) return;

    const section =
      document.createElement("div");

    section.className = "wpaSection";

    const heading =
      document.createElement("h3");

    heading.textContent = title;

    const content =
      document.createElement("p");

    content.textContent = text;

    section.append(heading, content);

    parent.appendChild(section);

  }

  function display(data) {

    const diagnosis = $("wpaDiagnosis");
    const sliders = $("wpaSettings");

    diagnosis.replaceChildren();
    sliders.replaceChildren();

    addSection(
      diagnosis, "Evaluación general",
      data.summary
    );

    addSection(
      diagnosis, "Color e iluminación",
      data.color
    );

    addSection(
      diagnosis, "Composición y enfoque",
      data.composition
    );

    addSection(
      diagnosis, "Consejos para tu próximo buceo",
      data.captureAdvice
    );

    recommendations = {};

    settings.forEach(
      ([id, label, low, high]) => {

        if (!$(id)) return;

        [low, high] =
          bounds(id, low, high);

        const value = safeValue(
          data.adjustments[id],
          low,
          high
        );

        recommendations[id] = value;

        const row =
          document.createElement("div");

        row.className = "wpaSetting";

        const heading =
          document.createElement("div");

        const name =
          document.createElement("span");

        name.textContent = label;

        const output =
          document.createElement("strong");

        output.textContent = value;

        const slider =
          document.createElement("input");

        slider.type = "range";
        slider.min = low;
        slider.max = high;
        slider.step = 1;
        slider.value = value;

        slider.setAttribute(
          "aria-label", label
        );

        slider.oninput = () => {

          recommendations[id] =
            Number(slider.value);

          output.textContent =
            slider.value;

        };

        heading.append(name, output);

        row.append(heading, slider);

        sliders.appendChild(row);

      }
    );

    $("wpaResults").hidden = false;

  }

  async function analyze() {

    if (running || applying || busy) return;

    if (!photo) {

      $("wpaStatus").textContent =
        "Agrega una fotografía primero.";

      return;

    }

    const user = auth?.currentUser;

    if (!user) {

      $("wpaStatus").textContent =
        "Inicia sesión en Wanders Cloud.";

      return;

    }

    clearAdvisor();

    const currentPhoto = photo;
    const currentSession = session;
    const uid = user.uid;

    const context =
      $("waiText")?.value.trim() || "";

    running = true;

    setBusy(true);

    $("wpaAnalyze").disabled = true;

    $("wpaStatus").textContent =
      "Analizando luz, color y composición…";

    try {

      const ranges = {};

      settings.forEach(
        ([id, label, low, high]) => {

          if ($(id)) {

            ranges[id] =
              bounds(id, low, high);

          }

        }
      );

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
${JSON.stringify(context)}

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
    "brightness": 0,
    "contrast": 0,
    "saturation": 0,
    "red": 0,
    "warmth": 0,
    "tint": 0,
    "shadows": 0,
    "highlights": 0,
    "structure": 0,
    "sharpness": 0,
    "dehaze": 0,
    "ambiance": 0
  }
}

Responde en español.
Usa exclusivamente valores dentro
de los rangos permitidos.
Prioriza la naturalidad.

`;

      const aiModel = await getModel();

      const reduced = await resizeImage(
        currentPhoto, 1024, .85
      );

      const image = {

        inlineData: {

          mimeType: "image/jpeg",

          data: reduced.split(",")[1]

        }

      };

      const response =
        await aiModel.generateContent(
          [prompt, image]
        );

      if (
        photo !== currentPhoto ||
        auth?.currentUser?.uid !== uid ||
        session !== currentSession ||
        !active()
      ) return;

      const data = parseAdvisor(
        response.response.text()
      );

      display(data);

      analyzedPhoto = currentPhoto;
      analyzedOwner = uid;
      analyzedSession = currentSession;

      $("wpaStatus").textContent =
        "✓ Análisis terminado.";

    } catch (error) {

      if (
        session === currentSession &&
        active()
      ) {

        $("wpaStatus").textContent =
          "No se pudo analizar: " +
          error.message;

      }

    } finally {

      running = false;

      setBusy(false);

      $("wpaAnalyze").disabled = false;

    }

  }

  async function apply() {

    if (running || applying || busy) return;

    if (!validResult()) {

      $("wpaStatus").textContent =
        "Realiza un nuevo análisis.";

      return;

    }

    if (
      typeof importPhoto !== "function" ||
      typeof updateProValues !== "function" ||
      typeof scheduleRender !== "function"
    ) {

      $("wpaStatus").textContent =
        "Editor no disponible.";

      return;

    }

    if (
      !confirm(
        "¿Abrir esta fotografía en Magic Edit? " +
        "Se reemplazará la edición activa, " +
        "pero no el archivo original."
      )
    ) return;

    applying = true;

    const currentPhoto = analyzedPhoto;

    const values = {
      ...recommendations
    };

    $("wpaApply").disabled = true;

    try {

      await importPhoto(
        currentPhoto,
        currentPhoto.name || "wanders-photo.jpg"
      );

      if (!validResult()) return;

      settings.forEach(
        ([id, label, low, high]) => {

          const input = $(id);

          if (
            !input ||
            !Object.hasOwn(values, id)
          ) return;

          [low, high] =
            bounds(id, low, high);

          input.value = safeValue(
            values[id], low, high
          );

        }
      );

      showingOriginal = false;

      updateProValues();

      scheduleRender();

      openSection("editor");

    } catch (error) {

      $("wpaStatus").textContent =
        "No se pudieron aplicar los ajustes: " +
        error.message;

      alert(error.message);

    } finally {

      applying = false;

      $("wpaApply").disabled = false;

    }

  }

  $("wpaAnalyze").onclick = analyze;

  $("wpaApply").onclick = apply;

  const previousMode = selectMode;

  selectMode = function(nextMode) {

    previousMode(nextMode);

    const enabled = active();

    panel.hidden = !enabled;

    generateButton.hidden = enabled;

    generateButton.style.display =
      enabled ? "none" : "";

    clearAdvisor();

  };

  $("waiPhoto")?.addEventListener(
    "change", clearAdvisor
  );

  $("waiRemove")?.addEventListener(
    "click", clearAdvisor
  );

  $("waiClear")?.addEventListener(
    "click", clearAdvisor
  );

  panel.hidden = !active();

  if (active()) {

    generateButton.hidden = true;

    generateButton.style.display = "none";

  }

  console.log(
    "Wanders Photo Advisor Pro 15.0 — Ready"
  );

}

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    photoAdvisorPro
  );

} else {

  photoAdvisorPro();

}



// ==========================================
// WANDERS — CREATOR AI + OCEAN FACTS 16.0
// ==========================================

function creatorOceanPro() {

  if ($("wcoPanel")) return;

  if (!tools.caption || !tools.facts) return;

  const input = $("waiText");

  if (!input) return;

  const creatorPrompt = `
Eres un creador de contenido especializado
en buceo, viajes y fotografía submarina.

Escribe contenido auténtico, natural,
positivo y profesional.

Respeta el estilo Wanders:
Explore. Capture. Create.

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
`;

  const factsPrompt = `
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

  const panel = document.createElement("div");

  panel.id = "wcoPanel";
  panel.hidden = true;

  const style = document.createElement("style");

  style.textContent = `

    #wcoPanel {
      margin:14px 0;
      padding:14px;
      border:1px solid #A4C3AD;
      border-radius:14px;
      background:#F4F3EE;
      color:#183B40;
    }

    #wcoPanel[hidden] {
      display:none !important;
    }

    .wcoFields {
      display:grid;
      grid-template-columns:
        repeat(2,minmax(0,1fr));
      gap:10px;
    }

    #wcoPanel label {
      display:block;
      font-size:12px;
    }

    #wcoPanel select {
      width:100%;
      min-width:0;
      margin:6px 0;
      padding:10px;
      border:1px solid #A4C3AD;
      border-radius:10px;
      background:#F4F3EE;
      color:#183B40;
      font:inherit;
    }

    @media(max-width:600px) {

      .wcoFields {
        grid-template-columns:1fr;
      }

    }

  `;

  document.head.appendChild(style);

  panel.innerHTML = `

    <div class="wcoFields">

      <label>
        Formato
        <select id="wcoFormat"></select>
      </label>

      <label>
        Estilo
        <select id="wcoTone"></select>
      </label>

      <label>
        Idioma
        <select id="wcoLanguage">
          <option value="Español">
            Español
          </option>
          <option value="Inglés">
            Inglés
          </option>
          <option value="Español e inglés">
            Bilingüe
          </option>
        </select>
      </label>

      <label id="wcoMarineLabel" hidden>
        Mi colección marina
        <select id="wcoMarine">
          <option value="">
            Elegir especie
          </option>
        </select>
      </label>

    </div>

  `;

  input.before(panel);

  const formats = {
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

  const tones = {
    caption: [
      "Natural y positivo",
      "Cinematográfico",
      "Educativo",
      "Divertido",
      "Profesional",
      "Minimalista"
    ],
    facts: [
      "Claro y educativo",
      "Científico",
      "Principiante",
      "Avanzado"
    ]
  };

  function fillSelect(node, options) {

    node.replaceChildren();

    options.forEach(value => {
      node.add(new Option(value, value));
    });

  }

  function updatePrompt() {

    if (
      mode !== "caption" &&
      mode !== "facts"
    ) return;

    const base = mode === "caption"
      ? creatorPrompt
      : factsPrompt;

    tools[mode].prompt = base + `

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

  function loadSpecies() {

    const select = $("wcoMarine");

    select.replaceChildren(
      new Option("Elegir especie", "")
    );

    try {

      const uid = auth?.currentUser?.uid;

      if (!uid) return;

      const species = new Map();

      readCollection().forEach(item => {

        if (item.owner !== uid) return;

        const name =
          item.data?.commonName;

        const scientific =
          item.data?.scientificName;

        if (!name) return;

        const label = scientific
          ? name + " (" + scientific + ")"
          : name;

        species.set(
          scientific || name,
          label
        );

      });

      [...species.values()]
        .sort((a,b) =>
          a.localeCompare(b, "es")
        )
        .forEach(label => {

          select.add(
            new Option(label, label)
          );

        });

    } catch (error) {

      console.warn(
        "Marine Collection no disponible.",
        error
      );

    }

  }

  function refresh() {

    const enabled =
      mode === "caption" ||
      mode === "facts";

    panel.hidden = !enabled;

    if (!enabled) {

      $("wcoMarine").replaceChildren(
        new Option("Elegir especie", "")
      );

      return;

    }

    fillSelect(
      $("wcoFormat"),
      formats[mode]
    );

    fillSelect(
      $("wcoTone"),
      tones[mode]
    );

    $("wcoMarineLabel").hidden = false;

    loadSpecies();

    updatePrompt();

  }

  [
    "wcoFormat",
    "wcoTone",
    "wcoLanguage"
  ].forEach(id => {

    $(id).onchange = updatePrompt;

  });

  $("wcoMarine").onchange = () => {

    if (!auth?.currentUser) return;

    const selected =
      $("wcoMarine").value;

    if (!selected) return;

    const text = input.value.trim();

    input.value = text
      ? text + "\nEspecie: " + selected
      : "Especie: " + selected;

    updatePrompt();

  };

  const previousMode = selectMode;

  selectMode = function(nextMode) {

    previousMode(nextMode);

    refresh();

  };

  refresh();

  console.log(
    "Wanders Creator AI + Ocean Facts 16.0 — Ready"
  );

}

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    creatorOceanPro
  );

} else {

  creatorOceanPro();

}

// ==========================================
// WANDERS — DIRECT CREATOR AI 17.0
// ==========================================

window.wandersOpenCreatorAI = async function (
  fileId, filename
) {

  if (busy) {
    throw new Error(
      "Hay un análisis en proceso."
    );
  }

  if (!auth?.currentUser) {
    throw new Error(
      "Inicia sesión en Wanders Cloud."
    );
  }

  const expectedUser = auth.currentUser.uid;
  const expectedSession = session;
  const expectedToken = driveToken;

  if (!expectedToken) {
    throw new Error(
      "Conecta Google Drive."
    );
  }

  const blob = await getDriveBlob(fileId);

  if (
    driveToken !== expectedToken ||
    session !== expectedSession ||
    auth?.currentUser?.uid !== expectedUser
  ) {
    throw new Error(
      "La sesión cambió."
    );
  }

  if (busy) {
    throw new Error(
      "Hay un análisis en proceso."
    );
  }

  if (!blob.type.startsWith("image/")) {
    throw new Error(
      "Formato de imagen no compatible."
    );
  }

  const file = new File(
    [blob],
    filename || "wanders.jpg",
    {type: blob.type}
  );

  openSection("wandersAI");

  selectMode("caption");

  $("waiText").value = "";

  resetResult();

  selectPhoto(file);

  status(
    "✓ Fotografía importada desde Galería. " +
    "Selecciona el estilo y genera tu caption."
  );

};

function installDirectCreatorAI() {

  const gallery =
    document.getElementById("mediaGallery");

  if (!gallery) return;

  function refreshCreatorButtons() {

    gallery.querySelectorAll(
      "[data-file-id]"
    ).forEach(card => {

      const type = card.dataset.type || "";
      const name = card.dataset.name || "";

      if (!type.startsWith("image")) return;

      if (/\.(thm|lrv)$/i.test(name)) return;

      if (
        card.querySelector(".wandersCreatorDirect")
      ) return;

      const button =
        document.createElement("button");

      button.type = "button";

      button.className =
        "wandersCreatorDirect";

      button.textContent = "✦ Crear con IA";

      button.style.cssText = `
        background:#A4C3AD;
        color:#183B40;
        border:1px solid #648C76;
        border-radius:12px;
        padding:10px 12px;
        margin:6px 0;
        font-family:inherit;
        font-size:12px;
        font-weight:600;
        cursor:pointer;
        width:100%;
      `;

      button.onclick = async event => {

        event.preventDefault();
        event.stopPropagation();

        if (button.disabled) return;

        button.disabled = true;
        button.textContent = "Preparando foto…";

        try {

          await window.wandersOpenCreatorAI(
            card.dataset.fileId,
            card.dataset.name
          );

        } catch (error) {

          alert(error.message);

        } finally {

          button.disabled = false;

          button.textContent =
            "✦ Crear con IA";

        }

      };

      card.appendChild(button);

    });

  }

  refreshCreatorButtons();

  const observer = new MutationObserver(
    refreshCreatorButtons
  );

  observer.observe(gallery, {
    childList: true
  });

}

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    installDirectCreatorAI
  );

} else {

  installDirectCreatorAI();

}

// ==========================================
// WANDERS — CREATIVE WORKFLOW 18.0
// EDITOR → CREATOR AI
// ==========================================

function creativeWorkflow18() {

  if (document.getElementById("wc18Style")) {
    return;
  }

  let returnSection = null;
  let preparing = false;
  let workflowUser = null;

  const style = document.createElement("style");

  style.id = "wc18Style";

  style.textContent = `

    .wc18Button {

      background:#A4C3AD!important;
      color:#183B40!important;
      border:1px solid #648C76!important;
      border-radius:12px;
      padding:12px;
      margin:8px 0;
      font:inherit;
      font-size:13px;
      font-weight:600;
      cursor:pointer;
      width:100%;

    }

    .wc18Button:disabled {

      opacity:.5;

    }

    #wc18Return[hidden] {

      display:none!important;

    }

    #wc18Return {

      background:#F4F3EE!important;
      color:#183B40!important;

    }

  `;

  document.head.appendChild(style);

  function makeButton(id, text) {

    const button =
      document.createElement("button");

    button.id = id;
    button.type = "button";

    button.className = "wc18Button";

    button.textContent = text;

    return button;

  }

  function imageBlob(canvas) {

    return new Promise((resolve, reject) => {

      canvas.toBlob(blob => {

        if (!blob) {

          reject(new Error(
            "No se pudo preparar la imagen."
          ));

          return;

        }

        resolve(blob);

      }, "image/jpeg", .92);

    });

  }

  function scaledCanvas(source, width, height) {

    const scale = Math.min(
      1, 1600 / Math.max(width, height)
    );

    const output =
      document.createElement("canvas");

    output.width = Math.max(
      1, Math.round(width * scale)
    );

    output.height = Math.max(
      1, Math.round(height * scale)
    );

    const ctx = output.getContext("2d");

    ctx.drawImage(
      source,
      0,
      0,
      output.width,
      output.height
    );

    return output;

  }

  async function prepareEditedPhoto() {

    const workspace =
      document.getElementById(
        "editorWorkspace"
      );

    const canvas =
      document.getElementById("photoCanvas");

    if (
      !workspace ||
      workspace.hidden ||
      !canvas ||
      !canvas.width ||
      !canvas.height
    ) {

      throw new Error(
        "Abre y edita una fotografía primero."
      );

    }

    if (
      typeof showingOriginal !== "undefined"
    ) {

      showingOriginal = false;

    }

    if (
      typeof renderPhoto === "function"
    ) {

      renderPhoto();

    }

    const output = scaledCanvas(
      canvas,
      canvas.width,
      canvas.height
    );

    if (
      typeof window.wandersApplyWatermark
      === "function"
    ) {

      await window.wandersApplyWatermark(
        output
      );

    }

    const blob = await imageBlob(output);

    return new File(
      [blob],
      "wanders-edited-preview.jpg",
      {type:"image/jpeg"}
    );

  }

  async function prepareVideoFrame() {

    const video =
      document.getElementById("videoSource");

    if (
      !video ||
      video.readyState < 2 ||
      !video.videoWidth ||
      !video.videoHeight
    ) {

      throw new Error(
        "Reproduce un video primero."
      );

    }

    video.pause();

    const seconds = video.currentTime;

    const output = scaledCanvas(
      video,
      video.videoWidth,
      video.videoHeight
    );

    const blob = await imageBlob(output);

    return {

      file: new File(
        [blob],
        "wanders-video-frame.jpg",
        {type:"image/jpeg"}
      ),

      seconds

    };

  }

  async function sendToCreator(source, button) {

    if (preparing || busy) return;

    if (!auth?.currentUser) {

      alert(
        "Inicia sesión en Wanders Cloud."
      );

      return;

    }

    const expectedUser = auth.currentUser.uid;
    const expectedSession = session;

    const originalLabel = button.textContent;

    preparing = true;
    button.disabled = true;

    button.textContent = "Preparando contenido…";

    try {

      let file;
      let context;

      if (source === "editor") {

        file = await prepareEditedPhoto();

        context =
          "Crea contenido para Instagram " +
          "basado en esta fotografía submarina " +
          "editada.";

      } else {

        const frame =
          await prepareVideoFrame();

        file = frame.file;

        context =
          "Crea un caption para un video " +
          "submarino. La imagen adjunta es " +
          "un fotograma del segundo " +
          frame.seconds.toFixed(1) +
          ". No inventes lo que sucede " +
          "en el resto del video.";

      }

      if (
        session !== expectedSession ||
        auth?.currentUser?.uid !== expectedUser
      ) {

        throw new Error(
          "La sesión cambió."
        );

      }

      if (busy) {

        throw new Error(
          "Hay otro análisis en proceso."
        );

      }

      returnSection = source;
      workflowUser = expectedUser;

      openSection("wandersAI");

      selectMode("caption");

      selectPhoto(file);

      $("waiText").value = context;

      const back = $("wc18Return");

      if (back) {

        back.hidden = false;

        back.textContent =
          source === "editor"
            ? "← Regresar a Magic Edit"
            : "← Regresar a Video Studio";

      }

      status(
        source === "editor"
          ? "✓ Fotografía editada preparada."
          : "✓ Fotograma de video preparado."
      );

    } catch (error) {

      alert(error.message);

    } finally {

      preparing = false;

      button.disabled = false;

      button.textContent = originalLabel;

    }

  }

  function installButtons() {

    const editor =
      document.getElementById(
        "editorWorkspace"
      );

    if (
      editor &&
      !$("wc18PhotoCreator")
    ) {

      const button = makeButton(
        "wc18PhotoCreator",
        "✦ Crear caption con IA"
      );

      button.onclick = () =>
        sendToCreator("editor", button);

      const sidebar =
        editor.querySelector(
          ".editor-sidebar"
        );

      if (sidebar) {

        sidebar.appendChild(button);

      }

    }

    const video =
      document.getElementById(
        "videoWorkspace"
      );

    if (
      video &&
      !$("wc18VideoCreator")
    ) {

      const button = makeButton(
        "wc18VideoCreator",
        "✦ Crear caption del video"
      );

      button.onclick = () =>
        sendToCreator("video", button);

      video.appendChild(button);

    }

    const generate = $("waiGenerate");

    if (
      generate &&
      !$("wc18Return")
    ) {

      const back = makeButton(
        "wc18Return",
        "← Regresar al editor"
      );

      back.hidden = true;

      back.onclick = () => {

        if (
          !returnSection ||
          auth?.currentUser?.uid !== workflowUser
        ) {

          back.hidden = true;

          return;

        }

        openSection(returnSection);

      };

      generate.insertAdjacentElement(
        "afterend", back
      );

    }

  }

  installButtons();

  console.log(
    "Wanders Creative Workflow 18.0 — Ready"
  );

}

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    creativeWorkflow18
  );

} else {

  creativeWorkflow18();

}

// ==========================================
// WANDERS — NATURAL CREATOR VOICE 19.0
// ==========================================

const wandersNaturalVoice19 = `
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

const wandersSelectMode19 = selectMode;

selectMode = function(next) {

  const result =
    wandersSelectMode19.apply(this, arguments);

  if (next === "caption" && tools.caption) {

    const marker =
      "REGLAS PRIORITARIAS DE ESTILO:";

    const current =
      String(tools.caption.prompt || "");

    if (!current.includes(marker)) {

      tools.caption.prompt =
        current + "\n\n" +
        wandersNaturalVoice19;

    }

  }

  return result;

};

if (tools.caption) {

  const current =
    String(tools.caption.prompt || "");

  if (!current.includes(
    "REGLAS PRIORITARIAS DE ESTILO:"
  )) {

    tools.caption.prompt =
      current + "\n\n" +
      wandersNaturalVoice19;

  }

}

console.log(
  "Wanders Natural Creator Voice 19.0"
);
