/**
 * Export nach GEDCOM 7 (PLAN-ERWEITERUNGEN 2): Ein Stammbaum in GEDCOM 5.5.1,
 * dem Speicherformat von Stemmly, wird für die Weitergabe in GEDCOM 7.0
 * umgewandelt. Gegenstück zu `importGedcom7`.
 *
 * Grundlage: „The FamilySearch GEDCOM Specification“ 7.0 und die
 * Umstiegshinweise unter https://gedcom.io/migrate (eingebettete Quellen und
 * Medien → Datensätze, `RELA` → `ROLE`, `RIN`/`AFN`/`RFN` → `EXID`,
 * Doppeljahre → `PHRASE` …).
 *
 * Herstellerangaben (`_TAG`) bleiben unverändert; in GEDCOM 7 sind
 * undokumentierte Erweiterungen erlaubt. Angaben, die der Import aus GEDCOM 7
 * mit „_“ aufbewahrt hat (`_UID`, `_EXID`, `_CROP` …), werden wieder zu den
 * Angaben von GEDCOM 7.
 */

import { decodeValue, parseGedcom, type GedcomFile, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { makeNode } from "./edit";
import { GEDCOM551_LANGUAGES, resolveDualYear } from "./gedcom7";

/** Art einer Umwandlung beim Export (für den Bericht und die Tests). */
export type Gedcom7ExportChange =
  /** `NOTE`-Datensatz bzw. -Verweis → `SNOTE` */
  | "sharedNotes"
  /** Datum: Kalender, „B.C.“, Doppeljahr, `INT`, Beschreibung in Klammern */
  | "dates"
  /** Altersangabe: Schreibweise oder `CHILD`/`INFANT`/`STILLBORN` */
  | "ages"
  /** Dateipfad → URI, Dateiendung → Medientyp (MIME) */
  | "mediaFiles"
  /** eingebettetes Foto/Medium → Medien-Datensatz */
  | "mediaRecords"
  /** Quellenangabe ohne Datensatz → Quellen-Datensatz */
  | "sourceRecords"
  /** Aufzählungswert in die GEDCOM-7-Schreibweise (`birth` → `BIRTH` …) */
  | "enumerations"
  /** Beziehung `RELA` → Rolle `ROLE` */
  | "associations"
  /** `RIN`, `AFN`, `RFN` → `EXID` */
  | "identifiers"
  /** Alias als Text, `ROMN`/`FONE` → Name bzw. Umschrift `TRAN` */
  | "names"
  /** Herstellerangabe aus dem GEDCOM-7-Import wieder als GEDCOM-7-Angabe */
  | "extensions"
  /** Kennung eines Datensatzes passte nicht zu GEDCOM 7 */
  | "xrefs"
  /** Verweis auf einen fehlenden Datensatz → `@VOID@` */
  | "voidPointers";

/** Was GEDCOM 7 nicht mehr kennt und beim Export entfällt. */
export type Gedcom7ExportLoss =
  /** Einsendung (`SUBN`) für Ancestral File/TempleReady */
  | "submissions"
  /** in die Datei eingebettete Bilddaten (`BLOB`) */
  | "embeddedMedia"
  /** Geschlecht außerhalb von M, F, X, U → U */
  | "sex";

export interface Gedcom7Export {
  /** Text in GEDCOM 7.0 (UTF-8, ohne `CONC`). */
  gedcom: string;
  /** Umwandlungen mit Anzahl. */
  changes: Partial<Record<Gedcom7ExportChange, number>>;
  /** Entfallene Angaben mit Anzahl. */
  lost: Partial<Record<Gedcom7ExportLoss, number>>;
}

// --- Tabellen ---

const MONTHS: Record<string, Set<string>> = {
  GREGORIAN: new Set(["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]),
  JULIAN: new Set(["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]),
  FRENCH_R: new Set(["VEND", "BRUM", "FRIM", "NIVO", "PLUV", "VENT", "GERM", "FLOR", "PRAI", "MESS", "THER", "FRUC", "COMP"]),
  HEBREW: new Set(["TSH", "CSH", "KSL", "TVT", "SHV", "ADR", "ADS", "NSN", "IYR", "SVN", "TMZ", "AAV", "ELL"]),
};

/** Kalender-Escape in 5.5.1 → Kalender in GEDCOM 7 ("" = gregorianisch, entfällt). */
const CALENDARS_551: Record<string, string> = {
  GREGORIAN: "",
  JULIAN: "JULIAN",
  HEBREW: "HEBREW",
  "FRENCH R": "FRENCH_R",
  ROMAN: "_ROMAN",
  UNKNOWN: "_UNKNOWN",
};

const NAME_TYPES = new Set(["AKA", "BIRTH", "IMMIGRANT", "MAIDEN", "MARRIED", "PROFESSIONAL"]);
const PEDIGREES = new Set(["ADOPTED", "BIRTH", "FOSTER", "SEALING"]);
const CHILD_STATUS = new Set(["CHALLENGED", "DISPROVEN", "PROVEN"]);
const MEDIA_TYPES = new Set([
  "AUDIO", "BOOK", "CARD", "ELECTRONIC", "FICHE", "FILM", "MAGAZINE", "MANUSCRIPT", "MAP", "NEWSPAPER", "PHOTO",
  "TOMBSTONE", "VIDEO",
]);
const ROLES = new Set([
  "CHIL", "CLERGY", "FATH", "FRIEND", "GODP", "HUSB", "MOTH", "MULTIPLE", "NGHBR", "OFFICIATOR", "PARENT", "SPOU",
  "WIFE", "WITN",
]);
const LDS_TAGS = new Set(["BAPL", "CONL", "ENDL", "INIL", "SLGC", "SLGS"]);

/** Bezeichnungen der Rollen (wie beim Import), um `RELA`-Texte zuzuordnen. */
const ROLE_LABELS: Record<string, string[]> = {
  CHIL: ["Kind", "Child"], CLERGY: ["Geistlicher", "Clergy"], FATH: ["Vater", "Father"], FRIEND: ["Freund", "Friend"],
  GODP: ["Pate", "Godparent"], HUSB: ["Ehemann", "Husband"], MOTH: ["Mutter", "Mother"],
  MULTIPLE: ["Mehrlingsgeschwister", "Multiple birth sibling"], NGHBR: ["Nachbar", "Neighbor"],
  OFFICIATOR: ["Amtsperson", "Officiator"], PARENT: ["Elternteil", "Parent"], SPOU: ["Ehepartner", "Spouse"],
  WIFE: ["Ehefrau", "Wife"], WITN: ["Zeuge", "Witness"],
};

/** Dateiendung (`FORM` in 5.5.1) → Medientyp. */
const EXTENSION_MIME: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", jpe: "image/jpeg", png: "image/png", gif: "image/gif", bmp: "image/bmp",
  tif: "image/tiff", tiff: "image/tiff", webp: "image/webp", heic: "image/heic", svg: "image/svg+xml",
  pcx: "image/vnd.zbrush.pcx", ole: "application/ole", pdf: "application/pdf", txt: "text/plain",
  htm: "text/html", html: "text/html", ged: "text/vnd.familysearch.gedcom", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", mp4: "video/mp4",
  mpg: "video/mpeg", mpeg: "video/mpeg", mov: "video/quicktime", webm: "video/webm", avi: "video/x-msvideo",
};

/** Umschrift: `TYPE` von `ROMN`/`FONE` → Sprach-Tag (gedcom.io/migrate). */
const TRANSLITERATIONS: Record<string, string> = {
  hangul: "ko-hang", kana: "ja-hrkt", pinyin: "und-Latn-pinyin", romaji: "ja-Latn", wadegiles: "zh-Latn-wadegile",
};

/** Herstellerangaben aus dem Import (`gedcom7.ts`), die wieder zu GEDCOM 7 werden. */
const FROM_IMPORT = new Set(["UID", "EXID", "CREA", "SDATE", "NO", "SCHMA", "CROP", "TRAN", "INIL", "MIME", "PHRASE", "LANG"]);

/** Verweise, die der Import als `@VOID@` mit Unterangaben zu `_TAG` gemacht hat. */
const VOID_FROM_IMPORT = new Set(["FAMC", "FAMS", "CHIL", "HUSB", "WIFE", "ASSO", "ALIA", "SUBM", "OBJE", "SNOTE"]);

/** Typ-URIs für `EXID` anstelle von `RIN`, `AFN`, `RFN`. */
export const EXID_TYPE_RIN = "https://gedcom.io/terms/v7/RIN";
export const EXID_TYPE_AFN = "https://gedcom.io/terms/v7/AFN";
export const EXID_TYPE_RFN = "https://gedcom.io/terms/v7/RFN";

const XREF_RE = /^@[A-Z0-9_]+@$/;
const isPointer = (value: string | undefined) => !!value && /^@[^@#][^@]*@$/.test(value);

// --- Werte ---

/** Ein einzelnes Datum ohne Schlüsselwort (`[Kalender] [[Tag] Monat] Jahr [Epoche]`) gültig? */
function validDate(tokens: string[]): boolean {
  let i = 0;
  let calendar = "GREGORIAN";
  if (tokens[i] && (tokens[i] in MONTHS || /^_[A-Z0-9_]+$/.test(tokens[i])) && tokens.length > 1) {
    calendar = tokens[i++];
  }
  const months = MONTHS[calendar];
  const isMonth = (t: string | undefined) => !!t && (months ? months.has(t) : /^[A-Z_][A-Z0-9_]*$/.test(t)) || /^_[A-Z0-9_]+$/.test(t ?? "");
  const rest = tokens.slice(i);
  let epoch = false;
  if (rest.length > 1 && (rest[rest.length - 1] === "BCE" || /^_[A-Z0-9_]+$/.test(rest[rest.length - 1]))) {
    epoch = true;
    rest.pop();
  }
  if (epoch && rest.length === 0) return false;
  const year = rest.pop();
  if (!year || !/^\d+$/.test(year)) return false;
  if (rest.length === 0) return true;
  const month = rest.pop();
  if (!isMonth(month)) return false;
  if (rest.length === 0) return true;
  const day = rest.pop()!;
  const maxDay = calendar === "GREGORIAN" || calendar === "JULIAN" ? 31 : 30;
  return rest.length === 0 && /^\d{1,2}$/.test(day) && Number(day) >= 1 && Number(day) <= maxDay;
}

/** Datumswert (ohne `INT`/Beschreibung) nach GEDCOM 7 gültig? */
function validDateValue(value: string): boolean {
  if (value === "") return true;
  const t = value.split(" ");
  const kw = t[0];
  const and = t.indexOf("AND");
  const to = t.indexOf("TO");
  if (kw === "BET") return and > 1 && validDate(t.slice(1, and)) && validDate(t.slice(and + 1));
  if (kw === "FROM") return to < 0 ? validDate(t.slice(1)) : to > 1 && validDate(t.slice(1, to)) && validDate(t.slice(to + 1));
  if (["TO", "AFT", "BEF", "ABT", "CAL", "EST"].includes(kw)) return validDate(t.slice(1));
  return validDate(t);
}

/**
 * Datumswert 5.5.1 → GEDCOM 7: Kalender ohne Escape, „B.C.“ → „BCE“,
 * Doppeljahr → späteres Jahr, `INT … (…)` und `(…)` → Datum + `PHRASE`.
 * Was GEDCOM 7 nicht als Datum lesen kann, steht danach nur in `phrase`.
 */
export function convertDate551(raw: string): { date: string; phrase?: string } {
  const text = raw.trim().replace(/\s+/g, " ");
  if (text === "") return { date: "" };
  const only = /^\((.*)\)$/.exec(text);
  if (only) return { date: "", phrase: only[1].trim() || undefined };
  let core = text;
  let phrase: string | undefined;
  const int = /^INT\s+(.*?)\s*\((.*)\)$/i.exec(text);
  if (int) {
    core = int[1];
    phrase = int[2].trim() || undefined;
  } else if (/^INT\s/i.test(text)) {
    core = text.slice(4);
  }
  let dual = false;
  const tokens = core
    .replace(/@#D([^@]+)@/gi, (_m, cal: string) => {
      const name = cal.trim().toUpperCase();
      const ext = name.startsWith("_") ? name : `_${name}`;
      return ` ${CALENDARS_551[name] ?? ext.replace(/[^A-Z0-9_]+/g, "_")} `;
    })
    .replace(/\(?\bB\.?\s?C\.?(?=\s|\)|$)\)?/gi, " BCE ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const year = resolveDualYear(tok);
      if (year) {
        dual = true;
        return year;
      }
      return /^[a-z]+$/i.test(tok) ? tok.toUpperCase() : tok;
    });
  const date = tokens.join(" ");
  if (!validDateValue(date)) return { date: "", phrase: phrase ? `${core.trim()} (${phrase})` : text };
  if (dual && !phrase) phrase = core.trim();
  return { date, phrase };
}

/** Altersangabe 5.5.1 → GEDCOM 7 (Schreibweise, `CHILD`/`INFANT`/`STILLBORN`). */
export function convertAge551(raw: string): { age: string; phrase?: string } {
  const text = raw.trim();
  const word = text.toUpperCase();
  if (word === "CHILD") return { age: "< 8y", phrase: "Child" };
  if (word === "INFANT") return { age: "< 1y", phrase: "Infant" };
  if (word === "STILLBORN") return { age: "0y", phrase: "Stillborn" };
  const m = /^([<>])?\s*(.*)$/.exec(text)!;
  const parts = m[2].toLowerCase().split(/\s+/).filter(Boolean);
  const order = "ymwd";
  let last = -1;
  const ok =
    parts.length > 0 &&
    parts.every((p) => {
      const u = /^\d+([ymwd])$/.exec(p);
      if (!u || order.indexOf(u[1]) <= last) return false;
      last = order.indexOf(u[1]);
      return true;
    });
  if (!ok) return { age: "", phrase: text || undefined };
  return { age: (m[1] ? `${m[1]} ` : "") + parts.join(" ") };
}

/** Pfad aus 5.5.1 → URI-Referenz in GEDCOM 7. */
export function fileRef551to7(path: string): string {
  const p = path.trim();
  const enc = (s: string) => encodeURI(s).replace(/#/g, "%23").replace(/\?/g, "%3F");
  if (/^[a-z]:[\\/]/i.test(p)) return `file:///${enc(p.replace(/\\/g, "/"))}`; // c:\… → file:///c:/…
  const unc = /^(?:\\\\|\/\/)([^\\/]+)(.*)$/.exec(p);
  if (unc) return `file://${unc[1]}${enc(unc[2].replace(/\\/g, "/"))}`;
  if (p.startsWith("/")) return `file://${enc(p)}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(p)) return p; // http, https, mailto …
  const rel = enc(p.replace(/\\/g, "/"));
  // „a:b/…“ sähe wie eine Adresse aus
  return /^[^/]*:/.test(rel) ? `./${rel}` : rel;
}

/** Medientyp für `FORM`: Dateiendung → MIME, ersatzweise aus dem Dateinamen. */
export function mediaType551to7(form: string | undefined, path: string): string {
  const f = (form ?? "").trim().toLowerCase();
  if (f.includes("/")) return f;
  const known = EXTENSION_MIME[f.replace(/^\./, "")];
  if (known) return known;
  const ext = /\.([a-z0-9]{1,5})$/i.exec(path.split(/[?#]/)[0])?.[1]?.toLowerCase();
  return (ext && EXTENSION_MIME[ext]) || "application/octet-stream";
}

/** Sprachname aus 5.5.1 → Sprach-Tag; undefined, wenn unbekannt. */
export function languageTag(name: string): string | undefined {
  const n = name.trim().toLowerCase();
  const hit = Object.entries(GEDCOM551_LANGUAGES).find(([, v]) => v.toLowerCase() === n);
  if (hit) return hit[0];
  return /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(name.trim()) ? name.trim() : undefined;
}

// --- Umwandlung ---

class Exporter {
  readonly changes: Partial<Record<Gedcom7ExportChange, number>> = {};
  readonly lost: Partial<Record<Gedcom7ExportLoss, number>> = {};
  /** Knoten, deren Wert ein Verweis ist (wird nicht als Text kodiert). */
  readonly pointers = new WeakSet<GedcomNode>();
  /** neue Datensätze (Medien, Quellen), kommen vor `TRLR` */
  readonly added: GedcomNode[] = [];
  private readonly used: Set<string>;
  private readonly mediaByKey = new Map<string, string>();
  private readonly sourceByKey = new Map<string, string>();
  private rinType = EXID_TYPE_RIN;

  constructor(
    private readonly gedcom: GedcomFile,
    private readonly eol: string,
  ) {
    this.used = new Set(gedcom.records.map((r) => r.xref).filter((x): x is string => !!x));
  }

  count(kind: Gedcom7ExportChange, n = 1): void {
    this.changes[kind] = (this.changes[kind] ?? 0) + n;
  }

  lose(kind: Gedcom7ExportLoss, n = 1): void {
    this.lost[kind] = (this.lost[kind] ?? 0) + n;
  }

  node(level: number, tag: string, value?: string, pointer = false): GedcomNode {
    const n = { ...makeNode(level, tag, value), eol: this.eol };
    if (pointer) this.pointers.add(n);
    return n;
  }

  /** Text mit Zeilenumbrüchen als Wert + `CONT`-Kinder (vorne). */
  setText(node: GedcomNode, text: string): void {
    const lines = text.split("\n");
    node.value = lines[0];
    node.trail = undefined;
    node.children = [
      ...lines.slice(1).map((l) => this.node(node.level + 1, "CONT", l)),
      ...node.children.filter((c) => c.tag !== "CONT" && c.tag !== "CONC"),
    ];
  }

  /** Neue, freie Kennung, z. B. `@O3@`. */
  xref(prefix: string): string {
    let n = 1;
    while (this.used.has(`@${prefix}${n}@`)) n++;
    const x = `@${prefix}${n}@`;
    this.used.add(x);
    return x;
  }

  /** Setzt die Ebenen eines Teilbaums neu. */
  relevel(node: GedcomNode, level: number): GedcomNode {
    node.level = level;
    for (const c of node.children) this.relevel(c, level + 1);
    return node;
  }

  /** Text des Werts samt `CONT`. */
  textOf(node: GedcomNode): string {
    return [node.value ?? "", ...node.children.filter((c) => c.tag === "CONT").map((c) => c.value ?? "")].join("\n");
  }

  // --- 1. Zeilen: CONC zusammenfügen, @-Schreibweise lesen ---

  /** Fügt `CONC` an, macht aus eingebetteten Umbrüchen `CONT`, dekodiert `@@`. */
  lines(node: GedcomNode): void {
    if (isPointer(node.value)) this.pointers.add(node);
    const hasCont = !!node.trail || node.children.some((c) => c.tag === "CONC" || c.tag === "CONT");
    if (hasCont && !this.pointers.has(node)) {
      let text = (node.value ?? "") + (node.trail ?? "");
      for (const c of node.children) {
        if (c.tag === "CONC") text += (c.value ?? "") + (c.trail ?? "");
        else if (c.tag === "CONT") text += "\n" + (c.value ?? "") + (c.trail ?? "");
      }
      const wasUndefined = node.value === undefined && text === "";
      this.setText(node, decodeValue(text.replace(/\r\n|\r|\n/g, "\n")));
      if (wasUndefined) node.value = undefined;
    } else if (node.value !== undefined && !this.pointers.has(node)) {
      node.value = decodeValue(node.value);
    }
    for (const c of node.children) if (c.tag !== "CONT") this.lines(c);
  }

  // --- 2. Kennungen ---

  /** Kennungen nach GEDCOM 7 (`@[A-Z0-9_]+@`); Verweise ins Leere → `@VOID@`. */
  xrefs(): void {
    const map = new Map<string, string>();
    for (const r of this.gedcom.records) {
      if (!r.xref || (XREF_RE.test(r.xref) && r.xref !== "@VOID@")) continue;
      let x = `@${r.xref.slice(1, -1).toUpperCase().replace(/[^A-Z0-9_]/g, "_")}@`;
      if (x === "@VOID@" || this.used.has(x)) x = this.xref(r.tag === "INDI" ? "I" : r.tag === "FAM" ? "F" : "X");
      this.used.add(x);
      map.set(r.xref, x);
      r.xref = x;
      this.count("xrefs");
    }
    const exists = new Set(this.gedcom.records.map((r) => r.xref));
    const walk = (n: GedcomNode, vendor: boolean) => {
      if (this.pointers.has(n) && n.value) {
        const target = map.get(n.value) ?? n.value;
        if (exists.has(target) || vendor || target === "@VOID@") n.value = target;
        else {
          n.value = "@VOID@";
          this.count("voidPointers");
        }
      }
      for (const c of n.children) walk(c, vendor || c.tag.startsWith("_"));
    };
    for (const r of this.gedcom.records) walk(r, r.tag.startsWith("_"));
  }

  // --- 3. Angaben ---

  /** Aufzählungswert: bekannte groß, sonst `OTHER` + `PHRASE`. */
  enumeration(node: GedcomNode, known: Set<string>): void {
    const v = (node.value ?? "").trim();
    if (v === "") return;
    const up = v.toUpperCase();
    if (known.has(up) || up === "OTHER") {
      if (up !== v) this.count("enumerations");
      node.value = up;
      return;
    }
    node.value = "OTHER";
    node.children = node.children.filter((c) => c.tag !== "CONT");
    node.children.unshift(this.node(node.level + 1, "PHRASE", v));
    this.count("enumerations");
  }

  /** Rolle aus einem Text (z. B. `RELA Pate`): bekannte Rolle oder `OTHER`. */
  role(text: string): { code: string; phrase?: string } {
    const t = text.trim();
    const up = t.toUpperCase();
    if (ROLES.has(up)) return { code: up };
    const hit = Object.entries(ROLE_LABELS).find(([, labels]) => labels.some((l) => l.toLowerCase() === t.toLowerCase()));
    // Bezeichnung der Rolle (z. B. „Pate“): ohne Beschreibung, der Import übersetzt sie wieder
    if (hit) return { code: hit[0] };
    return { code: "OTHER", phrase: t };
  }

  roleNode(level: number, text: string): GedcomNode {
    const { code, phrase } = this.role(text);
    const n = this.node(level, "ROLE", code);
    if (phrase) n.children.push(this.node(level + 1, "PHRASE", phrase));
    return n;
  }

  date(node: GedcomNode, parentTag: string): void {
    const before = node.value ?? "";
    if (parentTag === "CHAN" || parentTag === "HEAD" || parentTag === "CREA") {
      node.value = before.trim().toUpperCase().replace(/\s+/g, " ");
      return;
    }
    const { date, phrase } = convertDate551(before);
    if (date === before && !phrase) return;
    node.value = date;
    if (phrase) {
      node.children = node.children.filter((c) => c.tag !== "PHRASE" && c.tag !== "_PHRASE");
      node.children.push(this.node(node.level + 1, "PHRASE", phrase));
    }
    this.count("dates");
  }

  age(node: GedcomNode): void {
    const before = node.value ?? "";
    const { age, phrase } = convertAge551(before);
    if (age === before && !phrase) return;
    node.value = age;
    if (phrase) node.children.push(this.node(node.level + 1, "PHRASE", phrase));
    this.count("ages");
  }

  /** `RIN`, `AFN`, `RFN` → `EXID` mit Typ-URI. */
  identifier(node: GedcomNode): void {
    const value = (node.value ?? "").trim();
    let type = this.rinType;
    let id = value;
    if (node.tag === "AFN") type = EXID_TYPE_AFN;
    else if (node.tag === "RFN") {
      const m = /^([^:]+):(.+)$/.exec(value);
      type = m ? `${EXID_TYPE_RFN}#${encodeURIComponent(m[1])}` : EXID_TYPE_RFN;
      if (m) id = m[2];
    }
    node.tag = "EXID";
    node.value = id;
    node.children = [this.node(node.level + 1, "TYPE", type)];
    this.count("identifiers");
  }

  /** `FILE` eines Medien-Datensatzes: URI, `FORM` als Medientyp, `TYPE` → `MEDI`. */
  file(node: GedcomNode): void {
    const path = node.value ?? "";
    node.value = fileRef551to7(path);
    let form = node.children.find((c) => c.tag === "FORM");
    if (!form) {
      form = this.node(node.level + 1, "FORM");
      node.children.unshift(form);
    }
    form.value = mediaType551to7(form.value, path);
    for (const t of form.children) {
      if (t.tag === "TYPE" || t.tag === "MEDI") {
        t.tag = "MEDI";
        this.enumeration(t, MEDIA_TYPES);
      }
    }
    this.count("mediaFiles");
  }

  /**
   * Medien-Datensatz: `FILE` umwandeln; `FORM` und `TITL` aus 5.5 (auf Ebene
   * des Datensatzes) unter die Datei; eingebettete Bilddaten entfallen.
   */
  mediaRecord(record: GedcomNode): void {
    const files = record.children.filter((c) => c.tag === "FILE");
    const looseForm = record.children.find((c) => c.tag === "FORM");
    const looseTitle = record.children.find((c) => c.tag === "TITL");
    const blob = record.children.filter((c) => c.tag === "BLOB");
    if (blob.length) this.lose("embeddedMedia", blob.length);
    const first = files[0];
    if (first) {
      if (looseForm && !first.children.some((c) => c.tag === "FORM")) first.children.unshift(this.relevel(looseForm, first.level + 1));
      if (looseTitle && !first.children.some((c) => c.tag === "TITL")) first.children.push(this.relevel(looseTitle, first.level + 1));
    }
    const moved = new Set(first ? [looseForm, looseTitle] : []);
    record.children = record.children.filter((c) => c.tag !== "BLOB" && !moved.has(c));
    for (const f of record.children.filter((c) => c.tag === "FILE")) this.file(f);
  }

  /**
   * Eingebettetes Medium (`OBJE` ohne Verweis) → Medien-Datensatz + Verweis.
   * false: ohne Datei, bleibt als Herstellerangabe `_OBJE` stehen.
   */
  embeddedMedia(node: GedcomNode): boolean {
    const keep = node.children.filter((c) => c.tag.startsWith("_"));
    const move = node.children.filter((c) => !c.tag.startsWith("_"));
    if (!move.some((c) => c.tag === "FILE")) {
      if (move.some((c) => c.tag === "BLOB")) this.lose("embeddedMedia");
      node.tag = "_OBJE";
      return false;
    }
    const record = this.node(0, "OBJE");
    record.children = move.map((c) => this.relevel(c, 1));
    this.mediaRecord(record);
    this.children(record);
    const key = JSON.stringify(serializeGedcom({ records: [record], hasBom: false }));
    let xref = this.mediaByKey.get(key);
    if (!xref) {
      xref = this.xref("O");
      record.xref = xref;
      this.mediaByKey.set(key, xref);
      this.added.push(record);
    }
    node.value = xref;
    this.pointers.add(node);
    node.children = keep;
    this.count("mediaRecords");
    return true;
  }

  /** Quellenangabe ohne Datensatz → Quellen-Datensatz mit Titel und Text. */
  embeddedSource(node: GedcomNode): void {
    const title = this.textOf(node);
    const texts = node.children.filter((c) => c.tag === "TEXT");
    const record = this.node(0, "SOUR");
    const titl = this.node(1, "TITL");
    this.setText(titl, title);
    record.children = [titl, ...texts.map((t) => this.relevel(t, 1))];
    const key = serializeGedcom({ records: [record], hasBom: false });
    let xref = this.sourceByKey.get(key);
    if (!xref) {
      xref = this.xref("S");
      record.xref = xref;
      this.sourceByKey.set(key, xref);
      this.added.push(record);
    }
    node.value = xref;
    this.pointers.add(node);
    node.children = node.children.filter((c) => c.tag !== "CONT" && c.tag !== "TEXT");
    this.count("sourceRecords");
  }

  /** `ROMN`/`FONE` → `TRAN` mit Sprach-Tag (sonst Herstellerangabe). */
  transliteration(node: GedcomNode): void {
    const type = node.children.find((c) => c.tag === "TYPE");
    const lang = TRANSLITERATIONS[(type?.value ?? "").trim().toLowerCase()];
    if (!lang) {
      node.tag = `_${node.tag}`;
      return;
    }
    node.tag = "TRAN";
    node.children = node.children.filter((c) => c !== type);
    node.children.push(this.node(node.level + 1, "LANG", lang));
    this.count("names");
  }

  children(parent: GedcomNode): void {
    const out: GedcomNode[] = [];
    for (const c of parent.children) if (this.child(c, parent)) out.push(c);
    parent.children = out;
  }

  /** Bearbeitet eine Angabe; false = entfernen. */
  child(node: GedcomNode, parent: GedcomNode): boolean {
    const tag = node.tag;
    const parentTag = parent.tag;
    if (tag === "CONT") return true;
    if (tag.startsWith("_")) {
      if (node.value === undefined && node.children.length && VOID_FROM_IMPORT.has(tag.slice(1))) {
        // `ASSO @VOID@` mit Rolle o. Ä. aus GEDCOM 7: Inhalt ist unverändert GEDCOM 7
        node.tag = tag.slice(1);
        node.value = "@VOID@";
        this.pointers.add(node);
        this.count("voidPointers");
      } else if (FROM_IMPORT.has(tag.slice(1))) {
        node.tag = tag.slice(1);
        this.count("extensions");
      }
      return true;
    }
    const pointer = this.pointers.has(node);

    switch (tag) {
      case "NOTE":
        if (pointer) {
          node.tag = "SNOTE";
          this.count("sharedNotes");
        }
        break;
      case "DATE":
        this.date(node, parentTag);
        break;
      case "AGE":
        this.age(node);
        break;
      case "SEX": {
        const v = (node.value ?? "").trim().toUpperCase();
        const sex = /^[MFXU]/.test(v) ? v[0] : "U";
        if (sex !== node.value) {
          if (!/^[MFXU]/.test(v)) this.lose("sex");
          node.value = sex;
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
          node.value = node.value.trim().toUpperCase().replace("DNS/CAN", "DNS_CAN").replace("PRE-1970", "PRE_1970");
        }
        break;
      case "MEDI":
        this.enumeration(node, MEDIA_TYPES);
        break;
      case "RESN": {
        const values = (node.value ?? "")
          .split(/[,\s]+/)
          .map((v) => v.trim().toUpperCase())
          .filter((v) => ["CONFIDENTIAL", "LOCKED", "PRIVACY"].includes(v));
        if (!values.length) {
          node.tag = "_RESN";
          return true;
        }
        node.value = values.join(", ");
        break;
      }
      case "RELA":
        if (parentTag === "ASSO") {
          const role = this.roleNode(node.level, this.textOf(node));
          Object.assign(node, { tag: role.tag, value: role.value, children: [...role.children, ...node.children.filter((c) => c.tag !== "CONT")] });
          this.count("associations");
        }
        break;
      case "ASSO":
        if (!node.children.some((c) => c.tag === "RELA" || c.tag === "ROLE")) {
          node.children.unshift(this.node(node.level + 1, "ROLE", "OTHER"));
          this.count("associations");
        }
        break;
      case "ROLE":
        if (parentTag === "EVEN") {
          const v = (node.value ?? "").trim();
          const text = /^\((.*)\)$/.exec(v)?.[1];
          if (text !== undefined) {
            const role = this.roleNode(node.level, text);
            node.value = role.value;
            node.children.unshift(...role.children);
            this.count("enumerations");
          } else if (!ROLES.has(v.toUpperCase()) && v.toUpperCase() !== "OTHER") {
            // eigene Rollen wie PRIN als Erweiterungswert, freier Text als OTHER
            if (/^[A-Za-z0-9_]+$/.test(v)) node.value = `_${v.toUpperCase().replace(/^_/, "")}`;
            else {
              node.value = "OTHER";
              node.children.unshift(this.node(node.level + 1, "PHRASE", v));
            }
            this.count("enumerations");
          } else node.value = v.toUpperCase();
        }
        break;
      case "OBJE":
        if (!pointer && !this.embeddedMedia(node)) return true;
        break;
      case "SOUR":
        if (!pointer) this.embeddedSource(node);
        break;
      case "REPO":
        if (!pointer) {
          node.value = "@VOID@";
          this.pointers.add(node);
          this.count("voidPointers");
        }
        break;
      case "ALIA":
        if (!pointer) {
          node.tag = "NAME";
          node.children = node.children.filter((c) => c.tag !== "TYPE");
          node.children.push(this.node(node.level + 1, "TYPE", "AKA"));
          this.count("names");
          return true;
        }
        break;
      case "ROMN":
      case "FONE":
        this.transliteration(node);
        return true;
      case "RIN":
      case "AFN":
      case "RFN":
        this.identifier(node);
        return true;
      case "WAC":
        node.tag = "INIL";
        break;
      case "LANG":
        if (parentTag === "SUBM" || parentTag === "HEAD") {
          const lang = languageTag(node.value ?? "");
          if (lang) node.value = lang;
          else node.tag = "_LANG";
          return true;
        }
        break;
      case "SUBN":
        return false;
    }
    this.children(node);
    return true;
  }

  /** Dateikopf: `GEDC.VERS 7.0`, ohne `CHAR`, `FILE`, `SUBN`, `GEDC.FORM`. */
  head(head: GedcomNode): void {
    const product = head.children.find((c) => c.tag === "SOUR")?.value?.trim();
    if (product) this.rinType = `${EXID_TYPE_RIN}#${encodeURIComponent(product)}`;
    head.children = head.children.filter((c) => !["GEDC", "CHAR", "FILE", "SUBN"].includes(c.tag));
    const gedc = this.node(1, "GEDC");
    gedc.children.push(this.node(2, "VERS", "7.0"));
    head.children.unshift(gedc);
    for (const c of head.children) {
      if (c === gedc) continue;
      if (c.tag === "LANG") this.child(c, head);
      else if (c.tag === "DATE") this.date(c, "HEAD");
      else if (c.tag.startsWith("_") && FROM_IMPORT.has(c.tag.slice(1))) this.child(c, head);
      else if (c.tag === "NOTE" || c.tag === "SUBM" || c.tag === "PLAC") this.child(c, head);
    }
  }

  run(): void {
    const records = this.gedcom.records;
    for (const r of records) this.lines(r);
    this.xrefs();
    const head = records.find((r) => r.tag === "HEAD");
    if (head) this.head(head);
    const kept: GedcomNode[] = [];
    for (const record of records) {
      if (record.tag === "SUBN") {
        this.lose("submissions");
        continue;
      }
      kept.push(record);
      if (record === head || record.tag === "TRLR" || record.tag.startsWith("_")) continue;
      if (record.tag === "NOTE") {
        record.tag = "SNOTE";
        this.count("sharedNotes");
      }
      if (record.tag === "OBJE") this.mediaRecord(record);
      this.children(record);
    }
    // neue Datensätze vor TRLR
    const trlr = kept.findIndex((r) => r.tag === "TRLR");
    kept.splice(trlr < 0 ? kept.length : trlr, 0, ...this.added);
    this.gedcom.records = kept;
    this.encode();
  }

  /** @-Schreibweise von GEDCOM 7: nur ein `@` am Anfang wird verdoppelt. */
  encode(): void {
    const walk = (n: GedcomNode) => {
      if (n.value !== undefined && !this.pointers.has(n) && n.value.startsWith("@")) n.value = `@${n.value}`;
      // GEDCOM 7 kennt keinen leeren Wert hinter einem Leerzeichen
      if (n.value === "") n.value = undefined;
      for (const c of n.children) walk(c);
    };
    for (const r of this.gedcom.records) walk(r);
  }
}

/**
 * Wandelt einen Stammbaum in GEDCOM 5.5.1 (Text, bereits dekodiert) in
 * GEDCOM 7.0 um. Zeilenenden bleiben wie in der Quelle; geschrieben wird
 * UTF-8 ohne Byte-Order-Mark.
 */
export function exportGedcom7(text: string): Gedcom7Export {
  const file = parseGedcom(text);
  file.hasBom = false;
  const eol = file.records[0]?.eol || "\n";
  // die letzte Zeile der Quelle hat kein Zeilenende; neue Datensätze davor brauchen eins
  for (const r of file.records) if (!r.eol) r.eol = eol;
  // Leerzeilen am Dateiende hängen als Folgetext an der letzten Zeile
  const lastLine = (n: GedcomNode): GedcomNode => (n.children.length ? lastLine(n.children[n.children.length - 1]) : n);
  const tail = file.records.length ? lastLine(file.records[file.records.length - 1]) : undefined;
  if (tail?.trail && /^[\r\n\s]*$/.test(tail.trail)) tail.trail = undefined;
  const exporter = new Exporter(file, eol);
  exporter.run();
  const end = file.records.length ? lastLine(file.records[file.records.length - 1]) : undefined;
  if (end && !end.eol) end.eol = eol;
  return { gedcom: serializeGedcom(file), changes: exporter.changes, lost: exporter.lost };
}
