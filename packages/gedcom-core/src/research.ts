/**
 * Forschungs-Cockpit: Lücken im Datenbestand als abarbeitbare Listen.
 */

import { child, childValue, type GedcomNode } from "./parser";
import { birthYearOf, eventLabels, nameOf, type GedcomModel } from "./model";
import { localized } from "./i18n";
import { birthRange, hasDeathEvidence } from "./lifedates";
import { formatDate, parseGedcomDate } from "./dates";
import { evidenceGroupLabels, evidenceLabel, evidenceOf, isUncited } from "./evidence-level";

export type GapCategory =
  | "noBirth"
  | "noParents"
  | "noDeath"
  | "imprecise"
  | "noPlace"
  | "noSource"
  | "uncited"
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
  uncited: {
    title: "Ereignis ohne Quelle",
    hint: "Geburt/Taufe, Heirat oder Tod/Bestattung sind erfasst, aber an keinem dieser Ereignisse steht eine Quelle.",
  },
  noName: { title: "Name unvollständig", hint: "Vor- oder Nachname fehlt." },
  noSex: { title: "Geschlecht fehlt", hint: "Geschlecht ist nicht erfasst." },
};

export const GAP_LABELS_EN: Record<GapCategory, { title: string; hint: string }> = {
  noBirth: { title: "Birth date missing", hint: "Neither a birth nor a baptism date is recorded." },
  noParents: { title: "End of line", hint: "No parents recorded — the ancestral line ends here." },
  noDeath: { title: "Death missing", hint: "Born more than 110 years ago, but no death/burial recorded." },
  imprecise: { title: "Imprecise date", hint: "Year only or an estimate (about, before, after, between)." },
  noPlace: { title: "Place missing", hint: "Birth, baptism, marriage or death with a date but without a place." },
  noSource: { title: "No source", hint: "Not a single source is given for this person." },
  uncited: {
    title: "Event without source",
    hint: "Birth/baptism, marriage or death/burial is recorded, but none of these events has a source.",
  },
  noName: { title: "Name incomplete", hint: "Given name or surname is missing." },
  noSex: { title: "Sex missing", hint: "Sex is not recorded." },
};

/** Bezeichnungen der Lücken in der aktuellen Sprache. */
export function gapLabels(): Record<GapCategory, { title: string; hint: string }> {
  return localized({ de: GAP_LABELS_DE, en: GAP_LABELS_EN });
}

export interface GapItem {
  xref: string;
  category: GapCategory;
  /** Zusatz, z. B. "Geburt: 1879" bei ungenauen Daten. */
  detail?: string;
}

const KEY_EVENTS = ["BIRT", "CHR", "BAPM", "MARR", "DEAT", "BURI"];

function hasSourceAnywhere(node: GedcomNode): boolean {
  return node.children.some((c) => c.tag === "SOUR" || hasSourceAnywhere(c));
}

/** Ereignisknoten mit Bezeichnung (eigene Ereignisse + Heiraten der Familien). */
function keyEvents(model: GedcomModel, indi: GedcomNode): { label: string; node: GedcomNode }[] {
  const out: { label: string; node: GedcomNode }[] = [];
  const labels: Record<string, string> = eventLabels();
  for (const c of indi.children) if (KEY_EVENTS.includes(c.tag)) out.push({ label: labels[c.tag], node: c });
  for (const fam of model.familiesAsSpouse(indi)) {
    for (const c of fam.children) if (c.tag === "MARR") out.push({ label: labels.MARR, node: c });
  }
  return out;
}

/** Alle Lücken aller Personen. `nowYear` für „Tod fehlt" (testbar). */
export function findGaps(model: GedcomModel, nowYear = new Date().getFullYear()): GapItem[] {
  const items: GapItem[] = [];
  const born = localized({ de: (year: number) => `geboren ${year}`, en: (year: number) => `born ${year}` });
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
      items.push({ xref, category: "noDeath", detail: born(birthYearOf(indi) ?? Math.floor(birth.min)) });
    }
    if (!hasSourceAnywhere(indi)) items.push({ xref, category: "noSource" });
    for (const s of evidenceOf(model, indi, nowYear)) {
      if (!isUncited(s)) continue;
      const date = childValue(s.event!, "DATE");
      const what = date ? formatDate(parseGedcomDate(date)) : childValue(s.event!, "PLAC");
      items.push({ xref, category: "uncited", detail: `${evidenceGroupLabels()[s.group]}: ${what} · ${evidenceLabel({ ...s, media: false })}` });
    }

    for (const ev of keyEvents(model, indi)) {
      const raw = childValue(ev.node, "DATE");
      if (!raw) continue;
      const d = parseGedcomDate(raw);
      if (!d.date || d.qualifier || d.date.month === undefined) {
        items.push({ xref, category: "imprecise", detail: `${ev.label}: ${formatDate(d)}` });
      }
      if (!childValue(ev.node, "PLAC")) {
        items.push({ xref, category: "noPlace", detail: `${ev.label}: ${formatDate(d)}` });
      }
    }
  }
  return items;
}
