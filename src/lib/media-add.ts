/**
 * Dateien zum Stammbaum hinzufügen – ein Weg für Fotos an Personen, Belege
 * an Zitaten und Bilder in Geschichten: Auf dem Desktop wählt man Dateien,
 * Stemmly kopiert sie in den Ordner `medien`; bei einem Server-Baum werden
 * sie hochgeladen. Verknüpft wird beim Aufrufer.
 */
import type { GedcomNode } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { api, ApiError } from "./api";
import { i18n } from "./i18n.svelte";
import { invalidateMediaCache } from "./media";
import { mediaRulesActive, placeFiles } from "./media-order.svelte";
import { IS_DEMO, IS_DESKTOP, message } from "./platform";
import { desktop, errorText } from "./platform/desktop";

export interface AddMediaOptions {
  /** Auch PDF-Dokumente anbieten (sonst nur Bilder). */
  documents?: boolean;
  /** Person, Familie, Zitat oder Quelle, an die die Dateien kommen – für Ordner und Namen nach der Ablageregel. */
  at?: GedcomNode;
}

const WEB_IMAGES = "image/jpeg,image/png,image/gif,image/webp";

/** Dateiauswahl des Browsers; leeres Array bei Abbruch. */
function pickInBrowser(documents: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = documents ? `${WEB_IMAGES},application/pdf` : WEB_IMAGES;
    input.addEventListener("change", () => resolve([...(input.files ?? [])]), { once: true });
    input.addEventListener("cancel", () => resolve([]), { once: true });
    input.click();
  });
}

/**
 * Lässt Dateien wählen und legt sie ab; liefert die Pfade für `FILE`.
 * Meldet Fehler selbst. Was bis zu einem Fehler abgelegt wurde, kommt zurück,
 * damit es verknüpft werden kann.
 */
export async function addMediaFiles(o: AddMediaOptions = {}): Promise<string[]> {
  const documents = o.documents ?? false;
  const paths: string[] = [];
  if (app.treeId) {
    const treeId = app.treeId;
    try {
      for (const file of await pickInBrowser(documents)) paths.push((await api.uploadMedia(treeId, file)).relPath);
    } catch (e) {
      await message(e instanceof ApiError ? e.message : i18n.t.personEdit.uploadFailed);
    }
  } else if (IS_DESKTOP && app.localPath) {
    const target = app.localPath;
    try {
      const sources = await desktop.pickImages(documents);
      if (sources.length > 0 && mediaRulesActive()) {
        // Nach der Ablageregel: Ordner und Namen vorschlagen, der Nutzer kann sie ändern
        const chosen = await placeFiles(sources, o.at);
        for (const f of chosen ?? []) paths.push(await desktop.importMedia(target, f.source, f.target));
      } else {
        for (const source of sources) paths.push(await desktop.importMedia(target, source));
      }
    } catch (e) {
      await message(i18n.t.personEdit.importFailed(errorText(e)));
    }
  } else {
    await message(IS_DEMO ? i18n.t.demo.noPhotos : i18n.t.personEdit.photosNeedSavedTree);
  }
  if (paths.length > 0) invalidateMediaCache();
  return paths;
}
