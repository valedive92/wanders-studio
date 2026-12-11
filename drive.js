/* WANDERS STUDIO · Google Drive
   Un solo lugar para hablar con Google Drive.
   Antes cada módulo tenía su propia copia de estas funciones.
   Usa la sesión de Drive que maneja app.js (driveToken y driveFetch). */

(() => {
  "use strict";

  const API = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const FOLDER = "application/vnd.google-apps.folder";
  const ROOT_NAME = "Wanders Studio";

  const FIELDS = "id,name,mimeType,size,modifiedTime,createdTime," +
    "imageMediaMetadata(time),thumbnailLink,appProperties," +
    "sha256Checksum,md5Checksum,parents";

  // --- Sesión ---------------------------------------------------------

  function token() {
    return typeof driveToken !== "undefined" ? driveToken : null;
  }

  function connected() {
    return Boolean(token());
  }

  // Si la sesión cambió (o venció) mientras trabajábamos, se detiene todo.
  function check(expected) {
    if (!expected || token() !== expected) {
      throw new Error("Conecta nuevamente Google Drive.");
    }
  }

  function escapeQuery(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'");
  }

  // --- Peticiones -----------------------------------------------------

  async function raw(url, options, expected) {
    if (expected) check(expected);

    const response = await driveFetch(url, options || {});

    if (expected) check(expected);

    return response;
  }

  async function request(url, options, expected) {
    const response = await raw(url, options, expected);

    if (response.status === 204) return null;

    const text = await response.text();

    return text ? JSON.parse(text) : null;
  }

  async function list(query, expected, fields) {
    const result = [];
    let next = "";

    do {
      const params = new URLSearchParams({
        q: query,
        pageSize: "1000",
        fields: "nextPageToken,files(" + (fields || FIELDS) + ")"
      });

      if (next) params.set("pageToken", next);

      const data = await request(API + "?" + params, {}, expected);

      result.push(...((data && data.files) || []));
      next = (data && data.nextPageToken) || "";
    } while (next);

    return result;
  }

  async function children(parentId, expected, fields) {
    return list(
      "trashed = false and '" + escapeQuery(parentId) + "' in parents",
      expected,
      fields
    );
  }

  async function subfolders(parentId, expected, fields) {
    return list(
      "trashed = false and mimeType = '" + FOLDER + "' and '" +
      escapeQuery(parentId) + "' in parents",
      expected,
      fields
    );
  }

  // --- Carpetas -------------------------------------------------------

  // Busca una carpeta por nombre y la crea si no existe.
  async function folder(name, parentId, expected) {
    const parent = parentId || "root";

    const found = await list(
      "trashed = false and mimeType = '" + FOLDER + "' and name = '" +
      escapeQuery(name) + "' and '" + escapeQuery(parent) + "' in parents",
      expected,
      "id,name"
    );

    if (found.length) return found[0].id;

    const created = await request(
      API + "?fields=id",
      {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          name,
          mimeType: FOLDER,
          parents: [parent]
        })
      },
      expected
    );

    return created.id;
  }

  // ["Wanders Studio", "Colección marina"] -> id de la última carpeta.
  async function path(parts, expected) {
    let parent = "root";

    for (const part of parts) {
      parent = await folder(part, parent, expected);
    }

    return parent;
  }

  async function findFile(name, parentId, expected) {
    const found = await list(
      "trashed = false and name = '" + escapeQuery(name) + "' and '" +
      escapeQuery(parentId) + "' in parents and mimeType != '" + FOLDER + "'",
      expected,
      "id,name,modifiedTime,size,appProperties"
    );

    return found[0] || null;
  }

  // --- Archivos -------------------------------------------------------

  // Crea un archivo nuevo con su contenido (texto o Blob).
  async function upload(meta, body, expected) {
    const boundary = "wanders" + Math.random().toString(36).slice(2);
    const type = meta.mimeType || "application/octet-stream";

    const metadata = {name: meta.name};

    if (meta.parentId) metadata.parents = [meta.parentId];
    if (meta.appProperties) metadata.appProperties = meta.appProperties;

    const content = body instanceof Blob
      ? body
      : new Blob([String(body)], {type});

    const payload = new Blob([
      "--" + boundary + "\r\n" +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      JSON.stringify(metadata) + "\r\n" +
      "--" + boundary + "\r\n" +
      "Content-Type: " + type + "\r\n\r\n",
      content,
      "\r\n--" + boundary + "--"
    ]);

    return request(
      UPLOAD + "?uploadType=multipart&fields=id,name,modifiedTime",
      {
        method: "POST",
        headers: {
          "Content-Type": "multipart/related; boundary=" + boundary
        },
        body: payload
      },
      expected
    );
  }

  // Reemplaza el contenido de un archivo que ya existe.
  async function replace(fileId, body, mimeType, expected) {
    const type = mimeType || "application/octet-stream";

    return request(
      UPLOAD + "/" + encodeURIComponent(fileId) +
      "?uploadType=media&fields=id,name,modifiedTime",
      {
        method: "PATCH",
        headers: {"Content-Type": type},
        body: body instanceof Blob ? body : String(body)
      },
      expected
    );
  }

  async function readJSON(fileId, expected) {
    const response = await raw(
      API + "/" + encodeURIComponent(fileId) + "?alt=media",
      {},
      expected
    );

    return JSON.parse(await response.text());
  }

  async function blob(fileId, expected) {
    const response = await raw(
      API + "/" + encodeURIComponent(fileId) + "?alt=media",
      {},
      expected
    );

    return response.blob();
  }

  // Manda el archivo a la papelera de Drive (se puede recuperar).
  async function trash(fileId, expected) {
    return request(
      API + "/" + encodeURIComponent(fileId) + "?fields=id",
      {
        method: "PATCH",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({trashed: true})
      },
      expected
    );
  }

  window.WandersDrive = {
    API,
    FOLDER,
    ROOT_NAME,
    FIELDS,
    token,
    connected,
    check,
    escapeQuery,
    raw,
    request,
    list,
    children,
    subfolders,
    folder,
    path,
    findFile,
    upload,
    replace,
    readJSON,
    blob,
    trash
  };
})();
