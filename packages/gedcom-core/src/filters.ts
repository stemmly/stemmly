/**
 * Filter-Baukasten für Personen (Vorbild: kombinierbare Personenregeln in
 * Gramps, hier eigenständig umgesetzt). Ein Filter ist eine Liste von Regeln,
 * verknüpft mit UND bzw. ODER; jede Regel lässt sich mit NICHT umkehren.
 * Filter werden in den Baum-Einstellungen gespeichert.
 */

import { childValue, decodeValue, parseGedcom, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, eventsOf, sexOf, EVENT_LABELS_DE } from "./model";
import { namesOf } from "./names";
import { birthRange, deathRange } from "./lifedates";
import { colognePhonetic } from "./duplicates";
import { changeDateOf } from "./changes";
import { deleteIndividual, removeRecord } from "./edit";

export type FilterRule =
  | { type: "name"; text: string; phonetic?: boolean }
  | { type: "sex"; sex: "M" | "F" | "U" | "none" }
  | { type: "born" | "died" | "lived"; from?: number; to?: number }
  | { type: "place"; text: string }
  | { type: "event"; tag: string }
  | { type: "ancestorOf" | "descendantOf"; xref: string; generations?: number }
  | { type: "relatedTo"; xref: string }
  | { type: "noSource" }
  | { type: "quality"; below: number }
  | { type: "living" }
  | { type: "changedSince"; date: string }
  | { type: "hasIssue" }
  | { type: "tag"; tag: string };

export type FilterRuleType = FilterRule["type"];

/** Regel im Filter, ggf. umgekehrt (NICHT). */
export type FilterItem = FilterRule & { not?: boolean };

export interface PersonFilter {
  id: string;
  name: string;
  /** „all“ = alle Regeln (UND), „any“ = mindestens eine (ODER). */
  match: "all" | "any";
  rules: FilterItem[];
}

export const FILTER_RULE_LABELS_DE: Record<FilterRuleType, string> = {
  name: "Name enthält",
  sex: "Geschlecht",
  born: "Geboren zwischen",
  died: "Gestorben zwischen",
  lived: "Lebte zwischen",
  place: "Ort enthält",
  event: "Ereignis vorhanden",
  ancestorOf: "Vorfahr von",
  descendantOf: "Nachkomme von",
  relatedTo: "Blutsverwandt mit",
  noSource: "Ohne Quelle",
  quality: "Beste Vertrauensstufe unter",
  living: "Lebt (vermutlich)",
  changedSince: "Geändert seit",
  hasIssue: "Hat Prüfbefund",
  tag: "Hat Markierung",
};

/** Daten von außen, die nicht aus dem GEDCOM selbst kommen. */
export interface FilterContext {
  /** Vermutlich lebende Personen (`livingPersons`). */
  living?: Set<string>;
  /** Personen mit offenem Prüfbefund. */
  withIssues?: Set<string>;
  /** Markierungen je Person (Xref → Ids), aus den Baum-Einstellungen. */
  tags?: Record<string, string[]>;
  /** Namen der Markierungen (Id → Name) für die Beschreibung. */
  tagNames?: Record<string, string>;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function words(s: string): string[] {
  return s.split(/[\s,./()-]+/).filter(Boolean);
}

// --- Verwandtschaft ------------------------------------------------------------

/** Vorfahren (leiblich) mit Generationsabstand, ohne die Person selbst. */
function ancestorsWithin(model: GedcomModel, xref: string, max = Infinity): Set<string> {
  const out = new Set<string>();
  let level = [xref];
  for (let g = 1; g <= max && level.length; g++) {
    const next: string[] = [];
    for (const x of level) {
      const indi = model.individual(x);
      if (!indi) continue;
      for (const p of model.parentsOf(indi, "birth")) {
        if (out.has(p.xref!) || p.xref === xref) continue;
        out.add(p.xref!);
        next.push(p.xref!);
      }
    }
    level = next;
  }
  return out;
}

/** Nachkommen (alle Kinder, auch adoptierte) bis `max` Generationen. */
function descendantsWithin(model: GedcomModel, xref: string, max = Infinity, kind: "all" | "birth" = "all"): Set<string> {
  const out = new Set<string>();
  let level = [xref];
  for (let g = 1; g <= max && level.length; g++) {
    const next: string[] = [];
    for (const x of level) {
      const indi = model.individual(x);
      if (!indi) continue;
      for (const c of model.childrenOfPerson(indi, kind)) {
        if (out.has(c.xref!) || c.xref === xref) continue;
        out.add(c.xref!);
        next.push(c.xref!);
      }
    }
    level = next;
  }
  return out;
}

/** Blutsverwandte: Nachkommen aller Vorfahren (und der Person selbst). */
function bloodRelatives(model: GedcomModel, xref: string): Set<string> {
  const roots = [xref, ...ancestorsWithin(model, xref)];
  const out = new Set<string>(roots);
  for (const r of roots) for (const d of descendantsWithin(model, r, Infinity, "birth")) out.add(d);
  out.delete(xref);
  return out;
}

// --- Einzelne Regeln -------------------------------------------------------------

function hasSource(node: GedcomNode): boolean {
  return node.children.some((c) => c.tag === "SOUR" || hasSource(c));
}

function bestQuality(node: GedcomNode): number {
  let best = -1;
  const walk = (n: GedcomNode) => {
    for (const c of n.children) {
      if (c.tag === "SOUR") {
        const q = Number(childValue(c, "QUAY"));
        if (Number.isFinite(q)) best = Math.max(best, q);
      }
      walk(c);
    }
  };
  walk(node);
  return best;
}

function overlaps(r: { min: number; max: number } | undefined, from?: number, to?: number): boolean {
  if (!r) return false;
  const lo = from ?? -Infinity;
  const hi = to === undefined ? Infinity : to + 1;
  return r.max > lo && r.min < hi;
}

/** Bereitet eine Regel vor (Mengen für Verwandtschaft u. Ä. einmal berechnen). */
function compileRule(model: GedcomModel, rule: FilterRule, ctx: FilterContext): (indi: GedcomNode) => boolean {
  switch (rule.type) {
    case "name": {
      const q = words(norm(rule.text));
      if (!q.length) return () => true;
      if (rule.phonetic) {
        const codes = q.map(colognePhonetic);
        return (indi) => {
          const own = new Set(namesOf(indi).flatMap((n) => words([n.given, n.surname, n.marriedName ?? "", n.nickname ?? ""].join(" ")).map(colognePhonetic)));
          return codes.every((c) => c && own.has(c));
        };
      }
      return (indi) => {
        const text = norm(namesOf(indi).map((n) => [n.full, n.marriedName ?? "", n.nickname ?? ""].join(" ")).join(" "));
        return q.every((w) => text.includes(w));
      };
    }
    case "sex":
      return (indi) => (sexOf(indi) ?? "none") === rule.sex;
    case "born":
      return (indi) => overlaps(birthRange(indi), rule.from, rule.to);
    case "died":
      return (indi) => overlaps(deathRange(indi), rule.from, rule.to);
    case "lived":
      return (indi) => {
        const b = birthRange(indi);
        const d = deathRange(indi);
        if (!b && !d) return false;
        const life = { min: b?.min ?? d!.min - 100, max: d?.max ?? (b!.max + 100) };
        return overlaps(life, rule.from, rule.to);
      };
    case "place": {
      const q = norm(rule.text.trim());
      if (!q) return () => true;
      return (indi) => {
        const evs = [...eventsOf(indi), ...model.familiesAsSpouse(indi).flatMap((f) => eventsOf(f))];
        return evs.some((e) => e.place && norm(e.place).includes(q));
      };
    }
    case "event":
      return (indi) =>
        indi.children.some((c) => c.tag === rule.tag) ||
        model.familiesAsSpouse(indi).some((f) => f.children.some((c) => c.tag === rule.tag));
    case "ancestorOf": {
      const set = ancestorsWithin(model, rule.xref, rule.generations || Infinity);
      return (indi) => set.has(indi.xref!);
    }
    case "descendantOf": {
      const set = descendantsWithin(model, rule.xref, rule.generations || Infinity);
      return (indi) => set.has(indi.xref!);
    }
    case "relatedTo": {
      const set = bloodRelatives(model, rule.xref);
      return (indi) => set.has(indi.xref!);
    }
    case "noSource":
      return (indi) => !hasSource(indi) && !model.familiesAsSpouse(indi).some(hasSource);
    case "quality":
      return (indi) => bestQuality(indi) < rule.below;
    case "living":
      return (indi) => !!ctx.living?.has(indi.xref!);
    case "changedSince": {
      const since = new Date(`${rule.date}T00:00:00`);
      if (Number.isNaN(since.getTime())) return () => false;
      return (indi) => {
        const c = changeDateOf(indi);
        return !!c && c.when >= since;
      };
    }
    case "hasIssue":
      return (indi) => !!ctx.withIssues?.has(indi.xref!);
    case "tag":
      return (indi) => !!ctx.tags?.[indi.xref!]?.includes(rule.tag);
  }
}

/** Xrefs aller Personen, auf die der Filter zutrifft (Dateireihenfolge). */
export function applyFilter(model: GedcomModel, filter: Pick<PersonFilter, "match" | "rules">, ctx: FilterContext = {}): Set<string> {
  const tests = filter.rules.map((r) => {
    const t = compileRule(model, r, ctx);
    return r.not ? (i: GedcomNode) => !t(i) : t;
  });
  const out = new Set<string>();
  for (const [x, indi] of model.individuals) {
    if (tests.length === 0) {
      out.add(x);
      continue;
    }
    const ok = filter.match === "any" ? tests.some((t) => t(indi)) : tests.every((t) => t(indi));
    if (ok) out.add(x);
  }
  return out;
}

/** Kurzbeschreibung einer Regel, z. B. „Nachkomme von Peter Brenner (3 Gen.)“. */
export function describeRule(
  rule: FilterItem,
  personName: (xref: string) => string = (x) => x,
  tagName?: (id: string) => string | undefined,
): string {
  const not = rule.not ? "NICHT " : "";
  const L = FILTER_RULE_LABELS_DE[rule.type];
  const range = (from?: number, to?: number) =>
    from !== undefined && to !== undefined ? `${from} und ${to}` : from !== undefined ? `ab ${from}` : to !== undefined ? `bis ${to}` : "(beliebig)";
  switch (rule.type) {
    case "name":
      return `${not}${L} „${rule.text}“${rule.phonetic ? " (ähnlich klingend)" : ""}`;
    case "sex":
      return `${not}${L}: ${{ M: "männlich", F: "weiblich", U: "unbekannt", none: "ohne Angabe" }[rule.sex]}`;
    case "born":
    case "died":
    case "lived":
      return `${not}${L} ${range(rule.from, rule.to)}`;
    case "place":
      return `${not}${L} „${rule.text}“`;
    case "event":
      return `${not}${L}: ${EVENT_LABELS_DE[rule.tag] ?? rule.tag}`;
    case "ancestorOf":
    case "descendantOf":
      return `${not}${L} ${personName(rule.xref)}${rule.generations ? ` (${rule.generations} Gen.)` : ""}`;
    case "relatedTo":
      return `${not}${L} ${personName(rule.xref)}`;
    case "quality":
      return `${not}${L} ${rule.below}`;
    case "changedSince":
      return `${not}${L} ${rule.date.split("-").reverse().join(".")}`;
    case "tag":
      return `${not}${L} „${tagName?.(rule.tag) ?? rule.tag}“`;
    default:
      return `${not}${L}`;
  }
}

/** Liest gespeicherte Filter (z. B. aus den Baum-Einstellungen) robust ein. */
export function normalizeFilters(raw: unknown): PersonFilter[] {
  if (!Array.isArray(raw)) return [];
  const out: PersonFilter[] = [];
  for (const f of raw) {
    if (!f || typeof f !== "object") continue;
    const o = f as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.name !== "string" || !Array.isArray(o.rules)) continue;
    const rules = o.rules.filter(
      (r): r is FilterItem => !!r && typeof r === "object" && typeof (r as { type?: unknown }).type === "string" && (r as { type: string }).type in FILTER_RULE_LABELS_DE,
    );
    out.push({ id: o.id, name: o.name, match: o.match === "any" ? "any" : "all", rules });
  }
  return out;
}

// --- Teilbaum exportieren -----------------------------------------------------

const POINTER_RE = /^@[^@#][^@]*@$/;

/**
 * GEDCOM-Text nur mit den angegebenen Personen: andere Personen werden samt
 * Verweisen entfernt, leere Familien gelöscht, nicht mehr verwendete
 * Quellen, Archive, Notizen und Medienobjekte ebenfalls.
 */
export function subsetGedcom(model: GedcomModel, keep: Set<string>): { text: string; persons: number; families: number } {
  const copy = new GedcomModel(parseGedcom(serializeGedcom(model.file)));
  for (const [x, indi] of [...copy.individuals]) if (!keep.has(x)) deleteIndividual(copy, indi);

  // Familien mit nur noch einer Person sind leer: samt aller Verweise
  // (FAMS/FAMC, auch FAMC an ADOP-Ereignissen) entfernen
  const dropped = new Set<string>();
  for (const fam of [...copy.families.values()]) {
    const members = ["HUSB", "WIFE", "CHIL"].flatMap((t) => fam.children.filter((c) => c.tag === t));
    if (members.length <= 1) {
      dropped.add(fam.xref!);
      removeRecord(copy.file, fam);
      copy.families.delete(fam.xref!);
    }
  }
  if (dropped.size) {
    const strip = (n: GedcomNode) => {
      n.children = n.children.filter((c) => !(c.value !== undefined && dropped.has(decodeValue(c.value))));
      for (const c of n.children) strip(c);
    };
    for (const r of copy.file.records) strip(r);
  }

  // Unbenutzte Datensätze entfernen, bis nichts mehr wegfällt (REPO hängt an SOUR)
  for (;;) {
    const used = new Set<string>();
    const walk = (n: GedcomNode) => {
      for (const c of n.children) {
        if (c.value !== undefined && POINTER_RE.test(c.value)) used.add(decodeValue(c.value));
        walk(c);
      }
    };
    for (const r of copy.file.records) walk(r);
    const unused = copy.file.records.filter((r) => r.xref && ["SOUR", "REPO", "NOTE", "OBJE"].includes(r.tag) && !used.has(r.xref));
    if (unused.length === 0) break;
    for (const r of unused) removeRecord(copy.file, r);
  }
  const result = new GedcomModel(copy.file);
  return { text: serializeGedcom(copy.file), persons: result.individuals.size, families: result.families.size };
}
