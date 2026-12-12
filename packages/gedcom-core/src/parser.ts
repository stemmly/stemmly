/**
 * Verlustfreier GEDCOM-Parser.
 *
 * Die Datei wird in einen generischen Zeilenbaum gelesen, der alle Tags
 * (auch unbekannte Hersteller-Tags wie _UID, _UPD) erhält. Der Serializer
 * kann daraus die Originaldatei byte-identisch reproduzieren.
 */

import { localized } from "./i18n";

export interface GedcomNode {
  level: number;
  /** Datensatz-ID inkl. @-Zeichen, z. B. "@I500001@" (nur auf Ebene 0). */
  xref?: string;
  tag: string;
  /**
   * Wert hinter dem Tag, verbatim inkl. abschließender Leerzeichen.
   * `undefined` = kein Leerzeichen nach dem Tag, `""` = Leerzeichen ohne Wert.
   */
  value?: string;
  /**
   * Rohbytes physischer Folgezeilen, die keine GEDCOM-Zeilen sind
   * (eingebettete Zeilenumbrüche in Werten, z. B. in CONC-Quellentexten).
   * Beginnt mit dem Zeilenende der logischen Zeile.
   */
  trail?: string;
  /** Zeilenende hinter dieser logischen Zeile ("" = letzte Zeile der Datei). */
  eol: string;
  children: GedcomNode[];
}

export interface GedcomFile {
  /** Datensätze der Ebene 0 in Dateireihenfolge (HEAD, INDI, FAM, SOUR, …, TRLR). */
  records: GedcomNode[];
  hasBom: boolean;
}

export const DEFAULT_EOL = "\r\n";

const LINE_RE = /^(\d{1,2})(?: (@[^@\s]+@))? ([A-Z0-9_]+)( (.*))?$/;

export function parseGedcom(text: string): GedcomFile {
  const hasBom = text.startsWith("﻿");
  if (hasBom) text = text.slice(1);

  // Physische Segmente mit ihren Terminatoren: [inhalt, eol, inhalt, eol, …, inhalt]
  const parts = text.split(/(\r\n|\r|\n)/);

  const records: GedcomNode[] = [];
  const stack: GedcomNode[] = [];
  let prev: GedcomNode | undefined;

  for (let i = 0; i < parts.length; i += 2) {
    const segment = parts[i];
    const eol = i + 1 < parts.length ? parts[i + 1] : "";

    const m = LINE_RE.exec(segment);
    const level = m ? Number(m[1]) : -1;
    // Eine gültige Zeile darf höchstens eine Ebene tiefer liegen als die vorige.
    const valid = m !== null && level <= stack.length;

    if (!valid) {
      if (!prev) {
        if (segment === "" && eol === "") continue; // leere Datei
        throw new Error(
          localized({
            de: `Ungültige GEDCOM-Zeile am Dateianfang: ${JSON.stringify(segment)}`,
            en: `Invalid GEDCOM line at the start of the file: ${JSON.stringify(segment)}`,
          }),
        );
      }
      // Fortsetzung eines Werts mit eingebettetem Zeilenumbruch: verbatim anhängen.
      prev.trail = (prev.trail ?? "") + prev.eol + segment;
      prev.eol = eol;
      continue;
    }

    const node: GedcomNode = {
      level,
      xref: m![2],
      tag: m![3],
      value: m![4] !== undefined ? m![5] : undefined,
      eol,
      children: [],
    };

    stack.length = level;
    if (level === 0) {
      records.push(node);
    } else {
      stack[level - 1].children.push(node);
    }
    stack.push(node);
    prev = node;
  }

  return { records, hasBom };
}

/** Vollständiger Textinhalt einer Zeile inkl. eingebetteter Umbrüche (für Anzeige). */
export function nodeText(node: GedcomNode): string {
  return (node.value ?? "") + (node.trail ?? "");
}

/** Erstes Kind mit dem angegebenen Tag. */
export function child(node: GedcomNode, tag: string): GedcomNode | undefined {
  return node.children.find((c) => c.tag === tag);
}

/** Alle Kinder mit dem angegebenen Tag. */
export function childrenOf(node: GedcomNode, tag: string): GedcomNode[] {
  return node.children.filter((c) => c.tag === tag);
}

/** Wert des ersten Kinds mit dem Tag (GEDCOM-@@-Escape aufgelöst). */
export function childValue(node: GedcomNode, tag: string): string | undefined {
  const c = child(node, tag);
  return c?.value === undefined ? undefined : decodeValue(c.value);
}

/** Löst das GEDCOM-Escape "@@" zu "@" auf (für Anzeige). */
export function decodeValue(value: string): string {
  return value.replace(/@@/g, "@");
}
