/**
 * Änderungspaket erstellen: Auswahl der Personen, Schutz lebender Personen
 * (wie beim Export) und Zusammenstellen von GEDCOM und Medien.
 */
import { DEFAULT_EOL, parseGedcom, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { adoptEol, insertChild, makeNode } from "./edit";
import { applyFilter, subsetGedcom } from "./filters";
import { neutralizeMedia } from "./media-order";
import { livingPersons, privatize } from "./privacy";
import { recentlyChanged } from "./changes";
import { isTaskText } from "./tasks";
import { storyImages } from "./stories";
import { fullText } from "./notes";
import { newUid, uidOf, type RandomBytes } from "./uid";
import {
  EXCHANGE_FORMAT,
  EXCHANGE_LIMITS,
  exchangeVersionFor,
  isAllowedMedia,
  mediaEntryName,
  sha256Hex,
  type ExchangeLiving,
  type ExchangeManifest,
  type ExchangeMediaEntry,
  type ExchangePackage,
} from "./exchange-package";

// --- Auswahl ---------------------------------------------------------------

export interface BranchOptions {
  /** Generationen aufwärts (0 = keine Vorfahren). */
  ancestors: number;
  /** Generationen abwärts (0 = keine Nachkommen). */
  descendants: number;
}

/** Eine Person mit Vorfahren und/oder Nachkommen. */
export function branchOf(model: GedcomModel, xref: string, o: BranchOptions): Set<string> {
  const out = new Set<string>();
  if (!model.individuals.has(xref)) return out;
  out.add(xref);
  if (o.ancestors > 0) {
    for (const x of applyFilter(model, { match: "all", rules: [{ type: "ancestorOf", xref, generations: o.ancestors }] })) out.add(x);
  }
  if (o.descendants > 0) {
    for (const x of applyFilter(model, { match: "all", rules: [{ type: "descendantOf", xref, generations: o.descendants }] })) out.add(x);
  }
  return out;
}

/**
 * Ergänzt Eltern, Partner und Kinder der gewählten Personen. Mit ihnen findet
 * die Empfängerseite die Personen im eigenen Stammbaum wieder und sieht, wo
 * neue Personen hingehören.
 */
export function withCloseRelatives(model: GedcomModel, persons: Iterable<string>): Set<string> {
  const out = new Set<string>(persons);
  for (const x of [...out]) {
    const indi = model.individual(x);
    if (!indi) continue;
    for (const p of model.parentsOf(indi)) out.add(p.xref!);
    for (const fam of model.familiesAsSpouse(indi)) {
      const spouse = model.spouseIn(fam, indi);
      if (spouse) out.add(spouse.xref!);
      for (const c of model.childrenIn(fam)) out.add(c.xref!);
    }
  }
  return out;
}

/** Personen, die seit `since` geändert wurden — auch über ihre Familie (Heirat, neues Kind). */
export function personsChangedSince(model: GedcomModel, since: Date): Set<string> {
  const out = new Set<string>();
  for (const c of recentlyChanged(model.file, { since })) {
    if (c.tag === "INDI") out.add(c.xref);
    else if (c.tag === "FAM") {
      for (const p of model.parentsIn(c.node)) out.add(p.xref!);
      for (const k of model.childrenIn(c.node)) out.add(k.xref!);
    }
  }
  return out;
}

// --- Inhalt ----------------------------------------------------------------

export interface ExchangeContentOptions {
  /** Personen (Xrefs), die mitgeschickt werden; null = alle. */
  persons: Set<string> | null;
  /** Lebende Personen: als Platzhalter, weglassen oder mit allen Angaben. */
  living: ExchangeLiving;
  includeNotes: boolean;
  includeSources: boolean;
  includeMedia: boolean;
  /** Jahr für die Abschätzung „lebt noch“ (Standard: heute). */
  nowYear?: number;
}

export interface ExchangeDraft {
  /** Inhalt von `tree.ged`. */
  gedcom: string;
  persons: number;
  families: number;
  /** Anzahl der als lebend erkannten Personen in der Auswahl. */
  living: number;
  /** Kennungen der Personen, die nur als Platzhalter enthalten sind. */
  placeholders: string[];
  /** Lokale Medienpfade (`FILE`-Werte), deren Dateien mitgeschickt werden sollen. */
  mediaPaths: string[];
  /** Neutraler Name im Paket → eigene Datei, wo sonst eine lebende Person im Dateinamen stünde. */
  mediaOriginals: Map<string, string>;
}

const HEAD_TEXT = ["0 HEAD", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8", "1 SOUR STEMMLY", "2 NAME Stemmly", ""].join(DEFAULT_EOL);

const isRemote = (path: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(path);

/** Entfernt Aufgaben („Aufgabe: …“) — sie sind Arbeitsnotizen des Absenders. */
function removeTasks(node: GedcomNode): void {
  node.children = node.children.filter((c) => !(c.tag === "NOTE" && isTaskText(fullText(c))));
  for (const c of node.children) removeTasks(c);
}

/**
 * Stellt den Inhalt eines Pakets zusammen. Das Modell muss Kennungen haben
 * (`ensureUids`), sonst lassen sich die Personen später nicht wiedererkennen.
 * Der Kopf der eigenen Datei (Dateipfad, Einsender, Herkunftsprogramm) wird
 * nicht mitgeschickt.
 */
export function draftExchange(model: GedcomModel, o: ExchangeContentOptions): ExchangeDraft {
  const livingSet = livingPersons(model, { nowYear: o.nowYear });
  const source = o.persons ? new GedcomModel(parseGedcom(subsetGedcom(model, o.persons).text)) : model;
  const result = privatize(source, {
    living: o.living,
    removeNotes: !o.includeNotes,
    removeMedia: !o.includeMedia,
    removeSources: !o.includeSources,
    nowYear: o.nowYear,
    livingSet,
  });
  const neutral = neutralizeMedia(result.text, model, o.living === "keep" ? new Set() : livingSet);
  const out = new GedcomModel(parseGedcom(neutral.gedcom));

  // Eigener Kopf statt des Kopfs der Datei; Einsender-Datensätze entfallen
  const body = out.file.records.filter((r) => !["HEAD", "SUBM", "SUBN", "TRLR"].includes(r.tag));
  const head = parseGedcom(HEAD_TEXT).records[0];
  const trailer = makeNode(0, "TRLR");
  const eol = body[0]?.eol || DEFAULT_EOL;
  adoptEol(head, eol);
  adoptEol(trailer, eol);
  out.file.records = [head, ...body, trailer];
  out.file.hasBom = false;

  // Platzhalter behalten ihre Kennung, damit die Empfängerseite sie zuordnen kann
  const placeholders: string[] = [];
  if (o.living === "anonymize") {
    for (const x of livingSet) {
      const indi = out.individual(x);
      const original = model.individual(x);
      const uid = original ? uidOf(original) : undefined;
      if (!indi || !uid) continue;
      if (!uidOf(indi)) insertChild(indi, makeNode(1, "_UID", uid));
      placeholders.push(uid);
    }
  }
  for (const r of out.file.records) removeTasks(r);

  const mediaPaths = new Set<string>();
  if (o.includeMedia) {
    const walk = (n: GedcomNode) => {
      for (const c of n.children) {
        if (c.tag === "FILE" && c.value?.trim() && !isRemote(c.value.trim())) mediaPaths.add(c.value.trim());
        // Fotos in Geschichten gehen mit, auch wenn sie nicht eigens als Foto verknüpft sind
        if (c.tag === "NOTE") for (const path of storyImages(fullText(c))) if (!isRemote(path)) mediaPaths.add(path);
        walk(c);
      }
    };
    for (const r of out.file.records) walk(r);
  }

  const final = new GedcomModel(out.file);
  return {
    gedcom: serializeGedcom(final.file),
    persons: final.individuals.size,
    families: final.families.size,
    living: [...livingSet].filter((x) => source.individuals.has(x)).length,
    placeholders,
    mediaPaths: [...mediaPaths].sort(),
    mediaOriginals: neutral.originals,
  };
}

export interface ExchangeEnvelope {
  sender: { name: string; id: string };
  recipient?: string;
  message?: string;
  /** Erzeugendes Programm, z. B. „Stemmly 0.1.0“. */
  app: string;
  living: ExchangeLiving;
  now?: Date;
  /** Zufallsquelle für die Paketkennung (Tests). */
  random?: RandomBytes;
}

export interface BuiltExchange {
  pkg: ExchangePackage;
  /** Medienpfade, die nicht mitgeschickt werden konnten (fehlen, kein Bild, zu groß). */
  skippedMedia: string[];
}

/**
 * Baut das Paket: liest die Medien über `readMedia` (liefert null, wenn die
 * Datei fehlt) und trägt Prüfsummen ins Manifest ein.
 */
export async function buildExchange(
  draft: ExchangeDraft,
  envelope: ExchangeEnvelope,
  readMedia: (path: string) => Promise<Uint8Array | null>,
): Promise<BuiltExchange> {
  const media = new Map<string, Uint8Array>();
  const entries: ExchangeMediaEntry[] = [];
  const skippedMedia: string[] = [];
  for (const path of draft.mediaPaths) {
    let bytes: Uint8Array | null = null;
    const original = draft.mediaOriginals.get(path) ?? path;
    try {
      bytes = await readMedia(original);
    } catch {
      bytes = null;
    }
    const file = mediaEntryName(entries.length, path);
    if (!bytes || bytes.length > EXCHANGE_LIMITS.maxMediaBytes || !isAllowedMedia(file, bytes)) {
      skippedMedia.push(original);
      continue;
    }
    entries.push({ path, file, sha256: await sha256Hex(bytes), size: bytes.length });
    media.set(file, bytes);
  }
  const manifest: ExchangeManifest = {
    format: EXCHANGE_FORMAT,
    version: exchangeVersionFor(entries.map((e) => e.file)),
    id: newUid(envelope.random),
    created: (envelope.now ?? new Date()).toISOString(),
    app: envelope.app,
    sender: { name: envelope.sender.name.trim(), id: envelope.sender.id },
    recipient: envelope.recipient?.trim() || undefined,
    message: envelope.message?.trim() || undefined,
    tree: { persons: draft.persons, families: draft.families },
    living: envelope.living,
    placeholders: draft.placeholders,
    media: entries,
  };
  return { pkg: { manifest, gedcom: draft.gedcom, media }, skippedMedia };
}

/** Vorschlag für den Dateinamen: „Stemmly Anna Wegener 2026-12-13.stemmly“. */
export function exchangeFileName(senderName: string, now: Date = new Date()): string {
  // eslint-disable-next-line no-control-regex
  const name = senderName.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `Stemmly ${name ? `${name} ` : ""}${date}.stemmly`;
}
