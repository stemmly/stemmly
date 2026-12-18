/**
 * Geburtstags- und Gedenkkalender als PDF (PLAN-ERWEITERUNGEN 13): ein
 * immerwährender Kalender, ein Monat je Seite (A4 quer), die Tage in zwei
 * Spalten. Geburtstage Lebender stehen schwarz, Gedenktage grau mit Zeichen
 * (* Geburt, oo Hochzeit, † Tod).
 */
import { monthName, type CalendarEntry } from "@stemmly/gedcom-core";
import type { jsPDF as JsPdf } from "jspdf";
import { embedNotoSerif, PDF_FONT } from "./pdf-fonts";
import { i18n } from "./i18n.svelte";

const W = 297;
const H = 210;
const MARGIN = 14;
const TOP = 28;
const BOTTOM = 13;
const GAP = 10;
const DAY_W = 10;
const LEAD = 0.42;
const SIZE = 7.5;
const GRAY = 95;

/** Tage eines Monats im immerwährenden Kalender (Februar mit dem 29.). */
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function line(e: CalendarEntry, and: string): string {
  const who = e.kind === "marriage" ? e.names.join(and) : e.names[0];
  const sign = e.kind === "birth" ? "* " : e.kind === "marriage" ? "oo " : e.kind === "death" ? "† " : "";
  return `${sign}${who} (${e.year})`;
}

const SEP = "   ";

/**
 * Einträge eines Tages fortlaufend nebeneinander, je Eintrag in seiner Farbe;
 * ein Eintrag wird nicht getrennt, sofern er in eine Zeile passt. Passt nicht
 * alles, endet die letzte Zeile mit „… und N weitere“.
 */
function layoutDay(pdf: JsPdf, list: CalendarEntry[], x0: number, y0: number, width: number, maxLines: number, T: { and: string; more: (n: number) => string }) {
  pdf.setFont(PDF_FONT, "normal");
  pdf.setFontSize(SIZE);
  const lineH = SIZE * LEAD;
  const sepW = pdf.getTextWidth(SEP);
  type Placed = { text: string; x: number; line: number; gray: boolean };
  const place = (count: number): Placed[] | null => {
    const out: Placed[] = [];
    let lineNo = 0;
    let x = 0;
    for (const e of list.slice(0, count)) {
      const parts: string[] = pdf.splitTextToSize(line(e, T.and), width);
      for (const [i, part] of parts.entries()) {
        const w = pdf.getTextWidth(part);
        const gap = x > 0 ? (i === 0 ? sepW : 0) : 0;
        if (x > 0 && (i > 0 || x + gap + w > width)) {
          lineNo++;
          x = 0;
        }
        out.push({ text: part, x: x + (x > 0 ? gap : 0), line: lineNo, gray: e.kind !== "birthday" });
        x += (x > 0 ? gap : 0) + w;
      }
    }
    return lineNo < maxLines ? out : null;
  };
  let placed = place(list.length);
  let shown = list.length;
  // Zu viel: so viele Einträge, dass „… und N weitere“ noch hineinpasst
  while (!placed && shown > 0) {
    shown--;
    const p = place(shown);
    if (!p) continue;
    const more = T.more(list.length - shown);
    const last = p.at(-1);
    const end = last ? last.x + pdf.getTextWidth(last.text) : 0;
    const w = pdf.getTextWidth(more);
    if (!last) placed = [{ text: more, x: 0, line: 0, gray: true }];
    else if (end + sepW + w <= width) placed = [...p, { text: more, x: end + sepW, line: last.line, gray: true }];
    else if (last.line + 1 < maxLines) placed = [...p, { text: more, x: 0, line: last.line + 1, gray: true }];
  }
  for (const p of placed ?? []) {
    pdf.setTextColor(p.gray ? GRAY : 20);
    pdf.text(p.text, x0 + p.x, y0 + p.line * lineH);
  }
}

export async function calendarToPdf(entries: CalendarEntry[], o: { title: string; familyOnly: boolean }): Promise<Uint8Array> {
  const T = i18n.t.calendarDialog;
  const { jsPDF } = await import("jspdf");
  const pdf: JsPdf = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  await embedNotoSerif(pdf);
  pdf.setProperties({ title: o.title, creator: "Stemmly" });
  pdf.setLanguage(i18n.locale === "de" ? "de-DE" : "en-GB");

  const colW = (W - 2 * MARGIN - GAP) / 2;
  const rowH = (H - TOP - BOTTOM) / 16;
  const lineH = SIZE * LEAD;
  const maxLines = Math.max(1, Math.floor((rowH - 1) / lineH));
  const byDay = new Map<string, CalendarEntry[]>();
  for (const e of entries) {
    const key = `${e.month}-${e.day}`;
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(e);
  }

  for (let month = 1; month <= 12; month++) {
    if (month > 1) pdf.addPage();
    pdf.setFont(PDF_FONT, "bold");
    pdf.setFontSize(26);
    pdf.setTextColor(30);
    pdf.text(monthName(month), MARGIN, MARGIN + 6);
    pdf.setFont(PDF_FONT, "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(GRAY);
    pdf.text(o.title, W - MARGIN, MARGIN + 6, { align: "right" });

    for (let day = 1; day <= DAYS[month - 1]; day++) {
      const col = day <= 16 ? 0 : 1;
      const row = col === 0 ? day - 1 : day - 17;
      const x = MARGIN + col * (colW + GAP);
      const y = TOP + row * rowH;
      pdf.setDrawColor(210);
      pdf.setLineWidth(0.2);
      pdf.line(x, y + rowH, x + colW, y + rowH);
      pdf.setFont(PDF_FONT, "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(30);
      pdf.text(String(day), x + DAY_W - 2, y + 4.6, { align: "right" });

      const list = byDay.get(`${month}-${day}`) ?? [];
      layoutDay(pdf, list, x + DAY_W + 1, y + 3.4, colW - DAY_W - 1, maxLines, T);
    }

    pdf.setFont(PDF_FONT, "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(GRAY);
    pdf.text(T.legend, MARGIN, H - 6);
    if (o.familyOnly) pdf.text(T.familyOnlyFooter, W - MARGIN, H - 6, { align: "right" });
  }
  return new Uint8Array(pdf.output("arraybuffer"));
}
