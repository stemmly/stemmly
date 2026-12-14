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
