/**
 * Quellen, Archive und Zitate (Plan 2.1; Vorbild: Gramps Quelle → Zitat →
 * Archiv mit Vertrauensstufe). Alles bleibt GEDCOM 5.5.1:
 *
 *   0 @S1@ SOUR              Quelle (TITL, AUTH, PUBL, ABBR, TEXT, REPO)
 *   0 @R1@ REPO              Archiv (NAME, ADDR)
 *   n SOUR @S1@              Zitat an Person/Familie/Ereignis
 *     +1 PAGE …              Fundstelle
 *     +1 QUAY 0–3            Vertrauensstufe
 *     +1 DATA / +2 DATE …    Datum des Eintrags
 *            / +2 TEXT …    Transkription
 *
 * Unbekannte Unterstrukturen (z. B. MyHeritage `EVEN`/`ROLE`) bleiben erhalten.
 */

import { localized } from "./i18n";
import { child, childrenOf, childValue, decodeValue, type GedcomFile, type GedcomNode } from "./parser";
import { fullText } from "./notes";
import { eventLabels, mediaOf, nameOf, type GedcomModel } from "./model";
import { photoKey } from "./media-file";
import { encodeValue, insertChild, insertRecord, makeNode, removeChild, removeRecord, setChildValue } from "./edit";

export const QUALITY_LABELS_DE: Record<string, { label: string; hint: string }> = {
  "0": { label: "unzuverlässig", hint: "Unzuverlässiger Beleg oder bloße Schätzung" },
  "1": { label: "fraglich", hint: "Beleg von fraglicher Zuverlässigkeit (Erinnerung, Familienüberlieferung)" },
  "2": { label: "sekundär", hint: "Sekundärquelle, Eintrag erst später erfolgt" },
  "3": { label: "primär", hint: "Direkter, zeitnaher Beleg (z. B. Kirchenbucheintrag)" },
};

export const QUALITY_LABELS_EN: Record<string, { label: string; hint: string }> = {
  "0": { label: "unreliable", hint: "Unreliable evidence or a mere estimate" },
  "1": { label: "questionable", hint: "Evidence of questionable reliability (memory, family tradition)" },
  "2": { label: "secondary", hint: "Secondary source, recorded some time after the event" },
  "3": { label: "primary", hint: "Direct, contemporary evidence (e.g. a church register entry)" },
};

/** Vertrauensstufen (QUAY 0–3) in der aktuellen Sprache. */
export function qualityLabels(): Record<string, { label: string; hint: string }> {
  return localized({ de: QUALITY_LABELS_DE, en: QUALITY_LABELS_EN });
}

const RECORD_KIND = { de: { FAM: "Familie", INDI: "Person" }, en: { FAM: "Family", INDI: "Person" } };

export interface RepositoryRef {
  xref: string;
  name?: string;
  callNumber?: string;
}

export interface SourceInfo {
  xref: string;
  node: GedcomNode;
  title: string;
  author?: string;
  publication?: string;
  abbreviation?: string;
  text?: string;
  repositories: RepositoryRef[];
  /** Anzahl Zitate im Baum. */
  citationCount: number;
}

export interface RepositoryInfo {
  xref: string;
  node: GedcomNode;
  name: string;
  address?: string;
  sourceCount: number;
}

export interface CitationUse {
  /** SOUR-Zitatknoten. */
  node: GedcomNode;
  recordXref: string;
  /** Person zum Öffnen (bei Familien ein Partner). */
  personXref?: string;
  /** Wo zitiert, z. B. „Person“, „Geburt“, „Heirat“. */
  context: string;
  page?: string;
}

const val = (n: GedcomNode | undefined, tag: string) => {
  const v = n ? childValue(n, tag) : undefined;
  return v === undefined ? undefined : decodeValue(v);
};

/** Mehrzeiliger Text eines Unterknotens (mit CONC/CONT). */
function textOf(node: GedcomNode, tag: string): string | undefined {
  const c = child(node, tag);
  return c ? fullText(c) : undefined;
}

/**
 * Setzt einen (ggf. mehrzeiligen) Textwert als Unterknoten; leer = entfernen.
 * Mehrzeiliges wird über CONT abgebildet.
 */
export function setTextChild(parent: GedcomNode, tag: string, text: string | undefined): void {
  const existing = child(parent, tag);
  if (text === undefined || !text.trim()) {
    if (existing) removeChild(parent, existing);
    return;
  }
  const lines = encodeValue(text.trim()).split("\n");
  const node = existing ?? makeNode(parent.level + 1, tag);
  if (!existing) insertChild(parent, node);
  node.value = lines[0];
  node.trail = undefined;
  node.children = node.children.filter((c) => c.tag !== "CONT" && c.tag !== "CONC");
  for (const line of lines.slice(1)) node.children.push({ ...makeNode(node.level + 1, "CONT", line), eol: node.eol });
}

const pointer = (n: GedcomNode) => (n.value === undefined ? undefined : decodeValue(n.value));

function personFor(model: GedcomModel, record: GedcomNode): string | undefined {
  if (record.tag === "INDI") return record.xref;
  if (record.tag !== "FAM") return undefined;
  return [childValue(record, "HUSB"), childValue(record, "WIFE")].find((x) => x && model.individuals.has(x));
}

/** Alle Zitate im Baum, gruppiert nach Quelle. */
export function citationUses(model: GedcomModel): Map<string, CitationUse[]> {
  const out = new Map<string, CitationUse[]>();
  for (const record of model.file.records) {
    if (!record.xref || record.tag === "SOUR") continue;
    const walk = (node: GedcomNode, context: string) => {
      for (const c of node.children) {
        if (c.tag === "SOUR") {
          const x = pointer(c);
          if (x && x.startsWith("@")) {
            if (!out.has(x)) out.set(x, []);
            out.get(x)!.push({
              node: c,
              recordXref: record.xref!,
              personXref: personFor(model, record),
              context,
              page: val(c, "PAGE"),
            });
          }
          continue;
        }
        walk(c, eventLabels()[c.tag] ?? context);
      }
    };
    walk(record, (localized(RECORD_KIND) as Record<string, string>)[record.tag] ?? record.tag);
  }
  return out;
}

export function listRepositories(model: GedcomModel): RepositoryInfo[] {
  const counts = new Map<string, number>();
  for (const s of model.sources.values()) {
    for (const r of childrenOf(s, "REPO")) {
      const x = pointer(r);
      if (x) counts.set(x, (counts.get(x) ?? 0) + 1);
    }
  }
  return [...model.repositories.values()]
    .map((node) => ({
      xref: node.xref!,
      node,
      name: val(node, "NAME") ?? "(ohne Namen)",
      address: textOf(node, "ADDR"),
      sourceCount: counts.get(node.xref!) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export function sourceInfo(model: GedcomModel, node: GedcomNode, uses?: Map<string, CitationUse[]>): SourceInfo {
  return {
    xref: node.xref!,
    node,
    title: textOf(node, "TITL") ?? val(node, "ABBR") ?? "(ohne Titel)",
    author: textOf(node, "AUTH"),
    publication: textOf(node, "PUBL"),
    abbreviation: val(node, "ABBR"),
    text: textOf(node, "TEXT"),
    repositories: childrenOf(node, "REPO").map((r) => {
      const xref = pointer(r) ?? "";
      const repo = model.repositories.get(xref);
      return { xref, name: repo ? val(repo, "NAME") : undefined, callNumber: val(r, "CALN") };
    }),
    citationCount: (uses ?? citationUses(model)).get(node.xref!)?.length ?? 0,
  };
}

/** Alle Quellen, alphabetisch nach Titel. */
export function listSources(model: GedcomModel): SourceInfo[] {
  const uses = citationUses(model);
  return [...model.sources.values()]
    .map((s) => sourceInfo(model, s, uses))
    .sort((a, b) => a.title.localeCompare(b.title, "de"));
}

// --- Bearbeiten: Quellen und Archive --------------------------------------

function nextXrefFor(file: GedcomFile, prefix: string): string {
  let max = 0;
  const re = new RegExp(`^@${prefix}(\\d+)@$`);
  for (const r of file.records) {
    const m = r.xref && re.exec(r.xref);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `@${prefix}${max + 1}@`;
}

export interface SourceFields {
  title?: string;
  author?: string;
  publication?: string;
  abbreviation?: string;
  text?: string;
}

export function setSourceFields(src: GedcomNode, f: SourceFields): void {
  if (f.title !== undefined) setTextChild(src, "TITL", f.title);
  if (f.author !== undefined) setTextChild(src, "AUTH", f.author);
  if (f.publication !== undefined) setTextChild(src, "PUBL", f.publication);
  if (f.abbreviation !== undefined) {
    setChildValue(src, "ABBR", f.abbreviation.trim() ? encodeValue(f.abbreviation.trim()) : undefined);
  }
  if (f.text !== undefined) setTextChild(src, "TEXT", f.text);
}

export function createSource(model: GedcomModel, f: SourceFields): GedcomNode {
  const src = makeNode(0, "SOUR", undefined, nextXrefFor(model.file, "S"));
  setSourceFields(src, f);
  insertRecord(model.file, src);
  model.sources.set(src.xref!, src);
  return src;
}

/**
 * Löscht eine Quelle. Wird sie noch zitiert, passiert nichts (Rückgabe
 * false), außer `removeCitations` ist gesetzt — dann verschwinden die Zitate mit.
 */
export function deleteSource(model: GedcomModel, xref: string, removeCitations = false): boolean {
  const src = model.sources.get(xref);
  if (!src) return false;
  const uses = citationUses(model).get(xref) ?? [];
  if (uses.length && !removeCitations) return false;
  const strip = (node: GedcomNode) => {
    for (const c of [...node.children]) {
      if (c.tag === "SOUR" && pointer(c) === xref) removeChild(node, c);
      else strip(c);
    }
  };
  for (const r of model.file.records) if (r !== src) strip(r);
  removeRecord(model.file, src);
  model.sources.delete(xref);
  return true;
}

export interface RepositoryFields {
  name?: string;
  address?: string;
}

export function setRepositoryFields(repo: GedcomNode, f: RepositoryFields): void {
  if (f.name !== undefined) setChildValue(repo, "NAME", f.name.trim() ? encodeValue(f.name.trim()) : undefined);
  if (f.address !== undefined) setTextChild(repo, "ADDR", f.address);
}

export function createRepository(model: GedcomModel, f: RepositoryFields): GedcomNode {
  const repo = makeNode(0, "REPO", undefined, nextXrefFor(model.file, "R"));
  setRepositoryFields(repo, f);
  insertRecord(model.file, repo);
  model.repositories.set(repo.xref!, repo);
  return repo;
}

/** Verknüpft Quelle und Archiv (mit Signatur `CALN`); ersetzt eine bestehende Verknüpfung zum selben Archiv. */
export function linkRepository(src: GedcomNode, repoXref: string, callNumber?: string): void {
  let ref = childrenOf(src, "REPO").find((r) => pointer(r) === repoXref);
  if (!ref) {
    ref = makeNode(src.level + 1, "REPO", repoXref);
    insertChild(src, ref);
  }
  setChildValue(ref, "CALN", callNumber?.trim() ? encodeValue(callNumber.trim()) : undefined);
}

export function unlinkRepository(src: GedcomNode, repoXref: string): void {
  for (const r of childrenOf(src, "REPO")) if (pointer(r) === repoXref) removeChild(src, r);
}

// --- Bearbeiten: Zitate ---------------------------------------------------

export interface CitationFields {
  /** Fundstelle (PAGE). */
  page?: string;
  /** Vertrauensstufe "0"–"3"; "" = entfernen. */
  quality?: string;
  /** Datum des Eintrags (GEDCOM-Datum, DATA/DATE). */
  date?: string;
  /** Transkription (DATA/TEXT). */
  text?: string;
  /** Notiz zum Zitat. */
  note?: string;
}

export function setCitationFields(cit: GedcomNode, f: CitationFields): void {
  if (f.page !== undefined) setChildValue(cit, "PAGE", f.page.trim() ? encodeValue(f.page.trim()) : undefined);
  if (f.quality !== undefined) {
    setChildValue(cit, "QUAY", /^[0-3]$/.test(f.quality) ? f.quality : undefined);
  }
  if (f.date !== undefined || f.text !== undefined) {
    let data = child(cit, "DATA");
    if (!data) {
      data = makeNode(cit.level + 1, "DATA");
      insertChild(cit, data);
    }
    if (f.date !== undefined) setChildValue(data, "DATE", f.date.trim() ? f.date.trim() : undefined);
    if (f.text !== undefined) setTextChild(data, "TEXT", f.text);
    if (data.children.length === 0) removeChild(cit, data);
  }
  if (f.note !== undefined) setTextChild(cit, "NOTE", f.note);
}

/** Hängt ein Zitat an Person, Familie oder Ereignis. */
export function addCitation(parent: GedcomNode, sourceXref: string, f: CitationFields = {}): GedcomNode {
  const cit = makeNode(parent.level + 1, "SOUR", sourceXref);
  insertChild(parent, cit);
  setCitationFields(cit, f);
  return cit;
}

export function removeCitation(parent: GedcomNode, cit: GedcomNode): void {
  removeChild(parent, cit);
}

// --- Doppelte Quellen ------------------------------------------------------

const norm = (s: string | undefined) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Gruppen von Quellen mit gleichem Titel und Autor (Kandidaten zum Zusammenführen). */
export function findDuplicateSources(model: GedcomModel): SourceInfo[][] {
  const groups = new Map<string, SourceInfo[]>();
  for (const s of listSources(model)) {
    const key = `${norm(s.title)}|${norm(s.author)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(s);
  }
  // Meistzitierte Quelle zuerst — sie wird beim Zusammenführen behalten.
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => g.sort((a, b) => b.citationCount - a.citationCount || a.xref.localeCompare(b.xref)));
}

/**
 * Führt `dropXref` in `keepXref` zusammen: alle Zitate zeigen danach auf
 * `keepXref`, Archiv-Verknüpfungen und fehlende Felder werden übernommen,
 * die doppelte Quelle wird gelöscht.
 */
export function mergeSources(model: GedcomModel, keepXref: string, dropXref: string): boolean {
  const keep = model.sources.get(keepXref);
  const drop = model.sources.get(dropXref);
  if (!keep || !drop || keep === drop) return false;
  const rewrite = (node: GedcomNode) => {
    for (const c of node.children) {
      if (c.tag === "SOUR" && pointer(c) === dropXref) {
        c.value = keepXref;
        c.trail = undefined;
      }
      rewrite(c);
    }
  };
  for (const r of model.file.records) if (r !== drop) rewrite(r);
  for (const tag of ["TITL", "AUTH", "PUBL", "ABBR", "TEXT"]) {
    const from = child(drop, tag);
    if (from && !child(keep, tag)) insertChild(keep, from);
  }
  for (const r of childrenOf(drop, "REPO")) {
    const x = pointer(r);
    if (x && !childrenOf(keep, "REPO").some((k) => pointer(k) === x)) insertChild(keep, r);
  }
  for (const n of childrenOf(drop, "NOTE")) insertChild(keep, n);
  const files = new Set(mediaOf(keep, model).map((m) => photoKey(m.url)));
  for (const m of mediaOf(drop, model)) if (!files.has(photoKey(m.url))) insertChild(keep, m.node);
  removeRecord(model.file, drop);
  model.sources.delete(dropXref);
  return true;
}

/** Kurzbezeichnung einer Zitat-Fundstelle für Listen. */
export function citationLabel(model: GedcomModel, use: CitationUse): string {
  const p = use.personXref ? model.individuals.get(use.personXref) : undefined;
  return `${p ? nameOf(p).full : use.recordXref} · ${use.context}`;
}
