/**
 * Nur für Tests: lädt die synthetischen Testdateien aus `testdata/`
 * (Monorepo-Wurzel). Wird nicht aus `index.ts` exportiert.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseGedcom, type GedcomFile } from "./parser";
import { GedcomModel } from "./model";

export const TESTDATA_DIR = resolve(import.meta.dirname, "../../../testdata");

export interface LoadedTestFile {
  text: string;
  file: GedcomFile;
  model: GedcomModel;
}

/** Liest eine UTF-8-Testdatei, z. B. `loadTestFile("sonderfaelle.ged")`. */
export function loadTestFile(name: string): LoadedTestFile {
  const text = readFileSync(resolve(TESTDATA_DIR, name), "utf-8");
  const file = parseGedcom(text);
  return { text, file, model: new GedcomModel(file) };
}

/** Rohbytes einer Testdatei (für Kodierungs-Tests). */
export function readTestBytes(name: string): Uint8Array {
  return readFileSync(resolve(TESTDATA_DIR, name));
}

/**
 * Erfundene Musterfamilie (erzeugt mit `scripts/build-sample-family.ts`):
 * 264 Personen, 81 Familien, 29 Quellen, deutscher Stamm in Oberhessen und
 * ein ausgewanderter Zweig in Pennsylvania. Proband: Jonas Wegener (@I500001@).
 */
export const SAMPLE_FILE = "musterfamilie.ged";

export function loadSample(): LoadedTestFile {
  return loadTestFile(SAMPLE_FILE);
}

/**
 * Optional zusätzlich eine eigene, echte GEDCOM-Datei prüfen — nur lokal,
 * echte Daten gehören nie ins Repository:
 *
 *   STEMMLY_REAL_GED=/pfad/zur/datei.ged npm test
 *
 * Die Tests dazu prüfen nur Allgemeines (Round-Trip, Laufzeit, keine Abstürze).
 */
const realGed = process.env.STEMMLY_REAL_GED;
export const REAL_GED: string | undefined = realGed && existsSync(realGed) ? realGed : undefined;

export function loadRealGed(): LoadedTestFile {
  const text = readFileSync(REAL_GED!, "utf-8");
  const file = parseGedcom(text);
  return { text, file, model: new GedcomModel(file) };
}
