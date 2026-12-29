/**
 * Integritätsprüfung und Reparatur (Vorbild: Gramps „Check and Repair“ und
 * „Find database loop“) sowie ungültige Datumswerte mit Korrekturvorschlag.
 *
 * Befunde verweisen über Xrefs auf Datensätze; Reparaturen suchen die
 * Knoten im übergebenen Modell neu, damit sie auch nach Undo/Redo stimmen.
 */

import { childrenOf, decodeValue, type GedcomNode } from "./parser";
import { eventLabels, nameOf, type GedcomModel } from "./model";
import { localized } from "./i18n";
import { isValidGedcomDate } from "./dates";
import { parseDateInput } from "./date-input";
import { deleteRecordAndRefs, familyDetails, insertChild, linkChild, makeNode, removeChild, setPreferredParentFamily } from "./edit";

// --- Ungültige Datumswerte ------------------------------------------------

export interface InvalidDate {
  /** DATE-Knoten im aktuellen Modell. */
  node: GedcomNode;
  /** Datensatz, in dem das Datum steht. */
  recordXref: string;
  /** Person, die man zum Bearbeiten öffnet (bei Familien ein Partner). */
  personXref?: string;
  /** Wo das Datum steht, z. B. „Geburt“ oder „Heirat“. */
  label: string;
  raw: string;
  /** Vorschlag als GEDCOM-Wert (immer gültig). */
  suggestion: string;
  /** „date“ = als Datum erkannt, „phrase“ = wird als Datumstext gekennzeichnet. */
  kind: "date" | "phrase";
  /** Anzeige des Vorschlags in der aktuellen Sprache. */
  display: string;
  /** Warum die Eingabe nicht als Datum taugt (z. B. 31. Februar). */
  reason?: string;
}

const CONTEXT_EXTRA_DE = { DATA: "Quellenangabe", SOUR: "Quellenangabe", CHAN: "Änderungsdatum", FAM: "Familie", INDI: "Person" };
const CONTEXT_EXTRA_EN: typeof CONTEXT_EXTRA_DE = { DATA: "Citation", SOUR: "Citation", CHAN: "Change date", FAM: "Family", INDI: "Person" };

/** Wo ein Datum steht: Ereignisbezeichnungen plus Quellenangabe/Änderungsdatum. */
function contextLabels(): Record<string, string> {
  return { ...eventLabels(), ...localized({ de: CONTEXT_EXTRA_DE, en: CONTEXT_EXTRA_EN }) };
}

/** Person zum Öffnen für einen Datensatz (INDI selbst, bei FAM ein Mitglied). */
function personFor(model: GedcomModel, record: GedcomNode): string | undefined {
  if (record.tag === "INDI") return record.xref;
  if (record.tag !== "FAM") return undefined;
  for (const tag of ["HUSB", "WIFE", "CHIL"]) {
    const x = childrenOf(record, tag).map((n) => decodeValue(n.value ?? ""))[0];
    if (x && model.individuals.has(x)) return x;
  }
  return undefined;
}

/** Alle DATE-Werte, die kein gültiges GEDCOM-5.5.1-Datum sind. */
export function findInvalidDates(model: GedcomModel): InvalidDate[] {
  const out: InvalidDate[] = [];
  const labels = contextLabels();
  const phraseText = localized({ de: (raw: string) => `Text „${raw}“`, en: (raw: string) => `Text “${raw}”` });
  for (const record of model.file.records) {
    if (!record.xref) continue; // HEAD, TRLR
    const walk = (node: GedcomNode, context: string) => {
      for (const c of node.children) {
        if (c.tag === "DATE" && c.value !== undefined) {
          const raw = decodeValue(c.value);
          if (isValidGedcomDate(raw)) continue;
          const parsed = parseDateInput(raw);
          const phrase = parsed.gedcom === undefined || parsed.phrase === true;
          const suggestion = parsed.gedcom ?? `(${raw.trim()})`;
          out.push({
            node: c,
            recordXref: record.xref!,
            personXref: personFor(model, record),
            label: context,
            raw,
            suggestion,
            kind: phrase ? "phrase" : "date",
            display: phrase ? phraseText(raw.trim()) : parsed.display ?? suggestion,
            reason: parsed.error,
          });
        } else {
          walk(c, labels[c.tag] ?? context);
        }
      }
    };
    walk(record, record.tag === "FAM" ? labels.FAM : labels.INDI);
  }
  return out;
}

/** Setzt den Wert eines DATE-Knotens (Datumswerte enthalten kein „@“ zum Kodieren). */
export function setDateValue(node: GedcomNode, value: string): void {
  node.value = value;
  node.trail = undefined;
}

// --- Integrität -------------------------------------------------------------

export type IntegrityCode =
  | "ancestorLoop"
  | "famcWithoutChil"
  | "chilWithoutFamc"
  | "famsWithoutSpouse"
  | "spouseWithoutFams"
  | "childInOwnFamily"
  | "duplicateRef"
  | "emptyFamily"
  | "lonePartner"
  | "missingRecord"
  | "unusedRecord"
  | "multipleBirthFamilies"
  | "multiplePrimary"
  | "invalidPedigree"
  | "adoptionFamilyMismatch";

export interface IntegrityIssue {
  code: IntegrityCode;
  severity: "error" | "warning";
  message: string;
  /** Betroffener Datensatz (Person oder Familie). */
  recordXref: string;
  /** Person zum Öffnen. */
  personXref?: string;
  /** Zweiter Beteiligter (z. B. Familie bei einseitigem Verweis). */
  otherXref?: string;
  /** Tag des betroffenen Verweises (FAMC, CHIL, SOUR …). */
  refTag?: string;
  /** Beschriftung der Reparatur; fehlt, wenn nur von Hand lösbar. */
  repairLabel?: string;
}

export const INTEGRITY_LABELS_DE: Record<IntegrityCode, string> = {
  ancestorLoop: "Ahnenschleife",
  famcWithoutChil: "Kind fehlt in Familie",
  chilWithoutFamc: "Verweis auf Elternfamilie fehlt",
  famsWithoutSpouse: "Partner fehlt in Familie",
  spouseWithoutFams: "Verweis auf Partnerfamilie fehlt",
  childInOwnFamily: "Kind in eigener Familie",
  duplicateRef: "Doppelter Verweis",
  emptyFamily: "Leere Familie",
  lonePartner: "Familie mit nur einer Person",
  missingRecord: "Verweis ins Leere",
  unusedRecord: "Unbenutzter Datensatz",
  multipleBirthFamilies: "Mehrere leibliche Elternfamilien",
  multiplePrimary: "Mehrere bevorzugte Elternfamilien",
  invalidPedigree: "Unbekannte Art der Elternschaft",
  adoptionFamilyMismatch: "Adoption ohne passende Elternfamilie",
};

export const INTEGRITY_LABELS_EN: Record<IntegrityCode, string> = {
  ancestorLoop: "Ancestor loop",
  famcWithoutChil: "Child missing in family",
  chilWithoutFamc: "Link to parent family missing",
  famsWithoutSpouse: "Partner missing in family",
  spouseWithoutFams: "Link to partner family missing",
  childInOwnFamily: "Child in own family",
  duplicateRef: "Duplicate link",
  emptyFamily: "Empty family",
  lonePartner: "Family with only one person",
  missingRecord: "Dangling link",
  unusedRecord: "Unused record",
  multipleBirthFamilies: "Several birth families",
  multiplePrimary: "Several preferred parent families",
  invalidPedigree: "Unknown kind of parentage",
  adoptionFamilyMismatch: "Adoption without matching parent family",
};

/** Bezeichnungen der Befunde in der aktuellen Sprache. */
export function integrityLabels(): Record<IntegrityCode, string> {
  return localized({ de: INTEGRITY_LABELS_DE, en: INTEGRITY_LABELS_EN });
}

type UnusedKind = "SOUR" | "NOTE" | "REPO" | "OBJE";

const TEXT_DE = {
  ancestorLoop: (steps: string) =>
    `Person ist ihr eigener Vorfahr: ${steps}. Bitte die Eltern-/Kindverknüpfung von Hand korrigieren.`,
  isChildOf: (child: string, parent: string) => `${child} ist Kind von ${parent}`,
  famcWithoutChil: (person: string, fam: string) =>
    `${person} verweist auf Elternfamilie ${fam}, die Familie führt die Person aber nicht als Kind.`,
  repairAddChild: "Als Kind eintragen",
  invalidPedigree: (person: string, pedi: string) =>
    `${person}: Art der Elternschaft „${pedi}“ ist kein GEDCOM-Wert (birth, adopted, foster, sealing) und wird als „leiblich“ behandelt.`,
  multipleBirthFamilies: (person: string, count: number, fams: string) =>
    `${person} hat ${count} leibliche Elternfamilien (${fams}). ` +
    "Ist eine davon eine Adoptiv- oder Pflegefamilie? Die Art lässt sich im Editor einstellen.",
  multiplePrimary: (person: string, count: number) => `${person}: ${count} Elternfamilien sind als bevorzugt markiert.`,
  repairPreferOnly: (fam: string) => `Nur ${fam} bevorzugen`,
  adoptionFamilyMismatch: (person: string, fam: string) =>
    `${person}: Die Adoption verweist auf Familie ${fam}, in der die Person nicht als Kind eingetragen ist.`,
  repairAddAdopted: "Als Adoptivkind eintragen",
  famsWithoutSpouse: (person: string, fam: string) =>
    `${person} verweist auf Partnerfamilie ${fam}, die Familie führt die Person aber nicht als Partner.`,
  repairAddPartner: "Als Partner eintragen",
  repairRemoveLink: "Verweis entfernen",
  chilWithoutFamc: (fam: string, person: string) =>
    `Familie ${fam} führt ${person} als Kind, der Person fehlt aber der Verweis auf diese Familie.`,
  repairAddLink: "Verweis ergänzen",
  childInOwnFamily: (person: string, fam: string) => `${person} ist in Familie ${fam} zugleich Partner und Kind.`,
  repairRemoveChild: "Als Kind entfernen",
  spouseWithoutFams: (fam: string, person: string) =>
    `Familie ${fam} führt ${person} als Partner, der Person fehlt aber der Verweis auf diese Familie.`,
  emptyFamily: (fam: string) => `Familie ${fam} hat weder Partner noch Kinder.`,
  lonePartner: (fam: string, person: string) =>
    `Familie ${fam} besteht nur aus ${person} – ohne Partner, Kinder und weitere Angaben.`,
  repairDeleteFamily: "Familie löschen",
  duplicateRef: (record: string, ref: string) => `${record} enthält den Verweis ${ref} mehrfach.`,
  repairRemoveDuplicate: "Doppelten Verweis entfernen",
  missingRecord: (owner: string, tag: string, target: string, hasDetails: boolean) =>
    `${owner}: ${tag} verweist auf fehlenden Datensatz ${target}` +
    (hasDetails ? " (mit Unterangaben, die beim Entfernen verloren gehen)." : "."),
  unusedKind: { SOUR: "Quelle", NOTE: "Notiz", REPO: "Archiv", OBJE: "Medienobjekt" } as Record<UnusedKind, string>,
  unusedRecord: (kind: string, xref: string, title: string | undefined) =>
    `${kind} ${xref}${title ? ` „${title}“` : ""} wird nirgends verwendet.`,
  repairDelete: "Löschen",
};

const TEXT_EN: typeof TEXT_DE = {
  ancestorLoop: (steps) => `Person is their own ancestor: ${steps}. Please correct the parent/child links by hand.`,
  isChildOf: (child, parent) => `${child} is a child of ${parent}`,
  famcWithoutChil: (person, fam) =>
    `${person} links to parent family ${fam}, but the family does not list the person as a child.`,
  repairAddChild: "Add as child",
  invalidPedigree: (person, pedi) =>
    `${person}: kind of parentage “${pedi}” is not a GEDCOM value (birth, adopted, foster, sealing) and is treated as “birth”.`,
  multipleBirthFamilies: (person, count, fams) =>
    `${person} has ${count} birth families (${fams}). ` +
    "Is one of them an adoptive or foster family? You can set the kind in the editor.",
  multiplePrimary: (person, count) => `${person}: ${count} parent families are marked as preferred.`,
  repairPreferOnly: (fam) => `Prefer only ${fam}`,
  adoptionFamilyMismatch: (person, fam) =>
    `${person}: the adoption refers to family ${fam}, in which the person is not listed as a child.`,
  repairAddAdopted: "Add as adopted child",
  famsWithoutSpouse: (person, fam) =>
    `${person} links to partner family ${fam}, but the family does not list the person as a partner.`,
  repairAddPartner: "Add as partner",
  repairRemoveLink: "Remove link",
  chilWithoutFamc: (fam, person) => `Family ${fam} lists ${person} as a child, but the person lacks the link to this family.`,
  repairAddLink: "Add link",
  childInOwnFamily: (person, fam) => `${person} is both partner and child in family ${fam}.`,
  repairRemoveChild: "Remove as child",
  spouseWithoutFams: (fam, person) =>
    `Family ${fam} lists ${person} as a partner, but the person lacks the link to this family.`,
  emptyFamily: (fam) => `Family ${fam} has neither partners nor children.`,
  lonePartner: (fam, person) => `Family ${fam} consists only of ${person} – no partner, children or other details.`,
  repairDeleteFamily: "Delete family",
  duplicateRef: (record, ref) => `${record} contains the link ${ref} more than once.`,
  repairRemoveDuplicate: "Remove duplicate link",
  missingRecord: (owner, tag, target, hasDetails) =>
    `${owner}: ${tag} points to missing record ${target}` +
    (hasDetails ? " (with details that are lost when it is removed)." : "."),
  unusedKind: { SOUR: "Source", NOTE: "Note", REPO: "Repository", OBJE: "Media object" },
  unusedRecord: (kind, xref, title) => `${kind} ${xref}${title ? ` “${title}”` : ""} is not used anywhere.`,
  repairDelete: "Delete",
};

const POINTER_RE = /^@[^@#][^@]*@$/;

function refs(node: GedcomNode, tag: string): string[] {
  return childrenOf(node, tag).map((n) => (n.value === undefined ? "" : decodeValue(n.value)));
}

function personLabel(model: GedcomModel, xref: string): string {
  const p = model.individuals.get(xref);
  return p ? `${nameOf(p).full} (${xref})` : xref;
}

/** Eltern-Kanten über alle FAMC (für die Schleifensuche). */
function parentXrefs(model: GedcomModel, indi: GedcomNode): string[] {
  const out: string[] = [];
  for (const famX of refs(indi, "FAMC")) {
    const fam = model.families.get(famX);
    if (!fam) continue;
    for (const p of [...refs(fam, "HUSB"), ...refs(fam, "WIFE")]) {
      if (model.individuals.has(p)) out.push(p);
    }
  }
  return out;
}

/** Findet Ahnenschleifen; jede Schleife wird einmal (als Personenfolge) gemeldet. */
export function findAncestorLoops(model: GedcomModel): string[][] {
  const state = new Map<string, 1 | 2>(); // 1 = in Arbeit, 2 = fertig
  const loops: string[][] = [];
  const seen = new Set<string>();
  for (const start of model.individuals.keys()) {
    if (state.has(start)) continue;
    // Iterative Tiefensuche (keine Rekursionstiefen-Probleme bei großen Bäumen).
    const stack: { x: string; parents: string[]; i: number }[] = [];
    const path: string[] = [];
    const push = (x: string) => {
      state.set(x, 1);
      path.push(x);
      stack.push({ x, parents: parentXrefs(model, model.individuals.get(x)!), i: 0 });
    };
    push(start);
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.i >= top.parents.length) {
        state.set(top.x, 2);
        stack.pop();
        path.pop();
        continue;
      }
      const p = top.parents[top.i++];
      const s = state.get(p);
      if (s === undefined) push(p);
      else if (s === 1) {
        const loop = path.slice(path.indexOf(p));
        const key = [...loop].sort().join(",");
        if (!seen.has(key)) {
          seen.add(key);
          loops.push(loop);
        }
      }
    }
  }
  return loops;
}

export function checkIntegrity(model: GedcomModel): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const T = localized({ de: TEXT_DE, en: TEXT_EN });
  const allXrefs = new Set(model.file.records.map((r) => r.xref).filter((x): x is string => !!x));

  for (const loop of findAncestorLoops(model)) {
    // Eine Person als eigenes Elternteil meldet „childInOwnFamily“ (mit Reparatur).
    if (loop.length === 1) continue;
    issues.push({
      code: "ancestorLoop",
      severity: "error",
      recordXref: loop[0],
      personXref: loop[0],
      // Jede Person der Schleife ist Kind der nächsten; die letzte ist Kind der ersten.
      message: T.ancestorLoop(
        loop.map((x, i) => T.isChildOf(personLabel(model, x), personLabel(model, loop[(i + 1) % loop.length]))).join("; "),
      ),
    });
  }

  for (const indi of model.individuals.values()) {
    const x = indi.xref!;
    for (const famX of refs(indi, "FAMC")) {
      const fam = model.families.get(famX);
      if (fam && !refs(fam, "CHIL").includes(x)) {
        issues.push({
          code: "famcWithoutChil", severity: "error", recordXref: x, personXref: x, otherXref: famX,
          message: T.famcWithoutChil(personLabel(model, x), famX),
          repairLabel: T.repairAddChild,
        });
      }
    }
    // Elternfamilien: Art (PEDI) und Vorrang (_PRIMARY)
    const famcs = indi.children.filter((c) => c.tag === "FAMC");
    for (const famc of famcs) {
      const pedi = famc.children.find((c) => c.tag === "PEDI")?.value?.trim();
      if (pedi && !["birth", "adopted", "foster", "sealing"].includes(pedi.toLowerCase())) {
        issues.push({
          code: "invalidPedigree", severity: "warning", recordXref: x, personXref: x, otherXref: famc.value ? decodeValue(famc.value) : undefined,
          message: T.invalidPedigree(personLabel(model, x), pedi),
        });
      }
    }
    const parentFams = model.parentFamiliesOf(indi);
    const birthFams = parentFams.filter((p) => p.pedi === "birth");
    if (birthFams.length > 1) {
      issues.push({
        code: "multipleBirthFamilies", severity: "warning", recordXref: x, personXref: x,
        message:
          T.multipleBirthFamilies(personLabel(model, x), birthFams.length, birthFams.map((p) => p.fam.xref).join(", ")),
      });
    }
    const primaries = parentFams.filter((p) => p.primary);
    if (primaries.length > 1) {
      issues.push({
        code: "multiplePrimary", severity: "warning", recordXref: x, personXref: x, otherXref: primaries[0].fam.xref,
        message: T.multiplePrimary(personLabel(model, x), primaries.length),
        repairLabel: T.repairPreferOnly(primaries[0].fam.xref!),
      });
    }
    for (const ev of indi.children.filter((c) => c.tag === "ADOP")) {
      const famX = ev.children.find((c) => c.tag === "FAMC")?.value;
      if (famX && !parentFams.some((p) => p.fam.xref === decodeValue(famX))) {
        issues.push({
          code: "adoptionFamilyMismatch", severity: "warning", recordXref: x, personXref: x, otherXref: decodeValue(famX),
          message: T.adoptionFamilyMismatch(personLabel(model, x), decodeValue(famX)),
          repairLabel: T.repairAddAdopted,
        });
      }
    }

    for (const famX of refs(indi, "FAMS")) {
      const fam = model.families.get(famX);
      if (fam && ![...refs(fam, "HUSB"), ...refs(fam, "WIFE")].includes(x)) {
        const sex = indi.children.find((c) => c.tag === "SEX")?.value;
        const role = sex === "F" ? "WIFE" : "HUSB";
        const free = refs(fam, role).length === 0;
        issues.push({
          code: "famsWithoutSpouse", severity: "error", recordXref: x, personXref: x, otherXref: famX,
          message: T.famsWithoutSpouse(personLabel(model, x), famX),
          repairLabel: free ? T.repairAddPartner : T.repairRemoveLink,
        });
      }
    }
  }

  for (const fam of model.families.values()) {
    const f = fam.xref!;
    // Doppelte Verweise meldet „duplicateRef“ — hier jeden nur einmal betrachten.
    const husbWife = [...new Set([...refs(fam, "HUSB"), ...refs(fam, "WIFE")])];
    const children = [...new Set(refs(fam, "CHIL"))];
    for (const c of children) {
      const indi = model.individuals.get(c);
      if (indi && !refs(indi, "FAMC").includes(f)) {
        issues.push({
          code: "chilWithoutFamc", severity: "error", recordXref: f, personXref: c, otherXref: c,
          message: T.chilWithoutFamc(f, personLabel(model, c)),
          repairLabel: T.repairAddLink,
        });
      }
      if (husbWife.includes(c)) {
        issues.push({
          code: "childInOwnFamily", severity: "error", recordXref: f, personXref: c, otherXref: c,
          message: T.childInOwnFamily(personLabel(model, c), f),
          repairLabel: T.repairRemoveChild,
        });
      }
    }
    for (const p of husbWife) {
      const indi = model.individuals.get(p);
      if (indi && !refs(indi, "FAMS").includes(f)) {
        issues.push({
          code: "spouseWithoutFams", severity: "error", recordXref: f, personXref: p, otherXref: p,
          message: T.spouseWithoutFams(f, personLabel(model, p)),
          repairLabel: T.repairAddLink,
        });
      }
    }
    if (husbWife.length === 0 && children.length === 0) {
      issues.push({
        code: "emptyFamily", severity: "warning", recordXref: f,
        message: T.emptyFamily(f),
        repairLabel: T.repairDeleteFamily,
      });
    }
    const lone = lonePartner(model, fam);
    if (lone) {
      issues.push({
        code: "lonePartner", severity: "warning", recordXref: f, personXref: lone, otherXref: lone,
        message: T.lonePartner(f, personLabel(model, lone)),
        repairLabel: T.repairDeleteFamily,
      });
    }
  }

  // Doppelte und ins Leere zeigende Verweise; benutzte Datensätze merken.
  const used = new Set<string>();
  for (const record of model.file.records) {
    if (!record.xref) continue;
    const r = record.xref;
    const seenRefs = new Set<string>();
    for (const c of record.children) {
      if (["CHIL", "FAMC", "FAMS", "HUSB", "WIFE"].includes(c.tag) && c.value) {
        const key = `${c.tag} ${c.value}`;
        if (seenRefs.has(key)) {
          issues.push({
            code: "duplicateRef", severity: "warning", recordXref: r,
            personXref: personFor(model, record), refTag: c.tag, otherXref: decodeValue(c.value),
            message: T.duplicateRef(r, `${c.tag} ${decodeValue(c.value)}`),
            repairLabel: T.repairRemoveDuplicate,
          });
        }
        seenRefs.add(key);
      }
    }
    const walk = (node: GedcomNode) => {
      for (const c of node.children) {
        if (c.value !== undefined && POINTER_RE.test(c.value)) {
          const target = decodeValue(c.value);
          used.add(target);
          if (!allXrefs.has(target)) {
            issues.push({
              code: "missingRecord", severity: "error", recordXref: r,
              personXref: personFor(model, record), refTag: c.tag, otherXref: target,
              message:
                T.missingRecord(record.tag === "INDI" ? personLabel(model, r) : r, c.tag, target, c.children.length > 0),
              repairLabel: T.repairRemoveLink,
            });
          }
        }
        walk(c);
      }
    };
    walk(record);
  }

  for (const record of model.file.records) {
    if (!record.xref || !["SOUR", "NOTE", "REPO", "OBJE"].includes(record.tag)) continue;
    if (used.has(record.xref)) continue;
    const kind = T.unusedKind[record.tag as UnusedKind];
    const title = record.children.find((c) => c.tag === "TITL" || c.tag === "NAME")?.value;
    issues.push({
      code: "unusedRecord", severity: "warning", recordXref: record.xref,
      message: T.unusedRecord(kind, record.xref, title ? decodeValue(title) : undefined),
      repairLabel: T.repairDelete,
    });
  }

  return issues;
}

/** Schlüssel eines Befunds (stabil über Bearbeitungen). */
export function integrityKey(i: IntegrityIssue): string {
  return `${i.code}|${i.recordXref}|${i.otherXref ?? ""}|${i.refTag ?? ""}`;
}

function removeRefs(node: GedcomNode, tag: string, value: string, keepFirst = false): void {
  let kept = false;
  for (const c of [...node.children]) {
    if (c.tag !== tag || c.value === undefined || decodeValue(c.value) !== value) continue;
    if (keepFirst && !kept) {
      kept = true;
      continue;
    }
    removeChild(node, c);
  }
}

/**
 * Einziges Mitglied einer Familie ohne Kinder und ohne weitere Angaben: bleibt
 * übrig, wenn der Partner entfernt oder gelöscht wurde. Mit Heirat, Notiz o. Ä.
 * hat die Familie auch ohne bekannten Partner einen Sinn. Verweist noch jemand
 * einseitig auf sie, ist erst dieser Verweis zu klären.
 */
function lonePartner(model: GedcomModel, fam: GedcomNode): string | undefined {
  const partners = new Set([...refs(fam, "HUSB"), ...refs(fam, "WIFE")]);
  if (partners.size !== 1 || refs(fam, "CHIL").length > 0 || familyDetails(fam).length > 0) return undefined;
  const [p] = partners;
  if (!model.individuals.has(p)) return undefined;
  for (const [x, indi] of model.individuals) {
    if (x !== p && (refs(indi, "FAMS").includes(fam.xref!) || refs(indi, "FAMC").includes(fam.xref!))) return undefined;
  }
  return p;
}

/**
 * Führt die Reparatur eines Befunds aus. Liefert false, wenn der Befund nur
 * von Hand lösbar ist oder sich die Daten inzwischen geändert haben.
 */
export function repairIntegrity(model: GedcomModel, issue: IntegrityIssue): boolean {
  const record = model.file.records.find((r) => r.xref === issue.recordXref);
  if (!record) return false;
  const other = issue.otherXref;
  switch (issue.code) {
    case "famcWithoutChil": {
      const fam = other ? model.families.get(other) : undefined;
      if (!fam) return false;
      if (!refs(fam, "CHIL").includes(record.xref!)) insertChild(fam, makeNode(1, "CHIL", record.xref));
      return true;
    }
    case "famsWithoutSpouse": {
      const fam = other ? model.families.get(other) : undefined;
      if (!fam) return false;
      if ([...refs(fam, "HUSB"), ...refs(fam, "WIFE")].includes(record.xref!)) return true;
      const role = record.children.find((c) => c.tag === "SEX")?.value === "F" ? "WIFE" : "HUSB";
      if (refs(fam, role).length === 0) insertChild(fam, makeNode(1, role, record.xref));
      else removeRefs(record, "FAMS", fam.xref!);
      return true;
    }
    case "chilWithoutFamc":
    case "spouseWithoutFams": {
      const indi = other ? model.individuals.get(other) : undefined;
      if (!indi) return false;
      const tag = issue.code === "chilWithoutFamc" ? "FAMC" : "FAMS";
      if (!refs(indi, tag).includes(record.xref!)) insertChild(indi, makeNode(1, tag, record.xref));
      return true;
    }
    case "childInOwnFamily": {
      const indi = other ? model.individuals.get(other) : undefined;
      if (!indi) return false;
      removeRefs(record, "CHIL", indi.xref!);
      removeRefs(indi, "FAMC", record.xref!);
      return true;
    }
    case "duplicateRef":
      if (!issue.refTag || !other) return false;
      removeRefs(record, issue.refTag, other, true);
      return true;
    case "missingRecord": {
      if (!other) return false;
      const strip = (node: GedcomNode) => {
        for (const c of [...node.children]) {
          if (c.value !== undefined && decodeValue(c.value) === other) removeChild(node, c);
          else strip(c);
        }
      };
      strip(record);
      return true;
    }
    case "lonePartner":
      // inzwischen ein Partner, Kind oder Ereignis eingetragen: nicht löschen
      if (!lonePartner(model, record)) return false;
      deleteRecordAndRefs(model, record);
      return true;
    case "emptyFamily":
    case "unusedRecord":
      deleteRecordAndRefs(model, record);
      return true;
    case "multiplePrimary":
      if (!other) return false;
      setPreferredParentFamily(record, other);
      return true;
    case "adoptionFamilyMismatch": {
      const fam = other ? model.families.get(other) : undefined;
      if (!fam) return false;
      linkChild(fam, record, "adopted");
      return true;
    }
    default:
      return false;
  }
}

// --- Importbericht ----------------------------------------------------------

export interface ImportReport {
  individuals: number;
  families: number;
  sources: number;
  invalidDates: number;
  integrityErrors: number;
  integrityWarnings: number;
  /** Herstellereigene Tags (beginnen mit „_“) mit Anzahl, häufigste zuerst. */
  vendorTags: [string, number][];
  /** Name der erzeugenden Software aus dem Kopf (HEAD/SOUR/NAME bzw. SOUR). */
  sourceSystem?: string;
  /** Datei lag in einer anderen Kodierung vor und wurde nach UTF-8 umgewandelt. */
  convertedFrom?: string;
}

export function importReport(model: GedcomModel): ImportReport {
  const integrity = checkIntegrity(model);
  const vendor = new Map<string, number>();
  const walk = (node: GedcomNode) => {
    for (const c of node.children) {
      if (c.tag.startsWith("_")) vendor.set(c.tag, (vendor.get(c.tag) ?? 0) + 1);
      walk(c);
    }
  };
  for (const r of model.file.records) {
    if (r.tag.startsWith("_")) vendor.set(r.tag, (vendor.get(r.tag) ?? 0) + 1);
    walk(r);
  }
  const head = model.file.records.find((r) => r.tag === "HEAD");
  const sour = head?.children.find((c) => c.tag === "SOUR");
  const sourName = sour?.children.find((c) => c.tag === "NAME")?.value ?? sour?.value;
  return {
    individuals: model.individuals.size,
    families: model.families.size,
    sources: model.sources.size,
    invalidDates: findInvalidDates(model).length,
    integrityErrors: integrity.filter((i) => i.severity === "error").length,
    integrityWarnings: integrity.filter((i) => i.severity === "warning").length,
    vendorTags: [...vendor].sort((a, b) => b[1] - a[1]),
    sourceSystem: sourName ? decodeValue(sourName) : undefined,
  };
}
