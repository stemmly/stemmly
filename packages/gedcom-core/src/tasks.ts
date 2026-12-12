/**
 * Forschungsaufgaben an Personen (Plan 4.5): gewöhnliche GEDCOM-Notizen mit
 * Präfix „Aufgabe:“ (offen) bzw. „Erledigt:“ — so bleiben sie auch in anderen
 * Programmen lesbar. Normale Notizen (`notesOf`) blenden sie aus.
 * Gelesen werden die deutschen und englischen Präfixe („Task:“, „Done:“),
 * geschrieben wird in der aktuellen Sprache.
 */

import { localized } from "./i18n";
import { childrenOf, decodeValue, type GedcomNode } from "./parser";
import { fullText } from "./notes";
import { insertChild, makeNode, removeChild, setNote, encodeValue } from "./edit";
import type { GedcomModel } from "./model";
import { nameOf } from "./model";

export const TASK_RE = /^\s*(aufgabe|task|todo|to-do|erledigt|done)\s*:\s*/i;

/** Präfixe, mit denen neue oder geänderte Aufgaben geschrieben werden. */
export function taskPrefixes(): { open: string; done: string } {
  return localized({ de: { open: "Aufgabe", done: "Erledigt" }, en: { open: "Task", done: "Done" } });
}

export interface TaskInfo {
  node: GedcomNode;
  /** Person oder Familie, an der die Aufgabe steht. */
  owner: GedcomNode;
  text: string;
  done: boolean;
}

export function isTaskText(text: string): boolean {
  return TASK_RE.test(text);
}

function parseTask(owner: GedcomNode, node: GedcomNode): TaskInfo | undefined {
  if (node.value !== undefined && /^@[^@#][^@]*@$/.test(decodeValue(node.value))) return undefined;
  const text = fullText(node);
  const m = TASK_RE.exec(text);
  if (!m) return undefined;
  return { node, owner, text: text.slice(m[0].length), done: /^(erledigt|done)$/i.test(m[1]) };
}

export function tasksOf(owner: GedcomNode): TaskInfo[] {
  return childrenOf(owner, "NOTE")
    .map((n) => parseTask(owner, n))
    .filter((t): t is TaskInfo => !!t);
}

/** Alle Aufgaben im Baum; offene zuerst, dann nach Name. */
export function allTasks(model: GedcomModel): TaskInfo[] {
  const out: TaskInfo[] = [];
  for (const indi of model.individuals.values()) out.push(...tasksOf(indi));
  return out.sort((a, b) => Number(a.done) - Number(b.done) || nameOf(a.owner).full.localeCompare(nameOf(b.owner).full, "de"));
}

function writeTask(node: GedcomNode, text: string, done: boolean): void {
  const tmp: GedcomNode = { ...makeNode(node.level - 1, "TMP"), children: [] };
  setNote(tmp, `${done ? taskPrefixes().done : taskPrefixes().open}: ${text.trim()}`);
  const written = tmp.children[0];
  node.value = written.value;
  node.trail = undefined;
  node.children = [
    ...node.children.filter((c) => c.tag !== "CONT" && c.tag !== "CONC"),
    ...written.children.map((c) => ({ ...c, eol: node.eol })),
  ];
}

export function addTask(owner: GedcomNode, text: string): GedcomNode {
  const node = makeNode(owner.level + 1, "NOTE", encodeValue(`${taskPrefixes().open}: ${text.trim()}`));
  insertChild(owner, node);
  writeTask(node, text, false);
  return node;
}

export function setTaskDone(task: TaskInfo, done: boolean): void {
  writeTask(task.node, task.text, done);
}

export function setTaskText(task: TaskInfo, text: string): void {
  writeTask(task.node, text, task.done);
}

export function removeTask(task: TaskInfo): void {
  removeChild(task.owner, task.node);
}
