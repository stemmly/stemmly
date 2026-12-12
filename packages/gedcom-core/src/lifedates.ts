/**
 * Zeiträume für Lebensdaten: GEDCOM-Daten (auch ungenaue wie "ABT 1880",
 * "BEF 1900", nur Jahreszahl) werden als Intervall [min, max] in Bruchjahren
 * dargestellt. Prüfungen schlagen nur an, wenn ein Widerspruch für *alle*
 * möglichen Werte im Intervall gilt — ungenaue Angaben erzeugen so keine
 * Fehlalarme.
 */

import { child, childValue, type GedcomNode } from "./parser";
import { gregorianEnd, gregorianStart, parseGedcomDate, type GedcomDate, type SimpleDate } from "./dates";

export interface DateRange {
  min: number;
  max: number;
}

/** Standard-Spielraum für ABT/CAL/EST in Jahren (einstellbar, siehe Plausibilität). */
export const APPROX_YEARS = 2;

/** Bruchjahr eines vollständigen gregorianischen Datums. */
function fraction(d: SimpleDate): number {
  return d.year + ((d.month ?? 1) - 1) / 12 + ((d.day ?? 1) - 1) / 365;
}

function simpleRange(date: SimpleDate): DateRange {
  // Andere Kalender: exakter erster/letzter Tag nach gregorianischer Rechnung
  if (date.calendar) return { min: fraction(gregorianStart(date)), max: fraction(gregorianEnd(date)) + 1 / 365 };
  const d = gregorianStart(date); // löst Doppeldatierung auf
  if (d.month === undefined) return { min: d.year, max: d.year + 1 };
  const m = d.year + (d.month - 1) / 12;
  if (d.day === undefined) return { min: m, max: m + 1 / 12 };
  const day = m + (d.day - 1) / 365;
  return { min: day, max: day + 1 / 365 };
}

/** Intervall eines GEDCOM-Datums; undefined, wenn nicht auswertbar. */
export function dateRange(date: GedcomDate, approxYears = APPROX_YEARS): DateRange | undefined {
  if (!date.date) return undefined;
  const a = simpleRange(date.date);
  switch (date.qualifier) {
    case "ABT":
    case "CAL":
    case "EST":
      return { min: a.min - approxYears, max: a.max + approxYears };
    case "BEF":
    case "TO":
      return { min: -Infinity, max: a.max };
    case "AFT":
      return { min: a.min, max: Infinity };
    case "BET":
    case "FROM":
      return date.date2 ? { min: a.min, max: simpleRange(date.date2).max } : a;
    default:
      return a;
  }
}

/** Datum eines Ereignis-Tags (erstes Vorkommen mit DATE). */
export function eventDate(node: GedcomNode, tag: string): GedcomDate | undefined {
  for (const c of node.children) {
    if (c.tag !== tag) continue;
    const raw = childValue(c, "DATE");
    if (raw) return parseGedcomDate(raw);
  }
  return undefined;
}

function eventRange(node: GedcomNode, tag: string, approxYears = APPROX_YEARS): DateRange | undefined {
  const d = eventDate(node, tag);
  return d ? dateRange(d, approxYears) : undefined;
}

/**
 * Geburtszeitraum: BIRT, ersatzweise Taufe (CHR/BAPM) — die Geburt liegt dann
 * bis zu einem Jahr davor.
 */
export function birthRange(indi: GedcomNode, approxYears = APPROX_YEARS): DateRange | undefined {
  const b = eventRange(indi, "BIRT", approxYears);
  if (b) return b;
  const c = eventRange(indi, "CHR", approxYears) ?? eventRange(indi, "BAPM", approxYears);
  return c ? { min: c.min - 1, max: c.max } : undefined;
}

/** Sterbezeitraum: DEAT, ersatzweise Bestattung (Tod bis zu einem Jahr davor). */
export function deathRange(indi: GedcomNode, approxYears = APPROX_YEARS): DateRange | undefined {
  const d = eventRange(indi, "DEAT", approxYears);
  if (d) return d;
  const b = eventRange(indi, "BURI", approxYears) ?? eventRange(indi, "CREM", approxYears);
  return b ? { min: b.min - 1, max: b.max } : undefined;
}

/** Gibt es irgendeinen Hinweis auf den Tod (auch ohne Datum)? */
export function hasDeathEvidence(indi: GedcomNode): boolean {
  return ["DEAT", "BURI", "CREM"].some((t) => child(indi, t) !== undefined);
}

export { eventRange };
