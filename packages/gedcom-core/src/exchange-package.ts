/**
 * Änderungspaket `.stemmly` für den Austausch in der Familie: eine ZIP-Datei
 * (angelehnt an GEDZIP) mit
 *
 *   manifest.json   Absender, Datum, Nachricht, Inhaltsverzeichnis der Medien
 *   tree.ged        die mitgeschickten Datensätze als gültiges GEDCOM 5.5.1
 *   media/…         Fotos, je mit SHA-256 im Manifest
 *
 * Ein Paket stammt aus fremder Hand. Beim Öffnen wird deshalb alles geprüft,
 * bevor etwas ausgepackt wird: Größen, Anzahl der Einträge, Pfade, Dateitypen
 * (auch am Dateianfang), Prüfsummen und das Manifest selbst.
 */
import { unzipSync, zipSync, type Unzipped } from "fflate";

export const EXCHANGE_FORMAT = "stemmly-exchange";
export const EXCHANGE_VERSION = 2;
/**
 * Version, die ein Paket mit diesen Medien braucht: 2 nur mit PDF-Dokumenten.
 * Ältere Programme (bis 1.2) lesen Version 1 und bitten sonst um eine
 * Aktualisierung, statt das Paket als beschädigt abzulehnen.
 */
export const exchangeVersionFor = (files: readonly string[]): number => (files.some((f) => /\.pdf$/i.test(f)) ? 2 : 1);
export const EXCHANGE_EXTENSION = "stemmly";
const MANIFEST_FILE = "manifest.json";
const TREE_FILE = "tree.ged";
const MEDIA_DIR = "media/";

export type ExchangeLiving = "anonymize" | "remove" | "keep";

export interface ExchangeMediaEntry {
  /** Wert der `FILE`-Zeile in `tree.ged`. */
  path: string;
  /** Name im Paket, z. B. `media/0001-foto.jpg`. */
  file: string;
  sha256: string;
  size: number;
}

export interface ExchangeManifest {
  format: typeof EXCHANGE_FORMAT;
  version: number;
  /** Kennung dieses Pakets (erkennt doppeltes Öffnen). */
  id: string;
  /** Zeitpunkt der Erstellung (ISO 8601). */
  created: string;
  /** Erzeugendes Programm, z. B. „Stemmly 0.1.0“. */
  app: string;
  sender: {
    name: string;
    /** Kennung des Stammbaums des Absenders (bleibt über Pakete hinweg gleich). */
    id: string;
  };
  recipient?: string;
  message?: string;
  tree: { persons: number; families: number };
  /** Wie lebende Personen behandelt wurden. */
  living: ExchangeLiving;
  /** Kennungen (`_UID`) der Personen, die nur als Platzhalter enthalten sind. */
  placeholders: string[];
  media: ExchangeMediaEntry[];
}

export interface ExchangePackage {
  manifest: ExchangeManifest;
  /** Inhalt von `tree.ged`. */
  gedcom: string;
  /** Medien nach Name im Paket (`manifest.media[].file`). */
  media: Map<string, Uint8Array>;
}

/** Grenzen beim Öffnen eines Pakets. */
export interface ExchangeLimits {
  /** Größe der .stemmly-Datei. */
  maxPackageBytes: number;
  /** Anzahl der Einträge im ZIP. */
  maxEntries: number;
  /** Entpackte Größe von `tree.ged`. */
  maxGedcomBytes: number;
  /** Entpackte Größe eines Mediums. */
  maxMediaBytes: number;
  /** Entpackte Größe insgesamt. */
  maxTotalBytes: number;
}

export const EXCHANGE_LIMITS: ExchangeLimits = {
  maxPackageBytes: 500 * 1024 * 1024,
  maxEntries: 5000,
  maxGedcomBytes: 64 * 1024 * 1024,
  maxMediaBytes: 40 * 1024 * 1024,
  maxTotalBytes: 800 * 1024 * 1024,
};

/** Zulässige Medientypen (Endung → erkennbar am Dateianfang). */
export const EXCHANGE_MEDIA_TYPES = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "tif", "tiff", "pdf"] as const;

export type ExchangeErrorCode =
  | "notZip"
  | "tooLarge"
  | "tooManyEntries"
  | "manifestMissing"
  | "manifestInvalid"
  | "unknownFormat"
  | "newerVersion"
  | "treeMissing"
  | "treeNotUtf8"
  | "mediaPath"
  | "mediaType"
  | "mediaMissing"
  | "mediaChecksum";

/** Fehler beim Öffnen eines Pakets; `code` benennt die Meldung sprachunabhängig. */
export class ExchangeError extends Error {
  constructor(
    readonly code: ExchangeErrorCode,
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "ExchangeError";
  }
}

const extensionOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();

/** Erkennt Bildtyp oder PDF am Dateianfang. */
export function sniffMedia(bytes: Uint8Array): "jpg" | "png" | "gif" | "webp" | "bmp" | "tif" | "pdf" | undefined {
  const b = bytes;
  const ascii = (from: number, text: string) => [...text].every((ch, i) => b[from + i] === ch.charCodeAt(0));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, "PNG") && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 6 && (ascii(0, "GIF87a") || ascii(0, "GIF89a"))) return "gif";
  if (b.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  if (b.length >= 2 && ascii(0, "BM")) return "bmp";
  if (b.length >= 4 && ((ascii(0, "II") && b[2] === 42 && b[3] === 0) || (ascii(0, "MM") && b[2] === 0 && b[3] === 42))) return "tif";
  if (b.length >= 5 && ascii(0, "%PDF-")) return "pdf";
  return undefined;
}

const SNIFF_OF: Record<string, string> = { jpg: "jpg", jpeg: "jpg", png: "png", gif: "gif", webp: "webp", bmp: "bmp", tif: "tif", tiff: "tif", pdf: "pdf" };

/** Ob Name und Inhalt zu einem zulässigen Bildtyp oder PDF passen. */
export function isAllowedMedia(name: string, bytes: Uint8Array): boolean {
  const expected = SNIFF_OF[extensionOf(name)];
  return !!expected && sniffMedia(bytes) === expected;
}

/**
 * Ob ein Eintragsname ein zulässiger Medienname ist: genau `media/<name>`,
 * ohne Unterordner, ohne `..`, ohne Steuer- oder Sonderzeichen.
 */
export function isSafeMediaEntry(entry: string): boolean {
  if (!entry.startsWith(MEDIA_DIR)) return false;
  const name = entry.slice(MEDIA_DIR.length);
  if (!name || name.length > 200 || name.startsWith(".") || name.includes("..")) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\\/:*?"<>|\u0000-\u001f\u007f]/.test(name)) return false;
  return EXCHANGE_MEDIA_TYPES.includes(extensionOf(name) as (typeof EXCHANGE_MEDIA_TYPES)[number]);
}

/** Dateiname im Paket: laufende Nummer und bereinigter Originalname. */
export function mediaEntryName(index: number, path: string): string {
  const base = (path.split(/[\\/]/).pop() ?? "").normalize("NFC");
  const ext = extensionOf(base) || "jpg";
  const stem = base
    .replace(/\.[a-z0-9]+$/i, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[.\s-]+|[.\s-]+$/g, "")
    .slice(0, 80);
  return `${MEDIA_DIR}${String(index + 1).padStart(4, "0")}-${stem || "foto"}.${ext}`;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, max: number): string | undefined =>
  // eslint-disable-next-line no-control-regex
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max) : undefined;
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Liest ein Manifest aus fremder Hand: unbekannte Felder fallen weg, Texte werden begrenzt. */
export function parseManifest(json: string): ExchangeManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ExchangeError("manifestInvalid");
  }
  if (!isRecord(raw)) throw new ExchangeError("manifestInvalid");
  if (raw.format !== EXCHANGE_FORMAT) throw new ExchangeError("unknownFormat");
  if (typeof raw.version !== "number" || raw.version < 1) throw new ExchangeError("manifestInvalid");
  if (Math.floor(raw.version) > EXCHANGE_VERSION) throw new ExchangeError("newerVersion", String(raw.version));
  const sender = isRecord(raw.sender) ? raw.sender : {};
  const tree = isRecord(raw.tree) ? raw.tree : {};
  const id = text(raw.id, 80);
  const created = text(raw.created, 40);
  if (!id || !created || Number.isNaN(Date.parse(created))) throw new ExchangeError("manifestInvalid");
  const media: ExchangeMediaEntry[] = [];
  for (const m of Array.isArray(raw.media) ? raw.media : []) {
    if (!isRecord(m)) throw new ExchangeError("manifestInvalid");
    const path = text(m.path, 500);
    const file = text(m.file, 260);
    const sha256 = text(m.sha256, 64)?.toLowerCase();
    if (!path || !file || !sha256 || !/^[0-9a-f]{64}$/.test(sha256)) throw new ExchangeError("manifestInvalid");
    if (!isSafeMediaEntry(file)) throw new ExchangeError("mediaPath", file);
    media.push({ path, file, sha256, size: count(m.size) });
  }
  return {
    format: EXCHANGE_FORMAT,
    version: Math.floor(raw.version),
    id,
    created,
    app: text(raw.app, 80) ?? "",
    sender: { name: text(sender.name, 120)?.trim() ?? "", id: text(sender.id, 80) ?? "" },
    recipient: text(raw.recipient, 120)?.trim() || undefined,
    message: text(raw.message, 5000)?.trim() || undefined,
    tree: { persons: count(tree.persons), families: count(tree.families) },
    living: raw.living === "remove" || raw.living === "keep" ? raw.living : "anonymize",
    placeholders: (Array.isArray(raw.placeholders) ? raw.placeholders : [])
      .filter((p): p is string => typeof p === "string")
      .slice(0, 100_000)
      .map((p) => p.slice(0, 80)),
    media,
  };
}

/** Packt ein Paket zur .stemmly-Datei. Bilder sind schon komprimiert und werden nur abgelegt. */
export function packExchange(pkg: ExchangePackage): Uint8Array {
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    [MANIFEST_FILE]: new TextEncoder().encode(JSON.stringify(pkg.manifest, null, 2)),
    [TREE_FILE]: new TextEncoder().encode(pkg.gedcom),
  };
  for (const entry of pkg.manifest.media) {
    const bytes = pkg.media.get(entry.file);
    if (!bytes) throw new ExchangeError("mediaMissing", entry.file);
    files[entry.file] = [bytes, { level: 0 }];
  }
  return zipSync(files, { level: 6 });
}

/**
 * Öffnet und prüft ein Paket. Wirft `ExchangeError`, wenn die Datei kein
 * gültiges Paket ist oder eine Grenze überschreitet. Einträge, die das
 * Manifest nicht nennt, werden nicht ausgepackt.
 */
export async function unpackExchange(bytes: Uint8Array, limits: ExchangeLimits = EXCHANGE_LIMITS): Promise<ExchangePackage> {
  if (bytes.length > limits.maxPackageBytes) throw new ExchangeError("tooLarge");
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new ExchangeError("notZip");

  // 1. Durchgang: nur das Manifest auspacken, dabei alle Einträge zählen und messen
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
        return file.name === MANIFEST_FILE && file.originalSize <= 8 * 1024 * 1024;
      },
    });
  } catch {
    throw new ExchangeError("notZip");
  }
  if (entries > limits.maxEntries) throw new ExchangeError("tooManyEntries");
  if (total > limits.maxTotalBytes) throw new ExchangeError("tooLarge");
  if (!first[MANIFEST_FILE]) throw new ExchangeError("manifestMissing");
  const manifest = parseManifest(new TextDecoder().decode(first[MANIFEST_FILE]));

  if (!sizes.has(TREE_FILE)) throw new ExchangeError("treeMissing");
  if (sizes.get(TREE_FILE)! > limits.maxGedcomBytes) throw new ExchangeError("tooLarge", TREE_FILE);
  const wanted = new Set<string>([TREE_FILE]);
  for (const m of manifest.media) {
    if (wanted.has(m.file)) throw new ExchangeError("manifestInvalid");
    if (!sizes.has(m.file)) throw new ExchangeError("mediaMissing", m.file);
    if (sizes.get(m.file)! > limits.maxMediaBytes) throw new ExchangeError("tooLarge", m.file);
    wanted.add(m.file);
  }

  // 2. Durchgang: nur, was das Manifest nennt
  const files = unzipSync(bytes, { filter: (file) => wanted.has(file.name) });
  let gedcom: string;
  try {
    gedcom = new TextDecoder("utf-8", { fatal: true }).decode(files[TREE_FILE]);
  } catch {
    throw new ExchangeError("treeNotUtf8");
  }
  const media = new Map<string, Uint8Array>();
  for (const m of manifest.media) {
    const data = files[m.file];
    if (!isAllowedMedia(m.file, data)) throw new ExchangeError("mediaType", m.file);
    if ((await sha256Hex(data)) !== m.sha256) throw new ExchangeError("mediaChecksum", m.file);
    media.set(m.file, data);
  }
  return { manifest, gedcom, media };
}
