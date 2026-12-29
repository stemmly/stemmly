/**
 * Mutationen am GEDCOM-Baum. Alle Funktionen ändern den Zeilenbaum in-place;
 * Undo/Redo und Reaktivität regelt der Aufrufer (state.svelte.ts) über
 * Snapshots bzw. Neuaufbau des Modells.
 */

import { DEFAULT_EOL, child, childrenOf, decodeValue, type GedcomFile, type GedcomNode } from "./parser";
import { GedcomModel } from "./model";
import { parseNameNode } from "./names";
import { dropHomeReference } from "./home";

export function makeNode(
  level: number,
  tag: string,
  value?: string,
  xref?: string,
): GedcomNode {
  return { level, tag, value, xref, eol: DEFAULT_EOL, children: [] };
}

/** Kodiert "@" als "@@" für GEDCOM-Werte. */
export function encodeValue(value: string): string {
  return value.replace(/@/g, "@@");
}

/** Nächste freie Datensatz-ID, z. B. "@I500849@". */
export function nextXref(model: GedcomModel, prefix: "I" | "F"): string {
  let max = 0;
  for (const r of model.file.records) {
    const m = r.xref && new RegExp(`^@${prefix}(\\d+)@$`).exec(r.xref);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `@${prefix}${max + 1}@`;
}

/**
 * Setzt den Wert des ersten Kinds mit `tag` (legt es bei Bedarf an).
 * `value === undefined` entfernt das Kind samt Unterbaum.
 */
export function setChildValue(
  parent: GedcomNode,
  tag: string,
  value: string | undefined,
): void {
  const existing = child(parent, tag);
  if (value === undefined) {
    if (existing) removeChild(parent, existing);
    return;
  }
  if (existing) {
    existing.value = value;
    existing.trail = undefined;
  } else {
    insertChild(parent, makeNode(parent.level + 1, tag, value));
  }
}

/**
 * Gibt einem neu erzeugten Knoten (samt Unterbaum) das Zeilenende seiner
 * Umgebung, damit eine LF-Datei nicht stellenweise CRLF bekommt.
 */
export function adoptEol(node: GedcomNode, eol: string): void {
  if (node.eol === eol) return;
  node.eol = eol;
  for (const c of node.children) adoptEol(c, eol);
}

/** Hängt ein Kind hinter dem letzten Kind mit gleichem Tag ein, sonst ans Ende. */
export function insertChild(parent: GedcomNode, node: GedcomNode): void {
  if (node.eol === DEFAULT_EOL && parent.eol !== DEFAULT_EOL && parent.eol) adoptEol(node, parent.eol);
  const lastSame = parent.children.map((c) => c.tag).lastIndexOf(node.tag);
  if (lastSame >= 0) parent.children.splice(lastSame + 1, 0, node);
  else parent.children.push(node);
}

export function removeChild(parent: GedcomNode, node: GedcomNode): void {
  const i = parent.children.indexOf(node);
  if (i >= 0) parent.children.splice(i, 1);
}

/** Entfernt ein Kind mit Tag + Wert (z. B. einen Xref-Verweis). */
export function removeChildByValue(parent: GedcomNode, tag: string, value: string): void {
  const node = parent.children.find((c) => c.tag === tag && c.value === value);
  if (node) removeChild(parent, node);
}

// --- Datensätze anlegen/entfernen ---

/** Fügt einen Ebene-0-Datensatz vor dem TRLR ein. */
export function insertRecord(file: GedcomFile, record: GedcomNode): void {
  const neighbour = file.records.find((r) => r.tag === "HEAD") ?? file.records[0];
  if (neighbour?.eol && record.eol === DEFAULT_EOL) adoptEol(record, neighbour.eol);
  const trlr = file.records.findIndex((r) => r.tag === "TRLR");
  file.records.splice(trlr >= 0 ? trlr : file.records.length, 0, record);
}

export function removeRecord(file: GedcomFile, record: GedcomNode): void {
  const i = file.records.indexOf(record);
  if (i >= 0) file.records.splice(i, 1);
}

export interface NewPerson {
  given: string;
  surname: string;
  sex?: "M" | "F" | "U";
}

export function createIndividual(model: GedcomModel, p: NewPerson): GedcomNode {
  const indi = makeNode(0, "INDI", undefined, nextXref(model, "I"));
  setName(indi, p.given, p.surname);
  if (p.sex) setChildValue(indi, "SEX", p.sex);
  insertRecord(model.file, indi);
  model.individuals.set(indi.xref!, indi);
  return indi;
}

export function createFamily(model: GedcomModel): GedcomNode {
  const fam = makeNode(0, "FAM", undefined, nextXref(model, "F"));
  insertRecord(model.file, fam);
  model.families.set(fam.xref!, fam);
  return fam;
}

// --- Personenfakten ---

/** Vor- und Nachname des Hauptnamens setzen (legt `NAME` bei Bedarf an). */
export function setName(indi: GedcomNode, given: string, surname: string): void {
  let nameNode = child(indi, "NAME");
  if (!nameNode) {
    nameNode = makeNode(indi.level + 1, "NAME", "");
    // Hauptname steht vorn (nach evtl. vorhandenen Kennungen wie _UID)
    indi.children.splice(0, 0, nameNode);
    if (indi.eol && indi.eol !== DEFAULT_EOL) adoptEol(nameNode, indi.eol);
  }
  setNameFields(nameNode, { given, surname });
}

/** Felder eines Namens; leerer Text entfernt die Angabe. */
export interface NameFields {
  given: string;
  surname: string;
  prefix: string;
  surnamePrefix: string;
  suffix: string;
  nickname: string;
  callName: string;
  type: string;
}

/**
 * Ändert einzelne Felder eines `NAME`-Knotens und baut den Zeilenwert neu
 * auf („Dr. Friedrich /von Brenner/ jr.“). `_MARNM` und andere
 * Herstellerangaben bleiben unverändert.
 */
export function setNameFields(nameNode: GedcomNode, fields: Partial<NameFields>): void {
  const cur = parseNameNode(nameNode);
  const f: NameFields = {
    given: cur.given,
    surname: cur.surname,
    prefix: cur.prefix ?? "",
    surnamePrefix: cur.surnamePrefix ?? "",
    suffix: cur.suffix ?? "",
    nickname: cur.nickname ?? "",
    callName: cur.callName ?? "",
    type: cur.type ?? "",
    ...fields,
  };
  for (const k of Object.keys(f) as (keyof NameFields)[]) f[k] = f[k].trim().replace(/\s+/g, " ");
  // Rufname muss einer der Vornamen sein
  if (f.callName && !f.given.split(/[\s-]+/).some((w) => w.toLowerCase() === f.callName.toLowerCase())) f.callName = "";

  const givenPart = [f.prefix, f.given].filter(Boolean).join(" ");
  const surnamePart = [f.surnamePrefix, f.surname].filter(Boolean).join(" ");
  const value = [givenPart, `/${surnamePart}/`, f.suffix].filter(Boolean).join(" ");
  nameNode.value = encodeValue(value);
  nameNode.trail = undefined;
  // Neue Unterfelder in der üblichen Reihenfolge einfügen (vor später folgende)
  const ORDER = ["NPFX", "GIVN", "SPFX", "SURN", "NSFX", "NICK", "_RUFNAME", "TYPE"];
  const set = (tag: string, v: string) => {
    if (!v || child(nameNode, tag)) {
      setChildValue(nameNode, tag, v ? encodeValue(v) : undefined);
      return;
    }
    const rank = ORDER.indexOf(tag);
    const before = nameNode.children.findIndex((c) => ORDER.indexOf(c.tag) > rank);
    const node = makeNode(nameNode.level + 1, tag, encodeValue(v));
    if (nameNode.eol && nameNode.eol !== DEFAULT_EOL) adoptEol(node, nameNode.eol);
    if (before >= 0) nameNode.children.splice(before, 0, node);
    else insertChild(nameNode, node);
  };
  set("NPFX", f.prefix);
  set("GIVN", f.given);
  set("SPFX", f.surnamePrefix);
  set("SURN", f.surname);
  set("NSFX", f.suffix);
  set("NICK", f.nickname);
  set("_RUFNAME", f.callName);
  set("TYPE", f.type);
}

/** Weiteren Namen anlegen (hinter den vorhandenen). */
export function addName(indi: GedcomNode, fields: Partial<NameFields>): GedcomNode {
  const node = makeNode(indi.level + 1, "NAME", "");
  if (indi.children.some((c) => c.tag === "NAME")) insertChild(indi, node);
  else indi.children.splice(0, 0, node);
  if (indi.eol && indi.eol !== DEFAULT_EOL) adoptEol(node, indi.eol);
  setNameFields(node, fields);
  return node;
}

/** Namen entfernen; der letzte verbleibende Name kann nicht entfernt werden. */
export function removeName(indi: GedcomNode, nameNode: GedcomNode): boolean {
  if (childrenOf(indi, "NAME").length <= 1) return false;
  removeChild(indi, nameNode);
  return true;
}

/** Macht einen Namen zum Hauptnamen (verschiebt ihn vor den bisherigen). */
export function makePrimaryName(indi: GedcomNode, nameNode: GedcomNode): void {
  const first = child(indi, "NAME");
  if (!first || first === nameNode) return;
  removeChild(indi, nameNode);
  indi.children.splice(indi.children.indexOf(first), 0, nameNode);
}

export function setSex(indi: GedcomNode, sex: "M" | "F" | "U" | undefined): void {
  setChildValue(indi, "SEX", sex);
}

export function addEvent(parent: GedcomNode, tag: string): GedcomNode {
  const ev = makeNode(parent.level + 1, tag);
  insertChild(parent, ev);
  return ev;
}

export interface EventFields {
  /** GEDCOM-Datumswert, z. B. "10 JUL 1979" oder "ABT 1918"; leer = entfernen. */
  date?: string;
  place?: string;
  /** Wert hinter dem Tag selbst (Beruf, Ereignis-Beschreibung …); leer = entfernen. */
  detail?: string;
}

export function setEventFields(ev: GedcomNode, fields: EventFields): void {
  if (fields.detail !== undefined && ev.tag === "EVEN") {
    // Art eines allgemeinen Ereignisses steht in TYPE (GEDCOM 5.5.1)
    const d = fields.detail.trim();
    setChildValue(ev, "TYPE", d ? encodeValue(d) : undefined);
  } else if (fields.detail !== undefined) {
    const d = fields.detail.trim();
    // DEAT/BIRT u. ä. tragen oft "Y" als Wert — nicht überschreiben, wenn leer bleibt
    if (d) {
      ev.value = encodeValue(d);
      ev.trail = undefined;
    } else if (ev.value !== "Y") {
      ev.value = undefined;
      ev.trail = undefined;
    }
  }
  // Nur explizit übergebene Felder anfassen — leerer String entfernt das Feld.
  if (fields.date !== undefined) {
    setChildValue(ev, "DATE", fields.date.trim() ? fields.date.trim() : undefined);
  }
  if (fields.place !== undefined) {
    setChildValue(ev, "PLAC", fields.place.trim() ? encodeValue(fields.place.trim()) : undefined);
  }
}

/**
 * Notizen mit besonderer Bedeutung, erkennbar am Anfang des Texts: Aufgaben
 * („Aufgabe: …“, siehe tasks.ts) und Geschichten („Geschichte: …“, siehe
 * stories.ts). Sie bleiben in anderen Programmen als Notiz lesbar, zählen
 * hier aber nicht zu den gewöhnlichen Notizen.
 */
export const SPECIAL_NOTE_RE = /^\s*(aufgabe|task|todo|to-do|erledigt|done|geschichte|story)\s*:/i;

/** Schreibt den (ggf. mehrzeiligen) Text eines Knotens neu; Zeilenumbrüche werden zu CONT. */
export function setNodeText(node: GedcomNode, text: string): void {
  const lines = encodeValue(text).split("\n");
  node.value = lines[0];
  node.trail = undefined;
  node.children = node.children.filter((c) => c.tag !== "CONT" && c.tag !== "CONC");
  const continuation = lines.slice(1).map((line) => ({ ...makeNode(node.level + 1, "CONT", line), eol: node.eol }));
  // Fortsetzungszeilen stehen direkt hinter der Zeile selbst, vor anderen Unterangaben
  node.children.unshift(...continuation);
}

/**
 * Setzt die erste Notiz einer Person (legt sie an / entfernt sie bei leerem
 * Text). Mehrzeiliger Text wird über CONT-Zeilen abgebildet.
 */
export function setNote(parent: GedcomNode, text: string): void {
  // Erste gewöhnliche Notiz (Aufgaben und Geschichten haben eigene Funktionen)
  const existing = childrenOf(parent, "NOTE").find((n) => !SPECIAL_NOTE_RE.test(n.value ?? ""));
  if (!text.trim()) {
    if (existing) removeChild(parent, existing);
    return;
  }
  const note = existing ?? makeNode(parent.level + 1, "NOTE");
  if (!existing) insertChild(parent, note);
  setNodeText(note, text);
}

// --- Medien ---

export interface NewMedia {
  /** FILE-Wert: relativer Pfad (medien/foto.jpg) oder URL. */
  file: string;
  /** Dateityp, z. B. "jpg". */
  form?: string;
  title?: string;
  /** Als Hauptfoto markieren (_PRIM Y, MyHeritage-Konvention). */
  primary?: boolean;
}

export function addMediaObject(parent: GedcomNode, m: NewMedia): GedcomNode {
  const obje = makeNode(parent.level + 1, "OBJE");
  if (m.form) obje.children.push(makeNode(obje.level + 1, "FORM", m.form));
  obje.children.push(makeNode(obje.level + 1, "FILE", encodeValue(m.file)));
  if (m.title) obje.children.push(makeNode(obje.level + 1, "TITL", encodeValue(m.title)));
  if (m.primary) obje.children.push(makeNode(obje.level + 1, "_PRIM", "Y"));
  insertChild(parent, obje);
  return obje;
}

/** Markiert genau dieses OBJE als Hauptfoto (_PRIM Y), alle anderen nicht. */
export function setPrimaryMedia(parent: GedcomNode, obje: GedcomNode): void {
  for (const o of childrenOf(parent, "OBJE")) {
    setChildValue(o, "_PRIM", o === obje ? "Y" : undefined);
  }
}

// --- Beziehungen (FAMC/FAMS/CHIL/HUSB/WIFE konsistent halten) ---

/**
 * Verknüpft ein Kind mit einer Familie (CHIL und FAMC). Weitere
 * Elternfamilien bleiben erhalten; `pedi` setzt die Art der Beziehung
 * (adopted, foster …; leer = unverändert).
 */
export function linkChild(fam: GedcomNode, childIndi: GedcomNode, pedi?: string): void {
  if (!childrenOf(fam, "CHIL").some((c) => c.value === childIndi.xref)) {
    insertChild(fam, makeNode(1, "CHIL", childIndi.xref));
  }
  if (!childrenOf(childIndi, "FAMC").some((c) => c.value === fam.xref)) {
    insertChild(childIndi, makeNode(childIndi.level + 1, "FAMC", fam.xref));
  }
  if (pedi) setPedigree(childIndi, fam.xref!, pedi);
}

/** Löst ein Kind aus einer Familie (CHIL und der passende FAMC samt PEDI). */
export function unlinkChild(fam: GedcomNode, childIndi: GedcomNode): void {
  removeChildByValue(fam, "CHIL", childIndi.xref!);
  childIndi.children = childIndi.children.filter((c) => !(c.tag === "FAMC" && c.value === fam.xref));
}

/** Art der Eltern-Kind-Beziehung setzen („birth“, „adopted“, „foster“, „sealing“; leer = entfernen). */
export function setPedigree(childIndi: GedcomNode, famXref: string, pedi: string): void {
  const famc = childrenOf(childIndi, "FAMC").find((c) => c.value === famXref);
  if (!famc) return;
  setChildValue(famc, "PEDI", pedi.trim() ? pedi.trim() : undefined);
}

/** Markiert eine Elternfamilie als bevorzugt (`_PRIMARY Y`), alle anderen nicht. */
export function setPreferredParentFamily(childIndi: GedcomNode, famXref: string): void {
  for (const famc of childrenOf(childIndi, "FAMC")) {
    setChildValue(famc, "_PRIMARY", famc.value === famXref ? "Y" : undefined);
  }
}

/**
 * ADOP-Ereignis mit Verweis auf die Adoptivfamilie (`2 FAMC @F@`) und wer
 * adoptiert hat (`3 ADOP HUSB|WIFE|BOTH`); `famXref` leer entfernt beides.
 */
export function setAdoptionFamily(ev: GedcomNode, famXref: string | undefined, by: "HUSB" | "WIFE" | "BOTH" = "BOTH"): void {
  if (!famXref) {
    setChildValue(ev, "FAMC", undefined);
    return;
  }
  setChildValue(ev, "FAMC", famXref);
  setChildValue(child(ev, "FAMC")!, "ADOP", by);
}

export function linkSpouse(fam: GedcomNode, indi: GedcomNode, role: "HUSB" | "WIFE"): void {
  setChildValue(fam, role, indi.xref);
  if (!childrenOf(indi, "FAMS").some((f) => f.value === fam.xref)) {
    insertChild(indi, makeNode(1, "FAMS", fam.xref));
  }
}

export function unlinkSpouse(fam: GedcomNode, indi: GedcomNode): void {
  for (const role of ["HUSB", "WIFE"] as const) {
    if (child(fam, role)?.value === indi.xref) setChildValue(fam, role, undefined);
  }
  removeChildByValue(indi, "FAMS", fam.xref!);
}

/** Entfernt eine Familie, wenn sie keine Mitglieder mehr referenziert. */
export function removeFamilyIfEmpty(model: GedcomModel, fam: GedcomNode): void {
  const hasMembers =
    child(fam, "HUSB") !== undefined ||
    child(fam, "WIFE") !== undefined ||
    childrenOf(fam, "CHIL").length > 0;
  if (!hasMembers) {
    removeRecord(model.file, fam);
    model.families.delete(fam.xref!);
  }
}

/** Mitglieder und Verwaltungsangaben einer Familie: sagen für sich genommen nichts über sie aus. */
const FAMILY_BASE_TAGS = new Set(["HUSB", "WIFE", "CHIL", "RIN", "REFN", "UID", "_UID", "_UPD", "CHAN"]);

/** Angaben, die mit der Familie verloren gingen: Ereignisse, Notizen, Quellen, Medien … */
export function familyDetails(fam: GedcomNode): GedcomNode[] {
  return fam.children.filter((c) => !FAMILY_BASE_TAGS.has(c.tag));
}

/**
 * Entfernt einen Datensatz (Familie, Quelle, Notiz …) samt aller Verweise auf
 * ihn. Personen löscht `deleteIndividual`.
 */
export function deleteRecordAndRefs(model: GedcomModel, record: GedcomNode): void {
  const x = record.xref!;
  const strip = (node: GedcomNode) => {
    for (const c of [...node.children]) {
      if (c.value !== undefined && decodeValue(c.value) === x) removeChild(node, c);
      else strip(c);
    }
  };
  for (const r of model.file.records) if (r !== record) strip(r);
  removeRecord(model.file, record);
  model.families.delete(x);
  model.sources.delete(x);
}

/** Löscht eine Person und alle Verweise auf sie. */
export function deleteIndividual(model: GedcomModel, indi: GedcomNode): void {
  for (const fam of model.file.records.filter((r) => r.tag === "FAM")) {
    unlinkChild(fam, indi);
    unlinkSpouse(fam, indi);
    removeFamilyIfEmpty(model, fam);
  }
  // Beziehungen anderer Personen (Paten, Zeugen …) auf die gelöschte Person
  const removeAsso = (node: GedcomNode) => {
    node.children = node.children.filter((c) => !(c.tag === "ASSO" && c.value === indi.xref));
    for (const c of node.children) removeAsso(c);
  };
  for (const other of model.individuals.values()) if (other !== indi) removeAsso(other);
  dropHomeReference(model.file, indi.xref!);
  removeRecord(model.file, indi);
  model.individuals.delete(indi.xref!);
}

// --- Validierung ---

/** Prüft auf baumelnde Verweise; liefert Warnungstexte (leer = alles ok). */
export function validate(model: GedcomModel): string[] {
  const problems: string[] = [];
  const checkRef = (where: string, tag: string, value: string | undefined, map: Map<string, GedcomNode>) => {
    if (value !== undefined && !map.has(value)) {
      problems.push(`${where}: ${tag} verweist auf fehlenden Datensatz ${value}`);
    }
  };
  for (const indi of model.individuals.values()) {
    for (const n of indi.children) {
      if (n.tag === "FAMC" || n.tag === "FAMS") checkRef(indi.xref!, n.tag, n.value, model.families);
    }
  }
  for (const fam of model.families.values()) {
    for (const n of fam.children) {
      if (n.tag === "HUSB" || n.tag === "WIFE" || n.tag === "CHIL") {
        checkRef(fam.xref!, n.tag, n.value, model.individuals);
      }
    }
  }
  return problems;
}
