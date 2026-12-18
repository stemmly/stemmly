/**
 * Datumsrechner (PLAN-ERWEITERUNGEN 12): aus einer Altersangabe an einem
 * Ereignis wird das Geburtsdatum – „gestorben am 3.3.1850 im Alter von 67
 * Jahren“ ergibt „zwischen 4.3.1782 und 3.3.1783“. Gerechnet wird im Kalender
 * des Ereignisses (gregorianisch, julianisch, jüdisch, französisch); das
 * Ergebnis ist ein gültiger GEDCOM-5.5.1-Wert.
 */
import {
  CALENDAR_ESCAPE_OF,
  FRENCH_MONTHS,
  HEBREW_MONTHS,
  daysInMonthOf,
  jdnBounds,
  jdnToGregorian,
  jdnToJulian,
  monthsInYear,
  toJdn,
  type Calendar,
  type YMD,
} from "./calendar";
import { GEDCOM_MONTHS, effectiveYear, isValidGedcomDate, parseGedcomDate, type SimpleDate } from "./dates";
import { child, childValue, type GedcomNode } from "./parser";
import { insertChild, makeNode, setChildValue } from "./edit";

/** Alter an einem Ereignis; fehlende Monate/Tage = nicht bekannt. */
export interface Age {
  years: number;
  months?: number;
  days?: number;
}

/**
 * Liest ein GEDCOM-Alter (`67y`, `67y 3m 12d`, `3m`, auch nur `67`).
 * Vergleichszeichen (`<`, `>`) und Wörter wie `CHILD` ergeben undefined.
 */
export function parseAge(text: string | undefined): Age | undefined {
  const t = (text ?? "").trim().toLowerCase();
  if (/^\d+$/.test(t)) return { years: Number(t) };
  const m = /^(?:(\d+)y)?\s*(?:(\d+)m)?\s*(?:(\d+)d)?$/.exec(t);
  if (!m || (!m[1] && !m[2] && !m[3])) return undefined;
  const age: Age = { years: Number(m[1] ?? 0) };
  if (m[2] !== undefined) age.months = Number(m[2]);
  if (m[3] !== undefined) age.days = Number(m[3]);
  return age;
}

/** GEDCOM-Schreibweise eines Alters (`67y`, `67y 3m 12d`). */
export function ageToGedcom(age: Age): string {
  const parts = [`${age.years}y`];
  if (age.months !== undefined) parts.push(`${age.months}m`);
  if (age.days !== undefined) parts.push(`${age.days}d`);
  return parts.join(" ");
}

export type BirthFromAgeError = "noDate" | "invalidAge" | "tooOld";

export type BirthFromAge = { gedcom: string; exact: boolean } | { error: BirthFromAgeError };

type Precision = "day" | "month" | "year";

/** Datum (Monat in GEDCOM-Zählung) zu einer Julianischen Tageszahl. */
function fromJdn(cal: Calendar, jdn: number): YMD {
  if (cal === "gregorian") return jdnToGregorian(jdn);
  if (cal === "julian") return jdnToJulian(jdn);
  // Jüdisch und französisch: Jahr schätzen und nachstellen, dann den Monat suchen
  let year = jdnToGregorian(jdn).year + (cal === "hebrew" ? 3760 : -1791);
  while (jdnBounds(cal, year).start > jdn) year--;
  while (jdnBounds(cal, year).end < jdn) year++;
  for (let month = 1; month <= monthsInYear(cal, year); month++) {
    const days = daysInMonthOf(cal, year, month);
    if (days === 0) continue;
    const start = toJdn(cal, year, month, 1);
    if (jdn < start + days) return { year, month, day: jdn - start + 1 };
  }
  throw new Error("Datum außerhalb des Kalenders");
}

/** Geht von einem Tag um Jahre, Monate und Tage zurück (Tag wird am Monatsende gekappt). */
function subtract(cal: Calendar, jdn: number, years: number, months: number, days: number): number {
  let { year, month, day } = fromJdn(cal, jdn);
  year -= years;
  for (let i = 0; i < months; i++) {
    do {
      month--;
      if (month < 1) {
        year--;
        month = monthsInYear(cal, year);
      }
    } while (daysInMonthOf(cal, year, month) === 0);
  }
  // Monat, den es im Zieljahr nicht gibt (Adar II), wird der Monat davor
  while (daysInMonthOf(cal, year, month) === 0) month--;
  day = Math.min(day, daysInMonthOf(cal, year, month));
  return toJdn(cal, year, month, day) - days;
}

function precisionOf(d: SimpleDate): Precision {
  return d.day !== undefined ? "day" : d.month !== undefined ? "month" : "year";
}

/** GEDCOM-Text eines Tages, auf die Genauigkeit gekürzt, mit Kalender-Escape. */
function format(cal: Calendar, jdn: number, precision: Precision): string {
  const { year, month, day } = fromJdn(cal, jdn);
  const prefix = cal === "gregorian" ? "" : `${CALENDAR_ESCAPE_OF[cal]} `;
  if (precision === "year") return prefix + String(year);
  const names: readonly string[] = cal === "hebrew" ? HEBREW_MONTHS : cal === "french" ? FRENCH_MONTHS : GEDCOM_MONTHS;
  const mon = names[month - 1];
  return prefix + (precision === "month" ? `${mon} ${year}` : `${day} ${mon} ${year}`);
}

function bounds(d: SimpleDate): { cal: Calendar; start: number; end: number } {
  const cal: Calendar = d.calendar ?? "gregorian";
  return { cal, ...jdnBounds(cal, effectiveYear(d), d.month, d.day) };
}

/**
 * Geburtsdatum aus dem Datum eines Ereignisses und dem Alter daran.
 *
 * - Nur Jahre (oder Jahre und Monate) bekannt: ein Zeitraum `BET … AND …`,
 *   so genau wie das Ereignisdatum; fällt er auf einen Tag, Monat bzw. ein
 *   Jahr zusammen, `CAL …` („errechnet“).
 * - Mit Tagen und genauem Ereignisdatum: `CAL <Tag>`.
 * - `vor`/`nach`/`zwischen` am Ereignis ergeben `BEF`/`AFT`/`BET`,
 *   `um`/`errechnet`/`geschätzt` ein `ABT <Jahr>`.
 */
export function birthFromAge(eventDate: string | undefined, age: Age): BirthFromAge {
  const parsed = parseGedcomDate(eventDate ?? "");
  if (!parsed.date) return { error: "noDate" };
  const valid = (n: number | undefined) => n === undefined || (Number.isInteger(n) && n >= 0);
  if (!valid(age.years) || !valid(age.months) || !valid(age.days)) return { error: "invalidAge" };
  if (age.years > 130) return { error: "tooOld" };

  let lower: SimpleDate | undefined;
  let upper: SimpleDate | undefined;
  let approx = false;
  switch (parsed.qualifier) {
    case "BEF":
    case "TO":
      upper = parsed.date;
      break;
    case "AFT":
      lower = parsed.date;
      break;
    case "BET":
    case "FROM":
      lower = parsed.date;
      upper = parsed.date2;
      break;
    case "ABT":
    case "CAL":
    case "EST":
      approx = true;
      lower = upper = parsed.date;
      break;
    default:
      lower = upper = parsed.date;
  }

  const months = age.months ?? 0;
  const days = age.days ?? 0;
  // Höchstalter (ausschließlich): ein Jahr bzw. Monat mehr, bei Tagen genau
  const maxAge = age.days !== undefined ? null : age.months !== undefined ? { years: age.years, months: months + 1 } : { years: age.years + 1, months };

  let earliest: { cal: Calendar; jdn: number; precision: Precision } | undefined;
  let latest: typeof earliest;
  if (lower) {
    const b = bounds(lower);
    const jdn = maxAge ? subtract(b.cal, b.start, maxAge.years, maxAge.months, 0) + 1 : subtract(b.cal, b.start, age.years, months, days);
    earliest = { cal: b.cal, jdn, precision: precisionOf(lower) };
  }
  if (upper) {
    const b = bounds(upper);
    latest = { cal: b.cal, jdn: subtract(b.cal, b.end, age.years, months, days), precision: precisionOf(upper) };
  }

  let gedcom: string;
  if (approx) {
    gedcom = `ABT ${format(latest!.cal, latest!.jdn, "year")}`;
  } else if (earliest && latest) {
    const e = format(earliest.cal, earliest.jdn, earliest.precision);
    const l = format(latest.cal, latest.jdn, latest.precision);
    gedcom = e === l ? `CAL ${e}` : `BET ${e} AND ${l}`;
  } else if (latest) {
    gedcom = `BEF ${format(latest.cal, latest.jdn, latest.precision)}`;
  } else {
    gedcom = `AFT ${format(earliest!.cal, earliest!.jdn, earliest!.precision)}`;
  }
  if (!isValidGedcomDate(gedcom)) return { error: "noDate" };
  return { gedcom, exact: gedcom.startsWith("CAL ") };
}

/**
 * Alter am Ereignis: bei eigenen Ereignissen `AGE` direkt darunter, bei
 * Familienereignissen unter `HUSB` bzw. `WIFE` (GEDCOM 5.5.1).
 */
export function eventAge(ev: GedcomNode, role?: "HUSB" | "WIFE"): string | undefined {
  const holder = role ? child(ev, role) : ev;
  return holder ? childValue(holder, "AGE") : undefined;
}

/** Setzt (oder entfernt mit `undefined`) das Alter am Ereignis, siehe `eventAge`. */
export function setEventAge(ev: GedcomNode, age: string | undefined, role?: "HUSB" | "WIFE"): void {
  let holder = role ? child(ev, role) : ev;
  if (!holder) {
    if (age === undefined) return;
    holder = makeNode(ev.level + 1, role!);
    insertChild(ev, holder);
  }
  setChildValue(holder, "AGE", age);
  if (role && age === undefined && holder.children.length === 0) ev.children = ev.children.filter((c) => c !== holder);
}
