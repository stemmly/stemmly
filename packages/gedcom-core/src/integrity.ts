/**
 * Integritätsprüfung und Reparatur (Vorbild: Gramps „Check and Repair“ und
 * „Find database loop“) sowie ungültige Datumswerte mit Korrekturvorschlag.
 *
 * Befunde verweisen über Xrefs auf Datensätze; Reparaturen suchen die
 * Knoten im übergebenen Modell neu, damit sie auch nach Undo/Redo stimmen.
 */

import { childrenOf, decodeValue, type GedcomNode } from "./parser";
import { EVENT_LABELS_DE, nameOf, type GedcomModel } from "./model";
import { isValidGedcomDate } from "./dates";
import { parseDateInput } from "./date-input";
import { insertChild, linkChild, makeNode, removeChild, removeRecord, setPreferredParentFamily } from "./edit";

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
  /** Deutsche Anzeige des Vorschlags. */
  display: string;
  /** Warum die Eingabe nicht als Datum taugt (z. B. 31. Februar). */
  reason?: string;
}

const CONTEXT_LABELS: Record<string, string> = {
  ...EVENT_LABELS_DE,
  ENGA: "Verlobung",
  ADOP: "Adoption",
  CREM: "Einäscherung",
  CONF: "Konfirmation",
  FCOM: "Erstkommunion",
  DATA: "Quellenangabe",
  SOUR: "Quellenangabe",
  CHAN: "Änderungsdatum",
};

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
            display: phrase ? `Text „${raw.trim()}“` : parsed.display ?? suggestion,
            reason: parsed.error,
          });
        } else {
          walk(c, CONTEXT_LABELS[c.tag] ?? context);
        }
      }
    };
    walk(record, record.tag === "FAM" ? "Familie" : "Person");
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
  missingRecord: "Verweis ins Leere",
  unusedRecord: "Unbenutzter Datensatz",
  multipleBirthFamilies: "Mehrere leibliche Elternfamilien",
  multiplePrimary: "Mehrere bevorzugte Elternfamilien",
  invalidPedigree: "Unbekannte Art der Elternschaft",
  adoptionFamilyMismatch: "Adoption ohne passende Elternfamilie",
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
      message:
        "Person ist ihr eigener Vorfahr: " +
        loop
          .map((x, i) => `${personLabel(model, x)} ist Kind von ${personLabel(model, loop[(i + 1) % loop.length])}`)
          .join("; ") +
        ". Bitte die Eltern-/Kindverknüpfung von Hand korrigieren.",
    });
  }

  for (const indi of model.individuals.values()) {
    const x = indi.xref!;
    for (const famX of refs(indi, "FAMC")) {
      const fam = model.families.get(famX);
      if (fam && !refs(fam, "CHIL").includes(x)) {
        issues.push({
          code: "famcWithoutChil", severity: "error", recordXref: x, personXref: x, otherXref: famX,
          message: `${personLabel(model, x)} verweist auf Elternfamilie ${famX}, die Familie führt die Person aber nicht als Kind.`,
          repairLabel: "Als Kind eintragen",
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
          message: `${personLabel(model, x)}: Art der Elternschaft „${pedi}“ ist kein GEDCOM-Wert (birth, adopted, foster, sealing) und wird als „leiblich“ behandelt.`,
        });
      }
    }
    const parentFams = model.parentFamiliesOf(indi);
    const birthFams = parentFams.filter((p) => p.pedi === "birth");
    if (birthFams.length > 1) {
      issues.push({
        code: "multipleBirthFamilies", severity: "warning", recordXref: x, personXref: x,
        message:
          `${personLabel(model, x)} hat ${birthFams.length} leibliche Elternfamilien (${birthFams.map((p) => p.fam.xref).join(", ")}). ` +
          "Ist eine davon eine Adoptiv- oder Pflegefamilie? Die Art lässt sich im Editor einstellen.",
      });
    }
    const primaries = parentFams.filter((p) => p.primary);
    if (primaries.length > 1) {
      issues.push({
        code: "multiplePrimary", severity: "warning", recordXref: x, personXref: x, otherXref: primaries[0].fam.xref,
        message: `${personLabel(model, x)}: ${primaries.length} Elternfamilien sind als bevorzugt markiert.`,
        repairLabel: `Nur ${primaries[0].fam.xref} bevorzugen`,
      });
    }
    for (const ev of indi.children.filter((c) => c.tag === "ADOP")) {
      const famX = ev.children.find((c) => c.tag === "FAMC")?.value;
      if (famX && !parentFams.some((p) => p.fam.xref === decodeValue(famX))) {
        issues.push({
          code: "adoptionFamilyMismatch", severity: "warning", recordXref: x, personXref: x, otherXref: decodeValue(famX),
          message: `${personLabel(model, x)}: Die Adoption verweist auf Familie ${decodeValue(famX)}, in der die Person nicht als Kind eingetragen ist.`,
          repairLabel: "Als Adoptivkind eintragen",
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
          message: `${personLabel(model, x)} verweist auf Partnerfamilie ${famX}, die Familie führt die Person aber nicht als Partner.`,
          repairLabel: free ? "Als Partner eintragen" : "Verweis entfernen",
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
          message: `Familie ${f} führt ${personLabel(model, c)} als Kind, der Person fehlt aber der Verweis auf diese Familie.`,
          repairLabel: "Verweis ergänzen",
        });
      }
      if (husbWife.includes(c)) {
        issues.push({
          code: "childInOwnFamily", severity: "error", recordXref: f, personXref: c, otherXref: c,
          message: `${personLabel(model, c)} ist in Familie ${f} zugleich Partner und Kind.`,
          repairLabel: "Als Kind entfernen",
        });
      }
    }
    for (const p of husbWife) {
      const indi = model.individuals.get(p);
      if (indi && !refs(indi, "FAMS").includes(f)) {
        issues.push({
          code: "spouseWithoutFams", severity: "error", recordXref: f, personXref: p, otherXref: p,
          message: `Familie ${f} führt ${personLabel(model, p)} als Partner, der Person fehlt aber der Verweis auf diese Familie.`,
          repairLabel: "Verweis ergänzen",
        });
      }
    }
    if (husbWife.length === 0 && children.length === 0) {
      issues.push({
        code: "emptyFamily", severity: "warning", recordXref: f,
        message: `Familie ${f} hat weder Partner noch Kinder.`,
        repairLabel: "Familie löschen",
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
            message: `${r} enthält den Verweis ${c.tag} ${decodeValue(c.value)} mehrfach.`,
            repairLabel: "Doppelten Verweis entfernen",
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
                `${record.tag === "INDI" ? personLabel(model, r) : r}: ${c.tag} verweist auf fehlenden Datensatz ${target}` +
                (c.children.length ? " (mit Unterangaben, die beim Entfernen verloren gehen)." : "."),
              repairLabel: "Verweis entfernen",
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
    const kind = { SOUR: "Quelle", NOTE: "Notiz", REPO: "Archiv", OBJE: "Medienobjekt" }[record.tag];
    const title = record.children.find((c) => c.tag === "TITL" || c.tag === "NAME")?.value;
    issues.push({
      code: "unusedRecord", severity: "warning", recordXref: record.xref,
      message: `${kind} ${record.xref}${title ? ` „${decodeValue(title)}“` : ""} wird nirgends verwendet.`,
      repairLabel: "Löschen",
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

/** Entfernt einen Datensatz samt aller Verweise auf ihn. */
function deleteRecordAndRefs(model: GedcomModel, record: GedcomNode): void {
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
