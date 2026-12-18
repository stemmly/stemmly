/**
 * Ausschnitt weitergeben (PLAN-ERWEITERUNGEN 17): einem Verwandten nur den
 * Teil des Stammbaums schicken, der ihn betrifft – die Ahnen einer Person,
 * eine Linie (alle Nachkommen) oder beides, auf Wunsch mit eingeheirateten
 * Partnern und Geschwistern; mit Fotos als ZIP-Datei mit GEDCOM 5.5.1 und
 * einem Ordner `medien`, die auch ältere Programme lesen.
 */
import { zipSync, type Zippable } from "fflate";
import { decodeValue, parseGedcom, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { type GedcomModel } from "./model";
import { encodeValue, setNodeText } from "./edit";
import { fullText } from "./notes";
import { isTaskText } from "./tasks";
import { replaceStoryImages, storyImages } from "./stories";
import { EXCHANGE_LIMITS, type ExchangeLimits } from "./exchange-package";

export interface ExcerptOptions {
  /** Ausgangsperson. */
  root: string;
  /** Generationen der Vorfahren: 0 = keine, `Infinity` = alle. */
  ancestors: number;
  /** Generationen der Nachkommen: 0 = keine, `Infinity` = alle (eine ganze Linie). */
  descendants: number;
  /** Partner aller aufgenommenen Personen (eingeheiratete Ehepartner). */
  spouses: boolean;
  /** Geschwister (auch Halbgeschwister) der Ausgangsperson und ihrer Vorfahren. */
  siblings: boolean;
}

/**
 * Personen eines Ausschnitts. Vorfahren zählen über alle Elternfamilien
 * (auch Adoptiv- und Pflegeeltern), Nachkommen über alle Kinder.
 */
export function selectExcerpt(model: GedcomModel, o: ExcerptOptions): Set<string> {
  const root = model.individual(o.root);
  if (!root) return new Set();
  const out = new Set<string>([o.root]);

  const ancestors: string[] = [];
  let level = [o.root];
  for (let g = 1; g <= o.ancestors && level.length; g++) {
    const next: string[] = [];
    for (const x of level) {
      for (const pf of model.parentFamiliesOf(model.individual(x)!)) {
        for (const p of model.parentsIn(pf.fam)) {
          if (out.has(p.xref!)) continue;
          out.add(p.xref!);
          ancestors.push(p.xref!);
          next.push(p.xref!);
        }
      }
    }
    level = next;
  }

  level = [o.root];
  for (let g = 1; g <= o.descendants && level.length; g++) {
    const next: string[] = [];
    for (const x of level) {
      for (const c of model.childrenOfPerson(model.individual(x)!)) {
        if (out.has(c.xref!)) continue;
        out.add(c.xref!);
        next.push(c.xref!);
      }
    }
    level = next;
  }

  if (o.siblings) {
    for (const x of [o.root, ...ancestors]) {
      const indi = model.individual(x)!;
      for (const pf of model.parentFamiliesOf(indi)) {
        for (const parent of model.parentsIn(pf.fam)) for (const c of model.childrenOfPerson(parent)) out.add(c.xref!);
        for (const c of model.childrenIn(pf.fam)) out.add(c.xref!);
      }
    }
  }

  if (o.spouses) {
    for (const x of [...out]) {
      const indi = model.individual(x)!;
      for (const fam of model.familiesAsSpouse(indi)) {
        const sp = model.spouseIn(fam, indi);
        if (sp) out.add(sp.xref!);
      }
    }
  }
  return out;
}

/** Entfernt Aufgaben („Aufgabe: …“): Arbeitsnotizen, die nicht weitergehen sollen. */
export function removeTaskNotes(gedcom: string): string {
  const file = parseGedcom(gedcom);
  let changed = false;
  const walk = (node: GedcomNode) => {
    const before = node.children.length;
    node.children = node.children.filter((c) => !(c.tag === "NOTE" && !isPointerValue(c.value) && isTaskText(fullText(c))));
    if (node.children.length !== before) changed = true;
    for (const c of node.children) walk(c);
  };
  for (const r of file.records) walk(r);
  return changed ? serializeGedcom(file) : gedcom;
}

const isPointerValue = (v: string | undefined) => !!v && /^@[^@#][^@]*@$/.test(v.trim());
const isRemote = (p: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(p);

/** Name der Fotos im ZIP: Ordner `medien`. */
export const EXCERPT_MEDIA_DIR = "medien/";

/** Alle lokalen Fotopfade eines GEDCOM-Texts: `FILE`-Verweise und Bilder in Geschichten. */
export function excerptMediaPaths(gedcom: string): string[] {
  const out = new Set<string>();
  const walk = (n: GedcomNode) => {
    if (n.tag === "FILE" && n.value?.trim()) out.add(decodeValue(n.value).trim());
    if (n.tag === "NOTE" && !isPointerValue(n.value)) for (const p of storyImages(fullText(n))) out.add(p.trim());
    for (const c of n.children) walk(c);
  };
  // HEAD.FILE ist der Name der GEDCOM-Datei, kein Foto
  for (const r of parseGedcom(gedcom).records) if (r.tag !== "HEAD") walk(r);
  return [...out].filter((p) => p && !isRemote(p)).sort();
}

/** Dateiname im Ordner `medien`: ohne Pfad, ohne unzulässige Zeichen, eindeutig. */
function entryName(path: string, used: Set<string>): string {
  const base = (path.split(/[\\/]/).pop() ?? "").normalize("NFC");
  const m = /^(.*?)(\.[a-z0-9]+)?$/i.exec(base)!;
  const stem =
    (m[1] ?? "")
      // eslint-disable-next-line no-control-regex
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, "-")
      .replace(/\.{2,}/g, ".")
      .replace(/^[.\s-]+|[.\s-]+$/g, "")
      .slice(0, 80) || "foto";
  const ext = (m[2] ?? "").toLowerCase();
  let name = `${stem}${ext}`;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${stem}-${i}${ext}`;
  used.add(name.toLowerCase());
  return EXCERPT_MEDIA_DIR + name;
}

export interface ExcerptZip {
  bytes: Uint8Array;
  /** Anzahl der mitgepackten Fotos. */
  media: number;
  /** Fotos, deren Datei fehlt oder zu groß ist; ihr Verweis bleibt stehen. */
  skipped: string[];
}

/**
 * ZIP-Datei mit `<name>.ged` (GEDCOM 5.5.1, UTF-8) und den Fotos im Ordner
 * `medien`; die Verweise in der Datei zeigen relativ dorthin. Entpackt
 * öffnet jedes Programm die `.ged` und findet die Fotos daneben.
 */
export async function buildExcerptZip(
  gedcom551: string,
  treeName: string,
  readMedia: (path: string) => Promise<Uint8Array | null>,
  limits: ExchangeLimits = EXCHANGE_LIMITS,
): Promise<ExcerptZip> {
  const mapping = new Map<string, string>();
  const used = new Set<string>();
  const skipped: string[] = [];
  const zip: Zippable = {};
  let total = 0;
  for (const path of excerptMediaPaths(gedcom551)) {
    let bytes: Uint8Array | null = null;
    try {
      bytes = await readMedia(path);
    } catch {
      bytes = null;
    }
    if (!bytes || bytes.length > limits.maxMediaBytes || total + bytes.length > limits.maxPackageBytes || mapping.size + 2 > limits.maxEntries) {
      skipped.push(path);
      continue;
    }
    const entry = entryName(path, used);
    mapping.set(path, entry);
    // Fotos sind schon komprimiert: nur speichern
    zip[entry] = [bytes, { level: 0 }];
    total += bytes.length;
  }

  const file = parseGedcom(gedcom551);
  const walk = (n: GedcomNode) => {
    if (n.tag === "FILE" && n.value) {
      const next = mapping.get(decodeValue(n.value).trim());
      if (next) {
        n.value = encodeValue(next);
        n.trail = undefined;
      }
    }
    if (n.tag === "NOTE" && !isPointerValue(n.value)) {
      const text = fullText(n);
      const next = replaceStoryImages(text, (p) => mapping.get(p.trim()));
      if (next !== text) setNodeText(n, next);
    }
    for (const c of n.children) walk(c);
  };
  for (const r of file.records) if (r.tag !== "HEAD") walk(r);
  file.hasBom = false;

  const safeName = treeName.replace(/[\\/:*?"<>|]+/g, "-").trim() || "Stammbaum";
  const ordered: Zippable = { [`${safeName}.ged`]: new TextEncoder().encode(serializeGedcom(file)) };
  for (const [k, v] of Object.entries(zip)) ordered[k] = v;
  return { bytes: zipSync(ordered), media: mapping.size, skipped };
}
