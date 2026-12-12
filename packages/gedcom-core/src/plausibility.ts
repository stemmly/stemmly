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
import { nameOf, sexOf, type GedcomModel } from "./model";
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

const yearsText = (n: number) => (Math.round(n) === 1 ? "1 Jahr" : `${Math.round(n)} Jahre`);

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
        add({ xref, code: "futureEvent", message: `Datum liegt in der Zukunft (${tag === "MARR" ? "Heirat" : tag}).` });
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
      add({ xref, code: "deathBeforeBirth", message: "Tod liegt vor der Geburt." });
    } else if (birth && death && ageMin(birth, death) > L.maxAge) {
      add({ xref, code: "tooOld", message: `Sterbealter mindestens ${yearsText(ageMin(birth, death))}.` });
    }
    if (realBirth && chr && chr.max <= realBirth.min) {
      add({ xref, code: "baptismBeforeBirth", message: "Taufe liegt vor der Geburt." });
    }
    if (realDeath && chr && realDeath.max <= chr.min) {
      add({ xref, code: "deathBeforeBaptism", message: "Tod liegt vor der Taufe." });
    }
    if (realBirth && buri && buri.max <= realBirth.min) {
      add({ xref, code: "burialBeforeBirth", message: "Bestattung liegt vor der Geburt." });
    }
    if (chr && buri && buri.max <= chr.min) {
      add({ xref, code: "burialBeforeBaptism", message: "Bestattung liegt vor der Taufe." });
    }
    if (realDeath && buri && buri.max <= realDeath.min) {
      add({ xref, code: "burialBeforeDeath", message: "Bestattung liegt vor dem Tod." });
    } else if (realDeath && buri && ageMin(realDeath, buri) * 365 > L.burialDelayDays) {
      add({
        xref,
        code: "burialLongAfterDeath",
        message: `Bestattung mindestens ${Math.round(ageMin(realDeath, buri) * 365)} Tage nach dem Tod.`,
      });
    }
    future(indi, xref);

    const marriages = model.familiesAsSpouse(indi).length;
    if (marriages > L.maxMarriages) {
      add({ xref, code: "marriedOften", message: `${marriages} Ehen bzw. Partnerschaften erfasst.` });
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
          add({ xref: sp.xref!, code: "marriageBeforeBirth", message: "Heirat liegt vor der Geburt." });
        } else if (ageMax(b, marr) < L.marriageMin) {
          add({ xref: sp.xref!, code: "marriageTooYoung", message: `Bei der Heirat höchstens ${yearsText(ageMax(b, marr))} alt.` });
        } else if (ageMin(b, marr) > L.marriageMax) {
          add({ xref: sp.xref!, code: "marriageTooOld", message: `Bei der Heirat mindestens ${yearsText(ageMin(b, marr))} alt.` });
        }
      }
      if (marr && d && d.max <= marr.min) {
        add({ xref: sp.xref!, code: "marriageAfterDeath", message: "Heirat liegt nach dem Tod." });
      }
    }

    if (husb && sexOf(husb) === "F") {
      add({ xref: husb.xref!, code: "husbandFemale", message: `Als Ehemann in Familie ${fam.xref} eingetragen, aber weiblich.` });
    }
    if (wife && sexOf(wife) === "M") {
      add({ xref: wife.xref!, code: "husbandFemale", message: `Als Ehefrau in Familie ${fam.xref} eingetragen, aber männlich.` });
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
            message: `Altersunterschied zu ${name(wife)} mindestens ${yearsText(gap)}.`,
          });
        }
      }
      const hs = nameOf(husb).surname.trim().toLowerCase();
      if (hs && hs === nameOf(wife).surname.trim().toLowerCase()) {
        add({
          xref: husb.xref!,
          otherXref: wife.xref!,
          code: "sameSurname",
          message: `Gleicher Nachname wie Partnerin ${name(wife)} (Ehename statt Geburtsname erfasst?).`,
        });
      }
    }

    const allChildren = model.childrenIn(fam);
    // Alters- und Datumsregeln nur für leibliche Kinder (nicht Adoptiv-/Pflegekinder)
    const children = allChildren.filter((ch) => (model.pedigreeIn(ch, fam.xref) ?? "birth") === "birth");
    if (allChildren.length > L.maxChildren && famPerson) {
      add({ xref: famPerson, code: "tooManyChildren", message: `${allChildren.length} Kinder in Familie ${fam.xref}.` });
    }

    for (const parent of spouses) {
      const pb = birthOf(parent);
      const pd = deathOf(parent);
      const female = sexOf(parent) === "F" || childValue(fam, "WIFE") === parent.xref;
      const [minAge, maxAge] = female ? [L.motherMin, L.motherMax] : [L.fatherMin, L.fatherMax];
      const role = female ? "Mutter" : "Vater";

      for (const ch of children) {
        const cb = birthOf(ch);
        if (!cb) continue;
        const base = { xref: ch.xref!, otherXref: parent.xref! };
        if (pb && cb.max <= pb.min) {
          add({ ...base, code: "bornBeforeParent", message: `Vor dem Elternteil ${name(parent)} geboren.` });
          continue;
        }
        if (pb && ageMax(pb, cb) < minAge) {
          add({ ...base, code: "parentTooYoung", message: `${role} ${name(parent)} war bei der Geburt höchstens ${yearsText(ageMax(pb, cb))} alt.` });
        } else if (pb && ageMin(pb, cb) > maxAge) {
          add({ ...base, code: "parentTooOld", message: `${role} ${name(parent)} war bei der Geburt mindestens ${yearsText(ageMin(pb, cb))} alt.` });
        }
        const grace = female ? 0 : L.posthumous;
        if (pd && cb.min >= pd.max + grace) {
          add({ ...base, code: "bornAfterParentDeath", message: `Nach dem Tod von ${role} ${name(parent)} geboren.` });
        }
      }
    }

    if (marr) {
      for (const ch of children) {
        const cb = range(ch, "BIRT");
        if (cb && cb.max <= marr.min) {
          add({ xref: ch.xref!, otherXref: famPerson, code: "bornBeforeMarriage", message: "Vor der Heirat der Eltern geboren." });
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
          message: `Nur ${Math.round(gap * 12)} Monate nach Geschwister ${name(exact[i - 1].c)} geboren.`,
        });
      }
    }
  }

  return issues;
}
