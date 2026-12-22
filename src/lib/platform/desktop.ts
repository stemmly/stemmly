/**
 * Dünne Hülle um die Rust-Befehle der Desktop-App (apps/desktop/src-tauri)
 * und die Tauri-Plugins. Nur im Desktop-Build aufrufen (`IS_DESKTOP`); im
 * Web-Build ersetzt Vite dieses Modul durch `desktop.web.ts`.
 */
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { ask, message, open, save } from "@tauri-apps/plugin-dialog";
import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import {
  decodeGedcomBytes,
  ENCODING_LABELS_DE,
  gedcom7Label,
  importGedcom7,
  importGrampsBytes,
  importGrampsXml,
  IMAGE_EXTENSIONS,
  MEDIA_EXTENSIONS,
  isGedcom7,
  isGrampsXml,
  isGzip,
  type MediaMove,
} from "@stemmly/gedcom-core";
import { isCmdError, type LocalFile, type PendingUpdate, type UpdateMode } from "./types";
import { i18n } from "../i18n.svelte";
import { prefs } from "../prefs.svelte";

export { errorCause, errorText, isCmdError, isNotFound, type CmdError, type LocalFile, type PendingUpdate, type UpdateMode } from "./types";
export { archiveNow, backupDate, type ArchiveRequest, type BackupEntry, type SaveResult } from "./types";
import { archiveNow, type ArchiveRequest, type BackupEntry, type SaveResult } from "./types";

/**
 * Text aus den Rohbytes einer Stammbaum-Datei: Gramps (gepackt oder XML),
 * GEDCOM 7 und andere Kodierungen werden wie beim Öffnen umgewandelt.
 */
async function textFromBytes(raw: Uint8Array): Promise<{ text: string; convertedFrom?: string }> {
  if (isGzip(raw)) return { text: (await importGrampsBytes(raw)).gedcom, convertedFrom: "Gramps XML" };
  const decoded = decodeGedcomBytes(raw);
  if (isGrampsXml(decoded.text)) return { text: importGrampsXml(decoded.text).gedcom, convertedFrom: "Gramps XML" };
  if (isGedcom7(decoded.text)) {
    const r = importGedcom7(decoded.text);
    return { text: r.gedcom, convertedFrom: gedcom7Label(r.version) };
  }
  return { text: decoded.text, convertedFrom: decoded.converted ? ENCODING_LABELS_DE[decoded.encoding] : undefined };
}

/** Ordner der geöffneten .ged-Datei: Startordner für Speichern-/Öffnen-Dialoge. */
let defaultDir: string | undefined;

/** Vorgeschlagener Pfad im Ordner der geöffneten Datei (sonst nur der Name). */
function inDefaultDir(name: string): string {
  if (!defaultDir) return name;
  const sep = defaultDir.includes("\\") && !defaultDir.includes("/") ? "\\" : "/";
  return `${defaultDir}${sep}${name}`;
}

export const desktop = {
  // --- Dialoge ---
  ask: (text: string) =>
    ask(text, { title: "Stemmly", kind: "warning", okLabel: i18n.t.common.yes, cancelLabel: i18n.t.common.no }),
  message: (text: string) => message(text, { title: "Stemmly", okLabel: i18n.t.common.ok }),

  /** Merkt sich den Ordner der geöffneten Datei für spätere Dialoge. */
  setDefaultDirFromFile: (filePath: string) => {
    const i = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
    defaultDir = i > 0 ? filePath.slice(0, i) : undefined;
  },

  /** Öffnen-Dialog für eine GEDCOM-Datei; null bei Abbruch. */
  pickGedcom: async (): Promise<string | null> => {
    const p = await open({
      title: i18n.t.desktopDialogs.openGedcom,
      defaultPath: defaultDir,
      multiple: false,
      directory: false,
      filters: [
        { name: i18n.t.desktopDialogs.filterGedcomOrGramps, extensions: ["ged", "GED", "gdz", "GDZ", "gramps"] },
        { name: i18n.t.desktopDialogs.filterGedcom, extensions: ["ged", "GED"] },
        { name: i18n.t.desktopDialogs.filterGedzip, extensions: ["gdz", "GDZ"] },
        { name: "Gramps XML", extensions: ["gramps"] },
      ],
    });
    return typeof p === "string" ? p : null;
  },

  /** Öffnen-Dialog für Bilder, mit `documents` auch PDF (Mehrfachauswahl); leeres Array bei Abbruch. */
  pickImages: async (documents = false): Promise<string[]> => {
    const p = await open({
      title: documents ? i18n.t.desktopDialogs.pickMedia : i18n.t.desktopDialogs.pickImages,
      defaultPath: defaultDir,
      multiple: true,
      directory: false,
      filters: [
        documents
          ? { name: i18n.t.desktopDialogs.filterMedia, extensions: [...MEDIA_EXTENSIONS] }
          : { name: i18n.t.desktopDialogs.filterImages, extensions: [...IMAGE_EXTENSIONS] },
      ],
    });
    if (!p) return [];
    return Array.isArray(p) ? p : [p];
  },

  /** Ordner wählen (z. B. zum Suchen fehlender Fotos); null bei Abbruch. */
  pickFolder: async (title: string): Promise<string | null> => {
    const p = await open({ title, defaultPath: defaultDir, multiple: false, directory: true });
    return typeof p === "string" ? p : null;
  },

  // --- Dateien (Rust-Befehle) ---
  /**
   * Öffnet eine GEDCOM-Datei. Nicht-UTF-8-Dateien (ANSEL, ANSI, UTF-16 …)
   * werden als Rohbytes geholt und umgewandelt (`convertedFrom` gesetzt).
   */
  openGedcom: async (path: string): Promise<LocalFile> => {
    let file: LocalFile | null = null;
    try {
      file = await invoke<LocalFile>("open_gedcom", { path });
      // Unkomprimiertes Gramps XML → GEDCOM
      if (isGrampsXml(file.text)) return { ...file, text: importGrampsXml(file.text).gedcom, convertedFrom: "Gramps XML" };
      // GEDCOM 7 → 5.5.1 (Speicherformat); das Original bleibt unverändert
      if (isGedcom7(file.text)) {
        const r = importGedcom7(file.text);
        return { ...file, text: r.gedcom, convertedFrom: gedcom7Label(r.version) };
      }
      // UTF-16 ohne BOM ist formal gültiges UTF-8 (Nullbytes)
      if (!file.text.slice(0, 8).includes("\0")) return file;
    } catch (e) {
      if (!isCmdError(e) || e.kind !== "encoding") throw e;
    }
    const raw = new Uint8Array(await invoke<ArrayBuffer>("read_gedcom_raw", { path }));
    const stamp = file?.stamp ?? (await invoke<string | null>("file_stamp", { path })) ?? "";
    const name = path.split(/[\\/]/).pop() ?? path;
    if (isGzip(raw)) {
      return { path, name, text: (await importGrampsBytes(raw)).gedcom, stamp, convertedFrom: "Gramps XML" };
    }
    const decoded = decodeGedcomBytes(raw);
    return {
      path,
      name,
      text: decoded.text,
      stamp,
      convertedFrom: decoded.converted ? ENCODING_LABELS_DE[decoded.encoding] : undefined,
    };
  },

  /** Legt die mitgelieferte Beispiel-Familie im App-Datenordner ab (einmalig); liefert den Pfad. */
  installSample: () => invoke<string>("install_sample"),

  /** Öffnet eine Internetadresse im Browser des Systems. */
  openUrl: (url: string) => openUrl(url),
  /** Öffnet die Adresse eines eigenen Suchziels; einen neuen Rechner bestätigt der Nutzer im Systemdialog (`confirm`: Fragetext). */
  openCustomUrl: (url: string, confirm: string) => invoke<void>("open_custom_url", { url, confirm }),

  /** Speichern-Dialog für einen neuen Stammbaum; null bei Abbruch. */
  pickNewGedcom: async (suggestedName: string): Promise<string | null> => {
    const p = await save({
      title: i18n.t.desktopDialogs.saveNewTree,
      defaultPath: inDefaultDir(suggestedName),
      filters: [{ name: i18n.t.desktopDialogs.filterGedcom, extensions: ["ged"] }],
    });
    if (!p) return null;
    return /\.ged$/i.test(p) ? p : `${p}.ged`;
  },

  /** Speichern-Dialog für eine GEDCOM-Datei; null bei Abbruch. */
  pickSaveGedcom: async (suggestedName: string): Promise<string | null> => {
    const p = await save({
      title: i18n.t.desktopDialogs.saveAsUtf8,
      defaultPath: inDefaultDir(suggestedName),
      filters: [{ name: i18n.t.desktopDialogs.filterGedcom, extensions: ["ged"] }],
    });
    return p ?? null;
  },

  /**
   * Schreibt die Datei atomar. `expectedStamp` = Stand beim Öffnen/letzten
   * Speichern (null = ohne Prüfung überschreiben); vorher sichert das Archiv
   * den Stand auf der Platte nach `Stemmly-Backups/` (siehe `ArchiveRequest`).
   */
  saveGedcom: (path: string, text: string, expectedStamp: string | null, archive: ArchiveRequest = {}) =>
    invoke<SaveResult>("save_gedcom", {
      path,
      text,
      expectedStamp,
      archive: {
        mode: archive.mode ?? (prefs.value.autoBackup ? "auto" : "off"),
        force: archive.force ?? false,
        keep: archive.keep ?? false,
        now: archiveNow(),
      },
    }),

  // --- Sicherungsarchiv (Stemmly-Backups/ neben der Datei) ---

  /** Kopien einer Datei, die neueste zuerst. */
  listBackups: (path: string) => invoke<BackupEntry[]>("list_backups", { path }),
  /** Inhalt einer Kopie als Text (umgewandelt wie beim Öffnen). */
  readBackup: async (path: string, name: string) =>
    textFromBytes(new Uint8Array(await invoke<ArrayBuffer>("read_backup", { path, name }))),
  /** Stellt eine Kopie wieder her (aktueller Stand wird vorher geschützt gesichert); liefert den neuen Fingerabdruck. */
  restoreBackup: (path: string, name: string) => invoke<string>("restore_backup", { path, name, now: archiveNow() }),
  /** Löscht alle Kopien einer Datei; liefert ihre Zahl. */
  deleteBackups: (path: string) => invoke<number>("delete_backups", { path }),
  /** Archivordner einer Datei. */
  backupDir: (path: string) => invoke<string>("backup_dir", { path }),

  /** Aktueller Fingerabdruck der Datei auf der Platte (null = nicht vorhanden). */
  fileStamp: (path: string) => invoke<string | null>("file_stamp", { path }),

  /** Kopiert ein Foto oder Dokument nach `<ged-ordner>/medien/`, mit `target` genau dorthin; liefert den relativen Pfad. */
  importMedia: (gedPath: string, source: string, target?: string) => invoke<string>("import_media", { gedPath, source, target: target ?? null }),
  // „Medien sortieren…“ in drei Schritten (siehe media_move.rs): kopieren → Stammbaum speichern → alte Dateien entfernen
  mediaCopy: (gedPath: string, moves: MediaMove[], undo: boolean) => invoke<void>("media_copy", { gedPath, moves, undo }),
  mediaDiscard: (gedPath: string, moves: MediaMove[]) => invoke<void>("media_discard", { gedPath, moves }),
  mediaFinish: (gedPath: string, moves: MediaMove[], time: string, undo: boolean) =>
    invoke<{ left: string[] }>("media_finish", { gedPath, moves, time, undo }),
  /** Protokoll der Umbenennungen, weitere Stammbäume im Ordner, Länge des Ordnerpfads. */
  mediaFolderInfo: (gedPath: string) => invoke<{ log: string | null; trees: string[]; base: number }>("media_folder_info", { gedPath }),
  /** Öffnet eine Datei des Stammbaums (relativer FILE-Wert) im Standardprogramm. */
  openMedia: (rel: string) => invoke<void>("open_media", { rel }),
  /** Fotos prüfen: Zustand je Verweis (`ok`/`outside`/`missing`) und Bilder im Ordner `medien`. */
  scanMedia: (gedPath: string, refs: string[]) =>
    invoke<{ status: ("ok" | "outside" | "missing")[]; files: string[] }>("scan_media", { gedPath, refs }),
  /** Sucht Bilder mit diesen Dateinamen in einem Ordner; Name (klein) → Pfad. */
  findMediaFiles: (dir: string, names: string[]) => invoke<Record<string, string>>("find_media_files", { dir, names }),

  /** Lädt eine entfernte Bild-URL nach `<ged-ordner>/medien/`; liefert den relativen Pfad. */
  downloadMedia: (gedPath: string, url: string) => invoke<string>("download_media", { gedPath, url }),

  // --- Austausch in der Familie (.stemmly) ---

  /** Öffnen-Dialog für ein Änderungspaket; null bei Abbruch. */
  pickPackage: async (): Promise<string | null> => {
    const p = await open({
      title: i18n.t.desktopDialogs.openPackage,
      defaultPath: defaultDir,
      multiple: false,
      directory: false,
      filters: [{ name: i18n.t.desktopDialogs.filterPackage, extensions: ["stemmly"] }],
    });
    return typeof p === "string" ? p : null;
  },

  /** Rohbytes eines Änderungspakets. */
  readPackage: async (path: string): Promise<Uint8Array> => new Uint8Array(await invoke<ArrayBuffer>("read_package", { path })),

  /** Rohbytes einer GEDZIP-Datei (`.gdz`; gleicher Befehl und gleiche Grenzen wie bei Paketen). */
  readArchive: async (path: string): Promise<Uint8Array> => new Uint8Array(await invoke<ArrayBuffer>("read_package", { path })),

  /** Speichern-Dialog + Schreiben eines Änderungspakets; liefert den Pfad oder null bei Abbruch. */
  savePackage: async (suggestedName: string, bytes: Uint8Array): Promise<string | null> => {
    const chosen = await save({
      title: i18n.t.desktopDialogs.savePackage,
      defaultPath: inDefaultDir(suggestedName),
      filters: [{ name: i18n.t.desktopDialogs.filterPackage, extensions: ["stemmly"] }],
    });
    if (!chosen) return null;
    const path = /\.stemmly$/i.test(chosen) ? chosen : `${chosen}.stemmly`;
    await invoke("write_binary_file", bytes, { headers: { "x-path": encodeURIComponent(path) } });
    return path;
  },

  /** Speichert ein Bild aus einem Paket nach `<ged-ordner>/medien/`; liefert den relativen Pfad. */
  // --- KI mit eigenem Schlüssel (Plan 6C); die Schlüssel bleiben im Rust-Teil ---
  /** Ist für den Anbieter ein Schlüssel hinterlegt? Beim eigenen Dienst auch dessen Adresse. */
  aiKeyStatus: (provider: string) => invoke<{ stored: boolean; url: string | null }>("ai_key_status", { provider }),
  /** Speichert den Schlüssel; beim eigenen Dienst mit Adresse, die ein Systemdialog bestätigen lässt (`confirm`: Fragetext). */
  aiKeySet: (provider: string, key: string, url?: string, confirm?: string) => invoke<void>("ai_key_set", { provider, key, url, confirm }),
  aiKeyDelete: (provider: string) => invoke<void>("ai_key_delete", { provider }),
  /** Anfrage an den KI-Anbieter über den Rust-Teil (setzt den Schlüssel ein, nur dessen Adresse). */
  aiFetch: (provider: string, url: string, method: string, headers: [string, string][], body: Uint8Array) =>
    invoke<{ status: number; headers: [string, string][]; body: string }>("ai_fetch", body, {
      headers: { "x-provider": provider, "x-url": encodeURIComponent(url), "x-method": method, "x-headers": encodeURIComponent(JSON.stringify(headers)) },
    }),

  /** Liest ein Foto des geöffneten Stammbaums als Bytes (relativer FILE-Wert). */
  readMedia: async (relPath: string): Promise<Uint8Array> => new Uint8Array(await invoke<ArrayBuffer>("read_media", { rel: relPath })),

  importMediaBytes: (gedPath: string, name: string, bytes: Uint8Array) =>
    invoke<string>("import_media_bytes", bytes, {
      headers: { "x-ged-path": encodeURIComponent(gedPath), "x-name": encodeURIComponent(name) },
    }),

  /** Zeigt eine Datei im Dateimanager des Systems. */
  revealInFolder: (path: string) => revealItemInDir(path),

  /** Speichern-Dialog + Schreiben einer Textdatei (z. B. SVG-Export). */
  saveTextFile: async (suggestedName: string, text: string): Promise<boolean> => {
    const ext = suggestedName.split(".").pop() ?? "txt";
    const path = await save({
      title: i18n.t.desktopDialogs.saveAs,
      defaultPath: inDefaultDir(suggestedName),
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (!path) return false;
    await invoke("write_text_file", { path, text });
    return true;
  },

  /**
   * Speichern-Dialog + Schreiben einer Binärdatei (z. B. PDF). Die Bytes gehen
   * als roher IPC-Body an Rust, der Zielpfad als Header.
   */
  saveBinaryFile: async (suggestedName: string, bytes: Uint8Array, filterName: string): Promise<boolean> => {
    const ext = suggestedName.split(".").pop() ?? "bin";
    const path = await save({
      title: i18n.t.desktopDialogs.saveAs,
      defaultPath: inDefaultDir(suggestedName),
      filters: [{ name: filterName, extensions: [ext] }],
    });
    if (!path) return false;
    await invoke("write_binary_file", bytes, { headers: { "x-path": encodeURIComponent(path) } });
    return true;
  },

  /** Baum-Einstellungen aus `<datei>.ged.stemmly.json` bzw. der früheren
   *  `<datei>.ged.stammbaum.json` (null = keine vorhanden). */
  readSettings: (gedPath: string) => invoke<string | null>("read_settings", { gedPath }),

  /** Schreibt die Baum-Einstellungen atomar neben die .ged-Datei. */
  writeSettings: (gedPath: string, text: string) => invoke<void>("write_settings", { gedPath, text }),

  /** Beim Start übergebene Datei (Kommandozeile bzw. Dateizuordnung). */
  startupFile: () => invoke<string | null>("startup_file"),

  /**
   * URL eines relativen Medienpfads über das eigene Protokoll `gedmedia:`.
   * Der Rust-Teil löst ihn nur innerhalb des Ordners der geöffneten Datei auf.
   */
  mediaUrl: (relPath: string, version: number): string =>
    `${convertFileSrc(relPath, "gedmedia")}?v=${version}`,

  // --- Fenster & Ereignisse ---
  setTitle: (title: string) => getCurrentWindow().setTitle(title),

  /** Schließen abfangen: `allow()` false → Fenster bleibt offen. */
  onCloseRequested: (allow: () => Promise<boolean>) =>
    getCurrentWindow().onCloseRequested(async (event) => {
      if (!(await allow())) event.preventDefault();
    }),

  /** Datei-Drag&Drop (Tauri liefert echte Pfade statt File-Objekten). */
  onDragDrop: (handler: (e: { type: "enter" | "over" | "drop" | "leave"; paths: string[] }) => void) =>
    getCurrentWebview().onDragDropEvent((event) => {
      const p = event.payload;
      handler({ type: p.type, paths: "paths" in p ? p.paths : [] });
    }),

  /** macOS: Datei per Finder/Dock geöffnet, während die App schon läuft. */
  onOpenFile: (handler: (path: string) => void) => listen<string>("open-file", (e) => handler(e.payload)),

  // --- Zugang für KI-Programme (MCP, Plan 6B) ---
  mcpStart: (token: string) => invoke<number>("mcp_start", { token }),
  mcpStop: () => invoke<void>("mcp_stop"),
  mcpRespond: (id: number, body: string) => invoke<void>("mcp_respond", { id, body }),
  /** Legt die Brücke für andere MCP-Programme in den App-Daten ab; liefert den Pfad. */
  mcpInstallBridge: (script: string) => invoke<string>("mcp_install_bridge", { script }),
  onMcpRequest: (handler: (req: { id: number; body: string }) => void) =>
    listen<{ id: number; body: string }>("mcp-request", (e) => handler(e.payload)),

  // --- Updates ---
  /** Wie diese Installation an neue Versionen kommt (siehe `update.rs`). */
  updateMode: () => invoke<UpdateMode>("update_mode"),

  /**
   * Fragt nach einer neueren Version (signierte Liste der GitHub-Releases);
   * null = die App ist aktuell.
   */
  checkUpdate: async (): Promise<PendingUpdate | null> => {
    const update = await check({ timeout: 20_000 });
    if (!update) return null;
    return {
      version: update.version,
      download: async (onProgress) => {
        let total: number | null = null;
        let loaded = 0;
        await update.download((event) => {
          if (event.event === "Started") total = event.data.contentLength ?? null;
          else if (event.event === "Progress") loaded += event.data.chunkLength;
          onProgress(total ? Math.min(1, loaded / total) : null);
        });
      },
      install: () => update.install(),
      close: () => update.close().catch(() => undefined),
    };
  },

  /** Beendet die App und startet sie neu (nach einem Update). */
  relaunch: () => relaunch(),
};
