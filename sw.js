// Wanders Studio - Service Worker
// Estrategia: primero red (siempre la version mas nueva); si no hay
// conexion o tarda mucho, usa la copia guardada.

const CACHE = "wanders-v4";
const LIBS = "wanders-libs-v1"; // librerias externas (ffmpeg, Firebase, tipografia): se guardan para usar sin internet
const CORE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./logo-studio.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.allSettled(CORE.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE && k !== LIBS).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function networkWithTimeout(request, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);

    fetch(request).then(
      response => { clearTimeout(timer); resolve(response); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

// Reproducir videos de Drive sin descargarlos completos: el reproductor pide
// pedazos (Range) a una dirección propia y aquí se los pedimos a Drive.
// Así el iPhone no necesita guardar todo el video en memoria.
const STREAM = "/drive-stream/";
const activeStreams = new Set();

// La página puede pedir detener los videos que se están bajando (por ejemplo
// mientras la IA identifica) para que no le quiten internet.
self.addEventListener("message", event => {
  if (event.data && event.data.type === "stop-streams") {
    activeStreams.forEach(controller => controller.abort());
    activeStreams.clear();
  }
});

async function streamFromDrive(request, url) {
  const id = url.pathname.split(STREAM)[1];
  const token = url.searchParams.get("t");
  const size = Number(url.searchParams.get("s") || 0);
  const type = url.searchParams.get("m") || "video/mp4";

  if (!id || !token) return new Response("Falta información", {status: 400});

  const headers = new Headers({Authorization: "Bearer " + token});
  const range = request.headers.get("range");

  if (range) headers.set("Range", range);

  const controller = new AbortController();

  activeStreams.add(controller);

  let drive;

  try {
    drive = await fetch(
      "https://www.googleapis.com/drive/v3/files/" +
      encodeURIComponent(id) + "?alt=media",
      {headers, signal: controller.signal}
    );
  } catch (error) {
    return new Response("Sin conexión con Drive", {status: 502});
  }

  if (!drive.ok) return new Response("Drive no respondió", {status: drive.status});

  const out = new Headers();

  out.set("Content-Type", drive.headers.get("content-type") || type);
  out.set("Accept-Ranges", "bytes");

  let contentRange = drive.headers.get("content-range");
  let length = drive.headers.get("content-length");

  // Si Drive no deja ver el rango, lo calculamos con el tamaño conocido.
  const asked = /bytes=(\d*)-(\d*)/.exec(range || "");

  if (drive.status === 206 && !contentRange && asked && size) {
    const start = asked[1] === "" ? size - Number(asked[2]) : Number(asked[1]);
    const end = asked[1] !== "" && asked[2] !== ""
      ? Math.min(Number(asked[2]), size - 1)
      : size - 1;

    contentRange = "bytes " + start + "-" + end + "/" + size;
    length = String(end - start + 1);
  }

  if (contentRange) out.set("Content-Range", contentRange);
  if (length) out.set("Content-Length", length);

  return new Response(drive.body, {status: drive.status, headers: out});
}

self.addEventListener("fetch", event => {
  const request = event.request;

  const streamUrl = new URL(request.url);

  if (
    streamUrl.origin === self.location.origin &&
    streamUrl.pathname.includes(STREAM)
  ) {
    event.respondWith(streamFromDrive(request, streamUrl));
    return;
  }

  // Solo archivos propios de la app, y solo lecturas.
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);

  // Librerias externas con version fija: primero la copia guardada; si no hay, red y se guarda.
  if (/^(cdn\.jsdelivr\.net|www\.gstatic\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname)) {
    event.respondWith(
      caches.open(LIBS).then(cache =>
        cache.match(request).then(cached => {
          const load = () => fetch(request).then(response => {
            if (response && (response.ok || response.type === "opaque")) cache.put(request, response.clone());
            return response;
          });

          if (!cached) return load();

          // Solo las hojas de tipografia se refrescan en segundo plano.
          if (url.hostname === "fonts.googleapis.com") load().catch(() => {});

          return cached;
        })
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  const isImage = /\.(png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(url.pathname);

  if (isImage) {
    // Imagenes: primero la copia guardada (carga rapida).
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;

        return fetch(request).then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(c => c.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // Codigo, paginas y estilos: primero la red.
  event.respondWith(
    networkWithTimeout(request, 5000)
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(c => c.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then(cached => {
          if (cached) return cached;
          if (request.mode === "navigate") return caches.match("./index.html");
          return Response.error();
        })
      )
  );
});
