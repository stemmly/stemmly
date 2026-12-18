/**
 * Geburtstags- und Gedenkkalender (PLAN-ERWEITERUNGEN 13): die Jahrestage
 * der Familie – Geburts- und Hochzeitstage Lebender, Geburts-, Hochzeits-
 * und Todestage Verstorbener – als immerwährender Kalender (PDF, ein Monat je
 * Seite) und als Kalenderdatei (`.ics`) mit jährlich wiederkehrenden
 * Terminen. Gezählt werden nur Ereignisse mit genauem Tag; andere Kalender
 * werden ins Gregorianische umgerechnet.
 */
import { child, childValue, type GedcomNode } from "./parser";
import { nameOf, type GedcomModel } from "./model";
import { gregorianStart, parseGedcomDate } from "./dates";
import { applyFilter } from "./filters";
import { localized } from "./i18n";

export type CalendarKind = "birthday" | "birth" | "marriage" | "death";

export interface CalendarEntry {
  kind: CalendarKind;
  month: number;
  day: number;
  /** Jahr des Ereignisses (gregorianisch). */
  year: number;
  /** Person bzw. beide Partner (bei Hochzeiten). */
  xrefs: string[];
  names: string[];
  famXref?: string;
  /** Betrifft lebende Personen. */
  living: boolean;
}

export interface CalendarOptions {
  /** Personen, die vorkommen dürfen (null = alle). */
  persons?: Set<string> | null;
  /** Lebende Personen (aus dem ganzen Baum bestimmt). */
  livingSet: Set<string>;
  /** Geburts- und Hochzeitstage Lebender – nur auf ausdrücklichen Wunsch. */
  living: boolean;
  /** Gedenktage Verstorbener. */
  births: boolean;
  marriages: boolean;
  deaths: boolean;
}

/** Genauer Tag eines Ereignisses, gregorianisch; ungenaue Angaben zählen nicht. */
function exactDay(node: GedcomNode, tag: string): { year: number; month: number; day: number } | undefined {
  const ev = child(node, tag);
  const raw = ev ? childValue(ev, "DATE") : undefined;
  if (!raw) return undefined;
  const d = parseGedcomDate(raw);
  if (!d.date?.day || d.qualifier || d.interpreted) return undefined;
  const g = gregorianStart(d.date);
  return g.day && g.month ? { year: g.year, month: g.month, day: g.day } : undefined;
}

/** Blutsverwandte einer Person samt ihren Partnern (Auswahl „Verwandte von …“). */
export function relativesWithSpouses(model: GedcomModel, xref: string): Set<string> {
  const out = applyFilter(model, { match: "all", rules: [{ type: "relatedTo", xref }] });
  out.add(xref);
  for (const x of [...out]) {
    const indi = model.individual(x);
    if (!indi) continue;
    for (const f of model.familiesAsSpouse(indi)) {
      const sp = model.spouseIn(f, indi);
      if (sp) out.add(sp.xref!);
    }
  }
  return out;
}

/** Alle Einträge des Kalenders, nach Monat und Tag (dann Jahr) geordnet. */
export function familyCalendar(model: GedcomModel, o: CalendarOptions): CalendarEntry[] {
  const allowed = (x: string) => !o.persons || o.persons.has(x);
  const out: CalendarEntry[] = [];
  for (const [xref, indi] of model.individuals) {
    if (!allowed(xref)) continue;
    const living = o.livingSet.has(xref);
    const name = nameOf(indi).full;
    const birth = exactDay(indi, "BIRT");
    if (birth && (living ? o.living : o.births)) out.push({ kind: living ? "birthday" : "birth", ...birth, xrefs: [xref], names: [name], living });
    if (!living && o.deaths) {
      const death = exactDay(indi, "DEAT");
      if (death) out.push({ kind: "death", ...death, xrefs: [xref], names: [name], living: false });
    }
  }
  if (o.living || o.marriages) {
    for (const [famXref, fam] of model.families) {
      // geschiedene Ehen feiert niemand
      if (child(fam, "DIV") || child(fam, "ANUL")) continue;
      const partners = model.parentsIn(fam);
      if (partners.length === 0 || !partners.every((p) => allowed(p.xref!))) continue;
      const living = partners.some((p) => o.livingSet.has(p.xref!));
      if (living ? !o.living : !o.marriages) continue;
      const d = exactDay(fam, "MARR");
      if (d) out.push({ kind: "marriage", ...d, xrefs: partners.map((p) => p.xref!), names: partners.map((p) => nameOf(p).full), famXref, living });
    }
  }
  const order: Record<CalendarKind, number> = { birthday: 0, birth: 1, marriage: 2, death: 3 };
  return out.sort((a, b) => a.month - b.month || a.day - b.day || order[a.kind] - order[b.kind] || a.year - b.year);
}

const TEXTS = () =>
  localized({
    de: {
      birthday: (name: string, year: number) => `Geburtstag ${name} (${year})`,
      birth: (name: string, year: number) => `* ${name} (${year})`,
      marriage: (names: string, year: number) => `Hochzeitstag ${names} (${year})`,
      death: (name: string, year: number) => `† ${name} (${year})`,
      and: " und ",
      description: "Aus Stemmly – nur für die Familie.",
    },
    en: {
      birthday: (name: string, year: number) => `Birthday ${name} (${year})`,
      birth: (name: string, year: number) => `* ${name} (${year})`,
      marriage: (names: string, year: number) => `Wedding anniversary ${names} (${year})`,
      death: (name: string, year: number) => `† ${name} (${year})`,
      and: " and ",
      description: "From Stemmly – for the family only.",
    },
  });

/** Text eines Eintrags („Geburtstag Jonas Wegener (1984)“). */
export function calendarEntryText(e: CalendarEntry): string {
  const T = TEXTS();
  if (e.kind === "marriage") return T.marriage(e.names.join(T.and), e.year);
  return T[e.kind](e.names[0], e.year);
}

/** Text in iCalendar maskieren (RFC 5545, 3.3.11). */
function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Zeilen über 75 Byte falten (RFC 5545, 3.1). */
function fold(line: string): string {
  const bytes = new TextEncoder();
  if (bytes.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (bytes.encode(cur + ch).length > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = ch;
    } else cur += ch;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/**
 * Kalenderdatei mit jährlich wiederkehrenden, ganztägigen Terminen. Der
 * erste Termin liegt im Jahr `fromYear` (sonst erscheinen in manchen
 * Kalendern Termine aus Jahrhunderten); ein 29. Februar fällt in
 * Nicht-Schaltjahren auf den letzten Februartag.
 */
export function calendarToIcs(entries: CalendarEntry[], o: { name: string; now: Date; fromYear?: number }): string {
  const year = o.fromYear ?? o.now.getUTCFullYear();
  const stamp = `${o.now.getUTCFullYear()}${pad(o.now.getUTCMonth() + 1)}${pad(o.now.getUTCDate())}T${pad(o.now.getUTCHours())}${pad(o.now.getUTCMinutes())}${pad(o.now.getUTCSeconds())}Z`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Stemmly//Familienkalender//DE",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${icsText(o.name)}`,
  ];
  const T = TEXTS();
  for (const e of entries) {
    const leapDay = e.month === 2 && e.day === 29;
    // 29. Februar: letzter Februartag des Startjahrs (28. oder 29.)
    const start = leapDay ? new Date(Date.UTC(year, 2, 0)) : new Date(Date.UTC(year, e.month - 1, e.day));
    const end = new Date(start.getTime() + 86400000);
    const date = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
    const id = [e.kind, ...(e.famXref ? [e.famXref] : e.xrefs)].join("-").replace(/[^A-Za-z0-9-]/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${id}@stemmly.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${date(start)}`,
      `DTEND;VALUE=DATE:${date(end)}`,
      leapDay ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY",
      `SUMMARY:${icsText(calendarEntryText(e))}`,
      `DESCRIPTION:${icsText(T.description)}`,
      "TRANSP:TRANSPARENT",
      "CLASS:PRIVATE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
