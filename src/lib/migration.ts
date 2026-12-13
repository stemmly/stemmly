/**
 * Umzugshilfe: Auswertung einer heruntergeladenen Stammbaum-Datei, bevor sie
 * geöffnet wird — woher sie stammt und was beim Umzug zu erwarten ist.
 * Reine Funktionen ohne Oberfläche und ohne Desktop-Schicht.
 */
import { GedcomModel, importReport, livingPersons, parseGedcom, type GedcomNode, type ImportReport } from "@stemmly/gedcom-core";
import type { LocalFile } from "./platform/types";

export type MoveOrigin = "myheritage" | "ancestry" | "gramps" | "other";

export const MOVE_ORIGINS: readonly MoveOrigin[] = ["myheritage", "ancestry", "gramps", "other"];

/** Was der Umzugsbericht über eine Datei zeigt. */
export interface MoveAnalysis {
  /** Name der heruntergeladenen Datei. */
  fileName: string;
  /** Aus dem Inhalt erkannte Herkunft („other“ = nicht erkannt). */
  origin: MoveOrigin;
  /** Name des erzeugenden Programms laut Dateikopf. */
  sourceSystem?: string;
  individuals: number;
  families: number;
  sources: number;
  /** Zeichenkodierung, aus der nach UTF-8 umgewandelt wurde (z. B. „ANSEL“). */
  convertedFrom?: string;
  /** Datei war Gramps-XML und wurde nach GEDCOM umgewandelt. */
  fromGrampsXml: boolean;
  /** Datumsangaben, die sich nicht lesen lassen (bleiben unverändert erhalten). */
  invalidDates: number;
  /** Fehler und Hinweise zu den Verknüpfungen zwischen Personen und Familien. */
  linkProblems: number;
  /** Fotos, die als Internetadresse in der Datei stehen (verschiedene Adressen). */
  remotePhotos: number;
  /** Fotos, die auf eine Datei auf dem Rechner verweisen. */
  localPhotos: number;
  /** Foto-Einträge ohne Datei (typisch für Ancestry). */
  mediaWithoutFile: number;
  /** Vermutlich lebende Personen. */
  living: number;
  /** Herstellereigene Angaben mit Anzahl, häufigste zuerst. */
  vendorTags: [string, number][];
  /** Vorschlag für den Namen der neuen Datei („<Name ohne Endung>.ged“). */
  suggestedName: string;
}

/** Die Datei ist kein lesbarer Stammbaum (weder GEDCOM noch Gramps-XML). */
export class NotGedcomError extends Error {
  constructor(detail?: string) {
    super(detail ?? "not a GEDCOM file");
    this.name = "NotGedcomError";
  }
}

const REMOTE_RE = /^https?:\/\//;

/** Besucht jeden Knoten unterhalb der angegebenen (einschließlich dieser). */
function walk(nodes: GedcomNode[], visit: (node: GedcomNode) => void): void {
  for (const n of nodes) {
    visit(n);
    walk(n.children, visit);
  }
}

/**
 * Erkennt, aus welchem Programm eine Datei stammt: zuerst am Dateikopf,
 * dann an typischen Herstellerangaben (Ancestry: `_APID`, `_TREE`;
 * MyHeritage: `RIN MH:…`, `_UPD`).
 */
export function detectOrigin(report: ImportReport, model: GedcomModel): MoveOrigin {
  if (report.convertedFrom?.startsWith("Gramps")) return "gramps";

  const head = model.file.records.find((r) => r.tag === "HEAD");
  const sour = head?.children.find((c) => c.tag === "SOUR");
  const corp = sour?.children.find((c) => c.tag === "CORP")?.value;
  const header = [report.sourceSystem, sour?.value, corp].filter(Boolean).join(" ").toLowerCase();
  if (header.includes("myheritage")) return "myheritage";
  if (header.includes("ancestry")) return "ancestry";
  if (header.includes("gramps")) return "gramps";

  const tags = new Set(report.vendorTags.map(([tag]) => tag));
  if (tags.has("_APID") || tags.has("_TREE")) return "ancestry";
  if (tags.has("_UPD")) return "myheritage";
  let mhRin = false;
  walk(model.file.records, (n) => {
    if (n.tag === "RIN" && n.value?.startsWith("MH:")) mhRin = true;
  });
  return mhRin ? "myheritage" : "other";
}

/** Name der neuen Datei: wie die heruntergeladene, aber immer mit der Endung `.ged`. */
export function suggestedFileName(name: string): string {
  const base = name.replace(/\.(ged|gramps\.xml|gramps|xml|gz)$/i, "").trim();
  return `${base || "Stammbaum"}.ged`;
}

/** Ob zwei Pfade dieselbe Datei meinen (Windows unterscheidet keine Groß-/Kleinschreibung). */
export function samePath(a: string, b: string): boolean {
  if (a === b) return true;
  const windows = /^[a-z]:[\\/]|^\\\\/i;
  if (!windows.test(a) || !windows.test(b)) return false;
  const norm = (p: string) => p.replace(/\//g, "\\").toLowerCase();
  return norm(a) === norm(b);
}

/**
 * Wertet eine gelesene Datei für den Umzugsbericht aus. Wirft
 * `NotGedcomError`, wenn der Inhalt kein Stammbaum ist.
 */
export function analyzeMove(file: LocalFile): MoveAnalysis {
  let model: GedcomModel;
  try {
    model = new GedcomModel(parseGedcom(file.text));
  } catch (e) {
    throw new NotGedcomError(e instanceof Error ? e.message : undefined);
  }
  const records = model.file.records;
  if (!records.some((r) => r.tag === "HEAD") && model.individuals.size === 0) throw new NotGedcomError();

  const fromGrampsXml = !!file.convertedFrom?.startsWith("Gramps");
  const report: ImportReport = { ...importReport(model), convertedFrom: file.convertedFrom };

  const remote = new Set<string>();
  let localPhotos = 0;
  let mediaWithoutFile = 0;
  walk(records, (n) => {
    // wie `remoteFileNodes` (local-file.ts): jede FILE-Zeile mit Internetadresse
    if (n.tag === "FILE" && n.value && REMOTE_RE.test(n.value)) remote.add(n.value);
    if (n.tag !== "OBJE") return;
    // Verweis auf einen Medien-Datensatz (`1 OBJE @O1@`): der Datensatz selbst zählt
    if (n.level > 0 && n.value?.startsWith("@")) return;
    const files = n.children.filter((c) => c.tag === "FILE" && c.value?.trim());
    if (files.length === 0) mediaWithoutFile += 1;
    localPhotos += files.filter((c) => !REMOTE_RE.test(c.value!)).length;
  });

  return {
    fileName: file.name,
    origin: detectOrigin(report, model),
    sourceSystem: report.sourceSystem,
    individuals: report.individuals,
    families: report.families,
    sources: report.sources,
    convertedFrom: fromGrampsXml ? undefined : file.convertedFrom,
    fromGrampsXml,
    invalidDates: report.invalidDates,
    linkProblems: report.integrityErrors + report.integrityWarnings,
    remotePhotos: remote.size,
    localPhotos,
    mediaWithoutFile,
    living: livingPersons(model).size,
    vendorTags: report.vendorTags,
    suggestedName: suggestedFileName(file.name),
  };
}
