/**
 * Suchen und Ersetzen im ganzen Stammbaum (Plan 14): Treffer je Feld mit
 * Vorschau, Auswahl je Treffer, Ersetzen in einem Schritt.
 *
 * Durchsucht werden Textangaben (Namen, Orte, Berufe, Notizen, Quellen …),
 * nicht aber Datumswerte, Verweise, Kennungen, Dateipfade und der Dateikopf.
 * Text über mehrere Zeilen (CONT/CONC) gilt als ein Feld; ersetzt wird so,
 * dass nur die betroffenen Zeilen sich ändern und die übrige Datei Zeichen
 * für Zeichen gleich bleibt.
 */
import type { GedcomModel } from "./model";
import { decodeValue, type GedcomNode } from "./parser";
import { encodeValue } from "./edit";

export type ReplaceScope = "all" | "names" | "places" | "facts" | "notes" | "sources";

export interface ReplaceOptions {
  find: string;
  replace: string;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  scope?: ReplaceScope;
}

export interface ReplaceHit {
  /** Stabil, solange sich der Baum nicht ändert: Datensatz + Weg der Indizes. */
  id: string;
  record: GedcomNode;
  node: GedcomNode;
  /** Tags vom Datensatz bis zum Feld, z. B. ["BIRT", "PLAC"]. */
  path: string[];
  scope: Exclude<ReplaceScope, "all">;
  /** Text vorher und nachher (Fortsetzungszeilen mit \n bzw. nahtlos). */
  before: string;
  after: string;
  /** Zahl der Fundstellen im Feld. */
  count: number;
}

/** Datensätze, die nicht durchsucht werden. */
const SKIP_RECORDS = new Set(["HEAD", "TRLR", "SUBM", "SUBN"]);
/** Felder ohne freien Text (oder mit eigener Bedeutung), samt Unterangaben. */
const SKIP_TAGS = new Set([
  "DATE", "TIME", "SEX", "FILE", "FORM", "MEDI", "MAP", "LATI", "LONG", "QUAY", "PEDI", "RESN", "LANG", "AGE",
  "STAT", "CHAN", "CREA", "RIN", "RFN", "AFN", "UID", "_UID", "EXID", "REFN", "_APID", "_FSFTID", "_PRIM",
  "_CROP", "CHAR", "GEDC", "VERS", "CONC", "CONT",
]);
const NAME_TAGS = new Set(["NAME", "GIVN", "SURN", "NPFX", "NSFX", "SPFX", "NICK", "_RUFNAME", "_MARNM", "_AKA", "ROMN", "FONE"]);
const PLACE_TAGS = new Set(["PLAC", "ADDR", "ADR1", "ADR2", "ADR3", "CITY", "STAE", "POST", "CTRY"]);
const NOTE_TAGS = new Set(["NOTE", "TEXT"]);
const POINTER_RE = /^@[^@#][^@]*@$/;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Suchmuster zu den Optionen; null bei leerem Suchtext. */
export function replacePattern(o: Pick<ReplaceOptions, "find" | "caseSensitive" | "wholeWord">): RegExp | null {
  const find = o.find.replace(/[\r\n]+/g, " ");
  if (!find) return null;
  const body = escapeRe(find);
  const source = o.wholeWord ? `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])` : body;
  return new RegExp(source, o.caseSensitive ? "gu" : "giu");
}

/** Bereich eines Felds (für die Auswahl „Nur in …“). */
function scopeOf(recordTag: string, path: string[]): ReplaceHit["scope"] {
  const tag = path[path.length - 1] ?? recordTag;
  if (recordTag === "SOUR" || recordTag === "REPO" || path.includes("SOUR") || tag === "PAGE") return "sources";
  if (path.length === 0 && recordTag === "NOTE") return "notes";
  if (NOTE_TAGS.has(tag)) return "notes";
  if (PLACE_TAGS.has(tag) || path.includes("ADDR")) return "places";
  if (recordTag === "INDI" && NAME_TAGS.has(tag)) return "names";
  return "facts";
}

interface Segment {
  node: GedcomNode;
  /** Trenner vor dem Segment im Gesamttext ("" bei CONC, "\n" bei CONT). */
  sep: string;
  text: string;
}

/** Zeile samt CONT/CONC-Fortsetzungen; null, wenn rohe Folgezeilen enthalten sind. */
function segmentsOf(node: GedcomNode): Segment[] | null {
  if (node.trail) return null;
  const segs: Segment[] = [{ node, sep: "", text: decodeValue(node.value ?? "") }];
  for (const c of node.children) {
    if (c.tag !== "CONC" && c.tag !== "CONT") continue;
    if (c.trail) return null;
    segs.push({ node: c, sep: c.tag === "CONT" ? "\n" : "", text: decodeValue(c.value ?? "") });
  }
  return segs;
}

function joinSegments(segs: Segment[]): string {
  return segs.map((s) => s.sep + s.text).join("");
}

/** Alle Felder mit Treffern (in Dateireihenfolge). */
export function findReplaceHits(model: GedcomModel, o: ReplaceOptions): ReplaceHit[] {
  const re = replacePattern(o);
  if (!re) return [];
  const scope = o.scope ?? "all";
  const hits: ReplaceHit[] = [];
  const visit = (record: GedcomNode, node: GedcomNode, path: string[], idx: number[]) => {
    const isRecord = node === record;
    if (!isRecord && SKIP_TAGS.has(node.tag)) return;
    if (!isRecord && node.tag === "TYPE" && (path[path.length - 2] === "NAME" || path[path.length - 2] === "FORM")) return;
    // Verweise und die Markierung „Ereignis fand statt“ (`1 DEAT Y`) sind kein Text
    const pointer = node.value !== undefined && (POINTER_RE.test(node.value.trim()) || (!isRecord && node.value.trim() === "Y"));
    if (!pointer && (node.value !== undefined || node.children.some((c) => c.tag === "CONT" || c.tag === "CONC"))) {
      const segs = segmentsOf(node);
      const fieldScope = scopeOf(record.tag, path);
      if (segs && (scope === "all" || scope === fieldScope)) {
        const before = joinSegments(segs);
        const count = before.match(re)?.length ?? 0;
        if (count > 0) {
          hits.push({
            id: `${record.xref ?? record.tag}|${idx.join(".")}`,
            record,
            node,
            path,
            scope: fieldScope,
            before,
            after: before.replace(re, () => o.replace),
            count,
          });
        }
      }
    }
    node.children.forEach((c, i) => visit(record, c, [...path, c.tag], [...idx, i]));
  };
  for (const r of model.file.records) {
    if (SKIP_RECORDS.has(r.tag)) continue;
    visit(r, r, [], []);
  }
  return hits;
}

/**
 * Ersetzt in einem Feld alle Fundstellen. Jede Fundstelle wird in ihrer
 * Zeile ersetzt; reicht sie über eine CONC-Grenze, steht der Ersatz in der
 * ersten Zeile und der Rest der Fundstelle entfällt aus den folgenden.
 */
function replaceInNode(node: GedcomNode, re: RegExp, replacement: string): boolean {
  const segs = segmentsOf(node);
  if (!segs) return false;
  const full = joinSegments(segs);
  const starts: number[] = [];
  let pos = 0;
  for (const s of segs) {
    pos += s.sep.length;
    starts.push(pos);
    pos += s.text.length;
  }
  const matches = [...full.matchAll(new RegExp(re.source, re.flags))];
  if (matches.length === 0) return false;
  const texts = segs.map((s) => s.text);
  const segAt = (p: number, end: boolean) => {
    for (let i = segs.length - 1; i >= 0; i--) {
      if (end ? starts[i] < p : starts[i] <= p) return i;
    }
    return 0;
  };
  // von hinten nach vorn, damit die Positionen der vorderen gültig bleiben
  for (const m of matches.reverse()) {
    const s = m.index!;
    const e = s + m[0].length;
    const i = segAt(s, false);
    const j = Math.max(i, segAt(e, true));
    if (i === j) {
      texts[i] = texts[i].slice(0, s - starts[i]) + replacement + texts[i].slice(e - starts[i]);
    } else {
      texts[i] = texts[i].slice(0, s - starts[i]) + replacement;
      for (let k = i + 1; k < j; k++) texts[k] = "";
      texts[j] = texts[j].slice(e - starts[j]);
    }
  }
  segs.forEach((seg, k) => {
    if (texts[k] === seg.text) return;
    seg.node.value = encodeValue(texts[k]);
    if (k > 0 && texts[k] === "" && seg.node.tag === "CONC") {
      node.children = node.children.filter((c) => c !== seg.node);
    }
  });
  return true;
}

/**
 * Ersetzt in den ausgewählten Feldern (`ids` aus findReplaceHits, ermittelt am
 * selben Stand des Baums). Liefert die Zahl der ersetzten Fundstellen.
 */
export function applyReplace(model: GedcomModel, o: ReplaceOptions, ids: Iterable<string>): number {
  const re = replacePattern(o);
  if (!re) return 0;
  const wanted = new Set(ids);
  let n = 0;
  for (const hit of findReplaceHits(model, o)) {
    if (!wanted.has(hit.id)) continue;
    if (replaceInNode(hit.node, re, o.replace)) n += hit.count;
  }
  return n;
}
