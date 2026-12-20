/**
 * Nicht verbundene Gruppen (PLAN-ERWEITERUNGEN 16a): Personen und Familien
 * ohne Verbindung zum Hauptteil des Stammbaums – typisch nach einem Import
 * oder wenn eine Verknüpfung verloren ging.
 *
 * Verbindungen sind Partner- und Kindverweise in beide Richtungen (HUSB,
 * WIFE, CHIL an der Familie; FAMS, FAMC an der Person) und Beziehungen wie
 * Pate oder Zeuge (ASSO) – wer nur als Patin eingetragen ist, gehört bewusst
 * dazu. Einseitige Verweise zählen als Verbindung; sie meldet die
 * Integritätsprüfung gesondert.
 */

import { childrenOf, decodeValue } from "./parser";
import type { GedcomModel } from "./model";

export interface DisconnectedGroup {
  /** Stabiler Schlüssel (für „bewusst getrennt“): kleinste Xref der Gruppe. */
  key: string;
  /** Personen in Dateireihenfolge. */
  persons: string[];
  /** Familien in Dateireihenfolge. */
  families: string[];
}

export interface GroupsResult {
  /** Zahl der Personen im Hauptteil. */
  mainSize: number;
  /** Erste Person des Hauptteils (zum Anzeigen). */
  mainXref: string | null;
  /** Übrige Gruppen, die größte zuerst (bei Gleichstand in Dateireihenfolge). */
  groups: DisconnectedGroup[];
}

/** Schlüssel einer Gruppe für die Liste „geprüft“ der Baum-Einstellungen. */
export function groupIssueKey(group: DisconnectedGroup): string {
  return `disconnected|${group.key}`;
}

/**
 * Teilt den Stammbaum in zusammenhängende Gruppen. Hauptteil ist die Gruppe
 * mit `mainXref` (z. B. der Hauptperson), sonst die mit den meisten Personen.
 * Familien ohne vorhandene Mitglieder bleiben außen vor (das meldet die
 * Integritätsprüfung als leere Familie).
 */
export function findDisconnectedGroups(model: GedcomModel, mainXref?: string | null): GroupsResult {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    // Pfad verkürzen
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c)!;
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const ref = (n: { value?: string }) => (n.value === undefined ? "" : decodeValue(n.value));

  for (const x of model.individuals.keys()) parent.set(x, x);
  const memberFamilies: string[] = [];
  for (const [fx, fam] of model.families) {
    const members = ["HUSB", "WIFE", "CHIL"].flatMap((t) => childrenOf(fam, t).map(ref)).filter((x) => model.individuals.has(x));
    if (members.length === 0) continue;
    parent.set(fx, fx);
    memberFamilies.push(fx);
    for (const m of members) union(fx, m);
  }
  for (const [px, indi] of model.individuals) {
    for (const t of ["FAMS", "FAMC"]) {
      for (const fx of childrenOf(indi, t).map(ref)) if (parent.has(fx) && model.families.has(fx)) union(px, fx);
    }
    for (const ox of childrenOf(indi, "ASSO").map(ref)) if (model.individuals.has(ox)) union(px, ox);
  }

  // Gruppen in Dateireihenfolge sammeln
  const byRoot = new Map<string, DisconnectedGroup>();
  const group = (x: string) => {
    const root = find(x);
    let g = byRoot.get(root);
    if (!g) byRoot.set(root, (g = { key: "", persons: [], families: [] }));
    return g;
  };
  for (const r of model.file.records) {
    if (!r.xref) continue;
    if (r.tag === "INDI" && model.individuals.get(r.xref) === r) group(r.xref).persons.push(r.xref);
    else if (r.tag === "FAM" && parent.has(r.xref) && model.families.get(r.xref) === r) group(r.xref).families.push(r.xref);
  }
  const all = [...byRoot.values()].filter((g) => g.persons.length > 0);
  for (const g of all) g.key = [...g.persons].sort((a, b) => a.localeCompare(b, "en", { numeric: true }))[0];
  if (all.length === 0) return { mainSize: 0, mainXref: null, groups: [] };

  let main = mainXref && model.individuals.has(mainXref) ? byRoot.get(find(mainXref)) : undefined;
  if (!main) main = all.reduce((best, g) => (g.persons.length > best.persons.length ? g : best), all[0]);
  const groups = all.filter((g) => g !== main).sort((a, b) => b.persons.length - a.persons.length);
  return { mainSize: main.persons.length, mainXref: main.persons[0] ?? null, groups };
}
