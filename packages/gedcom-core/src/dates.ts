/**
 * GEDCOM-Datumswerte parsen, deutsch formatieren und sortierbar machen.
 * Unterstützt: "10 JUL 1979", "JUL 1979", "1979", Doppeldatierung "1700/01",
 * die Qualifizierer ABT/CAL/EST/BEF/AFT, BET … AND …, FROM … TO …, TO …,
 * interpretierte Daten "INT 1890 (Text)", reinen Datumstext "(Text)" und
 * die Kalender-Escapes @#DJULIAN@, @#DHEBREW@, @#DFRENCH R@, @#DGREGORIAN@.
 *
 * Sortierung, Zeiträume und Jahreszahlen rechnen immer gregorianisch;
 * angezeigt wird im Originalkalender („3. März 1690 (jul.)“).
 */

import {
  CALENDAR_ESCAPES,
  CALENDAR_SUFFIX_DE,
  CALENDAR_SUFFIX_EN,
  FRENCH_MONTHS,
  FRENCH_MONTH_NAMES_DE,
  FRENCH_MONTH_NAMES_EN,
  HEBREW_MONTHS,
  HEBREW_MONTH_NAMES_DE,
  HEBREW_MONTH_NAMES_EN,
  daysInMonthOf,
  jdnBounds,
  jdnToGregorian,
  roman,
  type Calendar,
} from "./calendar";
import { getLocale, type Locale } from "./i18n";

export interface SimpleDate {
  year: number;
  month?: number; // 1–12
  day?: number;
  /** Zweite Jahresangabe bei Doppeldatierung, z. B. "01" in "1700/01". */
  dual?: string;
  /** Kalender, falls nicht gregorianisch (Monat dann in dessen Zählung). */
  calendar?: Exclude<Calendar, "gregorian">;
}

export type DateQualifier = "ABT" | "CAL" | "EST" | "BEF" | "AFT" | "BET" | "FROM" | "TO";

export interface GedcomDate {
  /** Originaltext, falls nicht parsebar nur dieser. */
  raw: string;
  qualifier?: DateQualifier;
  date?: SimpleDate;
  /** Zweites Datum bei BET…AND… bzw. FROM…TO…. */
  date2?: SimpleDate;
  /** Datumstext: "(Text)" allein oder der Zusatz bei "INT Datum (Text)". */
  phrase?: string;
  /** "INT": Datum wurde aus dem Datumstext interpretiert. */
  interpreted?: boolean;
}

export const GEDCOM_MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
] as const;

export const MONTH_NAMES_DE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

export const MONTH_NAMES_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Monatsnamen je Sprache und Kalender. */
function monthNames(calendar: Calendar | undefined, locale: Locale): string[] {
  if (calendar === "hebrew") return locale === "de" ? HEBREW_MONTH_NAMES_DE : HEBREW_MONTH_NAMES_EN;
  if (calendar === "french") return locale === "de" ? FRENCH_MONTH_NAMES_DE : FRENCH_MONTH_NAMES_EN;
  return locale === "de" ? MONTH_NAMES_DE : MONTH_NAMES_EN;
}

/** Monatsname des gregorianischen Kalenders (1–12) in der aktuellen Sprache. */
export function monthName(month: number, locale: Locale = getLocale()): string {
  return monthNames(undefined, locale)[month - 1];
}

/** Tage im Monat (gregorianisch). */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

const ESCAPE_RE = /^(@#D[^@]+@)\s*/;

/** Kalender eines Escapes; null = unbekannter Kalender (z. B. @#DROMAN@). */
function calendarOfEscape(escape: string): Calendar | null {
  return CALENDAR_ESCAPES[escape.toUpperCase()] ?? null;
}

function monthIndex(cal: Calendar, token: string): number | undefined {
  const list: readonly string[] = cal === "hebrew" ? HEBREW_MONTHS : cal === "french" ? FRENCH_MONTHS : GEDCOM_MONTHS;
  const i = list.indexOf(token);
  return i < 0 ? undefined : i + 1;
}

const SIMPLE_RE = /^(?:(\d{1,2}) )?(?:([A-Z]{3,4}) )?(\d{1,4})(?:\/(\d{2}))?$/;

/**
 * Ein einzelnes Datum, ggf. mit eigenem Kalender-Escape. `cal` ist der für
 * den ganzen Wert vorangestellte Kalender. Unbekannter Kalender → `null`,
 * ungültiges Datum → undefined.
 */
function parseSimpleCal(text: string, cal: Calendar = "gregorian"): SimpleDate | undefined | null {
  let t = text.trim();
  const esc = ESCAPE_RE.exec(t);
  if (esc) {
    const c = calendarOfEscape(esc[1]);
    if (c === null) return null;
    cal = c;
    t = t.slice(esc[0].length);
  }
  const m = SIMPLE_RE.exec(t);
  if (!m) return undefined;
  // Jahre: 3–4 Stellen, im Revolutionskalender 1–2 (Jahr I bis XIV)
  if (cal === "french" ? m[3].length > 2 : m[3].length < 3) return undefined;
  const month = m[2] ? monthIndex(cal, m[2]) : undefined;
  if (m[2] && !month) return undefined;
  const day = m[1] ? Number(m[1]) : undefined;
  if (day !== undefined && month === undefined) return undefined;
  if (m[4] && cal !== "gregorian" && cal !== "julian") return undefined;
  const d: SimpleDate = { year: Number(m[3]), month, day };
  if (m[4]) d.dual = m[4];
  if (cal !== "gregorian") d.calendar = cal;
  const effYear = effectiveYear(d);
  if (month !== undefined && daysInMonthOf(cal, effYear, month) === 0) return undefined;
  if (day !== undefined && (day < 1 || day > daysInMonthOf(cal, effYear, month!))) return undefined;
  return d;
}

function parseSimple(text: string, cal?: Calendar): SimpleDate | undefined {
  return parseSimpleCal(text, cal) ?? undefined;
}

/**
 * Jahr nach heutigem Jahresbeginn (1. Januar): bei Doppeldatierung
 * „1700/01“ das zweite Jahr (1701).
 */
export function effectiveYear(d: SimpleDate): number {
  if (!d.dual) return d.year;
  const c = Math.floor(d.year / 100) * 100 + Number(d.dual);
  return c < d.year ? c + 100 : c;
}

/** Kalender-Escape vor dem ganzen Wert, z. B. "@#DJULIAN@ ABT 1690". */
function leadingCalendar(text: string): { cal?: Calendar; rest: string; unknown?: boolean } {
  const m = /^(@#D[^@]+@)\s+(?=(?:ABT|CAL|EST|BEF|AFT|BET|FROM|TO|INT)\b)/i.exec(text);
  if (!m) return { rest: text };
  const cal = calendarOfEscape(m[1]);
  return cal === null ? { rest: text, unknown: true } : { cal, rest: text.slice(m[0].length) };
}

/** Datumstext in Klammern am Ende, z. B. "INT 1890 (laut Kirchenbuch)". */
const INT_RE = /^INT\s+(.+?)\s*\((.*)\)$/is;
const PHRASE_RE = /^\((.*)\)$/s;

export function parseGedcomDate(raw: string): GedcomDate {
  const lead = leadingCalendar(raw.trim());
  const trimmed = lead.rest;
  const cal = lead.cal;

  let m = PHRASE_RE.exec(trimmed);
  if (m) return { raw, phrase: m[1] };
  m = INT_RE.exec(trimmed);
  if (m) {
    return { raw, date: parseSimple(m[1].toUpperCase(), cal), phrase: m[2], interpreted: true };
  }

  const text = trimmed.toUpperCase().replace(/\s+/g, " ");
  m = /^BET (.+) AND (.+)$/.exec(text);
  if (m) {
    return { raw, qualifier: "BET", date: parseSimple(m[1], cal), date2: parseSimple(m[2], cal) };
  }
  m = /^FROM (.+?)(?: TO (.+))?$/.exec(text);
  if (m) {
    return { raw, qualifier: "FROM", date: parseSimple(m[1], cal), date2: m[2] ? parseSimple(m[2], cal) : undefined };
  }
  m = /^(ABT|CAL|EST|BEF|AFT|TO) (.+)$/.exec(text);
  if (m) {
    return { raw, qualifier: m[1] as DateQualifier, date: parseSimple(m[2], cal) };
  }
  return { raw, date: parseSimple(text, cal) };
}

/**
 * Ist der Wert ein gültiges GEDCOM-5.5.1-Datum? Julianische, jüdische und
 * französische Daten werden mit ihrem Kalender geprüft; Werte mit
 * unbekanntem Kalender-Escape (z. B. `@#DROMAN@`) gelten als gültig.
 */
export function isValidGedcomDate(raw: string): boolean {
  const lead = leadingCalendar(raw.trim());
  if (lead.unknown) return true;
  const t = lead.rest;
  if (!t) return false;
  if (PHRASE_RE.test(t)) return true;
  let unknown = false;
  const ok = (s: string) => {
    const r = parseSimpleCal(s, lead.cal);
    if (r === null) unknown = true;
    return r !== undefined && r !== null;
  };
  const int = INT_RE.exec(t);
  if (int) return ok(int[1].toUpperCase()) || unknown;
  const u = t.toUpperCase().replace(/\s+/g, " ");
  let m = /^BET (.+) AND (.+)$/.exec(u);
  if (m) return (ok(m[1]) && ok(m[2])) || unknown;
  m = /^FROM (.+?) TO (.+)$/.exec(u);
  if (m) return (ok(m[1]) && ok(m[2])) || unknown;
  m = /^(?:FROM|TO|ABT|CAL|EST|BEF|AFT) (.+)$/.exec(u);
  if (m) return ok(m[1]) || unknown;
  return ok(u) || unknown;
}

function formatSimple(d: SimpleDate, locale: Locale, withCalendar = false): string {
  const year =
    d.calendar === "french" ? roman(d.year) : d.dual ? `${d.year}/${d.dual}` : String(d.year);
  let text = year;
  if (d.month !== undefined) {
    const month = monthNames(d.calendar, locale)[d.month - 1];
    // Deutsch „3. März 1690“, Englisch (wie in der Genealogie üblich) „3 March 1690“
    text = d.day === undefined ? `${month} ${year}` : locale === "de" ? `${d.day}. ${month} ${year}` : `${d.day} ${month} ${year}`;
  }
  const suffix = locale === "de" ? CALENDAR_SUFFIX_DE : CALENDAR_SUFFIX_EN;
  return withCalendar && d.calendar ? `${text} (${suffix[d.calendar]})` : text;
}

/** Wörter für Datumsangaben je Sprache. */
const DATE_WORDS: Record<Locale, Record<Exclude<DateQualifier, "BET" | "FROM"> | "between" | "and" | "from" | "fromTo" | "range", string>> = {
  de: { ABT: "um", CAL: "errechnet", EST: "geschätzt", BEF: "vor", AFT: "nach", TO: "bis", between: "zwischen", and: "und", from: "ab", fromTo: "von", range: "bis" },
  en: { ABT: "about", CAL: "calculated", EST: "estimated", BEF: "before", AFT: "after", TO: "to", between: "between", and: "and", from: "from", fromTo: "from", range: "to" },
};

/**
 * Anzeige in der aktuellen (oder angegebenen) Sprache, z. B. „um 1918“,
 * „vor 21. Februar 1966“, „zwischen 1900 und 1910“, „3. März 1690 (jul.)“
 * bzw. „about 1918“, „before 21 February 1966“, „3 March 1690 (Julian)“.
 */
export function formatDate(date: GedcomDate, locale: Locale = getLocale()): string {
  if (!date.date) return date.phrase ?? date.raw;
  // Kalenderzusatz einmal am Ende — außer die beiden Daten einer Spanne
  // stehen in verschiedenen Kalendern oder es folgt ein Datumstext.
  const mixed = date.date2 !== undefined && date.date2.calendar !== date.date.calendar;
  const a = formatSimple(date.date, locale, mixed || !!date.interpreted);
  if (date.interpreted) return date.phrase ? `${a} (${date.phrase})` : a;
  const b = date.date2 ? formatSimple(date.date2, locale, mixed) : "";
  const w = DATE_WORDS[locale];
  let text: string;
  switch (date.qualifier) {
    case "ABT":
    case "CAL":
    case "EST":
    case "BEF":
    case "AFT":
    case "TO":
      text = `${w[date.qualifier]} ${a}`;
      break;
    case "BET": text = date.date2 ? `${w.between} ${a} ${w.and} ${b}` : a; break;
    case "FROM": text = date.date2 ? `${w.fromTo} ${a} ${w.range} ${b}` : `${w.from} ${a}`; break;
    default: text = a;
  }
  const cal = date.date.calendar;
  const suffix = locale === "de" ? CALENDAR_SUFFIX_DE : CALENDAR_SUFFIX_EN;
  return !mixed && cal ? `${text} (${suffix[cal]})` : text;
}

/** Deutsche Anzeige unabhängig von der eingestellten Sprache. */
export function formatDateDe(date: GedcomDate): string {
  return formatDate(date, "de");
}

/**
 * Gregorianische Entsprechung eines nicht-gregorianischen Datums, z. B.
 * „13. März 1690“ für `@#DJULIAN@ 3 MAR 1690`; sonst undefined.
 */
export function gregorianEquivalent(date: GedcomDate, locale: Locale = getLocale()): string | undefined {
  const parts = [date.date, date.date2].filter((d): d is SimpleDate => !!d);
  if (!parts.some((d) => d.calendar)) return undefined;
  const one = (d: SimpleDate): string => {
    const s = gregorianStart(d);
    const e = gregorianEnd(d);
    return s.year === e.year && s.month === e.month && s.day === e.day
      ? formatSimple(s, locale)
      : `${formatSimple(s, locale)} – ${formatSimple(e, locale)}`;
  };
  return parts.map(one).join(` ${DATE_WORDS[locale].range} `);
}

/** Gregorianische Entsprechung auf Deutsch, unabhängig von der eingestellten Sprache. */
export function gregorianEquivalentDe(date: GedcomDate): string | undefined {
  return gregorianEquivalent(date, "de");
}

/** Vollständiges gregorianisches Datum zu einer Julianischen Tageszahl. */
function fromJdn(jdn: number): SimpleDate {
  const g = jdnToGregorian(jdn);
  return { year: g.year, month: g.month, day: g.day };
}

/**
 * Erster Tag eines Datums im gregorianischen Kalender. Gregorianische Daten
 * bleiben unvollständig wie angegeben (nur Doppeldatierung wird aufgelöst),
 * andere Kalender werden auf einen vollständigen Tag umgerechnet.
 */
export function gregorianStart(d: SimpleDate): SimpleDate {
  if (!d.calendar) return d.dual ? { year: effectiveYear(d), month: d.month, day: d.day } : d;
  return fromJdn(jdnBounds(d.calendar, effectiveYear(d), d.month, d.day).start);
}

/** Letzter Tag eines Datums im gregorianischen Kalender (siehe `gregorianStart`). */
export function gregorianEnd(d: SimpleDate): SimpleDate {
  if (!d.calendar) return d.dual ? { year: effectiveYear(d), month: d.month, day: d.day } : d;
  return fromJdn(jdnBounds(d.calendar, effectiveYear(d), d.month, d.day).end);
}

function simpleKey(date: SimpleDate): number {
  const d = gregorianStart(date);
  return d.year * 10000 + (d.month ?? 0) * 100 + (d.day ?? 0);
}

/** Letzter Tag eines (ungenauen) Datums als JJJJMMTT. */
function simpleKeyEnd(date: SimpleDate): number {
  const d = gregorianEnd(date);
  const month = d.month ?? 12;
  return d.year * 10000 + month * 100 + (d.day ?? daysInMonth(d.year, month));
}

/**
 * Numerischer Sortierschlüssel (JJJJMMTT, mit Nachkommastellen für
 * Modifikatoren); undefined wenn kein Datum parsebar. Reihenfolge:
 * `BEF 1900 < 1900 < ABT 1900 < BET 1900 AND … < … < 31 DEC 1900 < AFT 1900`.
 * Spannen (BET/FROM) sortieren wie in Gramps nach ihrem Anfang.
 */
export function dateSortKey(date: GedcomDate): number | undefined {
  if (!date.date) return undefined;
  const base = simpleKey(date.date);
  switch (date.qualifier) {
    case "BEF":
    case "TO":
      return base - 0.5;
    case "AFT":
      return simpleKeyEnd(date.date) + 0.5;
    case "ABT":
    case "CAL":
    case "EST":
      return base + 0.1;
    case "BET":
    case "FROM":
      return base + 0.2;
    default:
      return base;
  }
}

/** Jahreszahl für kompakte Anzeigen (Karten, Diagramme). */
export function yearOf(date: GedcomDate): number | undefined {
  return date.date ? gregorianStart(date.date).year : undefined;
}
