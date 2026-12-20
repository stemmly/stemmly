/**
 * Hauptperson des Stammbaums (Plan 16b): Ausgangspunkt der Ansichten, Vorgabe
 * in Berichten und Nummer 1 der Ahnennummern nach Kekulé.
 *
 * Gespeichert im Dateikopf als `1 _ROOT @I…@` – so hält es auch Family
 * Historian; andere Programme übergehen die Zeile. Fehlt sie (oder zeigt sie
 * ins Leere), gilt die erste Person der Datei. Das passt zu MyHeritage und
 * anderen Programmen, die den Baum-Eigentümer zuerst schreiben.
 */
import { DEFAULT_EOL, type GedcomFile, type GedcomNode } from "./parser";
import type { GedcomModel } from "./model";

/** Kennzeichen der Hauptperson im Dateikopf. */
export const HOME_TAG = "_ROOT";

function headOf(file: GedcomFile): GedcomNode | undefined {
  return file.records.find((r) => r.tag === "HEAD");
}

/** Die im Dateikopf gespeicherte Hauptperson, falls es sie gibt. */
export function storedHomeXref(model: GedcomModel): string | null {
  const value = headOf(model.file)?.children.find((c) => c.tag === HOME_TAG)?.value?.trim();
  return value && model.individuals.has(value) ? value : null;
}

/** Hauptperson: gespeichert im Dateikopf, sonst die erste Person der Datei. */
export function homeXrefOf(model: GedcomModel): string | null {
  return storedHomeXref(model) ?? model.file.records.find((r) => r.tag === "INDI")?.xref ?? null;
}

/**
 * Legt die Hauptperson im Dateikopf fest (`null` entfernt die Angabe).
 * Liefert false, wenn die Datei keinen Kopf hat.
 */
export function setHomePerson(file: GedcomFile, xref: string | null): boolean {
  const head = headOf(file);
  if (!head) return false;
  const existing = head.children.filter((c) => c.tag === HOME_TAG);
  if (xref === null) {
    head.children = head.children.filter((c) => c.tag !== HOME_TAG);
    return true;
  }
  if (existing.length) {
    existing[0].value = xref;
    existing[0].trail = undefined;
    existing[0].children = [];
    head.children = head.children.filter((c) => c.tag !== HOME_TAG || c === existing[0]);
  } else {
    head.children.push({ level: head.level + 1, tag: HOME_TAG, value: xref, eol: head.eol ?? DEFAULT_EOL, children: [] });
  }
  return true;
}

/** Entfernt die Angabe der Hauptperson, wenn sie auf `xref` zeigt (Person gelöscht). */
export function dropHomeReference(file: GedcomFile, xref: string): void {
  const head = headOf(file);
  if (head) head.children = head.children.filter((c) => !(c.tag === HOME_TAG && c.value?.trim() === xref));
}
