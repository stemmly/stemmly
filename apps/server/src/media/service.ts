/**
 * Medien-Persistenz: Datei im Storage ablegen und einen Datensatz in `media`
 * führen. `relPath` (GEDCOM-FILE-Wert) ist pro Baum eindeutig; beim Hochladen
 * wird bei Namenskollision ein Suffix angehängt, damit bestehende Verweise nie
 * überschrieben werden. Zugriffsprüfung (Baum-Mitgliedschaft) liegt beim
 * Aufrufer (Routen).
 */
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { sniffMedia } from "@stemmly/gedcom-core";
import { db } from "../db/index";
import { media, type Media } from "../db/schema";
import * as storage from "./storage";

/** Unterstützte Bild- und Dokumenttypen → Dateiendung. */
const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Ob der Inhalt zum angegebenen Typ passt (am Dateianfang erkannt). */
export function contentMatches(mime: string, bytes: Uint8Array): boolean {
  const ext = MIME_EXT[mime];
  return !!ext && sniffMedia(bytes) === ext;
}

export function extForMime(mime: string): string | undefined {
  return MIME_EXT[mime];
}

/**
 * Normalisiert einen relativen Medienpfad und wehrt Pfad-Traversal ab.
 * Liefert `null` bei leerem Pfad, `.`/`..`-Segmenten oder NUL-Bytes.
 */
export function safeRelPath(input: string): string | null {
  const parts = input.split(/[\\/]/).filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.some((s) => s === "." || s === ".." || s.includes("\0"))) return null;
  return parts.join("/");
}

export async function listMedia(treeId: string): Promise<Media[]> {
  return db.select().from(media).where(eq(media.treeId, treeId));
}

export async function getMedia(treeId: string, relPath: string): Promise<Media | undefined> {
  const [row] = await db
    .select()
    .from(media)
    .where(and(eq(media.treeId, treeId), eq(media.relPath, relPath)));
  return row;
}

/** Hängt vor der Endung ein `-n`-Suffix an, bis `relPath` im Baum frei ist. */
async function uniqueRelPath(treeId: string, desired: string): Promise<string> {
  const dot = desired.lastIndexOf(".");
  const base = dot > 0 ? desired.slice(0, dot) : desired;
  const ext = dot > 0 ? desired.slice(dot) : "";
  let candidate = desired;
  for (let i = 1; await getMedia(treeId, candidate); i++) {
    candidate = `${base}-${i}${ext}`;
  }
  return candidate;
}

export interface SaveOptions {
  /** Vorhandenen Verweis überschreiben statt eindeutig zu machen (Rescue-Job). */
  overwrite?: boolean;
}

/**
 * Speichert `data` für `treeId` unter (einem ggf. eindeutig gemachten)
 * `desiredRelPath`. `desiredRelPath` wird zuvor mit {@link safeRelPath} geprüft.
 */
export async function saveMedia(
  treeId: string,
  desiredRelPath: string,
  mime: string,
  data: Buffer,
  opts: SaveOptions = {},
): Promise<Media> {
  const clean = safeRelPath(desiredRelPath);
  if (!clean) throw new Error(`Ungültiger Medienpfad: ${desiredRelPath}`);
  const ext = extForMime(mime) ?? "bin";
  const storageKey = `${treeId}/${randomUUID()}.${ext}`;
  await storage.putObject(storageKey, data);

  if (opts.overwrite) {
    const existing = await getMedia(treeId, clean);
    if (existing) {
      const [updated] = await db
        .update(media)
        .set({ mime, size: data.length, storageKey })
        .where(eq(media.id, existing.id))
        .returning();
      // Alte Datei verwerfen (Best effort).
      await storage.deleteObject(existing.storageKey).catch(() => {});
      return updated;
    }
  }

  const relPath = opts.overwrite ? clean : await uniqueRelPath(treeId, clean);
  const [row] = await db
    .insert(media)
    .values({ treeId, relPath, mime, size: data.length, storageKey })
    .returning();
  return row;
}
