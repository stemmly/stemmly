/**
 * Berichte (Plan 2.4; Vorbild: Gramps `ancestorreport.py`,
 * `detdescendantreport.py`, `familygroup.py`, `numberofancestorsreport.py`).
 *
 * Liefert strukturierte Berichtsdaten und daraus ein neutrales Dokument
 * (`ReportDoc`: Überschriften, Absätze, Fußnoten), das die Oberfläche als
 * HTML-Vorschau und als PDF ausgibt.
 */

import { child, childValue, type GedcomNode } from "./parser";
import { surnameSortKey } from "./names";
import {
  EVENT_LABELS_DE,
  citationsOf,
  eventsOf,
  lifespanOf,
  nameOf,
  birthYearOf,
  notesOf,
  sexOf,
  type GedcomModel,
  type ParentKind,
} from "./model";

// --- Bausteine --------------------------------------------------------------

export interface ReportOptions {
  /** Anzahl Generationen (Ahnen- bzw. Nachkommenliste). */
  generations?: number;
  notes?: boolean;
  sources?: boolean;
}

interface Footnotes {
  list: string[];
  index: Map<string, number>;
}

const newFootnotes = (): Footnotes => ({ list: [], index: new Map() });

/** Nummer einer Fußnote (gleiche Quellenangabe → gleiche Nummer). */
function footnote(f: Footnotes, text: string): number {
  let n = f.index.get(text);
  if (n === undefined) {
    f.list.push(text);
    n = f.list.length;
    f.index.set(text, n);
  }
  return n;
}

const SHOWN_EVENTS = ["BIRT", "CHR", "BAPM", "DEAT", "BURI", "CREM"];
/** Genealogische Zeichen (PDF-tauglich, Windows-1252). */
const EVENT_SYMBOL: Record<string, string> = { BIRT: "*", CHR: "~", BAPM: "~", DEAT: "†", BURI: "begr.", CREM: "eingeäschert" };

/** Lebensdaten einer Person als Text, z. B. „* 3. März 1690 in Lahr; † 1752“. */
function personFacts(model: GedcomModel, indi: GedcomNode, o: ReportOptions, f: Footnotes): string {
  const parts: string[] = [];
  const cite = (node: GedcomNode) =>
    o.sources
      ? citationsOf(model, node)
          .map((c) => `[${footnote(f, [c.sourceTitle ?? c.sourceXref ?? "Quelle", c.page].filter(Boolean).join(", "))}]`)
          .join("")
      : "";
  for (const ev of eventsOf(indi)) {
    if (!SHOWN_EVENTS.includes(ev.tag)) continue;
    const what = [ev.dateText, ev.place ? `in ${ev.place}` : ""].filter(Boolean).join(" ");
    if (!what) continue;
    parts.push(`${EVENT_SYMBOL[ev.tag] ?? EVENT_LABELS_DE[ev.tag]} ${what}${cite(ev.node)}`);
  }
  const occupations = eventsOf(indi)
    .filter((e) => e.tag === "OCCU" && e.detail)
    .map((e) => e.detail!);
  if (occupations.length) parts.push(`Beruf: ${[...new Set(occupations)].join(", ")}`);
  const own = cite(indi);
  return parts.join("; ") + (own ? ` ${own}` : "");
}

function personName(indi: GedcomNode): string {
  return nameOf(indi).full;
}

/**
 * Vater und Mutter: aus der bevorzugten Elternfamilie, für die Ahnenliste
 * (`kind = "birth"`) nur leibliche Eltern.
 */
function fatherMother(model: GedcomModel, indi: GedcomNode, kind: ParentKind = "preferred"): { father?: GedcomNode; mother?: GedcomNode } {
  const fam = model.parentFamily(indi, kind);
  if (!fam) return {};
  return { father: model.individual(childValue(fam, "HUSB")), mother: model.individual(childValue(fam, "WIFE")) };
}

function marriageText(fam: GedcomNode): string {
  const m = eventsOf(fam).find((e) => e.tag === "MARR");
  if (!m) return "";
  return ["∞", m.dateText, m.place ? `in ${m.place}` : ""].filter(Boolean).join(" ");
}

// --- Neutrales Dokument ------------------------------------------------------

export type ReportBlock =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "entry"; label?: string; title: string; text?: string; notes?: string[]; indent?: number; muted?: boolean }
  | { type: "paragraph"; text: string; muted?: boolean }
  | { type: "table"; head: string[]; rows: string[][] };

export interface ReportDoc {
  title: string;
  subtitle?: string;
  blocks: ReportBlock[];
  footnotes: string[];
}

// --- Ahnenliste nach Kekulé -----------------------------------------------

export interface AncestorEntry {
  /** Kekulé-Nummer (Proband 1, Vater 2n, Mutter 2n+1). */
  number: number;
  generation: number;
  xref: string;
  /** Ahnenschwund: Person kam schon unter dieser Nummer vor. */
  duplicateOf?: number;
}

export interface GenerationStat {
  generation: number;
  possible: number;
  /** Bekannte Ahnen (Einträge inkl. Mehrfachvorkommen). */
  known: number;
  /** Verschiedene Personen (ohne Ahnenschwund). */
  distinct: number;
}

/** Generation einer Kekulé-Nummer (1 = Proband). */
export function kekuleGeneration(n: number): number {
  return Math.floor(Math.log2(n)) + 1;
}

/** Ahnen nach Kekulé-Nummern mit Ahnenschwund-Erkennung. */
export function ancestorEntries(model: GedcomModel, rootXref: string, generations = 10): AncestorEntry[] {
  const out: AncestorEntry[] = [];
  const firstNumber = new Map<string, number>();
  let level: { n: number; x: string }[] = [{ n: 1, x: rootXref }];
  for (let gen = 1; gen <= generations && level.length; gen++) {
    const next: { n: number; x: string }[] = [];
    for (const { n, x } of level.sort((a, b) => a.n - b.n)) {
      const seen = firstNumber.get(x);
      if (seen !== undefined) {
        out.push({ number: n, generation: gen, xref: x, duplicateOf: seen });
        continue; // Vorfahren stehen schon unter der ersten Nummer
      }
      firstNumber.set(x, n);
      out.push({ number: n, generation: gen, xref: x });
      const indi = model.individual(x);
      if (!indi) continue;
      const { father, mother } = fatherMother(model, indi, "birth");
      if (father) next.push({ n: 2 * n, x: father.xref! });
      if (mother) next.push({ n: 2 * n + 1, x: mother.xref! });
    }
    level = next;
  }
  return out;
}

export function generationStats(entries: AncestorEntry[], generations: number): GenerationStat[] {
  const stats: GenerationStat[] = [];
  for (let g = 1; g <= generations; g++) {
    const inGen = entries.filter((e) => e.generation === g);
    if (!inGen.length && g > 1 && !entries.some((e) => e.generation > g)) break;
    stats.push({
      generation: g,
      possible: 2 ** (g - 1),
      known: inGen.length,
      distinct: inGen.filter((e) => e.duplicateOf === undefined).length,
    });
  }
  return stats;
}

const GENERATION_NAMES = ["Proband", "Eltern", "Großeltern", "Urgroßeltern", "Ururgroßeltern"];
export function generationLabel(g: number): string {
  return g <= GENERATION_NAMES.length ? `${g}. Generation: ${GENERATION_NAMES[g - 1]}` : `${g}. Generation`;
}

export function ancestorReport(model: GedcomModel, rootXref: string, o: ReportOptions = {}): ReportDoc {
  const generations = Math.min(Math.max(o.generations ?? 8, 1), 30);
  const root = model.individual(rootXref);
  if (!root) return { title: "Ahnenliste", blocks: [], footnotes: [] };
  const entries = ancestorEntries(model, rootXref, generations);
  const f = newFootnotes();
  const blocks: ReportBlock[] = [];
  let gen = 0;
  for (const e of entries) {
    if (e.generation !== gen) {
      gen = e.generation;
      blocks.push({ type: "heading", level: 2, text: generationLabel(gen) });
    }
    const indi = model.individual(e.xref)!;
    if (e.duplicateOf !== undefined) {
      blocks.push({ type: "entry", label: `${e.number}.`, title: personName(indi), text: `siehe Nr. ${e.duplicateOf} (Ahnenschwund)`, muted: true });
      continue;
    }
    blocks.push({
      type: "entry",
      label: `${e.number}.`,
      title: personName(indi),
      text: personFacts(model, indi, o, f) || undefined,
      notes: o.notes ? notesOf(indi, model) : undefined,
    });
  }
  const stats = generationStats(entries, generations);
  const implex = entries.filter((e) => e.duplicateOf !== undefined).length;
  blocks.push({ type: "heading", level: 2, text: "Statistik" });
  blocks.push({
    type: "table",
    head: ["Generation", "möglich", "bekannt", "Vollständigkeit"],
    rows: stats.map((s) => [
      String(s.generation),
      String(s.possible),
      s.distinct === s.known ? String(s.known) : `${s.known} (${s.distinct} verschiedene)`,
      `${Math.round((100 * s.known) / s.possible)} %`,
    ]),
  });
  if (implex) {
    blocks.push({ type: "paragraph", text: `Ahnenschwund: ${implex} Ahnen kommen mehrfach vor (Verwandtenehen).`, muted: true });
  }
  return {
    title: `Ahnenliste von ${personName(root)}`,
    subtitle: [lifespanOf(root), "Nummerierung nach Kekulé (Vater 2n, Mutter 2n+1)", `${generations} Generationen`]
      .filter(Boolean)
      .join(" · "),
    blocks,
    footnotes: f.list,
  };
}

// --- Nachkommenliste nach d'Aboville --------------------------------------

export interface DescendantEntry {
  /** d'Aboville-Nummer, z. B. „1.2.3“. */
  number: string;
  generation: number;
  xref: string;
}

export function descendantEntries(model: GedcomModel, rootXref: string, generations = 5): DescendantEntry[] {
  const out: DescendantEntry[] = [];
  const visited = new Set<string>();
  const walk = (x: string, number: string, gen: number) => {
    if (visited.has(x) || gen > generations) return;
    visited.add(x);
    out.push({ number, generation: gen, xref: x });
    const indi = model.individual(x);
    if (!indi) return;
    let i = 0;
    for (const fam of model.familiesAsSpouse(indi)) {
      for (const c of model.childrenIn(fam)) walk(c.xref!, `${number}.${++i}`, gen + 1);
    }
  };
  walk(rootXref, "1", 1);
  return out;
}

export function descendantReport(model: GedcomModel, rootXref: string, o: ReportOptions = {}): ReportDoc {
  const generations = Math.min(Math.max(o.generations ?? 5, 1), 30);
  const root = model.individual(rootXref);
  if (!root) return { title: "Nachkommenliste", blocks: [], footnotes: [] };
  const f = newFootnotes();
  const blocks: ReportBlock[] = [];
  const entries = descendantEntries(model, rootXref, generations);
  const numberOf = new Map(entries.map((e) => [e.xref, e.number]));
  for (const e of entries) {
    const indi = model.individual(e.xref)!;
    blocks.push({
      type: "entry",
      label: e.number,
      title: personName(indi),
      text: personFacts(model, indi, o, f) || undefined,
      notes: o.notes ? notesOf(indi, model) : undefined,
      indent: e.generation - 1,
    });
    for (const fam of model.familiesAsSpouse(indi)) {
      const sp = model.spouseIn(fam, indi);
      const { father, mother } = sp ? fatherMother(model, sp) : {};
      const parents = [father, mother].filter(Boolean).map((p) => personName(p!));
      const children = model.childrenIn(fam).map((c) => numberOf.get(c.xref!) ?? personName(c));
      const text = [
        sp ? personFacts(model, sp, o, f) : "",
        parents.length ? `${sexOf(sp!) === "F" ? "Tochter" : sexOf(sp!) === "M" ? "Sohn" : "Kind"} von ${parents.join(" und ")}` : "",
        children.length ? `Kinder: ${children.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("; ");
      blocks.push({
        type: "entry",
        label: marriageText(fam) || "∞",
        title: sp ? personName(sp) : "(Partner unbekannt)",
        text: text || undefined,
        indent: e.generation - 1,
        muted: true,
      });
    }
  }
  const perGen = new Map<number, number>();
  for (const e of entries) perGen.set(e.generation, (perGen.get(e.generation) ?? 0) + 1);
  blocks.push({ type: "heading", level: 2, text: "Statistik" });
  blocks.push({
    type: "table",
    head: ["Generation", "Nachkommen"],
    rows: [...perGen].map(([g, n]) => [String(g), String(n)]),
  });
  return {
    title: `Nachkommenliste von ${personName(root)}`,
    subtitle: [lifespanOf(root), "Nummerierung nach d'Aboville", `${generations} Generationen`].filter(Boolean).join(" · "),
    blocks,
    footnotes: f.list,
  };
}

// --- Familienblatt ------------------------------------------------------------

export function familyGroupReport(model: GedcomModel, famXref: string, o: ReportOptions = {}): ReportDoc {
  const fam = model.family(famXref);
  if (!fam) return { title: "Familienblatt", blocks: [], footnotes: [] };
  const f = newFootnotes();
  const blocks: ReportBlock[] = [];
  const husb = model.individual(childValue(fam, "HUSB"));
  const wife = model.individual(childValue(fam, "WIFE"));
  for (const [role, p] of [
    ["Ehemann", husb],
    ["Ehefrau", wife],
  ] as const) {
    blocks.push({ type: "heading", level: 2, text: role });
    if (!p) {
      blocks.push({ type: "paragraph", text: "unbekannt", muted: true });
      continue;
    }
    blocks.push({ type: "entry", title: personName(p), text: personFacts(model, p, o, f) || undefined, notes: o.notes ? notesOf(p, model) : undefined });
    const { father, mother } = fatherMother(model, p);
    if (father) blocks.push({ type: "entry", label: "Vater", title: personName(father), text: lifespanOf(father) || undefined, indent: 1, muted: true });
    if (mother) blocks.push({ type: "entry", label: "Mutter", title: personName(mother), text: lifespanOf(mother) || undefined, indent: 1, muted: true });
  }
  const marriage = marriageText(fam);
  const famCites = o.sources
    ? citationsOf(model, child(fam, "MARR") ?? fam).map((c) => `[${footnote(f, [c.sourceTitle, c.page].filter(Boolean).join(", "))}]`).join("")
    : "";
  if (marriage) blocks.push({ type: "paragraph", text: `Heirat: ${marriage.replace(/^∞ /, "")}${famCites ? ` ${famCites}` : ""}` });

  const children = model.childrenIn(fam);
  blocks.push({ type: "heading", level: 2, text: `Kinder (${children.length})` });
  children.forEach((c, i) => {
    const spouses = model
      .familiesAsSpouse(c)
      .map((cf) => model.spouseIn(cf, c))
      .filter(Boolean)
      .map((s) => personName(s!));
    blocks.push({
      type: "entry",
      label: `${i + 1}.`,
      title: personName(c),
      text: [personFacts(model, c, o, f), spouses.length ? `∞ ${spouses.join(", ")}` : ""].filter(Boolean).join("; ") || undefined,
      notes: o.notes ? notesOf(c, model) : undefined,
    });
  });
  if (o.notes) {
    const famNotes = notesOf(fam, model);
    if (famNotes.length) {
      blocks.push({ type: "heading", level: 2, text: "Notizen" });
      for (const n of famNotes) blocks.push({ type: "paragraph", text: n });
    }
  }
  const names = [husb, wife].filter(Boolean).map((p) => personName(p!));
  return {
    title: `Familienblatt ${names.join(" und ") || famXref}`,
    subtitle: marriage || undefined,
    blocks,
    footnotes: f.list,
  };
}

// --- Personenliste (z. B. aus einem Filter) ----------------------------------

/**
 * Alphabetische Personenliste nach Nachname (Zusätze wie „von“ übergangen),
 * je Anfangsbuchstabe eine Zwischenüberschrift.
 */
export function personListReport(model: GedcomModel, xrefs: Iterable<string>, o: ReportOptions & { title?: string } = {}): ReportDoc {
  const f = newFootnotes();
  const people = [...xrefs]
    .map((x) => model.individual(x))
    .filter((p): p is GedcomNode => !!p)
    .map((p) => ({ p, n: nameOf(p) }))
    .sort(
      (a, b) =>
        surnameSortKey(a.n).localeCompare(surnameSortKey(b.n), "de") ||
        a.n.given.localeCompare(b.n.given, "de") ||
        (birthYearOf(a.p) ?? 0) - (birthYearOf(b.p) ?? 0),
    );
  const blocks: ReportBlock[] = [];
  let letter = "";
  for (const { p, n } of people) {
    const l = (surnameSortKey(n)[0] ?? "?").toUpperCase();
    if (l !== letter) {
      letter = l;
      blocks.push({ type: "heading", level: 3, text: letter });
    }
    const { father, mother } = fatherMother(model, p);
    const parents = [father, mother].filter(Boolean).map((x) => personName(x!));
    const sex = sexOf(p);
    const text = [
      personFacts(model, p, o, f),
      parents.length ? `${sex === "F" ? "Tochter" : sex === "M" ? "Sohn" : "Kind"} von ${parents.join(" und ")}` : "",
    ]
      .filter(Boolean)
      .join("; ");
    blocks.push({ type: "entry", title: n.full, text: text || undefined, notes: o.notes ? notesOf(p, model) : undefined });
  }
  return {
    title: o.title ?? "Personenliste",
    subtitle: `${people.length} ${people.length === 1 ? "Person" : "Personen"}`,
    blocks,
    footnotes: f.list,
  };
}
