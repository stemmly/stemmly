/**
 * Zeitleiste einer Person: eigene Ereignisse, Ereignisse der eigenen
 * Partnerfamilien, auf Wunsch Geburt, Heirat und Tod der nächsten Angehörigen
 * (Eltern, Geschwister, Partner, Kinder) und geschichtliche Ereignisse
 * derselben Zeit und Gegend. Mit dem Alter der Person bei jedem Ereignis.
 *
 * Ungenaue Daten werden wie überall nach `dateSortKey` eingeordnet
 * (`BEF 1900 < 1900 < ABT 1900 < AFT 1900`); das Alter ist dann als
 * ungefähr gekennzeichnet.
 */

import type { GedcomNode } from "./parser";
import { customEventsOf, eventsOf, sexOf, type EventInfo, type GedcomModel } from "./model";
import { gregorianStart, type GedcomDate } from "./dates";
import { APPROX_YEARS, birthRange, dateRange, deathRange, hasDeathEvidence } from "./lifedates";
import { parsePlace } from "./geocode";
import { getLocale, localized, type Locale } from "./i18n";
import { EUROPEAN_COUNTRIES, HISTORY_EVENTS, type HistoryEvent } from "./history-events";

export type TimelineRole =
  | "father" | "mother" | "parent"
  | "brother" | "sister" | "sibling"
  | "husband" | "wife" | "partner"
  | "son" | "daughter" | "child";

export const TIMELINE_ROLE_LABELS_DE: Record<TimelineRole, string> = {
  father: "Vater",
  mother: "Mutter",
  parent: "Elternteil",
  brother: "Bruder",
  sister: "Schwester",
  sibling: "Geschwister",
  husband: "Ehemann",
  wife: "Ehefrau",
  partner: "Partner",
  son: "Sohn",
  daughter: "Tochter",
  child: "Kind",
};

export const TIMELINE_ROLE_LABELS_EN: Record<TimelineRole, string> = {
  father: "Father",
  mother: "Mother",
  parent: "Parent",
  brother: "Brother",
  sister: "Sister",
  sibling: "Sibling",
  husband: "Husband",
  wife: "Wife",
  partner: "Partner",
  son: "Son",
  daughter: "Daughter",
  child: "Child",
};

export function timelineRoleLabels(): Record<TimelineRole, string> {
  return localized({ de: TIMELINE_ROLE_LABELS_DE, en: TIMELINE_ROLE_LABELS_EN });
}

/** Alter in vollendeten Jahren; `approx`, wenn ungenaue Daten das Ergebnis um ein Jahr verschieben können. */
export interface TimelineAge {
  years: number;
  approx: boolean;
}

export interface TimelineEventItem {
  kind: "event";
  /** `own`: Person selbst · `family`: eigene Partnerfamilie · `relative`: Angehörige(r). */
  source: "own" | "family" | "relative";
  event: EventInfo;
  /** Angehörige(r) bzw. bei Familienereignissen der Partner. */
  person?: GedcomNode;
  role?: TimelineRole;
  year: number;
  sortKey: number;
  age?: TimelineAge;
}

export interface TimelineHistoryItem {
  kind: "history";
  event: HistoryEvent;
  text: string;
  year: number;
  sortKey: number;
  /** Alter zu Beginn des Ereignisses. */
  age?: TimelineAge;
}

export type TimelineItem = TimelineEventItem | TimelineHistoryItem;

export interface Timeline {
  /** Chronologisch sortiert. */
  items: TimelineItem[];
  /** Eigene Ereignisse ohne auswertbares Datum. */
  undated: EventInfo[];
  /** Betrachteter Zeitraum (Jahre) für Angehörige und Weltgeschehen. */
  span?: { from: number; to: number };
}

export interface TimelineOptions {
  /** Ereignisse der Angehörigen (Standard: ja). */
  relatives?: boolean;
  /** Geschichtliche Ereignisse (Standard: nein). */
  history?: boolean;
  approxYears?: number;
  /** Aktuelles Jahr (für Tests). */
  now?: number;
  locale?: Locale;
  /** Eigene Liste statt `HISTORY_EVENTS` (für Tests). */
  historyEvents?: HistoryEvent[];
}

/** Farbgruppe eines Ereignisses (Geburt, Tod, Heirat, Sonstiges). */
export function timelineEventKind(tag: string): "birth" | "death" | "marriage" | "other" {
  if (BIRTH_TAGS.includes(tag)) return "birth";
  if (DEATH_TAGS.includes(tag)) return "death";
  if (["MARR", "MARB", "MARC", "MARL", "MARS", "ENGA"].includes(tag)) return "marriage";
  return "other";
}

const BIRTH_TAGS = ["BIRT", "CHR", "BAPM"];
const DEATH_TAGS = ["DEAT", "BURI", "CREM"];
/** Längste angenommene Lebensdauer, wenn kein Tod bekannt ist. */
const MAX_LIFE = 100;

const dated = (ev: EventInfo): ev is EventInfo & { date: GedcomDate } => ev.date?.date !== undefined;

const allEvents = (node: GedcomNode) => [...eventsOf(node), ...customEventsOf(node)];

/** Erstes datiertes Ereignis aus `tags` (in dieser Rangfolge). */
function firstDated(indi: GedcomNode, tags: string[]): EventInfo | undefined {
  const evs = eventsOf(indi).filter(dated);
  for (const t of tags) {
    const ev = evs.find((e) => e.tag === t);
    if (ev) return ev;
  }
  return undefined;
}

/** Jahr (mit Bruchteil) für Fenster-Vergleiche: Anfang des Datums. */
function startYear(date: GedcomDate): number | undefined {
  const r = dateRange(date, 0);
  if (!r) return undefined;
  return Number.isFinite(r.min) ? r.min : r.max - 1;
}

/**
 * Alter bei einem Ereignis aus Geburts- und Ereignisdatum, jeweils ab ihrem
 * ersten möglichen Tag. Undefined vor der Geburt.
 */
export function ageAt(birth: GedcomDate | undefined, at: GedcomDate): TimelineAge | undefined {
  if (!birth?.date || !at.date) return undefined;
  const b = gregorianStart(birth.date);
  const x = gregorianStart(at.date);
  let years = x.year - b.year;
  let approx = !!birth.qualifier || !!at.qualifier;
  if (b.month !== undefined && x.month !== undefined) {
    if (x.month < b.month) years--;
    else if (x.month === b.month) {
      if (b.day !== undefined && x.day !== undefined) {
        if (x.day < b.day) years--;
      } else approx ||= years > 0;
    }
  } else approx ||= years > 0;
  if (years < 0) return undefined;
  return { years, approx };
}

function roleOf(indi: GedcomNode, m: TimelineRole, f: TimelineRole, u: TimelineRole): TimelineRole {
  const s = sexOf(indi);
  return s === "M" ? m : s === "F" ? f : u;
}

/** Länder eines Ortes; Angaben nur mit deutschem Bundesland gelten als Deutschland. */
function countriesOf(place: string | undefined): string[] {
  if (!place) return [];
  const p = parsePlace(place);
  return p.countries ?? (p.state ? ["DE"] : []);
}

/** Häufige Länder im ganzen Baum (Ersatz, wenn die Orte der Person keins nennen). */
function treeCountries(model: GedcomModel, locale: Locale): string[] {
  const count = new Map<string, number>();
  let located = 0;
  const seen = new Map<string, string[]>();
  for (const indi of model.individuals.values()) {
    for (const ev of eventsOf(indi)) {
      if (!ev.place) continue;
      let cs = seen.get(ev.place);
      if (!cs) seen.set(ev.place, (cs = countriesOf(ev.place)));
      if (cs.length === 0) continue;
      located++;
      for (const c of cs) count.set(c, (count.get(c) ?? 0) + 1);
    }
  }
  const main = [...count].filter(([, n]) => n >= located * 0.1).map(([c]) => c);
  if (main.length) return main;
  return locale === "de" ? ["DE"] : [];
}

function regionMatches(regions: string[], countries: Set<string>): boolean {
  for (const r of regions) {
    if (r === "*") return true;
    if (r === "EU") {
      for (const c of countries) if (EUROPEAN_COUNTRIES.has(c)) return true;
    } else if (countries.has(r)) return true;
  }
  return false;
}

export function timelineOf(model: GedcomModel, person: GedcomNode, o: TimelineOptions = {}): Timeline {
  const approxYears = o.approxYears ?? APPROX_YEARS;
  const locale = o.locale ?? getLocale();
  const now = o.now ?? new Date().getFullYear();
  const birth = firstDated(person, BIRTH_TAGS)?.date;

  const items: TimelineItem[] = [];
  const undated: EventInfo[] = [];
  const push = (source: TimelineEventItem["source"], ev: EventInfo, extra: Partial<TimelineEventItem> = {}) => {
    if (!dated(ev)) {
      if (source === "own") undated.push(ev);
      return;
    }
    const year = gregorianStart(ev.date.date!).year;
    // Bei der eigenen Geburt bzw. Taufe kein Alter („0“ bzw. „ca. 0“ sagt nichts)
    const age = source === "own" && BIRTH_TAGS.includes(ev.tag) ? undefined : ageAt(birth, ev.date);
    items.push({ kind: "event", source, event: ev, year, sortKey: ev.sortKey, age, ...extra });
  };

  for (const ev of allEvents(person)) push("own", ev);
  const families = model.familiesAsSpouse(person);
  for (const fam of families) {
    const spouse = model.spouseIn(fam, person);
    const role = spouse ? roleOf(spouse, "husband", "wife", "partner") : undefined;
    for (const ev of allEvents(fam)) push("family", ev, { person: spouse, role });
  }

  // Zeitraum des Lebens: für Angehörige und Weltgeschehen
  const own = items.map((i) => i.year);
  const b = birthRange(person, approxYears);
  const d = deathRange(person, approxYears);
  const from = b ? (Number.isFinite(b.min) ? b.min : b.max - 1) : own.length ? Math.min(...own) : undefined;
  let to: number | undefined;
  if (d) to = Number.isFinite(d.max) ? d.max : d.min + 1;
  else if (from !== undefined) {
    const last = own.length ? Math.max(...own) + 1 : from;
    to = hasDeathEvidence(person) ? last : Math.max(last, Math.min(from + MAX_LIFE, now + 1));
  }
  const span = from !== undefined && to !== undefined ? { from: Math.floor(from), to: Math.floor(to) } : undefined;
  const inSpan = (ev: EventInfo) => {
    if (from === undefined || to === undefined || !dated(ev)) return false;
    const y = startYear(ev.date);
    return y !== undefined && y >= from && y < to;
  };

  if (o.relatives !== false && span) {
    const relative = (indi: GedcomNode, role: TimelineRole, which: ("birth" | "marriage" | "death")[]) => {
      if (which.includes("birth")) {
        const ev = firstDated(indi, BIRTH_TAGS);
        if (ev && inSpan(ev)) push("relative", ev, { person: indi, role });
      }
      if (which.includes("marriage")) {
        for (const fam of model.familiesAsSpouse(indi)) {
          const ev = eventsOf(fam).find((e) => e.tag === "MARR" && dated(e));
          if (ev && inSpan(ev)) push("relative", ev, { person: indi, role });
        }
      }
      if (which.includes("death")) {
        const ev = firstDated(indi, DEATH_TAGS);
        if (ev && inSpan(ev)) push("relative", ev, { person: indi, role });
      }
    };
    for (const p of model.parentsOf(person)) relative(p, roleOf(p, "father", "mother", "parent"), ["death"]);
    for (const s of model.siblingsOf(person)) relative(s, roleOf(s, "brother", "sister", "sibling"), ["birth", "marriage", "death"]);
    for (const fam of families) {
      const spouse = model.spouseIn(fam, person);
      if (spouse) relative(spouse, roleOf(spouse, "husband", "wife", "partner"), ["death"]);
    }
    const children = new Set<GedcomNode>();
    for (const fam of families) for (const c of model.childrenIn(fam)) children.add(c);
    for (const c of children) relative(c, roleOf(c, "son", "daughter", "child"), ["birth", "marriage", "death"]);
  }

  if (o.history && span) {
    // Aufenthaltsorte der Person über die Zeit (eigene und Familienereignisse mit Land)
    const located = items
      .filter((i): i is TimelineEventItem => i.kind === "event" && i.source !== "relative")
      .map((i) => ({ year: i.year, tag: i.event.tag, countries: countriesOf(i.event.place) }))
      .filter((l) => l.countries.length > 0)
      .sort((a, c) => a.year - c.year);
    let fallback: Set<string> | undefined;
    /** Länder, in denen die Person in diesen Jahren lebte: letzter Ort davor und alle Orte darin. */
    const regionsDuring = (start: number, end: number): Set<string> => {
      if (located.length === 0) return (fallback ??= new Set(treeCountries(model, locale)));
      // Vor dem ersten bekannten Ort gilt dieser (z. B. Geburtsort ohne Land, Auswanderung später)
      const i = located.findLastIndex((l) => l.year < start);
      // Nach einer Auswanderung (Ort = Abfahrtshafen) gilt der nächste bekannte Ort
      const before = i < 0 ? located[0] : located[i].tag === "EMIG" ? (located[i + 1] ?? located[i]) : located[i];
      const set = new Set(before.countries);
      for (const l of located) if (l.year >= start && l.year <= end) l.countries.forEach((c) => set.add(c));
      return set;
    };
    for (const h of o.historyEvents ?? HISTORY_EVENTS) {
      const end = h.to ?? h.from;
      if (end < span.from || h.from > span.to) continue;
      if (!regionMatches(h.regions, regionsDuring(Math.max(h.from, span.from), Math.min(end, span.to)))) continue;
      const startDate: GedcomDate = { raw: String(h.from), date: { year: h.from } };
      items.push({
        kind: "history",
        event: h,
        text: localized(h.text, locale),
        year: h.from,
        sortKey: h.from * 10000 + 0.3,
        age: ageAt(birth, startDate),
      });
    }
  }

  items.sort((a, c) => a.sortKey - c.sortKey || order(a) - order(c));
  return { items, undated, span };
}

/** Gleiches Datum: eigene vor Familien-, Angehörigen- und geschichtlichen Ereignissen. */
function order(i: TimelineItem): number {
  if (i.kind === "history") return 3;
  return i.source === "own" ? 0 : i.source === "family" ? 1 : 2;
}
