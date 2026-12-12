/**
 * Personen und Familien zusammenführen (Plan 2.2; Vorbild: Gramps
 * `gen/merge/mergepersonquery.py`, `mergefamilyquery.py`).
 *
 * Grundsatz: nichts verwerfen. Gewählte Werte gewinnen; alles andere (weitere
 * Namen, Ereignisse, Zitate, Notizen, Fotos, unbekannte Tags) wird übernommen.
 * Gleiche Unterstrukturen werden nicht doppelt angelegt.
 */

import { child, childrenOf, decodeValue, type GedcomNode } from "./parser";
import { type GedcomModel } from "./model";
import { insertChild, removeChild, removeRecord } from "./edit";

/** Ereignisse, die eine Person bzw. Familie normalerweise nur einmal hat. */
const SINGLE_INDI_EVENTS = ["BIRT", "CHR", "BAPM", "DEAT", "BURI", "CREM"];
const SINGLE_FAM_EVENTS = ["MARR", "ENGA", "DIV"];
/** Kennungen des doppelten Datensatzes, die nicht übernommen werden. */
const IDENTITY_TAGS = new Set(["RIN", "_UID", "_UPD", "CHAN", "RFN", "AFN"]);

export type EventChoice = "keep" | "drop" | "both";

export interface MergeChoices {
  /** Welcher Name Hauptname wird (der andere bleibt als weiterer NAME erhalten). */
  name?: "keep" | "drop";
  /** Geschlecht des doppelten Datensatzes übernehmen. */
  sex?: "keep" | "drop";
  /** Je Ereignis-Tag (BIRT, DEAT …): welche Fassung gilt, oder beide behalten. */
  events?: Record<string, EventChoice>;
}

const pointer = (n: GedcomNode) => (n.value === undefined ? undefined : decodeValue(n.value));

/** Inhalt eines Unterbaums ohne Zeilenenden (zum Erkennen gleicher Angaben). */
function content(n: GedcomNode): string {
  return `${n.tag} ${n.value ?? ""}\n${n.children.map(content).join("")}`;
}

/** Stellt Ebenen eines (verschobenen) Unterbaums richtig. */
function relevel(n: GedcomNode, level: number): void {
  n.level = level;
  n.trail = undefined;
  for (const c of n.children) relevel(c, level + 1);
}

/** Hängt `node` an, sofern kein inhaltsgleicher Knoten schon da ist. */
function appendUnique(parent: GedcomNode, node: GedcomNode): void {
  const key = content(node);
  if (parent.children.some((c) => content(c) === key)) return;
  relevel(node, parent.level + 1);
  insertChild(parent, node);
}

/** Datum und Ort eines Ereignisses für den Vergleich. */
function eventCore(e: GedcomNode): string {
  const v = (t: string) => (child(e, t)?.value ?? "").trim().toUpperCase();
  return `${v("DATE")}|${v("PLAC")}`;
}

/**
 * Führt Ereignis `from` in `into` zusammen: fehlende Angaben (Datum, Ort …)
 * werden ergänzt, Zitate/Notizen/Medien und sonstige Unterangaben übernommen.
 */
function mergeEventInto(into: GedcomNode, from: GedcomNode): void {
  for (const c of [...from.children]) {
    const single = ["DATE", "PLAC", "TYPE", "AGE", "CAUS", "ADDR"].includes(c.tag);
    if (single && child(into, c.tag)) continue;
    appendUnique(into, c);
  }
  if (into.value === undefined && from.value !== undefined) into.value = from.value;
}

/** Führt gleichartige Einzel-Ereignisse nach Auswahl zusammen. */
function mergeSingleEvents(keep: GedcomNode, drop: GedcomNode, tags: string[], choices: Record<string, EventChoice>): Set<GedcomNode> {
  const handled = new Set<GedcomNode>();
  for (const tag of tags) {
    const k = child(keep, tag);
    const d = child(drop, tag);
    if (!d) continue;
    handled.add(d);
    if (!k) {
      appendUnique(keep, d);
      continue;
    }
    const choice = choices[tag] ?? "keep";
    if (eventCore(k) === eventCore(d) || choice === "keep") {
      mergeEventInto(k, d);
    } else if (choice === "drop") {
      // Fassung des Duplikats gewinnt: deren Datum/Ort zuerst, Rest ergänzen
      for (const t of ["DATE", "PLAC"]) {
        const dv = child(d, t);
        const kv = child(k, t);
        if (dv && kv) {
          kv.value = dv.value;
          kv.trail = undefined;
          removeChild(d, dv);
        }
      }
      mergeEventInto(k, d);
    } else {
      appendUnique(keep, d); // beide Fassungen behalten
    }
  }
  return handled;
}

/** Ersetzt in allen Datensätzen Verweise `from` → `to` (CHIL, HUSB, ASSO …). */
function rewritePointers(model: GedcomModel, from: string, to: string, skip?: GedcomNode): void {
  const walk = (n: GedcomNode) => {
    for (const c of n.children) {
      if (pointer(c) === from) {
        c.value = to;
        c.trail = undefined;
      }
      walk(c);
    }
  };
  for (const r of model.file.records) if (r !== skip) walk(r);
}

/** Entfernt doppelte Verweise gleichen Tags/Werts (z. B. zweimal CHIL @I1@). */
function dedupeRefs(node: GedcomNode, tags: string[]): void {
  const seen = new Set<string>();
  for (const c of [...node.children]) {
    if (!tags.includes(c.tag) || c.value === undefined) continue;
    const key = `${c.tag} ${c.value}`;
    if (seen.has(key)) removeChild(node, c);
    seen.add(key);
  }
}

function partners(fam: GedcomNode): string[] {
  return [...childrenOf(fam, "HUSB"), ...childrenOf(fam, "WIFE")].map(pointer).filter((x): x is string => !!x).sort();
}

/**
 * Führt Familie `dropXref` in `keepXref` zusammen. Liefert false, wenn beide
 * für dieselbe Rolle verschiedene Partner haben (dann erst die Partner
 * zusammenführen).
 */
export function mergeFamilies(model: GedcomModel, keepXref: string, dropXref: string, choices: Record<string, EventChoice> = {}): boolean {
  const keep = model.families.get(keepXref);
  const drop = model.families.get(dropXref);
  if (!keep || !drop || keep === drop) return false;
  for (const role of ["HUSB", "WIFE"]) {
    const k = child(keep, role);
    const d = child(drop, role);
    if (k && d && pointer(k) !== pointer(d)) return false;
  }
  const handled = mergeSingleEvents(keep, drop, SINGLE_FAM_EVENTS, choices);
  for (const c of [...drop.children]) {
    if (handled.has(c) || IDENTITY_TAGS.has(c.tag)) continue;
    if ((c.tag === "HUSB" || c.tag === "WIFE") && child(keep, c.tag)) continue;
    appendUnique(keep, c);
  }
  dedupeRefs(keep, ["CHIL", "HUSB", "WIFE"]);
  rewritePointers(model, dropXref, keepXref, drop);
  for (const x of [...partners(keep), ...childrenOf(keep, "CHIL").map(pointer)]) {
    const indi = x ? model.individuals.get(x) : undefined;
    if (indi) dedupeRefs(indi, ["FAMS", "FAMC"]);
  }
  removeRecord(model.file, drop);
  model.families.delete(dropXref);
  return true;
}

/**
 * Führt Person `dropXref` in `keepXref` zusammen. Danach zeigen alle Verweise
 * auf `keepXref`; Familien mit denselben Partnern (bzw. derselben
 * Elternfamilie) werden ebenfalls zusammengeführt.
 */
export function mergeIndividuals(model: GedcomModel, keepXref: string, dropXref: string, choices: MergeChoices = {}): boolean {
  const keep = model.individuals.get(keepXref);
  const drop = model.individuals.get(dropXref);
  if (!keep || !drop || keep === drop) return false;

  // Namen: gewählter Hauptname zuerst, abweichende weitere Namen bleiben erhalten
  const keepNames = childrenOf(keep, "NAME");
  const dropNames = childrenOf(drop, "NAME");
  for (const n of dropNames) {
    if (keepNames.some((k) => content(k) === content(n))) continue;
    relevel(n, keep.level + 1);
    if (choices.name === "drop" && n === dropNames[0]) {
      // als ersten NAME einsetzen
      const first = keep.children.findIndex((c) => c.tag === "NAME");
      keep.children.splice(first >= 0 ? first : 0, 0, n);
    } else {
      insertChild(keep, n);
    }
  }

  // Geschlecht
  const ks = child(keep, "SEX");
  const ds = child(drop, "SEX");
  if (ds && (!ks || choices.sex === "drop")) {
    if (ks) removeChild(keep, ks);
    relevel(ds, keep.level + 1);
    insertChild(keep, ds);
  }

  const handled = mergeSingleEvents(keep, drop, SINGLE_INDI_EVENTS, choices.events ?? {});
  for (const c of [...drop.children]) {
    if (handled.has(c) || c.tag === "NAME" || c.tag === "SEX" || IDENTITY_TAGS.has(c.tag)) continue;
    appendUnique(keep, c); // FAMC/FAMS, OCCU, RESI, NOTE, SOUR, OBJE, Herstellertags …
  }
  dedupeRefs(keep, ["FAMC", "FAMS"]);

  // Verweise in Familien und anderen Datensätzen umschreiben
  rewritePointers(model, dropXref, keepXref, drop);
  removeRecord(model.file, drop);
  model.individuals.delete(dropXref);

  const famsOf = (tag: string) =>
    childrenOf(keep, tag)
      .map((n) => model.families.get(pointer(n) ?? ""))
      .filter((f): f is GedcomNode => f !== undefined);
  for (const fam of famsOf("FAMC").concat(famsOf("FAMS"))) dedupeRefs(fam, ["CHIL", "HUSB", "WIFE"]);

  // Partnerfamilien mit demselben Partner zusammenführen
  const spouseFams = famsOf("FAMS");
  for (let i = 0; i < spouseFams.length; i++) {
    for (let j = spouseFams.length - 1; j > i; j--) {
      if (partners(spouseFams[i]).join() === partners(spouseFams[j]).join()) {
        if (mergeFamilies(model, spouseFams[i].xref!, spouseFams[j].xref!)) spouseFams.splice(j, 1);
      }
    }
  }
  // Elternfamilien mit denselben Eltern zusammenführen
  const parentFams = famsOf("FAMC");
  for (let i = 0; i < parentFams.length; i++) {
    for (let j = parentFams.length - 1; j > i; j--) {
      const pi = partners(parentFams[i]);
      if (pi.length && pi.join() === partners(parentFams[j]).join()) {
        if (mergeFamilies(model, parentFams[i].xref!, parentFams[j].xref!)) parentFams.splice(j, 1);
      }
    }
  }
  return true;
}

/** Kurzinfo einer Person für den Vergleichsdialog: welche Einzel-Ereignisse sich unterscheiden. */
export function conflictingEvents(model: GedcomModel, aXref: string, bXref: string): string[] {
  const a = model.individuals.get(aXref);
  const b = model.individuals.get(bXref);
  if (!a || !b) return [];
  return SINGLE_INDI_EVENTS.filter((t) => {
    const x = child(a, t);
    const y = child(b, t);
    return x && y && eventCore(x) !== eventCore(y);
  });
}
