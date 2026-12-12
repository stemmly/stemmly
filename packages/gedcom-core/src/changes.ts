/**
 * Änderungsdatum je Datensatz (`1 CHAN / 2 DATE / 3 TIME`, GEDCOM 5.5.1).
 * Beim Bearbeiten werden geänderte und neue Datensätze gestempelt; das
 * MyHeritage-eigene `_UPD` bleibt unverändert und dient nur als Rückfall
 * beim Lesen.
 */

import { child, childValue, decodeValue, type GedcomFile, type GedcomNode } from "./parser";
import { insertChild, makeNode, setChildValue } from "./edit";
import { GEDCOM_MONTHS, parseGedcomDate } from "./dates";

/** Datensätze, die ein Änderungsdatum bekommen. */
const STAMPED = new Set(["INDI", "FAM", "SOUR", "REPO", "NOTE", "OBJE"]);

/** Inhalt eines Datensatzes ohne CHAN (für den Vergleich vorher/nachher). */
function contentWithoutChan(node: GedcomNode): string {
  const lines: string[] = [];
  const walk = (n: GedcomNode) => {
    lines.push(`${n.level} ${n.tag} ${n.value ?? ""}`);
    for (const c of n.children) if (!(n === node && c.tag === "CHAN")) walk(c);
  };
  walk(node);
  return lines.join("\n");
}

/** Fingerabdrücke aller Datensätze (Xref → Inhalt) vor einer Änderung. */
export function recordSnapshot(file: GedcomFile): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of file.records) if (r.xref && STAMPED.has(r.tag)) out.set(r.xref, contentWithoutChan(r));
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `12 DEC 2026` und `14:03:05` (Ortszeit). */
export function gedcomDateTime(d: Date): { date: string; time: string } {
  return {
    date: `${d.getDate()} ${GEDCOM_MONTHS[d.getMonth()]} ${d.getFullYear()}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
  };
}

/** Setzt bzw. aktualisiert `CHAN` eines Datensatzes. */
export function setChangeDate(record: GedcomNode, when: Date): void {
  const { date, time } = gedcomDateTime(when);
  let chan = child(record, "CHAN");
  if (!chan) {
    chan = makeNode(record.level + 1, "CHAN");
    insertChild(record, chan);
  }
  setChildValue(chan, "DATE", date);
  setChildValue(chan.children.find((c) => c.tag === "DATE")!, "TIME", time);
}

/**
 * Stempelt alle Datensätze, die sich gegenüber `before` geändert haben oder
 * neu sind. Liefert die Xrefs der gestempelten Datensätze.
 */
export function stampChanges(file: GedcomFile, before: Map<string, string>, when: Date): string[] {
  const stamped: string[] = [];
  for (const r of file.records) {
    if (!r.xref || !STAMPED.has(r.tag)) continue;
    if (before.get(r.xref) === contentWithoutChan(r)) continue;
    setChangeDate(r, when);
    stamped.push(r.xref);
  }
  return stamped;
}

const MONTH_INDEX: Record<string, number> = Object.fromEntries(GEDCOM_MONTHS.map((m, i) => [m, i]));

function parseTime(t: string | undefined): [number, number, number] {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t?.trim() ?? "");
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : [0, 0, 0];
}

/**
 * Änderungszeitpunkt eines Datensatzes: `CHAN`, ersatzweise MyHeritage
 * `_UPD` („8 FEB 2025 10:28:22 GMT -0600“). undefined = unbekannt.
 */
export function changeDateOf(record: GedcomNode): { when: Date; source: "CHAN" | "_UPD" } | undefined {
  const chan = child(record, "CHAN");
  const dateNode = chan && child(chan, "DATE");
  if (dateNode?.value) {
    const d = parseGedcomDate(decodeValue(dateNode.value)).date;
    if (d?.month && d.day) {
      const [h, mi, s] = parseTime(childValue(dateNode, "TIME"));
      return { when: new Date(d.year, d.month - 1, d.day, h, mi, s), source: "CHAN" };
    }
  }
  const upd = childValue(record, "_UPD");
  const m = upd && /^(\d{1,2}) ([A-Z]{3}) (\d{4})(?: (\d{1,2}:\d{2}(?::\d{2})?))?(?: GMT ([+-]\d{2})(\d{2}))?/i.exec(upd.trim());
  if (m && MONTH_INDEX[m[2].toUpperCase()] !== undefined) {
    const [h, mi, s] = parseTime(m[4]);
    if (m[5]) {
      // Zeitzone angegeben → in UTC umrechnen
      const offset = Number(m[5]) * 60 + Math.sign(Number(m[5]) || 1) * Number(m[6]);
      const utc = Date.UTC(Number(m[3]), MONTH_INDEX[m[2].toUpperCase()], Number(m[1]), h, mi, s) - offset * 60000;
      return { when: new Date(utc), source: "_UPD" };
    }
    return { when: new Date(Number(m[3]), MONTH_INDEX[m[2].toUpperCase()], Number(m[1]), h, mi, s), source: "_UPD" };
  }
  return undefined;
}

export interface ChangedRecord {
  xref: string;
  tag: string;
  node: GedcomNode;
  when: Date;
  source: "CHAN" | "_UPD";
}

/** Datensätze mit bekanntem Änderungsdatum, neueste zuerst. */
export function recentlyChanged(file: GedcomFile, opts: { since?: Date; limit?: number } = {}): ChangedRecord[] {
  const out: ChangedRecord[] = [];
  for (const r of file.records) {
    if (!r.xref || !STAMPED.has(r.tag)) continue;
    const c = changeDateOf(r);
    if (!c || (opts.since && c.when < opts.since)) continue;
    out.push({ xref: r.xref, tag: r.tag, node: r, when: c.when, source: c.source });
  }
  out.sort((a, b) => b.when.getTime() - a.when.getTime());
  return opts.limit ? out.slice(0, opts.limit) : out;
}
