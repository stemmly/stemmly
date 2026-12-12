/**
 * Forschungs-Cockpit: Lücken im Datenbestand als abarbeitbare Listen.
 */

import { child, childValue, type GedcomNode } from "./parser";
import { birthYearOf, nameOf, type GedcomModel } from "./model";
import { birthRange, hasDeathEvidence } from "./lifedates";
import { formatDateDe, parseGedcomDate } from "./dates";

export type GapCategory =
  | "noBirth"
  | "noParents"
  | "noDeath"
  | "imprecise"
  | "noPlace"
  | "noSource"
  | "noName"
  | "noSex";

export const GAP_LABELS_DE: Record<GapCategory, { title: string; hint: string }> = {
  noBirth: { title: "Geburtsdatum fehlt", hint: "Weder Geburts- noch Taufdatum erfasst." },
  noParents: { title: "Linienende", hint: "Keine Eltern erfasst — hier endet die Vorfahrenlinie." },
  noDeath: {
    title: "Tod fehlt",
    hint: "Vor über 110 Jahren geboren, aber kein Tod/Begräbnis erfasst.",
  },
  imprecise: { title: "Ungenaues Datum", hint: "Nur Jahreszahl oder Schätzung (um, vor, nach, zwischen)." },
  noPlace: { title: "Ort fehlt", hint: "Geburt, Taufe, Heirat oder Tod mit Datum, aber ohne Ort." },
  noSource: { title: "Ohne Quelle", hint: "Für diese Person ist keine einzige Quelle angegeben." },
  noName: { title: "Name unvollständig", hint: "Vor- oder Nachname fehlt." },
  noSex: { title: "Geschlecht fehlt", hint: "Geschlecht ist nicht erfasst." },
};

export interface GapItem {
  xref: string;
  category: GapCategory;
  /** Zusatz, z. B. "Geburt: 1879" bei ungenauen Daten. */
  detail?: string;
}

const KEY_EVENTS: Record<string, string> = {
  BIRT: "Geburt",
  CHR: "Taufe",
  BAPM: "Taufe",
  MARR: "Heirat",
  DEAT: "Tod",
  BURI: "Bestattung",
};

function hasSourceAnywhere(node: GedcomNode): boolean {
  return node.children.some((c) => c.tag === "SOUR" || hasSourceAnywhere(c));
}

/** Ereignisknoten mit Bezeichnung (eigene Ereignisse + Heiraten der Familien). */
function keyEvents(model: GedcomModel, indi: GedcomNode): { label: string; node: GedcomNode }[] {
  const out: { label: string; node: GedcomNode }[] = [];
  for (const c of indi.children) if (KEY_EVENTS[c.tag]) out.push({ label: KEY_EVENTS[c.tag], node: c });
  for (const fam of model.familiesAsSpouse(indi)) {
    for (const c of fam.children) if (c.tag === "MARR") out.push({ label: "Heirat", node: c });
  }
  return out;
}

/** Alle Lücken aller Personen. `nowYear` für „Tod fehlt" (testbar). */
export function findGaps(model: GedcomModel, nowYear = new Date().getFullYear()): GapItem[] {
  const items: GapItem[] = [];
  for (const indi of model.individuals.values()) {
    const xref = indi.xref!;
    const name = nameOf(indi);

    if (!name.given.trim() || !name.surname.trim()) items.push({ xref, category: "noName" });
    // „U“ = bewusst als unbekannt erfasst → keine Lücke
    if (!childValue(indi, "SEX") || !/^[MFU]$/.test(childValue(indi, "SEX")!)) {
      items.push({ xref, category: "noSex" });
    }

    const birth = birthRange(indi);
    if (!birth) items.push({ xref, category: "noBirth" });
    if (!child(indi, "FAMC")) items.push({ xref, category: "noParents" });
    if (birth && birth.max < nowYear - 110 && !hasDeathEvidence(indi)) {
      items.push({ xref, category: "noDeath", detail: `geboren ${birthYearOf(indi) ?? Math.floor(birth.min)}` });
    }
    if (!hasSourceAnywhere(indi)) items.push({ xref, category: "noSource" });

    for (const ev of keyEvents(model, indi)) {
      const raw = childValue(ev.node, "DATE");
      if (!raw) continue;
      const d = parseGedcomDate(raw);
      if (!d.date || d.qualifier || d.date.month === undefined) {
        items.push({ xref, category: "imprecise", detail: `${ev.label}: ${formatDateDe(d)}` });
      }
      if (!childValue(ev.node, "PLAC")) {
        items.push({ xref, category: "noPlace", detail: `${ev.label}: ${formatDateDe(d)}` });
      }
    }
  }
  return items;
}
