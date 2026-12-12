/**
 * Dateispeicher-Abstraktion für Medien. Aktuell Dateien auf der Platte unter
 * `MEDIA_DIR`; die schmale Schnittstelle (`putObject`/`getObject`/`deleteObject`)
 * lässt sich später auf S3 o. Ä. umstellen, ohne die Aufrufer anzufassen.
 *
 * Schlüssel (`storageKey`) werden ausschließlich serverseitig vergeben
 * (`<treeId>/<uuid>.<ext>`), enthalten also keine vom Nutzer kontrollierten
 * Pfadteile. Zur Sicherheit wird der Zielpfad dennoch gegen Ausbrüche aus
 * `MEDIA_DIR` geprüft.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

const ROOT = resolve(process.env.MEDIA_DIR ?? "./data/media");

function pathFor(key: string): string {
  const target = resolve(ROOT, key);
  if (target !== ROOT && !target.startsWith(ROOT + sep)) {
    throw new Error(`Ungültiger Storage-Schlüssel: ${key}`);
  }
  return target;
}

export async function putObject(key: string, data: Buffer): Promise<void> {
  const target = pathFor(key);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
}

export async function getObject(key: string): Promise<Buffer> {
  return readFile(pathFor(key));
}

export async function deleteObject(key: string): Promise<void> {
  await rm(pathFor(key), { force: true });
}
