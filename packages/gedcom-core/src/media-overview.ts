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
import { photoKey } from "./photo-tags";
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

const REMOTE_RE = /^https?:\/\//i;
const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "tif", "tiff"]);

export function isRemoteMedia(url: string): boolean {
  return REMOTE_RE.test(url.trim());
}

/** Endung eines Pfads oder einer Adresse in Kleinbuchstaben (ohne Abfrageteil). */
export function mediaExtension(url: string): string {
  const path = url.trim().split(/[?#]/)[0];
  const name = path.split(/[\\/]/).pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** Dateiname ohne Ordner (Anzeige, Suche nach gleichnamigen Dateien). */
export function mediaFileName(url: string): string {
  return url.trim().split(/[?#]/)[0].split(/[\\/]/).pop() ?? url;
}

function isImage(url: string, form: string | undefined): boolean {
  const ext = mediaExtension(url);
  if (ext) return IMAGE_EXT.has(ext);
  const f = (form ?? "").toLowerCase().replace(/^image\//, "");
  // Internetadressen ohne Endung (z. B. MyHeritage) sind fast immer Fotos
  return f ? IMAGE_EXT.has(f) : isRemoteMedia(url);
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
    const same = item.uses.some((u) => u.record === use.record && u.kind === use.kind && u.event === use.event);
    if (!same) item.uses.push(use);
  };

  const visit = (node: GedcomNode, record: GedcomNode, eventTag: string | undefined) => {
    for (const c of node.children) {
      if (c.tag === "OBJE") {
        const ptr = c.value?.startsWith("@") ? decodeValue(c.value) : undefined;
        const holder = ptr ? model.mediaRecords.get(ptr) : c;
        if (ptr) linkedRecords.add(ptr);
        if (holder) {
          const use: MediaUse = { kind: kindOf(record, eventTag), record, ...(eventTag ? { event: eventTag } : {}) };
          for (const f of fileNodes(holder)) add(decodeValue(f.value!).trim(), formOf(holder, f), titleOf(c, holder, f), use);
        }
        continue;
      }
      visit(c, record, eventTag ?? (c.level === 1 && c.children.length > 0 && isEventLike(c.tag) ? c.tag : undefined));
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
  for (const item of items.values()) item.image = isImage(item.url, item.form);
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
  const hits = filesWithKey(model, key);
  const ext = mediaExtension(newUrl);
  for (const { file, holder } of hits) {
    file.value = encodeValue(newUrl);
    file.trail = undefined;
    if (!ext) continue;
    for (const form of [child(file, "FORM"), child(holder, "FORM")]) {
      // nur eine bloße Endung anpassen, MIME-Typen (GEDCOM 7) und Freitext bleiben
      if (form?.value && /^[a-z0-9]{2,5}$/i.test(form.value.trim()) && form.value.trim().toLowerCase() !== ext) {
        form.value = form.value.trim() === form.value.trim().toUpperCase() ? ext.toUpperCase() : ext;
      }
    }
  }
  return hits.length + replaceImagesInNotes(model.file.records, (p) => (photoKey(p) === key ? newUrl : undefined));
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
