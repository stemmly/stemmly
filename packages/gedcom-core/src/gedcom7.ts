/**
 * Import von GEDCOM 7 (PLAN-ERWEITERUNGEN 2): Eine GEDCOM-7-Datei wird beim
 * Öffnen nach GEDCOM 5.5.1 umgewandelt, dem Speicherformat von Stemmly.
 *
 * Grundsatz: Was 5.5.1 ausdrücken kann, wird in die 5.5.1-Form gebracht
 * (gemeinsame Notizen, Kalender, Aufzählungswerte, Rollen, Medienformate,
 * Dateipfade …). Was es in 5.5.1 nicht gibt, bleibt als Herstellerangabe mit
 * vorangestelltem „_“ erhalten (`UID` → `_UID`, `EXID` → `_EXID`,
 * `CROP` → `_CROP` …), damit beim späteren Export nach GEDCOM 7 nichts
 * verloren ist. Unterhalb einer Herstellerangabe bleibt alles, wie es ist.
 *
 * Grundlage ist die öffentliche Spezifikation „The FamilySearch GEDCOM
 * Specification“, Version 7.0 (https://gedcom.io/specifications/).
 */

import { decodeValue, parseGedcom, type GedcomFile, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { encodeValue, makeNode, setNodeText } from "./edit";
import { fullText } from "./notes";
import { localized } from "./i18n";
import { STORY_RE } from "./stories";

/** Art einer Umwandlung (für den Bericht und die Tests). */
export type Gedcom7Change =
  /** gemeinsame Notiz `SNOTE` → `NOTE`-Datensatz bzw. -Verweis */
  | "sharedNotes"
  /** Notiz im HTML-Format → Text mit einfacher Formatierung */
  | "htmlNotes"
  /** Datum mit Kalender, „BCE“ oder Datumsbeschreibung (`PHRASE`) */
  | "dates"
  /** Altersangabe in Wochen → Tage */
  | "ages"
  /** Dateiverweis als URI → Pfad, Medientyp (MIME) → Dateiendung */
  | "mediaFiles"
  /** Aufzählungswert in die 5.5.1-Schreibweise (z. B. `BIRTH` → `birth`) */
  | "enumerations"
  /** Rolle einer verknüpften Person `ROLE` → `RELA` */
  | "associations"
  /** Angabe ohne Gegenstück in 5.5.1 → Herstellerangabe `_…` */
  | "extensions"
  /** Platzhalter `@VOID@`: ohne weitere Angaben entfernt, sonst `_…` */
  | "voidPointers"
  /** Datensatz ohne Kennung (in GEDCOM 7 erlaubt) bekommt eine */
  | "xrefsAdded";

export interface Gedcom7Import {
  /** Umgewandelter Text in GEDCOM 5.5.1. */
  gedcom: string;
  /** Version laut Dateikopf, z. B. „7.0“. */
  version: string;
  /** Umwandlungen mit Anzahl. */
  changes: Partial<Record<Gedcom7Change, number>>;
}

/**
 * GEDCOM-Version laut Dateikopf (`HEAD` / `GEDC` / `VERS`); liest nur den
 * Kopf. undefined, wenn keine Version angegeben ist.
 */
export function gedcomVersion(text: string): string | undefined {
  const head = text.slice(0, 200_000).replace(/^\uFEFF/, "");
  let inGedc = false;
  let first = true;
  for (const raw of head.split(/\r\n|\r|\n/)) {
    const m = /^\s*(\d+)\s+(?:@[^@]+@\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/.exec(raw);
    if (!m) continue;
    const level = Number(m[1]);
    if (level === 0) {
      if (!first) break;
      first = false;
      continue;
    }
    if (level === 1) inGedc = m[2] === "GEDC";
    else if (level === 2 && inGedc && m[2] === "VERS") return m[3]?.trim();
  }
  return undefined;
}

/** Ist der Text eine GEDCOM-7-Datei (`VERS 7.x`)? */
export function isGedcom7(text: string): boolean {
  return /^7\./.test(gedcomVersion(text) ?? "");
}

/** Bezeichnung im Importbericht, z. B. „GEDCOM 7.0“. */
export function gedcom7Label(version: string): string {
  return `GEDCOM ${version}`;
}

// --- Tabellen ---

/** Tags ohne Gegenstück in 5.5.1: werden zu `_TAG`, der Inhalt bleibt unverändert. */
const EXTENSION_TAGS = new Set(["UID", "EXID", "CREA", "SDATE", "NO", "SCHMA", "CROP", "TRAN", "INIL", "MIME", "PHRASE", "LANG"]);

/** Kalender in GEDCOM 7 → Kalender-Escape in 5.5.1 (gregorianisch ist Standard). */
const CALENDARS: Record<string, string> = {
  GREGORIAN: "",
  JULIAN: "@#DJULIAN@",
  HEBREW: "@#DHEBREW@",
  FRENCH_R: "@#DFRENCH R@",
};

/** Schlüsselwörter, nach denen in einem Datum ein (neues) Datum beginnt. */
const DATE_KEYWORDS = new Set(["FROM", "TO", "BET", "AND", "ABT", "CAL", "EST", "BEF", "AFT", "INT"]);

const NAME_TYPES = new Set(["AKA", "BIRTH", "IMMIGRANT", "MAIDEN", "MARRIED", "PROFESSIONAL"]);
const PEDIGREES = new Set(["ADOPTED", "BIRTH", "FOSTER", "SEALING"]);
const MEDIA_TYPES = new Set([
  "AUDIO", "BOOK", "CARD", "ELECTRONIC", "FICHE", "FILM", "MAGAZINE", "MANUSCRIPT", "MAP", "NEWSPAPER", "PHOTO",
  "TOMBSTONE", "VIDEO",
]);
const CHILD_STATUS = new Set(["CHALLENGED", "DISPROVEN", "PROVEN"]);

/** Mormonische Verordnungen (`STAT` mit eigenen Werten). */
const LDS_TAGS = new Set(["BAPL", "CONL", "ENDL", "INIL", "SLGC", "SLGS"]);

/** Typ-URI eines `EXID` aus `RIN`, `AFN`, `RFN` (Export nach GEDCOM 7). */
const EXID_551 = /^https:\/\/gedcom\.io\/terms\/v7\/(RIN|AFN|RFN)(?:#(.*))?$/;

/** Umschrift `TRAN` mit diesem Sprach-Tag → `ROMN`/`FONE` mit `TYPE` (gedcom.io/migrate). */
const TRANSLITERATIONS_551: Record<string, [string, string]> = {
  "ko-hang": ["FONE", "hangul"], "ja-hrkt": ["FONE", "kana"], "und-latn-pinyin": ["ROMN", "pinyin"],
  "ja-latn": ["ROMN", "romaji"], "zh-latn-wadegile": ["ROMN", "wadegiles"],
};

/** Altersangaben, die 5.5.1 als Wort kennt (Export: `< 8y` + `PHRASE Child` …). */
const AGE_WORDS = new Set(["CHILD", "INFANT", "STILLBORN"]);

/** Doppeljahr „1648/9“ oder „1699/00“ → das spätere Jahr (1649 bzw. 1700). */
export function resolveDualYear(year: string): string | undefined {
  const m = /^(\d+)\/(\d+)$/.exec(year);
  if (!m) return undefined;
  const [, first, second] = m;
  if (second.length >= first.length) return second;
  let result = Number(first.slice(0, first.length - second.length) + second);
  if (result <= Number(first)) result += 10 ** second.length;
  return String(result);
}

/** Rollen in einem Quellenereignis, die 5.5.1 kennt (sonst `(Beschreibung)`). */
const EVENT_ROLES_551 = new Set(["CHIL", "HUSB", "WIFE", "MOTH", "FATH", "SPOU"]);

const ROLE_LABELS_DE: Record<string, string> = {
  CHIL: "Kind", CLERGY: "Geistlicher", FATH: "Vater", FRIEND: "Freund", GODP: "Pate", HUSB: "Ehemann",
  MOTH: "Mutter", MULTIPLE: "Mehrlingsgeschwister", NGHBR: "Nachbar", OFFICIATOR: "Amtsperson", PARENT: "Elternteil",
  SPOU: "Ehepartner", WIFE: "Ehefrau", WITN: "Zeuge", OTHER: "Sonstige",
};
const ROLE_LABELS_EN: Record<string, string> = {
  CHIL: "Child", CLERGY: "Clergy", FATH: "Father", FRIEND: "Friend", GODP: "Godparent", HUSB: "Husband",
  MOTH: "Mother", MULTIPLE: "Multiple birth sibling", NGHBR: "Neighbor", OFFICIATOR: "Officiator", PARENT: "Parent",
  SPOU: "Spouse", WIFE: "Wife", WITN: "Witness", OTHER: "Other",
};

/**
 * Sprachen: Sprach-Tag (BCP 47) ↔ Sprachname aus der Liste von GEDCOM 5.5.1
 * (`LANGUAGE_OF_TEXT`). Gilt in beide Richtungen.
 */
export const GEDCOM551_LANGUAGES: Record<string, string> = Object.fromEntries(
  (
    "af Afrikaans|sq Albanian|am Amharic|ang Anglo-Saxon|ar Arabic|hy Armenian|as Assamese|be Belorusian|" +
    "bn Bengali|bra Braj|bg Bulgarian|my Burmese|yue Cantonese|ca Catalan|ca-ES Catalan_Spn|cu Church-Slavic|" +
    "cs Czech|da Danish|dgr Dogri|nl Dutch|en English|eo Esperanto|et Estonian|fo Faroese|fi Finnish|fr French|" +
    "ka Georgian|de German|el Greek|gu Gujarati|haw Hawaiian|he Hebrew|hi Hindi|hu Hungarian|is Icelandic|" +
    "id Indonesian|it Italian|ja Japanese|kn Kannada|km Khmer|kok Konkani|ko Korean|lah Lahnda|lo Lao|lv Latvian|" +
    "lt Lithuanian|mk Macedonian|mai Maithili|ml Malayalam|cmn Mandrin|mni Manipuri|mr Marathi|mtr Mewari|" +
    "nv Navaho|ne Nepali|no Norwegian|or Oriya|him Pahari|pi Pali|pa Panjabi|fa Persian|pl Polish|pt Portuguese|" +
    "pra Prakrit|ps Pusto|raj Rajasthani|ro Romanian|ru Russian|sa Sanskrit|sr Serb|sh Serbo_Croa|sk Slovak|" +
    "sl Slovene|es Spanish|sv Swedish|tl Tagalog|ta Tamil|te Telugu|th Thai|bo Tibetan|tr Turkish|uk Ukrainian|" +
    "ur Urdu|vi Vietnamese|wen Wendic|yi Yiddish"
  )
    .split("|")
    .map((pair) => pair.split(" ") as [string, string]),
);

/** Sprach-Tag → Sprachname für 5.5.1; unbekannte Tags bleiben stehen. */
export function languageName551(tag: string): string {
  const t = tag.trim();
  const exact = Object.keys(GEDCOM551_LANGUAGES).find((k) => k.toLowerCase() === t.toLowerCase());
  if (exact) return GEDCOM551_LANGUAGES[exact];
  return GEDCOM551_LANGUAGES[t.split("-")[0].toLowerCase()] ?? t;
}

/** Medientyp (MIME) → Dateiendung, wie 5.5.1 sie in `FORM` erwartet. */
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/gif": "gif", "image/bmp": "bmp",
  "image/tiff": "tif", "image/webp": "webp", "image/heic": "heic", "image/svg+xml": "svg",
  "application/pdf": "pdf", "text/plain": "txt", "text/html": "html", "audio/mpeg": "mp3", "audio/mp3": "mp3",
  "audio/wav": "wav", "audio/x-wav": "wav", "audio/ogg": "ogg", "video/mp4": "mp4", "video/mpeg": "mpg",
  "video/quicktime": "mov", "video/webm": "webm",
};

// --- Werte ---

/** Ist ein (5.5.1-kodierter) Wert ein Verweis wie `@I1@`? */
const isPointer = (value: string | undefined) => !!value && /^@[^@#][^@]*@$/.test(value);

/**
 * `@` in Werten: GEDCOM 7 verdoppelt nur ein `@` am Anfang, 5.5.1 jedes.
 * Verweise (`@I1@`, `@VOID@`) bleiben unverändert.
 */
function convertEscapes(node: GedcomNode): void {
  const v = node.value;
  if (v !== undefined && v.includes("@") && !isPointer(v)) {
    node.value = encodeValue(v.startsWith("@@") ? v.slice(1) : v);
  }
  for (const c of node.children) convertEscapes(c);
}

/** Datumswert GEDCOM 7 → 5.5.1: Kalender als Escape, „BCE“ → „B.C.“. */
export function convertDate7(value: string): string {
  const out: string[] = [];
  let dateStart = true;
  for (const token of value.trim().split(/\s+/)) {
    if (token === "") continue;
    if (DATE_KEYWORDS.has(token)) {
      out.push(token);
      dateStart = true;
      continue;
    }
    if (dateStart && token in CALENDARS) {
      if (CALENDARS[token]) out.push(CALENDARS[token]);
    } else if (dateStart && /^_[A-Z0-9_]+$/.test(token)) {
      out.push(`@#D${token}@`); // Kalender aus einer Erweiterung
    } else {
      out.push(token === "BCE" ? "B.C." : token);
    }
    dateStart = false;
  }
  return out.join(" ");
}

/** Altersangabe: Wochen (nur GEDCOM 7) werden in Tage umgerechnet. */
export function convertAge7(value: string): string {
  const weeks = /(\d+)w/.exec(value);
  if (!weeks) return value;
  const days = /(\d+)d/.exec(value);
  const total = Number(weeks[1]) * 7 + (days ? Number(days[1]) : 0);
  const rest = value.replace(/\s*\d+w/, "").replace(/\s*\d+d/, "").trim();
  return rest ? `${rest} ${total}d` : `${total}d`;
}

/** Prozent-Kodierung lesen; fehlerhafte Kodierung bleibt stehen. */
function uriDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Dateiverweis (URI-Referenz in GEDCOM 7) → Pfad oder Internetadresse für 5.5.1. */
export function convertFileRef7(value: string): string {
  const decode = uriDecode;
  const file = /^file:\/\/([^/]*)(\/.*)?$/i.exec(value);
  if (file) {
    const [, host, path = ""] = file;
    const p = decode(path);
    if (host && host.toLowerCase() !== "localhost") return `//${host}${p}`; // Freigabe im Netzwerk
    return /^\/[a-z]:\//i.test(p) ? p.slice(1) : p; // file:///c:/… → c:/…
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value; // http, https … bleiben
  const path = decode(value);
  // „https%3a//…“ ist ein Pfad, der nach dem Dekodieren wie eine Adresse aussähe
  return /^[a-z][a-z0-9+.-]*:/i.test(path) ? `./${path}` : path;
}

/** Medientyp (MIME) → Dateiendung; ersatzweise die Endung des Dateinamens. */
function mediaFormat(mime: string, path: string): string {
  const known = MIME_EXTENSIONS[mime.trim().toLowerCase()];
  if (known) return known;
  const ext = /\.([a-z0-9]{1,5})$/i.exec(path.split(/[?#]/)[0])?.[1];
  if (ext) return ext.toLowerCase();
  return (mime.split("/")[1] ?? mime).replace(/^x-/, "").toLowerCase();
}

/**
 * HTML einer Notiz → Text. Mit `markup` bleiben fett und kursiv in der
 * Schreibweise der Geschichten erhalten (`**fett**`, `*kursiv*`); gewöhnliche
 * Notizen zeigen keine Formatierung, dort wird daraus schlichter Text.
 */
export function htmlToText(html: string, markup = false): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return html
    .replace(/\s+/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|ul|ol|blockquote)>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(b|strong)\b[^>]*>(.*?)<\/\1>/gis, markup ? "**$2**" : "$2")
    .replace(/<(i|em)\b[^>]*>(.*?)<\/\1>/gis, markup ? "*$2*" : "$2")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
      }
      return entities[e.toLowerCase()] ?? m;
    })
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// --- Umwandlung ---

class Converter {
  readonly changes: Partial<Record<Gedcom7Change, number>> = {};
  constructor(private readonly eol: string) {}

  count(kind: Gedcom7Change, n = 1): void {
    this.changes[kind] = (this.changes[kind] ?? 0) + n;
  }

  node(level: number, tag: string, value?: string): GedcomNode {
    return { ...makeNode(level, tag, value), eol: this.eol };
  }

  /** Macht aus einer Angabe eine Herstellerangabe `_TAG` (Inhalt bleibt). */
  toExtension(node: GedcomNode): void {
    node.tag = `_${node.tag}`;
    this.count("extensions");
  }

  /** Text eines `PHRASE`-Kinds; das Kind wird entfernt. */
  takePhrase(node: GedcomNode): string | undefined {
    const i = node.children.findIndex((c) => c.tag === "PHRASE");
    if (i < 0) return undefined;
    const text = fullText(node.children[i]).trim();
    node.children.splice(i, 1);
    return text || undefined;
  }

  /** Aufzählungswert: bekannte Werte klein, `OTHER` → Beschreibung aus `PHRASE`. */
  enumeration(node: GedcomNode, known: Set<string>): void {
    const v = node.value?.trim() ?? "";
    if (v === "OTHER") {
      const phrase = this.takePhrase(node);
      node.value = encodeValue(phrase ?? "other");
      this.count("enumerations");
    } else if (known.has(v)) {
      node.value = v.toLowerCase();
      this.count("enumerations");
    }
  }

  /** Text einer Notiz oder eines Quellentexts samt `MIME`. */
  textWithMime(node: GedcomNode): void {
    const mime = node.children.find((c) => c.tag === "MIME");
    if (!mime) return;
    const type = mime.value?.trim().toLowerCase();
    if (type === "text/plain") {
      node.children = node.children.filter((c) => c !== mime);
    } else if (type === "text/html") {
      node.children = node.children.filter((c) => c !== mime);
      const plain = htmlToText(fullText(node));
      // Geschichten („Geschichte: …“) stellen fett und kursiv dar, gewöhnliche Notizen nicht
      setNodeText(node, STORY_RE.test(plain) ? htmlToText(fullText(node), true) : plain);
      this.count("htmlNotes");
    }
    // andere Typen: `MIME` wird beim Durchlauf zur Herstellerangabe
  }

  date(node: GedcomNode): void {
    const before = node.value ?? "";
    let value = convertDate7(before);
    const phrase = node.children.find((c) => c.tag === "PHRASE");
    const dual = phrase && fullText(phrase).trim();
    if (dual && /\d\/\d/.test(dual) && dual.split(/\s+/).map((t) => resolveDualYear(t) ?? t.toUpperCase()).join(" ") === value) {
      // Doppeljahr aus 5.5.1 („30 JAN 1648/9“): das Original ist wieder das Datum
      this.takePhrase(node);
      value = dual;
    } else if (phrase) {
      const words = value.split(" ");
      const plain = value !== "" && !words.some((w) => DATE_KEYWORDS.has(w));
      if (value === "" || plain) {
        const text = this.takePhrase(node)!.replace(/\(/g, "[").replace(/\)/g, "]");
        value = value === "" ? `(${text})` : `INT ${value} (${text})`;
      }
    }
    if (value !== before) {
      node.value = value;
      this.count("dates");
    }
  }

  /** Verknüpfte Person: `ROLE` (+ `PHRASE`) → `RELA` als lesbarer Text. */
  association(node: GedcomNode): void {
    const i = node.children.findIndex((c) => c.tag === "ROLE");
    if (i < 0) return;
    const role = node.children[i];
    const code = role.value?.trim() ?? "";
    const text =
      this.takePhrase(role) ?? localized({ de: ROLE_LABELS_DE, en: ROLE_LABELS_EN })[code] ?? code.replace(/^_/, "");
    node.children[i] = { ...this.node(role.level, "RELA", encodeValue(text)), eol: role.eol };
    this.count("associations");
  }

  /** Rolle in einem Quellenereignis (`SOUR` / `EVEN` / `ROLE`). */
  eventRole(node: GedcomNode): void {
    const code = node.value?.trim() ?? "";
    if (EVENT_ROLES_551.has(code)) return;
    if (code.startsWith("_") && !node.children.some((c) => c.tag === "PHRASE")) {
      node.value = code.slice(1); // eigene Rolle wie PRIN
      this.count("enumerations");
      return;
    }
    const text = this.takePhrase(node) ?? localized({ de: ROLE_LABELS_DE, en: ROLE_LABELS_EN })[code] ?? code.replace(/^_/, "");
    node.value = encodeValue(`(${text.replace(/[()]/g, "")})`);
    this.count("enumerations");
  }

  /** `FILE` eines Medienobjekts: Pfad, Format, Medientyp. */
  file(node: GedcomNode): void {
    const raw = node.value ?? "";
    const path = convertFileRef7(decodeValue(raw));
    let changed = encodeValue(path) !== raw;
    node.value = encodeValue(path);
    const form = node.children.find((c) => c.tag === "FORM");
    if (form?.value) {
      form.value = mediaFormat(decodeValue(form.value), path);
      changed = true;
      const medi = form.children.find((c) => c.tag === "MEDI");
      if (medi) {
        medi.tag = "TYPE";
        this.enumeration(medi, MEDIA_TYPES);
      }
    }
    if (changed) this.count("mediaFiles");
  }

  /** `RESN`: in 7 eine Liste, in 5.5.1 ein Wert (der strengste). */
  restriction(node: GedcomNode): void {
    const values = (node.value ?? "").split(",").map((s) => s.trim().toLowerCase());
    const pick = ["privacy", "confidential", "locked"].find((v) => values.includes(v));
    if (pick && pick !== node.value) {
      node.value = pick;
      this.count("enumerations");
    }
  }

  /** Bearbeitet die Kinder einer Angabe (rekursiv). */
  children(parent: GedcomNode, skip?: GedcomNode): void {
    parent.children = parent.children.filter((c) => c === skip || this.child(c, parent));
  }

  /** Bearbeitet eine Angabe; false = entfernen. */
  child(node: GedcomNode, parent: GedcomNode): boolean {
    const tag = node.tag;
    const parentTag = parent.tag;
    if (tag.startsWith("_") || tag === "CONT" || tag === "CONC") return true;

    if (node.value === "@VOID@") {
      this.count("voidPointers");
      if (tag === "SOUR") {
        // Quelle ohne Datensatz: in 5.5.1 als beschriebene Quelle
        const page = node.children.find((c) => c.tag === "PAGE");
        node.value = page?.value ?? "";
        node.children = node.children.filter((c) => c !== page);
      } else if (node.children.length === 0) {
        return false;
      } else if (tag === "REPO") {
        node.value = undefined; // Archiv ohne Datensatz gibt es auch in 5.5.1
      } else {
        node.value = undefined;
        node.tag = `_${tag}`;
        return true;
      }
    }

    switch (tag) {
      case "SNOTE":
        node.tag = "NOTE";
        this.count("sharedNotes");
        break;
      case "NOTE":
      case "TEXT":
        this.textWithMime(node);
        break;
      case "DATE":
        this.date(node);
        break;
      case "AGE": {
        const phrase = node.children.find((c) => c.tag === "PHRASE");
        const word = phrase && fullText(phrase).trim();
        if (word && (AGE_WORDS.has(word.toUpperCase()) || !node.value?.trim())) {
          // `< 8y` + „Child“ → CHILD; ohne Alter bleibt die Beschreibung
          this.takePhrase(node);
          node.value = encodeValue(AGE_WORDS.has(word.toUpperCase()) ? word.toUpperCase() : word);
          this.count("ages");
          break;
        }
        const v = node.value ? convertAge7(node.value) : node.value;
        if (v !== node.value) {
          node.value = v;
          this.count("ages");
        }
        break;
      }
      case "TYPE":
        if (parentTag === "NAME") this.enumeration(node, NAME_TYPES);
        break;
      case "PEDI":
        this.enumeration(node, PEDIGREES);
        break;
      case "STAT":
        if (parentTag === "FAMC") this.enumeration(node, CHILD_STATUS);
        else if (LDS_TAGS.has(parentTag) && node.value) {
          node.value = node.value.replace("DNS_CAN", "DNS/CAN").replace("PRE_1970", "PRE-1970");
        }
        break;
      case "EXID": {
        const type = node.children.length === 1 && node.children[0].tag === "TYPE" ? node.children[0].value?.trim() : undefined;
        const m = type ? EXID_551.exec(type) : null;
        if (m) {
          // RIN, AFN, RFN aus 5.5.1 (Export nach GEDCOM 7)
          const prefix = m[1] === "RFN" && m[2] ? `${uriDecode(m[2])}:` : "";
          node.tag = m[1];
          node.value = encodeValue(prefix + decodeValue(node.value ?? ""));
          node.children = [];
          return true;
        }
        break;
      }
      case "TRAN": {
        const lang = node.children.find((c) => c.tag === "LANG");
        const back = TRANSLITERATIONS_551[(lang?.value ?? "").trim().toLowerCase()];
        if (back && (parentTag === "NAME" || parentTag === "PLAC")) {
          node.tag = back[0];
          node.children = node.children.map((c) => (c === lang ? { ...c, tag: "TYPE", value: back[1] } : c));
          this.children(node);
          return true;
        }
        break;
      }
      case "MEDI":
        this.enumeration(node, MEDIA_TYPES);
        break;
      case "RESN":
        this.restriction(node);
        break;
      case "ASSO":
        this.association(node);
        break;
      case "ROLE":
        if (parentTag === "EVEN") this.eventRole(node);
        break;
      case "FILE":
        if (parentTag === "OBJE") this.file(node);
        break;
      case "LANG":
        if (parentTag === "HEAD" || parentTag === "SUBM") {
          node.value = languageName551(node.value ?? "");
          return true;
        }
        break;
    }

    if (EXTENSION_TAGS.has(node.tag)) {
      this.toExtension(node);
      return true;
    }
    this.children(node);
    return true;
  }

  /** Dateikopf: Version 5.5.1, Form und Zeichensatz. */
  head(head: GedcomNode): void {
    let gedc = head.children.find((c) => c.tag === "GEDC");
    if (!gedc) {
      gedc = this.node(1, "GEDC");
      head.children.unshift(gedc);
    }
    gedc.children = gedc.children.filter((c) => c.tag !== "VERS" && c.tag !== "FORM");
    gedc.children.unshift(this.node(2, "VERS", "5.5.1"), this.node(2, "FORM", "LINEAGE-LINKED"));
    head.children = head.children.filter((c) => c.tag !== "CHAR");
    head.children.splice(head.children.indexOf(gedc) + 1, 0, this.node(1, "CHAR", "UTF-8"));
    // GEDC selbst ist erledigt; die übrigen Kopfangaben wie überall
    this.children(head, gedc);
  }

  /** Datensätze ohne Kennung bekommen eine (5.5.1 verlangt sie). */
  xrefs(file: GedcomFile): void {
    const used = new Set(file.records.map((r) => r.xref).filter(Boolean));
    const prefix: Record<string, string> = { INDI: "I", FAM: "F", SOUR: "S", REPO: "R", OBJE: "O", NOTE: "N", SUBM: "U" };
    const next: Record<string, number> = {};
    for (const r of file.records) {
      if (r.xref || r.tag === "HEAD" || r.tag === "TRLR") continue;
      const p = prefix[r.tag] ?? "X";
      let n = next[p] ?? 1;
      while (used.has(`@${p}${n}@`)) n++;
      next[p] = n + 1;
      r.xref = `@${p}${n}@`;
      used.add(r.xref);
      this.count("xrefsAdded");
    }
  }

  file7(file: GedcomFile): void {
    for (const record of file.records) {
      if (record.tag === "HEAD") {
        this.head(record);
        continue;
      }
      if (record.tag === "TRLR" || record.tag.startsWith("_")) continue;
      if (record.tag === "SNOTE") {
        record.tag = "NOTE";
        this.count("sharedNotes");
        this.textWithMime(record);
      }
      this.children(record);
    }
    this.xrefs(file);
  }
}

/**
 * Wandelt eine GEDCOM-7-Datei in GEDCOM 5.5.1 um. Der Text muss bereits
 * dekodiert sein (GEDCOM 7 ist immer UTF-8).
 */
export function importGedcom7(text: string): Gedcom7Import {
  const version = gedcomVersion(text) ?? "7.0";
  const file = parseGedcom(text);
  const eol = file.records[0]?.eol || "\n";
  convertEscapes({ level: -1, tag: "", eol, children: file.records });
  const converter = new Converter(eol);
  converter.file7(file);
  return { gedcom: serializeGedcom(file), version, changes: converter.changes };
}
