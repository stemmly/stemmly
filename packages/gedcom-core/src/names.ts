/**
 * Personennamen: mehrere `NAME`-Einträge je Person (Geburtsname, Ehename,
 * „auch bekannt als“ …) mit Titel (`NPFX`), Namenszusatz (`SPFX`, z. B.
 * „von“), Suffix (`NSFX`), Spitzname (`NICK`), Rufname (`_RUFNAME`, wie in
 * Gramps) und dem MyHeritage-Ehenamen (`_MARNM`, bleibt unverändert).
 *
 * Der erste `NAME` ist nach GEDCOM-Konvention der Hauptname.
 */

import { localized } from "./i18n";
import { childrenOf, childValue, decodeValue, type GedcomNode } from "./parser";

export interface PersonName {
  /** Vorname(n) ohne Titel. */
  given: string;
  /** Nachname ohne Namenszusatz, falls dieser getrennt erfasst ist. */
  surname: string;
  /** Anzeige, z. B. "Dr. Friedrich von Brenner" (ohne GEDCOM-Schrägstriche). */
  full: string;
  /** MyHeritage-Ehename (`_MARNM`). */
  marriedName?: string;
  /** Titel/Präfix vor dem Vornamen (`NPFX`), z. B. "Dr.". */
  prefix?: string;
  /** Namenszusatz vor dem Nachnamen (`SPFX`), z. B. "von". */
  surnamePrefix?: string;
  /** Suffix (`NSFX` bzw. Text hinter dem Nachnamen), z. B. "jr.". */
  suffix?: string;
  /** Spitzname (`NICK`). */
  nickname?: string;
  /** Rufname (`_RUFNAME`), einer der Vornamen. */
  callName?: string;
  /** Namenstyp (`TYPE`): birth, married, aka, immigrant, maiden … */
  type?: string;
}

export interface NameInfo extends PersonName {
  node: GedcomNode;
  /** Position unter den Namen der Person (0 = Hauptname). */
  index: number;
}

export const NAME_TYPE_LABELS_DE: Record<string, string> = {
  birth: "Geburtsname",
  married: "Ehename",
  maiden: "Mädchenname",
  aka: "auch bekannt als",
  immigrant: "Name nach Einwanderung",
  religious: "Ordensname",
  professional: "Künstlername",
};

export const NAME_TYPE_LABELS_EN: Record<string, string> = {
  birth: "Birth name",
  married: "Married name",
  maiden: "Maiden name",
  aka: "also known as",
  immigrant: "Name after immigration",
  religious: "Religious name",
  professional: "Professional name",
};

/** Bezeichnungen der Namensarten in der aktuellen Sprache. */
export function nameTypeLabels(): Record<string, string> {
  return localized({ de: NAME_TYPE_LABELS_DE, en: NAME_TYPE_LABELS_EN });
}

/** Auswahl im Editor (GEDCOM 5.5.1 plus übliche Erweiterungen). */
export const NAME_TYPES = ["birth", "married", "aka", "immigrant", "maiden", "religious", "professional"] as const;

export function nameTypeLabel(type: string | undefined): string {
  if (!type) return "Name";
  return nameTypeLabels()[type.toLowerCase()] ?? type;
}

const opt = (v: string | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

function startsWithWord(text: string, word: string): boolean {
  return text.toLowerCase() === word.toLowerCase() || text.toLowerCase().startsWith(word.toLowerCase() + " ");
}

/** Liest einen `NAME`-Knoten. */
export function parseNameNode(nameNode: GedcomNode | undefined): PersonName {
  const raw = nameNode?.value !== undefined ? decodeValue(nameNode.value) : "";
  const m = /^([^/]*?)\s*\/([^/]*)\/\s*(.*)$/.exec(raw);
  const sub = (tag: string) => (nameNode ? opt(childValue(nameNode, tag)) : undefined);

  const prefix = sub("NPFX");
  const surnamePrefix = sub("SPFX");
  let given = sub("GIVN") ?? (m ? m[1].trim() : raw.trim());
  let surname = sub("SURN") ?? (m ? m[2].trim() : "");
  // Titel/Zusatz nicht doppelt führen, wenn sie schon im NAME-Wert stehen
  if (prefix && !sub("GIVN") && startsWithWord(given, prefix)) given = given.slice(prefix.length).trim();
  if (surnamePrefix && !sub("SURN") && startsWithWord(surname, surnamePrefix)) {
    surname = surname.slice(surnamePrefix.length).trim();
  }
  const suffix = opt(m?.[3]) ?? sub("NSFX");

  const givenFull = [prefix, given].filter(Boolean).join(" ");
  const surnameFull = [surnamePrefix, surname].filter(Boolean).join(" ");
  const full = [givenFull, surnameFull, suffix].filter(Boolean).join(" ") || localized({ de: "(unbekannt)", en: "(unknown)" });

  const name: PersonName = { given, surname, full };
  const marriedName = sub("_MARNM");
  if (marriedName) name.marriedName = marriedName;
  if (prefix) name.prefix = prefix;
  if (surnamePrefix) name.surnamePrefix = surnamePrefix;
  if (suffix) name.suffix = suffix;
  const nickname = sub("NICK");
  if (nickname) name.nickname = nickname;
  const callName = sub("_RUFNAME");
  if (callName) name.callName = callName;
  const type = sub("TYPE");
  if (type) name.type = type;
  return name;
}

/** Alle Namen einer Person, Hauptname zuerst. */
export function namesOf(indi: GedcomNode): NameInfo[] {
  return childrenOf(indi, "NAME").map((node, index) => ({ ...parseNameNode(node), node, index }));
}

/** Namenszusätze, die beim Sortieren übergangen werden („von Goethe“ unter G). */
const SURNAME_PARTICLE =
  /^(?:(?:von und zu|von der|von dem|van der|van den|van de|van 't|de la|de las|de los|von|vom|van|zu|zum|zur|der|den|de|ter|ten|te|le|la|les|du|des|da|das|do|dos|di|del|della)\s+|(?:d'|l')\s*)/i;

/**
 * Nachname für die Sortierung. Mit `ignorePrefix` (Standard) ohne
 * Namenszusatz: „von Goethe“ → „Goethe“.
 */
export function surnameSortKey(name: PersonName, ignorePrefix = true): string {
  if (!ignorePrefix) return [name.surnamePrefix, name.surname].filter(Boolean).join(" ");
  if (name.surnamePrefix) return name.surname;
  const stripped = name.surname.replace(SURNAME_PARTICLE, "");
  return stripped || name.surname;
}

/**
 * Vornamen in Wörter zerlegt, Rufname markiert (für Unterstreichung).
 * Ohne Rufname oder wenn er kein Vorname ist: alle `call: false`.
 */
export function givenWithCallName(name: PersonName): { text: string; call: boolean }[] {
  const words = name.given.split(/(\s+|-)/).filter((w) => w !== "");
  const call = name.callName?.toLowerCase();
  let marked = false;
  return words.map((w) => {
    const isCall = !marked && !!call && w.toLowerCase() === call;
    if (isCall) marked = true;
    return { text: w, call: isCall };
  });
}

/** Alle Namensformen einer Person für Suche und Duplikaterkennung. */
export function allNameTexts(indi: GedcomNode): string[] {
  const out: string[] = [];
  for (const n of namesOf(indi)) {
    out.push(n.full);
    if (n.marriedName) out.push(`${n.given} ${n.marriedName}`);
    if (n.nickname) out.push(n.nickname);
  }
  return [...new Set(out)];
}
