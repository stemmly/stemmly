/**
 * Mögliche Duplikate finden (Plan 2.2; Vorbild: Gramps „Find Possible
 * Duplicate People“). Statt Soundex wird die Kölner Phonetik verwendet, die
 * deutsche Schreibvarianten besser zusammenfasst (Meyer/Maier, Schmidt/Schmitt).
 *
 * Personen werden über den Phonetik-Code des Nachnamens (auch Ehename)
 * vorgruppiert; nur innerhalb einer Gruppe wird paarweise bewertet.
 */

import { localized } from "./i18n";
import { childValue, type GedcomNode } from "./parser";
import { nameOf, sexOf, type GedcomModel, type Sex } from "./model";
import { namesOf } from "./names";
import { birthRange, deathRange, type DateRange } from "./lifedates";

const REASONS_DE = {
  sameGiven: "gleicher Vorname",
  firstGivenOnly: "nur erster Vorname gleich",
  similarGiven: "ähnlicher Vorname",
  sameSurname: "gleicher Nachname",
  similarSurname: "ähnlicher Nachname",
  birthMatches: "Geburt passt",
  birthApart: (years: number) => `Geburt ${years} Jahr(e) auseinander`,
  deathMatches: "Tod passt",
  sameBirthPlace: "gleicher Geburtsort",
  sameParents: "gleiche Eltern",
  sameParent: "gleicher Elternteil",
  spouseSameGiven: "Partner mit gleichem Vornamen",
  siblings: "Geschwister",
  agePlausible: "Alter passt",
  alreadyParent: "schon als Elternteil eingetragen",
  alreadyChild: "schon als Kind eingetragen",
  alreadySpouse: "schon als Partner eingetragen",
};
const REASONS_EN: typeof REASONS_DE = {
  sameGiven: "same given name",
  firstGivenOnly: "only first given name matches",
  similarGiven: "similar given name",
  sameSurname: "same surname",
  similarSurname: "similar surname",
  birthMatches: "birth matches",
  birthApart: (years) => `births ${years} ${years === 1 ? "year" : "years"} apart`,
  deathMatches: "death matches",
  sameBirthPlace: "same birthplace",
  sameParents: "same parents",
  sameParent: "one parent in common",
  spouseSameGiven: "partner with the same given name",
  siblings: "siblings",
  agePlausible: "age fits",
  alreadyParent: "already entered as a parent",
  alreadyChild: "already entered as a child",
  alreadySpouse: "already entered as a partner",
};

// --- Kölner Phonetik --------------------------------------------------------

function prepare(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "s")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]/g, "");
}

/** Kölner Phonetik (Postel 1969) eines Worts, z. B. „Müller“ → „657“. */
export function colognePhonetic(word: string): string {
  const s = prepare(word);
  let raw = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const prev = s[i - 1] ?? "";
    const next = s[i + 1] ?? "";
    let code = "";
    if ("aeijouy".includes(c)) code = "0";
    else if (c === "h") code = "";
    else if (c === "b") code = "1";
    else if (c === "p") code = next === "h" ? "3" : "1";
    else if (c === "d" || c === "t") code = "csz".includes(next) && next ? "8" : "2";
    else if ("fvw".includes(c)) code = "3";
    else if ("gkq".includes(c)) code = "4";
    else if (c === "c") {
      if (i === 0) code = "ahkloqrux".includes(next) && next ? "4" : "8";
      else code = "ahkoqux".includes(next) && next && !"sz".includes(prev) ? "4" : "8";
    } else if (c === "x") code = "ckq".includes(prev) && prev ? "8" : "48";
    else if (c === "l") code = "5";
    else if (c === "m" || c === "n") code = "6";
    else if (c === "r") code = "7";
    else if (c === "s" || c === "z") code = "8";
    raw += code;
  }
  // Gleiche aufeinanderfolgende Ziffern zusammenfassen, dann „0“ außer am Anfang entfernen.
  let collapsed = "";
  for (const d of raw) if (d !== collapsed[collapsed.length - 1]) collapsed += d;
  return collapsed.length ? collapsed[0] + collapsed.slice(1).replace(/0/g, "") : "";
}

const SOUNDEX_CODES: Record<string, string> = {
  b: "1", f: "1", p: "1", v: "1",
  c: "2", g: "2", j: "2", k: "2", q: "2", s: "2", x: "2", z: "2",
  d: "3", t: "3",
  l: "4",
  m: "5", n: "5",
  r: "6",
};

/**
 * Soundex (amerikanische Fassung) eines Worts, z. B. „Weber“ und „Weaver“ →
 * „W160“. Ergänzt die Kölner Phonetik für englische Schreibweisen
 * (ausgewanderte Zweige: Weber/Weaver, Schmidt/Smith, Müller/Miller).
 */
export function soundex(word: string): string {
  const s = prepare(word);
  if (!s) return "";
  let out = s[0].toUpperCase();
  let last = SOUNDEX_CODES[s[0]] ?? "";
  for (let i = 1; i < s.length && out.length < 4; i++) {
    const c = s[i];
    const code = SOUNDEX_CODES[c] ?? "";
    // h und w trennen gleiche Codes nicht, Vokale schon
    if (code && code !== last) out += code;
    if (c !== "h" && c !== "w") last = code;
  }
  return out.padEnd(4, "0");
}

/** Beide Lautcodes eines Worts (Kölner Phonetik und Soundex), für „klingt ähnlich“. */
export function phoneticCodes(word: string): string[] {
  const cologne = colognePhonetic(word);
  const sx = soundex(word);
  return [cologne && `K:${cologne}`, sx && `S:${sx}`].filter(Boolean) as string[];
}

/** Phonetik eines Namens aus mehreren Wörtern („Johann Georg“ → „06 474“). */
export function phoneticName(name: string): string {
  return name
    .split(/[\s\-/]+/)
    .map(colognePhonetic)
    .filter(Boolean)
    .join(" ");
}

const normText = (s: string | undefined) => prepare(s ?? "");

// --- Kandidaten ------------------------------------------------------------

export interface DuplicateCandidate {
  a: string;
  b: string;
  /** 0–100, höher = wahrscheinlicher dieselbe Person. */
  score: number;
  /** Begründungen für die Anzeige. */
  reasons: string[];
}

export interface DuplicateOptions {
  /** Mindestpunktzahl (Standard 60). */
  threshold?: number;
  /** Ignorierte Paare (Schlüssel aus `duplicateKey`). */
  ignored?: Iterable<string>;
}

export const DEFAULT_DUPLICATE_THRESHOLD = 60;

/** Reihenfolgeunabhängiger Schlüssel eines Paars. */
export function duplicateKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

interface Profile {
  xref: string;
  given: string[];
  givenCodes: string[];
  surname: string;
  surnameCodes: string[];
  sex?: Sex;
  birth?: DateRange;
  death?: DateRange;
  birthPlace: string;
  parents: string[];
  spouses: string[];
  famc: Set<string>;
  fams: Set<string>;
}

function firstPlacePart(p: string | undefined): string {
  return normText((p ?? "").split(",")[0]);
}

/** Phonetik-Codes aller Nachnamen (Geburts-, Ehe-, weitere Namen) für die Vorauswahl. */
function surnameCodesOf(node: GedcomNode): string[] {
  const surnames = namesOf(node)
    .flatMap((x) => [x.surname, x.marriedName])
    .filter((s): s is string => !!s && !!s.trim());
  // Kölner Phonetik und zusätzlich Soundex (Weber/Weaver)
  return [...new Set(surnames.flatMap((s) => [phoneticName(s), soundex(s) && `S:${soundex(s)}`]).filter(Boolean))];
}

function profile(model: GedcomModel, node: GedcomNode): Profile {
  const n = nameOf(node);
  const given = n.given.split(/\s+/).filter(Boolean);
  const birthNode = node.children.find((c) => c.tag === "BIRT") ?? node.children.find((c) => c.tag === "CHR" || c.tag === "BAPM");
  return {
    xref: node.xref!,
    given: given.map((g) => normText(g)),
    givenCodes: given.map(colognePhonetic),
    surname: normText(n.surname),
    surnameCodes: surnameCodesOf(node),
    sex: sexOf(node),
    birth: birthRange(node),
    death: deathRange(node),
    birthPlace: firstPlacePart(birthNode ? childValue(birthNode, "PLAC") : undefined),
    parents: model.parentsOf(node).map((p) => phoneticName(nameOf(p).full)),
    spouses: model.familiesAsSpouse(node).flatMap((f) => {
      const sp = model.spouseIn(f, node);
      return sp ? [phoneticName(nameOf(sp).given)] : [];
    }),
    famc: new Set(node.children.filter((c) => c.tag === "FAMC").map((c) => c.value ?? "")),
    fams: new Set(node.children.filter((c) => c.tag === "FAMS").map((c) => c.value ?? "")),
  };
}

/** Abstand zweier Zeiträume in Jahren (0 bei Überlappung). */
function gap(a: DateRange, b: DateRange): number {
  return Math.max(0, a.min - b.max, b.min - a.max);
}

/** Bewertung eines Paars; null = sicher verschiedene Personen. */
function compare(p: Profile, q: Profile): { score: number; reasons: string[] } | null {
  // Nur männlich/weiblich schließen sich aus; „unbekannt“ passt zu beidem
  if (p.sex && q.sex && p.sex !== "U" && q.sex !== "U" && p.sex !== q.sex) return null;
  // Partner voneinander oder Elternteil/Kind → nicht dieselbe Person
  for (const f of p.fams) if (q.fams.has(f) || q.famc.has(f)) return null;
  for (const f of q.fams) if (p.famc.has(f)) return null;
  // Lebenszeiten schließen sich aus
  if (p.birth && q.death && p.birth.min > q.death.max + 1) return null;
  if (q.birth && p.death && q.birth.min > p.death.max + 1) return null;

  let score = 0;
  const reasons: string[] = [];
  const R = localized({ de: REASONS_DE, en: REASONS_EN });

  // Vornamen
  if (p.givenCodes.length && q.givenCodes.length) {
    if (p.givenCodes[0] !== q.givenCodes[0]) return null;
    if (p.given.join(" ") === q.given.join(" ")) {
      score += 40;
      reasons.push(R.sameGiven);
    } else {
      const extra = p.givenCodes.slice(1).filter((c) => q.givenCodes.slice(1).includes(c)).length;
      const bothSeveral = p.givenCodes.length > 1 && q.givenCodes.length > 1;
      // „Johann Albert“ vs. „Johann Everhard“: nur der häufige erste Vorname stimmt
      if (bothSeveral && extra === 0) {
        score += 10;
        reasons.push(R.firstGivenOnly);
      } else {
        score += 30 + 5 * extra;
        reasons.push(R.similarGiven);
      }
    }
  }

  // Nachname (Gruppe ist schon phonetisch gleich)
  if (p.surname && p.surname === q.surname) {
    score += 15;
    reasons.push(R.sameSurname);
  } else {
    score += 8;
    reasons.push(R.similarSurname);
  }

  // Lebensdaten
  if (p.birth && q.birth) {
    const g = gap(p.birth, q.birth);
    if (g === 0) {
      score += 25;
      reasons.push(R.birthMatches);
    } else if (g <= 2) {
      score += 15;
      reasons.push(R.birthApart(Math.round(g) || 1));
    } else if (g > 10) return null;
    else if (g > 5) score -= 20;
  }
  if (p.death && q.death) {
    const g = gap(p.death, q.death);
    if (g === 0) {
      score += 15;
      reasons.push(R.deathMatches);
    } else if (g > 10) score -= 30;
  }

  if (p.birthPlace && p.birthPlace === q.birthPlace) {
    score += 10;
    reasons.push(R.sameBirthPlace);
  }
  const sharedParents = p.parents.filter((x) => q.parents.includes(x)).length;
  if (sharedParents) {
    score += 10 * sharedParents;
    reasons.push(sharedParents > 1 ? R.sameParents : R.sameParent);
  } else if (p.parents.length && q.parents.length) score -= 10;
  if (p.spouses.some((s) => q.spouses.includes(s))) {
    score += 10;
    reasons.push(R.spouseSameGiven);
  }
  // Geschwister: nur bei exakt gleichem Vornamen denkbar (sonst verschiedene
  // Kinder); auch dann oft ein nach frühem Tod nachbenanntes Kind.
  for (const f of p.famc) {
    if (q.famc.has(f)) {
      if (p.given.join(" ") !== q.given.join(" ")) return null;
      score -= 25;
      reasons.push(R.siblings);
    }
  }
  return { score: Math.max(0, Math.min(100, score)), reasons };
}

/**
 * Vergleicht eine Person mit Kandidaten aus einem **anderen** Stammbaum
 * (Austausch in der Familie): dieselbe Bewertung wie bei der Duplikatsuche,
 * aber ohne die Ausschlüsse über gemeinsame Familien — die Kennungen zweier
 * Dateien haben nichts miteinander zu tun.
 */
export function matchAcross(
  model: GedcomModel,
  node: GedcomNode,
  other: GedcomModel,
  candidates: Iterable<GedcomNode> = other.individuals.values(),
): { xref: string; score: number; reasons: string[] }[] {
  const strip = (p: Profile): Profile => ({ ...p, famc: new Set(), fams: new Set() });
  const p = strip(profile(model, node));
  if (!p.givenCodes.length && !p.surnameCodes.length) return [];
  const out: { xref: string; score: number; reasons: string[] }[] = [];
  for (const cand of candidates) {
    const q = strip(profile(other, cand));
    // wie die Vorauswahl der Duplikatsuche: ein Nachname muss ähnlich klingen
    const sameBlock = p.surnameCodes.length ? p.surnameCodes.some((c) => q.surnameCodes.includes(c)) : q.surnameCodes.length === 0;
    if (!sameBlock) continue;
    const r = compare(p, q);
    if (r && r.score > 0) out.push({ xref: q.xref, score: r.score, reasons: r.reasons });
  }
  return out.sort((a, b) => b.score - a.score || a.xref.localeCompare(b.xref));
}

/** Mögliche Duplikate, wahrscheinlichste zuerst. */
export function findDuplicates(model: GedcomModel, opts: DuplicateOptions = {}): DuplicateCandidate[] {
  const threshold = opts.threshold ?? DEFAULT_DUPLICATE_THRESHOLD;
  const ignored = new Set(opts.ignored ?? []);
  const blocks = new Map<string, Profile[]>();
  for (const node of model.individuals.values()) {
    const p = profile(model, node);
    if (!p.givenCodes.length && !p.surnameCodes.length) continue;
    for (const code of p.surnameCodes.length ? p.surnameCodes : ["?"]) {
      if (!blocks.has(code)) blocks.set(code, []);
      blocks.get(code)!.push(p);
    }
  }
  const seen = new Set<string>();
  const out: DuplicateCandidate[] = [];
  for (const block of blocks.values()) {
    for (let i = 0; i < block.length; i++) {
      for (let j = i + 1; j < block.length; j++) {
        const key = duplicateKey(block[i].xref, block[j].xref);
        if (seen.has(key)) continue;
        seen.add(key);
        if (ignored.has(key)) continue;
        const r = compare(block[i], block[j]);
        if (r && r.score >= threshold) {
          const [a, b] = key.split("|");
          out.push({ a, b, score: r.score, reasons: r.reasons });
        }
      }
    }
  }
  return out.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a));
}

// --- Hinweis beim Anlegen ---------------------------------------------------

/** Was beim Anlegen über die neue Person bekannt ist. */
export interface PersonDraft {
  given: string;
  surname: string;
  sex?: Sex;
}

/** Als was die neue Person eingetragen wird, und bei wem. */
export interface DraftRelation {
  kind: "parent" | "child" | "spouse";
  /** Xref der Person, an die die neue angehängt wird. */
  of: string;
}

export interface ExistingMatch {
  xref: string;
  score: number;
  reasons: string[];
  /** Steht die Person schon in genau dieser Beziehung? */
  linked: boolean;
}

/**
 * Mindestpunktzahl für den Hinweis beim Anlegen: bewusst höher als in der
 * Duplikatsuche gemessen an dem, was bekannt ist (nur Namen). Gleicher Vor-
 * und Nachname ergeben 55, ein ähnlicher Vorname braucht ein passendes Alter.
 */
export const NEW_PERSON_HINT_THRESHOLD = 55;

/** Altersabstand zwischen Eltern und Kind in Jahren. */
const PARENT_AGE = { min: 12, max: 75 };
/** Größter Altersunterschied zwischen Partnern. */
const SPOUSE_GAP = 30;

/**
 * Personen, die es vermutlich schon gibt, bevor eine neue angelegt wird
 * („Karl Wegener, * 1925, gibt es schon“). Ohne Vor- **und** Nachnamen gibt
 * es keinen Hinweis. Mit `relation` zählt, ob das Alter zur Beziehung passt;
 * wer dafür sicher zu alt oder zu jung ist, fällt heraus.
 */
export function existingMatches(
  model: GedcomModel,
  draft: PersonDraft,
  relation?: DraftRelation,
  opts: { threshold?: number; limit?: number } = {},
): ExistingMatch[] {
  const threshold = opts.threshold ?? NEW_PERSON_HINT_THRESHOLD;
  const given = draft.given.split(/\s+/).filter(Boolean);
  const surname = draft.surname.trim();
  if (!given.length || !surname || prepare(given.join("")).length < 2) return [];

  const anchor = relation ? model.individual(relation.of) : undefined;
  const p: Profile = {
    xref: "",
    given: given.map((g) => normText(g)),
    givenCodes: given.map(colognePhonetic),
    surname: normText(surname),
    surnameCodes: [...new Set([phoneticName(surname), soundex(surname) && `S:${soundex(surname)}`].filter(Boolean))],
    sex: draft.sex,
    birthPlace: "",
    // Die künftigen Eltern bzw. der künftige Partner zählen wie in der Duplikatsuche
    parents: anchor && relation?.kind === "child" ? [phoneticName(nameOf(anchor).full)] : [],
    spouses: anchor && relation?.kind === "spouse" ? [phoneticName(nameOf(anchor).given)] : [],
    famc: new Set(),
    fams: new Set(),
  };
  const R = localized({ de: REASONS_DE, en: REASONS_EN });
  const anchorBirth = anchor ? birthRange(anchor) : undefined;
  const anchorDeath = anchor ? deathRange(anchor) : undefined;
  const linkedSet = new Set(
    !anchor
      ? []
      : relation!.kind === "parent"
        ? model.parentFamiliesOf(anchor).flatMap((pf) => model.parentsIn(pf.fam)).map((x) => x.xref!)
        : relation!.kind === "child"
          ? model.childrenOfPerson(anchor).map((x) => x.xref!)
          : model.familiesAsSpouse(anchor).flatMap((f) => model.spouseIn(f, anchor)?.xref ?? []),
  );

  const out: ExistingMatch[] = [];
  for (const node of model.individuals.values()) {
    if (anchor && node.xref === anchor.xref) continue;
    // Vorauswahl wie in der Duplikatsuche: ein Nachname muss ähnlich klingen
    if (!surnameCodesOf(node).some((c) => p.surnameCodes.includes(c))) continue;
    const q = { ...profile(model, node), famc: new Set<string>(), fams: new Set<string>() };
    const r = compare(p, q);
    if (!r) continue;
    // Nur der erste von mehreren Vornamen stimmt: zu schwach für einen Hinweis
    if (r.reasons.includes(R.firstGivenOnly)) continue;
    let score = r.score;
    const reasons = [...r.reasons];

    if (anchor && relation) {
      if (!agePlausible(relation.kind, anchorBirth, anchorDeath, q.birth, q.death)) continue;
      if (anchorBirth && q.birth) {
        score += 10;
        reasons.push(R.agePlausible);
      }
    }
    const linked = linkedSet.has(node.xref!);
    if (linked) {
      score += 20;
      reasons.push(relation!.kind === "parent" ? R.alreadyParent : relation!.kind === "child" ? R.alreadyChild : R.alreadySpouse);
    }
    score = Math.min(100, score);
    if (score >= threshold) out.push({ xref: node.xref!, score, reasons, linked });
  }
  out.sort((a, b) => b.score - a.score || a.xref.localeCompare(b.xref));
  return opts.limit ? out.slice(0, opts.limit) : out;
}

/** Passt das Alter eines Kandidaten zur Beziehung? Unbekanntes passt immer. */
function agePlausible(
  kind: DraftRelation["kind"],
  anchorBirth: DateRange | undefined,
  anchorDeath: DateRange | undefined,
  birth: DateRange | undefined,
  death: DateRange | undefined,
): boolean {
  if (kind === "parent") {
    if (anchorBirth && birth && (birth.max < anchorBirth.min - PARENT_AGE.max || birth.min > anchorBirth.max - PARENT_AGE.min)) return false;
    // Ein Vater kann kurz vor der Geburt sterben, sonst lebt ein Elternteil noch
    if (anchorBirth && death && death.max < anchorBirth.min - 1) return false;
  } else if (kind === "child") {
    if (anchorBirth && birth && (birth.min > anchorBirth.max + PARENT_AGE.max || birth.max < anchorBirth.min + PARENT_AGE.min)) return false;
    if (anchorDeath && birth && birth.min > anchorDeath.max + 1) return false;
  } else {
    if (anchorBirth && birth && gap(anchorBirth, birth) > SPOUSE_GAP) return false;
    if (anchorBirth && death && death.max < anchorBirth.min + PARENT_AGE.min) return false;
    if (anchorDeath && birth && birth.min > anchorDeath.max - PARENT_AGE.min) return false;
  }
  return true;
}
