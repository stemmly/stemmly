/**
 * Ablageregel für den Ordner `medien` (PLAN-ERWEITERUNGEN 21), gespeichert in
 * den Baum-Einstellungen: Ordner je Art, Namensmuster, Ordner und Kurzname
 * je Quelle. Dazu Namen, die auf allen Betriebssystemen gehen. Ohne
 * Abhängigkeit vom Modell; was wohin gehört, entscheidet `media-order.ts`.
 */

import { getLocale, type Locale } from "./i18n";
import { MEDIA_EXTENSIONS, mediaExtension, mediaFileName, photoKey } from "./media-file";

/** Arten von Dateien, jede mit eigenem Ordner. */
export const MEDIA_CATEGORIES = ["photos", "church", "civil", "documents", "maps"] as const;
export type MediaCategory = (typeof MEDIA_CATEGORIES)[number];

/** `off`: alles wie ohne Regel (flach, bereinigter Originalname). */
export const MEDIA_TEMPLATES = ["off", "flat", "kind", "source"] as const;
export type MediaTemplate = (typeof MEDIA_TEMPLATES)[number];

/** Bausteine des Dateinamens. */
export const MEDIA_NAME_PARTS = ["date", "surname", "given", "kind", "place", "source", "extra"] as const;
export type MediaNamePart = (typeof MEDIA_NAME_PARTS)[number];

export interface MediaSourceRule {
  /** Ordner unter `medien/`, z. B. `kirchenbuch/lindau-st-johannes`. */
  folder?: string;
  /** Kurzname im Dateinamen, z. B. `Lindau-St-Johannes`. */
  short?: string;
}

export interface MediaRules {
  template: MediaTemplate;
  /** Sprache der Wörter im Dateinamen (Taufe/Baptism); unabhängig von der Oberfläche, damit Namen gleich bleiben. */
  language: Locale;
  folders: Record<MediaCategory, string>;
  /** Reihenfolge der Bausteine; leer = Originalname behalten. */
  pattern: MediaNamePart[];
  /** Umlaute und Akzente umschreiben (ä → ae). */
  ascii: boolean;
  /** Je Quelle (Xref) hinterlegt. */
  sources: Record<string, MediaSourceRule>;
}

export const MEDIA_FOLDERS: Record<Locale, Record<MediaCategory, string>> = {
  de: { photos: "fotos", church: "kirchenbuch", civil: "standesamt", documents: "dokumente", maps: "karten" },
  en: { photos: "photos", church: "church", civil: "civil", documents: "documents", maps: "maps" },
};

export const DEFAULT_MEDIA_PATTERN: readonly MediaNamePart[] = ["date", "surname", "given", "kind", "source", "extra"];

/** Höchstens so viele Ordner unter `medien/`. */
export const MAX_MEDIA_DEPTH = 2;
/** Höchstlänge eines Dateinamens samt Endung. */
export const MAX_MEDIA_NAME = 120;

export function defaultMediaRules(language: Locale = getLocale()): MediaRules {
  return { template: "off", language, folders: { ...MEDIA_FOLDERS[language] }, pattern: [...DEFAULT_MEDIA_PATTERN], ascii: true, sources: {} };
}

const TRANSLITERATE: Record<string, string> = {
  ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss", ẞ: "SS", æ: "ae", Æ: "Ae", œ: "oe", Œ: "Oe",
  ø: "oe", Ø: "Oe", å: "aa", Å: "Aa", ł: "l", Ł: "L", đ: "d", Đ: "D", ð: "d", Ð: "D", þ: "th", Þ: "Th", ı: "i",
};

/** Schreibt Umlaute und Akzente um; andere Schriften bleiben. */
export function toAscii(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[^\x00-\x7f]/g, (c) => TRANSLITERATE[c] ?? c) // eslint-disable-line no-control-regex
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .normalize("NFC");
}

/** Text als Teil eines Dateinamens: nur Buchstaben und Ziffern, sonst `-`. */
export function fileToken(text: string, ascii: boolean): string {
  const t = ascii ? toAscii(text) : text.normalize("NFC");
  return t.replace(/['’`´"„“”]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
}

/** Vergleichsform: ohne Umlaute, klein, Wörter mit `-`. */
export const foldToken = (text: string): string => fileToken(text, true).toLowerCase();

const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;

/** Name eines Ordners oder einer Datei (ohne Endung), der auch unter Windows geht. */
function safeSegment(name: string): string {
  const clean = name.replace(/^[.\s]+|[.\s]+$/g, "");
  return RESERVED.test(clean.split(".")[0]) ? `${clean}-` : clean;
}

/** Ordnerangabe in brauchbarer Form: höchstens zwei Ebenen, sichere Namen; leer = direkt in `medien`. */
export function cleanMediaFolder(text: string, ascii: boolean): string {
  return text
    .split(/[\\/]+/)
    .map((s) => safeSegment((ascii ? toAscii(s) : s.normalize("NFC")).replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "")))
    .filter(Boolean)
    .slice(0, MAX_MEDIA_DEPTH)
    .join("/");
}

/** Baut `medien/<ordner>/<stamm>.<endung>` mit sicherem, höchstens `maxName` langem Namen. */
export function mediaPath(folder: string, stem: string, ext: string, maxName = MAX_MEDIA_NAME): string {
  const room = Math.max(8, maxName - (ext ? ext.length + 1 : 0));
  let s = safeSegment(stem);
  if (s.length > room) {
    // ganze Zeichen behalten (keine halben Ersatzpaare), Trenner am Ende weg
    s = [...s].reduce((acc, c) => (acc.length + c.length <= room ? acc + c : acc), "").replace(/[-_.\s]+$/, "");
  }
  return `medien/${folder ? `${folder}/` : ""}${s || "datei"}${ext ? `.${ext}` : ""}`;
}

/** Vergleich zweier Pfade wie auf Datenträgern ohne Unterscheidung der Groß-/Kleinschreibung. */
export const diskKey = (path: string): string => photoKey(path).normalize("NFC").toLowerCase();

/** Freier Pfad: hängt `_2`, `_3` … an, wenn der Name (auch in anderer Schreibweise) belegt ist. */
export function freeMediaPath(path: string, occupied: ReadonlySet<string>, maxName = MAX_MEDIA_NAME): string {
  if (!occupied.has(diskKey(path))) return path;
  const name = mediaFileName(path);
  const dir = path.slice(0, path.length - name.length).replace(/^medien\/?/, "").replace(/\/$/, "");
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
  const stem = ext ? name.slice(0, -ext.length - 1) : name;
  for (let i = 2; ; i++) {
    const next = mediaPath(dir, stem, ext, maxName - `_${i}`.length);
    const numbered = ext ? `${next.slice(0, -ext.length - 1)}_${i}.${ext}` : `${next}_${i}`;
    if (!occupied.has(diskKey(numbered))) return numbered;
  }
}

export type MediaPathProblem = "empty" | "folder" | "depth" | "chars" | "reserved" | "extension" | "long";

/**
 * Prüft einen von Hand geänderten Zielpfad (`medien/…`); null = in Ordnung.
 * `source` ist die Datei, deren Endung erhalten bleiben muss.
 */
export function checkMediaPath(path: string, source: string): MediaPathProblem | null {
  if (!path.startsWith("medien/")) return "folder";
  const segments = path.slice("medien/".length).split("/");
  if (segments.some((s) => !s)) return "empty";
  if (segments.length - 1 > MAX_MEDIA_DEPTH) return "depth";
  // eslint-disable-next-line no-control-regex
  if (segments.some((s) => /[\\:*?"<>|\u0000-\u001f]/.test(s) || /^\.|^\s|[.\s]$/.test(s))) return "chars";
  if (segments.some((s) => RESERVED.test(s.split(".")[0]))) return "reserved";
  const ext = mediaExtension(path);
  const norm = (e: string) => (e === "jpeg" ? "jpg" : e === "tiff" ? "tif" : e);
  if (!MEDIA_EXTENSIONS.includes(ext) || norm(ext) !== norm(mediaExtension(source))) return "extension";
  if (segments[segments.length - 1].length > 200) return "long";
  return null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Liest beliebige Daten als gültige Ablageregel. */
export function normalizeMediaRules(raw: unknown): MediaRules {
  if (!isRecord(raw)) return defaultMediaRules();
  const language: Locale = raw.language === "en" || raw.language === "de" ? raw.language : getLocale();
  const out = defaultMediaRules(language);
  if (MEDIA_TEMPLATES.includes(raw.template as MediaTemplate)) out.template = raw.template as MediaTemplate;
  out.ascii = raw.ascii !== false;
  const folders = isRecord(raw.folders) ? raw.folders : {};
  const taken = new Set<string>();
  for (const c of MEDIA_CATEGORIES) {
    const v = folders[c];
    // ein Ordner je Art, eine Ebene: die zweite gehört der Quelle
    const clean = typeof v === "string" ? cleanMediaFolder(v, out.ascii).split("/")[0] : "";
    if (clean) out.folders[c] = clean;
    taken.add(out.folders[c].toLowerCase());
  }
  if (taken.size < MEDIA_CATEGORIES.length) out.folders = { ...MEDIA_FOLDERS[language] };
  if (Array.isArray(raw.pattern)) {
    out.pattern = [...new Set(raw.pattern.filter((p): p is MediaNamePart => MEDIA_NAME_PARTS.includes(p as MediaNamePart)))];
  }
  if (isRecord(raw.sources)) {
    for (const [x, v] of Object.entries(raw.sources)) {
      if (!isRecord(v)) continue;
      const folder = typeof v.folder === "string" ? cleanMediaFolder(v.folder, out.ascii) : "";
      const short = typeof v.short === "string" ? fileToken(v.short, out.ascii).slice(0, 60) : "";
      if (folder || short) out.sources[x] = { ...(folder ? { folder } : {}), ...(short ? { short } : {}) };
    }
  }
  return out;
}

// --- Protokoll `medien/umbenennungen.csv` ---

export interface MediaMove {
  from: string;
  to: string;
}

export interface MediaLogBatch {
  /** Zeitpunkt der Sortierung (ISO, Ortszeit). */
  time: string;
  /** Rückgängig gemachte Sortierung. */
  undo: boolean;
  moves: MediaMove[];
}

/** Spaltennamen und Kennzeichen stehen fest (nicht übersetzt): Die Datei wandert zwischen Rechnern. */
export const MEDIA_LOG_HEADER = "zeitpunkt;aktion;alt;neu";

function csvFields(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') cur += line[++i];
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ";") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** Liest das Protokoll; unverständliche Zeilen (von Hand geändert) werden übergangen. */
export function parseMediaLog(text: string): MediaLogBatch[] {
  const out: MediaLogBatch[] = [];
  for (const line of text.replace(/^\ufeff/, "").split(/\r?\n/)) {
    const [time, action, from, to] = csvFields(line);
    if (!from || !to || !/^\d{4}-\d{2}-\d{2}T/.test(time)) continue;
    const undo = action === "zurueck";
    let last = out[out.length - 1];
    if (!last || last.time !== time || last.undo !== undo) out.push((last = { time, undo, moves: [] }));
    last.moves.push({ from, to });
  }
  return out;
}

/** Letzte Sortierung, die noch nicht zurückgenommen wurde (für „rückgängig machen“). */
export function lastMediaSort(log: MediaLogBatch[]): MediaLogBatch | undefined {
  const stack: MediaLogBatch[] = [];
  for (const b of log) {
    if (b.undo) stack.pop();
    else stack.push(b);
  }
  return stack[stack.length - 1];
}

/**
 * Wo eine früher so abgelegte Datei heute liegt: folgt allen Umbenennungen
 * der Reihe nach. undefined, wenn das Protokoll den Pfad nicht kennt.
 */
export function resolveMovedMedia(log: MediaLogBatch[], paths: Iterable<string>): Map<string, string> {
  const maps = log.map((b) => new Map(b.moves.map((m) => [photoKey(m.from), m.to])));
  const out = new Map<string, string>();
  for (const p of paths) {
    const start = photoKey(p);
    let cur = start;
    for (const m of maps) cur = m.get(cur) ?? cur;
    if (cur !== start) out.set(p, cur);
  }
  return out;
}

/** Frühere Dateinamen (ohne Ordner) je heutigem Pfad: Pakete von Verwandten nennen Fotos noch so. */
export function formerMediaNames(log: MediaLogBatch[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [from, now] of resolveMovedMedia(log, new Set(log.flatMap((b) => b.moves.map((m) => m.from))))) {
    out.set(now, [...(out.get(now) ?? []), mediaFileName(from)]);
  }
  return out;
}

/** Kurzer, gleichbleibender Schlüssel für einen Dateinamen (FNV-1a). */
function nameHash(text: string): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** Dateiname ohne Angaben zur Person, für Weitergaben. Gleiche Datei = gleicher Name. */
export function neutralMediaName(path: string): string {
  const ext = mediaExtension(path);
  return `medien/datei-${nameHash(mediaFileName(path))}${ext ? `.${ext}` : ""}`;
}
