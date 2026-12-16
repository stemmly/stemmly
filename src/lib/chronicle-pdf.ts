/**
 * Satz der Familienchronik als PDF-Buch (A4 oder A5): Titelseite, Impressum,
 * Inhaltsverzeichnis mit Seitenzahlen, Ahnentafel als Bildseite, ein Kapitel
 * je Generation mit Porträts, Lebensdaten, Familien, Geschichten und Fotos,
 * Zeitleiste, Quellenverzeichnis sowie Namens- und Ortsregister.
 *
 * Schrift: Noto Serif (SIL Open Font License), eingebettet – jsPDF übernimmt
 * nur die verwendeten Zeichen. Für doppelseitigen Druck mit Bindung ist der
 * Innenrand breiter und jedes Kapitel beginnt auf einer rechten Seite.
 */
import type { Chronicle, ChronicleEntry, ChroniclePhoto, ChronicleRef, PedigreeBox } from "@stemmly/gedcom-core";
import type { jsPDF as JsPdf } from "jspdf";
import regularUrl from "@expo-google-fonts/noto-serif/400Regular/NotoSerif_400Regular.ttf?url";
import boldUrl from "@expo-google-fonts/noto-serif/700Bold/NotoSerif_700Bold.ttf?url";
import italicUrl from "@expo-google-fonts/noto-serif/400Regular_Italic/NotoSerif_400Regular_Italic.ttf?url";
import { loadImageData, type ImageData } from "./image-data";
import { i18n } from "./i18n.svelte";

export type BookFormat = "A4" | "A5";

export interface BookOptions {
  format: BookFormat;
  /** Doppelseitig mit Bindung: breiterer Innenrand, Kapitel beginnen rechts. */
  binding: boolean;
  living: "anonymize" | "remove" | "keep";
  sections: { pedigree: boolean; timeline: boolean; sources: boolean; nameIndex: boolean; placeIndex: boolean };
  /** Datum für das Impressum (bereits formatiert). */
  date: string;
  onProgress?: (step: string) => void;
}

interface Geometry {
  w: number;
  h: number;
  inner: number;
  outer: number;
  top: number;
  bottom: number;
  /** Schriftgrößen-Faktor. */
  s: number;
}

const FORMATS: Record<BookFormat, Geometry> = {
  A4: { w: 210, h: 297, inner: 25, outer: 18, top: 24, bottom: 22, s: 1 },
  A5: { w: 148, h: 210, inner: 19, outer: 13, top: 17, bottom: 17, s: 0.86 },
};

const FONT = "NotoSerif";
/** Zeilenhöhe in mm je pt Schriftgröße. */
const LEAD = 0.46;
const GRAY = 95;
const LIGHT = 140;

type Style = "normal" | "bold" | "italic";

async function fontBase64(url: string): Promise<string> {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Zeichen, die Noto Serif nicht kennt. */
const clean = (s: string) => s.replace(/∞/g, "oo").replace(/ /g, " ");

const photoKey = (p: { url: string; crop?: { left: number; top: number; width: number; height: number } }, square: boolean) =>
  `${square ? "sq" : "full"}|${p.url}|${p.crop ? `${p.crop.left},${p.crop.top},${p.crop.width},${p.crop.height}` : ""}`;

export async function chronicleToPdf(book: Chronicle, o: BookOptions): Promise<Uint8Array> {
  const T = i18n.t.chronicleBook;
  const D = i18n.t.chronicleDialog;
  const G = FORMATS[o.format];
  const inner = o.binding ? G.inner : (G.inner + G.outer) / 2;
  const outer = o.binding ? G.outer : (G.inner + G.outer) / 2;
  const textW = G.w - inner - outer;
  const pt = (size: number) => size * G.s;
  const lineH = (size: number) => pt(size) * LEAD;

  // --- Fotos vorab laden (Porträts quadratisch, Fotos verkleinert) ---
  const wanted = new Map<string, { photo: ChroniclePhoto; square: boolean }>();
  const want = (p: ChroniclePhoto | undefined, square: boolean) => p && wanted.set(photoKey(p, square), { photo: p, square });
  for (const ch of book.chapters) {
    for (const e of ch.entries) {
      want(e.portrait, true);
      e.photos.forEach((p) => want(p, false));
      e.families.forEach((f) => f.photos.forEach((p) => want(p, false)));
    }
  }
  if (o.sections.pedigree) book.pedigree.forEach((b) => want(b.portrait, true));
  const images = new Map<string, ImageData | null>();
  let done = 0;
  const queue = [...wanted];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [key, { photo, square }] = next;
      images.set(key, await loadImageData(photo.url, { crop: photo.crop, square, maxSize: square ? 360 : 1400, quality: 0.86 }));
      o.onProgress?.(D.loadingImages(++done, wanted.size));
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  o.onProgress?.(D.layout);

  const { jsPDF } = await import("jspdf");
  const pdf: JsPdf = new jsPDF({ unit: "mm", format: o.format.toLowerCase(), orientation: "portrait" });
  const [reg, bold, ital] = await Promise.all([fontBase64(regularUrl), fontBase64(boldUrl), fontBase64(italicUrl)]);
  pdf.addFileToVFS("NotoSerif-Regular.ttf", reg);
  pdf.addFont("NotoSerif-Regular.ttf", FONT, "normal");
  pdf.addFileToVFS("NotoSerif-Bold.ttf", bold);
  pdf.addFont("NotoSerif-Bold.ttf", FONT, "bold");
  pdf.addFileToVFS("NotoSerif-Italic.ttf", ital);
  pdf.addFont("NotoSerif-Italic.ttf", FONT, "italic");
  pdf.setProperties({ title: book.title, subject: book.subtitle, creator: "Stemmly" });
  pdf.setLanguage(i18n.locale === "de" ? "de-DE" : "en-GB");

  // --- Seitenführung ---
  let y = G.top;
  /** Seiten ohne Kopf- und Fußzeile (Titel, Leerseiten). */
  const bare = new Set<number>();
  /** Kapitelanfänge (ohne Kopfzeile). */
  const openers = new Set<number>();
  /** Kolumnentitel je Seite. */
  const running = new Map<number, string>();
  let currentRunning = "";
  const pageNo = () => pdf.getCurrentPageInfo().pageNumber;
  const left = () => (!o.binding || pageNo() % 2 === 1 ? inner : outer);
  const bottomY = () => G.h - G.bottom;
  const newPage = () => {
    pdf.addPage(o.format.toLowerCase(), "portrait");
    y = G.top;
    running.set(pageNo(), currentRunning);
  };
  /** Neue Seite; bei Bindung immer eine rechte (ungerade) Seite. */
  const recto = () => {
    newPage();
    if (o.binding && pageNo() % 2 === 0) {
      bare.add(pageNo());
      newPage();
    }
  };
  const ensure = (h: number) => {
    if (y + h > bottomY()) newPage();
  };
  const font = (size: number, style: Style = "normal", gray = 0) => {
    pdf.setFont(FONT, style);
    pdf.setFontSize(pt(size));
    pdf.setTextColor(gray);
  };
  const width = (text: string, size: number, style: Style = "normal") => {
    font(size, style);
    return pdf.getTextWidth(clean(text));
  };
  /** Absatz mit Umbruch; `indent` vom linken Rand, `hang` Einzug ab der zweiten Zeile. */
  const para = (text: string, size: number, style: Style = "normal", gray = 0, indent = 0, hang = 0, w = textW) => {
    font(size, style, gray);
    const first: string[] = pdf.splitTextToSize(clean(text), w - indent);
    let lines = first;
    if (hang && first.length > 1) {
      const rest: string[] = pdf.splitTextToSize(clean(text).slice(first[0].length).trimStart(), w - indent - hang);
      lines = [first[0], ...rest];
    }
    lines.forEach((line, i) => {
      ensure(lineH(size));
      y += lineH(size);
      font(size, style, gray);
      pdf.text(line, left() + indent + (i > 0 ? hang : 0), y);
    });
  };
  const truncate = (text: string, size: number, style: Style, max: number) => {
    let t = clean(text);
    if (width(t, size, style) <= max) return t;
    while (t.length > 1 && width(`${t}…`, size, style) > max) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  };
  const refText = (refs: number[]) => (refs.length ? ` [${refs.join(", ")}]` : "");
  const refLabel = (r: ChronicleRef) => `${r.name}${r.lifespan ? ` (${r.lifespan})` : ""}${r.number ? `, ${T.number(r.number)}` : ""}`;

  /** Bild einpassen; `square` = Porträt. */
  const image = (key: string, x: number, top: number, w: number, h: number) => {
    const img = images.get(key);
    if (!img) return false;
    pdf.addImage(img.dataUrl, "JPEG", x, top, w, h, undefined, "FAST");
    return true;
  };

  // --- Titelseite ---
  bare.add(1);
  font(30, "bold");
  const titleLines: string[] = pdf.splitTextToSize(clean(book.title), textW);
  y = G.h * 0.3;
  for (const l of titleLines) {
    pdf.text(l, G.w / 2, y, { align: "center" });
    y += lineH(30) * 1.05;
  }
  y += 4;
  font(13, "italic", GRAY);
  for (const l of pdf.splitTextToSize(clean(book.subtitle), textW) as string[]) {
    pdf.text(l, G.w / 2, y, { align: "center" });
    y += lineH(13);
  }
  const rootPortrait = book.chapters[0]?.entries[0]?.portrait;
  if (rootPortrait) {
    const size = Math.min(55, G.w * 0.3);
    image(photoKey(rootPortrait, true), (G.w - size) / 2, y + 12, size, size);
  }
  font(10, "normal", LIGHT);
  pdf.text(clean(o.date), G.w / 2, G.h - G.bottom, { align: "center" });

  // --- Impressum (Rückseite des Titels) ---
  newPage();
  bare.add(pageNo());
  y = G.h - G.bottom - 40;
  const imprint = [
    T.imprint(o.date, book.persons),
    T.imprintLiving(o.living),
    T.imprintNumbering(book.scope === "ancestors"),
    ...(book.sources.length ? [T.imprintSources] : []),
  ];
  for (const p of imprint) {
    para(p, 8.5, "normal", GRAY);
    y += 1.5;
  }

  // --- Inhaltsverzeichnis: Platz reservieren, Seitenzahlen am Ende eintragen ---
  type TocItem = { title: string; page: number; level: number };
  const toc: TocItem[] = [];
  const tocCount =
    book.chapters.length +
    (o.sections.pedigree && book.pedigree.length ? 1 : 0) +
    (o.sections.timeline && book.timeline ? 1 : 0) +
    (o.sections.sources && book.sources.length ? 1 : 0) +
    (o.sections.nameIndex && book.names.length ? 1 : 0) +
    (o.sections.placeIndex && book.places.length ? 1 : 0);
  const tocLineH = lineH(11) * 1.6;
  const tocPerPage = Math.floor((G.h - G.top - G.bottom - 25) / tocLineH);
  recto();
  const tocFirst = pageNo();
  bare.add(tocFirst);
  for (let i = 1; i < Math.ceil(tocCount / tocPerPage); i++) {
    newPage();
    bare.add(pageNo());
  }

  const chapterStart = (title: string, subtitle?: string) => {
    currentRunning = title;
    recto();
    openers.add(pageNo());
    toc.push({ title, page: pageNo(), level: 1 });
    y = G.top + 18;
    font(22, "bold");
    for (const l of pdf.splitTextToSize(clean(title), textW) as string[]) {
      pdf.text(l, left(), y);
      y += lineH(22) * 1.1;
    }
    if (subtitle) {
      font(11, "italic", GRAY);
      pdf.text(clean(subtitle), left(), y + 1);
      y += lineH(11) + 1;
    }
    pdf.setDrawColor(170);
    pdf.setLineWidth(0.3);
    pdf.line(left(), y + 3, left() + textW, y + 3);
    y += 10;
  };

  // --- Ahnentafel als Bildseite ---
  if (o.sections.pedigree && book.pedigree.length) {
    chapterStart(T.pedigree);
    drawPedigree(book.pedigree, book.pedigreeGenerations);
  }

  function drawPedigree(boxes: PedigreeBox[], gens: number) {
    const top = y;
    const availH = bottomY() - top;
    const gap = 4;
    const colW = (textW - gap * (gens - 1)) / gens;
    const byNumber = new Map(boxes.map((b) => [b.number, b]));
    const centerOf = (n: number) => {
      const g = Math.floor(Math.log2(n));
      const slots = 2 ** g;
      const slotH = availH / slots;
      return top + slotH * (n - slots) + slotH / 2;
    };
    for (let g = 0; g < gens; g++) {
      const slots = 2 ** g;
      const boxH = Math.min(availH / slots - 2, 26);
      const size = g < 2 ? 9 : g < 3 ? 8 : 7;
      const x = left() + g * (colW + gap);
      for (let n = slots; n < slots * 2; n++) {
        const b = byNumber.get(n);
        const cy = centerOf(n);
        // Verbindung zu den Eltern
        if (g < gens - 1 && (byNumber.has(2 * n) || byNumber.has(2 * n + 1))) {
          const x2 = x + colW + gap / 2;
          pdf.setDrawColor(150);
          pdf.setLineWidth(0.25);
          pdf.line(x + colW, cy, x2, cy);
          pdf.line(x2, centerOf(2 * n), x2, centerOf(2 * n + 1));
          if (byNumber.has(2 * n)) pdf.line(x2, centerOf(2 * n), x2 + gap / 2, centerOf(2 * n));
          if (byNumber.has(2 * n + 1)) pdf.line(x2, centerOf(2 * n + 1), x2 + gap / 2, centerOf(2 * n + 1));
        }
        if (!b) continue;
        const by = cy - boxH / 2;
        pdf.setDrawColor(120);
        pdf.setLineWidth(0.3);
        pdf.setFillColor(n % 2 === 0 ? 236 : 248, n % 2 === 0 ? 241 : 238, n % 2 === 0 ? 248 : 241);
        if (n === 1) pdf.setFillColor(238, 244, 238);
        pdf.roundedRect(x, by, colW, boxH, 1.5, 1.5, "FD");
        let tx = x + 1.8;
        // Porträt nur in den vorderen, breiteren Spalten und höchstens ein Drittel der Breite
        const pic = g < 3 && b.portrait && boxH >= 12 ? photoKey(b.portrait, true) : undefined;
        if (pic && images.get(pic)) {
          const s = Math.min(boxH - 3, colW * 0.3, 16);
          image(pic, x + 1.5, cy - s / 2, s, s);
          tx = x + s + 3.2;
        }
        const maxW = x + colW - 1.5 - tx;
        // Name bei hohen Kästen auf zwei Zeilen, darunter Lebensdaten und Nummer
        font(size, "bold");
        let nameLines: string[] = pdf.splitTextToSize(clean(b.name), maxW);
        const maxNameLines = boxH >= lineH(size) * 3 + 2 ? 2 : 1;
        if (nameLines.length > maxNameLines) {
          nameLines = nameLines.slice(0, maxNameLines);
          nameLines[maxNameLines - 1] = truncate(`${nameLines[maxNameLines - 1]}…`, size, "bold", maxW);
        }
        const withLife = boxH >= lineH(size) * (nameLines.length + 1) + 1;
        const block = lineH(size) * (nameLines.length + (withLife ? 1 : 0));
        let ty = cy - block / 2 + lineH(size) * 0.8;
        for (const l of nameLines) {
          font(size, "bold");
          pdf.text(l, tx, ty);
          ty += lineH(size);
        }
        if (withLife) {
          font(size - 1, "normal", GRAY);
          pdf.text(truncate([b.lifespan, String(b.number)].filter(Boolean).join("  ·  "), size - 1, "normal", maxW), tx, ty);
        }
      }
    }
    y = bottomY();
  }

  // --- Kapitel je Generation ---
  const pageOf = new Map<string, number>();

  const photoGrid = (photos: ChroniclePhoto[]) => {
    const list = photos.filter((p) => images.get(photoKey(p, false)));
    if (!list.length) return;
    const perRow = o.format === "A5" ? 2 : 3;
    const gap = 4;
    const cellW = (textW - gap * (perRow - 1)) / perRow;
    const maxH = o.format === "A5" ? 45 : 55;
    for (let i = 0; i < list.length; i += perRow) {
      const row = list.slice(i, i + perRow).map((p) => {
        const img = images.get(photoKey(p, false))!;
        const scale = Math.min(cellW / img.width, maxH / img.height);
        return { p, w: img.width * scale, h: img.height * scale };
      });
      const captionH = row.some((r) => r.p.title) ? lineH(8) * 2 + 1 : 0;
      const rowH = Math.max(...row.map((r) => r.h)) + captionH + 3;
      ensure(rowH);
      row.forEach((r, j) => {
        const x = left() + j * (cellW + gap) + (cellW - r.w) / 2;
        image(photoKey(r.p, false), x, y + 1, r.w, r.h);
        if (r.p.title) {
          font(8, "italic", GRAY);
          const cap = (pdf.splitTextToSize(clean(r.p.title), cellW) as string[]).slice(0, 2);
          cap.forEach((c, k) => pdf.text(c, left() + j * (cellW + gap) + cellW / 2, y + 1 + r.h + lineH(8) * (k + 1), { align: "center" }));
        }
      });
      y += rowH;
    }
  };

  const entry = (e: ChronicleEntry) => {
    if (e.seeNumber) {
      ensure(lineH(10) * 2);
      pageOf.set(e.id, pageNo());
      y += 2;
      para(`${T.number(e.number)}  ${e.name}${e.lifespan ? ` (${e.lifespan})` : ""} – ${T.see(e.seeNumber)}`, 9.5, "italic", GRAY);
      y += 2;
      return;
    }
    const portraitKey = e.portrait ? photoKey(e.portrait, true) : undefined;
    const hasPortrait = !!portraitKey && !!images.get(portraitKey);
    const pSize = o.format === "A5" ? 20 : 26;
    // Kopf mit Porträt nicht vom ersten Absatz trennen
    ensure(Math.max(hasPortrait ? pSize + 4 : 0, lineH(13) + lineH(10) * 3) + 4);
    y += 4;
    pageOf.set(e.id, pageNo());
    const top = y;
    const indent = hasPortrait ? pSize + 5 : 0;
    if (hasPortrait) image(portraitKey!, left(), top + 1, pSize, pSize);
    const until = top + (hasPortrait ? pSize + 2 : 0);
    const w = () => (y < until ? textW : textW);
    const ind = () => (y < until ? indent : 0);

    font(9, "normal", LIGHT);
    y += lineH(9);
    pdf.text(T.number(e.number), left() + indent, y);
    font(13, "bold");
    const name = e.name + (e.lifespan ? "" : "");
    y += lineH(13);
    pdf.text(truncate(name, 13, "bold", textW - indent), left() + indent, y);
    if (e.lifespan) {
      const nw = width(name, 13, "bold");
      font(10.5, "normal", GRAY);
      pdf.text(clean(`  ${e.lifespan}`), left() + indent + Math.min(nw, textW - indent - 20), y);
    }
    y += 1.2;
    if (e.anonymized) {
      para(T.anonymized, 9.5, "italic", GRAY, ind(), 0, w());
    }
    for (const ev of e.events) {
      const what = [ev.detail, ev.date, ev.place].filter(Boolean).join(", ");
      para(`${ev.label}: ${what}${refText(ev.refs)}`, 10, "normal", 0, ind(), 4, w());
    }
    if (e.occupations.length) para(`${T.occupation}: ${e.occupations.join(", ")}`, 10, "normal", 0, ind(), 4, w());
    const parents = [e.father ? refLabel(e.father) : "", e.mother ? refLabel(e.mother) : ""].filter(Boolean);
    if (parents.length) para(`${T.parents}: ${parents.join(T.and)}`, 10, "normal", 0, ind(), 4, w());
    for (const f of e.families) {
      y += 1;
      // ohne Partner (unbekannt oder als Lebende weggelassen) nur Datum und Ort
      const head = `${T.marriage}${f.marriage ? ` ${f.marriage}` : ""}${f.spouse ? ` ${T.with(refLabel(f.spouse))}` : ""}`;
      para(head, 10, "normal", 0, ind(), 4, w());
      if (f.spouseFacts) para(f.spouseFacts, 9, "normal", GRAY, ind() + 4, 0, w());
      if (f.children.length) para(`${T.children}: ${f.children.map(refLabel).join("; ")}`, 9.5, "normal", 0, ind() + 4, 4, w());
      for (const s of f.stories) story(s.title, s.text);
      photoGrid(f.photos);
    }
    if (y < until) y = until;
    for (const s of e.stories) story(s.title, s.text);
    for (const n of e.notes) {
      y += 1;
      para(n, 9, "italic", GRAY);
    }
    if (e.photos.length) {
      y += 2;
      photoGrid(e.photos);
    }
    y += 3;
    pdf.setDrawColor(215);
    pdf.setLineWidth(0.2);
    ensure(2);
    pdf.line(left() + textW * 0.35, y, left() + textW * 0.65, y);
    y += 2;
  };

  const story = (title: string, text: string) => {
    y += 2;
    ensure(lineH(10.5) + lineH(10) * 2);
    para(title, 10.5, "bold", 30);
    y += 0.5;
    for (const p of text.split(/\n{2,}/)) {
      para(p.replace(/\n/g, " "), 10, "normal", 20);
      y += 1;
    }
  };

  for (const ch of book.chapters) {
    o.onProgress?.(`${D.layout}: ${ch.title}`);
    chapterStart(ch.title, ch.subtitle);
    for (const e of ch.entries) entry(e);
  }

  // --- Zeitleiste ---
  if (o.sections.timeline && book.timeline) {
    chapterStart(T.timeline(book.timeline.name));
    const dateW = o.format === "A5" ? 26 : 32;
    const ageW = 12;
    font(8, "bold", GRAY);
    y += lineH(8);
    pdf.text(T.colDate, left() + dateW - 2, y, { align: "right" });
    pdf.text(T.colEvent, left() + dateW + 2, y);
    pdf.text(T.colAge, left() + textW, y, { align: "right" });
    y += 2;
    for (const r of book.timeline.rows) {
      const style: Style = r.kind === "history" ? "italic" : r.kind === "own" ? "bold" : "normal";
      const gray = r.kind === "own" || r.kind === "family" ? 0 : GRAY;
      font(9.5, style, gray);
      const lines: string[] = pdf.splitTextToSize(clean(r.text), textW - dateW - ageW - 4);
      ensure(lineH(9.5) * lines.length + 1.5);
      y += lineH(9.5);
      font(9.5, "normal", gray);
      pdf.text(clean(r.date), left() + dateW - 2, y, { align: "right" });
      if (r.age) pdf.text(clean(r.age), left() + textW, y, { align: "right" });
      font(9.5, style, gray);
      lines.forEach((l, i) => {
        if (i > 0) y += lineH(9.5);
        pdf.text(l, left() + dateW + 2, y);
      });
      y += 1.5;
    }
  }

  // --- Quellen ---
  if (o.sections.sources && book.sources.length) {
    chapterStart(T.sources);
    book.sources.forEach((s, i) => {
      const label = `[${i + 1}]`;
      para(`${label} ${s}`, 9, "normal", 0, 0, width(`${label} `, 9));
      y += 0.8;
    });
  }

  // --- Register (zweispaltig) ---
  const indexChapter = (title: string, groups: Chronicle["names"]) => {
    chapterStart(title);
    const colGap = 8;
    const colW = (textW - colGap) / 2;
    const startY = y;
    let col = 0;
    const colX = () => left() + col * (colW + colGap);
    const room = (h: number) => {
      if (y + h <= bottomY()) return;
      if (col === 0) {
        col = 1;
        y = pageNo() === openersLast ? startY : G.top;
      } else {
        col = 0;
        newPage();
      }
    };
    const openersLast = pageNo();
    for (const g of groups) {
      room(lineH(11) + lineH(9) * 2 + 2);
      y += 2;
      font(11, "bold");
      y += lineH(11);
      pdf.text(g.letter, colX(), y);
      for (const it of g.entries) {
        const pages = [...new Set(it.ids.map((id) => pageOf.get(id)).filter((p): p is number => p !== undefined))].sort((a, b) => a - b);
        const text = `${it.label}  ${pages.join(", ")}`;
        font(9, "normal");
        const lines: string[] = pdf.splitTextToSize(clean(text), colW - 3);
        room(lineH(9) * lines.length);
        lines.forEach((l, i) => {
          y += lineH(9);
          font(9, "normal");
          pdf.text(l, colX() + (i > 0 ? 3 : 0), y);
        });
      }
    }
  };
  if (o.sections.nameIndex && book.names.length) indexChapter(T.nameIndex, book.names);
  if (o.sections.placeIndex && book.places.length) indexChapter(T.placeIndex, book.places);

  // --- Inhaltsverzeichnis füllen ---
  {
    const pages = Math.ceil(tocCount / tocPerPage);
    let p = tocFirst;
    pdf.setPage(p);
    let ty = G.top + 18;
    const tl = () => (!o.binding || p % 2 === 1 ? inner : outer);
    font(22, "bold");
    pdf.text(T.contents, tl(), ty);
    ty += 14;
    toc.forEach((item, i) => {
      if (i > 0 && i % tocPerPage === 0 && p < tocFirst + pages - 1) {
        p += 1;
        pdf.setPage(p);
        ty = G.top + 10;
      }
      font(11, "normal");
      const num = String(item.page);
      const nw = pdf.getTextWidth(num);
      const title = truncate(item.title, 11, "normal", textW - nw - 12);
      const tw = width(title, 11);
      font(11, "normal");
      pdf.text(title, tl(), ty);
      pdf.text(num, tl() + textW, ty, { align: "right" });
      // Punktlinie
      font(11, "normal", LIGHT);
      const dotW = pdf.getTextWidth(" .");
      const from = tl() + tw + 2;
      const to = tl() + textW - nw - 2;
      if (to > from) pdf.text(" .".repeat(Math.max(0, Math.floor((to - from) / dotW))), from, ty);
      pdf.link(tl(), ty - lineH(11), textW, lineH(11) * 1.3, { pageNumber: item.page });
      ty += tocLineH;
    });
  }

  // --- Kopf- und Fußzeilen ---
  const total = pdf.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    if (bare.has(p)) continue;
    pdf.setPage(p);
    const l = !o.binding || p % 2 === 1 ? inner : outer;
    const isRight = !o.binding || p % 2 === 1;
    font(8.5, "normal", GRAY);
    // Seitenzahl außen
    if (o.binding) pdf.text(String(p), isRight ? l + textW : l, G.h - G.bottom / 2, { align: isRight ? "right" : "left" });
    else pdf.text(String(p), G.w / 2, G.h - G.bottom / 2, { align: "center" });
    if (openers.has(p)) continue;
    font(8.5, "italic", GRAY);
    const head = o.binding && !isRight ? book.title : (running.get(p) ?? book.title);
    pdf.text(truncate(head, 8.5, "italic", textW), isRight ? l + textW : l, G.top - 8, { align: isRight ? "right" : "left" });
    pdf.setDrawColor(200);
    pdf.setLineWidth(0.2);
    pdf.line(l, G.top - 6, l + textW, G.top - 6);
  }

  return new Uint8Array(pdf.output("arraybuffer"));
}
