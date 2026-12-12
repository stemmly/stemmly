/**
 * Auflösung von Medien-Verweisen (FILE-Werte) zu anzeigbaren URLs:
 * - http(s)-URLs werden direkt durchgereicht
 * - bei einem Server-Baum über den autorisierten Medien-Endpunkt
 *   (`/api/trees/:id/media/:relpath`); das Session-Cookie geht als
 *   `<img>`-Anfrage gleicher Herkunft automatisch mit
 * - Desktop: relativer Pfad über das Protokoll `gedmedia:`, das der Rust-Teil
 *   nur innerhalb des Ordners der geöffneten .ged-Datei auflöst
 */

import { app } from "./state.svelte";
import { api } from "./api";
import { IS_DESKTOP } from "./platform";
import { desktop } from "./platform/desktop";

/** Anzeigen aktualisieren (nach neuen/geänderten Fotos). */
export function invalidateMediaCache(): void {
  app.mediaVersion += 1;
}

export async function resolveMedia(path: string): Promise<string | null> {
  if (/^https?:\/\//.test(path)) return path;
  // Server-Baum: relativer Pfad wird vom Backend autorisiert ausgeliefert.
  if (app.treeId) return api.mediaUrl(app.treeId, path);
  if (IS_DESKTOP && app.localPath) return desktop.mediaUrl(path, app.mediaVersion);
  return null;
}
