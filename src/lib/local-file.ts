/**
 * Desktop: Öffnen lokaler GEDCOM-Dateien und Retten entfernter Fotos.
 */
import { allStories, isRemoteMedia, replaceImagesInNotes, storyImages, type GedcomNode } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { ask } from "./platform";
import { desktop, errorText, isNotFound } from "./platform/desktop";
import { addRecent, removeRecent } from "./platform/recent";
import { invalidateMediaCache } from "./media";
import { offerMovedMedia } from "./media-order.svelte";
import { i18n } from "./i18n.svelte";
import { isGedzipName, openGedzipDesktop } from "./gedzip";

/**
 * Öffnet eine Datei per Pfad. Fragt bei ungespeicherten Änderungen nach.
 * Eine GEDZIP-Datei (`.gdz`) wird als neuer Stammbaum übernommen.
 * Liefert einen Fehlertext oder null.
 */
export async function openLocalPath(path: string): Promise<string | null> {
  if (app.dirty && !(await ask(i18n.t.localFile.discardAsk))) {
    return null;
  }
  if (isGedzipName(path)) return openGedzipDesktop(path);
  try {
    const file = await desktop.openGedcom(path);
    app.loadLocal(file);
    addRecent(file.path, file.name);
    await offerMovedMedia();
    return null;
  } catch (e) {
    if (isNotFound(e)) removeRecent(path);
    return errorText(e);
  }
}

/** Öffnen-Dialog, dann laden. */
export async function pickAndOpen(): Promise<string | null> {
  const path = await desktop.pickGedcom();
  return path ? openLocalPath(path) : null;
}

/** Alle FILE-Knoten mit http(s)-URL, rekursiv über alle Datensätze. */
export function remoteFileNodes(nodes: GedcomNode[], out: GedcomNode[] = []): GedcomNode[] {
  for (const n of nodes) {
    if (n.tag === "FILE" && n.value && /^https?:\/\//.test(n.value)) out.push(n);
    remoteFileNodes(n.children, out);
  }
  return out;
}

export interface RescueResult {
  ok: number;
  failed: string[];
}

/**
 * Lädt entfernte Bild-URLs (z. B. MyHeritage-CDN mit ablaufenden Tokens) nach
 * `<ged-ordner>/medien/` und schreibt die FILE-Einträge auf relative Pfade
 * und die Bilder in Geschichten um — als eine rückgängig machbare Änderung; gespeichert wird wie üblich.
 */
export async function rescueRemoteMedia(onProgress?: (done: number, total: number) => void): Promise<RescueResult> {
  if (!app.model || !app.localPath) return { ok: 0, failed: [] };
  const inStories = allStories(app.model).flatMap((s) => storyImages(s.body)).filter(isRemoteMedia);
  const urls = [...new Set([...remoteFileNodes(app.model.file.records).map((n) => n.value!), ...inStories])];
  const mapped = new Map<string, string>();
  const failed: string[] = [];
  for (const [i, url] of urls.entries()) {
    try {
      mapped.set(url, await desktop.downloadMedia(app.localPath, url));
    } catch (e) {
      failed.push(`${url.slice(0, 70)}… (${errorText(e)})`);
    }
    onProgress?.(i + 1, urls.length);
  }
  if (mapped.size > 0) {
    app.commit((m) => {
      for (const node of remoteFileNodes(m.file.records)) {
        const rel = mapped.get(node.value!);
        if (rel) {
          node.value = rel;
          node.trail = undefined;
        }
      }
      replaceImagesInNotes(m.file.records, (p) => mapped.get(p));
    });
    invalidateMediaCache();
  }
  return { ok: mapped.size, failed };
}
