/* WANDERS STUDIO · Respaldo en Drive
   Guarda en tu Drive una copia de lo que solo vive en este dispositivo:
   álbumes, favoritos y etiquetas de la Galería, y tu marca de agua.
   (La colección marina ya se guarda sola en Drive.)
   Carpeta: Wanders Studio / Respaldos / respaldo-AAAA-MM-DD.json */

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const KEYS = ["wanders-gallery-pro-v1", "wanders-watermark-v1", "wanders-hidden-folders-v1", "wanders-hide-shared-v1", "wanders-hidden-files-v1", "wanders-places-v1", "wanders-planner-v1", "wanders-ops-v1", "wanders-disk-moved-v1", "wanders-disk-uploaded-v1", "wanders-disk-fav-upload-v1"];
  const FOLDER_PATH = ["Wanders Studio", "Respaldos"];
  const LAST = "wanders-backup-last-v1";
  const SAFETY = "wanders-before-restore-v1";
  const DAY = 24 * 60 * 60 * 1000;

  let busy = false;

  function toast(message) {
    if (typeof window.wandersToast === "function") {
      window.wandersToast(message);
    }
  }

  function readLast() {
    try {
      return JSON.parse(localStorage.getItem(LAST)) || null;
    } catch (error) {
      return null;
    }
  }

  function snapshot() {
    const data = {};

    for (const key of KEYS) {
      const value = localStorage.getItem(key);

      if (value !== null) data[key] = value;
    }

    return data;
  }

  function hash(text) {
    let value = 0;

    for (let i = 0; i < text.length; i++) {
      value = (value * 31 + text.charCodeAt(i)) | 0;
    }

    return String(value);
  }

  function dayName(date) {
    const pad = number => String(number).padStart(2, "0");

    return "respaldo-" + date.getFullYear() + "-" +
      pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + ".json";
  }

  function when(time) {
    return new Date(time).toLocaleString("es-MX", {
      day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"
    });
  }

  function render() {
    const status = $("wbStatus");

    if (!status) return;

    const last = readLast();

    status.textContent = last
      ? "Último respaldo: " + when(last.at)
      : "Todavía no hay respaldo de este dispositivo.";
  }

  function setBusy(state, text) {
    busy = state;

    ["wbSave", "wbRestore"].forEach(id => {
      if ($(id)) $(id).disabled = state;
    });

    if (text && $("wbStatus")) $("wbStatus").textContent = text;
  }

  function drive() {
    const api = window.WandersDrive;

    if (!api || !api.connected()) {
      throw new Error("Primero conecta Google Drive en Galería.");
    }

    return api;
  }

  async function backupFolder(api, expected) {
    return api.path(FOLDER_PATH, expected);
  }

  async function save(silent) {
    if (busy) return;

    try {
      const api = drive();
      const expected = api.token();
      const data = snapshot();

      if (!Object.keys(data).length) {
        if (!silent) toast("Todavía no hay nada que respaldar.");
        return;
      }

      const signature = hash(JSON.stringify(data));
      const last = readLast();

      if (silent && last && last.hash === signature) {
        localStorage.setItem(
          LAST, JSON.stringify({...last, checked: Date.now()})
        );
        return;
      }

      setBusy(true, "Guardando respaldo en Drive…");

      const folderId = await backupFolder(api, expected);
      const name = dayName(new Date());

      const body = JSON.stringify({
        app: "wanders-studio",
        version: 1,
        createdAt: new Date().toISOString(),
        data
      });

      const existing = await api.findFile(name, folderId, expected);

      if (existing) {
        await api.replace(existing.id, body, "application/json", expected);
      } else {
        await api.upload(
          {name, parentId: folderId, mimeType: "application/json"},
          body,
          expected
        );
      }

      localStorage.setItem(
        LAST, JSON.stringify({at: Date.now(), hash: signature, name})
      );

      toast(silent ? "Respaldo guardado en Drive." : "✓ Respaldo guardado en Drive.");
    } catch (error) {
      if (!silent) {
        toast("No se pudo guardar el respaldo: " + error.message);
      }
    } finally {
      setBusy(false);
      render();
    }
  }

  async function restore() {
    if (busy) return;

    try {
      const api = drive();
      const expected = api.token();

      setBusy(true, "Buscando tu último respaldo…");

      const folderId = await backupFolder(api, expected);

      const files = await api.list(
        "trashed = false and '" + api.escapeQuery(folderId) +
        "' in parents and name contains 'respaldo-'",
        expected,
        "id,name,modifiedTime"
      );

      files.sort((a, b) => b.name.localeCompare(a.name));

      if (!files.length) {
        throw new Error("No encontré ningún respaldo en tu Drive.");
      }

      const backup = await api.readJSON(files[0].id, expected);

      if (
        !backup || backup.app !== "wanders-studio" ||
        !backup.data || typeof backup.data !== "object"
      ) {
        throw new Error("El archivo de respaldo no es válido.");
      }

      const label = backup.createdAt
        ? when(backup.createdAt)
        : files[0].name;

      if (!confirm(
        "¿Restaurar el respaldo del " + label + "?\n\n" +
        "Reemplaza los álbumes, favoritos, etiquetas, marca de agua y el Planeador " +
        "de este dispositivo. Antes se guarda una copia de lo actual."
      )) {
        return;
      }

      localStorage.setItem(SAFETY, JSON.stringify(snapshot()));

      for (const key of KEYS) {
        if (typeof backup.data[key] === "string") {
          localStorage.setItem(key, backup.data[key]);
        }
      }

      toast("✓ Respaldo restaurado. Reiniciando…");

      setTimeout(() => location.reload(), 1200);
    } catch (error) {
      toast("No se pudo restaurar: " + error.message);
    } finally {
      setBusy(false);
      render();
    }
  }

  // Cada día, si hay cambios, se guarda solo (con Drive conectado).
  function automatic() {
    const api = window.WandersDrive;

    if (!api || !api.connected() || busy) return;

    const last = readLast();

    if (last && Date.now() - (last.checked || last.at) < DAY) return;

    save(true);
  }

  function install() {
    const settings = $("settings");

    if (!settings || $("wbPanel")) return;

    const panel = document.createElement("section");

    panel.id = "wbPanel";

    panel.innerHTML = `
      <h3>Respaldo</h3>
      <p>Guarda en tu Drive tus álbumes, favoritos, etiquetas, marca de agua y el Planeador.
         Se guarda solo una vez al día cuando Drive está conectado.</p>
      <p id="wbStatus" role="status"></p>
      <div class="wbActions">
        <button type="button" id="wbSave">Guardar respaldo ahora</button>
        <button type="button" id="wbRestore">Restaurar último respaldo</button>
      </div>
      <small>Tu colección marina ya se guarda sola en Drive.</small>
    `;

    settings.appendChild(panel);

    $("wbSave").onclick = () => save(false);
    $("wbRestore").onclick = restore;

    const style = document.createElement("style");

    style.textContent = `
      #wbPanel {
        margin: 20px 0;
        padding: 18px;
        border: 1px solid #A4C3AD;
        border-radius: 18px;
        background: #F4F3EE;
        color: #183B40;
      }
      #wbPanel h3 { margin: 0 0 6px; }
      #wbPanel .wbActions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin: 12px 0;
      }
      #wbPanel button {
        background: #183B40;
        color: #F4F3EE;
        border: 0;
        border-radius: 12px;
        padding: 12px 16px;
        font-family: inherit;
        font-weight: 600;
        cursor: pointer;
      }
      #wbPanel #wbRestore {
        background: #A4C3AD;
        color: #183B40;
        border: 1px solid #648C76;
      }
      #wbPanel button:disabled { opacity: .5; cursor: wait; }
    `;

    document.head.appendChild(style);

    render();

    setTimeout(automatic, 8000);
    setInterval(automatic, 60000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install);
  } else {
    install();
  }
})();
