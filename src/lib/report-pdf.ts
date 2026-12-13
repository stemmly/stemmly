/**
 * Textberichte (Ahnenliste, Nachkommenliste, Familienblatt) als PDF mit echtem,
 * durchsuchbarem Text. jsPDF wird erst bei Bedarf geladen. Die Standardschrift
 * (Helvetica) kennt nur Windows-1252; andere Zeichen werden ersetzt.
 */
import type { ReportBlock, ReportDoc } from "@stemmly/gedcom-core";
import { i18n } from "./i18n.svelte";

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 20;
const TEXT_W = PAGE_W - 2 * MARGIN;
const INDENT = 6;
const LINE = 0.42; // mm je pt Schriftgröße (Zeilenhöhe ~1,2)

const REPLACE: Record<string, string> = {
  "∞": "oo",
  "≈": "~",
  "→": "->",
  "←": "<-",
  "★": "*",
  "✓": "",
  "⚠": "!",
  " ": " ",
};

/** Ersetzt Zeichen außerhalb von Windows-1252 (z. B. „∞“ → „oo“). */
export function pdfSafe(text: string): string {
  return text
    .replace(/[∞≈→←★✓⚠ ]/g, (c) => REPLACE[c] ?? "")
    .normalize("NFC")
    .replace(/[^\u0000-ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, "?");
}

export async function reportToPdf(doc: ReportDoc, footer?: string): Promise<Uint8Array> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let y = MARGIN;

  const lineH = (size: number) => size * LINE;
  const ensure = (h: number) => {
    if (y + h > PAGE_H - MARGIN) {
      pdf.addPage();
      y = MARGIN;
    }
  };
  const write = (text: string, x: number, size: number, style: "normal" | "bold" | "italic", gray = 0) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(gray);
    const lines: string[] = pdf.splitTextToSize(pdfSafe(text), PAGE_W - MARGIN - x);
    for (const line of lines) {
      ensure(lineH(size));
      y += lineH(size);
      pdf.text(line, x, y);
    }
  };

  write(doc.title, MARGIN, 16, "bold");
  if (doc.subtitle) write(doc.subtitle, MARGIN, 9, "normal", 100);
  y += 3;

  const block = (b: ReportBlock) => {
    if (b.type === "heading") {
      y += b.level === 2 ? 4 : 2;
      ensure(lineH(13) + lineH(10) * 2); // Überschrift nicht allein am Seitenende
      write(b.text, MARGIN, b.level === 2 ? 12 : 11, "bold");
      y += 1;
    } else if (b.type === "paragraph") {
      write(b.text, MARGIN, 10, "normal", b.muted ? 90 : 0);
      y += 1;
    } else if (b.type === "entry") {
      const x = MARGIN + (b.indent ?? 0) * INDENT;
      ensure(lineH(10) * 2);
      write([b.label, b.title].filter(Boolean).join("  "), x, 10, "bold", b.muted ? 70 : 0);
      if (b.text) write(b.text, x + INDENT, 9.5, "normal", b.muted ? 70 : 0);
      for (const n of b.notes ?? []) write(n, x + INDENT, 9, "italic", 80);
      for (const s of b.stories ?? []) {
        y += 1;
        write(s.title, x + INDENT, 9.5, "bold", 30);
        if (s.text) write(s.text, x + INDENT, 9.5, "normal", 30);
      }
      y += 1.2;
    } else if (b.type === "table") {
      const colW = TEXT_W / b.head.length;
      const row = (cells: string[], style: "normal" | "bold") => {
        ensure(lineH(9.5) + 1);
        y += lineH(9.5);
        pdf.setFont("helvetica", style);
        pdf.setFontSize(9.5);
        pdf.setTextColor(0);
        cells.forEach((c, i) => pdf.text(pdfSafe(c), MARGIN + i * colW, y));
      };
      row(b.head, "bold");
      pdf.setDrawColor(180);
      pdf.line(MARGIN, y + 1, PAGE_W - MARGIN, y + 1);
      y += 1;
      for (const r of b.rows) row(r, "normal");
      y += 2;
    }
  };
  for (const b of doc.blocks) block(b);

  if (doc.footnotes.length) {
    block({ type: "heading", level: 2, text: i18n.t.dialogsCommon.sources });
    doc.footnotes.forEach((f, i) => write(`[${i + 1}] ${f}`, MARGIN, 8.5, "normal", 40));
  }

  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(120);
    const left = pdfSafe(footer ?? doc.title);
    pdf.text(left, MARGIN, PAGE_H - 10);
    pdf.text(i18n.t.reportPdf.page(p, pages), PAGE_W - MARGIN, PAGE_H - 10, { align: "right" });
  }
  return new Uint8Array(pdf.output("arraybuffer"));
}
