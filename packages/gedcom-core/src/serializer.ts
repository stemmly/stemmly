import type { GedcomFile, GedcomNode } from "./parser";

function lineText(node: GedcomNode): string {
  return (
    String(node.level) +
    (node.xref ? " " + node.xref : "") +
    " " +
    node.tag +
    (node.value !== undefined ? " " + node.value : "")
  );
}

function writeNode(node: GedcomNode, out: string[]): void {
  out.push(lineText(node), node.trail ?? "", node.eol);
  for (const c of node.children) writeNode(c, out);
}

/** Serialisiert den Baum zurück zu GEDCOM-Text (byte-identisch zur Quelle, solange unverändert). */
export function serializeGedcom(file: GedcomFile): string {
  const out: string[] = [];
  if (file.hasBom) out.push("﻿");
  for (const r of file.records) writeNode(r, out);
  return out.join("");
}
