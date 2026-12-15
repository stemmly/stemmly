/**
 * GEDZIP (`.gdz`) übernehmen: Stammbaum und Fotos in einer Datei
 * (PLAN-ERWEITERUNGEN 2). Eine GEDZIP-Datei lässt sich nicht an Ort und
 * Stelle bearbeiten; sie wird wie beim Umzug in einen neuen Stammbaum
 * übernommen — auf dem Desktop eine neue `.ged` mit Ordner `medien`, mit dem
 * Server ein neuer Baum mit hochgeladenen Fotos. Die GEDZIP-Datei selbst
 * bleibt unverändert.
 */
import { GedzipError, gedzipTreeName, readGedzip, replaceFilePaths, type GedzipImport } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { api } from "./api";
import { i18n } from "./i18n.svelte";
import { desktop, errorText } from "./platform/desktop";
import { addRecent } from "./platform/recent";

/** Endung einer GEDZIP-Datei? */
export const isGedzipName = (name: string) => /\.gdz$/i.test(name);

/** Lesbarer Fehlertext. */
export function gedzipErrorText(e: unknown): string {
  if (e instanceof GedzipError) return i18n.t.localFile.gedzipErrors[e.code];
  return errorText(e);
}

/** Inhaltstyp eines Bildes nach seiner Endung (für den Server). */
function imageType(name: string): string {
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();
  const types: Record<string, string> = { png: "image/png", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff" };
  return types[ext] ?? "image/jpeg";
}

/**
 * Legt die Bilder ab (je Archiveintrag einmal) und liefert die neuen Pfade
 * je `FILE`-Wert sowie die Zahl der Bilder, die nicht abgelegt werden konnten.
 */
async function storeAll(r: GedzipImport, store: (name: string, bytes: Uint8Array) => Promise<string>) {
  const mapping = new Map<string, string>();
  const byEntry = new Map<string, string>();
  let failed = 0;
  for (const m of r.media) {
    let rel = byEntry.get(m.entry);
    if (!rel) {
      try {
        rel = await store(m.entry.split("/").pop() ?? m.entry, m.bytes);
        byEntry.set(m.entry, rel);
      } catch {
        failed += 1;
        continue;
      }
    }
    mapping.set(m.path, rel);
  }
  return { mapping, photos: byEntry.size, failed };
}

const notice = (r: GedzipImport, tree: string, photos: number, failed: number) =>
  i18n.t.localFile.gedzipDone(tree, photos, r.skipped.length + failed, r.convertedFrom);

/**
 * Desktop: übernimmt eine GEDZIP-Datei als neuen Stammbaum (Speichern-Dialog
 * für die neue `.ged`, Fotos nach `medien/` daneben) und öffnet ihn.
 * Liefert einen Fehlertext oder null (auch bei Abbruch).
 */
export async function openGedzipDesktop(path: string): Promise<string | null> {
  let r: GedzipImport;
  try {
    r = readGedzip(await desktop.readArchive(path));
  } catch (e) {
    return gedzipErrorText(e);
  }
  const name = path.split(/[\\/]/).pop() ?? path;
  const target = await desktop.pickNewGedcom(`${gedzipTreeName(name) || i18n.t.dialogsCommon.defaultFileBase}.ged`);
  if (!target) return null;
  const { mapping, photos, failed } = await storeAll(r, (file, bytes) => desktop.importMediaBytes(target, file, bytes));
  try {
    await desktop.saveGedcom(target, replaceFilePaths(r.gedcom, mapping), null, true);
    const file = await desktop.openGedcom(target);
    app.loadLocal(file);
    addRecent(file.path, file.name);
    app.notice = notice(r, file.name, photos, failed);
    return null;
  } catch (e) {
    return errorText(e);
  }
}

/**
 * Server: legt aus einer GEDZIP-Datei einen neuen Baum an, lädt die Fotos
 * hoch und trägt ihre Pfade ein. Liefert die Kennung des neuen Baums und den
 * Hinweistext; wirft bei Fehlern mit lesbarem Text.
 */
export async function createTreeFromGedzip(file: File): Promise<{ id: string; notice: string }> {
  let r: GedzipImport;
  try {
    r = readGedzip(new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    throw new Error(gedzipErrorText(e));
  }
  const name = gedzipTreeName(file.name) || i18n.t.app.untitledTree;
  const { tree } = await api.createTree(name, r.gedcom);
  const { mapping, photos, failed } = await storeAll(r, async (entry, bytes) =>
    (await api.uploadMedia(tree.id, new File([bytes as BlobPart], entry, { type: imageType(entry) }))).relPath,
  );
  if (mapping.size > 0) await api.putTree(tree.id, { gedcomText: replaceFilePaths(r.gedcom, mapping), version: tree.version });
  return { id: tree.id, notice: notice(r, name, photos, failed) };
}
