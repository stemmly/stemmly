/**
 * Beziehungen zwischen Personen außerhalb der Familie: Paten, Trauzeugen,
 * Vormund … (`1 ASSO @I2@` / `2 RELA Taufpate`). Nach GEDCOM 5.5.1 gibt
 * RELA an, was die *verwiesene* Person für die Person ist, an der ASSO
 * steht: `ASSO @I4@ RELA Taufpate` an Peter heißt „Jakob ist Taufpate von
 * Peter“. Die Verwandtschaftsberechnung beachtet ASSO nicht.
 */

import { localized } from "./i18n";
import { childValue, decodeValue, type GedcomNode } from "./parser";
import { eventLabels, type GedcomModel } from "./model";
import { encodeValue, insertChild, makeNode, removeChild, setChildValue } from "./edit";

export interface AssociationInfo {
  /** Der ASSO-Knoten. */
  node: GedcomNode;
  /** Person, an der ASSO steht. */
  owner: GedcomNode;
  /** Verwiesene Person (undefined = Verweis ins Leere). */
  target?: GedcomNode;
  targetXref: string;
  /** Rolle der verwiesenen Person, z. B. „Taufpate“. */
  rela?: string;
  /** Ereignis, an dem die Beziehung steht (z. B. „Taufe“), falls nicht an der Person. */
  context?: string;
}

/** Vorschläge für die Rolle (freie Eingabe bleibt möglich). */
export const ASSOCIATION_ROLES_DE = [
  "Taufpate", "Taufpatin", "Firmpate", "Firmpatin", "Trauzeuge", "Trauzeugin",
  "Zeuge", "Zeugin", "Vormund", "Hebamme", "Pfarrer", "Freund", "Freundin",
  "Nachbar", "Nachbarin", "Dienstherr", "Lehrherr",
];

export const ASSOCIATION_ROLES_EN = [
  "Godfather", "Godmother", "Confirmation sponsor", "Best man", "Maid of honor",
  "Witness", "Guardian", "Midwife", "Minister", "Friend", "Neighbor", "Employer", "Master (apprenticeship)",
];

/** Rollenvorschläge in der aktuellen Sprache (gespeichert wird, was eingegeben wurde). */
export function associationRoles(): string[] {
  return localized({ de: ASSOCIATION_ROLES_DE, en: ASSOCIATION_ROLES_EN });
}

function collect(model: GedcomModel, owner: GedcomNode, node: GedcomNode, context: string | undefined, out: AssociationInfo[]): void {
  for (const c of node.children) {
    if (c.tag === "ASSO" && c.value) {
      const targetXref = decodeValue(c.value);
      out.push({ node: c, owner, target: model.individuals.get(targetXref), targetXref, rela: childValue(c, "RELA"), context });
    } else if (node === owner && c.children.length) {
      // ASSO an Ereignissen (z. B. Paten direkt an der Taufe)
      collect(model, owner, c, eventLabels()[c.tag] ?? c.tag, out);
    }
  }
}

/** Beziehungen, die an dieser Person erfasst sind. */
export function associationsOf(model: GedcomModel, indi: GedcomNode): AssociationInfo[] {
  const out: AssociationInfo[] = [];
  collect(model, indi, indi, undefined, out);
  return out;
}

/** Beziehungen anderer Personen, die auf diese Person verweisen („ist Taufpate von …“). */
export function associationsTo(model: GedcomModel, xref: string): AssociationInfo[] {
  const out: AssociationInfo[] = [];
  for (const other of model.individuals.values()) {
    if (other.xref === xref) continue;
    for (const a of associationsOf(model, other)) if (a.targetXref === xref) out.push(a);
  }
  return out;
}

/** Beschriftung aus Sicht der Person mit ASSO: „Taufpate“. */
export function associationLabel(a: AssociationInfo): string {
  return a.rela?.trim() || localized({ de: "Bezugsperson", en: "Associated person" });
}

/** Beschriftung aus Sicht der verwiesenen Person: „Taufpate von“. */
export function inverseAssociationLabel(a: AssociationInfo): string {
  const r = a.rela?.trim() || localized({ de: "Bezugsperson", en: "Associated person" });
  return localized({ de: `${r} von`, en: `${r} of` });
}

export function addAssociation(indi: GedcomNode, targetXref: string, rela: string): GedcomNode {
  const node = makeNode(indi.level + 1, "ASSO", targetXref);
  insertChild(indi, node);
  setAssociationRela(node, rela);
  return node;
}

export function setAssociationRela(node: GedcomNode, rela: string): void {
  const r = rela.trim();
  setChildValue(node, "RELA", r ? encodeValue(r) : undefined);
}

/** Entfernt eine Beziehung (auch eine an einem Ereignis). */
export function removeAssociation(owner: GedcomNode, node: GedcomNode): void {
  const parent = owner.children.includes(node) ? owner : owner.children.find((c) => c.children.includes(node));
  if (parent) removeChild(parent, node);
}
