
// WANDERS STUDIO
// Underwater Photo Engine V1.0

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

  originalName = file.name.replace(/\.[^.]+$/, "");

  const url = URL.createObjectURL(file);
  const img = new Image();

  img.onload = function() {

    originalImage = img;

    const maxSize = 4000;

    const scale = Math.min(
      1,
      maxSize / Math.max(img.width, img.height)
    );

    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);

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

    URL.revokeObjectURL(url);

    event.target.value = "";
  };

  img.onerror = function() {
    URL.revokeObjectURL(url);
    alert("Formato no compatible. Prueba con JPG o PNG.");
  };

  img.src = url;
});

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

    // Recuperación de rojos
    const missingRed = Math.max(
      0,
      (g + b) / 2 - r
    );

    r += missingRed * redRecovery * 1.15;

    // Temperatura
    r += warmth;
    b -= warmth * 0.7;

    // Contraste
    r = factor * (r - 128) + 128;
    g = factor * (g - 128) + 128;
    b = factor * (b - 128) + 128;

    // Exposición
    r += brightness;
    g += brightness;
    b += brightness;

    // Saturación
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

// FILTROS EXCLUSIVOS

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

  // Muestreo de colores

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

// EXPORTAR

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

    link.download =
      originalName + "-wanders.jpg";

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

console.log("Wanders Studio V1.0 — Ready");

// GOOGLE DRIVE — WANDERS STUDIO

const DRIVE_CLIENT_ID =
  "540745541619-lchsoip891k6mp8qs5pc1g8hua331quq.apps.googleusercontent.com";

let driveToken = null;
let driveClient = null;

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

async function loadDriveGallery() {
  if (!driveToken) return;

  const gallery = document.getElementById("mediaGallery");
  gallery.textContent = "Cargando biblioteca...";

  try {
    let files = [];
    let pageToken = "";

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
            Authorization: "Bearer " + driveToken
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

    gallery.replaceChildren();

    let photos = 0;
    let videos = 0;

    files.forEach(file => {
      const isPhoto = file.mimeType.startsWith("image/");

      if (isPhoto) photos++;
      else videos++;

      const card = document.createElement("div");

      card.style.cssText =
        "padding:10px;border-radius:14px;background:#102d3d;overflow:hidden;";

      if (file.thumbnailLink) {
        const img = document.createElement("img");
        img.src = file.thumbnailLink;
        img.loading = "lazy";
        img.alt = file.name;
        img.style.cssText =
          "width:100%;height:140px;object-fit:cover;border-radius:10px;";
        card.appendChild(img);
      }

      const name = document.createElement("p");
      name.textContent = (isPhoto ? "📷 " : "🎬 ") + file.name;
      name.style.overflowWrap = "anywhere";
      card.appendChild(name);

      const button = document.createElement("button");
      button.textContent = "Ver archivo";

      button.onclick = () => {
        window.open(
          "https://drive.google.com/open?id=" +
          encodeURIComponent(file.id),
          "_blank",
          "noopener"
        );
      };

      card.appendChild(button);
      gallery.appendChild(card);
    });

    document.getElementById("photoCount").textContent = photos;
    document.getElementById("videoCount").textContent = videos;

    if (!files.length) {
      gallery.textContent = "Todavía no hay fotos o videos en Drive.";
    }

    openSection("library");

  } catch (error) {
    gallery.textContent =
      "No se pudo cargar la biblioteca. Intenta reconectar Google Drive.";
  }
}

function disconnectDrive() {
  if (driveToken) {
    google.accounts.oauth2.revoke(driveToken, () => {});
  }

  driveToken = null;

  document.getElementById("driveStatus").textContent =
    "Google Drive desconectado";

  document.getElementById("mediaGallery").replaceChildren();
  document.getElementById("photoCount").textContent = "0";
  document.getElementById("videoCount").textContent = "0";
}

const cloudPanel = document.querySelector("#cloud .empty-state");

cloudPanel.innerHTML = `
  <p id="driveStatus">Google Drive no conectado</p>
  <button class="primary" onclick="connectDrive()">
    Conectar Google Drive
  </button>
  <button onclick="disconnectDrive()">
    Desconectar
  </button>
`;

document.querySelector("#library .empty-state").remove();
