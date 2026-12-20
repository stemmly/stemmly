/**
 * Wächter gegen Datenverlust beim Speichern (Plan-Erweiterung 18): vergleicht
 * die Zahl der Datensätze je Art zwischen dem zuletzt geladenen/gespeicherten
 * Stand und dem, der geschrieben werden soll. Fehlen viele, fragt die App nach
 * und legt eine geschützte Sicherung an — gegen Bedienfehler, Bugs und
 * Änderungen durch KI-Agenten.
 */

import type { GedcomFile } from "./parser";

/** Gezählte Arten von Datensätzen (Reihenfolge = Reihenfolge der Meldung). */
export const SHRINK_TAGS = ["INDI", "FAM", "SOUR", "NOTE", "OBJE", "REPO"] as const;
export type ShrinkTag = (typeof SHRINK_TAGS)[number];

export type RecordCounts = Record<ShrinkTag, number>;

/** Ab so vielen fehlenden Datensätzen einer Art wird immer nachgefragt … */
export const SHRINK_ABSOLUTE = 20;
/** … sonst ab so vielen, wenn sie zugleich mehr als `SHRINK_SHARE` ausmachen. */
export const SHRINK_MIN = 5;
export const SHRINK_SHARE = 0.05;

export interface ShrinkLoss {
  tag: ShrinkTag;
  before: number;
  after: number;
  lost: number;
}

/** Zahl der Datensätze je Art. */
export function countRecords(file: GedcomFile): RecordCounts {
  const counts = Object.fromEntries(SHRINK_TAGS.map((t) => [t, 0])) as RecordCounts;
  for (const r of file.records) if (r.tag in counts) counts[r.tag as ShrinkTag] += 1;
  return counts;
}

/**
 * Arten, bei denen auffällig viele Datensätze fehlen (leer = unbedenklich):
 * mindestens `SHRINK_ABSOLUTE`, oder mindestens `SHRINK_MIN` und mehr als
 * `SHRINK_SHARE` des vorigen Stands.
 */
export function shrinkCheck(before: RecordCounts, after: RecordCounts): ShrinkLoss[] {
  const out: ShrinkLoss[] = [];
  for (const tag of SHRINK_TAGS) {
    const lost = before[tag] - after[tag];
    if (lost <= 0) continue;
    if (lost >= SHRINK_ABSOLUTE || (lost >= SHRINK_MIN && lost / before[tag] > SHRINK_SHARE)) {
      out.push({ tag, before: before[tag], after: after[tag], lost });
    }
  }
  return out;
}
