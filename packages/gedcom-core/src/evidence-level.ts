/**
 * Belegstand (Plan 22): Womit sind Geburt/Taufe, Heirat und Tod/Bestattung
 * belegt? Der Stand ist die beste Quellenangabe der zusammengehörenden
 * Ereignisse. Gelesen wird nur – die Datei bleibt, wie sie ist.
 */

import { localized } from "./i18n";
import { child, childrenOf, childValue, decodeValue, type GedcomNode } from "./parser";
import { birthRange, hasDeathEvidence } from "./lifedates";
import { citationsOf, isForeignTree, mediaOf, type CitationInfo, type GedcomModel } from "./model";
import { qualityLabels } from "./sources";

/** Von gut nach schlecht. */
export const EVIDENCE_LEVELS = ["primary", "secondary", "questionable", "unrated", "tree", "general", "none", "missing"] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

export type EvidenceGroup = "birth" | "marriage" | "death";
const GROUP_TAGS: Record<EvidenceGroup, string[]> = {
  birth: ["BIRT", "CHR", "BAPM"],
  marriage: ["MARR"],
  death: ["DEAT", "BURI", "CREM"],
};

export interface EvidenceState {
  group: EvidenceGroup;
  level: EvidenceLevel;
  /** Mindestens eine Quellenangabe steht am Ereignis selbst. */
  cited: boolean;
  /** Ein Bild oder PDF hängt am Ereignis oder an seiner Quellenangabe. */
  media: boolean;
  /** Erstes Ereignis der Gruppe mit Datum oder Ort. */
  event?: GedcomNode;
}

const TEXT_DE = {
  levels: {
    primary: "primär",
    secondary: "sekundär",
    questionable: "fraglich",
    unrated: "ohne Bewertung",
    tree: "nur fremder Stammbaum",
    general: "nur Quelle an der Person",
    none: "ohne Quelle",
    missing: "Angabe fehlt",
  } as Record<EvidenceLevel, string>,
  generalFamily: "nur Quelle an der Familie",
  withMedia: "mit Belegbild",
  groups: { birth: "Geburt/Taufe", marriage: "Heirat", death: "Tod/Bestattung" } as Record<EvidenceGroup, string>,
  tree: { label: "fremder Stammbaum", hint: "Aus dem Online-Stammbaum einer anderen Person übernommen, kein eigener Beleg" },
};
const TEXT_EN: typeof TEXT_DE = {
  levels: {
    primary: "primary",
    secondary: "secondary",
    questionable: "questionable",
    unrated: "not rated",
    tree: "someone else’s tree only",
    general: "source for the person only",
    none: "no source",
    missing: "not recorded",
  },
  generalFamily: "source for the family only",
  withMedia: "with image",
  groups: { birth: "Birth/baptism", marriage: "Marriage", death: "Death/burial" },
  tree: { label: "someone else’s tree", hint: "Taken from another person’s online tree, not evidence in itself" },
};
const texts = () => localized({ de: TEXT_DE, en: TEXT_EN });

export const evidenceGroupLabels = (): Record<EvidenceGroup, string> => texts().groups;

/** „primär, mit Belegbild“. */
export function evidenceLabel(s: Pick<EvidenceState, "group" | "level" | "media">): string {
  const T = texts();
  const level = s.level === "general" && s.group === "marriage" ? T.generalFamily : T.levels[s.level];
  return s.media ? `${level}, ${T.withMedia}` : level;
}

/** Anzeige der Vertrauensstufe an einem Zitat; `undefined` ohne (gültige) Bewertung. */
export function citationRating(c: Pick<CitationInfo, "quality" | "foreignTree">): { key: string; label: string; hint: string } | undefined {
  if (c.foreignTree) return { key: "tree", ...texts().tree };
  const q = c.quality ? qualityLabels()[c.quality] : undefined;
  return q && { key: `q${c.quality}`, ...q };
}

function citationLevel(c: CitationInfo): EvidenceLevel {
  if (c.foreignTree) return "tree";
  if (c.quality === "3") return "primary";
  if (c.quality === "2") return "secondary";
  return c.quality ? "questionable" : "unrated";
}

/** Ohne Quelle am Ereignis zählt, was an der Person bzw. Familie steht. */
function generalLevel(model: GedcomModel, record: GedcomNode): EvidenceLevel {
  const cites = childrenOf(record, "SOUR");
  if (cites.length === 0) return "none";
  const tree = (c: GedcomNode) => {
    const source = c.value === undefined ? undefined : model.sources.get(decodeValue(c.value));
    return !!source && isForeignTree(source);
  };
  return cites.every(tree) ? "tree" : "general";
}

/** Stand einer Gruppe an einer Person (Geburt, Tod) oder Familie (Heirat). */
export function evidenceState(model: GedcomModel, record: GedcomNode, group: EvidenceGroup): EvidenceState {
  const events = record.children.filter((c) => GROUP_TAGS[group].includes(c.tag));
  const given = events.filter((e) => childValue(e, "DATE") || childValue(e, "PLAC"));
  if (given.length === 0) return { group, level: "missing", cited: false, media: false };
  const cites = events.flatMap((e) => citationsOf(model, e));
  const levels = cites.map(citationLevel);
  const level = EVIDENCE_LEVELS.find((l) => levels.includes(l)) ?? generalLevel(model, record);
  return { group, level, cited: cites.length > 0, media: cites.some((c) => c.media.length > 0) || events.some((e) => mediaOf(e, model).length > 0), event: given[0] };
}

/**
 * Belegstand einer Person: Geburt, jede Heirat, Tod. Ein fehlender Tod zählt
 * nur, wenn die Person gestorben ist oder es nach dem Alter sein muss.
 */
export function evidenceOf(model: GedcomModel, indi: GedcomNode, nowYear = new Date().getFullYear()): EvidenceState[] {
  const death = evidenceState(model, indi, "death");
  const born = birthRange(indi);
  const dead = hasDeathEvidence(indi) || (!!born && born.max < nowYear - 110);
  return [
    evidenceState(model, indi, "birth"),
    ...model
      .familiesAsSpouse(indi)
      .filter((f) => child(f, "MARR"))
      .map((f) => evidenceState(model, f, "marriage")),
    ...(death.level !== "missing" || dead ? [death] : []),
  ];
}

/** Angabe vorhanden, aber an keinem ihrer Ereignisse eine Quelle. */
export const isUncited = (s: EvidenceState): boolean => s.level !== "missing" && !s.cited;
