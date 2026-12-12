/**
 * Datumseingabe im Editor: versteht deutsche Schreibweisen ("um 1880",
 * "10. Juli 1979", "zwischen 1900 und 1910", "12.3.1890", julianisch mit
 * Zusatz "3.3.1690 jul.") und englische ("about 1880", "3 March 1690",
 * "March 3, 1690", "between 1900 and 1910", "3 March 1690 O.S.") ebenso wie
 * GEDCOM ("ABT 1880") und liefert immer einen gültigen GEDCOM-5.5.1-Wert.
 * Beide Sprachen werden unabhängig von der eingestellten Sprache verstanden;
 * nur Vorschau und Fehlermeldungen folgen der Sprache.
 * Nicht erkannte Eingaben werden als Datumstext "(…)" gespeichert, die
 * Schreibweise des Nutzers bleibt dabei erhalten.
 */

import { CALENDAR_ESCAPE_OF, daysInMonthOf } from "./calendar";
import { GEDCOM_MONTHS, effectiveYear, formatDate, isValidGedcomDate, monthName, parseGedcomDate } from "./dates";
import { localized } from "./i18n";

export interface DateInputResult {
  /** GEDCOM-Wert; "" = Datum entfernen. Fehlt, wenn `error` gesetzt ist. */
  gedcom?: string;
  /** Anzeige des Ergebnisses in der aktuellen Sprache (für die Vorschau). */
  display?: string;
  /** Eingabe wurde nicht als Datum erkannt und wird als Datumstext gespeichert. */
  phrase?: boolean;
  /** Eingabe sieht nach einem Datum aus, ist aber ungültig (z. B. 31.02.). */
  error?: string;
}

/** Monatsnamen deutsch und englisch, ausgeschrieben und abgekürzt (klein, ohne Punkt). */
const MONTH_WORDS: Record<string, number> = {
  januar: 1, jan: 1, jänner: 1, jänn: 1, jän: 1, january: 1,
  februar: 2, feb: 2, feber: 2, febr: 2, february: 2,
  märz: 3, maerz: 3, mär: 3, mrz: 3, mar: 3, march: 3,
  april: 4, apr: 4,
  mai: 5, may: 5,
  juni: 6, jun: 6, june: 6,
  juli: 7, jul: 7, july: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, oct: 10, october: 10,
  november: 11, nov: 11,
  dezember: 12, dez: 12, dec: 12, december: 12,
};

const ERRORS_DE = {
  yearIncomplete: "Bitte das Jahr vollständig angeben (z. B. 1879 statt 79).",
  yearInvalid: (year: string) => `„${year}“ ist keine gültige Jahreszahl.`,
  noSuchMonth: (month: number) => `Einen Monat ${month} gibt es nicht.`,
  noSuchDay: (day: number, month: number, year: number, julian: boolean) =>
    `Den ${day}. ${monthName(month, "de")} ${year} gibt es${julian ? " im julianischen Kalender" : ""} nicht.`,
  wrongOrder: "Das erste Datum liegt nach dem zweiten.",
  ambiguous: (input: string) =>
    `„${input}“ ist nicht eindeutig (Tag/Monat oder Monat/Tag?). Bitte den Monat ausschreiben, z. B. 3. April 1890.`,
};

const ERRORS_EN: typeof ERRORS_DE = {
  yearIncomplete: "Please enter the full year (e.g. 1879 instead of 79).",
  yearInvalid: (year) => `“${year}” is not a valid year.`,
  noSuchMonth: (month) => `There is no month ${month}.`,
  noSuchDay: (day, month, year, julian) =>
    `${day} ${monthName(month, "en")} ${year} does not exist${julian ? " in the Julian calendar" : ""}.`,
  wrongOrder: "The first date is after the second.",
  ambiguous: (input) =>
    `“${input}” is ambiguous (day/month or month/day?). Please write the month as a word, e.g. 3 April 1890.`,
};

const errors = () => localized({ de: ERRORS_DE, en: ERRORS_EN });

type InputCalendar = "gregorian" | "julian";

interface Simple {
  year: number;
  month?: number;
  day?: number;
  dual?: string;
  calendar?: "julian";
}

/** Ergebnis für ein einzelnes Datum: erkannt, ungültig oder kein Datum. */
type SimpleResult = { date: Simple } | { error: string } | null;

function normalizeSpace(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

function checkSimple(
  year: string,
  month: number | undefined,
  day: number | undefined,
  dual: string | undefined,
  cal: InputCalendar,
): SimpleResult {
  const E = errors();
  if (year.length < 3) return { error: E.yearIncomplete };
  if (year.length > 4) return { error: E.yearInvalid(year) };
  const date: Simple = { year: Number(year), month, day, dual };
  if (cal === "julian") date.calendar = "julian";
  if (month !== undefined && (month < 1 || month > 12)) {
    return { error: E.noSuchMonth(month) };
  }
  if (day !== undefined) {
    if (month === undefined) return null;
    if (day < 1 || day > daysInMonthOf(cal, effectiveYear(date), month)) {
      return { error: E.noSuchDay(day, month, date.year, cal === "julian") };
    }
  }
  return { date };
}

/** Ein einzelnes Datum ohne Zusätze, Eingabe bereits klein geschrieben. */
function parseSimpleInput(s: string, cal: InputCalendar = "gregorian"): SimpleResult {
  let m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d+)(?:\/(\d{2}))?$/.exec(s); // 10.07.1979
  if (m) return checkSimple(m[3], Number(m[2]), Number(m[1]), m[4], cal);
  m = /^(\d{3,4})-(\d{1,2})-(\d{1,2})$/.exec(s); // 1979-07-10
  if (m) return checkSimple(m[1], Number(m[2]), Number(m[3]), undefined, cal);
  m = /^(\d{1,2})-(\d{1,2})-(\d+)$/.exec(s); // 10-07-1979
  if (m) return checkSimple(m[3], Number(m[2]), Number(m[1]), undefined, cal);
  m = /^(\d{3,})-(\d{1,2})$/.exec(s); // 1979-07
  if (m) return checkSimple(m[1], Number(m[2]), undefined, undefined, cal);
  m = /^(\d{1,2})[./](\d+)$/.exec(s); // 07.1979, 7/1979
  if (m) return checkSimple(m[2], Number(m[1]), undefined, undefined, cal);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d+)$/.exec(s); // 25/12/1890 oder 12/25/1890
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    // Nur eindeutige Angaben annehmen: Tag/Monat (Europa) und Monat/Tag (USA) lassen sich sonst nicht unterscheiden.
    if (a === b || (a > 12 && b <= 12)) return checkSimple(m[3], b, a, undefined, cal);
    if (b > 12 && a <= 12) return checkSimple(m[3], a, b, undefined, cal);
    return { error: errors().ambiguous(s) };
  }
  // 10. Juli 1979, Jul. 1979, 3rd of March 1690
  m = /^(?:(\d{1,2})(?:\.|st|nd|rd|th)?\s*(?:of\s+)?)?([a-zäöü]+)\.?,?\s*(\d+)(?:\/(\d{2}))?$/.exec(s);
  if (m) {
    const month = MONTH_WORDS[m[2]];
    if (month === undefined) return null;
    return checkSimple(m[3], month, m[1] ? Number(m[1]) : undefined, m[4], cal);
  }
  m = /^([a-zäöü]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d+)(?:\/(\d{2}))?$/.exec(s); // March 3, 1690
  if (m) {
    const month = MONTH_WORDS[m[1]];
    if (month === undefined) return null;
    return checkSimple(m[3], month, Number(m[2]), m[4], cal);
  }
  m = /^(\d+)(?:\/(\d{2}))?$/.exec(s); // 1979, 1700/01
  if (m) return checkSimple(m[1], undefined, undefined, m[2], cal);
  return null;
}

function simpleToGedcom(d: Simple): string {
  const year = d.dual ? `${d.year}/${d.dual}` : String(d.year);
  const prefix = d.calendar ? `${CALENDAR_ESCAPE_OF[d.calendar]} ` : "";
  if (d.month === undefined) return prefix + year;
  const mon = GEDCOM_MONTHS[d.month - 1];
  return prefix + (d.day === undefined ? `${mon} ${year}` : `${d.day} ${mon} ${year}`);
}

/** Frühester bzw. spätester Tag eines (ungenauen) Datums als JJJJMMTT. */
const earliest = (d: Simple) => effectiveYear(d) * 10000 + (d.month ?? 1) * 100 + (d.day ?? 1);
const latest = (d: Simple) => {
  const y = effectiveYear(d);
  return y * 10000 + (d.month ?? 12) * 100 + (d.day ?? (d.month ? daysInMonthOf(d.calendar ?? "gregorian", y, d.month) : 31));
};

type ExprResult = { gedcom: string; simple: boolean } | { error: string } | null;

const MODIFIERS: [RegExp, string][] = [
  [/^(?:vor|bef\.?|before)\s+(.+)$/, "BEF"],
  [/^(?:nach|aft\.?|after)\s+(.+)$/, "AFT"],
  [/^(?:geschätzt|geschaetzt|gesch\.|est\.?|estimated)\s+(?:(?:um|ca\.?|circa|etwa|about)\s*)?(.+)$/, "EST"],
  [/^(?:errechnet|err\.|berechnet|ber\.|cal\.?|calculated)\s+(?:(?:um|ca\.?|circa|etwa|about)\s*)?(.+)$/, "CAL"],
  [/^(?:(?:ca|c)\.\s*|(?:um|ca|c|circa|zirka|etwa|ungefähr|ungefaehr|gegen|abt\.?|about|around|approx\.?|approximately)\s+)(.+)$/, "ABT"],
  [/^(?:ab|seit|from|since)\s+(.+)$/, "FROM"],
  [/^(?:bis|to|until|till)\s+(.+)$/, "TO"],
];

/** Datumsausdruck mit optionalem Modifikator oder Zeitspanne, klein geschrieben. */
function parseExpr(s: string, cal: InputCalendar = "gregorian"): ExprResult {
  const pair = (a: string, b: string, fmt: (x: string, y: string) => string): ExprResult => {
    const ra = parseSimpleInput(a, cal);
    const rb = parseSimpleInput(b, cal);
    if (ra && "error" in ra) return ra;
    if (rb && "error" in rb) return rb;
    if (!ra || !rb) return null;
    if (earliest(ra.date) > latest(rb.date)) {
      return { error: errors().wrongOrder };
    }
    return { gedcom: fmt(simpleToGedcom(ra.date), simpleToGedcom(rb.date)), simple: false };
  };

  let m = /^(?:zwischen|zw\.?|bet\.?|between)\s+(.+?)\s+(?:und|u\.|and)\s+(.+)$/.exec(s);
  if (m) return pair(m[1], m[2], (a, b) => `BET ${a} AND ${b}`);
  m = /^(?:von|vom|from)\s+(.+?)\s+(?:bis|to|until|till)\s+(.+)$/.exec(s);
  if (m) return pair(m[1], m[2], (a, b) => `FROM ${a} TO ${b}`);

  for (const [re, mod] of MODIFIERS) {
    m = re.exec(s);
    if (!m) continue;
    const r = parseSimpleInput(m[1], cal);
    if (r === null || "error" in r) return r;
    return { gedcom: `${mod} ${simpleToGedcom(r.date)}`, simple: false };
  }

  const r = parseSimpleInput(s, cal);
  if (r === null || "error" in r) return r;
  return { gedcom: simpleToGedcom(r.date), simple: true };
}

/** Gültiges GEDCOM vereinheitlichen: Schlüsselwörter groß, Datumstext unverändert. */
function normalizeGedcom(s: string): string {
  const int = /^INT\s+(.+?)\s*\((.*)\)$/is.exec(s);
  if (int) return `INT ${int[1].toUpperCase()} (${int[2]})`;
  if (/^\(.*\)$/s.test(s)) return s;
  // "02 FEB 1900" → "2 FEB 1900"
  return s.toUpperCase().replace(/(^|\s)0(\d)(?= [A-Z]{3} )/g, "$1$2");
}

function done(gedcom: string, phrase = false): DateInputResult {
  const r: DateInputResult = { gedcom, display: formatDate(parseGedcomDate(gedcom)) };
  if (phrase) r.phrase = true;
  return r;
}

/** Wandelt eine Datumseingabe (deutsch, englisch oder GEDCOM) in einen GEDCOM-Wert um. */
export function parseDateInput(input: string): DateInputResult {
  const s = normalizeSpace(input);
  if (!s) return { gedcom: "" };
  if (isValidGedcomDate(s)) return done(normalizeGedcom(s));

  const lower = s.toLowerCase();

  // Julianisches Datum: Zusatz „jul.“, „julianisch“, „a. St.“ (alter Stil), englisch „Julian“, „O.S.“ (old style)
  const jul =
    /^(.*\d)\s*(?:\(\s*)?(?:jul\.?|julian(?:isch)?|a\.\s?st\.?|alter stil|o\.\s?s\.?|old style)(?:\s*\))?$/.exec(lower) ??
    /^(?:jul\.|julianisch|julian)\s+(.+)$/.exec(lower);
  if (jul) {
    const r = parseExpr(jul[1].trim(), "julian");
    if (r && "error" in r) return { error: r.error };
    if (r) return done(r.gedcom);
    return done(`(${s})`, true);
  }

  const expr = parseExpr(lower);
  if (expr && "error" in expr) return { error: expr.error };
  if (expr) return done(expr.gedcom);

  // Datum mit Zusatz in Klammern: "1890 (laut Kirchenbuch)" → INT
  const pm = /^(.+?)\s*\((.*)\)$/s.exec(s);
  if (pm) {
    const inner = parseExpr(pm[1].toLowerCase());
    if (inner && "error" in inner) return { error: inner.error };
    if (inner?.simple) return done(`INT ${inner.gedcom} (${pm[2]})`);
  }

  return done(`(${s})`, true);
}

/**
 * Wie `parseDateInput`, liefert aber immer einen Wert: ungültige Eingaben
 * werden als Datumstext gespeichert, damit nie ungültiges GEDCOM entsteht.
 */
export function dateInputToGedcom(input: string): string {
  const r = parseDateInput(input);
  return r.gedcom ?? `(${normalizeSpace(input)})`;
}

/**
 * Text für das Eingabefeld: die Anzeige in der aktuellen Sprache, sofern sie beim erneuten
 * Einlesen exakt denselben GEDCOM-Wert ergibt — sonst der Rohwert.
 */
export function dateToInput(raw: string | undefined): string {
  if (!raw) return "";
  const d = parseGedcomDate(raw);
  if (!d.date && d.phrase === undefined) return raw;
  const text = formatDate(d);
  const own = parseDateInput(raw).gedcom;
  return own !== undefined && parseDateInput(text).gedcom === own ? text : raw;
}
