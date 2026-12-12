/**
 * Kalender für GEDCOM-Daten: gregorianisch, julianisch, jüdisch und
 * französischer Revolutionskalender. Umgerechnet wird über die Julianische
 * Tageszahl (JDN, ganzzahlig: Tag 0 = 1. Januar 4713 v. Chr. julianisch).
 *
 * Die Formeln sind die bekannten arithmetischen Verfahren (u. a. aus
 * „Calendrical Calculations“ bzw. dem Kalender-Rechner von J. Walker).
 */

export type Calendar = "gregorian" | "julian" | "hebrew" | "french";

/** GEDCOM-Kalender-Escape → Kalender. */
export const CALENDAR_ESCAPES: Record<string, Calendar> = {
  "@#DGREGORIAN@": "gregorian",
  "@#DJULIAN@": "julian",
  "@#DHEBREW@": "hebrew",
  "@#DFRENCH R@": "french",
};

export const CALENDAR_ESCAPE_OF: Record<Exclude<Calendar, "gregorian">, string> = {
  julian: "@#DJULIAN@",
  hebrew: "@#DHEBREW@",
  french: "@#DFRENCH R@",
};

/** Kurzer Zusatz für die Anzeige, z. B. „3. März 1690 (jul.)“. */
export const CALENDAR_SUFFIX_DE: Record<Exclude<Calendar, "gregorian">, string> = {
  julian: "jul.",
  hebrew: "jüd.",
  french: "frz. Rev.",
};

export const CALENDAR_SUFFIX_EN: Record<Exclude<Calendar, "gregorian">, string> = {
  julian: "Julian",
  hebrew: "Hebrew",
  french: "French Rep.",
};

export const CALENDAR_LABELS_EN: Record<Calendar, string> = {
  gregorian: "Gregorian",
  julian: "Julian",
  hebrew: "Hebrew",
  french: "French Republican calendar",
};

export const CALENDAR_LABELS_DE: Record<Calendar, string> = {
  gregorian: "gregorianisch",
  julian: "julianisch",
  hebrew: "jüdisch",
  french: "französischer Revolutionskalender",
};

/** GEDCOM-Monatskürzel je Kalender (Index + 1 = Monatsnummer). */
export const HEBREW_MONTHS = ["TSH", "CSH", "KSL", "TVT", "SHV", "ADR", "ADS", "NSN", "IYR", "SVN", "TMZ", "AAV", "ELL"] as const;
export const FRENCH_MONTHS = ["VEND", "BRUM", "FRIM", "NIVO", "PLUV", "VENT", "GERM", "FLOR", "PRAI", "MESS", "THER", "FRUC", "COMP"] as const;

export const HEBREW_MONTH_NAMES_DE = [
  "Tischri", "Cheschwan", "Kislew", "Tevet", "Schevat", "Adar", "Adar II",
  "Nisan", "Ijjar", "Siwan", "Tammus", "Aw", "Elul",
];
export const HEBREW_MONTH_NAMES_EN = [
  "Tishrei", "Cheshvan", "Kislev", "Tevet", "Shevat", "Adar", "Adar II",
  "Nisan", "Iyar", "Sivan", "Tammuz", "Av", "Elul",
];
export const FRENCH_MONTH_NAMES_EN = [
  "Vendémiaire", "Brumaire", "Frimaire", "Nivôse", "Pluviôse", "Ventôse", "Germinal",
  "Floréal", "Prairial", "Messidor", "Thermidor", "Fructidor", "complementary day",
];
export const FRENCH_MONTH_NAMES_DE = [
  "Vendémiaire", "Brumaire", "Frimaire", "Nivôse", "Pluviôse", "Ventôse", "Germinal",
  "Floréal", "Prairial", "Messidor", "Thermidor", "Fructidor", "Ergänzungstag",
];

const fdiv = Math.floor;
const mod = (a: number, b: number) => a - b * fdiv(a / b);

// --- Gregorianisch / Julianisch ------------------------------------------

export function gregorianToJdn(y: number, m: number, d: number): number {
  const a = fdiv((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + fdiv((153 * mm + 2) / 5) + 365 * yy + fdiv(yy / 4) - fdiv(yy / 100) + fdiv(yy / 400) - 32045;
}

export function julianToJdn(y: number, m: number, d: number): number {
  const a = fdiv((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + fdiv((153 * mm + 2) / 5) + 365 * yy + fdiv(yy / 4) - 32083;
}

export interface YMD {
  year: number;
  month: number;
  day: number;
}

export function jdnToGregorian(jdn: number): YMD {
  const a = jdn + 32044;
  const b = fdiv((4 * a + 3) / 146097);
  const c = a - fdiv((146097 * b) / 4);
  const d = fdiv((4 * c + 3) / 1461);
  const e = c - fdiv((1461 * d) / 4);
  const m = fdiv((5 * e + 2) / 153);
  return {
    day: e - fdiv((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * fdiv(m / 10),
    year: 100 * b + d - 4800 + fdiv(m / 10),
  };
}

export function jdnToJulian(jdn: number): YMD {
  const c = jdn + 32082;
  const d = fdiv((4 * c + 3) / 1461);
  const e = c - fdiv((1461 * d) / 4);
  const m = fdiv((5 * e + 2) / 153);
  return {
    day: e - fdiv((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * fdiv(m / 10),
    year: d - 4800 + fdiv(m / 10),
  };
}

function gregorianLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

// --- Jüdischer Kalender --------------------------------------------------
// Intern Monatsnummern wie bei Walker: 1 = Nisan … 7 = Tischri … 12 = Adar (I),
// 13 = Adar II. GEDCOM zählt ab Tischri (TSH = 1 … ELL = 13).

const GED_TO_HEBREW = [7, 8, 9, 10, 11, 12, 13, 1, 2, 3, 4, 5, 6];

function hebrewLeap(y: number): boolean {
  return mod(7 * y + 1, 19) < 7;
}

function hebrewDelay1(y: number): number {
  const months = fdiv((235 * y - 234) / 19);
  const parts = 12084 + 13753 * months;
  let day = months * 29 + fdiv(parts / 25920);
  if (mod(3 * (day + 1), 7) < 3) day++;
  return day;
}

function hebrewDelay2(y: number): number {
  const last = hebrewDelay1(y - 1);
  const present = hebrewDelay1(y);
  const next = hebrewDelay1(y + 1);
  if (next - present === 356) return 2;
  if (present - last === 382) return 1;
  return 0;
}

/** JDN des 1. Tischri. */
function hebrewNewYear(y: number): number {
  return 347998 + hebrewDelay1(y) + hebrewDelay2(y);
}

function hebrewYearDays(y: number): number {
  return hebrewNewYear(y + 1) - hebrewNewYear(y);
}

function hebrewMonthDaysInternal(y: number, m: number): number {
  if ([2, 4, 6, 10, 13].includes(m)) return 29;
  if (m === 12 && !hebrewLeap(y)) return 29;
  if (m === 8 && mod(hebrewYearDays(y), 10) !== 5) return 29;
  if (m === 9 && mod(hebrewYearDays(y), 10) === 3) return 29;
  return 30;
}

function hebrewToJdnInternal(y: number, m: number, d: number): number {
  let jdn = hebrewNewYear(y) + d - 1;
  const months = hebrewLeap(y) ? 13 : 12;
  if (m < 7) {
    for (let mon = 7; mon <= months; mon++) jdn += hebrewMonthDaysInternal(y, mon);
    for (let mon = 1; mon < m; mon++) jdn += hebrewMonthDaysInternal(y, mon);
  } else {
    for (let mon = 7; mon < m; mon++) jdn += hebrewMonthDaysInternal(y, mon);
  }
  return jdn;
}

// --- Französischer Revolutionskalender ------------------------------------
// Jahr I begann am 22. September 1792. Schaltjahre (sextil) waren III, VII
// und XI; fortgeschrieben im Vierjahresrhythmus (für die Jahre bis XX
// ausreichend — der Kalender galt nur bis Jahr XIV).

const FRENCH_EPOCH = 2375840; // 1 Vendémiaire I = 22. 9. 1792

function frenchLeap(y: number): boolean {
  return (y + 1) % 4 === 0;
}

function frenchNewYear(y: number): number {
  let jdn = FRENCH_EPOCH;
  for (let i = 1; i < y; i++) jdn += frenchLeap(i) ? 366 : 365;
  return jdn;
}

// --- Allgemein ------------------------------------------------------------

/** Anzahl Monate eines Jahres im Kalender (GEDCOM-Zählung). */
export function monthsInYear(cal: Calendar, _y: number): number {
  return cal === "hebrew" || cal === "french" ? 13 : 12;
}

/**
 * Tage eines Monats (GEDCOM-Monatsnummer); 0 = Monat gibt es in diesem Jahr
 * nicht (Adar II außerhalb von Schaltjahren).
 */
export function daysInMonthOf(cal: Calendar, y: number, m: number): number {
  switch (cal) {
    case "gregorian":
      return m === 2 ? (gregorianLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
    case "julian":
      return m === 2 ? (y % 4 === 0 ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
    case "hebrew": {
      const hm = GED_TO_HEBREW[m - 1];
      if (hm === 13 && !hebrewLeap(y)) return 0;
      return hebrewMonthDaysInternal(y, hm);
    }
    case "french":
      return m === 13 ? (frenchLeap(y) ? 6 : 5) : 30;
  }
}

/** JDN eines vollständigen Datums (Monat in GEDCOM-Zählung). */
export function toJdn(cal: Calendar, y: number, m: number, d: number): number {
  switch (cal) {
    case "gregorian":
      return gregorianToJdn(y, m, d);
    case "julian":
      return julianToJdn(y, m, d);
    case "hebrew":
      return hebrewToJdnInternal(y, GED_TO_HEBREW[m - 1], d);
    case "french":
      return frenchNewYear(y) + (m - 1) * 30 + d - 1;
  }
}

/** Erster und letzter Tag (JDN) eines ggf. unvollständigen Datums. */
export function jdnBounds(cal: Calendar, y: number, m?: number, d?: number): { start: number; end: number } {
  if (m !== undefined && d !== undefined) {
    const j = toJdn(cal, y, m, d);
    return { start: j, end: j };
  }
  if (m !== undefined) {
    const start = toJdn(cal, y, m, 1);
    return { start, end: start + Math.max(daysInMonthOf(cal, y, m), 1) - 1 };
  }
  switch (cal) {
    case "hebrew":
      return { start: hebrewNewYear(y), end: hebrewNewYear(y + 1) - 1 };
    case "french":
      return { start: frenchNewYear(y), end: frenchNewYear(y + 1) - 1 };
    default:
      return { start: toJdn(cal, y, 1, 1), end: toJdn(cal, y, 12, 31) };
  }
}

/** Römische Zahl (für Jahre des Revolutionskalenders). */
export function roman(n: number): string {
  if (n <= 0 || n >= 4000) return String(n);
  const table: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let out = "";
  for (const [v, s] of table) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}
