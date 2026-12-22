/**
 * Typisierte Sicht auf den GEDCOM-Zeilenbaum. Alle Klassen/Funktionen hier
 * lesen nur aus dem Baum (bzw. mutieren ihn in Ausbaustufe 2) — die Daten
 * selbst leben ausschließlich im Baum, damit der Round-Trip verlustfrei bleibt.
 */

import {
  child,
  childrenOf,
  childValue,
  decodeValue,
  type GedcomFile,
  type GedcomNode,
} from "./parser";
import { dateSortKey, formatDate, parseGedcomDate, yearOf, type GedcomDate } from "./dates";
import { fullText } from "./notes";
import { parseNameNode, type PersonName } from "./names";
import { localized } from "./i18n";
import { cropOf, type Crop } from "./crop";
import { isImageMedia, photoKey } from "./media-file";
export type { PersonName } from "./names";

export const EVENT_LABELS_DE: Record<string, string> = {
  // Personenereignisse
  BIRT: "Geburt",
  CHR: "Taufe",
  BAPM: "Taufe",
  CHRA: "Erwachsenentaufe",
  ADOP: "Adoption",
  BLES: "Segnung",
  BARM: "Bar Mizwa",
  BASM: "Bat Mizwa",
  FCOM: "Erstkommunion",
  CONF: "Konfirmation/Firmung",
  ORDN: "Ordination/Weihe",
  GRAD: "Abschluss",
  RETI: "Ruhestand",
  NATU: "Einbürgerung",
  IMMI: "Einwanderung",
  EMIG: "Auswanderung",
  CENS: "Volkszählung",
  WILL: "Testament",
  PROB: "Testamentseröffnung",
  DEAT: "Tod",
  BURI: "Bestattung",
  CREM: "Einäscherung",
  // Familienereignisse
  ENGA: "Verlobung",
  MARB: "Aufgebot",
  MARC: "Ehevertrag",
  MARL: "Heiratserlaubnis",
  MARS: "Ehevereinbarung",
  MARR: "Heirat",
  DIVF: "Scheidungsantrag",
  DIV: "Scheidung",
  ANUL: "Annullierung",
  // Merkmale
  OCCU: "Beruf",
  EDUC: "Ausbildung",
  TITL: "Titel",
  RESI: "Wohnort",
  RELI: "Religion",
  NATI: "Nationalität/Herkunft",
  CAST: "Stand/Kaste",
  PROP: "Besitz",
  DSCR: "Beschreibung",
  NCHI: "Anzahl Kinder",
  NMR: "Anzahl Ehen",
  IDNO: "Kennnummer",
  SSN: "Sozialversicherungsnummer",
  FACT: "Merkmal",
  EVEN: "Ereignis",
};

export const EVENT_LABELS_EN: Record<keyof typeof EVENT_LABELS_DE, string> = {
  BIRT: "Birth",
  CHR: "Christening",
  BAPM: "Baptism",
  CHRA: "Adult christening",
  ADOP: "Adoption",
  BLES: "Blessing",
  BARM: "Bar Mitzvah",
  BASM: "Bat Mitzvah",
  FCOM: "First communion",
  CONF: "Confirmation",
  ORDN: "Ordination",
  GRAD: "Graduation",
  RETI: "Retirement",
  NATU: "Naturalization",
  IMMI: "Immigration",
  EMIG: "Emigration",
  CENS: "Census",
  WILL: "Will",
  PROB: "Probate",
  DEAT: "Death",
  BURI: "Burial",
  CREM: "Cremation",
  ENGA: "Engagement",
  MARB: "Marriage banns",
  MARC: "Marriage contract",
  MARL: "Marriage license",
  MARS: "Marriage settlement",
  MARR: "Marriage",
  DIVF: "Divorce filed",
  DIV: "Divorce",
  ANUL: "Annulment",
  OCCU: "Occupation",
  EDUC: "Education",
  TITL: "Title",
  RESI: "Residence",
  RELI: "Religion",
  NATI: "Nationality",
  CAST: "Caste",
  PROP: "Property",
  DSCR: "Physical description",
  NCHI: "Number of children",
  NMR: "Number of marriages",
  IDNO: "ID number",
  SSN: "Social Security number",
  FACT: "Fact",
  EVEN: "Event",
};

/** Bezeichnungen der Ereignisse/Merkmale in der aktuellen Sprache. */
export function eventLabels(): Record<string, string> {
  return localized({ de: EVENT_LABELS_DE, en: EVENT_LABELS_EN });
}

/** Tags, die in der Detailansicht als Ereignis/Fakt gelistet werden. */
export const EVENT_TAGS = Object.keys(EVENT_LABELS_DE);

/** Ereignisse, die an einer Familie (FAM) stehen. */
export const FAMILY_EVENT_TAGS = ["ENGA", "MARB", "MARC", "MARL", "MARS", "MARR", "DIVF", "DIV", "ANUL", "CENS", "RESI", "NCHI", "EVEN"];

/** Ereignisse und Merkmale einer Person (Auswahl im Editor). */
export const INDIVIDUAL_EVENT_TAGS = EVENT_TAGS.filter(
  (t) => !["ENGA", "MARB", "MARC", "MARL", "MARS", "MARR", "DIVF", "DIV", "ANUL"].includes(t),
);

/**
 * Ereignisse ohne eigene Beschreibung (der Zeilenwert ist höchstens „Y“);
 * bei allen anderen fragt der Editor eine Beschreibung ab (Beruf, Titel …).
 */
export const EVENTS_WITHOUT_DETAIL = new Set([
  "BIRT", "CHR", "BAPM", "CHRA", "DEAT", "BURI", "CREM", "BLES", "BARM", "BASM", "FCOM", "CONF",
  "ENGA", "MARB", "MARC", "MARL", "MARS", "MARR", "DIVF", "DIV", "ANUL", "WILL", "PROB", "NATU",
  "IMMI", "EMIG", "RETI", "ADOP",
]);


/**
 * Art der Eltern-Kind-Beziehung (`FAMC`/`PEDI`): leiblich, adoptiert, Pflege,
 * Siegelung (HLT-Kirche) — fehlt die Angabe, gilt „leiblich“.
 */
export type Pedigree = "birth" | "adopted" | "foster" | "sealing";

export const PEDIGREE_LABELS_DE: Record<Pedigree, string> = {
  birth: "leiblich",
  adopted: "adoptiert",
  foster: "Pflegekind",
  sealing: "gesiegelt (HLT)",
};

export const PEDIGREE_LABELS_EN: Record<Pedigree, string> = {
  birth: "biological",
  adopted: "adopted",
  foster: "foster child",
  sealing: "sealed (LDS)",
};

export function pedigreeLabels(): Record<Pedigree, string> {
  return localized({ de: PEDIGREE_LABELS_DE, en: PEDIGREE_LABELS_EN });
}

/** Überschrift der Elternfamilie aus Sicht des Kindes. */
export const PARENTS_HEADING_DE: Record<Pedigree, string> = {
  birth: "Leibliche Eltern",
  adopted: "Adoptiveltern",
  foster: "Pflegeeltern",
  sealing: "Eltern (Siegelung)",
};

export const PARENTS_HEADING_EN: Record<Pedigree, string> = {
  birth: "Biological parents",
  adopted: "Adoptive parents",
  foster: "Foster parents",
  sealing: "Parents (sealing)",
};

export function parentsHeadings(): Record<Pedigree, string> {
  return localized({ de: PARENTS_HEADING_DE, en: PARENTS_HEADING_EN });
}

export interface ParentFamily {
  fam: GedcomNode;
  /** Der FAMC-Knoten an der Person. */
  famc: GedcomNode;
  pedi: Pedigree;
  /** Ausdrücklich als bevorzugt markiert (`_PRIMARY Y`). */
  primary: boolean;
}

/** Welche Elternfamilie: bevorzugte (Anzeige) oder leibliche (Rechnungen). */
export type ParentKind = "preferred" | "birth";

export interface EventInfo {
  node: GedcomNode;
  tag: string;
  label: string;
  /** Untertyp aus TYPE bzw. Wert hinter EVEN/OCCU usw. */
  detail?: string;
  date?: GedcomDate;
  dateText?: string;
  place?: string;
  sortKey: number;
}

export interface MediaInfo {
  node: GedcomNode;
  url: string;
  form?: string;
  title?: string;
  primary: boolean;
  /** Ausschnitt, auf dem die Person zu sehen ist (Gruppenfoto). */
  crop?: Crop;
}

export interface CitationInfo {
  node: GedcomNode;
  sourceXref?: string;
  sourceTitle?: string;
  page?: string;
  /** Vertrauensstufe 0–3; andere Werte (MyHeritage schreibt 4) gelten als nicht bewertet. */
  quality?: string;
  /** Aus dem Online-Stammbaum anderer (`isForeignTree`); die Vertrauensstufe sagt dann nichts. */
  foreignTree: boolean;
  text?: string;
  /** Datum des Eintrags (DATA/DATE). */
  date?: string;
  note?: string;
  /** Belege am Zitat selbst (Scan der Urkunde, Kirchenbuchseite, PDF). */
  media: MediaInfo[];
}

export class GedcomModel {
  readonly file: GedcomFile;
  readonly individuals = new Map<string, GedcomNode>();
  readonly families = new Map<string, GedcomNode>();
  readonly sources = new Map<string, GedcomNode>();
  readonly repositories = new Map<string, GedcomNode>();
  /** Gemeinsame Notiz-Datensätze (`0 @N1@ NOTE …`). */
  readonly notes = new Map<string, GedcomNode>();
  /** Medien-Datensätze (`0 @O1@ OBJE`), auf die Personen verweisen können. */
  readonly mediaRecords = new Map<string, GedcomNode>();
  private evidence?: Set<string>;

  /**
   * Dateien (`photoKey`), die an einem Zitat hängen – als Beleg, nicht als
   * Foto der Person. Stand beim ersten Abruf, wie alle Verzeichnisse hier.
   */
  get evidenceMedia(): Set<string> {
    if (this.evidence) return this.evidence;
    const out = new Set<string>();
    const walk = (node: GedcomNode) => {
      for (const c of node.children) {
        if (c.tag === "SOUR") for (const m of mediaOf(c, this)) out.add(photoKey(m.url));
        walk(c);
      }
    };
    for (const r of this.file.records) if (r.tag !== "HEAD") walk(r);
    return (this.evidence = out);
  }

  constructor(file: GedcomFile) {
    this.file = file;
    for (const r of file.records) {
      if (!r.xref) continue;
      if (r.tag === "INDI") this.individuals.set(r.xref, r);
      else if (r.tag === "FAM") this.families.set(r.xref, r);
      else if (r.tag === "SOUR") this.sources.set(r.xref, r);
      else if (r.tag === "REPO") this.repositories.set(r.xref, r);
      else if (r.tag === "NOTE") this.notes.set(r.xref, r);
      else if (r.tag === "OBJE") this.mediaRecords.set(r.xref, r);
    }
  }

  individual(xref: string | undefined): GedcomNode | undefined {
    return xref ? this.individuals.get(xref) : undefined;
  }

  family(xref: string | undefined): GedcomNode | undefined {
    return xref ? this.families.get(xref) : undefined;
  }

  /**
   * Alle Elternfamilien einer Person in Dateireihenfolge, mit Art der
   * Beziehung. Ohne `PEDI` zählt ein ADOP-Ereignis mit Verweis auf die
   * Familie als Adoption, sonst gilt „leiblich“.
   */
  parentFamiliesOf(indi: GedcomNode): ParentFamily[] {
    const adoptedIn = new Set(
      childrenOf(indi, "ADOP")
        .map((ev) => childValue(ev, "FAMC"))
        .filter((x): x is string => !!x),
    );
    const out: ParentFamily[] = [];
    for (const famc of childrenOf(indi, "FAMC")) {
      const xref = famc.value === undefined ? undefined : decodeValue(famc.value);
      const fam = this.family(xref);
      if (!fam || out.some((p) => p.fam === fam)) continue;
      const raw = childValue(famc, "PEDI")?.trim().toLowerCase();
      const pedi: Pedigree =
        raw === "adopted" || raw === "foster" || raw === "sealing" || raw === "birth"
          ? raw
          : adoptedIn.has(xref!)
            ? "adopted"
            : "birth";
      const primary = /^y/i.test(childValue(famc, "_PRIMARY") ?? "");
      out.push({ fam, famc, pedi, primary });
    }
    return out;
  }

  /**
   * Elternfamilie: „preferred“ = mit `_PRIMARY` markiert, sonst die erste
   * leibliche, sonst die erste; „birth“ = die erste leibliche. `choose`
   * (Familien-Xref) wählt eine bestimmte Familie, falls sie dazugehört.
   */
  parentFamily(indi: GedcomNode, kind: ParentKind = "preferred", choose?: string): GedcomNode | undefined {
    const all = this.parentFamiliesOf(indi);
    if (choose) {
      const chosen = all.find((p) => p.fam.xref === choose);
      if (chosen) return chosen.fam;
    }
    if (kind === "birth") return all.find((p) => p.pedi === "birth")?.fam;
    return (all.find((p) => p.primary) ?? all.find((p) => p.pedi === "birth") ?? all[0])?.fam;
  }

  /** Partner einer Familie (Vater zuerst). */
  parentsIn(fam: GedcomNode | undefined): GedcomNode[] {
    if (!fam) return [];
    return [childValue(fam, "HUSB"), childValue(fam, "WIFE")]
      .map((x) => this.individual(x))
      .filter((p): p is GedcomNode => p !== undefined);
  }

  /**
   * Eltern einer Person, Vater zuerst: aus der bevorzugten Elternfamilie
   * (Anzeige) bzw. mit `kind = "birth"` nur leibliche Eltern (Plausibilität,
   * Lebend-Erkennung, Blutsverwandtschaft).
   */
  parentsOf(indi: GedcomNode, kind: ParentKind = "preferred", choose?: string): GedcomNode[] {
    return this.parentsIn(this.parentFamily(indi, kind, choose));
  }

  /** Art der Beziehung eines Kindes zu einer Familie (undefined = kein Kind dort). */
  pedigreeIn(indi: GedcomNode, famXref: string | undefined): Pedigree | undefined {
    return this.parentFamiliesOf(indi).find((p) => p.fam.xref === famXref)?.pedi;
  }

  /** Familien, in denen die Person Partner ist (FAMS), in Dateireihenfolge. */
  familiesAsSpouse(indi: GedcomNode): GedcomNode[] {
    return childrenOf(indi, "FAMS")
      .map((n) => this.family(n.value === undefined ? undefined : decodeValue(n.value)))
      .filter((f): f is GedcomNode => f !== undefined);
  }

  spouseIn(fam: GedcomNode, indi: GedcomNode): GedcomNode | undefined {
    const husb = childValue(fam, "HUSB");
    const wife = childValue(fam, "WIFE");
    const other = husb === indi.xref ? wife : husb;
    return this.individual(other);
  }

  childrenIn(fam: GedcomNode): GedcomNode[] {
    return childrenOf(fam, "CHIL")
      .map((n) => this.individual(n.value === undefined ? undefined : decodeValue(n.value)))
      .filter((c): c is GedcomNode => c !== undefined);
  }

  /** Kinder aus allen Partnerfamilien; mit `kind = "birth"` nur leibliche. */
  childrenOfPerson(indi: GedcomNode, kind: "all" | "birth" = "all"): GedcomNode[] {
    return this.familiesAsSpouse(indi).flatMap((f) =>
      this.childrenIn(f).filter((c) => kind === "all" || (this.pedigreeIn(c, f.xref) ?? "birth") === "birth"),
    );
  }

  /** Geschwister aus der bevorzugten (bzw. leiblichen) Elternfamilie. */
  siblingsOf(indi: GedcomNode, kind: ParentKind = "preferred"): GedcomNode[] {
    const fam = this.parentFamily(indi, kind);
    if (!fam) return [];
    return this.childrenIn(fam).filter((c) => c.xref !== indi.xref);
  }
}

/** Hauptname (erster `NAME`) einer Person; alle Namen: `namesOf`. */
export function nameOf(indi: GedcomNode): PersonName {
  return parseNameNode(child(indi, "NAME"));
}

/** Geschlecht: männlich, weiblich, ausdrücklich unbekannt (`U`). */
export type Sex = "M" | "F" | "U";

export const SEX_LABELS_DE: Record<Sex, string> = { M: "männlich", F: "weiblich", U: "unbekannt" };
export const SEX_LABELS_EN: Record<Sex, string> = { M: "male", F: "female", U: "unknown" };

export function sexLabels(): Record<Sex, string> {
  return localized({ de: SEX_LABELS_DE, en: SEX_LABELS_EN });
}

/** Geschlecht laut `SEX`; undefined = keine (gültige) Angabe. */
export function sexOf(indi: GedcomNode): Sex | undefined {
  const s = childValue(indi, "SEX")?.trim().toUpperCase();
  return s === "M" || s === "F" || s === "U" ? s : undefined;
}

function eventFromNode(node: GedcomNode): EventInfo {
  const tag = node.tag;
  const dateRaw = childValue(node, "DATE");
  const date = dateRaw ? parseGedcomDate(dateRaw) : undefined;
  // Bei Attributen (OCCU, RELI, DSCR …) steht der Inhalt im Zeilenwert selbst.
  const ownValue = node.value !== undefined ? decodeValue(node.value) : undefined;
  const detail =
    childValue(node, "TYPE") ?? (ownValue && ownValue !== "Y" ? ownValue : undefined);
  return {
    node,
    tag,
    label: eventLabels()[tag] ?? tag,
    detail,
    date,
    dateText: date ? formatDate(date) : undefined,
    place: childValue(node, "PLAC"),
    sortKey: (date && dateSortKey(date)) ?? Number.MAX_SAFE_INTEGER,
  };
}

/** Alle Ereignisse/Fakten einer Person oder Familie, chronologisch sortiert. */
export function eventsOf(node: GedcomNode): EventInfo[] {
  return node.children
    .filter((c) => EVENT_TAGS.includes(c.tag))
    .map(eventFromNode)
    .sort((a, b) => a.sortKey - b.sortKey);
}

/** Bezeichnungen bekannter eigener Ereignisse anderer Programme (Kennzeichen mit Unterstrich). */
export const CUSTOM_EVENT_LABELS_DE: Record<string, string> = {
  _MILT: "Militärdienst",
};

export const CUSTOM_EVENT_LABELS_EN: Record<keyof typeof CUSTOM_EVENT_LABELS_DE, string> = {
  _MILT: "Military service",
};

/**
 * Herstellerangaben mit Datum, die keine Ereignisse sind: aus GEDCOM 7
 * übernommen `_CREA` (angelegt am) und `_NO` (hat nachweislich nicht
 * stattgefunden, z. B. „nie verheiratet“).
 */
const NOT_CUSTOM_EVENTS = new Set(["_CREA", "_NO"]);

/**
 * Eigene Ereignisse anderer Programme, z. B. `_MILT` (Militärdienst) aus
 * Ancestry: Kennzeichen mit Unterstrich, die wie ein Ereignis aufgebaut sind
 * (mit Datum oder Ort) oder deren Bedeutung bekannt ist. Sie bleiben beim
 * Speichern unverändert erhalten und werden nur angezeigt; Unbekannte
 * tragen ihr Kennzeichen als Bezeichnung (z. B. „_DCAUSE“).
 */
export function customEventsOf(node: GedcomNode): EventInfo[] {
  const labels = localized({ de: CUSTOM_EVENT_LABELS_DE, en: CUSTOM_EVENT_LABELS_EN });
  return node.children
    .filter((c) => /^_[A-Z0-9]+$/i.test(c.tag) && !NOT_CUSTOM_EVENTS.has(c.tag) && (labels[c.tag] !== undefined || child(c, "DATE") !== undefined || child(c, "PLAC") !== undefined))
    .map((c) => ({ ...eventFromNode(c), label: labels[c.tag] ?? c.tag }))
    .sort((a, b) => a.sortKey - b.sortKey);
}

export function eventOf(node: GedcomNode, tag: string): EventInfo | undefined {
  const c = child(node, tag);
  return c ? eventFromNode(c) : undefined;
}

export function birthYearOf(indi: GedcomNode): number | undefined {
  const d = eventOf(indi, "BIRT")?.date;
  return d ? yearOf(d) : undefined;
}

export function deathYearOf(indi: GedcomNode): number | undefined {
  const d = eventOf(indi, "DEAT")?.date;
  return d ? yearOf(d) : undefined;
}

/** Kompakte Lebensdaten, z. B. "1909–1966", "* 1979" oder "". */
export function lifespanOf(indi: GedcomNode): string {
  const b = birthYearOf(indi);
  const d = deathYearOf(indi);
  const dead = d !== undefined || child(indi, "DEAT") !== undefined;
  if (b !== undefined && d !== undefined) return `${b}–${d}`;
  if (b !== undefined) return dead ? `${b}–†` : `* ${b}`;
  if (d !== undefined) return `† ${d}`;
  return "";
}

/**
 * Fotos und andere Medien eines Knotens: eingebettet (`1 OBJE` / `2 FILE …`)
 * oder, mit `model`, als Verweis auf einen Medien-Datensatz (`1 OBJE @O1@`,
 * so schreiben es GEDCOM 7 und viele Programme). `node` ist immer die
 * Angabe an der Person, damit Hauptfoto und Entfernen dort ansetzen.
 */
export function mediaOf(node: GedcomNode, model?: GedcomModel): MediaInfo[] {
  return childrenOf(node, "OBJE")
    .map((o) => {
      const record = o.value?.startsWith("@") ? model?.mediaRecords.get(o.value) : undefined;
      const holder = record ?? o;
      const file = child(holder, "FILE");
      return {
        node: o,
        url: file?.value === undefined ? "" : decodeValue(file.value),
        // 5.5: FORM neben FILE; 5.5.1 und GEDCOM 7: FORM unter FILE
        form: childValue(holder, "FORM") ?? (file && childValue(file, "FORM")),
        title: childValue(o, "TITL") ?? childValue(holder, "TITL") ?? (file && childValue(file, "TITL")),
        primary: childValue(o, "_PRIM") === "Y" || (!!record && childValue(record, "_PRIM") === "Y"),
        crop: cropOf(o),
      };
    })
    .filter((m) => m.url !== "");
}

/**
 * Porträt: das Hauptfoto, sonst das erste Foto. Dokumente (PDF) scheiden aus;
 * ein Bild, das auch an einem Zitat hängt, ist ein Beleg und wird nur mit
 * ausdrücklichem `_PRIM Y` zum Porträt.
 */
export function primaryPhotoOf(indi: GedcomNode, model?: GedcomModel): MediaInfo | undefined {
  const media = mediaOf(indi, model).filter((m) => isImageMedia(m.url, m.form));
  if (media.length === 0) return undefined;
  return media.find((m) => m.primary) ?? media.find((m) => !model?.evidenceMedia.has(photoKey(m.url)));
}

/**
 * Medien eines Knotens getrennt nach Fotos und Unterlagen: Unterlagen sind
 * Dokumente und Bilder, die auch an einem Zitat hängen (und nicht
 * ausdrücklich Hauptfoto sind).
 */
export function sortedMediaOf(node: GedcomNode, model: GedcomModel): { photos: MediaInfo[]; documents: MediaInfo[] } {
  const photos: MediaInfo[] = [];
  const documents: MediaInfo[] = [];
  for (const m of mediaOf(node, model)) {
    const photo = isImageMedia(m.url, m.form) && (m.primary || !model.evidenceMedia.has(photoKey(m.url)));
    (photo ? photos : documents).push(m);
  }
  return { photos, documents };
}

/**
 * Notizen eines Knotens. Mit `model` werden Verweise auf gemeinsame
 * Notiz-Datensätze (`1 NOTE @N1@`) zu deren Text aufgelöst.
 */
export function notesOf(node: GedcomNode, model?: GedcomModel): string[] {
  return childrenOf(node, "NOTE")
    .map((n) => {
      const v = n.value === undefined ? undefined : decodeValue(n.value);
      if (v && /^@[^@#][^@]*@$/.test(v)) {
        const rec = model?.notes.get(v);
        return rec ? fullText(rec) : model ? "" : v;
      }
      return fullText(n);
    })
    // Aufgaben („Aufgabe: …“, tasks.ts) und Geschichten („Geschichte: …“, stories.ts) sind keine Notizen
    .filter((t) => t && !/^\s*(aufgabe|task|todo|to-do|erledigt|done|geschichte|story)\s*:/i.test(t));
}

/** Gültige Vertrauensstufe (QUAY 0–3) eines Zitats. */
export function ratingOf(citation: GedcomNode): string | undefined {
  const q = childValue(citation, "QUAY")?.trim();
  return q && /^[0-3]$/.test(q) ? q : undefined;
}

/**
 * Quelle ist ein Online-Stammbaum anderer Leute. MyHeritage kennzeichnet sie
 * (`Smart Matching`, `Discovery`) und bewertet sie trotzdem mit 3 = primär.
 * `Collection` umfasst Register und Stammbäume, bleibt also außen vor.
 */
export function isForeignTree(source: GedcomNode): boolean {
  return /^(smart matching|discovery)$/i.test(childValue(source, "_TYPE")?.trim() ?? "");
}

/** Quellenzitate eines Knotens (Person, Familie oder einzelnes Ereignis). */
export function citationsOf(model: GedcomModel, node: GedcomNode): CitationInfo[] {
  return childrenOf(node, "SOUR").map((s) => {
    const xref = s.value !== undefined ? decodeValue(s.value) : undefined;
    const source = xref ? model.sources.get(xref) : undefined;
    const data = child(s, "DATA");
    const textNode = data && child(data, "TEXT");
    const noteNode = child(s, "NOTE");
    return {
      node: s,
      sourceXref: xref,
      sourceTitle: source ? childValue(source, "TITL") : undefined,
      page: childValue(s, "PAGE"),
      quality: ratingOf(s),
      foreignTree: !!source && isForeignTree(source),
      text: textNode ? fullText(textNode) : undefined,
      date: data ? childValue(data, "DATE") : undefined,
      note: noteNode ? fullText(noteNode) : undefined,
      media: mediaOf(s, model),
    };
  });
}
