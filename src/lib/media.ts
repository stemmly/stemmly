/**
 * Auflösung von Medien-Verweisen (FILE-Werte) zu anzeigbaren URLs:
 * - http(s)-URLs werden direkt durchgereicht – nicht in der Online-Demo: Sie
 *   lädt nichts von fremden Servern (Datenschutzerklärung der Homepage)
 * - bei einem Server-Baum über den autorisierten Medien-Endpunkt
 *   (`/api/trees/:id/media/:relpath`); das Session-Cookie geht als
 *   `<img>`-Anfrage gleicher Herkunft automatisch mit
 * - Desktop: relativer Pfad über das Protokoll `gedmedia:`, das der Rust-Teil
 *   nur innerhalb des Ordners der geöffneten .ged-Datei auflöst
 * - Online-Demo: relativer Pfad neben der Seite (Fotos der Beispiel-Familie)
 */

import { app } from "./state.svelte";
import { api } from "./api";
import { IS_DEMO, IS_DESKTOP } from "./platform";
import { demo } from "./demo.svelte";
import { desktop } from "./platform/desktop";
import { i18n } from "./i18n.svelte";

/** Anzeigen aktualisieren (nach neuen/geänderten Fotos). */
export function invalidateMediaCache(): void {
  app.mediaVersion += 1;
}

export async function resolveMedia(path: string): Promise<string | null> {
  if (/^https?:\/\//.test(path)) return IS_DEMO ? null : path;
  // Server-Baum: relativer Pfad wird vom Backend autorisiert ausgeliefert.
  if (app.treeId) return api.mediaUrl(app.treeId, path);
  if (IS_DESKTOP && app.localPath) return desktop.mediaUrl(path, app.mediaVersion);
  // Online-Demo: Fotos der Beispiel-Familie liegen neben der Seite
  if (IS_DEMO) return demo.mediaUrl(path);
  return null;
}

/**
 * Bytes eines Fotos (FILE-Wert), etwa zum Zuschneiden, für PDFs und Pakete;
 * null, wenn es fehlt. Desktop: über den Befehl `read_media` – ein `fetch` auf
 * `gedmedia:` lassen CSP und CORS der WebViews nicht zu. Server-Baum und
 * Online-Demo: `fetch` auf die eigene Adresse (Anmelde-Cookie geht mit).
 */
export async function readMediaBytes(path: string): Promise<Uint8Array | null> {
  try {
    if (IS_DESKTOP && app.localPath && !/^https?:\/\//.test(path)) return await desktop.readMedia(path);
    const url = await resolveMedia(path);
    if (!url) return null;
    const res = await fetch(url);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/**
 * Öffnet eine Datei außerhalb von Stemmly (PDF, großes Bild): auf dem Desktop
 * im Standardprogramm, im Browser in einem neuen Tab. Wirft bei Fehlern.
 */
export async function openMedia(path: string): Promise<void> {
  const remote = /^https?:\/\//.test(path);
  if (IS_DESKTOP && remote) return desktop.openCustomUrl(path, i18n.t.mediaViewer.openRemoteAsk);
  if (IS_DESKTOP && app.localPath && !app.treeId) return desktop.openMedia(path);
  const url = await resolveMedia(path);
  if (url) window.open(url, "_blank", "noopener");
}
