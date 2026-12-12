import { decodeValue, nodeText, type GedcomNode } from "./parser";

/**
 * Vollständiger Text eines Knotens inkl. CONC/CONT-Fortsetzungszeilen.
 * CONC hängt nahtlos an (auch mitten im Wort), CONT beginnt eine neue Zeile.
 */
export function fullText(node: GedcomNode): string {
  let text = nodeText(node);
  for (const c of node.children) {
    if (c.tag === "CONC") text += nodeText(c);
    else if (c.tag === "CONT") text += "\n" + nodeText(c);
  }
  return decodeValue(text);
}
