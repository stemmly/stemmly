/**
 * Neuer Stammbaum „Fang bei dir an“: erzeugt aus wenigen Angaben (du, Eltern,
 * Großeltern) eine vollständige GEDCOM-5.5.1-Datei. Die Ausgangsperson steht
 * als erste Person in der Datei und ist damit die Hauptperson (Plan 16b).
 */
import { DEFAULT_EOL, parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { addEvent, createFamily, createIndividual, encodeValue, linkChild, linkSpouse, setEventFields } from "./edit";
import { getLocale } from "./i18n";
import type { GedcomNode } from "./parser";

export interface StarterPerson {
  given: string;
  surname: string;
  sex?: "M" | "F" | "U";
  /** GEDCOM-Datumswert, z. B. "2 APR 1984" oder "ABT 1950". */
  birthDate?: string;
  birthPlace?: string;
  /** GEDCOM-Datumswert des Todes. */
  deathDate?: string;
  /** Verstorben, Datum unbekannt (schreibt `DEAT Y`). */
  deceased?: boolean;
}

export interface StarterTree {
  self: StarterPerson;
  father?: StarterPerson;
  mother?: StarterPerson;
  paternalGrandfather?: StarterPerson;
  paternalGrandmother?: StarterPerson;
  maternalGrandfather?: StarterPerson;
  maternalGrandmother?: StarterPerson;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Ob zu einer Person überhaupt etwas eingetragen wurde. */
export function starterPersonGiven(p: StarterPerson | undefined): p is StarterPerson {
  return !!p && (p.given.trim() !== "" || p.surname.trim() !== "");
}

function head(submitter: string, now: Date): string {
  const date = `${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  return [
    "0 HEAD",
    "1 GEDC",
    "2 VERS 5.5.1",
    "2 FORM LINEAGE-LINKED",
    "1 CHAR UTF-8",
    `1 LANG ${getLocale() === "en" ? "English" : "German"}`,
    "1 SOUR STEMMLY",
    "2 NAME Stemmly",
    `1 DATE ${date}`,
    "1 SUBM @U1@",
    "0 @U1@ SUBM",
    `1 NAME ${encodeValue(submitter)}`,
    "0 TRLR",
    "",
  ].join(DEFAULT_EOL);
}

function addPerson(model: GedcomModel, p: StarterPerson, sex: "M" | "F" | "U" | undefined): GedcomNode {
  const indi = createIndividual(model, { given: p.given.trim(), surname: p.surname.trim(), sex });
  const birthDate = p.birthDate?.trim() ?? "";
  const birthPlace = p.birthPlace?.trim() ?? "";
  if (birthDate || birthPlace) setEventFields(addEvent(indi, "BIRT"), { date: birthDate, place: birthPlace });
  const deathDate = p.deathDate?.trim() ?? "";
  if (deathDate) setEventFields(addEvent(indi, "DEAT"), { date: deathDate });
  else if (p.deceased) addEvent(indi, "DEAT").value = "Y";
  return indi;
}

/** Legt (falls mindestens ein Elternteil angegeben ist) die Elternfamilie von `childIndi` an. */
function addParents(
  model: GedcomModel,
  childIndi: GedcomNode | undefined,
  father: StarterPerson | undefined,
  mother: StarterPerson | undefined,
): { father?: GedcomNode; mother?: GedcomNode } {
  const hasFather = starterPersonGiven(father);
  const hasMother = starterPersonGiven(mother);
  if (!childIndi || (!hasFather && !hasMother)) return {};
  const f = hasFather ? addPerson(model, father, "M") : undefined;
  const m = hasMother ? addPerson(model, mother, "F") : undefined;
  const fam = createFamily(model);
  if (f) linkSpouse(fam, f, "HUSB");
  if (m) linkSpouse(fam, m, "WIFE");
  linkChild(fam, childIndi);
  return { father: f, mother: m };
}

/**
 * Erzeugt den GEDCOM-Text eines neuen Stammbaums. Personen ohne Namen werden
 * ausgelassen; Großeltern entstehen nur, wenn der zugehörige Elternteil
 * angegeben ist.
 */
export function createStarterTree(input: StarterTree, now: Date = new Date()): string {
  const selfName = [input.self.given.trim(), input.self.surname.trim()].filter(Boolean).join(" ");
  const model = new GedcomModel(parseGedcom(head(selfName || "Stemmly", now)));
  const self = addPerson(model, input.self, input.self.sex);
  const parents = addParents(model, self, input.father, input.mother);
  addParents(model, parents.father, input.paternalGrandfather, input.paternalGrandmother);
  addParents(model, parents.mother, input.maternalGrandfather, input.maternalGrandmother);
  return serializeGedcom(model.file);
}

/**
 * GEDCOM-Text eines leeren Stammbaums (nur Kopf und Einreicher), z. B. um
 * mit einem Änderungspaket aus der Familie anzufangen.
 */
export function createEmptyTree(submitter: string, now: Date = new Date()): string {
  return head(submitter.trim() || "Stemmly", now);
}

/** Vorschlag für den Dateinamen: Nachname der Ausgangsperson, ohne unzulässige Zeichen. */
export function starterFileName(input: StarterTree, fallback: string): string {
  const base = (input.self.surname.trim() || input.self.given.trim() || fallback).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim();
  return `${base || fallback}.ged`;
}
