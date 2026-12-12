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
  FRENCH_MONTHS,
  FRENCH_MONTH_NAMES_DE,
  HEBREW_MONTHS,
  HEBREW_MONTH_NAMES_DE,
  daysInMonthOf,
  jdnBounds,
  jdnToGregorian,
  roman,
  type Calendar,
} from "./calendar";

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

function formatSimpleDe(d: SimpleDate, withCalendar = false): string {
  const year =
    d.calendar === "french" ? roman(d.year) : d.dual ? `${d.year}/${d.dual}` : String(d.year);
  const names = d.calendar === "hebrew" ? HEBREW_MONTH_NAMES_DE : d.calendar === "french" ? FRENCH_MONTH_NAMES_DE : MONTH_NAMES_DE;
  let text = year;
  if (d.month !== undefined) {
    const monthName = names[d.month - 1];
    text = d.day === undefined ? `${monthName} ${year}` : `${d.day}. ${monthName} ${year}`;
  }
  return withCalendar && d.calendar ? `${text} (${CALENDAR_SUFFIX_DE[d.calendar]})` : text;
}

/**
 * Deutsche Anzeige, z. B. "um 1918", "vor 21. Februar 1966", "zwischen 1900
 * und 1910", "3. März 1690 (jul.)".
 */
export function formatDateDe(date: GedcomDate): string {
  if (!date.date) return date.phrase ?? date.raw;
  // Kalenderzusatz einmal am Ende — außer die beiden Daten einer Spanne
  // stehen in verschiedenen Kalendern oder es folgt ein Datumstext.
  const mixed = date.date2 !== undefined && date.date2.calendar !== date.date.calendar;
  const a = formatSimpleDe(date.date, mixed || !!date.interpreted);
  if (date.interpreted) return date.phrase ? `${a} (${date.phrase})` : a;
  const b = date.date2 ? formatSimpleDe(date.date2, mixed) : "";
  let text: string;
  switch (date.qualifier) {
    case "ABT": text = `um ${a}`; break;
    case "CAL": text = `errechnet ${a}`; break;
    case "EST": text = `geschätzt ${a}`; break;
    case "BEF": text = `vor ${a}`; break;
    case "AFT": text = `nach ${a}`; break;
    case "BET": text = date.date2 ? `zwischen ${a} und ${b}` : a; break;
    case "FROM": text = date.date2 ? `von ${a} bis ${b}` : `ab ${a}`; break;
    case "TO": text = `bis ${a}`; break;
    default: text = a;
  }
  const cal = date.date.calendar;
  return !mixed && cal ? `${text} (${CALENDAR_SUFFIX_DE[cal]})` : text;
}

/**
 * Gregorianische Entsprechung eines nicht-gregorianischen Datums, z. B.
 * „13. März 1690“ für `@#DJULIAN@ 3 MAR 1690`; sonst undefined.
 */
export function gregorianEquivalentDe(date: GedcomDate): string | undefined {
  const parts = [date.date, date.date2].filter((d): d is SimpleDate => !!d);
  if (!parts.some((d) => d.calendar)) return undefined;
  const one = (d: SimpleDate): string => {
    const s = gregorianStart(d);
    const e = gregorianEnd(d);
    return s.year === e.year && s.month === e.month && s.day === e.day
      ? formatSimpleDe(s)
      : `${formatSimpleDe(s)} – ${formatSimpleDe(e)}`;
  };
  return parts.map(one).join(" bis ");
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
