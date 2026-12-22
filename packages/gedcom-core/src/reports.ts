/**
 * Berichte (Plan 2.4; Vorbild: Gramps `ancestorreport.py`,
 * `detdescendantreport.py`, `familygroup.py`, `numberofancestorsreport.py`).
 *
 * Liefert strukturierte Berichtsdaten und daraus ein neutrales Dokument
 * (`ReportDoc`: Überschriften, Absätze, Fußnoten), das die Oberfläche als
 * HTML-Vorschau und als PDF ausgibt.
 */

import { localized } from "./i18n";
import { child, childValue, type GedcomNode } from "./parser";
import { surnameSortKey } from "./names";
import {
  eventLabels,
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
import { storiesOf, storyPlainText } from "./stories";
import { evidenceGroupLabels, evidenceLabel, evidenceOf, evidenceState, type EvidenceGroup } from "./evidence-level";

// --- Bausteine --------------------------------------------------------------

export interface ReportOptions {
  /** Anzahl Generationen (Ahnen- bzw. Nachkommenliste). */
  generations?: number;
  notes?: boolean;
  sources?: boolean;
  /** Geschichten der Personen (und beim Familienblatt der Familie) mit ausgeben. */
  stories?: boolean;
  /** Ahnenliste: Belegstand je Person und Übersicht je Generation. */
  evidence?: boolean;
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

type ChildWord = "F" | "M" | "U";

/**
 * Texte der Berichte. Deutsch mit den genealogischen Zeichen (* ~ † ∞,
 * PDF-tauglich in Windows-1252), Englisch mit den dort üblichen Abkürzungen
 * (b., bap., d., bur., m.).
 */
const TEXT_DE = {
  eventSymbol: { BIRT: "*", CHR: "~", BAPM: "~", DEAT: "†", BURI: "begr.", CREM: "eingeäschert" } as Record<string, string>,
  marriageSymbol: "∞",
  inPlace: (place: string) => `in ${place}`,
  source: "Quelle",
  occupation: (list: string) => `Beruf: ${list}`,
  generationNames: ["Proband", "Eltern", "Großeltern", "Urgroßeltern", "Ururgroßeltern"],
  generation: (g: number, name?: string) => (name ? `${g}. Generation: ${name}` : `${g}. Generation`),
  ancestorList: "Ahnenliste",
  ancestorListOf: (name: string) => `Ahnenliste von ${name}`,
  seeNumber: (number: number) => `siehe Nr. ${number} (Ahnenschwund)`,
  statistics: "Statistik",
  evidence: "Belegstand",
  evidenceLine: (parts: string[]) => `Belegstand: ${parts.join("; ")}`,
  evidenceHead: "Generation",
  evidenceKnown: "bekannt",
  evidenceOf: (primary: number, given: number) => (given ? `${primary} von ${given}` : "–"),
  evidenceHint: "Primär belegt, jeweils von den Personen und Ehen, zu denen es eine Angabe gibt.",
  ancestorTableHead: ["Generation", "möglich", "bekannt", "Vollständigkeit"],
  knownDistinct: (known: number, distinct: number) => `${known} (${distinct} verschiedene)`,
  implex: (count: number) => `Ahnenschwund: ${count} Ahnen kommen mehrfach vor (Verwandtenehen).`,
  kekule: "Nummerierung nach Kekulé (Vater 2n, Mutter 2n+1)",
  generations: (count: number) => `${count} Generationen`,
  descendantList: "Nachkommenliste",
  descendantListOf: (name: string) => `Nachkommenliste von ${name}`,
  childOf: (sex: ChildWord, parents: string[]) =>
    `${sex === "F" ? "Tochter" : sex === "M" ? "Sohn" : "Kind"} von ${parents.join(" und ")}`,
  childrenList: (list: string) => `Kinder: ${list}`,
  partnerUnknown: "(Partner unbekannt)",
  descendantTableHead: ["Generation", "Nachkommen"],
  aboville: "Nummerierung nach d'Aboville",
  familySheet: "Familienblatt",
  familySheetOf: (names: string[], fallback: string) => `Familienblatt ${names.join(" und ") || fallback}`,
  husband: "Ehemann",
  wife: "Ehefrau",
  unknown: "unbekannt",
  father: "Vater",
  mother: "Mutter",
  marriage: (text: string) => `Heirat: ${text}`,
  childrenHeading: (count: number) => `Kinder (${count})`,
  notes: "Notizen",
  stories: "Geschichten",
  personList: "Personenliste",
  persons: (count: number) => `${count} ${count === 1 ? "Person" : "Personen"}`,
};

const TEXT_EN: typeof TEXT_DE = {
  eventSymbol: { BIRT: "b.", CHR: "chr.", BAPM: "bap.", DEAT: "d.", BURI: "bur.", CREM: "crem." },
  marriageSymbol: "m.",
  inPlace: (place) => `in ${place}`,
  source: "Source",
  occupation: (list) => `Occupation: ${list}`,
  generationNames: ["Root person", "Parents", "Grandparents", "Great-grandparents", "2nd great-grandparents"],
  generation: (g, name) => (name ? `Generation ${g}: ${name}` : `Generation ${g}`),
  ancestorList: "Ancestor list",
  ancestorListOf: (name) => `Ancestor list of ${name}`,
  seeNumber: (number) => `see no. ${number} (pedigree collapse)`,
  statistics: "Statistics",
  evidence: "Evidence",
  evidenceLine: (parts) => `Evidence: ${parts.join("; ")}`,
  evidenceHead: "Generation",
  evidenceKnown: "known",
  evidenceOf: (primary, given) => (given ? `${primary} of ${given}` : "–"),
  evidenceHint: "Backed by a primary source, out of the people and marriages for which the fact is recorded.",
  ancestorTableHead: ["Generation", "possible", "known", "Completeness"],
  knownDistinct: (known, distinct) => `${known} (${distinct} distinct)`,
  implex: (count) => `Pedigree collapse: ${count} ancestors appear more than once (marriages between relatives).`,
  kekule: "Ahnentafel numbering (father 2n, mother 2n+1)",
  generations: (count) => `${count} ${count === 1 ? "generation" : "generations"}`,
  descendantList: "Descendant list",
  descendantListOf: (name) => `Descendant list of ${name}`,
  childOf: (sex, parents) => `${sex === "F" ? "daughter" : sex === "M" ? "son" : "child"} of ${parents.join(" and ")}`,
  childrenList: (list) => `Children: ${list}`,
  partnerUnknown: "(partner unknown)",
  descendantTableHead: ["Generation", "Descendants"],
  aboville: "d'Aboville numbering",
  familySheet: "Family group sheet",
  familySheetOf: (names, fallback) => `Family group sheet ${names.join(" and ") || fallback}`,
  husband: "Husband",
  wife: "Wife",
  unknown: "unknown",
  father: "Father",
  mother: "Mother",
  marriage: (text) => `Marriage: ${text}`,
  childrenHeading: (count) => `Children (${count})`,
  notes: "Notes",
  stories: "Stories",
  personList: "List of people",
  persons: (count) => `${count} ${count === 1 ? "person" : "people"}`,
};

const texts = () => localized({ de: TEXT_DE, en: TEXT_EN });
const childWord = (indi: GedcomNode): ChildWord => sexOf(indi) ?? "U";

/** Lebensdaten einer Person als Text, z. B. „* 3. März 1690 in Lahr; † 1752“. */
function personFacts(model: GedcomModel, indi: GedcomNode, o: ReportOptions, f: Footnotes): string {
  const parts: string[] = [];
  const T = texts();
  const cite = (node: GedcomNode) =>
    o.sources
      ? citationsOf(model, node)
          .map((c) => `[${footnote(f, [c.sourceTitle ?? c.sourceXref ?? T.source, c.page].filter(Boolean).join(", "))}]`)
          .join("")
      : "";
  for (const ev of eventsOf(indi)) {
    if (!SHOWN_EVENTS.includes(ev.tag)) continue;
    const what = [ev.dateText, ev.place ? T.inPlace(ev.place) : ""].filter(Boolean).join(" ");
    if (!what) continue;
    parts.push(`${T.eventSymbol[ev.tag] ?? eventLabels()[ev.tag]} ${what}${cite(ev.node)}`);
  }
  const occupations = eventsOf(indi)
    .filter((e) => e.tag === "OCCU" && e.detail)
    .map((e) => e.detail!);
  if (occupations.length) parts.push(T.occupation([...new Set(occupations)].join(", ")));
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

/** Heirat als Text, z. B. „∞ 1921 in Lahr“; ohne Zeichen nur Datum und Ort. */
function marriageText(fam: GedcomNode, withSymbol = true): string {
  const m = eventsOf(fam).find((e) => e.tag === "MARR");
  if (!m) return "";
  const T = texts();
  return [withSymbol ? T.marriageSymbol : "", m.dateText, m.place ? T.inPlace(m.place) : ""].filter(Boolean).join(" ");
}

// --- Neutrales Dokument ------------------------------------------------------

export type ReportBlock =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "entry"; label?: string; title: string; text?: string; notes?: string[]; stories?: ReportStory[]; indent?: number; muted?: boolean }
  | { type: "paragraph"; text: string; muted?: boolean }
  | { type: "table"; head: string[]; rows: string[][] };

/** Geschichte in einem Bericht: Titel und Text ohne Formatierungszeichen. */
export interface ReportStory {
  title: string;
  text: string;
}

/** Geschichten eines Datensatzes für den Bericht (undefined, wenn nicht gewünscht oder keine vorhanden). */
function reportStories(node: GedcomNode, o: ReportOptions): ReportStory[] | undefined {
  if (!o.stories) return undefined;
  const list = storiesOf(node).map((s) => ({ title: s.title, text: storyPlainText(s.body) }));
  return list.length ? list : undefined;
}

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

/** Belegstand einer Generation: je Angabe, wie oft sie vorliegt und wie oft sie primär belegt ist. */
export interface EvidenceStat {
  generation: number;
  /** Verschiedene Personen. */
  known: number;
  groups: Record<EvidenceGroup, { given: number; primary: number }>;
}

/** Heirat eines Ahnenpaars: steht beim Vater (gerade Nummer), ohne ihn bei der Mutter. */
function ancestorMarriage(model: GedcomModel, e: AncestorEntry, byNumber: ReadonlyMap<number, AncestorEntry>): GedcomNode | undefined {
  if (e.number < 2 || (e.number % 2 === 1 && byNumber.has(e.number - 1))) return undefined;
  const kid = model.individual(byNumber.get(Math.floor(e.number / 2))?.xref);
  return kid && model.parentFamily(kid, "birth");
}

export function evidenceStats(model: GedcomModel, entries: AncestorEntry[]): EvidenceStat[] {
  const byNumber = new Map(entries.map((e) => [e.number, e]));
  const out = new Map<number, EvidenceStat>();
  for (const e of entries) {
    if (e.duplicateOf !== undefined) continue;
    let s = out.get(e.generation);
    if (!s) {
      const zero = () => ({ given: 0, primary: 0 });
      out.set(e.generation, (s = { generation: e.generation, known: 0, groups: { birth: zero(), marriage: zero(), death: zero() } }));
    }
    s.known += 1;
    const indi = model.individual(e.xref)!;
    const fam = ancestorMarriage(model, e, byNumber);
    for (const st of [evidenceState(model, indi, "birth"), ...(fam ? [evidenceState(model, fam, "marriage")] : []), evidenceState(model, indi, "death")]) {
      if (st.level === "missing") continue;
      s.groups[st.group].given += 1;
      if (st.level === "primary") s.groups[st.group].primary += 1;
    }
  }
  return [...out.values()];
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

/**
 * Ahnennummern nach Kekulé je Person, ausgehend von `rootXref` (Nummer 1).
 * Bei Ahnenschwund hat eine Person mehrere Nummern (aufsteigend). Bis
 * 48 Generationen, damit die Nummern als ganze Zahlen exakt bleiben.
 */
export function ancestorNumbers(model: GedcomModel, rootXref: string, generations = 48): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const e of ancestorEntries(model, rootXref, Math.min(generations, 48))) {
    const list = out.get(e.xref);
    if (list) list.push(e.number);
    else out.set(e.xref, [e.number]);
  }
  for (const list of out.values()) list.sort((a, b) => a - b);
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

export function generationLabel(g: number): string {
  const T = texts();
  return T.generation(g, T.generationNames[g - 1]);
}

export function ancestorReport(model: GedcomModel, rootXref: string, o: ReportOptions = {}): ReportDoc {
  const generations = Math.min(Math.max(o.generations ?? 8, 1), 30);
  const root = model.individual(rootXref);
  const T = texts();
  if (!root) return { title: T.ancestorList, blocks: [], footnotes: [] };
  const entries = ancestorEntries(model, rootXref, generations);
  const f = newFootnotes();
  const blocks: ReportBlock[] = [];
  const byNumber = new Map(entries.map((e) => [e.number, e]));
  /** „Belegstand: Geburt/Taufe primär, mit Belegbild; …“ – entfällt, wenn gar nichts erfasst ist. */
  const evidenceLine = (e: AncestorEntry, indi: GedcomNode): string[] => {
    if (!o.evidence) return [];
    const fam = ancestorMarriage(model, e, byNumber);
    const states = evidenceOf(model, indi).filter((s) => s.group !== "marriage");
    if (fam) states.splice(1, 0, evidenceState(model, fam, "marriage"));
    if (states.every((s) => s.level === "missing")) return [];
    return [T.evidenceLine(states.map((s) => `${evidenceGroupLabels()[s.group]} ${evidenceLabel(s)}`))];
  };
  let gen = 0;
  for (const e of entries) {
    if (e.generation !== gen) {
      gen = e.generation;
      blocks.push({ type: "heading", level: 2, text: generationLabel(gen) });
    }
    const indi = model.individual(e.xref)!;
    if (e.duplicateOf !== undefined) {
      blocks.push({ type: "entry", label: `${e.number}.`, title: personName(indi), text: T.seeNumber(e.duplicateOf), muted: true });
      continue;
    }
    blocks.push({
      type: "entry",
      label: `${e.number}.`,
      title: personName(indi),
      text: personFacts(model, indi, o, f) || undefined,
      notes: o.notes || o.evidence ? [...evidenceLine(e, indi), ...(o.notes ? notesOf(indi, model) : [])] : undefined,
      stories: reportStories(indi, o),
    });
  }
  const stats = generationStats(entries, generations);
  const implex = entries.filter((e) => e.duplicateOf !== undefined).length;
  blocks.push({ type: "heading", level: 2, text: T.statistics });
  blocks.push({
    type: "table",
    head: T.ancestorTableHead,
    rows: stats.map((s) => [
      String(s.generation),
      String(s.possible),
      s.distinct === s.known ? String(s.known) : T.knownDistinct(s.known, s.distinct),
      `${Math.round((100 * s.known) / s.possible)} %`,
    ]),
  });
  if (implex) {
    blocks.push({ type: "paragraph", text: T.implex(implex), muted: true });
  }
  if (o.evidence) {
    const L = evidenceGroupLabels();
    blocks.push({ type: "heading", level: 2, text: T.evidence });
    blocks.push({
      type: "table",
      head: [T.evidenceHead, T.evidenceKnown, L.birth, L.marriage, L.death],
      rows: evidenceStats(model, entries).map((s) => [
        String(s.generation),
        String(s.known),
        ...(["birth", "marriage", "death"] as const).map((g) => T.evidenceOf(s.groups[g].primary, s.groups[g].given)),
      ]),
    });
    blocks.push({ type: "paragraph", text: T.evidenceHint, muted: true });
  }
  return {
    title: T.ancestorListOf(personName(root)),
    subtitle: [lifespanOf(root), T.kekule, T.generations(generations)]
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
  const T = texts();
  if (!root) return { title: T.descendantList, blocks: [], footnotes: [] };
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
      notes: o.notes ? notesOf(indi, model) : undefined, stories: reportStories(indi, o),
      indent: e.generation - 1,
    });
    for (const fam of model.familiesAsSpouse(indi)) {
      const sp = model.spouseIn(fam, indi);
      const { father, mother } = sp ? fatherMother(model, sp) : {};
      const parents = [father, mother].filter(Boolean).map((p) => personName(p!));
      const children = model.childrenIn(fam).map((c) => numberOf.get(c.xref!) ?? personName(c));
      const text = [
        sp ? personFacts(model, sp, o, f) : "",
        parents.length ? T.childOf(childWord(sp!), parents) : "",
        children.length ? T.childrenList(children.join(", ")) : "",
      ]
        .filter(Boolean)
        .join("; ");
      blocks.push({
        type: "entry",
        label: marriageText(fam) || T.marriageSymbol,
        title: sp ? personName(sp) : T.partnerUnknown,
        text: text || undefined,
        indent: e.generation - 1,
        muted: true,
      });
    }
  }
  const perGen = new Map<number, number>();
  for (const e of entries) perGen.set(e.generation, (perGen.get(e.generation) ?? 0) + 1);
  blocks.push({ type: "heading", level: 2, text: T.statistics });
  blocks.push({
    type: "table",
    head: T.descendantTableHead,
    rows: [...perGen].map(([g, n]) => [String(g), String(n)]),
  });
  return {
    title: T.descendantListOf(personName(root)),
    subtitle: [lifespanOf(root), T.aboville, T.generations(generations)].filter(Boolean).join(" · "),
    blocks,
    footnotes: f.list,
  };
}

// --- Familienblatt ------------------------------------------------------------

export function familyGroupReport(model: GedcomModel, famXref: string, o: ReportOptions = {}): ReportDoc {
  const fam = model.family(famXref);
  const T = texts();
  if (!fam) return { title: T.familySheet, blocks: [], footnotes: [] };
  const f = newFootnotes();
  const blocks: ReportBlock[] = [];
  const husb = model.individual(childValue(fam, "HUSB"));
  const wife = model.individual(childValue(fam, "WIFE"));
  for (const [role, p] of [
    [T.husband, husb],
    [T.wife, wife],
  ] as const) {
    blocks.push({ type: "heading", level: 2, text: role });
    if (!p) {
      blocks.push({ type: "paragraph", text: T.unknown, muted: true });
      continue;
    }
    blocks.push({ type: "entry", title: personName(p), text: personFacts(model, p, o, f) || undefined, notes: o.notes ? notesOf(p, model) : undefined, stories: reportStories(p, o) });
    const { father, mother } = fatherMother(model, p);
    if (father) blocks.push({ type: "entry", label: T.father, title: personName(father), text: lifespanOf(father) || undefined, indent: 1, muted: true });
    if (mother) blocks.push({ type: "entry", label: T.mother, title: personName(mother), text: lifespanOf(mother) || undefined, indent: 1, muted: true });
  }
  const marriage = marriageText(fam);
  const famCites = o.sources
    ? citationsOf(model, child(fam, "MARR") ?? fam).map((c) => `[${footnote(f, [c.sourceTitle, c.page].filter(Boolean).join(", "))}]`).join("")
    : "";
  if (marriage) blocks.push({ type: "paragraph", text: `${T.marriage(marriageText(fam, false))}${famCites ? ` ${famCites}` : ""}` });

  const children = model.childrenIn(fam);
  blocks.push({ type: "heading", level: 2, text: T.childrenHeading(children.length) });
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
      text: [personFacts(model, c, o, f), spouses.length ? `${T.marriageSymbol} ${spouses.join(", ")}` : ""].filter(Boolean).join("; ") || undefined,
      notes: o.notes ? notesOf(c, model) : undefined, stories: reportStories(c, o),
    });
  });
  if (o.notes) {
    const famNotes = notesOf(fam, model);
    if (famNotes.length) {
      blocks.push({ type: "heading", level: 2, text: T.notes });
      for (const n of famNotes) blocks.push({ type: "paragraph", text: n });
    }
  }
  const famStories = reportStories(fam, o);
  if (famStories) {
    blocks.push({ type: "heading", level: 2, text: T.stories });
    for (const s of famStories) {
      blocks.push({ type: "heading", level: 3, text: s.title });
      if (s.text) blocks.push({ type: "paragraph", text: s.text });
    }
  }
  const names = [husb, wife].filter(Boolean).map((p) => personName(p!));
  return {
    title: T.familySheetOf(names, famXref),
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
  const T = texts();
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
    const text = [
      personFacts(model, p, o, f),
      parents.length ? T.childOf(childWord(p), parents) : "",
    ]
      .filter(Boolean)
      .join("; ");
    blocks.push({ type: "entry", title: n.full, text: text || undefined, notes: o.notes ? notesOf(p, model) : undefined, stories: reportStories(p, o) });
  }
  return {
    title: o.title ?? T.personList,
    subtitle: T.persons(people.length),
    blocks,
    footnotes: f.list,
  };
}
