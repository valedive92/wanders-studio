
// WANDERS STUDIO 3.0
// Magic Edit Pro + Google Drive + Video Studio

const $ = id => document.getElementById(id);

const canvas = $("photoCanvas");
const ctx = canvas.getContext("2d", {
  willReadFrequently: true
});

const originalCanvas = $("originalCanvas");
const originalCtx = originalCanvas.getContext("2d");

let originalImage = null;
let originalPixels = null;
let originalName = "ocean";
let showingOriginal = false;
let renderFrame = null;

let source = null;
let rotation = 0;
let flipX = 1;
let flipY = 1;
let angle = 0;
let ratio = null;
let manualCrop = null;

let videoURL = null;
let videoRecording = false;
let videoPreviewEnd = null;
let videoBusy = false;

const controls = [
  "brightness", "contrast", "saturation",
  "red", "warmth"
];

const proControls = [
  "tint", "ambiance", "shadows",
  "highlights", "structure",
  "sharpness", "dehaze"
];

const getValue = id => Number($(id)?.value || 0);
const clamp = value => Math.max(0, Math.min(255, value));

// ==========================================
// NAVEGACION
// ==========================================

function openSection(section) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.id === section);
  });

  if (section !== "video" && !videoRecording) {
    $("videoSource")?.pause();
  }

  window.scrollTo(0, 0);
}

// ==========================================
// IMPORTAR FOTOGRAFIA
// ==========================================

$("photoInput").addEventListener("change", async event => {

  const file = event.target.files[0];

  if (!file) return;

  try {
    await importPhoto(file, file.name);
  } catch (error) {
    alert("Formato no compatible. Prueba con JPG o PNG.");
  } finally {
    event.target.value = "";
  }
});

async function importPhoto(blob, filename) {

  const url = URL.createObjectURL(blob);

  try {

    const img = new Image();

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });

    loadImageEditor(img, filename);

  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImageEditor(img, filename) {

  originalImage = img;

  originalName = filename.replace(/\.[^.]+$/, "");

  const maxSize = 4000;

  const scale = Math.min(
    1,
    maxSize / Math.max(img.width, img.height)
  );

  source = document.createElement("canvas");

  source.width = Math.max(
    1, Math.round(img.width * scale)
  );

  source.height = Math.max(
    1, Math.round(img.height * scale)
  );

  source.getContext("2d").drawImage(
    img, 0, 0, source.width, source.height
  );

  $("editorWorkspace").hidden = false;

  $("editor").classList.add("has-photo");

  resetCompositionState();

  resetEditor();

  openSection("editor");
}

// ==========================================
// CONTROLES DE EDICION
// ==========================================

function clearProAdjustments() {

  proControls.forEach(id => {
    $(id).value = 0;
  });
}

function scheduleRender() {

  if (renderFrame !== null) {
    cancelAnimationFrame(renderFrame);
  }

  renderFrame = requestAnimationFrame(() => {

    renderFrame = null;

    renderPhoto();
  });
}

// ==========================================
// MOTOR MAGIC EDIT PRO
// ==========================================

function renderPhoto() {

  if (!originalPixels) return;

  if (showingOriginal) {
    ctx.putImageData(originalPixels, 0, 0);
    return;
  }

  const brightness = getValue("brightness") * 1.8;
  const contrast = getValue("contrast");
  const saturation = 1 + getValue("saturation") / 100;
  const redRecovery = getValue("red") / 100;
  const warmth = getValue("warmth") * 0.7;

  const tint = getValue("tint") * 0.45;
  const ambiance = getValue("ambiance") / 100;
  const shadows = getValue("shadows") / 100;
  const highlights = getValue("highlights") / 100;
  const structure = getValue("structure") / 100;
  const sharpness = getValue("sharpness") / 100;
  const dehaze = getValue("dehaze") / 100;

  const factor =
    (259 * (contrast + 255)) /
    (255 * (259 - contrast));

  const edited = new ImageData(
    new Uint8ClampedArray(originalPixels.data),
    originalPixels.width,
    originalPixels.height
  );

  const data = edited.data;

  // Balance de blancos con gotero (photo-wb.js)
  const wbTables = window.wandersPhotoWB ? window.wandersPhotoWB.tables() : null;

  for (let i = 0; i < data.length; i += 4) {

    let r = wbTables ? wbTables[0][data[i]] : data[i];
    let g = wbTables ? wbTables[1][data[i + 1]] : data[i + 1];
    let b = wbTables ? wbTables[2][data[i + 2]] : data[i + 2];

    const missingRed = Math.max(
      0, (g + b) / 2 - r
    );

    r += missingRed * redRecovery * 1.15;

    r += warmth;
    b -= warmth * 0.7;

    r = factor * (r - 128) + 128;
    g = factor * (g - 128) + 128;
    b = factor * (b - 128) + 128;

    r += brightness;
    g += brightness;
    b += brightness;

    const gray =
      r * 0.299 +
      g * 0.587 +
      b * 0.114;

    r = gray + (r - gray) * saturation;
    g = gray + (g - gray) * saturation;
    b = gray + (b - gray) * saturation;

    r = clamp(r);
    g = clamp(g);
    b = clamp(b);

    r += tint * 0.5;
    g -= tint;
    b += tint * 0.5;

    const lum = clamp(
      r * 0.299 +
      g * 0.587 +
      b * 0.114
    ) / 255;

    const shadowBoost =
      shadows * 65 * Math.pow(1 - lum, 2);

    const highlightBoost =
      highlights * 65 * Math.pow(lum, 2);

    const ambientBoost =
      ambiance * 45 * Math.sin(Math.PI * lum);

    const adjustment =
      shadowBoost + highlightBoost + ambientBoost;

    r += adjustment;
    g += adjustment;
    b += adjustment;

    const hazeFactor = 1 + dehaze * 0.25;

    r = (r - 128) * hazeFactor + 128;
    g = (g - 128) * hazeFactor + 128;
    b = (b - 128) * hazeFactor + 128;

    data[i] = clamp(r);
    data[i + 1] = clamp(g);
    data[i + 2] = clamp(b);
  }

  // Curvas y color por tonos (color-look.js)
  if (window.wandersLook) window.wandersLook.apply(data);

  // Estructura y nitidez

  if (structure > 0 || sharpness > 0) {

    const w = edited.width;
    const h = edited.height;

    const pixels = new Uint8ClampedArray(data);

    const stride = w * 4;

    const radius = Math.max(
      1, Math.round(Math.min(w, h) / 300)
    );

    const step = radius * 4;
    const vertical = radius * stride;

    for (let y = radius; y < h - radius; y++) {

      for (let x = radius; x < w - radius; x++) {

        const i = (y * w + x) * 4;

        let detail = 0;

        for (let c = 0; c < 3; c++) {

          const p = i + c;

          const near = (
            pixels[p - 4] +
            pixels[p + 4] +
            pixels[p - stride] +
            pixels[p + stride]
          ) / 4;

          const far = (
            pixels[p - step] +
            pixels[p + step] +
            pixels[p - vertical] +
            pixels[p + vertical]
          ) / 4;

          const weight = [0.299, 0.587, 0.114][c];

          detail += weight * (
            (pixels[p] - near) * sharpness * 0.8 +
            (pixels[p] - far) * structure * 0.65
          );
        }

        detail = Math.max(-35, Math.min(35, detail));

        for (let c = 0; c < 3; c++) {

          data[i + c] = clamp(
            pixels[i + c] + detail
          );
        }
      }
    }
  }

  ctx.putImageData(edited, 0, 0);
}

// ==========================================
// RESTABLECER Y COMPARAR
// ==========================================

function resetEditor() {

  clearProAdjustments();

  $("autoIntensity").value = 35;

  controls.forEach(id => {
    $(id).value = 0;
  });

  showingOriginal = false;

  resetCompositionState();

  updateProValues();

  applyComposition();
}

function toggleOriginal() {

  if (!originalPixels) return;

  showingOriginal = !showingOriginal;

  renderPhoto();
}

const allSliders = document.querySelectorAll(
  "#editorWorkspace input[type='range']"
);

allSliders.forEach(input => {

  if (input.id === "compareSlider") return;

  const value = document.createElement("span");

  value.id = input.id + "Value";

  value.style.cssText =
    "float:right;color:#A4C3AD;font-weight:600;";

  input.parentElement.insertBefore(value, input);

  input.addEventListener("input", () => {

    if (input.id === "autoIntensity") {

      autoEdit();

    } else if (input.id === "straighten") {

      angle = Number(input.value);

      applyComposition();

    } else {

      showingOriginal = false;

      scheduleRender();
    }

    updateProValues();
  });
});

function updateProValues() {

  allSliders.forEach(input => {

    const value = $(input.id + "Value");

    if (value) {

      value.textContent =
        input.value +
        (input.id === "autoIntensity" ? "%" : "") +
        (input.id === "straighten" ? "°" : "");
    }
  });
}

function updateCompare() {

  const value = getValue("compareSlider");

  originalCanvas.style.clipPath =
    `inset(0 ${100 - value}% 0 0)`;

  $("compareDivider").style.left = value + "%";
}

$("compareSlider").addEventListener(
  "input", updateCompare
);

function syncOriginal() {

  if (!originalPixels) return;

  originalCanvas.width = originalPixels.width;

  originalCanvas.height = originalPixels.height;

  originalCtx.putImageData(originalPixels, 0, 0);

  updateCompare();
}

// ==========================================
// COMPOSICION
// ==========================================

function resetCompositionState() {

  rotation = 0;
  flipX = 1;
  flipY = 1;
  angle = 0;
  ratio = null;
  manualCrop = null;

  $("straighten").value = 0;

  updateProValues();
}

function applyComposition() {

  if (!source) return;

  const radians =
    (rotation + angle) * Math.PI / 180;

  const sideways =
    Math.abs(rotation % 180) === 90;

  let w = sideways ? source.height : source.width;

  let h = sideways ? source.width : source.height;

  if (ratio) {

    if (w / h > ratio) {
      w = h * ratio;
    } else {
      h = w / ratio;
    }
  }

  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));

  const temp = document.createElement("canvas");

  temp.width = w;
  temp.height = h;

  const c = temp.getContext("2d");

  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));

  const zoom = Math.max(
    (w * cos + h * sin) / source.width,
    (w * sin + h * cos) / source.height,
    1
  );

  c.translate(w / 2, h / 2);

  c.scale(flipX, flipY);

  c.rotate(radians);

  c.scale(zoom, zoom);

  c.drawImage(
    source,
    -source.width / 2,
    -source.height / 2
  );

  if (manualCrop) {

    const x = Math.floor(manualCrop.x * w);
    const y = Math.floor(manualCrop.y * h);

    const cw = Math.max(
      1, Math.min(w - x, Math.floor(manualCrop.w * w))
    );

    const ch = Math.max(
      1, Math.min(h - y, Math.floor(manualCrop.h * h))
    );

    originalPixels = c.getImageData(x, y, cw, ch);

  } else {

    originalPixels = c.getImageData(0, 0, w, h);
  }

  canvas.width = originalPixels.width;

  canvas.height = originalPixels.height;

  showingOriginal = false;

  renderPhoto();

  syncOriginal();

  updateProValues();
}

function rotatePhoto(degrees) {

  if (!source) return;

  manualCrop = null;

  rotation = (rotation + degrees) % 360;

  applyComposition();
}

function flipPhoto(direction) {

  if (!source) return;

  manualCrop = null;

  if (direction === "horizontal") {
    flipX *= -1;
  } else {
    flipY *= -1;
  }

  applyComposition();
}

function cropPhoto(format) {

  if (!source) return;

  manualCrop = null;

  if (format === "original") {

    ratio = null;

  } else {

    const parts = format.split(":").map(Number);

    ratio = parts[0] / parts[1];
  }

  applyComposition();
}

function toggleGrid() {

  document.querySelector(".ocean-compare")
    ?.classList.toggle("show-grid");
}

function resetComposition() {

  resetCompositionState();

  applyComposition();
}

// ==========================================
// RECORTE MANUAL
// ==========================================

function openManualCrop() {

  if (!originalPixels) return;

  showingOriginal = false;

  renderPhoto();

  const dialog = document.createElement("dialog");

  dialog.style.cssText = `
    width:min(94vw,950px);
    max-height:95vh;
    overflow:auto;
    background:#101D20;
    color:#F4F3EE;
    border:1px solid #A4C3AD;
    border-radius:20px;
    padding:20px;
  `;

  const title = document.createElement("h3");

  title.textContent = "Recorte manual";

  const wrap = document.createElement("div");

  wrap.style.cssText = `
    position:relative;
    width:fit-content;
    max-width:100%;
    margin:auto;
    overflow:hidden;
    touch-action:none;
  `;

  const preview = document.createElement("canvas");

  preview.width = canvas.width;
  preview.height = canvas.height;

  preview.style.cssText = `
    display:block;
    max-width:100%;
    max-height:60vh;
    width:auto;
    height:auto;
  `;

  preview.getContext("2d").drawImage(canvas, 0, 0);

  wrap.appendChild(preview);

  const frame = document.createElement("div");

  frame.style.cssText = `
    position:absolute;
    box-sizing:border-box;
    border:2px solid #A4C3AD;
    box-shadow:0 0 0 2000px rgba(16,29,32,.55);
    cursor:move;
    touch-action:none;
  `;

  wrap.appendChild(frame);

  let rect = {
    x:0.1,
    y:0.1,
    w:0.8,
    h:0.8
  };

  function paint() {

    frame.style.left = rect.x * 100 + "%";
    frame.style.top = rect.y * 100 + "%";
    frame.style.width = rect.w * 100 + "%";
    frame.style.height = rect.h * 100 + "%";
  }

  ["nw", "ne", "sw", "se"].forEach(corner => {

    const handle = document.createElement("span");

    handle.dataset.corner = corner;

    handle.style.cssText = `
      position:absolute;
      width:22px;
      height:22px;
      border-radius:50%;
      background:#A4C3AD;
      touch-action:none;
      cursor:crosshair;
    `;

    handle.style[
      corner.includes("n") ? "top" : "bottom"
    ] = "-10px";

    handle.style[
      corner.includes("w") ? "left" : "right"
    ] = "-10px";

    frame.appendChild(handle);
  });

  paint();

  let drag = null;

  frame.onpointerdown = event => {

    event.preventDefault();

    frame.setPointerCapture(event.pointerId);

    drag = {
      x:event.clientX,
      y:event.clientY,
      rect:{...rect},
      corner:event.target.dataset.corner || ""
    };
  };

  frame.onpointermove = event => {

    if (!drag) return;

    const bounds = wrap.getBoundingClientRect();

    const dx =
      (event.clientX - drag.x) / bounds.width;

    const dy =
      (event.clientY - drag.y) / bounds.height;

    const r = drag.rect;

    const limit = (v, min, max) =>
      Math.max(min, Math.min(max, v));

    if (!drag.corner) {

      rect.x = limit(r.x + dx, 0, 1 - r.w);

      rect.y = limit(r.y + dy, 0, 1 - r.h);

    } else {

      let left = r.x;
      let top = r.y;
      let right = r.x + r.w;
      let bottom = r.y + r.h;

      if (drag.corner.includes("w")) {

        left = limit(left + dx, 0, right - .05);

      } else {

        right = limit(right + dx, left + .05, 1);
      }

      if (drag.corner.includes("n")) {

        top = limit(top + dy, 0, bottom - .05);

      } else {

        bottom = limit(bottom + dy, top + .05, 1);
      }

      rect = {
        x:left,
        y:top,
        w:right-left,
        h:bottom-top
      };
    }

    paint();
  };

  frame.onpointerup =
  frame.onpointercancel = () => {
    drag = null;
  };

  const actions = document.createElement("div");

  actions.className = "actions";

  const apply = document.createElement("button");

  apply.textContent = "Aplicar recorte";

  apply.className = "primary";

  apply.onclick = () => {

    if (manualCrop) {

      manualCrop = {
        x:manualCrop.x + rect.x * manualCrop.w,
        y:manualCrop.y + rect.y * manualCrop.h,
        w:rect.w * manualCrop.w,
        h:rect.h * manualCrop.h
      };

    } else {

      manualCrop = {...rect};
    }

    applyComposition();

    dialog.close();
  };

  const cancel = document.createElement("button");

  cancel.textContent = "Cancelar";

  cancel.onclick = () => dialog.close();

  actions.append(apply, cancel);

  dialog.append(title, wrap, actions);

  dialog.onclose = () => dialog.remove();

  document.body.appendChild(dialog);

  dialog.showModal();
}

// ==========================================
// EXPORTAR FOTOGRAFIA
// ==========================================

function downloadBlob(blob, filename) {

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;

  link.download = filename;

  document.body.appendChild(link);

  link.click();

  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 30000);
}

// Descargar foto: usa el motor unico de exportacion (photo-engine.js),
// que respeta la resolucion original, el formato, la calidad y la marca de agua.
async function exportPhoto() {

  if (typeof window.wandersExportOriginal !== "function") {

    alert("El módulo de exportación no cargó. Recarga la página.");

    return;
  }

  return window.wandersExportOriginal();
}

// ==========================================
// GOOGLE DRIVE
// ==========================================

const DRIVE_CLIENT_ID =
  "540745541619-lchsoip891k6mp8qs5pc1g8hua331quq.apps.googleusercontent.com";

let driveToken = null;

let driveClient = null;

let drivePhotoBusy = false;

let closeDrivePreview = null;

const drivePanel = $("drivePanel");

drivePanel.innerHTML = `

  <p id="driveStatus">
    Google Drive no conectado
  </p>

  <button class="primary" onclick="connectDrive()">
    Conectar Google Drive
  </button>

  <button onclick="loadDriveGallery()">
    Actualizar biblioteca
  </button>

  <button onclick="disconnectDrive()">
    Desconectar
  </button>

`;

// Permiso para mover archivos a la papelera de Drive (opcional y reversible por 30 días).
const DELETE_FLAG = "wanders-delete-enabled-v1";

function driveScope() {
  let wide = false;

  try { wide = localStorage.getItem(DELETE_FLAG) === "1"; } catch (_) {}

  return wide
    ? "https://www.googleapis.com/auth/drive"
    : "https://www.googleapis.com/auth/drive.readonly " +
      "https://www.googleapis.com/auth/drive.file";
}

window.wandersCanDelete = () => {
  try { return localStorage.getItem(DELETE_FLAG) === "1"; } catch (_) { return false; }
};

// Debe llamarse directamente desde un toque del usuario.
window.wandersEnableDelete = () => new Promise(resolve => {
  if (!window.google?.accounts?.oauth2) {
    resolve(false);
    return;
  }

  const client = google.accounts.oauth2.initTokenClient({
    client_id: DRIVE_CLIENT_ID,
    scope: "https://www.googleapis.com/auth/drive",
    callback: response => {
      if (response.error || !response.access_token) {
        resolve(false);
        return;
      }

      driveToken = response.access_token;

      try { localStorage.setItem(DELETE_FLAG, "1"); } catch (_) {}

      resolve(true);
    },
    error_callback: () => resolve(false)
  });

  client.requestAccessToken({});
});

function connectDrive() {

  if (!window.google?.accounts?.oauth2) {

    alert("Google todavía está cargando.");

    return;
  }

  driveClient = google.accounts.oauth2.initTokenClient({

    client_id: DRIVE_CLIENT_ID,

    scope: driveScope(),

    callback: async response => {

      if (response.error) {

        // Si el permiso ampliado falla, volver al permiso básico para no perder la conexión.
        try { localStorage.removeItem(DELETE_FLAG); } catch (_) {}

        alert("No se pudo conectar Google Drive. Vuelve a intentarlo.");

        return;
      }

      driveToken = response.access_token;

      $("driveStatus").textContent =
        "Google Drive conectado ✓";

      await loadDriveGallery();
    }
  });

  driveClient.requestAccessToken({
    prompt:"consent"
  });
}

function disconnectDrive() {

  if (closeDrivePreview) {

    closeDrivePreview();
  }

  if (driveToken && window.google?.accounts?.oauth2) {

    google.accounts.oauth2.revoke(
      driveToken, () => {}
    );
  }

  driveToken = null;

  $("driveStatus").textContent =
    "Google Drive desconectado";

  $("mediaGallery").replaceChildren();

  $("photoCount").textContent = "0";

  $("videoCount").textContent = "0";
}

async function driveFetch(url, options = {}) {

  if (!driveToken) {

    throw new Error("Conecta Google Drive primero.");
  }

  const response = await fetch(url, {

    ...options,

    headers: {

      ...(options.headers || {}),

      Authorization:"Bearer " + driveToken
    }
  });

  if (response.status === 401) {

    throw new Error(
      "La sesión de Drive expiró. Vuelve a conectar."
    );
  }

  if (!response.ok) {

    throw new Error("Google Drive: HTTP " + response.status);
  }

  return response;
}

// ==========================================
// GALERIA INTELIGENTE
// ==========================================

// Ver un video de Drive dentro de la app (por pedazos, sin descargarlo).
function viewDriveVideo(file) {

  if (typeof window.wandersOpenMemoryFile !== "function") {

    window.open(
      "https://drive.google.com/open?id=" +
      encodeURIComponent(file.id),
      "_blank",
      "noopener"
    );

    return;
  }

  window.wandersOpenMemoryFile(file.id, 0)
    .catch(error => alert(error.message));
}

async function loadDriveGallery() {

  if (!driveToken) {

    alert("Conecta Google Drive primero.");

    return;
  }

  const gallery = $("mediaGallery");

  gallery.textContent = "Cargando biblioteca...";

  try {

    let files = [];

    let pageToken = "";

    const token = driveToken;

    do {

      const params = new URLSearchParams({

        q:"trashed = false and (mimeType contains 'image/' or mimeType contains 'video/')",

        fields:"nextPageToken,files(id,name,mimeType,size,thumbnailLink,webViewLink,ownedByMe,createdTime,modifiedTime,imageMediaMetadata(time))",

        pageSize:"1000",

        orderBy:"createdTime desc"
      });

      if (pageToken) {

        params.set("pageToken", pageToken);
      }

      const response = await driveFetch(

        "https://www.googleapis.com/drive/v3/files?" +
        params
      );

      const data = await response.json();

      files.push(...(data.files || []));

      pageToken = data.nextPageToken || "";

    } while (pageToken);

    if (driveToken !== token) return;

   gallery.replaceChildren();

files = files.filter(file =>
  !/\.(thm|lrv)$/i.test(file.name)
);

const galleryFragment =
  document.createDocumentFragment();

let photos = 0;

    let videos = 0;

    files.forEach(file => {

      const isPhoto = file.mimeType.startsWith("image/");

      if (isPhoto) photos++;

      else videos++;

      const card = document.createElement("div");

      card.dataset.name = file.name.toLowerCase();

      card.dataset.type = isPhoto ? "image" : "video";

      card.dataset.fileId = file.id;

      card.dataset.shared = file.ownedByMe === false ? "1" : "";

      card.dataset.date = (window.wandersCaptureDate?.(file) || "").slice(0, 10);

      card.style.cssText =
        "padding:12px;border-radius:16px;background:#101D20;overflow:hidden;";

      if (file.thumbnailLink) {

        const img = document.createElement("img");

        
const originalThumbnail = file.thumbnailLink;

const betterThumbnail = originalThumbnail.replace(
  /([?&]sz=)s\d+/,
  "$1s400"
).replace(
  /=s\d+(-[a-z0-9-]+)?$/i,
  "=s400"
);

img.onerror = () => {
  img.onerror = null;
  img.src = originalThumbnail;
};

img.src = betterThumbnail;
img.decoding = "async";


        img.loading = "lazy";

        img.alt = file.name;

        img.style.cssText =
          "width:100%;height:180px;object-fit:cover;border-radius:12px;cursor:pointer;";

        img.onclick = () => {

          if (isPhoto) {

            openDrivePhoto(file, false);

          } else {

            viewDriveVideo(file);
          }
        };

        card.appendChild(img);
      }

      const name = document.createElement("p");

      window.WandersIcons.label(
        name, isPhoto ? "camera" : "film", file.name
      );

      name.style.overflowWrap = "anywhere";

      card.appendChild(name);

      const actions = document.createElement("div");

      actions.style.cssText =
        "display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;";

      const viewButton = document.createElement("button");

      const editButton = document.createElement("button");

      editButton.className = "primary";

      if (isPhoto) {

        viewButton.textContent = "Ver foto";

        viewButton.onclick = () =>
          openDrivePhoto(file, false);

        editButton.textContent = "✦ Editar foto";

        editButton.onclick = () =>
          openDrivePhoto(file, true);

      } else {

        viewButton.textContent = "Ver video";

        viewButton.onclick = () => viewDriveVideo(file);

        editButton.textContent = "✦ Editar video";

        editButton.onclick = () =>
          openDriveVideo(file.id, file.name, Number(file.size));
      }

      actions.append(viewButton, editButton);

      card.appendChild(actions);

      galleryFragment.appendChild(card);
    });
gallery.appendChild(galleryFragment);
    $("photoCount").textContent = photos;

    $("videoCount").textContent = videos;

    if (!files.length) {

      gallery.textContent =
        "Todavía no hay fotos o videos en Drive.";
    }

    filterGallery();

    openSection("library");

  } catch (error) {

    gallery.textContent = error.message;
  }
}

function filterGallery() {

  const q = $("gallerySearch").value.toLowerCase();

  const type = $("galleryType").value;

  document.querySelectorAll(
    "#mediaGallery > div[data-type]"
  ).forEach(card => {

    const matchesName = card.dataset.name.includes(q);

    const matchesType =
      type === "all" || card.dataset.type === type;

    card.hidden = !(matchesName && matchesType);

    card.style.display =
      matchesName && matchesType ? "" : "none";
  });
}

$("gallerySearch").addEventListener(
  "input", filterGallery
);

$("galleryType").addEventListener(
  "change", filterGallery
);

// ==========================================
// ABRIR FOTOS DE DRIVE
// ==========================================

async function getDriveBlob(fileId) {

  const response = await driveFetch(

    "https://www.googleapis.com/drive/v3/files/" +
    encodeURIComponent(fileId) +
    "?alt=media"
  );

  return response.blob();
}

async function openDrivePhoto(file, edit) {

  if (drivePhotoBusy) return;

  drivePhotoBusy = true;

  let url = null;

  try {

    const token = driveToken;

    const blob = await getDriveBlob(file.id);

    if (driveToken !== token) return;

    if (edit) {

      await importPhoto(blob, file.name);

      window.wandersRemember?.({id: file.id, name: file.name, kind: "photo"});

      return;
    }

    if (closeDrivePreview) {

      closeDrivePreview();
    }

    url = URL.createObjectURL(blob);

    const img = new Image();

    await new Promise((resolve, reject) => {

      img.onload = resolve;

      img.onerror = () =>
        reject(new Error("Formato no compatible"));

      img.src = url;
    });

    if (driveToken !== token) return;

    const dialog = document.createElement("dialog");

    dialog.style.cssText =
      "width:min(92vw,900px);max-height:90vh;background:#101D20;color:#F4F3EE;border:1px solid #648C76;border-radius:20px;padding:20px;overflow:auto;";

    const title = document.createElement("h3");

    title.textContent = file.name;

    img.style.cssText =
      "display:block;width:100%;max-height:65vh;object-fit:contain;margin-bottom:16px;border-radius:12px;";

    const buttons = document.createElement("div");

    buttons.style.cssText =
      "display:flex;gap:12px;justify-content:center;flex-wrap:wrap;";

    const editButton = document.createElement("button");

    editButton.textContent = "✦ Editar en Foto";

    editButton.className = "primary";

    const closeButton = document.createElement("button");

    closeButton.textContent = "Cerrar";

    const previewUrl = url;

    const closePreview = () => dialog.close();

    closeButton.onclick = closePreview;

    editButton.onclick = () => {

      loadImageEditor(img, file.name);

      window.wandersRemember?.({id: file.id, name: file.name, kind: "photo"});

      dialog.close();
    };

    dialog.addEventListener("close", () => {

      URL.revokeObjectURL(previewUrl);

      dialog.remove();

      if (closeDrivePreview === closePreview) {

        closeDrivePreview = null;
      }

    }, {once:true});

    buttons.append(editButton);

    if (typeof window.wandersOpenIdentifyAI === "function") {

      const identifyButton = document.createElement("button");

      window.WandersIcons.label(identifyButton, "fish", "¿Qué animal es?");

      identifyButton.onclick = () => {

        dialog.close();

        window.wandersOpenIdentifyAI(file.id, file.name)
          .catch(error => alert(error.message));
      };

      buttons.append(identifyButton);
    }

    buttons.append(closeButton);

    dialog.append(title, img, buttons);

    document.body.appendChild(dialog);

    dialog.showModal();

    closeDrivePreview = closePreview;

    url = null;

  } catch (error) {

    alert("No se pudo abrir la fotografía: " + error.message);

  } finally {

    if (url) URL.revokeObjectURL(url);

    drivePhotoBusy = false;
  }
}

// ==========================================
// GUARDAR FOTOS EDITADAS EN DRIVE
// ==========================================

async function uploadPhotoToDrive(blob, name) {

  const metadata = {

    name,

    mimeType: blob.type || "image/jpeg"
  };

  const boundary = "wanders_" + Date.now();

  const body = new Blob([

    "--" + boundary + "\r\n",

    "Content-Type: application/json; charset=UTF-8\r\n\r\n",

    JSON.stringify(metadata),

    "\r\n--" + boundary + "\r\n",

    "Content-Type: " + metadata.mimeType + "\r\n\r\n",

    blob,

    "\r\n--" + boundary + "--\r\n"
  ]);

  await driveFetch(

    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",

    {

      method:"POST",

      headers:{

        "Content-Type":
          "multipart/related; boundary=" + boundary
      },

      body
    }
  );
}

// Guardar en Drive: misma exportacion que "Descargar foto",
// pero el archivo final se sube a Google Drive.
async function savePhotoDrive() {

  if (!driveToken) {

    alert("Conecta Google Drive desde Galería.");

    return;
  }

  if (typeof window.wandersExportOriginal !== "function") {

    alert("El módulo de exportación no cargó. Recarga la página.");

    return;
  }

  await window.wandersExportOriginal(async (blob, filename) => {

    await uploadPhotoToDrive(blob, filename);

    return "Guardada en Google Drive";
  });
}

// ==========================================
// VIDEO STUDIO
// ==========================================

const videoSource = $("videoSource");

const videoCanvas = $("videoCanvas");

const videoCtx = videoCanvas.getContext("2d", {

  willReadFrequently:true
});



function loadVideo(blob) {

  if (videoRecording) return;

  videoSource.pause();

  if (videoURL) {

    URL.revokeObjectURL(videoURL);
  }

  videoURL = URL.createObjectURL(blob);

  delete videoSource.dataset.driveId;
  delete videoSource.dataset.originalSrc;

  videoSource.src = videoURL;

  videoSource.playbackRate = 1;

  $("videoWorkspace").hidden = false;

  $("videoStatus").textContent = "";

  openSection("video");
}

$("videoInput").addEventListener("change", event => {

  const file = event.target.files[0];

  if (file) loadVideo(file);

  event.target.value = "";
});

videoSource.addEventListener("loadedmetadata", () => {

  $("videoStart").value = 0;

  $("videoEnd").value = videoSource.duration;

  $("videoStart").max = videoSource.duration;

  $("videoEnd").max = videoSource.duration;
});

videoSource.addEventListener("loadeddata", drawVideo);

videoSource.addEventListener("seeked", drawVideo);

videoSource.addEventListener("error", () => {

  $("videoStatus").textContent =
    "Formato de video no compatible con este navegador.";
});

// Por encima de este tamaño, bajar el video completo reinicia el iPhone.
const MAX_EDIT_VIDEO = 128 * 1024 * 1024;

async function openDriveVideo(fileId, name, size) {

  if (videoBusy || videoRecording) return;

  if (size > MAX_EDIT_VIDEO) {

    const mb = Math.round(size / 1048576);

    window.wandersToast?.(
      "Este video pesa " + mb + " MB: es demasiado grande para " +
      "editarlo aquí sin reiniciar tu iPhone. Usa “Ver video” " +
      "para verlo o identificar animales, o recórtalo antes en tu teléfono."
    );

    return;
  }

  videoBusy = true;

  try {

    const blob = await getDriveBlob(fileId);

    loadVideo(blob);

    videoSource.dataset.driveId = fileId;

    window.wandersRemember?.({id: fileId, name: name || "Video", kind: "video"});

  } catch (error) {

    alert("No se pudo abrir el video: " + error.message);

  } finally {

    videoBusy = false;
  }
}

// ==========================================
// MOTOR DE COLOR DE VIDEO
// ==========================================

function drawVideo() {

  if (videoSource.readyState < 2) return;

  let sw = videoSource.videoWidth;

  let sh = videoSource.videoHeight;

  if (!sw || !sh) return;

  const vertical =
    $("videoRatio").value === "vertical";

  if (vertical) {

    if (sw / sh > 9 / 16) {

      sw = sh * 9 / 16;

    } else {

      sh = sw * 16 / 9;
    }
  }

  const scale = Math.min(
    1, 720 / Math.max(sw, sh)
  );

  const width = Math.max(
    2, Math.floor(sw * scale / 2) * 2
  );

  const height = Math.max(
    2, Math.floor(sh * scale / 2) * 2
  );

  if (!videoRecording) {

    if (videoCanvas.width !== width) {

      videoCanvas.width = width;
    }

    if (videoCanvas.height !== height) {

      videoCanvas.height = height;
    }
  }

  videoCtx.drawImage(

    videoSource,

    (videoSource.videoWidth - sw) / 2,

    (videoSource.videoHeight - sh) / 2,

    sw,

    sh,

    0,

    0,

    videoCanvas.width,

    videoCanvas.height
  );

  const red = getValue("videoRed") / 100;

  const sat = 1 + getValue("videoSat") / 100;

  if (!red && sat === 1) return;

  const image = videoCtx.getImageData(

    0, 0,

    videoCanvas.width,

    videoCanvas.height
  );

  const data = image.data;

  for (let i = 0; i < data.length; i += 4) {

    let r = data[i];

    let g = data[i + 1];

    let b = data[i + 2];

    r += Math.max(0, (g + b) / 2 - r) * red;

    const gray =
      .299 * r + .587 * g + .114 * b;

    data[i] = clamp(gray + (r - gray) * sat);

    data[i + 1] = clamp(gray + (g - gray) * sat);

    data[i + 2] = clamp(gray + (b - gray) * sat);
  }

  videoCtx.putImageData(image, 0, 0);
}

function videoLoop() {

  if (!videoSource.paused) {

    drawVideo();

    if (
      videoPreviewEnd !== null &&
      videoSource.currentTime >= videoPreviewEnd
    ) {

      videoSource.pause();

      videoPreviewEnd = null;
    }
  }

  requestAnimationFrame(videoLoop);
}

videoLoop();

["videoRed", "videoSat", "videoRatio"].forEach(id => {

  $(id).addEventListener("input", drawVideo);
});

// ==========================================
// RECORTE DE VIDEO
// ==========================================

function getClipBounds() {

  const start = getValue("videoStart");

  const end = getValue("videoEnd");

  if (
    !Number.isFinite(videoSource.duration) ||
    start < 0 ||
    end <= start ||
    end > videoSource.duration + .01
  ) {

    throw new Error(
      "Revisa los tiempos de inicio y fin."
    );
  }

  return [
    start,
    Math.min(end, videoSource.duration)
  ];
}

async function seekVideo(time) {

  if (Math.abs(videoSource.currentTime - time) < .01) {

    return;
  }

  await new Promise((resolve, reject) => {

    const done = () => {

      clearTimeout(timer);

      resolve();
    };

    const timer = setTimeout(() => {

      videoSource.removeEventListener("seeked", done);

      reject(new Error("No se pudo posicionar el video."));

    }, 5000);

    videoSource.addEventListener(
      "seeked", done, {once:true}
    );

    videoSource.currentTime = time;
  });
}

async function previewClip() {

  if (videoRecording) return;

  try {

    const [start, end] = getClipBounds();

    videoSource.pause();

    await seekVideo(start);

    videoPreviewEnd = end;

    await videoSource.play();

  } catch (error) {

    alert(error.message);
  }
}

// ==========================================
// EXPORTAR VIDEO
// ==========================================

async function exportClip() {

  if (videoRecording || videoBusy) return;

  const status = $("videoStatus");

  let stream = null;

  let recorder = null;

  videoBusy = true;

  try {

    const [start, end] = getClipBounds();

    if (
      !videoCanvas.captureStream ||
      !window.MediaRecorder
    ) {

      throw new Error(
        "Este navegador no admite exportación de video."
      );
    }

    videoSource.pause();

    videoPreviewEnd = null;

    await seekVideo(start);

    drawVideo();

    stream = videoCanvas.captureStream(30);

    const formats = [

      "video/mp4",

      "video/webm;codecs=vp9",

      "video/webm;codecs=vp8",

      "video/webm"
    ];

    const format = formats.find(type =>

      MediaRecorder.isTypeSupported(type)
    );

    const options = {

      videoBitsPerSecond:6000000
    };

    if (format) options.mimeType = format;

    recorder = new MediaRecorder(stream, options);

    const chunks = [];

    recorder.ondataavailable = event => {

      if (event.data.size) {

        chunks.push(event.data);
      }
    };

    videoRecording = true;

    status.textContent =
      "Exportando video… No cierres esta ventana.";

    recorder.start();

    await videoSource.play();

    const completed = await new Promise(resolve => {

      const timer = setInterval(() => {

        const finished =
          videoSource.currentTime >= end ||
          videoSource.ended;

        if (finished || videoSource.paused) {

          clearInterval(timer);

          resolve(finished);
        }

        const progress = Math.max(

          0,

          Math.min(

            100,

            Math.round(

              (videoSource.currentTime - start) /

              (end - start) * 100
            )
          )
        );

        status.textContent =
          "Exportando video… " + progress + "%";

      }, 50);
    });

    videoSource.pause();

    await new Promise(resolve => {

      recorder.onstop = resolve;

      recorder.stop();
    });

    if (!completed) {

      throw new Error("Exportación interrumpida.");
    }

    const blob = new Blob(chunks, {

      type:recorder.mimeType
    });

    if (!blob.size) {

      throw new Error("No se pudo generar el video.");
    }

    const extension = recorder.mimeType.includes("mp4")
      ? "mp4" : "webm";

    downloadBlob(blob, "wanders-clip." + extension);

    status.textContent =
      "✓ Video exportado sin audio.";

  } catch (error) {

    status.textContent = error.message;

  } finally {

    videoSource.pause();

    if (recorder && recorder.state !== "inactive") {

      recorder.stop();
    }

    stream?.getTracks().forEach(track => track.stop());

    videoRecording = false;

    videoBusy = false;
  }
}

// ==========================================
// REEL STUDIO
// ==========================================

document.querySelectorAll("#reels button").forEach(button => {

  button.addEventListener("click", () => {

    $("videoRatio").value = "vertical";

    drawVideo();
  });
});

// ==========================================
// INICIALIZACION
// ==========================================

updateProValues();

updateCompare();

console.log("Wanders Studio 3.0 — Ready 🌊");

// WANDERS DRIVE SESSION 15.0

(() => {
  const KEY = "wanders-drive-session-v15";
  const ACCOUNT = "wanders-drive-account-v15";
  let connecting = false;

  const originalDisconnect = disconnectDrive;
  const originalFetch = driveFetch;

  function clearSession() {
    sessionStorage.removeItem(KEY);
  }

  function setStatus(message) {
    const el = document.getElementById("driveStatus");
    if (el) el.textContent = message;
  }

  async function activate() {
    const token = driveToken;

    const response = await originalFetch(
      "https://www.googleapis.com/drive/v3/about" +
      "?fields=user(emailAddress,displayName)"
    );

    const data = await response.json();

    if (driveToken !== token) return;

    const email = data.user?.emailAddress || "";

    if (email) {
      sessionStorage.setItem(ACCOUNT, email);
    }

    setStatus("Google Drive conectado ✓ " + email);

    await loadDriveGallery();
  }

  connectDrive = function () {
    if (connecting) return;

    if (!window.google?.accounts?.oauth2) {
      setStatus("Google todavía está cargando.");
      return;
    }

    connecting = true;

    driveClient = google.accounts.oauth2.initTokenClient({
      client_id: DRIVE_CLIENT_ID,

      scope: driveScope(),

      error_callback: () => {
        connecting = false;
        setStatus("Vuelve a conectar Google Drive.");
      },

      callback: async response => {
        connecting = false;

        if (response.error || !response.access_token) {
          try { localStorage.removeItem(DELETE_FLAG); } catch (_) {}
          setStatus("No se pudo conectar Google Drive. Vuelve a intentarlo.");
          return;
        }

        driveToken = response.access_token;

        sessionStorage.setItem(KEY, JSON.stringify({
          token: driveToken,
          expires: Date.now() +
            Math.max(0, Number(response.expires_in || 0) - 60)
            * 1000
        }));

        try {
          await activate();
        } catch (error) {
          setStatus(error.message);
        }
      }
    });

    const email = sessionStorage.getItem(ACCOUNT);

    driveClient.requestAccessToken({
      prompt: email ? "" : "select_account",
      ...(email ? {hint: email} : {})
    });
  };

  disconnectDrive = function () {
    clearSession();
    sessionStorage.removeItem(ACCOUNT);
    originalDisconnect();
  };

  driveFetch = async function (url, options = {}) {
    const token = driveToken;

    try {
      return await originalFetch(url, options);
    } catch (error) {
      if (
        driveToken === token &&
        error.message.includes("expiró")
      ) {
        clearSession();

driveToken = null;

setStatus(
  "Autorización vencida. " +
  "Reconecta Google Drive para continuar."
);

const reconnectButton =
  document.getElementById("wandersReconnectDrive");

if (!reconnectButton) {

  const button = document.createElement("button");

  button.id = "wandersReconnectDrive";
  button.type = "button";

  button.textContent = "Reconectar Google Drive";

  button.style.cssText = `
    background:#183B40;
    color:#F4F3EE;
    padding:12px 18px;
    border:0;
    border-radius:12px;
    margin:10px 0;
    font:inherit;
    cursor:pointer;
  `;

  button.onclick = () => connectDrive();

  document.getElementById("driveStatus")
    ?.after(button);

}
      }

      throw error;
    }
  };

  async function restore() {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(KEY) || "null"
      );

      if (!saved || saved.expires <= Date.now()) {
        clearSession();
        return;
      }

      driveToken = saved.token;

      setStatus("Restaurando conexión con Drive…");

      await activate();

    } catch (error) {
      clearSession();
      driveToken = null;
      setStatus("Conecta nuevamente Google Drive.");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", restore);
  } else {
    restore();
  }

  console.log("Wanders Drive Session 15.0 — Ready");
})();

// WANDERS — IMPORT WAKE LOCK 26.0

(() => {

  let wakeLock = null;
  let requesting = false;

  async function synchronize() {

    const stop =
      document.getElementById("wlStop");

    const importing =
      stop && !stop.disabled;

    if (!importing) {

      if (wakeLock) {
        await wakeLock.release().catch(() => {});
        wakeLock = null;
      }

      return;
    }

    if (
      wakeLock ||
      requesting ||
      document.visibilityState !== "visible" ||
      !navigator.wakeLock
    ) return;

    requesting = true;

    try {

      wakeLock =
        await navigator.wakeLock.request("screen");

      wakeLock.addEventListener("release", () => {
        wakeLock = null;
      });

    } catch (error) {

      console.warn(
        "Wanders Wake Lock:",
        error.message
      );

    } finally {

      requesting = false;

    }

  }

 document.addEventListener("DOMContentLoaded", () => {
  synchronize();
  document.getElementById("wlStop")?.addEventListener("click", synchronize);
});

document.addEventListener("visibilitychange", synchronize);

})();
