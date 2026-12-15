/**
 * GEDZIP lesen (PLAN-ERWEITERUNGEN 2): eine ZIP-Datei (`.gdz`) mit dem
 * Stammbaum als `gedcom.ged` in der Wurzel und den Medien daneben. Ein
 * `FILE`-Verweis mit relativem Pfad meint die Datei dieses Namens im Archiv.
 * Beschrieben in „The FamilySearch GEDCOM Specification“ 7.0, Abschnitt
 * „GEDZIP“; gelesen wird auch eine `gedcom.ged` in 5.5.1.
 *
 * Eine GEDZIP-Datei stammt aus fremder Hand. Geprüft wird deshalb wie bei den
 * Änderungspaketen: Größe, Anzahl der Einträge, Pfade, und übernommen werden
 * nur Bilder, deren Inhalt zur Endung passt. Andere Medien (Ton, Video,
 * PDF …) bleiben im Archiv; ihr Verweis bleibt stehen und wird im Bericht
 * genannt.
 */
import { unzipSync, type Unzipped } from "fflate";
import { decodeValue, parseGedcom, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { encodeValue } from "./edit";
import { decodeGedcomBytes, ENCODING_LABELS_DE } from "./encoding";
import { gedcom7Label, importGedcom7, isGedcom7, type Gedcom7Change } from "./gedcom7";
import { EXCHANGE_LIMITS, isAllowedMedia, type ExchangeLimits } from "./exchange-package";

export const GEDZIP_EXTENSION = "gdz";
const TREE_FILE = "gedcom.ged";
const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "tif", "tiff"]);

export type GedzipErrorCode = "notZip" | "tooLarge" | "tooManyEntries" | "treeMissing";

/** Fehler beim Öffnen einer GEDZIP-Datei; `code` benennt die Meldung sprachunabhängig. */
export class GedzipError extends Error {
  constructor(
    readonly code: GedzipErrorCode,
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "GedzipError";
  }
}

export interface GedzipMedia {
  /** Wert der `FILE`-Zeile (lesbar, ohne GEDCOM-Escapes). */
  path: string;
  /** Name des Eintrags im Archiv. */
  entry: string;
  bytes: Uint8Array;
}

/** Warum eine Datei nicht übernommen wurde. */
export type GedzipSkipReason = "missing" | "notImage" | "unsafe" | "tooLarge";

export interface GedzipImport {
  /** Stammbaum in GEDCOM 5.5.1 (die `FILE`-Pfade noch wie im Archiv). */
  gedcom: string;
  /** Umgewandelt aus, z. B. „GEDCOM 7.0“ oder eine Zeichenkodierung. */
  convertedFrom?: string;
  /** Umwandlungen aus GEDCOM 7 (leer bei 5.5.1). */
  changes: Partial<Record<Gedcom7Change, number>>;
  /** Bilder aus dem Archiv, je einmal pro Pfad. */
  media: GedzipMedia[];
  /** Verweise auf Dateien im Archiv, die nicht übernommen werden. */
  skipped: { path: string; reason: GedzipSkipReason }[];
}

/** ZIP-Datei (beginnt mit „PK“)? */
export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

const extensionOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();

/** Ein Pfad, der auf eine Datei im Archiv zeigen kann (nicht absolut, keine Adresse)? */
function isArchivePath(path: string): boolean {
  if (!path || /^[a-z][a-z0-9+.-]*:/i.test(path)) return false; // http:, file:, c: …
  return !path.startsWith("/") && !path.startsWith("\\");
}

/** Vergleichsform eines Pfads im Archiv. */
const entryKey = (path: string) => path.replace(/\\/g, "/").replace(/^(\.\/)+/, "").normalize("NFC");

/** Alle `FILE`-Angaben, rekursiv. */
function fileNodes(nodes: GedcomNode[], out: GedcomNode[] = []): GedcomNode[] {
  for (const n of nodes) {
    if (n.tag === "FILE" && n.value) out.push(n);
    fileNodes(n.children, out);
  }
  return out;
}

/**
 * Liest eine GEDZIP-Datei. Wirft `GedzipError`, wenn sie kein lesbares
 * Archiv mit `gedcom.ged` ist oder eine Grenze überschreitet.
 */
export function readGedzip(bytes: Uint8Array, limits: ExchangeLimits = EXCHANGE_LIMITS): GedzipImport {
  if (bytes.length > limits.maxPackageBytes) throw new GedzipError("tooLarge");
  if (!isZip(bytes)) throw new GedzipError("notZip");

  // 1. Durchgang: nur gedcom.ged auspacken, dabei alle Einträge zählen und messen
  let entries = 0;
  let total = 0;
  const sizes = new Map<string, number>();
  let first: Unzipped;
  try {
    first = unzipSync(bytes, {
      filter: (file) => {
        entries += 1;
        total += file.originalSize;
        sizes.set(file.name, file.originalSize);
        return file.name === TREE_FILE && file.originalSize <= limits.maxGedcomBytes;
      },
    });
  } catch {
    throw new GedzipError("notZip");
  }
  if (entries > limits.maxEntries) throw new GedzipError("tooManyEntries");
  if (total > limits.maxTotalBytes) throw new GedzipError("tooLarge");
  if (!sizes.has(TREE_FILE)) throw new GedzipError("treeMissing");
  if (!first[TREE_FILE]) throw new GedzipError("tooLarge", TREE_FILE);

  // Stammbaum: Kodierung, bei GEDCOM 7 nach 5.5.1
  const decoded = decodeGedcomBytes(first[TREE_FILE]);
  let gedcom = decoded.text;
  let convertedFrom = decoded.converted ? ENCODING_LABELS_DE[decoded.encoding] : undefined;
  let changes: GedzipImport["changes"] = {};
  if (isGedcom7(gedcom)) {
    const r = importGedcom7(gedcom);
    gedcom = r.gedcom;
    convertedFrom = gedcom7Label(r.version);
    changes = r.changes;
  }

  // Verweise den Einträgen zuordnen
  const byKey = new Map<string, string>();
  for (const name of sizes.keys()) if (!name.endsWith("/")) byKey.set(entryKey(name), name);
  const find = (path: string): string | undefined => {
    const direct = byKey.get(entryKey(path));
    if (direct) return direct;
    try {
      return byKey.get(entryKey(decodeURIComponent(path))); // 5.5.1-Datei mit URI-Schreibweise
    } catch {
      return undefined;
    }
  };

  const wanted = new Map<string, string>(); // Pfad → Eintrag
  const skipped: GedzipImport["skipped"] = [];
  const paths = [...new Set(fileNodes(parseGedcom(gedcom).records).map((n) => decodeValue(n.value!).trim()))];
  for (const path of paths) {
    if (!isArchivePath(path)) continue;
    const entry = find(path);
    if (!entry) skipped.push({ path, reason: "missing" });
    else if (entryKey(entry).split("/").includes("..")) skipped.push({ path, reason: "unsafe" });
    else if (!IMAGE_EXTENSIONS.has(extensionOf(entry))) skipped.push({ path, reason: "notImage" });
    else if (sizes.get(entry)! > limits.maxMediaBytes) skipped.push({ path, reason: "tooLarge" });
    else wanted.set(path, entry);
  }

  // 2. Durchgang: nur die Bilder, auf die der Stammbaum verweist
  const entryNames = new Set(wanted.values());
  const files = entryNames.size ? unzipSync(bytes, { filter: (file) => entryNames.has(file.name) }) : {};
  const media: GedzipMedia[] = [];
  for (const [path, entry] of wanted) {
    const data = files[entry];
    if (data && isAllowedMedia(entry, data)) media.push({ path, entry, bytes: data });
    else skipped.push({ path, reason: "notImage" });
  }
  return { gedcom, convertedFrom, changes, media, skipped };
}

/**
 * Schreibt `FILE`-Pfade um (z. B. auf den Ort im `medien`-Ordner); Pfade
 * ohne Eintrag in `mapping` bleiben stehen. Schlüssel und Werte lesbar,
 * ohne GEDCOM-Escapes.
 */
export function replaceFilePaths(gedcom: string, mapping: Map<string, string>): string {
  if (mapping.size === 0) return gedcom;
  const file = parseGedcom(gedcom);
  for (const node of fileNodes(file.records)) {
    const next = mapping.get(decodeValue(node.value!).trim());
    if (next !== undefined) {
      node.value = encodeValue(next);
      node.trail = undefined;
    }
  }
  return serializeGedcom(file);
}

/** Name des neuen Stammbaums: wie die GEDZIP-Datei, mit der Endung `.ged`. */
export function gedzipTreeName(fileName: string): string {
  return fileName.replace(/\.(gdz|zip)$/i, "").trim();
}
