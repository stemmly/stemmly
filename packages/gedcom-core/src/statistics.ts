/**
 * Auswertungen über den ganzen Baum (Plan 4.5): Lebenserwartung, häufigste
 * Namen und Orte, Altersverteilung, Rekorde, Jahrestage („heute vor …
 * Jahren“, Geburtstage der nächsten Tage). Eigenständig umgesetzt; Vorbild
 * waren die Statistik-, Rekord- und Jahrestags-Auswertungen in Gramps.
 */

import type { GedcomNode } from "./parser";
import { GedcomModel, eventOf, nameOf, sexOf, EVENT_LABELS_DE } from "./model";
import { birthRange, deathRange, eventDate, type DateRange } from "./lifedates";
import { gregorianStart, type GedcomDate } from "./dates";

const mid = (r: DateRange) => (r.min + r.max) / 2;
/** Zeitraum ist genau genug für Altersangaben (höchstens zwei Jahre unsicher). */
const precise = (r: DateRange | undefined): r is DateRange => !!r && Number.isFinite(r.min) && Number.isFinite(r.max) && r.max - r.min <= 2;

export interface CountEntry {
  label: string;
  count: number;
}

export interface CenturyStat {
  /** z. B. 1800 für 1800–1899. */
  century: number;
  persons: number;
  /** Durchschnittliches Sterbealter (Jahre) der Personen mit beiden Daten. */
  avgAge?: number;
  withAge: number;
}

export interface TreeStatistics {
  persons: number;
  families: number;
  male: number;
  female: number;
  unknownSex: number;
  withBirth: number;
  withDeath: number;
  /** Durchschnittliches Sterbealter aller mit genauen Daten. */
  avgAge?: number;
  medianAge?: number;
  byCentury: CenturyStat[];
  /** Sterbealter in Zehnjahresgruppen (0–9, 10–19 …). */
  ageGroups: CountEntry[];
  givenMale: CountEntry[];
  givenFemale: CountEntry[];
  surnames: CountEntry[];
  birthPlaces: CountEntry[];
  /** Durchschnittliche Kinderzahl je Familie mit Kindern. */
  avgChildren?: number;
  /** Durchschnittliches Alter bei der ersten Heirat (Männer/Frauen). */
  marriageAgeMale?: number;
  marriageAgeFemale?: number;
  oldest: { xref: string; age: number }[];
  mostChildren: { famXref: string; children: number }[];
}

function top(map: Map<string, number>, n: number): CountEntry[] {
  return [...map]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"))
    .slice(0, n)
    .map(([label, count]) => ({ label, count }));
}

const inc = (m: Map<string, number>, k: string) => k && m.set(k, (m.get(k) ?? 0) + 1);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);

export function treeStatistics(model: GedcomModel, topN = 15): TreeStatistics {
  const ages: { xref: string; age: number; birth: number }[] = [];
  const byCentury = new Map<number, { persons: number; ages: number[] }>();
  const givenM = new Map<string, number>();
  const givenF = new Map<string, number>();
  const surnames = new Map<string, number>();
  const birthPlaces = new Map<string, number>();
  let male = 0, female = 0, unknownSex = 0, withBirth = 0, withDeath = 0;

  for (const [xref, indi] of model.individuals) {
    const sex = sexOf(indi);
    if (sex === "M") male++;
    else if (sex === "F") female++;
    else unknownSex++;
    const n = nameOf(indi);
    const first = n.given.split(/\s+/)[0];
    if (first && !/^(lebende|unbekannt|\(|n\.n\.|nn$)/i.test(first)) inc(sex === "F" ? givenF : sex === "M" ? givenM : new Map(), first);
    if (n.surname.trim()) inc(surnames, n.surname.trim());
    const b = birthRange(indi);
    const d = deathRange(indi);
    if (b) withBirth++;
    if (d || indi.children.some((c) => c.tag === "DEAT")) withDeath++;
    const place = eventOf(indi, "BIRT")?.place ?? eventOf(indi, "CHR")?.place ?? eventOf(indi, "BAPM")?.place;
    if (place) inc(birthPlaces, place.split(",")[0].trim());
    if (precise(b)) {
      const c = Math.floor(mid(b) / 100) * 100;
      const e = byCentury.get(c) ?? { persons: 0, ages: [] };
      e.persons++;
      if (precise(d)) {
        const age = mid(d) - mid(b);
        if (age >= 0 && age < 120) {
          e.ages.push(age);
          ages.push({ xref, age, birth: mid(b) });
        }
      }
      byCentury.set(c, e);
    }
  }

  const sortedAges = ages.map((a) => a.age).sort((x, y) => x - y);
  const groups = new Map<string, number>();
  for (let g = 0; g < 110; g += 10) groups.set(`${g}–${g + 9}`, 0);
  for (const a of sortedAges) {
    const g = Math.min(Math.floor(a / 10) * 10, 100);
    groups.set(`${g}–${g + 9}`, (groups.get(`${g}–${g + 9}`) ?? 0) + 1);
  }

  // Familien: Kinderzahl, Heiratsalter
  const childCounts: number[] = [];
  const mostChildren: { famXref: string; children: number }[] = [];
  const firstMarriage = new Map<string, number>();
  for (const [fx, fam] of model.families) {
    const kids = model.childrenIn(fam).length;
    if (kids) childCounts.push(kids);
    mostChildren.push({ famXref: fx, children: kids });
    const marr = eventDate(fam, "MARR");
    const mr = marr ? rangeOf(marr) : undefined;
    if (!precise(mr)) continue;
    for (const p of model.parentsIn(fam)) {
      const b = birthRange(p);
      if (!precise(b)) continue;
      const age = mid(mr) - mid(b);
      if (age < 10 || age > 90) continue;
      const prev = firstMarriage.get(p.xref!);
      if (prev === undefined || age < prev) firstMarriage.set(p.xref!, age);
    }
  }
  const marriageAges = (s: "M" | "F") =>
    avg([...firstMarriage].filter(([x]) => sexOf(model.individuals.get(x)!) === s).map(([, a]) => a));

  return {
    persons: model.individuals.size,
    families: model.families.size,
    male,
    female,
    unknownSex,
    withBirth,
    withDeath,
    avgAge: avg(sortedAges),
    medianAge: sortedAges.length ? sortedAges[Math.floor(sortedAges.length / 2)] : undefined,
    byCentury: [...byCentury]
      .sort((a, b) => a[0] - b[0])
      .map(([century, e]) => ({ century, persons: e.persons, avgAge: avg(e.ages), withAge: e.ages.length })),
    ageGroups: [...groups].map(([label, count]) => ({ label, count })),
    givenMale: top(givenM, topN),
    givenFemale: top(givenF, topN),
    surnames: top(surnames, topN),
    birthPlaces: top(birthPlaces, topN),
    avgChildren: avg(childCounts),
    marriageAgeMale: marriageAges("M"),
    marriageAgeFemale: marriageAges("F"),
    oldest: ages.sort((a, b) => b.age - a.age).slice(0, 5).map(({ xref, age }) => ({ xref, age })),
    mostChildren: mostChildren.sort((a, b) => b.children - a.children).filter((f) => f.children > 0).slice(0, 5),
  };
}

function rangeOf(d: GedcomDate): DateRange | undefined {
  // nur genaue Tagesdaten bzw. Jahre ohne Zusatz: Auswertung wie bei den Lebensdaten
  if (!d.date) return undefined;
  const s = gregorianStart(d.date);
  if (d.qualifier && d.qualifier !== "ABT" && d.qualifier !== "CAL" && d.qualifier !== "EST") return undefined;
  const min = s.year + ((s.month ?? 1) - 1) / 12 + ((s.day ?? 1) - 1) / 365;
  return { min, max: min + (s.day ? 1 / 365 : s.month ? 1 / 12 : 1) };
}

// --- Jahrestage --------------------------------------------------------------------

export interface Anniversary {
  xref: string;
  /** Bei Familienereignissen: die Familie. */
  famXref?: string;
  tag: string;
  label: string;
  year: number;
  month: number;
  day: number;
  /** Jahre seit dem Ereignis am betrachteten Tag. */
  years: number;
  /** Tage ab `from` (0 = an diesem Tag). */
  inDays: number;
}

const ANNIVERSARY_TAGS = ["BIRT", "CHR", "BAPM", "MARR", "DEAT", "BURI"];

/** Genaue Tagesdaten (gregorianisch umgerechnet) eines Ereignisknotens. */
function exactDay(node: GedcomNode, tag: string): { year: number; month: number; day: number } | undefined {
  const d = eventDate(node, tag);
  if (!d?.date?.day || d.qualifier || d.interpreted) return undefined;
  const g = gregorianStart(d.date);
  return g.day && g.month ? { year: g.year, month: g.month, day: g.day } : undefined;
}

/**
 * Jahrestage im Zeitraum `from` … `from + days` (0 = nur dieser Tag):
 * Geburten, Taufen, Heiraten, Todestage, Bestattungen mit genauem Datum.
 * `living` = nur Geburtstage lebender Personen (für eine Geburtstagsliste).
 */
export function anniversaries(model: GedcomModel, from: Date, days = 0, opts: { tags?: string[]; onlyXrefs?: Set<string> } = {}): Anniversary[] {
  const tags = opts.tags ?? ANNIVERSARY_TAGS;
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const out: Anniversary[] = [];
  const push = (xref: string, node: GedcomNode, tag: string, famXref?: string) => {
    const d = exactDay(node, tag);
    if (!d) return;
    for (let y = start.getFullYear(); y <= start.getFullYear() + 1; y++) {
      // 29. Februar in Nicht-Schaltjahren am 28. feiern
      const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
      const day = d.month === 2 && d.day === 29 && !leap ? 28 : d.day;
      const when = new Date(y, d.month - 1, day);
      const inDays = Math.round((when.getTime() - start.getTime()) / 86400000);
      if (inDays < 0 || inDays > days || y <= d.year) continue;
      out.push({ xref, famXref, tag, label: EVENT_LABELS_DE[tag] ?? tag, ...d, years: y - d.year, inDays });
      break;
    }
  };
  for (const [xref, indi] of model.individuals) {
    if (opts.onlyXrefs && !opts.onlyXrefs.has(xref)) continue;
    for (const tag of tags) if (tag !== "MARR") push(xref, indi, tag);
  }
  if (tags.includes("MARR")) {
    for (const [fx, fam] of model.families) {
      const partner = model.parentsIn(fam).find((p) => !opts.onlyXrefs || opts.onlyXrefs.has(p.xref!));
      if (partner) push(partner.xref!, fam, "MARR", fx);
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays || a.year - b.year);
}
