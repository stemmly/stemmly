/**
 * Verwandtschaftsrechner: „Wie ist B mit A verwandt?"
 *
 * 1. Blutsverwandtschaft über den nächsten gemeinsamen Vorfahren
 *    (Generationen a = A→Vorfahr, b = B→Vorfahr) → deutsche Bezeichnung.
 *    Nur leibliche Eltern zählen (FAMC ohne bzw. mit `PEDI birth`).
 * 2. Partner.
 * 3. Adoptiv-/Pflegeverhältnis: Verwandtschaft über alle Elternfamilien,
 *    z. B. „Adoptivvater“, „Pflegeschwester“, „Großvater (durch Adoption)“.
 * 4. Angeheiratet: Partner eines Blutsverwandten oder Blutsverwandter
 *    des Partners (Schwiegereltern, Schwager, …).
 * 5. Sonst der kürzeste Weg über Eltern-/Kind-/Partner-Kanten als Kette.
 *
 * Beziehungen wie Paten (`ASSO`) zählen nicht.
 */

import type { GedcomNode } from "./parser";
import { sexOf, type GedcomModel, type Pedigree } from "./model";
import { getLocale, type Locale } from "./i18n";

type Sex = "M" | "F" | "U" | undefined;

export interface BloodRelation {
  /** Generationen von A bzw. B hinauf zum gemeinsamen Vorfahren. */
  up: number;
  down: number;
  /** Nächste gemeinsame Vorfahren (bei Vollgeschwister-Linien das Elternpaar). */
  ancestors: string[];
  /** Nur ein gemeinsamer Vorfahr, obwohl ein Paar möglich wäre → „Halb-". */
  half: boolean;
  /** Pfad A → … → Vorfahr bzw. B → … → Vorfahr (jeweils inkl. beider Enden). */
  pathA: string[];
  pathB: string[];
}

export type StepKind = "parent" | "child" | "spouse";

export interface PathStep {
  xref: string;
  /** Wie dieser Schritt von der vorigen Person aus erreicht wird. */
  via?: StepKind;
}

export interface Relationship {
  kind: "self" | "blood" | "spouse" | "social" | "inlaw" | "path" | "none";
  /** Bei „social“: Art der nicht-leiblichen Verbindung (adopted, foster …). */
  pedigree?: Pedigree;
  /** Bezeichnung „B ist … von A", z. B. „Cousine 2. Grades". */
  label: string;
  blood?: BloodRelation;
  /** Angeheiratet: Blutsverwandtschaft zwischen A bzw. B und dem Partner. */
  via?: { spouseOf: "A" | "B"; spouseXref: string; blood: BloodRelation };
  /** Für kind = "path": Kette von A nach B. */
  path?: PathStep[];
}

// --- Bezeichnungen -------------------------------------------------------

const pick = (sex: Sex, m: string, f: string, n: string) => (sex === "M" ? m : sex === "F" ? f : n);

/** „Ur" n-mal; ab 4 kompakt als „4× Ur-". */
function ur(n: number): string {
  if (n <= 0) return "";
  return n <= 3 ? "Ur" + "ur".repeat(n - 1) : `${n}× Ur-`;
}

function lowerAfterUr(prefix: string, word: string): string {
  if (!prefix) return word;
  return prefix.endsWith("-") ? prefix + word : prefix + word.toLowerCase();
}

/**
 * Bezeichnung für B aus Sicht von A bei Blutsverwandtschaft.
 * `up` = Generationen A→Vorfahr, `down` = Generationen B→Vorfahr.
 */
export function bloodLabel(up: number, down: number, sex: Sex, half = false, locale: Locale = getLocale()): string {
  if (locale === "en") return bloodLabelEn(up, down, sex, half);
  const halfP = half ? "Halb" : "";
  if (up === 0 && down === 0) return "dieselbe Person";
  if (up === 0) {
    // B ist Nachkomme von A
    if (down === 1) return pick(sex, "Sohn", "Tochter", "Kind");
    return lowerAfterUr(ur(down - 2), pick(sex, "Enkel", "Enkelin", "Enkelkind"));
  }
  if (down === 0) {
    // B ist Vorfahr von A
    if (up === 1) return pick(sex, "Vater", "Mutter", "Elternteil");
    return lowerAfterUr(ur(up - 2), pick(sex, "Großvater", "Großmutter", "Großelternteil"));
  }
  if (up === 1 && down === 1) {
    const w = pick(sex, "Bruder", "Schwester", "Geschwister");
    return half ? halfP + w.toLowerCase() : w;
  }
  if (up === 1) {
    // B stammt von einem Geschwister von A ab
    const base = pick(sex, "Neffe", "Nichte", "Neffe/Nichte");
    const w = down === 2 ? base : lowerAfterUr(ur(down - 3), "Groß" + base.toLowerCase());
    return half ? `${w} (halbbürtig)` : w;
  }
  if (down === 1) {
    // B ist Geschwister eines Vorfahren von A
    const base = pick(sex, "Onkel", "Tante", "Onkel/Tante");
    const w = up === 2 ? base : lowerAfterUr(ur(up - 3), "Groß" + base.toLowerCase());
    return half ? `${w} (halbbürtig)` : w;
  }
  const degree = Math.min(up, down) - 1;
  const removed = Math.abs(up - down);
  let w = `${pick(sex, "Cousin", "Cousine", "Cousin/Cousine")} ${degree}. Grades`;
  if (removed > 0) {
    const gen = removed === 1 ? "1 Generation" : `${removed} Generationen`;
    w += down > up ? `, ${gen} jünger` : `, ${gen} älter`;
  }
  return half ? `${w} (halbbürtig)` : w;
}

// --- Englische Bezeichnungen -----------------------------------------------

const ORDINAL_WORDS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 11 → "11th" … */
function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

/** „great-“ n-mal; ab 3 als „3rd great-“ (wie in englischsprachigen Genealogie-Programmen). */
function greats(n: number): string {
  if (n <= 0) return "";
  return n <= 2 ? "great-".repeat(n) : `${ordinal(n)} great-`;
}

/** Englische Bezeichnung für B aus Sicht von A bei Blutsverwandtschaft. */
function bloodLabelEn(up: number, down: number, sex: Sex, half: boolean): string {
  const halfP = half ? "half-" : "";
  if (up === 0 && down === 0) return "the same person";
  if (up === 0) {
    if (down === 1) return pick(sex, "son", "daughter", "child");
    return greats(down - 2) + pick(sex, "grandson", "granddaughter", "grandchild");
  }
  if (down === 0) {
    if (up === 1) return pick(sex, "father", "mother", "parent");
    return greats(up - 2) + pick(sex, "grandfather", "grandmother", "grandparent");
  }
  if (up === 1 && down === 1) return halfP + pick(sex, "brother", "sister", "sibling");
  if (up === 1) return halfP + greats(down - 2) + pick(sex, "nephew", "niece", "nephew or niece");
  if (down === 1) return halfP + greats(up - 2) + pick(sex, "uncle", "aunt", "uncle or aunt");
  const degree = Math.min(up, down) - 1;
  const removed = Math.abs(up - down);
  const deg = ORDINAL_WORDS[degree] ?? ordinal(degree);
  let w = `${half ? "half " : ""}${deg} cousin`;
  if (removed > 0) w += ` ${removed === 1 ? "once" : removed === 2 ? "twice" : `${removed} times`} removed`;
  return w;
}

// --- Suche ----------------------------------------------------------------

type Lineage = "birth" | "all";

/** Eltern über leibliche bzw. alle Elternfamilien. */
function parentsVia(model: GedcomModel, indi: GedcomNode, lineage: Lineage): GedcomNode[] {
  if (lineage === "birth") return model.parentsOf(indi, "birth");
  const out: GedcomNode[] = [];
  for (const pf of model.parentFamiliesOf(indi)) for (const p of model.parentsIn(pf.fam)) if (!out.includes(p)) out.push(p);
  return out;
}

/** Alle Vorfahren mit Abstand und Vorgänger (BFS, kürzester Weg). */
function ancestorsOf(model: GedcomModel, start: GedcomNode, lineage: Lineage = "birth"): Map<string, { dist: number; prev?: string }> {
  const seen = new Map<string, { dist: number; prev?: string }>([[start.xref!, { dist: 0 }]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift()!;
    const d = seen.get(cur.xref!)!.dist;
    for (const p of parentsVia(model, cur, lineage)) {
      if (seen.has(p.xref!)) continue;
      seen.set(p.xref!, { dist: d + 1, prev: cur.xref! });
      queue.push(p);
    }
  }
  return seen;
}

function pathTo(map: Map<string, { prev?: string }>, xref: string): string[] {
  const out: string[] = [];
  let cur: string | undefined = xref;
  while (cur) {
    out.push(cur);
    cur = map.get(cur)?.prev;
  }
  return out.reverse(); // Start → … → Vorfahr
}

/** Die Elternfamilie von `childXref`, in der `parentXref` Elternteil ist. */
function linkingFamily(model: GedcomModel, childXref: string | undefined, parentXref: string | undefined): { xref?: string; pedi?: Pedigree } {
  const child = model.individual(childXref);
  if (!child) return {};
  const pf = model.parentFamiliesOf(child).find((p) => model.parentsIn(p.fam).some((x) => x.xref === parentXref));
  return { xref: pf?.fam.xref, pedi: pf?.pedi };
}

function spousesOf(model: GedcomModel, indi: GedcomNode): GedcomNode[] {
  return model
    .familiesAsSpouse(indi)
    .map((f) => model.spouseIn(f, indi))
    .filter((s): s is GedcomNode => s !== undefined);
}

/**
 * Blutsverwandtschaft über den nächsten gemeinsamen Vorfahren (oder
 * undefined). Mit `lineage = "all"` auch über Adoptiv-/Pflegefamilien.
 */
export function bloodRelation(model: GedcomModel, a: GedcomNode, b: GedcomNode, lineage: Lineage = "birth"): BloodRelation | undefined {
  const ancA = ancestorsOf(model, a, lineage);
  const ancB = ancestorsOf(model, b, lineage);
  let best = Infinity;
  for (const [x, ia] of ancA) {
    const ib = ancB.get(x);
    if (ib) best = Math.min(best, ia.dist + ib.dist);
  }
  if (best === Infinity) return undefined;

  const common = [...ancA.keys()].filter((x) => ancB.has(x) && ancA.get(x)!.dist + ancB.get(x)!.dist === best);
  // Bevorzugt den Vorfahren mit dem kleinsten Abstand zu A (bei gleicher Summe stabil).
  common.sort((x, y) => ancA.get(x)!.dist - ancA.get(y)!.dist);
  const first = common[0];
  const up = ancA.get(first)!.dist;
  const down = ancB.get(first)!.dist;
  // Gemeinsame Vorfahren auf gleicher Ebene: das Elternpaar (voll) oder nur einer (halb).
  const atSame = common.filter((x) => ancA.get(x)!.dist === up);
  const partner = spousesOf(model, model.individual(first)!).find((s) => atSame.includes(s.xref!));
  const ancestors = partner ? [first, partner.xref!] : [first];
  const pathA = pathTo(ancA, first);
  const pathB = pathTo(ancB, first);
  // „Halb": Die beiden Linien gehen von verschiedenen Familien (Partnerschaften)
  // des Vorfahren aus. Ist nur ein Elternteil erfasst, gilt die Linie als voll.
  const famOf = (path: string[]) => linkingFamily(model, path[path.length - 2], path[path.length - 1]).xref;
  const half = up > 0 && down > 0 && famOf(pathA) !== famOf(pathB);
  return { up, down, ancestors, half, pathA, pathB };
}

const STEP_LABEL: Record<Locale, Record<StepKind, (sex: Sex) => string>> = {
  de: {
    parent: (s) => pick(s, "Vater", "Mutter", "Elternteil"),
    child: (s) => pick(s, "Sohn", "Tochter", "Kind"),
    spouse: (s) => pick(s, "Ehemann", "Ehefrau", "Partner"),
  },
  en: {
    parent: (s) => pick(s, "father", "mother", "parent"),
    child: (s) => pick(s, "son", "daughter", "child"),
    spouse: (s) => pick(s, "husband", "wife", "partner"),
  },
};

/** Kürzester Weg über Eltern, Kinder und Partner (BFS). */
export function shortestPath(model: GedcomModel, a: GedcomNode, b: GedcomNode): PathStep[] | undefined {
  const prev = new Map<string, { from?: string; via?: StepKind }>([[a.xref!, {}]]);
  const queue = [a];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.xref === b.xref) break;
    const next: [GedcomNode, StepKind][] = [
      ...parentsVia(model, cur, "all").map((p) => [p, "parent"] as [GedcomNode, StepKind]),
      ...model.childrenOfPerson(cur).map((c) => [c, "child"] as [GedcomNode, StepKind]),
      ...spousesOf(model, cur).map((s) => [s, "spouse"] as [GedcomNode, StepKind]),
    ];
    for (const [n, via] of next) {
      if (prev.has(n.xref!)) continue;
      prev.set(n.xref!, { from: cur.xref!, via });
      queue.push(n);
    }
  }
  if (!prev.has(b.xref!)) return undefined;
  const steps: PathStep[] = [];
  let cur: string | undefined = b.xref!;
  while (cur) {
    const p: { from?: string; via?: StepKind } = prev.get(cur)!;
    steps.push({ xref: cur, via: p.via });
    cur = p.from;
  }
  return steps.reverse();
}

/** Kettenbeschreibung, z. B. „Ehefrau des Sohnes" → hier als „Sohn → Ehefrau". */
export function pathLabel(model: GedcomModel, path: PathStep[], locale: Locale = getLocale()): string {
  return path
    .slice(1)
    .map((s) => STEP_LABEL[locale][s.via!](sexOf(model.individual(s.xref)!)))
    .join(" → ");
}

function inlawLabel(rel: BloodRelation, spouseOf: "A" | "B", sexB: Sex, model: GedcomModel, locale: Locale): string {
  const { up, down } = rel;
  if (locale === "en") return inlawLabelEn(rel, spouseOf, sexB, model);
  if (spouseOf === "B") {
    // B ist Partner eines Blutsverwandten R von A
    if (up === 0 && down === 1) return pick(sexB, "Schwiegersohn", "Schwiegertochter", "Schwiegerkind");
    if (up === 1 && down === 1) return pick(sexB, "Schwager", "Schwägerin", "Schwager/Schwägerin");
    if (up === 1 && down === 0) return pick(sexB, "Stiefvater", "Stiefmutter", "Stiefelternteil");
    const relSex = sexOf(model.individual(rel.pathB[0])!);
    const r = bloodLabel(up, down, relSex, rel.half, "de");
    return `${pick(sexB, "Ehemann", "Ehefrau", "Partner")} ${genitiv(relSex, r)}`;
  }
  // B ist Blutsverwandter des Partners P von A
  if (up === 1 && down === 0) return pick(sexB, "Schwiegervater", "Schwiegermutter", "Schwiegerelternteil");
  if (up === 1 && down === 1) return pick(sexB, "Schwager", "Schwägerin", "Schwager/Schwägerin");
  if (up === 0 && down === 1) return pick(sexB, "Stiefsohn", "Stieftochter", "Stiefkind");
  const spouseSex = sexOf(model.individual(rel.pathA[0])!);
  return `${bloodLabel(up, down, sexB, rel.half, "de")} ${pick(spouseSex, "des Ehemanns", "der Ehefrau", "des Partners")}`;
}

function inlawLabelEn(rel: BloodRelation, spouseOf: "A" | "B", sexB: Sex, model: GedcomModel): string {
  const { up, down } = rel;
  if (spouseOf === "B") {
    if (up === 0 && down === 1) return pick(sexB, "son-in-law", "daughter-in-law", "child-in-law");
    if (up === 1 && down === 1) return pick(sexB, "brother-in-law", "sister-in-law", "sibling-in-law");
    if (up === 1 && down === 0) return pick(sexB, "stepfather", "stepmother", "stepparent");
    const relSex = sexOf(model.individual(rel.pathB[0])!);
    return `${pick(sexB, "husband", "wife", "partner")} of the ${bloodLabelEn(up, down, relSex, rel.half)}`;
  }
  if (up === 1 && down === 0) return pick(sexB, "father-in-law", "mother-in-law", "parent-in-law");
  if (up === 1 && down === 1) return pick(sexB, "brother-in-law", "sister-in-law", "sibling-in-law");
  if (up === 0 && down === 1) return pick(sexB, "stepson", "stepdaughter", "stepchild");
  const spouseSex = sexOf(model.individual(rel.pathA[0])!);
  return `${bloodLabelEn(up, down, sexB, rel.half)} of the ${pick(spouseSex, "husband", "wife", "partner")}`;
}

/** Nicht-leibliche Verbindungen auf den Pfaden (Kind → Elternteil). */
function pedigreesOnPaths(model: GedcomModel, rel: BloodRelation): Set<Pedigree> {
  const out = new Set<Pedigree>();
  for (const path of [rel.pathA, rel.pathB]) {
    for (let i = 0; i + 1 < path.length; i++) {
      const pedi = linkingFamily(model, path[i], path[i + 1]).pedi;
      if (pedi && pedi !== "birth") out.add(pedi);
    }
  }
  return out;
}

const SOCIAL_SUFFIX: Record<Locale, Record<Pedigree, string>> = {
  de: { birth: "", adopted: "durch Adoption", foster: "durch Pflegschaft", sealing: "durch Siegelung" },
  en: { birth: "", adopted: "by adoption", foster: "by fostering", sealing: "by sealing" },
};

/** „Adoptivvater“, „Pflegeschwester“, „Großmutter (durch Adoption)“ … */
function socialLabel(rel: BloodRelation, sexB: Sex, kind: Pedigree, locale: Locale): string {
  if (locale === "en") {
    const { up, down } = rel;
    if (kind === "adopted" || kind === "foster") {
      const adj = kind === "adopted" ? "adoptive" : "foster";
      if (up === 1 && down === 0) return `${adj} ${pick(sexB, "father", "mother", "parent")}`;
      if (up === 0 && down === 1) return `${kind === "adopted" ? "adopted" : "foster"} ${pick(sexB, "son", "daughter", "child")}`;
      if (up === 1 && down === 1) return `${adj} ${pick(sexB, "brother", "sister", "sibling")}`;
    }
    return `${bloodLabelEn(up, down, sexB, false)} (${SOCIAL_SUFFIX.en[kind]})`;
  }
  const prefix = kind === "adopted" ? "Adoptiv" : kind === "foster" ? "Pflege" : "";
  const { up, down } = rel;
  if (prefix && up === 1 && down === 0) return prefix + pick(sexB, "vater", "mutter", "elternteil");
  if (prefix && up === 0 && down === 1) return prefix + pick(sexB, "sohn", "tochter", "kind");
  if (prefix && up === 1 && down === 1) return prefix + pick(sexB, "bruder", "schwester", "geschwister");
  return `${bloodLabel(up, down, sexB, false, "de")} (${SOCIAL_SUFFIX.de[kind]})`;
}

/** Genitiv: „der Tante", „des Cousins 2. Grades", „des Großneffen". */
function genitiv(sex: Sex, label: string): string {
  if (sex === "F") return `der ${label}`;
  if (sex === "M") return `des ${label.replace(/^\S+/, (w) => (/neffe$/i.test(w) ? `${w}n` : `${w}s`))}`;
  return `von: ${label}`;
}

/** Hauptfunktion: Wie ist B mit A verwandt? */
export function relationship(model: GedcomModel, aXref: string, bXref: string, locale: Locale = getLocale()): Relationship {
  const en = locale === "en";
  const a = model.individual(aXref);
  const b = model.individual(bXref);
  if (!a || !b) return { kind: "none", label: en ? "person not found" : "Person nicht gefunden" };
  if (aXref === bXref) return { kind: "self", label: en ? "the same person" : "dieselbe Person" };
  const sexB = sexOf(b);

  const blood = bloodRelation(model, a, b);
  if (blood) return { kind: "blood", label: bloodLabel(blood.up, blood.down, sexB, blood.half, locale), blood };

  if (spousesOf(model, a).some((s) => s.xref === bXref)) {
    return { kind: "spouse", label: en ? pick(sexB, "husband", "wife", "partner") : pick(sexB, "Ehemann", "Ehefrau", "Partner") };
  }

  // Adoptiv-/Pflegeverhältnis: über alle Elternfamilien verbunden
  const social = bloodRelation(model, a, b, "all");
  if (social) {
    const kinds = pedigreesOnPaths(model, social);
    const kind: Pedigree = kinds.has("adopted") ? "adopted" : kinds.has("foster") ? "foster" : kinds.has("sealing") ? "sealing" : "birth";
    if (kind !== "birth") {
      return { kind: "social", label: socialLabel(social, sexB, kind, locale), blood: social, pedigree: kind };
    }
  }

  // Angeheiratet: nächste Variante (kleinste Generationssumme) über einen Partner
  let best: Relationship | undefined;
  let bestScore = Infinity;
  for (const sp of spousesOf(model, b)) {
    const r = bloodRelation(model, a, sp);
    if (r && r.up + r.down < bestScore) {
      bestScore = r.up + r.down;
      best = { kind: "inlaw", label: inlawLabel(r, "B", sexB, model, locale), via: { spouseOf: "B", spouseXref: sp.xref!, blood: r } };
    }
  }
  for (const sp of spousesOf(model, a)) {
    const r = bloodRelation(model, sp, b);
    if (r && r.up + r.down < bestScore) {
      bestScore = r.up + r.down;
      best = { kind: "inlaw", label: inlawLabel(r, "A", sexB, model, locale), via: { spouseOf: "A", spouseXref: sp.xref!, blood: r } };
    }
  }
  if (best) return best;

  const path = shortestPath(model, a, b);
  if (path) return { kind: "path", label: pathLabel(model, path, locale), path };
  return { kind: "none", label: en ? "no connection in the family tree" : "keine Verbindung im Stammbaum" };
}
