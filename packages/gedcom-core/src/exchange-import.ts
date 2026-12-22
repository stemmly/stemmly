/**
 * Änderungspaket übernehmen: Vorschau je Angabe (`planImport`) und Anwenden
 * der angenommenen Vorschläge (`applyImport`).
 *
 * Grundsätze:
 * - Es wird nur übernommen, was in der Vorschau steht und angenommen wurde.
 *   Alles andere im Paket (Kennungen, Herstellerangaben, Unbekanntes) bleibt
 *   draußen.
 * - Nichts Eigenes geht verloren: Ergänzungen kommen dazu; bei Abweichungen
 *   entscheidet der Nutzer (meine behalten, ihre übernehmen, beide behalten).
 * - Dass im Paket etwas fehlt, ist kein Vorschlag zum Löschen.
 * - Übernommene Angaben erhalten auf Wunsch eine Quelle „Mitteilung von …“.
- Fotos kommen nur als Dateien aus dem Paket; Verweise auf Internetadressen
  werden nicht übernommen (beim Ansehen würde sonst ein fremder Server
  abgefragt).
 */
import { child, childrenOf, childValue, decodeValue, type GedcomNode } from "./parser";
import {
  EVENT_TAGS,
  FAMILY_EVENT_TAGS,
  GedcomModel,
  eventLabels,
  lifespanOf,
  nameOf,
  sexLabels,
  sexOf,
} from "./model";
import { photoKey } from "./media-file";
import { neutralMediaName } from "./media-rules";
import { deleteIndividual, insertChild, insertRecord, makeNode, removeChild, removeRecord, unlinkChild, unlinkSpouse, validate } from "./edit";
import { formatDate, isValidGedcomDate, parseGedcomDate } from "./dates";
import { dateRange, type DateRange } from "./lifedates";
import { fullText } from "./notes";
import { parseNameNode } from "./names";
import { isIncompleteForm, normalizePlaceText, placeKey } from "./places";
import { addCitation, createSource } from "./sources";
import { mergeFamilies, mergeIndividuals } from "./merge";
import { gedcomDateTime } from "./changes";
import { localized } from "./i18n";
import { uidsOf } from "./uid";
import { parseStoryText, replaceImagesInNotes, storyImages, storyPlainText } from "./stories";
import { cropOf, setCrop, type Crop } from "./crop";
import type { ExchangeManifest } from "./exchange-package";
import type { PersonMatch } from "./exchange-match";

/** Entscheidung zu einem Vorschlag; `both` nur bei Abweichungen (beide Fassungen behalten). */
export type Decision = "accept" | "reject" | "both";

export type ProposalKind = "person" | "name" | "sex" | "event" | "note" | "media" | "source" | "link";

/**
 * Was beim Übernehmen geschieht. Eigene Knoten sind als Position unter dem
 * eigenen Datensatz vermerkt (`mine`, `target`), weil das Übernehmen auf
 * einer Kopie des Stammbaums läuft.
 */
type Action =
  | { op: "person" }
  /** Knoten wandert vom Datensatz des Pakets in den eigenen. */
  | { op: "move" }
  | { op: "sex" }
  /** Ereignis, das es auf beiden Seiten gibt: ergänzen oder ersetzen. */
  | { op: "event"; mode: "enrich" | "conflict"; mine: number }
  /** Zitat an ein vorhandenes Ereignis hängen. */
  | { op: "cite"; target: number; from: GedcomNode }
  /** Markierung (Ausschnitt) auf einem Foto, das es auf beiden Seiten gibt. */
  | { op: "crop"; target: number }
  /** Verknüpfung Kind–Eltern bzw. Partner; bei Ablehnung wird sie im Paket gelöst. */
  | { op: "child"; family: GedcomNode; person: GedcomNode }
  | { op: "spouse"; family: GedcomNode; person: GedcomNode };

export interface ProposalItem {
  id: string;
  kind: ProposalKind;
  /** GEDCOM-Tag der Angabe (BIRT, OCCU, NAME …). */
  tag: string;
  /** Bezeichnung in der Sprache der Oberfläche, z. B. „Geburt“. */
  label: string;
  /** Angabe aus dem Paket. */
  theirs: string;
  /** Eigene Angabe, wenn es schon eine gibt. */
  mine?: string;
  /** Beide Seiten haben verschiedene Angaben: der Nutzer muss wählen. */
  conflict: boolean;
  /** Vorbelegung: Ergänzungen annehmen, bei Abweichungen die eigene Angabe behalten. */
  decision: Decision;
  /** Medien des Pakets (`manifest.media[].file`), die mit diesem Vorschlag kommen. */
  mediaFiles: string[];
  /** Betroffene Knoten im Paket (intern). */
  nodes: GedcomNode[];
  action: Action;
}

export interface ProposalGroup {
  id: string;
  kind: "person" | "family";
  /** Xref im Paket. */
  incoming: string;
  /** Xref des zugeordneten eigenen Datensatzes. */
  local?: string;
  isNew: boolean;
  /** Name der Person bzw. „A und B“ bei Familien. */
  title: string;
  /** Lebensdaten. */
  subtitle: string;
  /** Bei neuen Personen: wie sie in die Familie gehören („Kind von …“). */
  relations: string[];
  items: ProposalItem[];
}

export interface ImportPlan {
  groups: ProposalGroup[];
  newPersons: number;
  additions: number;
  conflicts: number;
  /** Zugeordnete Personen, zu denen das Paket nichts Neues enthält. */
  unchanged: number;
  /** Platzhalter für lebende Personen, die nicht zugeordnet werden konnten. */
  skippedPlaceholders: number;
  /** Medienpfad im Paket-GEDCOM → Name im Paket (intern). */
  mediaByPath: Map<string, string>;
  /** Familie des Pakets → entsprechende eigene Familie (intern). */
  familyMatches: Map<string, string>;
}

const SINGLE_INDI = ["BIRT", "CHR", "BAPM", "DEAT", "BURI", "CREM"];
const SINGLE_FAM = ["MARR", "ENGA", "DIV"];

const T = () =>
  localized({
    de: {
      newPerson: "Neue Person",
      furtherName: "Weiterer Name",
      sex: "Geschlecht",
      note: "Notiz",
      story: "Geschichte",
      photo: "Foto",
      photoTag: "Markierung auf dem Foto",
      otherTag: "an anderer Stelle markiert",
      source: "Quelle",
      sourceFor: (what: string) => `Quelle zu ${what}`,
      parents: "Eltern",
      partner: "Partner",
      noDate: "ohne Datum",
      and: " und ",
      childOf: (names: string) => `Kind von ${names}`,
      partnerOf: (names: string) => `Partner von ${names}`,
      parentOf: (names: string) => `Elternteil von ${names}`,
      born: "geboren",
      died: "gestorben",
      message: (sender: string) => `Mitteilung von ${sender}`,
      messageNote: "In Stemmly über den Austausch in der Familie übernommen.",
      unknownSender: "unbekannt",
    },
    en: {
      newPerson: "New person",
      furtherName: "Further name",
      sex: "Sex",
      note: "Note",
      story: "Story",
      photo: "Photo",
      photoTag: "Tag in the photo",
      otherTag: "tagged elsewhere",
      source: "Source",
      sourceFor: (what: string) => `Source for ${what.toLowerCase()}`,
      parents: "Parents",
      partner: "Partner",
      noDate: "no date",
      and: " and ",
      childOf: (names: string) => `Child of ${names}`,
      partnerOf: (names: string) => `Partner of ${names}`,
      parentOf: (names: string) => `Parent of ${names}`,
      born: "born",
      died: "died",
      message: (sender: string) => `Information from ${sender}`,
      messageNote: "Imported in Stemmly through the family exchange.",
      unknownSender: "unknown",
    },
  });

// --- Vergleichshilfen --------------------------------------------------------

/** Gleiche Markierung, auf wenige Pixel genau (Rundung beim Ziehen). */
const sameCrop = (a: Crop, b: Crop) =>
  Math.abs(a.left - b.left) <= 2 && Math.abs(a.top - b.top) <= 2 && Math.abs(a.width - b.width) <= 2 && Math.abs(a.height - b.height) <= 2;

const norm = (s: string | undefined) => normalizePlaceText((s ?? "").replace(/[/"„“”.,;:()]/g, " "));
const isPointer = (v: string | undefined) => !!v && /^@[^@#][^@]*@$/.test(v.trim());
const pointerOf = (n: GedcomNode) => (isPointer(n.value) ? decodeValue(n.value!.trim()) : undefined);
const baseName = (path: string) => (path.split(/[\\/]/).pop() ?? "").toLowerCase();
const isRemote = (path: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(path);

function normDate(raw: string | undefined): string {
  return (raw ?? "").trim().toUpperCase().replace(/\s+/g, " ");
}

function dateText(raw: string | undefined): string {
  const r = (raw ?? "").trim();
  if (!r) return "";
  return isValidGedcomDate(r) ? formatDate(parseGedcomDate(r)) : r;
}

type Relation = "same" | "theirsBetter" | "mineBetter" | "different" | "none";

/**
 * Verhältnis zweier Datumsangaben: „1955“ und „29. September 1955“ widersprechen
 * sich nicht — die genauere Angabe ist eine Ergänzung, keine Abweichung.
 */
function compareDates(mine: string | undefined, theirs: string | undefined): Relation {
  const a = normDate(mine);
  const b = normDate(theirs);
  if (!b) return "none";
  if (!a) return "theirsBetter";
  if (a === b) return "same";
  const ra = dateRange(parseGedcomDate(a), 0);
  const rb = dateRange(parseGedcomDate(b), 0);
  if (!ra || !rb) return "different";
  const eps = 1e-6;
  const inside = (x: DateRange, y: DateRange) => x.min >= y.min - eps && x.max <= y.max + eps;
  if (inside(rb, ra) && !inside(ra, rb)) return "theirsBetter";
  if (inside(ra, rb)) return "mineBetter";
  return "different";
}

const placeParts = (p: string | undefined) => placeKey(p ?? "").split("|").filter(Boolean);

/** Verhältnis zweier Ortsangaben: gleich, `theirs` genauer, `mine` genauer oder verschieden. */
function comparePlaces(mine: string | undefined, theirs: string | undefined): Relation {
  const a = placeParts(mine);
  const b = placeParts(theirs);
  if (!b.length) return "none";
  if (!a.length) return "theirsBetter";
  if (a.join("|") === b.join("|")) return "same";
  if (isIncompleteForm(a, b)) return "theirsBetter";
  if (isIncompleteForm(b, a)) return "mineBetter";
  return "different";
}

/** Wert hinter dem Tag bzw. TYPE (Beruf, Art des Ereignisses). */
function eventDetail(e: GedcomNode): string {
  const own = e.value !== undefined && e.value.trim() !== "Y" ? decodeValue(e.value) : "";
  return (childValue(e, "TYPE") ?? own ?? "").trim();
}

function describeEvent(e: GedcomNode): string {
  const parts = [eventDetail(e), dateText(childValue(e, "DATE")), (childValue(e, "PLAC") ?? "").trim()].filter(Boolean);
  return parts.length ? parts.join(" · ") : T().noDate;
}

/** Text einer Notiz; Verweise auf Notiz-Datensätze werden aufgelöst. */
function noteText(model: GedcomModel, n: GedcomNode): string {
  const x = pointerOf(n);
  const record = x ? model.file.records.find((r) => r.xref === x && r.tag === "NOTE") : undefined;
  return fullText(record ?? n).trim();
}

/** Datei eines Medienobjekts (eingebettet oder als Datensatz). */
function mediaFile(model: GedcomModel, o: GedcomNode): { path: string; title: string } | undefined {
  const x = pointerOf(o);
  const node = x ? model.file.records.find((r) => r.xref === x && r.tag === "OBJE") : o;
  const fileNode = node ? child(node, "FILE") : undefined;
  const path = fileNode?.value?.trim();
  if (!node || !path) return undefined;
  return { path, title: (childValue(node, "TITL") ?? childValue(fileNode!, "TITL") ?? "").trim() };
}

/** Vergleichsschlüssel eines Zitats: Quelle (Titel/Autor) und Fundstelle. */
function citationKey(model: GedcomModel, cit: GedcomNode): string {
  const x = pointerOf(cit);
  const src = x ? model.sources.get(x) : undefined;
  const source = src ? `${norm(childValue(src, "TITL"))}|${norm(childValue(src, "AUTH"))}` : `text:${norm(fullText(cit))}`;
  return `${source}#${norm(childValue(cit, "PAGE"))}`;
}

function citationText(model: GedcomModel, cit: GedcomNode): string {
  const x = pointerOf(cit);
  const src = x ? model.sources.get(x) : undefined;
  const title = src ? (childValue(src, "TITL") ?? childValue(src, "ABBR") ?? x ?? "").trim() : fullText(cit).trim();
  const page = (childValue(cit, "PAGE") ?? "").trim();
  return [title, page].filter(Boolean).join(", ");
}

/** Ob das eigene Ereignis dasselbe meint (gleiche Art/Wert; Datum und Ort gleich oder auf einer Seite leer). */
function sameEvent(mine: GedcomNode, theirs: GedcomNode): boolean {
  if (mine.tag !== theirs.tag || norm(eventDetail(mine)) !== norm(eventDetail(theirs))) return false;
  if (compareDates(childValue(mine, "DATE"), childValue(theirs, "DATE")) === "different") return false;
  return comparePlaces(childValue(mine, "PLAC"), childValue(theirs, "PLAC")) !== "different";
}

function nameTokens(n: GedcomNode): string[] {
  return norm(n.value).split(" ").filter(Boolean);
}

function relevel(n: GedcomNode, level: number): void {
  n.level = level;
  n.trail = undefined;
  for (const c of n.children) relevel(c, level + 1);
}

// --- Vorschau ---------------------------------------------------------------

interface PlanContext {
  local: GedcomModel;
  incoming: GedcomModel;
  mediaByPath: Map<string, string>;
  /** Frühere Dateinamen je heutigem Pfad (nach „Medien sortieren…“). */
  formerNames: ReadonlyMap<string, string[]>;
  seq: number;
}

function item(
  ctx: PlanContext,
  groupId: string,
  p: Pick<ProposalItem, "kind" | "tag" | "label" | "theirs" | "nodes" | "action"> & Partial<ProposalItem>,
): ProposalItem {
  ctx.seq += 1;
  const conflict = p.conflict ?? false;
  return {
    id: `${groupId}#${ctx.seq}`,
    conflict,
    decision: conflict ? "reject" : "accept",
    mediaFiles: [],
    ...p,
  };
}

/** Alle importierbaren Medien unterhalb eines Knotens (Namen im Paket). */
function mediaFilesUnder(ctx: PlanContext, node: GedcomNode): string[] {
  const out = new Set<string>();
  const walk = (n: GedcomNode) => {
    for (const c of n.children) {
      if (c.tag === "OBJE") {
        const m = mediaFile(ctx.incoming, c);
        const file = m ? ctx.mediaByPath.get(m.path) : undefined;
        if (file) out.add(file);
      }
      // Fotos in Geschichten
      if (c.tag === "NOTE") for (const f of storyMediaFiles(ctx, noteText(ctx.incoming, c))) out.add(f);
      walk(c);
    }
  };
  walk(node);
  return [...out];
}

/** Fotos des Pakets, die eine Geschichte zeigt. */
function storyMediaFiles(ctx: PlanContext, text: string): string[] {
  return storyImages(text)
    .map((path) => ctx.mediaByPath.get(path))
    .filter((f): f is string => !!f);
}

/** Zitate von `theirs`, die es an `mine` noch nicht gibt. */
function citationItems(ctx: PlanContext, groupId: string, L: GedcomNode, mine: GedcomNode, theirs: GedcomNode, what: string): ProposalItem[] {
  const target = L.children.indexOf(mine);
  const have = new Set(childrenOf(mine, "SOUR").map((c) => citationKey(ctx.local, c)));
  const out: ProposalItem[] = [];
  for (const cit of childrenOf(theirs, "SOUR")) {
    const key = citationKey(ctx.incoming, cit);
    if (have.has(key)) continue;
    have.add(key);
    out.push(
      item(ctx, groupId, {
        kind: "source",
        tag: "SOUR",
        label: T().sourceFor(what),
        theirs: citationText(ctx.incoming, cit),
        mediaFiles: mediaFilesUnder(ctx, cit),        nodes: [cit],
        action: { op: "cite", target, from: theirs },
      }),
    );
  }
  return out;
}

/** Vorschläge für einen zugeordneten Datensatz (Person oder Familie). */
function planRecord(ctx: PlanContext, groupId: string, L: GedcomNode, I: GedcomNode, family: boolean): ProposalItem[] {
  const labels = eventLabels();
  const out: ProposalItem[] = [];
  const single = family ? SINGLE_FAM : SINGLE_INDI;
  const eventTags = family ? FAMILY_EVENT_TAGS : EVENT_TAGS.filter((t) => !SINGLE_FAM.includes(t));

  if (!family) {
    // Namen: nur, was der eigene Datensatz nicht schon (vollständiger) enthält
    const mine = childrenOf(L, "NAME").map(nameTokens);
    for (const n of childrenOf(I, "NAME")) {
      const tokens = nameTokens(n);
      if (!tokens.length || mine.some((m) => tokens.every((t) => m.includes(t)))) continue;
      mine.push(tokens);
      out.push(
        item(ctx, groupId, {
          kind: "name",
          tag: "NAME",
          label: T().furtherName,
          theirs: parseNameNode(n).full,
          nodes: [n],
          action: { op: "move" },
        }),
      );
    }
    // Geschlecht
    const theirSex = sexOf(I);
    const mySex = sexOf(L);
    if (theirSex && theirSex !== "U" && theirSex !== mySex) {
      const conflict = !!mySex && mySex !== "U";
      out.push(
        item(ctx, groupId, {
          kind: "sex",
          tag: "SEX",
          label: T().sex,
          theirs: sexLabels()[theirSex],
          mine: conflict ? sexLabels()[mySex!] : undefined,
          conflict,
          nodes: [child(I, "SEX")!],
          action: { op: "sex" },
        }),
      );
    }
  }

  // Ereignisse, die es nur einmal gibt
  for (const tag of single) {
    const theirs = child(I, tag);
    if (!theirs) continue;
    const mine = child(L, tag);
    const label = labels[tag] ?? tag;
    if (!mine) {
      out.push(
        item(ctx, groupId, {
          kind: "event",
          tag,
          label,
          theirs: describeEvent(theirs),
          mediaFiles: mediaFilesUnder(ctx, theirs),
          nodes: [theirs],
          action: { op: "move" },
        }),
      );
      continue;
    }
    const date = compareDates(childValue(mine, "DATE"), childValue(theirs, "DATE"));
    const place = comparePlaces(childValue(mine, "PLAC"), childValue(theirs, "PLAC"));
    const conflict = date === "different" || place === "different";
    const enrich = date === "theirsBetter" || place === "theirsBetter";
    if (conflict || enrich) {
      out.push(
        item(ctx, groupId, {
          kind: "event",
          tag,
          label,
          theirs: describeEvent(theirs),
          mine: describeEvent(mine),
          conflict,
          nodes: [theirs],
          action: { op: "event", mode: conflict ? "conflict" : "enrich", mine: L.children.indexOf(mine) },
        }),
      );
    }
    out.push(...citationItems(ctx, groupId, L, mine, theirs, label));
  }

  // Weitere Ereignisse und Merkmale (Beruf, Wohnort, Auswanderung …)
  for (const theirs of I.children) {
    if (!eventTags.includes(theirs.tag) || single.includes(theirs.tag)) continue;
    const label = labels[theirs.tag] ?? theirs.tag;
    const mine = L.children.find((c) => sameEvent(c, theirs));
    if (mine) {
      out.push(...citationItems(ctx, groupId, L, mine, theirs, label));
      continue;
    }
    out.push(
      item(ctx, groupId, {
        kind: "event",
        tag: theirs.tag,
        label,
        theirs: describeEvent(theirs),
        mediaFiles: mediaFilesUnder(ctx, theirs),
        nodes: [theirs],
        action: { op: "move" },
      }),
    );
  }

  // Notizen
  // Geschichten gelten als gleich, wenn Titel und Text stimmen — Bildpfade dürfen abweichen
  // (ein übernommenes Foto heißt im eigenen Ordner oft anders)
  const noteKey = (text: string) => {
    const story = parseStoryText(text);
    return norm(story ? `${story.title}\n${storyPlainText(story.body)}` : text);
  };
  const myNotes = new Set(childrenOf(L, "NOTE").map((n) => noteKey(noteText(ctx.local, n))));
  for (const n of childrenOf(I, "NOTE")) {
    const text = noteText(ctx.incoming, n);
    const key = noteKey(text);
    if (!key || myNotes.has(key)) continue;
    myNotes.add(key);
    // Geschichten erscheinen mit Titel und Textanfang, ihre Fotos kommen mit
    const story = parseStoryText(text);
    const shown = story ? [story.title, storyPlainText(story.body)].filter(Boolean).join(" — ") : text;
    out.push(
      item(ctx, groupId, {
        kind: "note",
        tag: "NOTE",
        label: story ? T().story : T().note,
        theirs: shown.length > 280 ? `${shown.slice(0, 277)}…` : shown,
        mediaFiles: story ? storyMediaFiles(ctx, text) : [],
        nodes: [n],
        action: { op: "move" },
      }),
    );
  }

  // Fotos: nur, wenn die Datei im Paket liegt
  const myMedia = new Map<string, GedcomNode>();
  for (const o of childrenOf(L, "OBJE")) {
    const m = mediaFile(ctx.local, o);
    if (!m) continue;
    // auch unter früheren Namen und dem neutralen Namen einer Weitergabe
    const former = (ctx.formerNames.get(photoKey(m.path)) ?? []).flatMap((f) => [f, neutralMediaName(f)]);
    for (const name of [m.path, neutralMediaName(m.path), ...former].map(baseName)) if (!myMedia.has(name)) myMedia.set(name, o);
  }
  for (const o of childrenOf(I, "OBJE")) {
    const m = mediaFile(ctx.incoming, o);
    if (!m) continue;
    const file = ctx.mediaByPath.get(m.path);
    const mine = myMedia.get(baseName(m.path));
    // Foto gibt es schon: höchstens die Markierung der Person darauf ist neu
    const theirCrop = cropOf(o);
    if (mine && theirCrop) {
      const myCrop = cropOf(mine);
      if (!myCrop || !sameCrop(myCrop, theirCrop)) {
        out.push(
          item(ctx, groupId, {
            kind: "media",
            tag: "_CROP",
            label: T().photoTag,
            theirs: m.title || (m.path.split(/[\\/]/).pop() ?? m.path),
            mine: myCrop ? T().otherTag : undefined,
            conflict: !!myCrop,
            mediaFiles: file ? [file] : [],
            nodes: [o],
            action: { op: "crop", target: L.children.indexOf(mine) },
          }),
        );
      }
      continue;
    }
    // Verweise auf Internetadressen kommen nicht mit: Beim Ansehen würde sonst ein fremder Server abgefragt
    if (!file || mine) continue;
    myMedia.set(baseName(m.path), o);
    out.push(
      item(ctx, groupId, {
        kind: "media",
        tag: "OBJE",
        label: T().photo,
        theirs: m.title || (m.path.split(/[\\/]/).pop() ?? m.path),
        mediaFiles: file ? [file] : [],
        nodes: [o],
        action: { op: "move" },
      }),
    );
  }

  // Quellen zum Datensatz
  const myCitations = new Set(childrenOf(L, "SOUR").map((c) => citationKey(ctx.local, c)));
  for (const cit of childrenOf(I, "SOUR")) {
    const key = citationKey(ctx.incoming, cit);
    if (myCitations.has(key)) continue;
    myCitations.add(key);
    out.push(
      item(ctx, groupId, {
        kind: "source",
        tag: "SOUR",
        label: T().source,
        theirs: citationText(ctx.incoming, cit),
        mediaFiles: mediaFilesUnder(ctx, cit),        nodes: [cit],
        action: { op: "move" },
      }),
    );
  }
  return out;
}

const joinNames = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")}${T().and}${names[names.length - 1]}` : (names[0] ?? ""));

/** Kurzfassung einer neuen Person: wichtigste Daten in einem Satz. */
function summarizePerson(indi: GedcomNode): string {
  const parts: string[] = [];
  for (const [tag, sign] of [
    ["BIRT", "*"],
    ["DEAT", "†"],
  ] as const) {
    const e = child(indi, tag);
    if (!e) continue;
    const text = [dateText(childValue(e, "DATE")), (childValue(e, "PLAC") ?? "").trim()].filter(Boolean).join(", ");
    if (text) parts.push(`${sign} ${text}`);
  }
  const occupation = childValue(indi, "OCCU");
  if (occupation) parts.push(decodeValue(occupation));
  return parts.join(" · ");
}

/**
 * Stellt die Vorschau zusammen. Alle Zuordnungen müssen entschieden sein
 * (`ask` wird wie „neue Person“ behandelt).
 */
export function planImport(
  local: GedcomModel,
  incoming: GedcomModel,
  matches: PersonMatch[],
  manifest: Pick<ExchangeManifest, "media" | "placeholders">,
  o: { formerNames?: ReadonlyMap<string, string[]> } = {},
): ImportPlan {
  const placeholders = new Set(manifest.placeholders);
  const ctx: PlanContext = { local, incoming, mediaByPath: new Map(manifest.media.map((m) => [m.path, m.file])), formerNames: o.formerNames ?? new Map(), seq: 0 };
  const matchOf = new Map(matches.map((m) => [m.incoming, m]));
  const localOf = (x: string | undefined): GedcomNode | undefined => {
    const m = x ? matchOf.get(x) : undefined;
    return m && (m.kind === "uid" || m.kind === "sure") && m.local ? local.individuals.get(m.local) : undefined;
  };
  const displayName = (indi: GedcomNode) => nameOf(localOf(indi.xref) ?? indi).full;

  const groups: ProposalGroup[] = [];
  const byIncoming = new Map<string, ProposalGroup>();
  let unchanged = 0;
  let skippedPlaceholders = 0;

  for (const m of matches) {
    const I = incoming.individuals.get(m.incoming);
    if (!I) continue;
    if (m.kind === "placeholder") {
      skippedPlaceholders += 1;
      continue;
    }
    const L = localOf(m.incoming);
    const group: ProposalGroup = {
      id: m.incoming,
      kind: "person",
      incoming: m.incoming,
      local: L?.xref,
      isNew: !L,
      title: nameOf(L ?? I).full,
      subtitle: lifespanOf(L ?? I),
      relations: [],
      items: [],
    };
    if (L) {
      // Platzhalter bringen keine Angaben mit, nur ihre Verknüpfungen
      if (!uidsOf(I).some((u) => placeholders.has(u))) group.items = planRecord(ctx, group.id, L, I, false);
    } else {
      const parents = incoming.parentsOf(I).map(displayName);
      if (parents.length) group.relations.push(T().childOf(joinNames(parents)));
      const spouses: string[] = [];
      const children: string[] = [];
      for (const fam of incoming.familiesAsSpouse(I)) {
        const sp = incoming.spouseIn(fam, I);
        if (sp) spouses.push(displayName(sp));
        for (const c of incoming.childrenIn(fam)) children.push(displayName(c));
      }
      if (spouses.length) group.relations.push(T().partnerOf(joinNames(spouses)));
      if (children.length) group.relations.push(T().parentOf(joinNames(children)));
      group.items = [
        item(ctx, group.id, {
          kind: "person",
          tag: "INDI",
          label: T().newPerson,
          theirs: summarizePerson(I),
          mediaFiles: mediaFilesUnder(ctx, I),
          nodes: [],
          action: { op: "person" },
        }),
      ];
    }
    byIncoming.set(m.incoming, group);
    groups.push(group);
  }

  // Familien: fehlende Verknüpfungen zwischen zwei eigenen Personen und Ereignisse bekannter Familien
  const familyMatches = new Map<string, string>();
  const isParentLocally = (childIndi: GedcomNode, parent: GedcomNode) =>
    local.parentFamiliesOf(childIndi).some((pf) => local.parentsIn(pf.fam).includes(parent));
  for (const fam of incoming.families.values()) {
    const partners = incoming.parentsIn(fam);
    const kids = incoming.childrenIn(fam);
    const localPartners = partners.map((p) => localOf(p.xref)).filter((p): p is GedcomNode => !!p);

    for (const kid of kids) {
      const lk = localOf(kid.xref);
      if (!lk) continue;
      const missing = partners.filter((p) => {
        const lp = localOf(p.xref);
        return lp ? !isParentLocally(lk, lp) : false;
      });
      if (!missing.length) continue;
      byIncoming.get(kid.xref!)?.items.push(
        item(ctx, kid.xref!, {
          kind: "link",
          tag: "FAMC",
          label: T().parents,
          theirs: joinNames(missing.map(displayName)),
          nodes: [],
          action: { op: "child", family: fam, person: kid },
        }),
      );
    }

    if (partners.length === 2 && localPartners.length === 2) {
      const [a, b] = localPartners;
      const together = local.familiesAsSpouse(a).find((f) => local.spouseIn(f, a) === b);
      if (!together) {
        const marriage = child(fam, "MARR");
        const info = marriage ? ` (${eventLabels().MARR}: ${describeEvent(marriage)})` : "";
        byIncoming.get(partners[0].xref!)?.items.push(
          item(ctx, partners[0].xref!, {
            kind: "link",
            tag: "FAMS",
            label: T().partner,
            theirs: `${nameOf(b).full}${info}`,
            mediaFiles: mediaFilesUnder(ctx, fam),
            nodes: [],
            action: { op: "spouse", family: fam, person: partners[1] },
          }),
        );
        continue;
      }
    }

    const mine = localFamilyFor(local, fam, incoming, localOf);
    if (mine) {
      const id = fam.xref!;
      familyMatches.set(id, mine.xref!);
      const items = planRecord(ctx, id, mine, fam, true);
      if (items.length) {
        groups.push({
          id,
          kind: "family",
          incoming: id,
          local: mine.xref,
          isNew: false,
          title: joinNames(local.parentsIn(mine).map((p) => nameOf(p).full)),
          subtitle: "",
          relations: [],
          items,
        });
      }
    }
  }

  const kept = groups.filter((g) => {
    if (g.items.length) return true;
    if (g.kind === "person" && !g.isNew) unchanged += 1;
    return false;
  });
  const all = kept.flatMap((g) => g.items);
  return {
    groups: kept,
    newPersons: kept.filter((g) => g.isNew).length,
    additions: all.filter((i) => !i.conflict && i.kind !== "person").length,
    conflicts: all.filter((i) => i.conflict).length,
    unchanged,
    skippedPlaceholders,
    mediaByPath: ctx.mediaByPath,
    familyMatches,
  };
}

/**
 * Eigene Familie, die der Familie des Pakets entspricht: dieselben beiden
 * Partner, oder derselbe eine Elternteil mit einem gemeinsamen Kind.
 */
function localFamilyFor(
  local: GedcomModel,
  fam: GedcomNode,
  incoming: GedcomModel,
  localOf: (x: string | undefined) => GedcomNode | undefined,
): GedcomNode | undefined {
  const partners = incoming.parentsIn(fam);
  const mapped = partners.map((p) => localOf(p.xref));
  if (!partners.length || mapped.some((p) => !p)) return undefined;
  const [a, b] = mapped as GedcomNode[];
  if (b) return local.familiesAsSpouse(a).find((f) => local.spouseIn(f, a) === b);
  const kids = new Set(incoming.childrenIn(fam).map((c) => localOf(c.xref)?.xref).filter(Boolean));
  return local.familiesAsSpouse(a).find((f) => !local.spouseIn(f, a) && local.childrenIn(f).some((c) => kids.has(c.xref)));
}

/** Medien des Pakets, die für die angenommenen Vorschläge gebraucht werden. */
export function requiredMedia(plan: ImportPlan, decisions: Record<string, Decision> = {}): string[] {
  const out = new Set<string>();
  for (const g of plan.groups) {
    for (const i of g.items) {
      if ((decisions[i.id] ?? i.decision) !== "reject") for (const f of i.mediaFiles) out.add(f);
    }
  }
  return [...out];
}

// --- Übernehmen -------------------------------------------------------------

export interface ImportOptions {
  /** Entscheidungen je Vorschlag (`ProposalItem.id`); fehlende gelten wie vorbelegt. */
  decisions?: Record<string, Decision>;
  /** Name im Paket → relativer Pfad der gespeicherten Datei im eigenen Stammbaum. */
  mediaPaths?: Record<string, string>;
  /** Herkunft vermerken: Quelle „Mitteilung von …“ an übernommenen Angaben; null = nicht. */
  provenance?: {
    sender: string;
    created: Date;
    /** Eigener Titel der Quelle (sonst „Mitteilung von <Absender>“), z. B. „KI-Vorschlag (ungeprüft)“. */
    title?: string;
    /** Text der Quelle (sonst der Hinweis auf den Austausch). */
    note?: string;
    /** Notiz am einzelnen Zitat, z. B. das Modell, das den Vorschlag gemacht hat. */
    citationNote?: string;
  } | null;
}

export interface ImportResult {
  /** Eigener Stammbaum nach dem Übernehmen (dieselbe Datei, neu indiziert). */
  model: GedcomModel;
  /** Xrefs der neu angelegten Personen. */
  newPersons: string[];
  /** Xrefs der eigenen Personen, bei denen etwas ergänzt oder geändert wurde. */
  changedPersons: string[];
  /** Anzahl der übernommenen Vorschläge. */
  accepted: number;
  /** Quelle „Mitteilung von …“, falls angelegt oder verwendet. */
  sourceXref?: string;
}

/** Vergibt den Datensätzen des Pakets Kennungen, die im eigenen Stammbaum frei sind. */
function renumber(local: GedcomModel, incoming: GedcomModel): void {
  const used = new Set(local.file.records.map((r) => r.xref).filter((x): x is string => !!x));
  const next = new Map<string, number>();
  for (const x of used) {
    const m = /^@([A-Za-z_]*)(\d+)@$/.exec(x);
    if (m) next.set(m[1], Math.max(next.get(m[1]) ?? 0, Number(m[2])));
  }
  const DEFAULT_PREFIX: Record<string, string> = { INDI: "I", FAM: "F", SOUR: "S", REPO: "R", OBJE: "O", NOTE: "N" };
  const map = new Map<string, string>();
  for (const r of incoming.file.records) {
    if (!r.xref) continue;
    const prefix = /^@([A-Za-z_]+)\d*@$/.exec(r.xref)?.[1] ?? DEFAULT_PREFIX[r.tag] ?? "X";
    let n = next.get(prefix) ?? 0;
    let fresh: string;
    do {
      n += 1;
      fresh = `@${prefix}${n}@`;
    } while (used.has(fresh));
    next.set(prefix, n);
    used.add(fresh);
    map.set(r.xref, fresh);
  }
  const rewrite = (n: GedcomNode) => {
    for (const c of n.children) {
      const x = pointerOf(c);
      if (x && map.has(x)) {
        c.value = map.get(x);
        c.trail = undefined;
      }
      rewrite(c);
    }
  };
  for (const r of incoming.file.records) {
    rewrite(r);
    if (r.xref) r.xref = map.get(r.xref);
  }
}

/** Setzt gespeicherte Medienpfade ein und entfernt Medien, deren Datei nicht übernommen wurde. */
function rewriteMedia(incoming: GedcomModel, mediaByPath: Map<string, string>, mediaPaths: Record<string, string>): void {
  const droppedRecords = new Set<string>();
  const fix = (holder: GedcomNode): boolean => {
    const fileNode = child(holder, "FILE");
    const path = fileNode?.value?.trim();
    if (!fileNode || !path) return true;
    if (isRemote(path)) return false;
    const stored = mediaPaths[mediaByPath.get(path) ?? ""];
    if (!stored) return false;
    fileNode.value = stored;
    fileNode.trail = undefined;
    return true;
  };
  for (const r of [...incoming.file.records]) {
    if (r.tag === "OBJE" && r.xref && !fix(r)) {
      droppedRecords.add(r.xref);
      removeRecord(incoming.file, r);
    }
  }
  const walk = (n: GedcomNode) => {
    n.children = n.children.filter((c) => {
      if (c.tag !== "OBJE") return true;
      const x = pointerOf(c);
      return x ? !droppedRecords.has(x) : fix(c);
    });
    for (const c of n.children) walk(c);
  };
  for (const r of incoming.file.records) walk(r);

  // Geschichten: Bildpfade auf die gespeicherten Dateien umstellen
  const stored = (path: string) => mediaPaths[mediaByPath.get(path) ?? ""];
  replaceImagesInNotes(incoming.file.records, stored);
}

const members = (fam: GedcomNode) => fam.children.filter((c) => ["HUSB", "WIFE", "CHIL"].includes(c.tag));
const partnerXrefs = (fam: GedcomNode) => ["HUSB", "WIFE"].map((t) => child(fam, t)?.value).filter((x): x is string => !!x);
const childXrefs = (fam: GedcomNode) => childrenOf(fam, "CHIL").map((c) => c.value ?? "");

/** Ob zwei Familien zusammengehören können: keine Rolle mit zwei verschiedenen Partnern. */
function compatible(a: GedcomNode, b: GedcomNode): boolean {
  return ["HUSB", "WIFE"].every((role) => {
    const x = child(a, role)?.value;
    const y = child(b, role)?.value;
    return !x || !y || x === y;
  });
}

/**
 * Führt Familien zusammen, die nach dem Übernehmen dasselbe meinen: gleiche
 * Partner, oder ein gemeinsamer Elternteil und ein gemeinsames Kind (der im
 * eigenen Stammbaum fehlende zweite Elternteil kommt so an seinen Platz).
 */
function consolidateFamilies(model: GedcomModel, persons: Iterable<string>, keepFirst: Set<string>): void {
  for (const x of persons) {
    const indi = model.individuals.get(x);
    if (!indi) continue;
    for (const tag of ["FAMS", "FAMC"]) {
      let merged = true;
      while (merged) {
        merged = false;
        const fams = childrenOf(indi, tag)
          .map((n) => model.families.get(n.value ?? ""))
          .filter((f): f is GedcomNode => !!f)
          // eigene Familien zuerst: sie bleiben erhalten
          .sort((a, b) => Number(keepFirst.has(b.xref!)) - Number(keepFirst.has(a.xref!)));
        outer: for (let i = 0; i < fams.length; i++) {
          for (let j = i + 1; j < fams.length; j++) {
            const [a, b] = [fams[i], fams[j]];
            if (a === b || !compatible(a, b)) continue;
            const pa = partnerXrefs(a);
            const pb = partnerXrefs(b);
            const samePartners = pa.length > 0 && pa.slice().sort().join() === pb.slice().sort().join();
            const sharePartner = pa.some((p) => pb.includes(p));
            const shareChild = childXrefs(a).some((c) => childXrefs(b).includes(c));
            if (samePartners || (sharePartner && shareChild)) {
              if (mergeFamilies(model, a.xref!, b.xref!)) {
                merged = true;
                break outer;
              }
            }
          }
        }
      }
    }
  }
}

/**
 * Wendet die angenommenen Vorschläge an. `local` wird verändert (der Aufrufer
 * übergibt eine Kopie und übernimmt das Ergebnis erst bei Erfolg); `incoming`
 * ist danach verbraucht. Wirft, wenn das Ergebnis kein gültiger Stammbaum wäre.
 */
export function applyImport(local: GedcomModel, incoming: GedcomModel, matches: PersonMatch[], plan: ImportPlan, o: ImportOptions = {}): ImportResult {
  const decisions = o.decisions ?? {};
  const decided = (i: ProposalItem): Decision => {
    const d = decisions[i.id] ?? i.decision;
    return d === "both" && !(i.conflict && i.action.op === "event") ? "accept" : d;
  };
  const groupOf = new Map(plan.groups.map((g) => [g.incoming, g]));
  const matched = matches.filter((m) => (m.kind === "uid" || m.kind === "sure") && m.local && local.individuals.has(m.local));
  const matchedIncoming = new Set(matched.map((m) => m.incoming));
  let accepted = 0;
  const strip = (record: GedcomNode, keep: string[]) => {
    record.children = record.children.filter((c) => keep.includes(c.tag));
  };

  // 1. Was nicht kommt, fliegt aus dem Paket: abgelehnte neue Personen und nicht zuordenbare Platzhalter
  for (const m of matches) {
    const I = incoming.individuals.get(m.incoming);
    if (!I || matchedIncoming.has(m.incoming)) continue;
    const g = groupOf.get(m.incoming);
    const personItem = g?.items.find((i) => i.action.op === "person");
    if (!personItem || decided(personItem) === "reject") {
      // Heirat usw. gehören zum Paar: ohne diese Person bleiben nur die Verknüpfungen der anderen
      for (const fam of incoming.familiesAsSpouse(I)) strip(fam, ["HUSB", "WIFE", "CHIL"]);
      deleteIndividual(incoming, I);
    } else accepted += 1;
  }
  // abgelehnte Verknüpfungen lösen
  for (const g of plan.groups) {
    for (const i of g.items) {
      if (decided(i) !== "reject") continue;
      if (i.action.op === "child") unlinkChild(i.action.family, i.action.person);
      else if (i.action.op === "spouse") {
        strip(i.action.family, ["HUSB", "WIFE", "CHIL"]);
        unlinkSpouse(i.action.family, i.action.person);
      }
    }
  }

  // 2. Medien: gespeicherte Pfade einsetzen, nicht Übernommenes entfernen
  rewriteMedia(incoming, plan.mediaByPath, o.mediaPaths ?? {});

  // 3. Kennungen umstellen und Datensätze in den eigenen Stammbaum stellen
  const ownFamilies = new Set(local.families.keys());
  const ownRecords = new Set(local.file.records);
  renumber(local, incoming);
  const transplanted: GedcomNode[] = [];
  for (const r of [...incoming.file.records]) {
    if (!r.xref || !["INDI", "FAM", "SOUR", "REPO", "OBJE", "NOTE"].includes(r.tag)) continue;
    insertRecord(local.file, r);
    transplanted.push(r);
  }
  let model = new GedcomModel(local.file);

  // 4. Gleiche Archive und Quellen nur einmal: Verweise auf den eigenen Datensatz
  //    umstellen, den des Pakets weglassen (die eigene Fassung bleibt, wie sie ist)
  const replaceRecord = (from: GedcomNode, to: GedcomNode) => {
    const walk = (n: GedcomNode) => {
      for (const c of n.children) {
        if (c.value === from.xref) {
          c.value = to.xref;
          c.trail = undefined;
        }
        walk(c);
      }
    };
    for (const r of model.file.records) if (r !== from) walk(r);
    removeRecord(model.file, from);
  };
  const sameUid = (x: GedcomNode, y: GedcomNode) => uidsOf(x).some((u) => uidsOf(y).includes(u));
  for (const repo of transplanted.filter((r) => r.tag === "REPO")) {
    const name = norm(childValue(repo, "NAME"));
    const mine = model.file.records.find((r) => r.tag === "REPO" && ownRecords.has(r) && (sameUid(r, repo) || (!!name && norm(childValue(r, "NAME")) === name)));
    if (mine) replaceRecord(repo, mine);
  }
  const sourceKey = (src: GedcomNode) => `${norm(childValue(src, "TITL"))}|${norm(childValue(src, "AUTH"))}`;
  for (const src of transplanted.filter((r) => r.tag === "SOUR")) {
    const key = sourceKey(src);
    const mine = model.file.records.find((r) => r.tag === "SOUR" && ownRecords.has(r) && (sameUid(r, src) || (key !== "|" && sourceKey(r) === key)));
    if (mine) replaceRecord(src, mine);
  }
  model = new GedcomModel(model.file);

  // 5. Abgelehnte Angaben zugeordneter Datensätze entfernen, die übrigen merken — erst jetzt,
  //    damit auch Unterangaben abgelehnter Ereignisse (Zitate) schon auf die richtigen
  //    Datensätze verweisen
  const todo: { group: ProposalGroup; item: ProposalItem; decision: Decision; record: GedcomNode }[] = [];
  for (const g of plan.groups) {
    if (g.isNew) continue;
    const record = g.kind === "person" ? incoming.individuals.get(g.incoming) : incoming.families.get(g.incoming);
    for (const i of g.items) {
      const d = decided(i);
      if (d === "reject") {
        if (record) for (const n of i.nodes) removeChild(n.level === 1 ? record : (parentOf(record, n) ?? record), n);
      } else {
        if (record) todo.push({ group: g, item: i, decision: d, record });
        accepted += 1;
      }
    }
  }

  // 6. Herkunft: eine Quelle je Absender, Zitat mit dem Datum des Pakets
  let sourceXref: string | undefined;
  const cite = (target: GedcomNode) => {
    if (!o.provenance) return;
    if (!sourceXref) {
      const title = o.provenance.title?.trim() || T().message(o.provenance.sender.trim() || T().unknownSender);
      const existing = [...model.sources.values()].find((s) => (childValue(s, "TITL") ?? "").trim() === title);
      sourceXref =
        existing?.xref ?? createSource(model, { title, author: o.provenance.sender.trim(), text: o.provenance.note ?? T().messageNote }).xref!;
    }
    if (childrenOf(target, "SOUR").some((c) => c.value === sourceXref)) return;
    addCitation(target, sourceXref, { date: gedcomDateTime(o.provenance.created).date, note: o.provenance.citationNote });
  };

  // 7. Angenommene Angaben in die eigenen Datensätze übertragen.
  //    Eigene Zielknoten vorab bestimmen: ihre Position verschiebt sich, sobald etwas dazukommt.
  const ownRecord = (g: ProposalGroup) => (g.kind === "person" ? model.individuals.get(g.local!) : model.families.get(g.local!));
  const targets = new Map<ProposalItem, GedcomNode | undefined>();
  for (const { group, item: i } of todo) {
    const L = ownRecord(group);
    if (i.action.op === "event") targets.set(i, L?.children[i.action.mine]);
    else if (i.action.op === "cite" || i.action.op === "crop") targets.set(i, L?.children[i.action.target]);
  }
  const changed = new Set<string>();
  for (const { group, item: i, decision, record } of todo) {
    /** Löst den Knoten aus dem Datensatz des Pakets; false, wenn er dort nicht mehr hängt (z. B. Foto ohne Datei). */
    const detach = (node: GedcomNode): boolean => {
      const parent = parentOf(record, node);
      if (parent) removeChild(parent, node);
      return !!parent;
    };
    const L = ownRecord(group);
    if (!L) continue;
    const a = i.action;
    if (a.op === "child" || a.op === "spouse") {
      changed.add(L.xref!);
      continue;
    }
    if (a.op === "move") {
      for (const n of i.nodes) {
        if (!detach(n)) continue;
        relevel(n, L.level + 1);
        insertChild(L, n);
        changed.add(L.xref!);
        if (i.kind === "event" || i.kind === "name") cite(n);
      }
    } else if (a.op === "sex") {
      for (const n of i.nodes) {
        if (!detach(n)) continue;
        const mine = child(L, "SEX");
        if (mine) removeChild(L, mine);
        relevel(n, L.level + 1);
        insertChild(L, n);
        changed.add(L.xref!);
      }
    } else if (a.op === "event") {
      const theirs = i.nodes[0];
      const mine = targets.get(i);
      if (!mine || !detach(theirs)) continue;
      changed.add(L.xref!);
      if (decision === "both") {
        relevel(theirs, L.level + 1);
        insertChild(L, theirs);
        cite(theirs);
      } else {
        // ergänzen: nur Fehlendes bzw. der genauere Ort; ersetzen: Datum und Ort des Pakets gelten
        for (const tag of ["DATE", "PLAC"]) {
          const t = child(theirs, tag);
          if (!t?.value?.trim()) continue;
          const m = child(mine, tag);
          const better = (tag === "PLAC" ? comparePlaces(m?.value, t.value) : compareDates(m?.value, t.value)) === "theirsBetter";
          if (m && a.mode === "enrich" && !better) continue;
          if (m) removeChild(mine, m);
          relevel(t, mine.level + 1);
          insertChild(mine, t);
        }
        cite(mine);
      }
    } else if (a.op === "crop") {
      const target = targets.get(i);
      const crop = cropOf(i.nodes[0]);
      if (!target || !crop) continue;
      setCrop(target, crop);
      changed.add(L.xref!);
    } else if (a.op === "cite") {
      const target = targets.get(i);
      for (const n of i.nodes) {
        // das Ereignis des Pakets kann schon entfernt oder übernommen sein: das Zitat hängt weiter daran
        if (!target || target === a.from || !a.from.children.includes(n)) continue;
        removeChild(a.from, n);
        relevel(n, target.level + 1);
        insertChild(target, n);
        changed.add(L.xref!);
      }
    }
  }

  // 8. Zugeordnete Datensätze des Pakets tragen jetzt nur noch ihre Verknüpfungen
  //    und gehen in den eigenen auf; neue Personen bleiben, wie sie sind.
  for (const [incomingFam] of plan.familyMatches) {
    const F = incoming.families.get(incomingFam);
    if (F) strip(F, ["HUSB", "WIFE", "CHIL"]);
  }
  const newPersons: string[] = [];
  const touched = new Set<string>();
  // (die Zuordnung Paket-Xref → Datensatz stammt aus `incoming`, dessen Index noch die alten Xrefs hält)
  for (const [oldXref, record] of incoming.individuals) {
    if (!transplanted.includes(record)) continue;
    const match = matched.find((m) => m.incoming === oldXref);
    if (!match) {
      newPersons.push(record.xref!);
      touched.add(record.xref!);
      cite(record);
      continue;
    }
    const L = model.individuals.get(match.local!)!;
    // fremde Kennung zusätzlich merken: so findet auch die Gegenseite die Person wieder
    const have = uidsOf(L);
    for (const uid of uidsOf(record)) {
      if (have.includes(uid)) continue;
      const own = childrenOf(L, "_UID");
      const node = makeNode(L.level + 1, "_UID", uid);
      if (own.length) L.children.splice(L.children.indexOf(own[own.length - 1]) + 1, 0, node);
      else insertChild(L, node);
    }
    strip(record, ["FAMC", "FAMS"]);
    mergeIndividuals(model, L.xref!, record.xref!);
    touched.add(L.xref!);
  }
  for (const [incomingFam, mine] of plan.familyMatches) {
    const F = incoming.families.get(incomingFam);
    if (!F?.xref || model.families.get(F.xref) !== F || !model.families.has(mine)) continue;
    mergeFamilies(model, mine, F.xref);
  }
  consolidateFamilies(model, touched, ownFamilies);

  // 9. Aufräumen: Familien des Pakets mit weniger als zwei Mitgliedern, unbenutzte Quellen/Medien/Notizen
  for (const fam of transplanted.filter((r) => r.tag === "FAM")) {
    if (!model.families.has(fam.xref!) || model.families.get(fam.xref!) !== fam || members(fam).length >= 2) continue;
    for (const indi of model.individuals.values()) {
      indi.children = indi.children.filter((c) => !((c.tag === "FAMS" || c.tag === "FAMC") && c.value === fam.xref));
    }
    removeRecord(model.file, fam);
    model.families.delete(fam.xref!);
  }
  for (;;) {
    const used = new Set<string>();
    const walk = (n: GedcomNode) => {
      for (const c of n.children) {
        const x = pointerOf(c);
        if (x) used.add(x);
        walk(c);
      }
    };
    for (const r of model.file.records) walk(r);
    const unused = transplanted.filter((r) => ["SOUR", "REPO", "OBJE", "NOTE"].includes(r.tag) && model.file.records.includes(r) && !used.has(r.xref!));
    if (!unused.length) break;
    for (const r of unused) removeRecord(model.file, r);
  }

  model = new GedcomModel(model.file);
  const problems = validate(model);
  if (problems.length) throw new Error(problems.slice(0, 5).join("\n"));
  return {
    model,
    newPersons: newPersons.filter((x) => model.individuals.has(x)),
    changedPersons: [...changed].filter((x) => model.individuals.has(x)),
    accepted,
    sourceXref,
  };
}

/** Elternknoten von `node` unterhalb von `root`. */
function parentOf(root: GedcomNode, node: GedcomNode): GedcomNode | undefined {
  for (const c of root.children) {
    if (c === node) return root;
    const deeper = parentOf(c, node);
    if (deeper) return deeper;
  }
  return undefined;
}
