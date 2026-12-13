/** Personensuche über alle Namen (Geburts-, Ehe-, Spitzname), ohne Akzente und Groß-/Kleinschreibung. */
import { allNameTexts, lifespanOf, nameOf, type GedcomModel } from "@stemmly/gedcom-core";
import { normalize } from "./util";

export interface PersonEntry {
  xref: string;
  name: string;
  norm: string;
  years: string;
  /** Weitere Namen (Geburts-, Ehe-, Spitzname) mit normalisierter Form. */
  others: { text: string; norm: string }[];
}

export type PersonHit = PersonEntry & {
  /** Der weitere Name, über den die Person gefunden wurde. */
  via?: string;
};

export function buildPersonIndex(model: GedcomModel | null): PersonEntry[] {
  if (!model) return [];
  return [...model.individuals.values()].map((indi) => {
    const name = nameOf(indi).full;
    const others = allNameTexts(indi)
      .filter((t) => t !== name)
      .map((text) => ({ text, norm: normalize(text) }));
    return { xref: indi.xref!, name, norm: [normalize(name), ...others.map((o) => o.norm)].join(" "), years: lifespanOf(indi), others };
  });
}

/** Alle Suchwörter müssen vorkommen; ab zwei Zeichen. */
export function searchPersons(index: PersonEntry[], query: string, limit: number): PersonHit[] {
  const q = normalize(query.trim());
  if (q.length < 2) return [];
  const terms = q.split(/\s+/);
  const all = (norm: string) => terms.every((t) => norm.includes(t));
  const hits: PersonHit[] = [];
  for (const e of index) {
    if (!all(e.norm)) continue;
    hits.push(all(normalize(e.name)) ? e : { ...e, via: e.others.find((o) => all(o.norm))?.text });
    if (hits.length >= limit) break;
  }
  return hits;
}
