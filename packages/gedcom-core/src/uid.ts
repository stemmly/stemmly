/**
 * Stabile Kennungen (`_UID`) für Datensätze. Über sie erkennt der Austausch
 * in der Familie dieselbe Person in zwei Dateien wieder, auch wenn Name oder
 * Daten inzwischen geändert wurden. Vorhandene Kennungen (z. B. aus
 * MyHeritage, Legacy, RootsMagic) bleiben unverändert.
 */
import { childrenOf, type GedcomNode } from "./parser";
import type { GedcomModel } from "./model";
import { insertChild, makeNode } from "./edit";

/** Datensatzarten, die eine Kennung bekommen. */
export const UID_RECORD_TAGS = ["INDI", "FAM", "SOUR", "REPO", "OBJE", "NOTE"];

/** Vergleichsform einer Kennung: nur Buchstaben und Ziffern, groß. */
export function normalizeUid(value: string | undefined): string {
  return (value ?? "").replace(/[^0-9a-z]/gi, "").toUpperCase();
}

/** Alle Kennungen eines Datensatzes (Vergleichsform). */
export function uidsOf(record: GedcomNode): string[] {
  return childrenOf(record, "_UID")
    .map((n) => normalizeUid(n.value))
    .filter(Boolean);
}

/** Erste Kennung eines Datensatzes (Vergleichsform). */
export function uidOf(record: GedcomNode): string | undefined {
  return uidsOf(record)[0];
}

/** Zufallsbytes; in Tests ersetzbar. */
export type RandomBytes = (length: number) => Uint8Array;

const cryptoRandom: RandomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));

/** Neue Kennung: 32 Hex-Zeichen (128 Bit Zufall). */
export function newUid(random: RandomBytes = cryptoRandom): string {
  return [...random(16)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * Gibt allen Datensätzen ohne `_UID` eine Kennung. Liefert die Xrefs der
 * geänderten Datensätze.
 */
export function ensureUids(model: GedcomModel, random: RandomBytes = cryptoRandom): string[] {
  const changed: string[] = [];
  for (const record of model.file.records) {
    if (!record.xref || !UID_RECORD_TAGS.includes(record.tag) || uidOf(record)) continue;
    insertChild(record, makeNode(1, "_UID", newUid(random)));
    changed.push(record.xref);
  }
  return changed;
}

/** Index Kennung → Datensatz (alle Kennungen eines Datensatzes). */
export function uidIndex(model: GedcomModel, tag?: string): Map<string, GedcomNode> {
  const index = new Map<string, GedcomNode>();
  for (const record of model.file.records) {
    if (!record.xref || (tag && record.tag !== tag)) continue;
    for (const uid of uidsOf(record)) if (!index.has(uid)) index.set(uid, record);
  }
  return index;
}
