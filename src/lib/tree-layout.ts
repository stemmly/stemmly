/**
 * "Sanduhr"-Layout für den interaktiven Stammbaum: Vorfahren der Fokusperson
 * nach oben, Nachkommen (mit Partnern) nach unten. Reine Berechnung —
 * gerendert wird in TreeView.svelte.
 */

import type { GedcomNode } from "@stemmly/gedcom-core";
import { childValue } from "@stemmly/gedcom-core";
import type { GedcomModel } from "@stemmly/gedcom-core";

export const CARD_W = 190;
export const CARD_H = 60;
const H_GAP = 28;
const V_GAP = 64;
const ROW = CARD_H + V_GAP;

export interface TreeCard {
  x: number; // linke obere Ecke
  y: number;
  person: GedcomNode;
  isFocus: boolean;
  /** Es gäbe weitere Generationen über/unter dem Tiefenlimit. */
  moreUp?: boolean;
  moreDown?: boolean;
  /** Anzahl Elternfamilien, falls mehr als eine (leiblich, adoptiert …). */
  parentFamilies?: number;
}

export interface TreeLink {
  path: string;
}

export interface TreeLayout {
  cards: TreeCard[];
  links: TreeLink[];
}

function elbow(x1: number, y1: number, x2: number, y2: number): string {
  const midY = (y1 + y2) / 2;
  return `M ${x1} ${y1} V ${midY} H ${x2} V ${y2}`;
}

/**
 * Teilbaum-Block mit fester Breite. `place(left)` platziert ihn absolut;
 * `rootOffset` ist das x-Zentrum der Wurzelkarte relativ zur linken Kante.
 */
interface Block {
  width: number;
  rootOffset: number;
  place(left: number): void;
}

export function layoutTree(
  model: GedcomModel,
  focus: GedcomNode,
  maxUp: number,
  maxDown: number,
  /** Gewählte Elternfamilie je Person (Umschalter); sonst die bevorzugte. */
  choice: Record<string, string> = {},
): TreeLayout {
  const cards: TreeCard[] = [];
  const links: TreeLink[] = [];

  function addCard(person: GedcomNode, cx: number, gen: number, extra?: Partial<TreeCard>) {
    const parentFamilies = model.parentFamiliesOf(person).length;
    cards.push({
      x: cx - CARD_W / 2,
      y: gen * ROW - CARD_H / 2,
      person,
      isFocus: false,
      ...(parentFamilies > 1 ? { parentFamilies } : {}),
      ...extra,
    });
  }

  // --- Vorfahren: klassischer Pedigree-Baum über der Person ---
  // gen ist 0 für die Fokusperson (deren Karte zeichnet der Nachkommen-Block).
  function ancestorBlock(person: GedcomNode, gen: number): Block {
    const parents = model.parentsOf(person, "preferred", choice[person.xref!]);
    const stop = gen <= -maxUp || parents.length === 0;

    if (stop) {
      return {
        width: CARD_W,
        rootOffset: CARD_W / 2,
        place(left) {
          if (gen !== 0) addCard(person, left + CARD_W / 2, gen, { moreUp: parents.length > 0 });
        },
      };
    }

    const subBlocks = parents.map((p) => ancestorBlock(p, gen - 1));
    const parentsWidth =
      subBlocks.reduce((s, b) => s + b.width, 0) + H_GAP * (subBlocks.length - 1);
    const width = Math.max(CARD_W, parentsWidth);

    return {
      width,
      rootOffset: width / 2,
      place(left) {
        const cx = left + width / 2;
        if (gen !== 0) addCard(person, cx, gen);
        let x = left + (width - parentsWidth) / 2;
        for (const b of subBlocks) {
          const subCx = x + b.rootOffset;
          b.place(x);
          links.push({
            path: elbow(subCx, (gen - 1) * ROW + CARD_H / 2, cx, gen * ROW - CARD_H / 2),
          });
          x += b.width + H_GAP;
        }
      },
    };
  }

  // --- Nachkommen: Person + Partner nebeneinander, Kinder darunter ---
  function descendantBlock(person: GedcomNode, gen: number, isFocus: boolean): Block {
    const families = model.familiesAsSpouse(person);
    const spouses = families.map((f) => model.spouseIn(f, person));
    const spouseCount = spouses.filter(Boolean).length;
    const unitWidth = CARD_W * (1 + spouseCount) + H_GAP * spouseCount;

    const childBlocks: { block: Block; famIndex: number }[] = [];
    if (gen < maxDown) {
      families.forEach((f, i) => {
        for (const c of model.childrenIn(f)) {
          childBlocks.push({ block: descendantBlock(c, gen + 1, false), famIndex: i });
        }
      });
    }
    const moreDown = gen >= maxDown && model.childrenOfPerson(person).length > 0;

    const childrenWidth =
      childBlocks.reduce((s, c) => s + c.block.width, 0) + H_GAP * (childBlocks.length - 1);
    const width = Math.max(unitWidth, childrenWidth);
    const unitLeft = (width - unitWidth) / 2;

    return {
      width,
      rootOffset: unitLeft + CARD_W / 2,
      place(left) {
        const personCx = left + unitLeft + CARD_W / 2;
        addCard(person, personCx, gen, { isFocus, moreDown });

        // Verbindungspunkt je Familie: Mitte zwischen Person und jeweiligem Partner
        const coupleMidX: number[] = [];
        let placed = 0;
        spouses.forEach((s) => {
          if (!s) {
            coupleMidX.push(personCx);
            return;
          }
          placed += 1;
          const spouseCx = left + unitLeft + placed * (CARD_W + H_GAP) + CARD_W / 2;
          addCard(s, spouseCx, gen);
          const y = gen * ROW;
          links.push({
            path: `M ${personCx + CARD_W / 2} ${y} H ${spouseCx - CARD_W / 2}`,
          });
          coupleMidX.push((personCx + spouseCx) / 2);
        });
        if (coupleMidX.length === 0) coupleMidX.push(personCx);

        let x = left + (width - childrenWidth) / 2;
        for (const { block, famIndex } of childBlocks) {
          const subCx = x + block.rootOffset;
          block.place(x);
          const fromX = coupleMidX[Math.min(famIndex, coupleMidX.length - 1)];
          links.push({
            path: elbow(fromX, gen * ROW + CARD_H / 2, subCx, (gen + 1) * ROW - CARD_H / 2),
          });
          x += block.width + H_GAP;
        }
      },
    };
  }

  // Nachkommen-Block platzieren, dann Vorfahren auf die Fokuskarte ausrichten.
  const desc = descendantBlock(focus, 0, true);
  desc.place(-desc.rootOffset); // Fokuskarten-Zentrum bei x = 0
  const anc = ancestorBlock(focus, 0);
  anc.place(-anc.rootOffset);

  return { cards, links };
}

/** Vorfahren als d3-hierarchy-taugliche Struktur (für Ahnentafel/Fächer). */
export interface AncestorTreeNode {
  person?: GedcomNode;
  children?: AncestorTreeNode[];
  /** Person hat mehrere Elternfamilien (Umschalter anbieten). */
  multiParents?: boolean;
}

export function ancestorHierarchy(
  model: GedcomModel,
  focus: GedcomNode,
  maxDepth: number,
  fillEmpty = false,
  /** Gewählte Elternfamilie je Person (Umschalter); sonst die bevorzugte. */
  choice: Record<string, string> = {},
): AncestorTreeNode {
  function build(person: GedcomNode | undefined, depth: number): AncestorTreeNode {
    const node: AncestorTreeNode = { person };
    if (person && model.parentFamiliesOf(person).length > 1) node.multiParents = true;
    if (depth >= maxDepth) return node;
    if (!person) {
      // Leere Plätze auffüllen (für gleichmäßige Fächer-Segmente)
      if (fillEmpty) node.children = [build(undefined, depth + 1), build(undefined, depth + 1)];
      return node;
    }
    const fam = model.parentFamily(person, "preferred", choice[person.xref!]);
    const father = model.individual(fam ? childValue(fam, "HUSB") : undefined);
    const mother = model.individual(fam ? childValue(fam, "WIFE") : undefined);
    if (father || mother || fillEmpty) {
      if (fillEmpty || (father && mother)) {
        node.children = [build(father, depth + 1), build(mother, depth + 1)];
      } else {
        node.children = [build(father ?? mother, depth + 1)];
      }
    }
    return node;
  }
  return build(focus, 0);
}
