// ==========================================
// WANDERS STUDIO 3.0
// GALERÍA + DRIVE + CROP + VIDEO
// ==========================================

function filterGallery() {
  const q = document.getElementById("gallerySearch")
    .value.toLowerCase();

  const type = document.getElementById("galleryType").value;

  document.querySelectorAll("#mediaGallery > div")
    .forEach(card => {
      const name = card.querySelector("p")?.textContent || "";
      const video = name.startsWith("🎬");

      card.hidden =
        !name.toLowerCase().includes(q) ||
        (type === "image" && video) ||
        (type === "video" && !video);
    });
}

document.getElementById("gallerySearch")
  .addEventListener("input", filterGallery);

document.getElementById("galleryType")
  .addEventListener("change", filterGallery);

// GOOGLE DRIVE 3.0

connectDrive = function() {

  if (!window.google?.accounts?.oauth2) {
    alert("Google todavía está cargando.");
    return;
  }

  driveClient = google.accounts.oauth2.initTokenClient({

    client_id: DRIVE_CLIENT_ID,

    scope:
      "https://www.googleapis.com/auth/drive.readonly " +
      "https://www.googleapis.com/auth/drive.file",

    callback: async response => {

      if (response.error) {
        alert("No se pudo conectar Google Drive.");
        return;
      }

      driveToken = response.access_token;

      document.getElementById("driveStatus")
        .textContent = "Google Drive conectado ✓";

      await loadDriveGallery();
    }
  });

  driveClient.requestAccessToken({
    prompt: "consent"
  });
};

// GUARDAR FOTOGRAFÍAS EN DRIVE

async function savePhotoDrive() {

  if (!originalPixels) return;

  if (!driveToken) {
    alert("Conecta Google Drive desde Galería.");
    return;
  }

  try {

    showingOriginal = false;
    renderPhoto();

    const blob = await new Promise(resolve => {
      canvas.toBlob(resolve, "image/jpeg", 0.96);
    });

    if (!blob) {
      throw new Error("No se pudo generar la fotografía.");
    }

    const metadata = {
      name: originalName + "-wanders.jpg",
      mimeType: "image/jpeg"
    };

    const boundary = "wanders_" + Date.now();

    const body = new Blob([
      "--" + boundary + "\r\n",
      "Content-Type: application/json; charset=UTF-8\r\n\r\n",
      JSON.stringify(metadata),
      "\r\n--" + boundary + "\r\n",
      "Content-Type: image/jpeg\r\n\r\n",
      blob,
      "\r\n--" + boundary + "--"
    ]);

    const response = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + driveToken,
          "Content-Type":
            "multipart/related; boundary=" + boundary
        },
        body
      }
    );

    if (!response.ok) {
      throw new Error("HTTP " + response.status);
    }

    alert("✓ Fotografía guardada en Google Drive.");

  } catch (error) {

    alert("No se pudo guardar: " + error.message);
  }
}

// RECORTE MANUAL

let manualCropBackup = null;

const previousLoadImage = loadImageEditor;

loadImageEditor = function(img, filename) {
  manualCropBackup = null;
  previousLoadImage(img, filename);
};

const previousResetComposition = window.resetComposition;

window.resetComposition = function() {

  if (manualCropBackup) {

    originalPixels = manualCropBackup;

    canvas.width = originalPixels.width;
    canvas.height = originalPixels.height;

    manualCropBackup = null;
  }

  previousResetComposition();
};

function openManualCrop() {

  if (!originalPixels) return;

  showingOriginal = false;
  renderPhoto();

  const dialog = document.createElement("dialog");

  dialog.style.cssText = `
    width:min(94vw,950px);
    max-height:95vh;
    overflow:auto;
    background:#102d3d;
    color:white;
    border:1px solid #62dad5;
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
    border:2px solid #62dad5;
    box-shadow:0 0 0 2000px rgba(0,0,0,.55);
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

  ["nw","ne","sw","se"].forEach(corner => {

    const handle = document.createElement("span");

    handle.dataset.corner = corner;

    handle.style.cssText = `
      position:absolute;
      width:22px;
      height:22px;
      border-radius:50%;
      background:#62dad5;
      touch-action:none;
      cursor:crosshair;
    `;

    handle.style[corner.includes("n") ? "top" : "bottom"] = "-10px";
    handle.style[corner.includes("w") ? "left" : "right"] = "-10px";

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

    const dx = (event.clientX - drag.x) / bounds.width;
    const dy = (event.clientY - drag.y) / bounds.height;

    const r = drag.rect;

    const limit = (v,min,max) =>
      Math.max(min,Math.min(max,v));

    if (!drag.corner) {

      rect.x = limit(r.x + dx,0,1-r.w);
      rect.y = limit(r.y + dy,0,1-r.h);

    } else {

      let left = r.x;
      let top = r.y;
      let right = r.x + r.w;
      let bottom = r.y + r.h;

      if (drag.corner.includes("w")) {
        left = limit(left+dx,0,right-.05);
      } else {
        right = limit(right+dx,left+.05,1);
      }

      if (drag.corner.includes("n")) {
        top = limit(top+dy,0,bottom-.05);
      } else {
        bottom = limit(bottom+dy,top+.05,1);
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

    if (!manualCropBackup) {
      manualCropBackup = originalPixels;
    }

    const source = document.createElement("canvas");

    source.width = originalPixels.width;
    source.height = originalPixels.height;

    const sourceCtx = source.getContext("2d");

    sourceCtx.putImageData(originalPixels,0,0);

    const x = Math.floor(rect.x * source.width);
    const y = Math.floor(rect.y * source.height);

    const w = Math.max(1,Math.floor(rect.w * source.width));
    const h = Math.max(1,Math.floor(rect.h * source.height));

    originalPixels = sourceCtx.getImageData(x,y,w,h);

    canvas.width = w;
    canvas.height = h;

    showingOriginal = false;

    renderPhoto();

    dialog.close();
  };

  const cancel = document.createElement("button");

  cancel.textContent = "Cancelar";

  cancel.onclick = () => dialog.close();

  actions.append(apply,cancel);

  dialog.append(title,wrap,actions);

  dialog.onclose = () => dialog.remove();

  document.body.appendChild(dialog);

  dialog.showModal();
}

// ==========================================
// VIDEO STUDIO 3.0
// ==========================================

const videoSource = document.getElementById("videoSource");

const videoCanvas = document.getElementById("videoCanvas");

const videoCtx = videoCanvas.getContext("2d",{
  willReadFrequently:true
});

let videoURL = null;
let videoRecording = false;
let videoPreviewEnd = null;

function loadVideo(blob) {

  if (videoRecording) return;

  videoSource.pause();

  if (videoURL) {
    URL.revokeObjectURL(videoURL);
  }

  videoURL = URL.createObjectURL(blob);

  videoSource.src = videoURL;

  document.getElementById("videoWorkspace").hidden = false;

  openSection("video");
}

document.getElementById("videoInput")
  .addEventListener("change",event => {

    const file = event.target.files[0];

    if (file) loadVideo(file);
  });

videoSource.addEventListener("loadedmetadata",() => {

  document.getElementById("videoStart").value = 0;

  document.getElementById("videoEnd").value =
    videoSource.duration;
});

videoSource.addEventListener("loadeddata",drawVideo);

function drawVideo() {

  if (videoSource.readyState < 2) return;

  let sw = videoSource.videoWidth;
  let sh = videoSource.videoHeight;

  const vertical =
    document.getElementById("videoRatio").value === "vertical";

  if (vertical) {

    if (sw/sh > 9/16) {
      sw = sh * 9/16;
    } else {
      sh = sw * 16/9;
    }
  }

  const scale = Math.min(1,720/Math.max(sw,sh));

  const width = Math.max(2,Math.floor(sw*scale/2)*2);

  const height = Math.max(2,Math.floor(sh*scale/2)*2);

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
    (videoSource.videoWidth-sw)/2,
    (videoSource.videoHeight-sh)/2,
    sw,
    sh,
    0,
    0,
    videoCanvas.width,
    videoCanvas.height
  );

  const red = getValue("videoRed")/100;

  const sat = 1+getValue("videoSat")/100;

  if (!red && sat === 1) return;

  const image = videoCtx.getImageData(
    0,0,videoCanvas.width,videoCanvas.height
  );

  const data = image.data;

  for (let i=0;i<data.length;i+=4) {

    let r = data[i];
    let g = data[i+1];
    let b = data[i+2];

    r += Math.max(0,(g+b)/2-r)*red;

    const gray = .299*r+.587*g+.114*b;

    data[i] = gray+(r-gray)*sat;
    data[i+1] = gray+(g-gray)*sat;
    data[i+2] = gray+(b-gray)*sat;
  }

  videoCtx.putImageData(image,0,0);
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

videoSource.addEventListener("seeked",drawVideo);

["videoRed","videoSat","videoRatio"].forEach(id => {

  document.getElementById(id)
    .addEventListener("input",drawVideo);
});

function getClipBounds() {

  const start = getValue("videoStart");
  const end = getValue("videoEnd");

  if (
    !Number.isFinite(videoSource.duration) ||
    start < 0 ||
    end <= start ||
    end > videoSource.duration + .01
  ) {

    throw new Error("Revisa los tiempos de inicio y fin.");
  }

  return [start,Math.min(end,videoSource.duration)];
}

async function previewClip() {

  if (videoRecording) return;

  try {

    const [start,end] = getClipBounds();

    videoSource.currentTime = start;

    videoPreviewEnd = end;

    await videoSource.play();

  } catch(error) {

    alert(error.message);
  }
}

// EXPORTAR VIDEO

async function exportClip() {

  if (videoRecording) return;

  const status = document.getElementById("videoStatus");

  let stream;
  let recorder;

  try {

    const [start,end] = getClipBounds();

    if (
      !videoCanvas.captureStream ||
      !window.MediaRecorder
    ) {

      throw new Error("Este navegador no admite exportación.");
    }

    videoSource.pause();

    videoPreviewEnd = null;

    if (Math.abs(videoSource.currentTime-start)>.01) {

      await new Promise((resolve,reject) => {

        const timer = setTimeout(() => {
          reject(new Error("No se pudo posicionar el video."));
        },5000);

        videoSource.addEventListener("seeked",() => {

          clearTimeout(timer);
          resolve();

        },{once:true});

        videoSource.currentTime = start;
      });
    }

    drawVideo();

    stream = videoCanvas.captureStream(30);

    recorder = new MediaRecorder(stream);

    const chunks = [];

    recorder.ondataavailable = event => {

      if (event.data.size) {
        chunks.push(event.data);
      }
    };

    videoRecording = true;

    status.textContent = "Exportando video…";

    recorder.start();

    await videoSource.play();

    await new Promise(resolve => {

      const timer = setInterval(() => {

        if (
          videoSource.currentTime >= end ||
          videoSource.ended ||
          videoSource.paused
        ) {

          clearInterval(timer);

          resolve();
        }

      },50);
    });

    videoSource.pause();

    await new Promise(resolve => {

      recorder.onstop = resolve;

      recorder.stop();
    });

    const blob = new Blob(chunks,{
      type:recorder.mimeType
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = "wanders-clip." +
      (recorder.mimeType.includes("mp4") ? "mp4" : "webm");

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    },30000);

    status.textContent = "✓ Video exportado sin audio.";

  } catch(error) {

    status.textContent = error.message;

  } finally {

    videoSource.pause();

    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }

    stream?.getTracks().forEach(track => track.stop());

    videoRecording = false;
  }
}

// ABRIR VIDEOS DESDE GOOGLE DRIVE

async function openDriveVideo(fileId) {

  if (!driveToken) {
    alert("Conecta Google Drive primero.");
    return;
  }

  try {

    const response = await fetch(
      "https://www.googleapis.com/drive/v3/files/" +
      encodeURIComponent(fileId) +
      "?alt=media",
      {
        headers:{
          Authorization:"Bearer "+driveToken
        }
      }
    );

    if (!response.ok) {
      throw new Error("HTTP "+response.status);
    }

    loadVideo(await response.blob());

  } catch(error) {

    alert("No se pudo abrir el video: "+error.message);
  }
}

const previousLoadGallery = loadDriveGallery;

loadDriveGallery = async function() {

  await previousLoadGallery();

  document.querySelectorAll("#mediaGallery button")
    .forEach(button => {

      if (button.textContent !== "Ver video") return;

      const originalAction = button.onclick;

      const match = originalAction?.toString();

      // Se conserva el botón original de Drive.
    });

  filterGallery();
};

console.log("Wanders Studio 3.0 Ready 🌊");
