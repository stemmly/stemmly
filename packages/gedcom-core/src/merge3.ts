/**
 * Dreiwege-Zusammenführung auf Datensatz-Ebene (für Speicherkonflikte auf
 * dem Server): Ausgangsstand (`base`), eigene Fassung (`mine`) und die
 * inzwischen gespeicherte fremde Fassung (`theirs`) werden nach Xref
 * verglichen. Ändern beide verschiedene Datensätze, wird automatisch
 * zusammengeführt; ändern beide denselben Datensatz unterschiedlich, ist das
 * ein Konflikt, den der Nutzer je Datensatz entscheidet.
 */

import { parseGedcom, type GedcomFile, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";

export type MergeSide = "mine" | "theirs";
export type RecordChange = "unchanged" | "changed" | "added" | "deleted";

export interface RecordConflict {
  /** Xref bzw. „HEAD#1“ für Datensätze ohne Xref. */
  key: string;
  tag: string;
  mine: RecordChange;
  theirs: RecordChange;
  /** Datensatz-Text der jeweiligen Fassung (undefined = gelöscht). */
  mineText?: string;
  theirsText?: string;
}

export interface ThreeWayMerge {
  conflicts: RecordConflict[];
  /** Automatisch übernommene eigene bzw. fremde Änderungen (Anzahl Datensätze). */
  fromMine: number;
  fromTheirs: number;
  /** Ergebnis mit den gewählten Seiten je Konflikt (Standard: eigene Fassung). */
  build(choices?: Record<string, MergeSide>): string;
}

interface Indexed {
  file: GedcomFile;
  nodes: Map<string, GedcomNode>;
  texts: Map<string, string>;
  order: string[];
}

function index(text: string): Indexed {
  const file = parseGedcom(text);
  const nodes = new Map<string, GedcomNode>();
  const texts = new Map<string, string>();
  const order: string[] = [];
  const seen = new Map<string, number>();
  for (const r of file.records) {
    let key = r.xref;
    if (!key) {
      const n = (seen.get(r.tag) ?? 0) + 1;
      seen.set(r.tag, n);
      key = `${r.tag}#${n}`;
    }
    nodes.set(key, r);
    texts.set(key, serializeGedcom({ records: [r], hasBom: false }));
    order.push(key);
  }
  return { file, nodes, texts, order };
}

function change(base: string | undefined, now: string | undefined): RecordChange {
  if (base === now) return "unchanged";
  if (base === undefined) return "added";
  if (now === undefined) return "deleted";
  return "changed";
}

export function mergeThreeWay(baseText: string, mineText: string, theirsText: string): ThreeWayMerge {
  const B = index(baseText);
  const M = index(mineText);
  const T = index(theirsText);

  const keys = new Set([...B.order, ...M.order, ...T.order]);
  const resolved = new Map<string, MergeSide>();
  const conflicts: RecordConflict[] = [];
  let fromMine = 0;
  let fromTheirs = 0;
  for (const key of keys) {
    const b = B.texts.get(key);
    const m = M.texts.get(key);
    const t = T.texts.get(key);
    if (m === t) resolved.set(key, "theirs");
    else if (m === b) {
      resolved.set(key, "theirs");
      fromTheirs++;
    } else if (t === b) {
      resolved.set(key, "mine");
      fromMine++;
    } else {
      const tag = (M.nodes.get(key) ?? T.nodes.get(key) ?? B.nodes.get(key))!.tag;
      conflicts.push({ key, tag, mine: change(b, m), theirs: change(b, t), mineText: m, theirsText: t });
    }
  }

  // Reihenfolge: fremde Fassung; nur eigene Datensätze vor dem TRLR einfügen
  const order = [...T.order];
  const trailer = order.indexOf("TRLR#1");
  const extra = M.order.filter((k) => !T.nodes.has(k));
  order.splice(trailer >= 0 ? trailer : order.length, 0, ...extra);

  return {
    conflicts,
    fromMine,
    fromTheirs,
    build(choices = {}) {
      const records: GedcomNode[] = [];
      for (const key of order) {
        const side = resolved.get(key) ?? choices[key] ?? "mine";
        const node = (side === "mine" ? M : T).nodes.get(key);
        if (node) records.push(node);
      }
      return serializeGedcom({ records, hasBom: T.file.hasBom });
    },
  };
}
