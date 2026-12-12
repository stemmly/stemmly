/**
 * PDF-Ausgabe von Diagrammen (Ahnentafel, Fächer, Stammbaum) als Vektorgrafik:
 * ein Blatt in A4–A0 oder als Poster auf mehrere A4-Seiten verteilt. jsPDF und
 * svg2pdf werden erst bei Bedarf geladen.
 */
import { exportableSvg } from "./svg-export";
import { i18n } from "./i18n.svelte";

export type Paper = "A4" | "A3" | "A2" | "A1" | "A0";
export type Orientation = "auto" | "portrait" | "landscape";

/** Hochformat-Maße in mm. */
export const PAPER_MM: Record<Paper, [number, number]> = {
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
};

export interface PdfOptions {
  paper: Paper;
  orientation: Orientation;
  /** Poster in `paper` auf A4-Seiten verteilen (mit Klebekante). */
  tileA4: boolean;
  title?: string;
  footer?: string;
}

const MARGIN = 10; // mm
const TITLE_H = 12;
const FOOTER_H = 6;

export interface PdfLayout {
  pageW: number;
  pageH: number;
  /** Platzierung des Diagramms auf dem (Poster-)Blatt in mm. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Größe der gedruckten Seiten (= Blatt, bei Posterdruck A4). */
  sheetW: number;
  sheetH: number;
  /** Bei Posterdruck: Seitenraster (sonst 1 × 1). */
  cols: number;
  rows: number;
}

/** Berechnet Blattgröße und Platzierung (rein, testbar). */
export function pdfLayout(svgW: number, svgH: number, o: PdfOptions): PdfLayout {
  let [pw, ph] = PAPER_MM[o.paper];
  const landscape = o.orientation === "landscape" || (o.orientation === "auto" && svgW > svgH);
  if (landscape) [pw, ph] = [ph, pw];
  const top = MARGIN + (o.title ? TITLE_H : 0);
  const bottom = MARGIN + (o.footer ? FOOTER_H : 0);
  const availW = pw - 2 * MARGIN;
  const availH = ph - top - bottom;
  const scale = Math.min(availW / svgW, availH / svgH);
  const w = svgW * scale;
  const h = svgH * scale;
  const x = MARGIN + (availW - w) / 2;
  const y = top + (availH - h) / 2;
  if (!o.tileA4 || o.paper === "A4") {
    return { pageW: pw, pageH: ph, x, y, w, h, sheetW: pw, sheetH: ph, cols: 1, rows: 1 };
  }
  // A4-Seiten in derselben Ausrichtung wie das Poster
  const [a, b] = PAPER_MM.A4;
  const [sheetW, sheetH] = landscape ? [b, a] : [a, b];
  const cols = Math.ceil(pw / (sheetW - 2 * MARGIN));
  const rows = Math.ceil(ph / (sheetH - 2 * MARGIN));
  return { pageW: pw, pageH: ph, x, y, w, h, sheetW, sheetH, cols, rows };
}

export async function svgToPdf(source: SVGSVGElement, o: PdfOptions): Promise<Uint8Array> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  const { svg, width, height } = exportableSvg(source);
  const L = pdfLayout(width, height, o);

  // svg2pdf liest Maße/Stile aus dem DOM → Kopie kurz unsichtbar einhängen
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-100000px;top:0;visibility:hidden";
  host.appendChild(svg);
  document.body.appendChild(host);
  try {
    const tiled = L.cols * L.rows > 1;
    const { sheetW: pageW, sheetH: pageH, cols, rows } = L;
    const tw = pageW - 2 * MARGIN;
    const th = pageH - 2 * MARGIN;

    const doc = new jsPDF({ unit: "mm", format: [pageW, pageH], orientation: pageW > pageH ? "landscape" : "portrait" });
    doc.setProperties({ title: o.title ?? i18n.t.pdfExport.defaultTitle, creator: "Stemmly" });

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r > 0 || c > 0) doc.addPage([pageW, pageH], pageW > pageH ? "landscape" : "portrait");
        // Verschiebung des Posters für diese Kachel
        const dx = tiled ? MARGIN - c * tw : 0;
        const dy = tiled ? MARGIN - r * th : 0;
        if (tiled) {
          doc.saveGraphicsState();
          doc.rect(MARGIN, MARGIN, tw, th, null);
          doc.clip();
          doc.discardPath();
        }
        if (o.title) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(16);
          doc.text(o.title, dx + L.pageW / 2, dy + MARGIN + 7, { align: "center" });
        }
        if (o.footer) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          doc.setTextColor(120);
          doc.text(o.footer, dx + L.pageW - MARGIN, dy + L.pageH - MARGIN + 2, { align: "right" });
          doc.setTextColor(0);
        }
        await svg2pdf(svg, doc, { x: dx + L.x, y: dy + L.y, width: L.w, height: L.h });
        if (tiled) {
          doc.restoreGraphicsState();
          // Klebe-/Schnittmarken und Teilbezeichnung im Rand
          doc.setDrawColor(170);
          doc.setLineWidth(0.1);
          doc.rect(MARGIN, MARGIN, tw, th, "S");
          doc.setFontSize(7);
          doc.setTextColor(120);
          doc.text(
            i18n.t.pdfExport.tile(`${String.fromCharCode(65 + r)}${c + 1}`, r + 1, rows, c + 1, cols),
            MARGIN,
            pageH - MARGIN / 2,
          );
          doc.setTextColor(0);
        }
      }
    }
    return new Uint8Array(doc.output("arraybuffer"));
  } finally {
    host.remove();
  }
}
