/**
 * Serverseitige GEDCOM-Prüfung über das geteilte Kernmodul
 * (@stemmly/gedcom-core) — dieselbe Logik wie im Frontend.
 */
import { parseGedcom, GedcomModel, validate } from "@stemmly/gedcom-core";

export interface GedcomInspection {
  /** Strukturelle Probleme (fehlende Referenzen o. Ä.), nicht-blockierend. */
  problems: string[];
  personCount: number;
  familyCount: number;
}

/**
 * Prüft, ob `text` eine plausible GEDCOM-Datei ist (enthält einen HEAD-Satz),
 * und liefert eine Zusammenfassung. Wirft bei offensichtlich ungültigem Inhalt.
 */
export function inspectGedcom(text: string): GedcomInspection {
  const file = parseGedcom(text);
  if (!file.records.some((r) => r.tag === "HEAD")) {
    throw new GedcomFormatError("Kein HEAD-Datensatz gefunden — keine gültige GEDCOM-Datei.");
  }
  const model = new GedcomModel(file);
  return {
    problems: validate(model),
    personCount: model.individuals.size,
    familyCount: model.families.size,
  };
}

export class GedcomFormatError extends Error {}
