/**
 * Plausibilitätsprüfung der Lebensdaten (Vorbild: Gramps „Verify the Data“).
 * Arbeitet mit Intervallen (siehe lifedates.ts, halboffen [min, max)): Ein
 * Befund entsteht nur, wenn der Widerspruch für alle Werte gilt, die die
 * (ggf. ungenauen) Angaben zulassen.
 *
 * Grenzwerte und abgeschaltete Regeln kommen aus den Baum-Einstellungen
 * (`TreeSettings.plausibility`).
 */

import { childValue, type GedcomNode } from "./parser";
import { eventLabels, nameOf, sexOf, type GedcomModel } from "./model";
import { localized } from "./i18n";
import { APPROX_YEARS, birthRange, dateRange, deathRange, eventDate, type DateRange } from "./lifedates";

export type Severity = "error" | "warning";

export interface PlausibilityIssue {
  /** Person, bei der der Befund angezeigt wird. */
  xref: string;
  /** Beteiligte zweite Person (Elternteil, Kind, Partner). */
  otherXref?: string;
  severity: Severity;
  code: string;
  message: string;
}

/** Grenzwerte (in Jahren, sofern nicht anders angegeben). */
export interface PlausibilityLimits {
  motherMin: number;
  motherMax: number;
  fatherMin: number;
  fatherMax: number;
  maxAge: number;
  marriageMin: number;
  /** Heirat später als dieses Alter ist auffällig. */
  marriageMax: number;
  /** Kind darf so lange nach dem Tod des Vaters geboren sein. */
  posthumous: number;
  /** Altersunterschied zwischen Partnern. */
  spouseAgeGap: number;
  /** Mehr Ehen/Partnerschaften sind auffällig. */
  maxMarriages: number;
  /** Mehr Kinder in einer Familie sind auffällig. */
  maxChildren: number;
  /** Bestattung so viele Tage nach dem Tod ist auffällig. */
  burialDelayDays: number;
  /** Spielraum für „um“, „errechnet“, „geschätzt“ (± Jahre). */
  approxYears: number;
}

export const DEFAULT_LIMITS: PlausibilityLimits = {
  motherMin: 12,
  motherMax: 55,
  fatherMin: 13,
  fatherMax: 80,
  maxAge: 110,
  marriageMin: 14,
  marriageMax: 70,
  posthumous: 1,
  spouseAgeGap: 30,
  maxMarriages: 4,
  maxChildren: 16,
  burialDelayDays: 90,
  approxYears: APPROX_YEARS,
};

/** @deprecated Alias für `DEFAULT_LIMITS`. */
export const LIMITS = DEFAULT_LIMITS;

/** Beschriftung der Grenzwerte für den Einstellungsdialog. */
export const LIMIT_LABELS_DE: Record<keyof PlausibilityLimits, { label: string; unit: string; max: number }> = {
  motherMin: { label: "Mutter mindestens", unit: "Jahre", max: 30 },
  motherMax: { label: "Mutter höchstens", unit: "Jahre", max: 70 },
  fatherMin: { label: "Vater mindestens", unit: "Jahre", max: 30 },
  fatherMax: { label: "Vater höchstens", unit: "Jahre", max: 100 },
  maxAge: { label: "Höchstes Sterbealter", unit: "Jahre", max: 130 },
  marriageMin: { label: "Heirat frühestens mit", unit: "Jahren", max: 30 },
  marriageMax: { label: "Heirat spätestens mit", unit: "Jahren", max: 110 },
  posthumous: { label: "Geburt nach Tod des Vaters bis", unit: "Jahre", max: 2 },
  spouseAgeGap: { label: "Altersunterschied der Partner bis", unit: "Jahre", max: 80 },
  maxMarriages: { label: "Ehen/Partnerschaften höchstens", unit: "", max: 20 },
  maxChildren: { label: "Kinder je Familie höchstens", unit: "", max: 40 },
  burialDelayDays: { label: "Bestattung nach dem Tod bis", unit: "Tage", max: 3650 },
  approxYears: { label: "Spielraum für „um/errechnet/geschätzt“", unit: "± Jahre", max: 50 },
};

export const LIMIT_LABELS_EN: Record<keyof PlausibilityLimits, { label: string; unit: string; max: number }> = {
  motherMin: { label: "Mother at least", unit: "years", max: 30 },
  motherMax: { label: "Mother at most", unit: "years", max: 70 },
  fatherMin: { label: "Father at least", unit: "years", max: 30 },
  fatherMax: { label: "Father at most", unit: "years", max: 100 },
  maxAge: { label: "Highest age at death", unit: "years", max: 130 },
  marriageMin: { label: "Marriage no earlier than age", unit: "", max: 30 },
  marriageMax: { label: "Marriage no later than age", unit: "", max: 110 },
  posthumous: { label: "Birth after the father's death up to", unit: "years", max: 2 },
  spouseAgeGap: { label: "Age difference between partners up to", unit: "years", max: 80 },
  maxMarriages: { label: "Marriages/partnerships at most", unit: "", max: 20 },
  maxChildren: { label: "Children per family at most", unit: "", max: 40 },
  burialDelayDays: { label: "Burial after death within", unit: "days", max: 3650 },
  approxYears: { label: "Margin for “about/calculated/estimated”", unit: "± years", max: 50 },
};

/** Beschriftung der Grenzwerte in der aktuellen Sprache. */
export function limitLabels(): Record<keyof PlausibilityLimits, { label: string; unit: string; max: number }> {
  return localized({ de: LIMIT_LABELS_DE, en: LIMIT_LABELS_EN });
}

export interface PlausibilityRule {
  label: string;
  severity: Severity;
  /** Standardmäßig eingeschaltet? */
  enabled: boolean;
  /** Grenzwerte, die die Regel nutzt (für den Dialog). */
  limits?: (keyof PlausibilityLimits)[];
}

export const PLAUSIBILITY_RULES: Record<string, PlausibilityRule> = {
  deathBeforeBirth: { label: "Tod vor der Geburt", severity: "error", enabled: true },
  tooOld: { label: "Sehr hohes Sterbealter", severity: "warning", enabled: true, limits: ["maxAge"] },
  baptismBeforeBirth: { label: "Taufe vor der Geburt", severity: "error", enabled: true },
  deathBeforeBaptism: { label: "Tod vor der Taufe", severity: "error", enabled: true },
  burialBeforeBirth: { label: "Bestattung vor der Geburt", severity: "error", enabled: true },
  burialBeforeBaptism: { label: "Bestattung vor der Taufe", severity: "error", enabled: true },
  burialBeforeDeath: { label: "Bestattung vor dem Tod", severity: "error", enabled: true },
  burialLongAfterDeath: { label: "Bestattung lange nach dem Tod", severity: "warning", enabled: true, limits: ["burialDelayDays"] },
  futureEvent: { label: "Ereignis in der Zukunft", severity: "error", enabled: true },
  marriageBeforeBirth: { label: "Heirat vor der Geburt", severity: "error", enabled: true },
  marriageTooYoung: { label: "Sehr junge Heirat", severity: "warning", enabled: true, limits: ["marriageMin"] },
  marriageTooOld: { label: "Sehr späte Heirat", severity: "warning", enabled: true, limits: ["marriageMax"] },
  marriageAfterDeath: { label: "Heirat nach dem Tod", severity: "warning", enabled: true },
  marriedOften: { label: "Viele Ehen", severity: "warning", enabled: true, limits: ["maxMarriages"] },
  spouseAgeGap: { label: "Großer Altersunterschied der Partner", severity: "warning", enabled: true, limits: ["spouseAgeGap"] },
  sameSurname: { label: "Partner mit gleichem Nachnamen", severity: "warning", enabled: false },
  husbandFemale: { label: "Ehemann weiblich / Ehefrau männlich", severity: "warning", enabled: true },
  tooManyChildren: { label: "Sehr viele Kinder", severity: "warning", enabled: true, limits: ["maxChildren"] },
  bornBeforeParent: { label: "Vor dem Elternteil geboren", severity: "error", enabled: true },
  parentTooYoung: { label: "Elternteil sehr jung", severity: "warning", enabled: true, limits: ["motherMin", "fatherMin"] },
  parentTooOld: { label: "Elternteil sehr alt", severity: "warning", enabled: true, limits: ["motherMax", "fatherMax"] },
  bornAfterParentDeath: { label: "Nach dem Tod eines Elternteils geboren", severity: "error", enabled: true, limits: ["posthumous"] },
  bornBeforeMarriage: { label: "Vor der Heirat der Eltern geboren", severity: "warning", enabled: false },
  siblingsTooClose: { label: "Geschwister weniger als 9 Monate auseinander", severity: "warning", enabled: true },
};

/** Englische Bezeichnungen der Regeln (deutsch: `PLAUSIBILITY_RULES[code].label`). */
export const RULE_LABELS_EN: Record<string, string> = {
  deathBeforeBirth: "Death before birth",
  tooOld: "Very high age at death",
  baptismBeforeBirth: "Baptism before birth",
  deathBeforeBaptism: "Death before baptism",
  burialBeforeBirth: "Burial before birth",
  burialBeforeBaptism: "Burial before baptism",
  burialBeforeDeath: "Burial before death",
  burialLongAfterDeath: "Burial long after death",
  futureEvent: "Event in the future",
  marriageBeforeBirth: "Marriage before birth",
  marriageTooYoung: "Very young at marriage",
  marriageTooOld: "Very old at marriage",
  marriageAfterDeath: "Marriage after death",
  marriedOften: "Many marriages",
  spouseAgeGap: "Large age difference between partners",
  sameSurname: "Partners with the same surname",
  husbandFemale: "Husband female / wife male",
  tooManyChildren: "Very many children",
  bornBeforeParent: "Born before a parent",
  parentTooYoung: "Very young parent",
  parentTooOld: "Very old parent",
  bornAfterParentDeath: "Born after a parent's death",
  bornBeforeMarriage: "Born before the parents' marriage",
  siblingsTooClose: "Siblings less than 9 months apart",
};

/** Bezeichnung einer Regel in der aktuellen Sprache. */
export function ruleLabel(code: string): string {
  const de = PLAUSIBILITY_RULES[code]?.label ?? code;
  return localized({ de, en: RULE_LABELS_EN[code] ?? de });
}

export interface PlausibilityOptions {
  limits?: Partial<PlausibilityLimits>;
  /** Regeln, die abweichend vom Standard ein- bzw. ausgeschaltet sind. */
  enabled?: Record<string, boolean>;
  /** Heutiges Datum als Bruchjahr (testbar). */
  now?: number;
}

/** Effektive Grenzwerte: Standard + gültige Überschreibungen. */
export function effectiveLimits(overrides: Partial<PlausibilityLimits> = {}): PlausibilityLimits {
  const out = { ...DEFAULT_LIMITS };
  for (const key of Object.keys(DEFAULT_LIMITS) as (keyof PlausibilityLimits)[]) {
    const v = overrides[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= LIMIT_LABELS_DE[key].max) out[key] = v;
  }
  return out;
}

export function ruleEnabled(code: string, enabled: Record<string, boolean> = {}): boolean {
  return enabled[code] ?? PLAUSIBILITY_RULES[code]?.enabled ?? true;
}

const yearsDe = (n: number) => (Math.round(n) === 1 ? "1 Jahr" : `${Math.round(n)} Jahre`);
const yearsEn = (n: number) => (Math.round(n) === 1 ? "1 year" : `${Math.round(n)} years`);

type ParentRole = "mother" | "father";

const MESSAGES_DE = {
  futureEvent: (event: string) => `Datum liegt in der Zukunft (${event}).`,
  deathBeforeBirth: "Tod liegt vor der Geburt.",
  tooOld: (years: number) => `Sterbealter mindestens ${yearsDe(years)}.`,
  baptismBeforeBirth: "Taufe liegt vor der Geburt.",
  deathBeforeBaptism: "Tod liegt vor der Taufe.",
  burialBeforeBirth: "Bestattung liegt vor der Geburt.",
  burialBeforeBaptism: "Bestattung liegt vor der Taufe.",
  burialBeforeDeath: "Bestattung liegt vor dem Tod.",
  burialLongAfterDeath: (days: number) => `Bestattung mindestens ${days} Tage nach dem Tod.`,
  marriedOften: (count: number) => `${count} Ehen bzw. Partnerschaften erfasst.`,
  marriageBeforeBirth: "Heirat liegt vor der Geburt.",
  marriageTooYoung: (years: number) => `Bei der Heirat höchstens ${yearsDe(years)} alt.`,
  marriageTooOld: (years: number) => `Bei der Heirat mindestens ${yearsDe(years)} alt.`,
  marriageAfterDeath: "Heirat liegt nach dem Tod.",
  husbandFemale: (fam: string) => `Als Ehemann in Familie ${fam} eingetragen, aber weiblich.`,
  wifeMale: (fam: string) => `Als Ehefrau in Familie ${fam} eingetragen, aber männlich.`,
  spouseAgeGap: (partner: string, years: number) => `Altersunterschied zu ${partner} mindestens ${yearsDe(years)}.`,
  sameSurname: (partner: string) => `Gleicher Nachname wie Partnerin ${partner} (Ehename statt Geburtsname erfasst?).`,
  tooManyChildren: (count: number, fam: string) => `${count} Kinder in Familie ${fam}.`,
  bornBeforeParent: (parent: string) => `Vor dem Elternteil ${parent} geboren.`,
  parentTooYoung: (role: ParentRole, parent: string, years: number) =>
    `${ROLE_DE[role]} ${parent} war bei der Geburt höchstens ${yearsDe(years)} alt.`,
  parentTooOld: (role: ParentRole, parent: string, years: number) =>
    `${ROLE_DE[role]} ${parent} war bei der Geburt mindestens ${yearsDe(years)} alt.`,
  bornAfterParentDeath: (role: ParentRole, parent: string) => `Nach dem Tod von ${ROLE_DE[role]} ${parent} geboren.`,
  bornBeforeMarriage: "Vor der Heirat der Eltern geboren.",
  siblingsTooClose: (months: number, sibling: string) => `Nur ${months} Monate nach Geschwister ${sibling} geboren.`,
};

const ROLE_DE: Record<ParentRole, string> = { mother: "Mutter", father: "Vater" };
const ROLE_EN: Record<ParentRole, string> = { mother: "Mother", father: "Father" };

const MESSAGES_EN: typeof MESSAGES_DE = {
  futureEvent: (event) => `Date is in the future (${event}).`,
  deathBeforeBirth: "Death is before birth.",
  tooOld: (years) => `Age at death at least ${yearsEn(years)}.`,
  baptismBeforeBirth: "Baptism is before birth.",
  deathBeforeBaptism: "Death is before baptism.",
  burialBeforeBirth: "Burial is before birth.",
  burialBeforeBaptism: "Burial is before baptism.",
  burialBeforeDeath: "Burial is before death.",
  burialLongAfterDeath: (days) => `Burial at least ${days} days after death.`,
  marriedOften: (count) => `${count} marriages or partnerships recorded.`,
  marriageBeforeBirth: "Marriage is before birth.",
  marriageTooYoung: (years) => `At most ${yearsEn(years)} old at marriage.`,
  marriageTooOld: (years) => `At least ${yearsEn(years)} old at marriage.`,
  marriageAfterDeath: "Marriage is after death.",
  husbandFemale: (fam) => `Recorded as husband in family ${fam}, but female.`,
  wifeMale: (fam) => `Recorded as wife in family ${fam}, but male.`,
  spouseAgeGap: (partner, years) => `Age difference to ${partner} at least ${yearsEn(years)}.`,
  sameSurname: (partner) => `Same surname as partner ${partner} (married name recorded instead of birth name?).`,
  tooManyChildren: (count, fam) => `${count} children in family ${fam}.`,
  bornBeforeParent: (parent) => `Born before parent ${parent}.`,
  parentTooYoung: (role, parent, years) => `${ROLE_EN[role]} ${parent} was at most ${yearsEn(years)} old at the birth.`,
  parentTooOld: (role, parent, years) => `${ROLE_EN[role]} ${parent} was at least ${yearsEn(years)} old at the birth.`,
  bornAfterParentDeath: (role, parent) => `Born after the death of ${ROLE_EN[role].toLowerCase()} ${parent}.`,
  bornBeforeMarriage: "Born before the parents' marriage.",
  siblingsTooClose: (months, sibling) => `Born only ${months} months after sibling ${sibling}.`,
};

/** Sicher kleinstes/größtes Alter zwischen zwei Zeiträumen. */
const ageMin = (from: DateRange, to: DateRange) => to.min - from.max;
const ageMax = (from: DateRange, to: DateRange) => to.max - from.min;

function nowAsYear(): number {
  const d = new Date();
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return d.getUTCFullYear() + (d.getTime() - start) / (365.25 * 24 * 3600 * 1000);
}

const DATED_EVENTS = ["BIRT", "CHR", "BAPM", "DEAT", "BURI", "CREM", "MARR", "DIV", "ENGA"];

export function checkPlausibility(model: GedcomModel, opts: PlausibilityOptions = {}): PlausibilityIssue[] {
  const L = effectiveLimits(opts.limits);
  const M = localized({ de: MESSAGES_DE, en: MESSAGES_EN });
  const events = eventLabels() as Record<string, string>;
  const now = opts.now ?? nowAsYear();
  const issues: PlausibilityIssue[] = [];
  const add = (issue: Omit<PlausibilityIssue, "severity">) => {
    if (!ruleEnabled(issue.code, opts.enabled)) return;
    issues.push({ ...issue, severity: PLAUSIBILITY_RULES[issue.code]?.severity ?? "warning" });
  };
  const name = (n: GedcomNode) => nameOf(n).full;
  const range = (node: GedcomNode, tag: string): DateRange | undefined => {
    const d = eventDate(node, tag);
    return d ? dateRange(d, L.approxYears) : undefined;
  };
  const birthOf = (n: GedcomNode) => birthRange(n, L.approxYears);
  const deathOf = (n: GedcomNode) => deathRange(n, L.approxYears);

  const future = (node: GedcomNode, xref: string) => {
    for (const tag of DATED_EVENTS) {
      const r = range(node, tag);
      if (r && r.min > now) {
        add({ xref, code: "futureEvent", message: M.futureEvent(events[tag] ?? tag) });
        return;
      }
    }
  };

  // --- Einzelperson ---
  for (const indi of model.individuals.values()) {
    const xref = indi.xref!;
    const birth = birthOf(indi);
    const death = deathOf(indi);
    const realBirth = range(indi, "BIRT");
    const realDeath = range(indi, "DEAT");
    const chr = range(indi, "CHR") ?? range(indi, "BAPM");
    const buri = range(indi, "BURI");

    if (birth && death && death.max <= birth.min) {
      add({ xref, code: "deathBeforeBirth", message: M.deathBeforeBirth });
    } else if (birth && death && ageMin(birth, death) > L.maxAge) {
      add({ xref, code: "tooOld", message: M.tooOld(ageMin(birth, death)) });
    }
    if (realBirth && chr && chr.max <= realBirth.min) {
      add({ xref, code: "baptismBeforeBirth", message: M.baptismBeforeBirth });
    }
    if (realDeath && chr && realDeath.max <= chr.min) {
      add({ xref, code: "deathBeforeBaptism", message: M.deathBeforeBaptism });
    }
    if (realBirth && buri && buri.max <= realBirth.min) {
      add({ xref, code: "burialBeforeBirth", message: M.burialBeforeBirth });
    }
    if (chr && buri && buri.max <= chr.min) {
      add({ xref, code: "burialBeforeBaptism", message: M.burialBeforeBaptism });
    }
    if (realDeath && buri && buri.max <= realDeath.min) {
      add({ xref, code: "burialBeforeDeath", message: M.burialBeforeDeath });
    } else if (realDeath && buri && ageMin(realDeath, buri) * 365 > L.burialDelayDays) {
      add({
        xref,
        code: "burialLongAfterDeath",
        message: M.burialLongAfterDeath(Math.round(ageMin(realDeath, buri) * 365)),
      });
    }
    future(indi, xref);

    const marriages = model.familiesAsSpouse(indi).length;
    if (marriages > L.maxMarriages) {
      add({ xref, code: "marriedOften", message: M.marriedOften(marriages) });
    }
  }

  // --- Familien: Heirat und Kinder ---
  for (const fam of model.families.values()) {
    const marr = range(fam, "MARR");
    const husb = model.individual(childValue(fam, "HUSB"));
    const wife = model.individual(childValue(fam, "WIFE"));
    const spouses = [husb, wife].filter((p): p is GedcomNode => p !== undefined);
    const famPerson = spouses[0]?.xref;
    if (famPerson) future(fam, famPerson);

    for (const sp of spouses) {
      const b = birthOf(sp);
      const d = deathOf(sp);
      if (marr && b) {
        if (marr.max <= b.min) {
          add({ xref: sp.xref!, code: "marriageBeforeBirth", message: M.marriageBeforeBirth });
        } else if (ageMax(b, marr) < L.marriageMin) {
          add({ xref: sp.xref!, code: "marriageTooYoung", message: M.marriageTooYoung(ageMax(b, marr)) });
        } else if (ageMin(b, marr) > L.marriageMax) {
          add({ xref: sp.xref!, code: "marriageTooOld", message: M.marriageTooOld(ageMin(b, marr)) });
        }
      }
      if (marr && d && d.max <= marr.min) {
        add({ xref: sp.xref!, code: "marriageAfterDeath", message: M.marriageAfterDeath });
      }
    }

    if (husb && sexOf(husb) === "F") {
      add({ xref: husb.xref!, code: "husbandFemale", message: M.husbandFemale(fam.xref!) });
    }
    if (wife && sexOf(wife) === "M") {
      add({ xref: wife.xref!, code: "husbandFemale", message: M.wifeMale(fam.xref!) });
    }

    if (husb && wife) {
      const hb = birthOf(husb);
      const wb = birthOf(wife);
      if (hb && wb) {
        const gap = Math.max(wb.min - hb.max, hb.min - wb.max);
        if (gap > L.spouseAgeGap) {
          add({
            xref: husb.xref!,
            otherXref: wife.xref!,
            code: "spouseAgeGap",
            message: M.spouseAgeGap(name(wife), gap),
          });
        }
      }
      const hs = nameOf(husb).surname.trim().toLowerCase();
      if (hs && hs === nameOf(wife).surname.trim().toLowerCase()) {
        add({
          xref: husb.xref!,
          otherXref: wife.xref!,
          code: "sameSurname",
          message: M.sameSurname(name(wife)),
        });
      }
    }

    const allChildren = model.childrenIn(fam);
    // Alters- und Datumsregeln nur für leibliche Kinder (nicht Adoptiv-/Pflegekinder)
    const children = allChildren.filter((ch) => (model.pedigreeIn(ch, fam.xref) ?? "birth") === "birth");
    if (allChildren.length > L.maxChildren && famPerson) {
      add({ xref: famPerson, code: "tooManyChildren", message: M.tooManyChildren(allChildren.length, fam.xref!) });
    }

    for (const parent of spouses) {
      const pb = birthOf(parent);
      const pd = deathOf(parent);
      const female = sexOf(parent) === "F" || childValue(fam, "WIFE") === parent.xref;
      const [minAge, maxAge] = female ? [L.motherMin, L.motherMax] : [L.fatherMin, L.fatherMax];
      const role: ParentRole = female ? "mother" : "father";

      for (const ch of children) {
        const cb = birthOf(ch);
        if (!cb) continue;
        const base = { xref: ch.xref!, otherXref: parent.xref! };
        if (pb && cb.max <= pb.min) {
          add({ ...base, code: "bornBeforeParent", message: M.bornBeforeParent(name(parent)) });
          continue;
        }
        if (pb && ageMax(pb, cb) < minAge) {
          add({ ...base, code: "parentTooYoung", message: M.parentTooYoung(role, name(parent), ageMax(pb, cb)) });
        } else if (pb && ageMin(pb, cb) > maxAge) {
          add({ ...base, code: "parentTooOld", message: M.parentTooOld(role, name(parent), ageMin(pb, cb)) });
        }
        const grace = female ? 0 : L.posthumous;
        if (pd && cb.min >= pd.max + grace) {
          add({ ...base, code: "bornAfterParentDeath", message: M.bornAfterParentDeath(role, name(parent)) });
        }
      }
    }

    if (marr) {
      for (const ch of children) {
        const cb = range(ch, "BIRT");
        if (cb && cb.max <= marr.min) {
          add({ xref: ch.xref!, otherXref: famPerson, code: "bornBeforeMarriage", message: M.bornBeforeMarriage });
        }
      }
    }

    // Geburten derselben Mutter weniger als 9 Monate auseinander (nur exakte Daten, Zwillinge ausgenommen)
    const exact = children
      .map((c) => ({ c, d: eventDate(c, "BIRT") }))
      .filter((e) => e.d?.date?.day !== undefined && !e.d.qualifier)
      .map((e) => ({ c: e.c, r: dateRange(e.d!)! }))
      .sort((a, b) => a.r.min - b.r.min);
    for (let i = 1; i < exact.length; i++) {
      const gap = exact[i].r.min - exact[i - 1].r.min;
      if (gap > 14 / 365 && gap < 0.75) {
        add({
          xref: exact[i].c.xref!,
          otherXref: exact[i - 1].c.xref!,
          code: "siblingsTooClose",
          message: M.siblingsTooClose(Math.round(gap * 12), name(exact[i - 1].c)),
        });
      }
    }
  }

  return issues;
}
