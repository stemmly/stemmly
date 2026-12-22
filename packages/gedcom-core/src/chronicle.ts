/**
 * Familienchronik als Buch: Inhalt eines druckfertigen Buchs über die
 * Vorfahren oder Nachkommen einer Person – Kapitel je Generation, Personen
 * mit Porträt, Lebensdaten, Familie, Geschichten und Fotos, dazu
 * Quellenverzeichnis, Namens- und Ortsregister, Ahnentafel und Zeitleiste.
 *
 * Liefert nur die Struktur; Satz und Seitenzahlen macht die Oberfläche
 * (`chronicle-pdf.ts`). Lebende Personen werden vorher wie beim Weitergeben
 * anonymisiert oder entfernt (`privatize`).
 */

import { localized } from "./i18n";
import { parseGedcom, type GedcomNode } from "./parser";
import {
  GedcomModel,
  citationsOf,
  eventsOf,
  lifespanOf,
  sortedMediaOf,
  nameOf,
  notesOf,
  primaryPhotoOf,
  sexOf,
  type EventInfo,
} from "./model";
import { surnameSortKey } from "./names";
import { livingPersons, privatize } from "./privacy";
import { storiesOf, storyPlainText } from "./stories";
import { ancestorEntries, descendantEntries, generationLabel } from "./reports";
import { timelineOf, timelineRoleLabels } from "./timeline";
import { photoKey } from "./media-file";
import type { Crop } from "./crop";

export type ChronicleScope = "ancestors" | "descendants";

export interface ChronicleOptions {
  root: string;
  scope: ChronicleScope;
  generations: number;
  /** Lebende Personen: anonymisieren (Struktur bleibt), weglassen oder mit allen Angaben (nur für den privaten Gebrauch). */
  living: "anonymize" | "remove" | "keep";
  stories?: boolean;
  photos?: boolean;
  notes?: boolean;
  sources?: boolean;
  /** Zeitleiste der Ausgangsperson (mit Weltgeschehen) als eigenes Kapitel. */
  timeline?: boolean;
  /** Ahnentafel der Ausgangsperson als Bildseite: Anzahl Generationen (0 = keine). */
  pedigreeGenerations?: number;
  title?: string;
  /** Aktuelles Jahr (Lebend-Erkennung, Tests). */
  nowYear?: number;
}

export interface ChroniclePhoto {
  url: string;
  title?: string;
  crop?: Crop;
}

export interface ChronicleEvent {
  label: string;
  detail?: string;
  date?: string;
  place?: string;
  /** Nummern im Quellenverzeichnis. */
  refs: number[];
}

/** Verweis auf eine Person; `id` gesetzt, wenn sie einen eigenen Eintrag im Buch hat. */
export interface ChronicleRef {
  id?: string;
  number?: string;
  name: string;
  lifespan: string;
}

export interface ChronicleFamily {
  spouse?: ChronicleRef;
  /** Lebensdaten des Partners, wenn er keinen eigenen Eintrag hat (Nachkommenbuch). */
  spouseFacts?: string;
  marriage?: string;
  children: ChronicleRef[];
  photos: ChroniclePhoto[];
  stories: ChronicleStory[];
}

export interface ChronicleStory {
  title: string;
  text: string;
}

export interface ChronicleEntry {
  /** Xref (Anker für Inhaltsverzeichnis und Register). */
  id: string;
  number: string;
  name: string;
  lifespan: string;
  sex?: "M" | "F" | "U";
  /** Ahnenschwund: Person steht schon unter dieser Nummer. */
  seeNumber?: string;
  anonymized: boolean;
  portrait?: ChroniclePhoto;
  events: ChronicleEvent[];
  occupations: string[];
  father?: ChronicleRef;
  mother?: ChronicleRef;
  families: ChronicleFamily[];
  stories: ChronicleStory[];
  notes: string[];
  photos: ChroniclePhoto[];
}

export interface ChronicleChapter {
  id: string;
  title: string;
  subtitle?: string;
  entries: ChronicleEntry[];
}

export interface ChronicleIndexEntry {
  label: string;
  /** Einträge, in denen der Name bzw. Ort vorkommt (Reihenfolge des Buchs). */
  ids: string[];
}

export interface ChronicleIndexGroup {
  letter: string;
  entries: ChronicleIndexEntry[];
}

export interface PedigreeBox {
  /** Kekulé-Nummer (1 = Ausgangsperson). */
  number: number;
  name: string;
  lifespan: string;
  id?: string;
  portrait?: ChroniclePhoto;
}

export interface ChronicleTimelineRow {
  date: string;
  text: string;
  age?: string;
  kind: "own" | "family" | "relative" | "history";
}

export interface Chronicle {
  title: string;
  subtitle: string;
  rootName: string;
  scope: ChronicleScope;
  chapters: ChronicleChapter[];
  sources: string[];
  names: ChronicleIndexGroup[];
  places: ChronicleIndexGroup[];
  pedigree: PedigreeBox[];
  pedigreeGenerations: number;
  timeline?: { name: string; rows: ChronicleTimelineRow[] };
  persons: number;
  photos: number;
  /** Anonymisierte bzw. weggelassene lebende Personen. */
  living: number;
}

const TEXT_DE = {
  titleAncestors: (surname: string) => (surname ? `Die Vorfahren der Familie ${surname}` : "Unsere Vorfahren"),
  titleDescendants: (surname: string) => (surname ? `Die Nachkommen der Familie ${surname}` : "Unsere Nachkommen"),
  subtitleAncestors: (name: string, gens: number) => `Vorfahren von ${name} über ${gens} Generationen`,
  subtitleDescendants: (name: string, gens: number) => `Nachkommen von ${name} über ${gens} Generationen`,
  descGeneration: (g: number) => (g === 1 ? "1. Generation: Stammeltern" : `${g}. Generation`),
  known: (known: number, possible: number) => `${known} von ${possible} Vorfahren bekannt`,
  people: (n: number) => (n === 1 ? "1 Person" : `${n} Personen`),
  age: (years: number, approx: boolean) => (approx ? `ca. ${years}` : String(years)),
  source: "Quelle",
};

const TEXT_EN: typeof TEXT_DE = {
  titleAncestors: (surname) => (surname ? `The Ancestors of the ${surname} Family` : "Our Ancestors"),
  titleDescendants: (surname) => (surname ? `The Descendants of the ${surname} Family` : "Our Descendants"),
  subtitleAncestors: (name, gens) => `Ancestors of ${name} over ${gens} generations`,
  subtitleDescendants: (name, gens) => `Descendants of ${name} over ${gens} generations`,
  descGeneration: (g) => (g === 1 ? "Generation 1: the founders" : `Generation ${g}`),
  known: (known, possible) => `${known} of ${possible} ancestors known`,
  people: (n) => (n === 1 ? "1 person" : `${n} people`),
  age: (years, approx) => (approx ? `c. ${years}` : String(years)),
  source: "Source",
};

const T = () => localized({ de: TEXT_DE, en: TEXT_EN });

/** Lebensereignisse, die im Eintrag als eigene Zeile stehen (Rest: Beruf, Wohnorte …). */
const LIFE_EVENTS = new Set(["BIRT", "CHR", "BAPM", "CONF", "FCOM", "BARM", "BASM", "EMIG", "IMMI", "NATU", "GRAD", "MILI", "_MILT", "RETI", "RESI", "CENS", "DEAT", "BURI", "CREM", "PROB", "WILL", "EVEN"]);

function indexGroups(map: Map<string, { sort: string; ids: string[] }>): ChronicleIndexGroup[] {
  const sorted = [...map].sort((a, b) => a[1].sort.localeCompare(b[1].sort, "de") || a[0].localeCompare(b[0], "de"));
  const groups: ChronicleIndexGroup[] = [];
  for (const [label, { sort, ids }] of sorted) {
    const letter = (sort.normalize("NFD")[0] ?? "?").toUpperCase();
    let g = groups.at(-1);
    if (!g || g.letter !== letter) groups.push((g = { letter, entries: [] }));
    g.entries.push({ label, ids });
  }
  return groups;
}

/** Inhalt der Chronik. */
export function chronicleOf(source: GedcomModel, o: ChronicleOptions): Chronicle | null {
  // Lebende wie beim Weitergeben behandeln; IDs bleiben erhalten
  const livingSet = livingPersons(source, { nowYear: o.nowYear });
  const priv = privatize(source, { living: o.living, nowYear: o.nowYear, livingSet });
  const model = new GedcomModel(parseGedcom(priv.text));
  const root = model.individual(o.root);
  if (!root) return null;
  const generations = Math.min(Math.max(o.generations, 1), 20);
  const t = T();

  const sources: string[] = [];
  const sourceIndex = new Map<string, number>();
  const refs = (node: GedcomNode): number[] => {
    if (!o.sources) return [];
    return citationsOf(model, node).map((c) => {
      const text = [c.sourceTitle ?? c.sourceXref ?? t.source, c.page].filter(Boolean).join(", ");
      let n = sourceIndex.get(text);
      if (n === undefined) {
        sources.push(text);
        sourceIndex.set(text, (n = sources.length));
      }
      return n;
    });
  };

  // Personen und ihre Nummern
  type Item = { xref: string; number: string; generation: number; duplicateOf?: string };
  const items: Item[] =
    o.scope === "ancestors"
      ? ancestorEntries(model, o.root, generations).map((e) => ({
          xref: e.xref,
          number: String(e.number),
          generation: e.generation,
          duplicateOf: e.duplicateOf !== undefined ? String(e.duplicateOf) : undefined,
        }))
      : descendantEntries(model, o.root, generations)
          .map((e) => ({ xref: e.xref, number: e.number, generation: e.generation }))
          // Kapitel je Generation; innerhalb der Generation bleibt die Reihenfolge nach d'Aboville
          .sort((a, b) => a.generation - b.generation);
  const numberOf = new Map<string, string>();
  for (const i of items) if (!i.duplicateOf && !numberOf.has(i.xref)) numberOf.set(i.xref, i.number);

  const isAnonymized = (p: GedcomNode) => o.living !== "keep" && livingSet.has(p.xref!);
  const ref = (p: GedcomNode): ChronicleRef => ({
    id: numberOf.has(p.xref!) ? p.xref! : undefined,
    number: numberOf.get(p.xref!),
    name: nameOf(p).full,
    lifespan: lifespanOf(p),
  });
  const photosOf = (node: GedcomNode, skip?: ChroniclePhoto): ChroniclePhoto[] =>
    o.photos
      ? sortedMediaOf(node, model).photos
          .filter((m) => !(skip && !skip.crop && photoKey(skip.url) === photoKey(m.url)))
          .map((m) => ({ url: m.url, title: m.title, crop: m.crop }))
      : [];
  const storiesFor = (node: GedcomNode): ChronicleStory[] =>
    o.stories ? storiesOf(node).map((s) => ({ title: s.title, text: storyPlainText(s.body) })) : [];
  const eventOf = (ev: EventInfo): ChronicleEvent => ({ label: ev.label, detail: ev.detail, date: ev.dateText, place: ev.place, refs: refs(ev.node) });

  const names = new Map<string, { sort: string; ids: string[] }>();
  const places = new Map<string, { sort: string; ids: string[] }>();
  const addName = (p: GedcomNode, id: string) => {
    if (isAnonymized(p)) return;
    const n = nameOf(p);
    const label = [n.surname || "?", n.given].filter(Boolean).join(", ") + (lifespanOf(p) ? ` (${lifespanOf(p)})` : "");
    const e = names.get(label) ?? { sort: `${surnameSortKey(n) || "?"} ${n.given ?? ""}`.trim(), ids: [] };
    if (!e.ids.includes(id)) e.ids.push(id);
    names.set(label, e);
  };
  const addPlace = (place: string | undefined, id: string) => {
    const p = place?.trim();
    if (!p) return;
    const e = places.get(p) ?? { sort: p, ids: [] };
    if (!e.ids.includes(id)) e.ids.push(id);
    places.set(p, e);
  };

  const entryOf = (item: Item): ChronicleEntry => {
    const indi = model.individual(item.xref)!;
    const id = item.duplicateOf ? `${item.xref}#${item.number}` : item.xref;
    const anonymized = isAnonymized(indi);
    const base = { id, number: item.number, name: nameOf(indi).full, lifespan: lifespanOf(indi), sex: sexOf(indi), anonymized };
    if (item.duplicateOf) {
      return { ...base, seeNumber: item.duplicateOf, events: [], occupations: [], families: [], stories: [], notes: [], photos: [] };
    }
    addName(indi, id);
    const photo = o.photos ? primaryPhotoOf(indi, model) : undefined;
    const portrait = photo ? { url: photo.url, title: photo.title, crop: photo.crop } : undefined;
    const evs = eventsOf(indi);
    for (const ev of evs) addPlace(ev.place, id);
    const parentFam = model.parentFamily(indi);
    const parents = model.parentsIn(parentFam);
    const father = parents.find((p) => sexOf(p) !== "F");
    const mother = parents.find((p) => p !== father);
    const families: ChronicleFamily[] = model.familiesAsSpouse(indi).map((fam) => {
      const sp = model.spouseIn(fam, indi);
      const marr = eventsOf(fam).find((e) => e.tag === "MARR");
      if (marr) addPlace(marr.place, id);
      if (sp) addName(sp, id);
      const children = model.childrenIn(fam);
      // Kinder im Nachkommenbuch haben eigene Einträge; im Ahnenbuch stehen sie nur hier
      for (const c of children) if (!numberOf.has(c.xref!)) addName(c, id);
      const spouseFacts =
        sp && !numberOf.has(sp.xref!)
          ? eventsOf(sp)
              .filter((e) => ["BIRT", "CHR", "BAPM", "DEAT", "BURI"].includes(e.tag) && (e.dateText || e.place))
              .map((e) => `${e.label} ${[e.dateText, e.place].filter(Boolean).join(", ")}`)
              .join("; ") || undefined
          : undefined;
      return {
        spouse: sp ? ref(sp) : undefined,
        spouseFacts,
        marriage: marr ? [marr.dateText, marr.place].filter(Boolean).join(", ") || undefined : undefined,
        children: children.map(ref),
        photos: photosOf(fam),
        stories: storiesFor(fam),
      };
    });
    return {
      ...base,
      portrait,
      events: evs.filter((e) => LIFE_EVENTS.has(e.tag) && (e.dateText || e.place || e.detail)).map(eventOf),
      occupations: [...new Set(evs.filter((e) => e.tag === "OCCU" && e.detail).map((e) => e.detail!))],
      father: father ? ref(father) : undefined,
      mother: mother ? ref(mother) : undefined,
      families,
      stories: storiesFor(indi),
      notes: o.notes ? notesOf(indi, model) : [],
      photos: photosOf(indi, portrait),
    };
  };

  const chapters: ChronicleChapter[] = [];
  for (const item of items) {
    let ch = chapters.at(-1);
    if (!ch || ch.id !== `gen-${item.generation}`) {
      chapters.push(
        (ch = {
          id: `gen-${item.generation}`,
          title: o.scope === "ancestors" ? generationLabel(item.generation) : t.descGeneration(item.generation),
          entries: [],
        }),
      );
    }
    ch.entries.push(entryOf(item));
  }
  for (const ch of chapters) {
    const g = Number(ch.id.slice(4));
    const real = ch.entries.filter((e) => !e.seeNumber).length;
    ch.subtitle = o.scope === "ancestors" && g > 1 ? t.known(ch.entries.length, 2 ** (g - 1)) : t.people(real);
  }

  // Ahnentafel als Bildseite
  const pg = Math.min(Math.max(o.pedigreeGenerations ?? 0, 0), 5);
  const pedigree: PedigreeBox[] = [];
  if (pg > 0) {
    for (const e of ancestorEntries(model, o.root, pg)) {
      const p = model.individual(e.xref)!;
      const photo = o.photos ? primaryPhotoOf(p, model) : undefined;
      pedigree.push({
        number: e.number,
        name: nameOf(p).full,
        lifespan: lifespanOf(p),
        id: numberOf.has(e.xref) ? e.xref : undefined,
        portrait: photo ? { url: photo.url, crop: photo.crop } : undefined,
      });
    }
  }

  let timeline: Chronicle["timeline"];
  if (o.timeline) {
    const roles = timelineRoleLabels();
    const tl = timelineOf(model, root, { relatives: true, history: true, now: o.nowYear });
    timeline = {
      name: nameOf(root).full,
      rows: tl.items.map((i) => {
        const age = i.age ? t.age(i.age.years, i.age.approx) : undefined;
        if (i.kind === "history") {
          const h = i.event;
          return { date: h.to ? `${h.from}–${h.to}` : String(h.from), text: i.text, age, kind: "history" as const };
        }
        const ev = i.event;
        const label = ev.detail ? `${ev.label}: ${ev.detail}` : ev.label;
        const who = i.person ? ` · ${i.role && i.source === "relative" ? `${roles[i.role]} ` : ""}${nameOf(i.person).full}` : "";
        return { date: ev.dateText ?? "", text: `${label}${who}${ev.place ? ` (${ev.place})` : ""}`, age, kind: i.source };
      }),
    };
  }

  const surname = nameOf(root).surname ?? "";
  const rootName = nameOf(root).full;
  const entries = chapters.flatMap((c) => c.entries).filter((e) => !e.seeNumber);
  return {
    title: o.title?.trim() || (o.scope === "ancestors" ? t.titleAncestors(surname) : t.titleDescendants(surname)),
    subtitle: o.scope === "ancestors" ? t.subtitleAncestors(rootName, chapters.length) : t.subtitleDescendants(rootName, chapters.length),
    rootName,
    scope: o.scope,
    chapters,
    sources,
    names: indexGroups(names),
    places: indexGroups(places),
    pedigree,
    pedigreeGenerations: pg,
    timeline,
    persons: entries.length,
    photos: entries.reduce((n, e) => n + (e.portrait ? 1 : 0) + e.photos.length + e.families.reduce((m, f) => m + f.photos.length, 0), 0),
    living: priv.living,
  };
}
