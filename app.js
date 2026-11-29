// WANDERS STUDIO V1.1
// Underwater Photo Engine + Google Drive

let originalImage = null;
let originalPixels = null;
let showingOriginal = false;
let originalName = "ocean";
let renderFrame = null;

const canvas = document.getElementById("photoCanvas");
const ctx = canvas.getContext("2d", {
  willReadFrequently: true
});

const controls = [
  "brightness",
  "contrast",
  "saturation",
  "red",
  "warmth"
];

// NAVEGACIÓN

function openSection(section) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const target = document.getElementById(section);

  if (target) {
    target.classList.add("active");
    window.scrollTo(0, 0);
  }
}

// IMPORTAR FOTOGRAFÍA

document.getElementById("photoInput")
.addEventListener("change", async function(event) {

  const file = event.target.files[0];

  if (!file) return;

  const url = URL.createObjectURL(file);
  const img = new Image();

  img.onload = function() {
    try {
      loadImageEditor(img, file.name);
    } finally {
      URL.revokeObjectURL(url);
      event.target.value = "";
    }
  };

  img.onerror = function() {
    URL.revokeObjectURL(url);
    event.target.value = "";
    alert("Formato no compatible. Prueba con JPG o PNG.");
  };

  img.src = url;
});

function loadImageEditor(img, filename) {

  originalImage = img;
  originalName = filename.replace(/\.[^.]+$/, "");

  const maxSize = 4000;

  const scale = Math.min(
    1,
    maxSize / Math.max(img.width, img.height)
  );

  canvas.width = Math.max(
    1, Math.round(img.width * scale)
  );

  canvas.height = Math.max(
    1, Math.round(img.height * scale)
  );

  ctx.drawImage(
    img,
    0,
    0,
    canvas.width,
    canvas.height
  );

  originalPixels = ctx.getImageData(
    0,
    0,
    canvas.width,
    canvas.height
  );

  document.getElementById(
    "editorWorkspace"
  ).hidden = false;

  resetEditor();
  openSection("editor");
}

// AJUSTES

function getValue(id) {
  return Number(document.getElementById(id).value);
}

function setAdjustments(values) {

  controls.forEach((id, index) => {
    document.getElementById(id).value = values[index];
  });

  showingOriginal = false;
  scheduleRender();
}

function clamp(value) {
  return Math.max(0, Math.min(255, value));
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

// MOTOR DE EDICIÓN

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

  const factor =
    (259 * (contrast + 255)) /
    (255 * (259 - contrast));

  const edited = new ImageData(
    new Uint8ClampedArray(originalPixels.data),
    originalPixels.width,
    originalPixels.height
  );

  const data = edited.data;

  for (let i = 0; i < data.length; i += 4) {

    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    const missingRed = Math.max(
      0,
      (g + b) / 2 - r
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

    data[i] = clamp(r);
    data[i + 1] = clamp(g);
    data[i + 2] = clamp(b);
  }

  ctx.putImageData(edited, 0, 0);
}

// OCEAN PRESETS

const presets = {

  natural: [5, 10, 12, 55, 8],

  shark: [-5, 28, -18, 30, -5],

  deep: [-8, 30, 18, 15, -12],

  macro: [8, 24, 28, 45, 10],

  tropical: [10, 15, 35, 65, 12],

  vale: [4, 25, 20, 60, 5]

};

function applyPreset(name) {

  if (!originalPixels) return;

  if (presets[name]) {
    setAdjustments(presets[name]);
  }
}

// MAGIC AUTO EDIT

function autoEdit() {

  if (!originalPixels) return;

  const data = originalPixels.data;

  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 64) {

    if (data[i + 3] < 128) continue;

    red += data[i];
    green += data[i + 1];
    blue += data[i + 2];

    count++;
  }

  if (!count) return;

  red /= count;
  green /= count;
  blue /= count;

  const average =
    (red + green + blue) / 3;

  const missingRed = Math.max(
    0,
    (green + blue) / 2 - red
  );

  const recovery = Math.min(
    90,
    missingRed * 1.3
  );

  const brightness = Math.max(
    -15,
    Math.min(25, (115 - average) / 3)
  );

  const warmth = Math.max(
    -10,
    Math.min(20, (blue - red) / 5)
  );

  setAdjustments([
    brightness,
    14,
    15,
    recovery,
    warmth
  ]);
}

// ANTES Y DESPUÉS

function toggleOriginal() {

  if (!originalPixels) return;

  showingOriginal = !showingOriginal;
  renderPhoto();
}

// RESTABLECER

function resetEditor() {
  setAdjustments([0, 0, 0, 0, 0]);
}

// EXPORTAR FOTOGRAFÍA

function exportPhoto() {

  if (!originalPixels) return;

  showingOriginal = false;
  renderPhoto();

  canvas.toBlob(function(blob) {

    if (!blob) {
      alert("No se pudo exportar la imagen.");
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = originalName + "-wanders.jpg";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 30000);

  }, "image/jpeg", 0.96);
}

// ACTIVAR CONTROLES

controls.forEach(id => {

  document.getElementById(id)
  .addEventListener("input", function() {

    showingOriginal = false;
    scheduleRender();

  });

});

// GOOGLE DRIVE

const DRIVE_CLIENT_ID =
  "540745541619-lchsoip891k6mp8qs5pc1g8hua331quq.apps.googleusercontent.com";

let driveToken = null;
let driveClient = null;
let drivePhotoBusy = false;
let closeDrivePreview = null;

function connectDrive() {

  if (!window.google?.accounts?.oauth2) {
    alert("Google todavía está cargando. Intenta nuevamente.");
    return;
  }

  driveClient = google.accounts.oauth2.initTokenClient({

    client_id: DRIVE_CLIENT_ID,

    scope: "https://www.googleapis.com/auth/drive.readonly",

    callback: async (response) => {

      if (response.error) {
        alert("No se pudo conectar Google Drive.");
        return;
      }

      driveToken = response.access_token;

      document.getElementById("driveStatus").textContent =
        "Google Drive conectado";

      await loadDriveGallery();
    }
  });

  driveClient.requestAccessToken({
    prompt: "consent"
  });
}

// BIBLIOTECA

async function loadDriveGallery() {

  if (!driveToken) return;

  const gallery = document.getElementById("mediaGallery");

  gallery.textContent = "Cargando biblioteca...";

  try {

    let files = [];
    let pageToken = "";
    const token = driveToken;

    do {

      const params = new URLSearchParams({

        q: "trashed = false and (mimeType contains 'image/' or mimeType contains 'video/')",

        fields: "nextPageToken,files(id,name,mimeType,thumbnailLink,webViewLink)",

        pageSize: "100",

        orderBy: "createdTime desc"

      });

      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const response = await fetch(

        "https://www.googleapis.com/drive/v3/files?" + params,

        {
          headers: {
            Authorization: "Bearer " + token
          }
        }

      );

      if (!response.ok) {
        throw new Error("Error " + response.status);
      }

      const data = await response.json();

      files.push(...(data.files || []));

      pageToken = data.nextPageToken || "";

    } while (pageToken);

    if (driveToken !== token) return;

    gallery.replaceChildren();

    let photos = 0;
    let videos = 0;

    files.forEach(file => {

      const isPhoto = file.mimeType.startsWith("image/");

      if (isPhoto) photos++;
      else videos++;

      const card = document.createElement("div");

      card.style.cssText =
        "padding:12px;border-radius:16px;background:#102d3d;overflow:hidden;";

      if (file.thumbnailLink) {

        const img = document.createElement("img");

        img.src = file.thumbnailLink;
        img.loading = "lazy";
        img.alt = file.name;

        img.style.cssText =
          "width:100%;height:180px;object-fit:cover;border-radius:12px;";

        if (isPhoto) {
          img.style.cursor = "pointer";
          img.onclick = () => openDrivePhoto(file, false);
        }

        card.appendChild(img);
      }

      const name = document.createElement("p");

      name.textContent =
        (isPhoto ? "📷 " : "🎬 ") + file.name;

      name.style.overflowWrap = "anywhere";

      card.appendChild(name);

      const actions = document.createElement("div");

      actions.style.cssText =
        "display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;";

      if (isPhoto) {

        const viewButton = document.createElement("button");

        viewButton.textContent = "Ver foto";

        viewButton.onclick = () =>
          openDrivePhoto(file, false);

        const editButton = document.createElement("button");

        editButton.textContent = "✦ Editar foto";
        editButton.className = "primary";

        editButton.onclick = () =>
          openDrivePhoto(file, true);

        actions.appendChild(viewButton);
        actions.appendChild(editButton);

      } else {

        const videoButton = document.createElement("button");

        videoButton.textContent = "Ver video";

        videoButton.onclick = () => {

          window.open(
            "https://drive.google.com/open?id=" +
            encodeURIComponent(file.id),
            "_blank",
            "noopener"
          );

        };

        actions.appendChild(videoButton);
      }

      card.appendChild(actions);
      gallery.appendChild(card);

    });

    document.getElementById("photoCount").textContent = photos;

    document.getElementById("videoCount").textContent = videos;

    if (!files.length) {

      gallery.textContent =
        "Todavía no hay fotos o videos en Drive.";

    }

    openSection("library");

  } catch (error) {

    gallery.textContent =
      "No se pudo cargar la biblioteca. Intenta reconectar Google Drive.";

  }
}

// ABRIR FOTOGRAFÍAS DESDE DRIVE

async function openDrivePhoto(file, edit) {

  if (drivePhotoBusy) return;

  if (!driveToken) {

    alert("Conecta Google Drive primero.");

    return;
  }

  drivePhotoBusy = true;

  const token = driveToken;

  let url = null;

  try {

    const response = await fetch(

      "https://www.googleapis.com/drive/v3/files/" +
      encodeURIComponent(file.id) +
      "?alt=media",

      {
        headers: {
          Authorization: "Bearer " + token
        }
      }

    );

    if (!response.ok) {

      throw new Error("HTTP " + response.status);

    }

    const blob = await response.blob();

    if (driveToken !== token) return;

    url = URL.createObjectURL(blob);

    const img = new Image();

    await new Promise((resolve, reject) => {

      img.onload = resolve;

      img.onerror = () =>
        reject(new Error("Formato no compatible"));

      img.src = url;

    });

    if (driveToken !== token) return;

    if (edit) {

      loadImageEditor(img, file.name);

    } else {

      if (closeDrivePreview) {
        closeDrivePreview();
      }

      const dialog = document.createElement("dialog");

      dialog.style.cssText =
        "width:min(92vw,900px);max-height:90vh;background:#102d3d;color:white;border:1px solid #427386;border-radius:20px;padding:20px;overflow:auto;";

      const title = document.createElement("h3");

      title.textContent = file.name;

      img.style.cssText =
        "display:block;width:100%;max-height:65vh;object-fit:contain;margin-bottom:16px;border-radius:12px;";

      const buttons = document.createElement("div");

      buttons.style.cssText =
        "display:flex;gap:12px;justify-content:center;flex-wrap:wrap;";

      const editButton = document.createElement("button");

      editButton.textContent = "✦ Editar en Magic Edit";

      editButton.className = "primary";

      const closeButton = document.createElement("button");

      closeButton.textContent = "Cerrar";

      const previewUrl = url;

      const closePreview = () => dialog.close();

      closeButton.onclick = closePreview;

      editButton.onclick = () => {

        try {

          loadImageEditor(img, file.name);

          dialog.close();

        } catch (error) {

          alert("No se pudo abrir la fotografía en el editor.");

        }

      };

      dialog.addEventListener("close", () => {

        URL.revokeObjectURL(previewUrl);

        dialog.remove();

        if (closeDrivePreview === closePreview) {

          closeDrivePreview = null;

        }

      }, {once: true});

      buttons.appendChild(editButton);
      buttons.appendChild(closeButton);

      dialog.appendChild(title);
      dialog.appendChild(img);
      dialog.appendChild(buttons);

      document.body.appendChild(dialog);

      dialog.showModal();

      closeDrivePreview = closePreview;

      url = null;
    }

  } catch (error) {

    alert(
      "No se pudo abrir la fotografía. Intenta reconectar Google Drive. " +
      error.message
    );

  } finally {

    if (url) {
      URL.revokeObjectURL(url);
    }

    drivePhotoBusy = false;
  }
}

// DESCONECTAR GOOGLE DRIVE

function disconnectDrive() {

  if (closeDrivePreview) {
    closeDrivePreview();
  }

  if (driveToken) {

    google.accounts.oauth2.revoke(
      driveToken,
      () => {}
    );

  }

  driveToken = null;

  document.getElementById("driveStatus").textContent =
    "Google Drive desconectado";

  document.getElementById("mediaGallery").replaceChildren();

  document.getElementById("photoCount").textContent = "0";

  document.getElementById("videoCount").textContent = "0";
}

// PANEL CLOUD STORAGE

const cloudPanel =
  document.querySelector("#cloud .empty-state");

cloudPanel.innerHTML = `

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

document.querySelector("#library .empty-state")?.remove();

console.log("Wanders Studio V1.1 — Ready 🌊");



// ==========================================
// WANDERS STUDIO - MAGIC EDIT 2.0
// Primera actualización de color natural
// ==========================================

function autoEdit() {
    if (!originalPixels) return;

    const pixels = originalPixels.data;

    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;

    for (let i = 0; i < pixels.length; i += 64) {
        r += pixels[i];
        g += pixels[i + 1];
        b += pixels[i + 2];
        count++;
    }

    if (!count) return;

    r /= count;
    g /= count;
    b /= count;

    const missingRed = Math.max(
        0, (g + b) / 2 - r
    );

    const intensity = 0.35;

    const recovery = Math.min(
        24, missingRed * 0.65
    );

    const warmth = Math.max(
        -4, Math.min(6, (b - g) * 0.12)
    );

    setAdjustments([
        3 * intensity,
        12 * intensity,
        6 * intensity,
        recovery * intensity,
        warmth * intensity
    ]);
}

function applyPreset(name) {

    const presets = {
        natural: [2, 6, 3, 8, 1],
        shark: [-2, 12, -5, 5, 0],
        deep: [-3, 12, 5, 4, -2],
        macro: [3, 12, 8, 10, 2],
        tropical: [4, 8, 12, 12, 2],
        vale: [2, 14, 6, 10, 1]
    };

    if (presets[name]) {
        setAdjustments(presets[name]);
    }
}

console.log("Magic Edit 2.0 - Natural Color Ready");



// ==========================================
// WANDERS STUDIO - MAGIC EDIT PRO 2.1
// ==========================================

const proControls = [
    "tint", "ambiance", "shadows",
    "highlights", "structure",
    "sharpness", "dehaze"
];

const baseRenderPhoto = renderPhoto;
const baseResetEditor = resetEditor;
const baseApplyPreset = applyPreset;

renderPhoto = function () {

    baseRenderPhoto();

    if (!originalPixels || showingOriginal) return;

    const tint = getValue("tint") * 0.45;
    const ambiance = getValue("ambiance") / 100;
    const shadows = getValue("shadows") / 100;
    const highlights = getValue("highlights") / 100;
    const structure = getValue("structure") / 100;
    const sharpness = getValue("sharpness") / 100;
    const dehaze = getValue("dehaze") / 100;

    if (!tint && !ambiance && !shadows &&
        !highlights && !structure &&
        !sharpness && !dehaze) return;

    const w = canvas.width;
    const h = canvas.height;

    const image = ctx.getImageData(0, 0, w, h);
    const d = image.data;

    const limit = v => Math.max(0, Math.min(255, v));

    for (let i = 0; i < d.length; i += 4) {

        let r = d[i];
        let g = d[i + 1];
        let b = d[i + 2];

        // Matiz verde / magenta
        r += tint * 0.5;
        g -= tint;
        b += tint * 0.5;

        const lum = (
            r * 0.299 +
            g * 0.587 +
            b * 0.114
        );

        const l = limit(lum) / 255;

        // Sombras y altas luces
        const shadowBoost =
            shadows * 65 * Math.pow(1 - l, 2);

        const highlightBoost =
            highlights * 65 * Math.pow(l, 2);

        // Ambiente
        const ambientBoost =
            ambiance * 45 * Math.sin(Math.PI * l);

        const adjustment =
            shadowBoost + highlightBoost + ambientBoost;

        r += adjustment;
        g += adjustment;
        b += adjustment;

        // Reduccion aproximada de neblina
        const hazeFactor = 1 + dehaze * 0.25;

        r = (r - 128) * hazeFactor + 128;
        g = (g - 128) * hazeFactor + 128;
        b = (b - 128) * hazeFactor + 128;

        d[i] = limit(r);
        d[i + 1] = limit(g);
        d[i + 2] = limit(b);
    }

    // Estructura y nitidez local
    if (structure > 0 || sharpness > 0) {

        const source = new Uint8ClampedArray(d);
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
                        source[p - 4] +
                        source[p + 4] +
                        source[p - stride] +
                        source[p + stride]
                    ) / 4;

                    const far = (
                        source[p - step] +
                        source[p + step] +
                        source[p - vertical] +
                        source[p + vertical]
                    ) / 4;

                    const weight = [0.299, 0.587, 0.114][c];

                    detail += weight * (
                        (source[p] - near) * sharpness * 0.8 +
                        (source[p] - far) * structure * 0.65
                    );
                }

                detail = Math.max(-35, Math.min(35, detail));

                for (let c = 0; c < 3; c++) {
                    d[i + c] = limit(source[i + c] + detail);
                }
            }
        }
    }

    ctx.putImageData(image, 0, 0);
};

// Restablecer herramientas profesionales

function clearProAdjustments() {
    proControls.forEach(id => {
        document.getElementById(id).value = 0;
    });
}

resetEditor = function () {
    clearProAdjustments();
    document.getElementById("autoIntensity").value = 35;
    baseResetEditor();
    updateProValues();
};

applyPreset = function (name) {
    clearProAdjustments();
    baseApplyPreset(name);
    updateProValues();
};

// Auto Edit adaptativo

autoEdit = function () {

    if (!originalPixels) return;

    const d = originalPixels.data;

    let r = 0, g = 0, b = 0, n = 0;

    for (let i = 0; i < d.length; i += 64) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
    }

    if (!n) return;

    r /= n;
    g /= n;
    b /= n;

    const s = getValue("autoIntensity") / 100;

    const missingRed = Math.max(0, (g + b) / 2 - r);

    clearProAdjustments();

    setAdjustments([
        Math.round(3 * s),
        Math.round(12 * s),
        Math.round(6 * s),
        Math.round(Math.min(24, missingRed * 0.65) * s),
        Math.round(Math.max(-4, Math.min(6, (b - g) * 0.12)) * s)
    ]);

    const automatic = {
        tint: Math.max(0, Math.min(10, (g - b) * 0.15)),
        ambiance: 8,
        shadows: 10,
        highlights: -8,
        structure: 8,
        sharpness: 6,
        dehaze: 8
    };

    Object.keys(automatic).forEach(id => {
        document.getElementById(id).value =
            Math.round(automatic[id] * s);
    });

    showingOriginal = false;
    scheduleRender();
    updateProValues();
};

// Valores numericos de los controles

const allProSliders = document.querySelectorAll(
    "#editorWorkspace input[type='range']"
);

allProSliders.forEach(input => {

    const value = document.createElement("span");

    value.id = input.id + "Value";
    value.style.cssText =
        "float:right;color:#46d9cc;font-weight:600;";

    input.parentElement.insertBefore(value, input);

    input.addEventListener("input", () => {

        if (input.id === "autoIntensity") {
            autoEdit();
        } else if (proControls.includes(input.id)) {
            showingOriginal = false;
            scheduleRender();
        }

        updateProValues();
    });
});

function updateProValues() {

    allProSliders.forEach(input => {

        const value = document.getElementById(
            input.id + "Value"
        );

        if (value) {
            value.textContent = input.value +
                (input.id === "autoIntensity" ? "%" : "");
        }
    });
}

updateProValues();

console.log("Wanders Studio - Magic Edit Pro 2.1 Ready");
// OCEAN COMPARE 2.2

(() => {

  const originalCanvas =
    document.getElementById("originalCanvas");

  const slider =
    document.getElementById("compareSlider");

  const divider =
    document.getElementById("compareDivider");

  if (!originalCanvas || !slider || !divider) return;

  const originalCtx = originalCanvas.getContext("2d");

  let lastOriginal = null;

  function updateCompare() {

    const value = Number(slider.value);

    originalCanvas.style.clipPath =
      `inset(0 ${100 - value}% 0 0)`;

    divider.style.left = `${value}%`;

  }

  function syncOriginal() {

    if (!originalPixels) return;

    if (lastOriginal !== originalPixels) {

      originalCanvas.width = originalPixels.width;
      originalCanvas.height = originalPixels.height;

      originalCtx.putImageData(originalPixels, 0, 0);

      lastOriginal = originalPixels;

      slider.value = 50;

      updateCompare();

    }

  }

  slider.addEventListener("input", updateCompare);

  const previousRender = renderPhoto;

  renderPhoto = function (...args) {

    previousRender.apply(this, args);

    syncOriginal();

  };

  updateCompare();

  console.log("Ocean Compare 2.2 Ready");

})();
// WANDERS STUDIO 2.3 - COMPOSITION

(() => {

  let source = null;
  let lastComposition = null;
  let rotation = 0;
  let flipX = 1;
  let flipY = 1;
  let angle = 0;
  let ratio = null;

  const straighten =
    document.getElementById("straighten");
function resetState() {
    rotation = 0;
    flipX = 1;
    flipY = 1;
    angle = 0;
    ratio = null;

    if (straighten) {
        straighten.value = "0";
    }
}

    if (straighten) {
        straighten.value = 0;

        const label = straighten.closest("label");

        if (label) {
            const output = label.querySelector(
                "output, .range-value, .slider-value"
            );

            if (output) output.textContent = "0";
        }
    }
}

  function prepareSource() {

    if (!originalPixels) return false;

    if (lastComposition !== originalPixels) {

      source = document.createElement("canvas");

      source.width = originalPixels.width;
      source.height = originalPixels.height;

      source.getContext("2d")
        .putImageData(originalPixels, 0, 0);

      lastComposition = originalPixels;

      resetState();
    }

    return true;
  }

  function applyComposition() {

    if (!source) return;

    const radians =
      (rotation + angle) * Math.PI / 180;

    const sideways =
      Math.abs(rotation % 180) === 90;

    let w = sideways
      ? source.height : source.width;

    let h = sideways
      ? source.width : source.height;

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

    originalPixels = c.getImageData(0, 0, w, h);

    lastComposition = originalPixels;

    canvas.width = w;
    canvas.height = h;

    showingOriginal = false;

    renderPhoto();
  }

  window.rotatePhoto = function(degrees) {

    if (!prepareSource()) return;

    rotation = (rotation + degrees) % 360;

    applyComposition();
  };

  window.flipPhoto = function(direction) {

    if (!prepareSource()) return;

    if (direction === "horizontal") {
      flipX *= -1;
    } else {
      flipY *= -1;
    }

    applyComposition();
  };

  window.cropPhoto = function(format) {

    if (!prepareSource()) return;

    if (format === "original") {

      ratio = null;

    } else {

      const parts = format.split(":").map(Number);

      ratio = parts[0] / parts[1];
    }

    applyComposition();
  };

  window.toggleGrid = function() {

    document.querySelector(".ocean-compare")
      ?.classList.toggle("show-grid");
  };

window.resetComposition = function() {

    if (!prepareSource()) return;

    resetState();

    if (straighten) {
        straighten.dispatchEvent(
            new Event("input", { bubbles: true })
        );
    }

    applyComposition();
};

  if (straighten) {

    straighten.addEventListener("input", () => {

      const value = Number(straighten.value);

      if (!prepareSource()) return;

      angle = value;

      straighten.value = value;

      applyComposition();
    });
  }

  console.log("Composition 2.3 Ready");

})();
