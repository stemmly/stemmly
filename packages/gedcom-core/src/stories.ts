/**
 * Geschichten: Erinnerungen und Erzählungen zu einer Person oder Familie,
 * mit einfacher Formatierung und Fotos.
 *
 * Gespeichert wird GEDCOM-kompatibel als gewöhnliche Notiz, deren erste Zeile
 * „Geschichte: <Titel>“ lautet (englisch „Story: <title>“) — so bleibt der
 * Text auch in anderen Programmen lesbar. Normale Notizen (`notesOf`) blenden
 * Geschichten aus.
 *
 * Formatierung (eine kleine Auswahl aus Markdown, ohne HTML):
 *
 *   ## Zwischenüberschrift
 *   **fett**, *kursiv*, ***fett und kursiv***
 *   - Aufzählung
 *   > Zitat
 *   ![Bildunterschrift](medien/foto.jpg)      (in einer eigenen Zeile)
 *
 * Absätze sind durch eine Leerzeile getrennt; ein einfacher Zeilenumbruch
 * bleibt ein Zeilenumbruch.
 */
import { localized } from "./i18n";
import { childrenOf, decodeValue, type GedcomNode } from "./parser";
import { fullText } from "./notes";
import { encodeValue, insertChild, makeNode, removeChild, setNodeText } from "./edit";
import { nameOf, type GedcomModel } from "./model";

export const STORY_RE = /^\s*(geschichte|story)\s*:[ \t]*/i;

/** Präfix, mit dem neue oder geänderte Geschichten geschrieben werden. */
export function storyPrefix(): string {
  return localized({ de: "Geschichte", en: "Story" });
}

export interface StoryInfo {
  node: GedcomNode;
  /** Person oder Familie, zu der die Geschichte gehört. */
  owner: GedcomNode;
  title: string;
  /** Text mit Formatierung (ohne die Titelzeile). */
  body: string;
}

export function isStoryText(text: string): boolean {
  return STORY_RE.test(text);
}

/** Zerlegt den Notiztext in Titel und Text; undefined, wenn es keine Geschichte ist. */
export function parseStoryText(text: string): { title: string; body: string } | undefined {
  const m = STORY_RE.exec(text);
  if (!m) return undefined;
  const rest = text.slice(m[0].length);
  const end = rest.indexOf("\n");
  const title = (end < 0 ? rest : rest.slice(0, end)).trim();
  const body = end < 0 ? "" : rest.slice(end + 1).replace(/^\n+/, "").trimEnd();
  return { title, body };
}

/** Notiztext einer Geschichte: Titelzeile, Leerzeile, Text. */
export function storyText(title: string, body: string): string {
  const head = `${storyPrefix()}: ${title.replace(/\s+/g, " ").trim()}`;
  const text = body.replace(/\r\n?/g, "\n").trim();
  return text ? `${head}\n\n${text}` : head;
}

function parseStory(owner: GedcomNode, node: GedcomNode): StoryInfo | undefined {
  if (node.value !== undefined && /^@[^@#][^@]*@$/.test(decodeValue(node.value))) return undefined;
  const parsed = parseStoryText(fullText(node));
  return parsed ? { node, owner, ...parsed } : undefined;
}

/** Geschichten einer Person oder Familie, in der Reihenfolge der Datei. */
export function storiesOf(owner: GedcomNode): StoryInfo[] {
  return childrenOf(owner, "NOTE")
    .map((n) => parseStory(owner, n))
    .filter((s): s is StoryInfo => !!s);
}

/** Geschichten einer Person samt denen ihrer Familien (als Partner). */
export function storiesAround(model: GedcomModel, indi: GedcomNode): StoryInfo[] {
  return [...storiesOf(indi), ...model.familiesAsSpouse(indi).flatMap(storiesOf)];
}

/** Bezeichnung des Besitzers: Name der Person bzw. „A und B“ bei einer Familie. */
export function storyOwnerName(model: GedcomModel, owner: GedcomNode): string {
  if (owner.tag !== "FAM") return nameOf(owner).full;
  const partners = model.parentsIn(owner).map((p) => nameOf(p).full);
  return partners.join(localized({ de: " und ", en: " and " })) || localized({ de: "Familie", en: "Family" });
}

/** Alle Geschichten im Stammbaum, nach Besitzer und Titel sortiert. */
export function allStories(model: GedcomModel): StoryInfo[] {
  const out: StoryInfo[] = [];
  for (const indi of model.individuals.values()) out.push(...storiesOf(indi));
  for (const fam of model.families.values()) out.push(...storiesOf(fam));
  const key = (s: StoryInfo) => storyOwnerName(model, s.owner);
  return out.sort((a, b) => key(a).localeCompare(key(b), "de") || a.title.localeCompare(b.title, "de"));
}

export function addStory(owner: GedcomNode, title: string, body: string): GedcomNode {
  const node = makeNode(owner.level + 1, "NOTE");
  insertChild(owner, node);
  setNodeText(node, storyText(title, body));
  return node;
}

export function setStory(story: Pick<StoryInfo, "node">, title: string, body: string): void {
  setNodeText(story.node, storyText(title, body));
}

export function removeStory(story: Pick<StoryInfo, "node" | "owner">): void {
  removeChild(story.owner, story.node);
}

// --- Formatierung ------------------------------------------------------------

export interface StoryInline {
  type: "text" | "bold" | "italic" | "boldItalic";
  text: string;
}

export type StoryBlock =
  | { type: "paragraph"; lines: StoryInline[][] }
  | { type: "heading"; inlines: StoryInline[] }
  | { type: "list"; items: StoryInline[][] }
  | { type: "quote"; lines: StoryInline[][] }
  | { type: "image"; path: string; caption: string };

const IMAGE_RE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const IMAGE_ANYWHERE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const INLINE_RE = /\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*|(?<![\p{L}\p{N}])_([^_\n]+?)_(?![\p{L}\p{N}])/gu;

/** Zerlegt eine Zeile in normalen, fetten, kursiven und fett-kursiven Text. */
export function parseStoryInline(line: string): StoryInline[] {
  const out: StoryInline[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE_RE)) {
    if (m.index > last) out.push({ type: "text", text: line.slice(last, m.index) });
    out.push(
      m[1] !== undefined ? { type: "boldItalic", text: m[1] } : m[2] !== undefined ? { type: "bold", text: m[2] } : { type: "italic", text: m[3] ?? m[4] },
    );
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ type: "text", text: line.slice(last) });
  return out;
}

/** Zerlegt den Text einer Geschichte in Blöcke (Absätze, Überschriften, Listen, Zitate, Bilder). */
export function parseStoryBody(body: string): StoryBlock[] {
  const blocks: StoryBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", lines: paragraph.map(parseStoryInline) });
    paragraph = [];
  };
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const trimmed = line.trim();
    const image = IMAGE_RE.exec(trimmed);
    const last = blocks[blocks.length - 1];
    if (!trimmed) {
      flush();
    } else if (image) {
      flush();
      blocks.push({ type: "image", caption: image[1].trim(), path: decodePath(image[2]) });
    } else if (/^#{1,6}\s+/.test(trimmed)) {
      flush();
      blocks.push({ type: "heading", inlines: parseStoryInline(trimmed.replace(/^#{1,6}\s+/, "")) });
    } else if (/^[-*•]\s+/.test(trimmed)) {
      flush();
      const item = parseStoryInline(trimmed.replace(/^[-*•]\s+/, ""));
      if (last?.type === "list") last.items.push(item);
      else blocks.push({ type: "list", items: [item] });
    } else if (/^>\s?/.test(trimmed)) {
      flush();
      const text = parseStoryInline(trimmed.replace(/^>\s?/, ""));
      if (last?.type === "quote") last.lines.push(text);
      else blocks.push({ type: "quote", lines: [text] });
    } else {
      paragraph.push(trimmed);
    }
  }
  flush();
  return blocks;
}

/** Pfad in der Schreibweise des Texts: Leerzeichen und Klammern sind kodiert. */
const encodePath = (path: string) => path.replace(/%/g, "%25").replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

const plain = (inlines: StoryInline[]) => inlines.map((i) => i.text).join("");

/** Text ohne Formatierungszeichen (für Berichte und Vorschauen); Bilder als „[Bildunterschrift]“. */
export function storyPlainText(body: string): string {
  return parseStoryBody(body)
    .map((b) => {
      switch (b.type) {
        case "paragraph":
          return b.lines.map(plain).join("\n");
        case "heading":
          return plain(b.inlines);
        case "list":
          return b.items.map((i) => `– ${plain(i)}`).join("\n");
        case "quote":
          return b.lines.map((l) => `„${plain(l)}“`).join("\n");
        case "image":
          return b.caption ? `[${b.caption}]` : "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

/** Pfade aller Bilder einer Geschichte. */
export function storyImages(body: string): string[] {
  return [...body.matchAll(IMAGE_ANYWHERE)].map((m) => decodePath(m[2]));
}

/** Ersetzt Bildpfade (z. B. nachdem ein Foto unter anderem Namen gespeichert wurde). */
export function replaceStoryImages(text: string, paths: (path: string) => string | undefined): string {
  return text.replace(IMAGE_ANYWHERE, (all, caption: string, path: string) => {
    const next = paths(decodePath(path));
    return next ? `![${caption}](${encodePath(next)})` : all;
  });
}

/**
 * Ersetzt Bildpfade in allen Notizen unterhalb der Datensätze, auch in
 * gemeinsamen Notiz-Datensätzen. Notizen ohne Treffer bleiben unberührt.
 * Liefert die Zahl der geänderten Bilder.
 */
export function replaceImagesInNotes(records: GedcomNode[], paths: (path: string) => string | undefined): number {
  let changed = 0;
  const walk = (node: GedcomNode) => {
    if (node.tag === "NOTE" && !(node.value !== undefined && /^@[^@#][^@]*@$/.test(decodeValue(node.value)))) {
      const text = fullText(node);
      let hits = 0;
      const next = replaceStoryImages(text, (p) => {
        const to = paths(p);
        if (to) hits++;
        return to;
      });
      if (next !== text) {
        // nur die betroffenen Zeilen ändern; neu umbrechen nur, wenn ein Pfad über zwei Zeilen geht
        for (const n of [node, ...node.children.filter((c) => c.tag === "CONT" || c.tag === "CONC")]) {
          if (n.value?.includes("](")) n.value = encodeValue(replaceStoryImages(decodeValue(n.value), paths));
        }
        if (fullText(node) !== next) setNodeText(node, next);
        changed += hits;
      }
    }
    for (const c of node.children) walk(c);
  };
  for (const r of records) walk(r);
  return changed;
}

/** Entfernt Bilder samt Unterschrift aus dem Text; eine dadurch leere Zeile entfällt. */
export function removeStoryImages(text: string, matches: (path: string) => boolean): string {
  const out: string[] = [];
  let dropped = false;
  for (const line of text.split("\n")) {
    const next = line.replace(IMAGE_ANYWHERE, (all, _caption: string, path: string) => (matches(decodePath(path)) ? "" : all));
    if (next !== line && !next.trim()) {
      dropped = true;
      continue;
    }
    // keine doppelte Leerzeile, wo das Bild stand
    if (dropped && !next.trim() && !out[out.length - 1]?.trim()) continue;
    dropped = false;
    out.push(next);
  }
  return out.join("\n").trimEnd();
}

/** Zeile, die ein Bild in den Text einfügt (eckige Klammern in der Unterschrift entfallen). */
export function storyImageLine(path: string, caption: string): string {
  return `![${caption.replace(/[[\]\n]/g, " ").replace(/\s+/g, " ").trim()}](${encodePath(path.trim())})`;
}
