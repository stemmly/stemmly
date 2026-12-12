/**
 * Datenschutz-Export: Lebende Personen erkennen und vor der Weitergabe einer
 * GEDCOM-Datei anonymisieren oder entfernen.
 *
 * „Lebend" (konservativ): kein Tod/Begräbnis erfasst und spätestens möglicher
 * Geburtszeitpunkt innerhalb der letzten `years` Jahre (Standard 100). Ohne
 * eigenes Geburtsdatum wird er aus Verwandten abgeschätzt (Kinder, Partner,
 * Eltern, Heirat) — über mehrere Generationen weitergereicht, damit Vorfahren
 * ohne Daten nicht fälschlich als lebend gelten. Ohne jeden Anhaltspunkt gilt
 * eine Person als lebend.
 */

import { localized } from "./i18n";
import { DEFAULT_EOL, childValue, parseGedcom, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, nameOf } from "./model";
import { birthRange, dateRange, deathRange, eventDate, hasDeathEvidence } from "./lifedates";
import { deleteIndividual } from "./edit";

export interface LivingOptions {
  nowYear?: number;
  /** Jünger als so viele Jahre → gilt als lebend (Gramps: Höchstalter 110). */
  years?: number;
}

/** Mindestabstände für die Abschätzung (Jahre). */
const PARENT_MIN_AGE = 12;
const SPOUSE_SPREAD = 25;
const PARENT_MAX_AGE = 60;
/** Geschwister liegen höchstens so weit auseinander (wie Gramps `max-sib-age-diff`). */
const SIBLING_SPREAD = 20;

/** Spätestmöglicher Geburtszeitpunkt je Person (Infinity = unbekannt). */
export function latestBirths(model: GedcomModel): Map<string, number> {
  const ub = new Map<string, number>();
  for (const [x, indi] of model.individuals) {
    const b = birthRange(indi);
    let v = b ? b.max : Infinity;
    // Eigener Tod ⇒ vor dem Tod geboren
    const d = deathRange(indi);
    if (d) v = Math.min(v, d.max);
    ub.set(x, v);
  }
  // Heirat: mindestens PARENT_MIN_AGE vorher geboren
  for (const fam of model.families.values()) {
    const m = eventDate(fam, "MARR");
    const r = m ? dateRange(m) : undefined;
    if (!r) continue;
    for (const tag of ["HUSB", "WIFE"]) {
      const x = childValue(fam, tag);
      if (x && ub.has(x)) ub.set(x, Math.min(ub.get(x)!, r.max - PARENT_MIN_AGE));
    }
  }
  // Fixpunkt: Werte über Kinder (nach oben), Partner und Eltern (nach unten) weiterreichen
  for (let pass = 0; pass < 50; pass++) {
    let changed = false;
    const lower = (x: string, v: number) => {
      if (v < ub.get(x)!) {
        ub.set(x, v);
        changed = true;
      }
    };
    for (const [x, indi] of model.individuals) {
      for (const c of model.childrenOfPerson(indi, "birth")) lower(x, ub.get(c.xref!)! - PARENT_MIN_AGE);
      for (const fam of model.familiesAsSpouse(indi)) {
        const sp = model.spouseIn(fam, indi);
        if (sp) lower(x, ub.get(sp.xref!)! + SPOUSE_SPREAD);
      }
      // Nur leibliche Eltern/Geschwister: Adoptiv- und Pflegeeltern können beliebig alt sein
      for (const p of model.parentsOf(indi, "birth")) lower(x, ub.get(p.xref!)! + PARENT_MAX_AGE);
      for (const sib of model.siblingsOf(indi, "birth")) lower(x, ub.get(sib.xref!)! + SIBLING_SPREAD);
    }
    if (!changed) break;
  }
  return ub;
}

/** Xrefs aller vermutlich lebenden Personen. */
export function livingPersons(model: GedcomModel, o: LivingOptions = {}): Set<string> {
  const nowYear = o.nowYear ?? new Date().getFullYear();
  const limit = nowYear - (o.years ?? 100);
  const ub = latestBirths(model);
  const living = new Set<string>();
  for (const [x, indi] of model.individuals) {
    if (hasDeathEvidence(indi)) continue;
    if (ub.get(x)! > limit) living.add(x);
  }
  return living;
}

/**
 * Was beim Anonymisieren vom Namen bleibt (Gramps `LivingProxyDb`-Modi):
 * „surname“ = „Lebende Person /Nachname/“, „replace“ = nur „Lebende Person“,
 * „full“ = voller Name, aber ohne Daten, Orte, Notizen, Quellen, Fotos.
 */
export type LivingNameMode = "surname" | "replace" | "full";

export interface PrivacyOptions extends LivingOptions {
  /** Lebende Personen: anonymisieren (Struktur bleibt), entfernen oder unverändert. */
  living: "anonymize" | "remove" | "keep";
  nameMode?: LivingNameMode;
  removeNotes?: boolean;
  removeMedia?: boolean;
  removeSources?: boolean;
  /**
   * Bereits ermittelte Lebende (z. B. aus dem vollständigen Baum, wenn nur ein
   * Teilbaum exportiert wird — dort fehlen Verwandte für die Abschätzung).
   */
  livingSet?: Set<string>;
}

export interface PrivacyResult {
  text: string;
  living: number;
  persons: number;
}

/** Bleibt bei anonymisierten Personen erhalten. */
const KEEP_FOR_ANONYMIZED = new Set(["SEX", "FAMC", "FAMS"]);
const FAMILY_EVENTS = new Set(["MARR", "MARL", "MARB", "MARC", "MARS", "ENGA", "DIV", "DIVF", "ANUL", "EVEN", "RESI", "CENS"]);

function removeTagsDeep(node: GedcomNode, tags: Set<string>): void {
  node.children = node.children.filter((c) => !tags.has(c.tag));
  for (const c of node.children) removeTagsDeep(c, tags);
}

/** Erzeugt eine bereinigte Kopie als GEDCOM-Text (das Original bleibt unverändert). */
/** Platzhaltername anonymisierter Personen in der aktuellen Sprache. */
const livingName = () => localized({ de: "Lebende Person", en: "Living person" });

export function privatize(model: GedcomModel, o: PrivacyOptions): PrivacyResult {
  const living =
    o.living === "keep"
      ? new Set<string>()
      : o.livingSet
        ? new Set([...o.livingSet].filter((x) => model.individuals.has(x)))
        : livingPersons(model, o);
  const copy = new GedcomModel(parseGedcom(serializeGedcom(model.file)));

  if (o.living === "remove") {
    for (const x of living) {
      const indi = copy.individual(x);
      if (indi) deleteIndividual(copy, indi);
    }
  } else if (o.living === "anonymize") {
    for (const x of living) {
      const indi = copy.individual(x)!;
      const mode = o.nameMode ?? "surname";
      const eol = indi.eol ?? DEFAULT_EOL;
      const keptName = indi.children.find((c) => c.tag === "NAME");
      const surname = mode === "surname" ? nameOf(indi).surname : "";
      const name: GedcomNode =
        mode === "full" && keptName
          ? { ...keptName, children: keptName.children.filter((c) => ["GIVN", "SURN", "SPFX", "NSFX"].includes(c.tag)) }
          : {
              level: 1,
              tag: "NAME",
              value: surname ? `${livingName()} /${surname}/` : livingName(),
              eol,
              children: surname ? [{ level: 2, tag: "SURN", value: surname, eol, children: [] }] : [],
            };
      indi.children = [name, ...indi.children.filter((c) => KEEP_FOR_ANONYMIZED.has(c.tag))];
    }
    // Familien mit lebendem Partner: Ereignisse, Notizen, Quellen, Medien entfernen
    for (const fam of copy.families.values()) {
      const partners = [childValue(fam, "HUSB"), childValue(fam, "WIFE")].filter(Boolean) as string[];
      if (partners.some((p) => living.has(p))) {
        fam.children = fam.children.filter(
          (c) => !FAMILY_EVENTS.has(c.tag) && !["NOTE", "SOUR", "OBJE"].includes(c.tag),
        );
      }
    }
  }

  const strip = new Set<string>();
  if (o.removeNotes) strip.add("NOTE");
  if (o.removeMedia) strip.add("OBJE");
  if (o.removeSources) strip.add("SOUR");
  if (strip.size > 0) {
    copy.file.records = copy.file.records.filter((r) => r.tag === "HEAD" || !strip.has(r.tag));
    for (const r of copy.file.records) if (r.tag !== "HEAD") removeTagsDeep(r, strip);
  }

  return { text: serializeGedcom(copy.file), living: living.size, persons: copy.individuals.size };
}

/** Alle Medienpfade (FILE-Werte) eines GEDCOM-Texts — z. B. die eines bereinigten Stands. */
export function mediaPaths(text: string): Set<string> {
  const out = new Set<string>();
  const walk = (n: GedcomNode) => {
    for (const c of n.children) {
      if (c.tag === "FILE" && c.value) out.add(c.value.trim());
      walk(c);
    }
  };
  for (const r of parseGedcom(text).records) walk(r);
  return out;
}
