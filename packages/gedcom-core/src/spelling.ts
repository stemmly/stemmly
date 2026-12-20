/**
 * Schreibweisen vereinheitlichen (Plan 14): wiederkehrende Angaben wie Beruf,
 * Titel, Religion oder Todesursache mit Häufigkeit sammeln, ähnliche
 * Schreibweisen vorschlagen („Tagelöhner“/„Taglöhner“, „Landwirt“/„landwirt.“)
 * und Werte an allen Stellen umbenennen. Nur der Wert der betroffenen Zeile
 * ändert sich; alles andere bleibt Zeichen für Zeichen gleich.
 */
import type { GedcomModel } from "./model";
import type { GedcomNode } from "./parser";
import { fullText } from "./notes";
import { setNodeText } from "./edit";

/** Arten von Angaben, deren Schreibweisen sich vereinheitlichen lassen. */
export const SPELLING_KINDS = ["OCCU", "TITL", "RELI", "CAUS", "EDUC", "NATI"] as const;
export type SpellingKind = (typeof SPELLING_KINDS)[number];

export interface ValueUse {
  /** Person oder Familie. */
  record: GedcomNode;
  node: GedcomNode;
}

export interface ValueInfo {
  value: string;
  uses: ValueUse[];
}

const POINTER_RE = /^@[^@#][^@]*@$/;

/** Alle Werte einer Art mit ihren Verwendungen (Schlüssel = Wert wie geschrieben). */
export function collectValues(model: GedcomModel, kind: SpellingKind): Map<string, ValueInfo> {
  const out = new Map<string, ValueInfo>();
  const add = (record: GedcomNode, node: GedcomNode) => {
    if (node.value !== undefined && POINTER_RE.test(node.value.trim())) return;
    const value = fullText(node).trim();
    if (!value || value === "Y") return;
    let info = out.get(value);
    if (!info) out.set(value, (info = { value, uses: [] }));
    info.uses.push({ record, node });
  };
  const walk = (record: GedcomNode, node: GedcomNode) => {
    for (const c of node.children) {
      if (c.tag === kind) add(record, c);
      walk(record, c);
    }
  };
  for (const r of model.file.records) {
    if (r.tag !== "INDI" && r.tag !== "FAM") continue;
    // Titel nur als Merkmal der Person (sonst Titel von Quellen und Fotos)
    if (kind === "TITL") {
      if (r.tag === "INDI") for (const c of r.children) if (c.tag === "TITL") add(r, c);
    } else walk(r, r);
  }
  return out;
}

/** Vergleichsschlüssel: klein, ohne Akzente und Satzzeichen am Rand, ä → a, ß → ss. */
export function spellingKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ae/g, "a")
    .replace(/oe/g, "o")
    .replace(/ue/g, "u")
    .replace(/[\s\-–]+/g, " ")
    .replace(/^[\s.,;:!?()"'„“”]+|[\s.,;:!?()"'„“”]+$/g, "")
    .trim();
}

/** Damerau-Levenshtein-Abstand mit Abbruch über `max` (liefert dann max + 1). */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2: number[] = new Array(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    prev2.splice(0, prev2.length, ...prev);
    prev = cur;
  }
  return prev[b.length];
}

/** Weibliche Form, Mehrzahl o. Ä. – gilt nicht als andere Schreibweise. */
function isInflection(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (!long.startsWith(short)) return false;
  return ["in", "inn", "en", "n", "e", "s", "er"].includes(long.slice(short.length));
}

/** Ob zwei Schlüssel als ähnliche Schreibweise desselben Werts gelten. */
function similarKeys(a: string, b: string): boolean {
  if (a === b) return true;
  const len = Math.min(a.length, b.length);
  if (len < 5 || isInflection(a, b)) return false;
  const max = len >= 9 ? 2 : 1;
  return editDistance(a, b, max) <= max;
}

export interface SpellingSuggestion {
  /** Vorgeschlagene einheitliche Schreibweise (die häufigste). */
  target: string;
  /** Abweichende Schreibweisen, die umbenannt würden (ohne target). */
  variants: string[];
  /** Zahl der Stellen, die sich ändern würden. */
  changes: number;
  /** Stabiler Schlüssel zum Ausblenden („gehören nicht zusammen“). */
  key: string;
}

/**
 * Bevorzugte Schreibweise: häufig, ohne Satzzeichen am Rand, mit Umlauten,
 * großgeschrieben, ausgeschrieben (länger).
 */
function preferred(a: ValueInfo, b: ValueInfo): number {
  const clean = (s: string) => (/^[\s.,;:!?]|[\s.,;:!?]$/.test(s) ? 0 : 1);
  const umlaut = (s: string) => (/[äöüÄÖÜß]/.test(s) ? 1 : 0);
  const upper = (s: string) => (/^\p{Lu}/u.test(s) ? 1 : 0);
  return (
    b.uses.length - a.uses.length ||
    clean(b.value) - clean(a.value) ||
    umlaut(b.value) - umlaut(a.value) ||
    upper(b.value) - upper(a.value) ||
    b.value.length - a.value.length ||
    a.value.localeCompare(b.value, "de")
  );
}

/** Gruppen ähnlicher Schreibweisen einer Art, größte Änderung zuerst. */
export function spellingSuggestions(values: Map<string, ValueInfo>, kind: string): SpellingSuggestion[] {
  const list = [...values.values()];
  const keys = list.map((v) => spellingKey(v.value));
  const parent = list.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (find(i) !== find(j) && similarKeys(keys[i], keys[j])) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, ValueInfo[]>();
  list.forEach((v, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), v]);
  });
  const out: SpellingSuggestion[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const [target, ...rest] = [...group].sort(preferred);
    const variants = rest.map((v) => v.value).sort((a, b) => a.localeCompare(b, "de"));
    out.push({
      target: target.value,
      variants,
      changes: rest.reduce((n, v) => n + v.uses.length, 0),
      key: `spelling|${kind}|${[target.value, ...variants].map(spellingKey).sort().join("|")}`,
    });
  }
  return out.sort((a, b) => b.changes - a.changes || a.target.localeCompare(b.target, "de"));
}

/**
 * Benennt Werte einer Art an allen Stellen um (`von → nach`). Liefert die
 * Zahl der geänderten Zeilen.
 */
export function renameValues(model: GedcomModel, kind: SpellingKind, renames: Map<string, string>): number {
  const values = collectValues(model, kind);
  let n = 0;
  for (const [from, to] of renames) {
    const target = to.replace(/\s+/g, " ").trim();
    const info = values.get(from);
    if (!info || !target || target === from) continue;
    for (const u of info.uses) {
      setNodeText(u.node, target);
      n++;
    }
  }
  return n;
}
