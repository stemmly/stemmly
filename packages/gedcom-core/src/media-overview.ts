/**
 * Foto-Übersicht (PLAN-ERWEITERUNGEN 15): alle Medien-Dateien des Baums mit
 * den Stellen, an denen sie hängen – an Personen, Familien, Ereignissen,
 * Quellen, in Geschichten oder als Medien-Datensatz ohne Verweis. Dazu das Umbiegen eines
 * Verweises auf eine andere Datei („Datei suchen…“) und das Entfernen der
 * Verweise auf eine fehlende Datei.
 *
 * Ob eine Datei auf der Platte liegt, prüft die Oberfläche (Desktop); hier
 * geht es nur um die Angaben im Stammbaum.
 */

import { child, childrenOf, decodeValue, type GedcomNode } from "./parser";
import { encodeValue, removeChild, removeRecord, setNodeText } from "./edit";
import { isImageMedia, isRemoteMedia, mediaExtension, photoKey } from "./media-file";
import { fullText } from "./notes";
import { allStories, removeStoryImages, replaceImagesInNotes, storyImages } from "./stories";
import type { GedcomModel } from "./model";

/** Wo ein Foto hängt. */
export type MediaUseKind = "person" | "family" | "event" | "source" | "story" | "other" | "unlinked";

export interface MediaUse {
  kind: MediaUseKind;
  /** Datensatz (Ebene 0), an dem das Foto hängt – bei „unlinked“ der Medien-Datensatz selbst. */
  record: GedcomNode;
  /** Ereignis-Kennzeichen (BIRT, MARR …) bei „event“. */
  event?: string;
  /** Hängt als Beleg an einem Quellenzitat. */
  evidence?: boolean;
}

export interface MediaItem {
  /** Vergleichsschlüssel (siehe `photoKey`). */
  key: string;
  /** FILE-Wert wie beim ersten Vorkommen. */
  url: string;
  title?: string;
  form?: string;
  /** Internetadresse statt Datei. */
  remote: boolean;
  /** Bilddatei (nach Endung oder FORM); sonst z. B. PDF oder Tondatei. */
  image: boolean;
  uses: MediaUse[];
}

/** FILE-Knoten eines OBJE (eingebettet oder Datensatz) mit nicht leerem Wert. */
function fileNodes(holder: GedcomNode): GedcomNode[] {
  return childrenOf(holder, "FILE").filter((f) => f.value !== undefined && decodeValue(f.value).trim() !== "");
}

function formOf(holder: GedcomNode, file: GedcomNode): string | undefined {
  return child(file, "FORM")?.value ?? child(holder, "FORM")?.value;
}

function titleOf(link: GedcomNode, holder: GedcomNode, file: GedcomNode): string | undefined {
  const v = child(link, "TITL")?.value ?? child(holder, "TITL")?.value ?? child(file, "TITL")?.value;
  return v === undefined ? undefined : decodeValue(v);
}

function kindOf(record: GedcomNode, eventTag: string | undefined): MediaUseKind {
  if (eventTag && (record.tag === "INDI" || record.tag === "FAM")) return "event";
  if (record.tag === "INDI") return "person";
  if (record.tag === "FAM") return "family";
  if (record.tag === "SOUR") return "source";
  return "other";
}

/** Alle Medien-Dateien des Baums mit ihren Verwendungen, in Dateireihenfolge. */
export function mediaOverview(model: GedcomModel): MediaItem[] {
  const items = new Map<string, MediaItem>();
  const linkedRecords = new Set<string>();

  const add = (url: string, form: string | undefined, title: string | undefined, use: MediaUse) => {
    const key = photoKey(url);
    let item = items.get(key);
    if (!item) {
      item = { key, url, title, form, remote: isRemoteMedia(url), image: false, uses: [] };
      items.set(key, item);
    }
    item.title ??= title;
    item.form ??= form;
    const same = item.uses.some((u) => u.record === use.record && u.kind === use.kind && u.event === use.event && !!u.evidence === !!use.evidence);
    if (!same) item.uses.push(use);
  };

  const visit = (node: GedcomNode, record: GedcomNode, eventTag: string | undefined, evidence = false) => {
    for (const c of node.children) {
      if (c.tag === "OBJE") {
        const ptr = c.value?.startsWith("@") ? decodeValue(c.value) : undefined;
        const holder = ptr ? model.mediaRecords.get(ptr) : c;
        if (ptr) linkedRecords.add(ptr);
        if (holder) {
          const use: MediaUse = { kind: kindOf(record, eventTag), record, ...(eventTag ? { event: eventTag } : {}), ...(evidence ? { evidence } : {}) };
          for (const f of fileNodes(holder)) add(decodeValue(f.value!).trim(), formOf(holder, f), titleOf(c, holder, f), use);
        }
        continue;
      }
      visit(c, record, eventTag ?? (c.level === 1 && c.children.length > 0 && isEventLike(c.tag) ? c.tag : undefined), evidence || c.tag === "SOUR");
    }
  };

  for (const r of model.file.records) {
    if (r.tag === "HEAD" || r.tag === "TRLR" || r.tag === "OBJE") continue;
    visit(r, r, undefined);
  }
  // Bilder im Text von Geschichten (meist zusätzlich an der Person oder Familie)
  for (const story of allStories(model)) {
    for (const path of storyImages(story.body)) {
      if (path.trim()) add(path.trim(), undefined, undefined, { kind: "story", record: story.owner });
    }
  }
  // Medien-Datensätze: Dateien, auf die nichts verweist, als „ohne Verweis“
  for (const [xref, rec] of model.mediaRecords) {
    for (const f of fileNodes(rec)) {
      const url = decodeValue(f.value!).trim();
      if (!linkedRecords.has(xref)) add(url, formOf(rec, f), titleOf(rec, rec, f), { kind: "unlinked", record: rec });
    }
  }
  for (const item of items.values()) item.image = isImageMedia(item.url, item.form);
  return [...items.values()];
}

/** Ebene-1-Angaben, die als Ereignis zählen (nicht Name, Verweise, Notizen …). */
const NOT_EVENTS = new Set([
  "NAME", "SEX", "FAMC", "FAMS", "HUSB", "WIFE", "CHIL", "NOTE", "SOUR", "OBJE", "CHAN", "REFN", "RIN", "_UID", "UID",
  "ASSO", "ALIA", "SUBM", "RESN", "TITL", "AUTH", "PUBL", "TEXT", "REPO", "DATA", "ABBR", "FILE", "FORM",
]);
function isEventLike(tag: string): boolean {
  return !NOT_EVENTS.has(tag);
}

/** Alle FILE-Knoten im Baum, deren Wert auf die Datei `key` zeigt. */
function filesWithKey(model: GedcomModel, key: string): { file: GedcomNode; holder: GedcomNode }[] {
  const out: { file: GedcomNode; holder: GedcomNode }[] = [];
  const walk = (node: GedcomNode) => {
    for (const c of node.children) {
      if (c.tag === "FILE" && node.tag === "OBJE" && c.value !== undefined && photoKey(decodeValue(c.value)) === key) {
        out.push({ file: c, holder: node });
      }
      walk(c);
    }
  };
  for (const r of model.file.records) {
    if (r.tag === "OBJE" && r.level === 0) {
      for (const c of r.children) {
        if (c.tag === "FILE" && c.value !== undefined && photoKey(decodeValue(c.value)) === key) out.push({ file: c, holder: r });
      }
    }
    if (r.tag !== "OBJE") walk(r);
  }
  return out;
}

/**
 * Lässt alle Verweise auf die Datei `key` auf `newUrl` zeigen (etwa nachdem
 * die Datei gefunden und in den Ordner `medien` kopiert wurde). Eine FORM-
 * Angabe als Endung („jpg“) folgt der neuen Endung. Bilder in Geschichten
 * wandern mit. Liefert die Zahl der geänderten Verweise.
 */
export function relinkMedia(model: GedcomModel, key: string, newUrl: string): number {
  return relinkMediaAll(model, new Map([[key, newUrl]]));
}

/** Wie `relinkMedia` für viele Dateien in einem Durchgang (`photoKey` → neuer Pfad). */
export function relinkMediaAll(model: GedcomModel, targets: ReadonlyMap<string, string>): number {
  let changed = 0;
  const visit = (holder: GedcomNode) => {
    for (const file of holder.children) {
      if (file.tag !== "FILE" || file.value === undefined) continue;
      const newUrl = targets.get(photoKey(decodeValue(file.value)));
      if (newUrl === undefined) continue;
      changed++;
      file.value = encodeValue(newUrl);
      file.trail = undefined;
      const ext = mediaExtension(newUrl);
      if (!ext) continue;
      for (const form of [child(file, "FORM"), child(holder, "FORM")]) {
        // nur eine bloße Endung anpassen, MIME-Typen (GEDCOM 7) und Freitext bleiben
        if (form?.value && /^[a-z0-9]{2,5}$/i.test(form.value.trim()) && form.value.trim().toLowerCase() !== ext) {
          form.value = form.value.trim() === form.value.trim().toUpperCase() ? ext.toUpperCase() : ext;
        }
      }
    }
  };
  const walk = (node: GedcomNode) => {
    if (node.tag === "OBJE") visit(node);
    for (const c of node.children) walk(c);
  };
  for (const r of model.file.records) walk(r);
  return changed + replaceImagesInNotes(model.file.records, (p) => targets.get(photoKey(p)));
}

/**
 * Entfernt alle Verweise auf die Datei `key`: die FILE-Angabe, ein dadurch
 * leeres eingebettetes OBJE und einen dadurch leeren Medien-Datensatz samt
 * aller Verweise darauf; in Geschichten entfällt das Bild mit seiner
 * Unterschrift. Die Datei selbst bleibt unberührt. Liefert die Zahl der
 * entfernten Verweise (OBJE an Personen, Familien … und Bilder in Geschichten).
 */
export function removeMediaReferences(model: GedcomModel, key: string): number {
  const hits = filesWithKey(model, key);
  const emptied = new Set<string>();
  let removed = 0;
  const parents = new Map<GedcomNode, GedcomNode>();
  const index = (node: GedcomNode) => {
    for (const c of node.children) {
      parents.set(c, node);
      index(c);
    }
  };
  for (const r of model.file.records) index(r);

  for (const { file, holder } of hits) {
    removeChild(holder, file);
    if (fileNodes(holder).length > 0) continue;
    if (holder.level === 0) {
      if (holder.xref) emptied.add(holder.xref);
      continue;
    }
    const parent = parents.get(holder);
    if (parent) {
      removeChild(parent, holder);
      removed++;
    }
  }
  if (emptied.size > 0) {
    const dropPointers = (node: GedcomNode) => {
      for (const c of [...node.children]) {
        if (c.tag === "OBJE" && c.value && emptied.has(decodeValue(c.value))) {
          removeChild(node, c);
          removed++;
        } else dropPointers(c);
      }
    };
    for (const r of model.file.records) if (!(r.level === 0 && r.xref && emptied.has(r.xref))) dropPointers(r);
    for (const r of model.file.records.filter((r) => r.tag === "OBJE" && r.xref && emptied.has(r.xref))) removeRecord(model.file, r);
  }
  for (const story of allStories(model)) {
    const count = storyImages(story.body).filter((p) => photoKey(p) === key).length;
    if (count === 0) continue;
    setNodeText(story.node, removeStoryImages(fullText(story.node), (p) => photoKey(p) === key));
    removed += count;
  }
  return removed;
}
