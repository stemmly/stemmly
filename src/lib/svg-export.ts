import { saveTextFile } from "./platform";

/** Darstellungsrelevante CSS-Eigenschaften, die ins exportierte SVG übernommen werden. */
const STYLE_PROPS = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "opacity",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "display",
  "visibility",
];

export interface ExportableSvg {
  svg: SVGSVGElement;
  width: number;
  height: number;
}

/**
 * Eigenständige Kopie eines Diagramm-SVGs: berechnete CSS-Stile werden als
 * Attribute übernommen (Ansichten wie der Stammbaum stylen über Klassen),
 * Größe = Inhalt (Zoom/Pan der Ansicht spielt keine Rolle).
 */
export function exportableSvg(source: SVGSVGElement, padding = 16): ExportableSvg {
  // Ausgaben (SVG, PDF, Druck) sind immer hell, auch bei dunkler Darstellung:
  // für das Auslesen der Stile kurz auf „hell“ stellen (ohne sichtbaren Wechsel).
  const root = document.documentElement;
  const theme = root.dataset.theme;
  root.dataset.theme = "light";
  try {
    return buildExportableSvg(source, padding);
  } finally {
    if (theme === undefined) delete root.dataset.theme;
    else root.dataset.theme = theme;
  }
}

function buildExportableSvg(source: SVGSVGElement, padding: number): ExportableSvg {
  const clone = source.cloneNode(true) as SVGSVGElement;
  const src = [source, ...source.querySelectorAll("*")];
  const dst = [clone, ...clone.querySelectorAll("*")];
  const skip: Element[] = [];
  src.forEach((el, i) => {
    const target = dst[i] as SVGElement;
    // Bedienelemente (z. B. „+ weitere Vorfahren") gehören nicht aufs Papier
    if (el.hasAttribute("data-no-export")) skip.push(target);
    target.removeAttribute("class");
    target.removeAttribute("style");
    target.removeAttribute("tabindex");
    target.removeAttribute("role");
    if (i === 0) return;
    const cs = getComputedStyle(el);
    for (const p of STYLE_PROPS) {
      let v = cs.getPropertyValue(p);
      // PDF-Standardschriften kennen nur normal/fett
      if (p === "font-weight") v = Number(v) >= 600 || v === "bold" ? "bold" : "normal";
      if (v) target.setAttribute(p, v);
    }
  });
  for (const el of skip) el.remove();
  const box = source.getBBox();
  const x = box.x - padding;
  const y = box.y - padding;
  const width = box.width + 2 * padding;
  const height = box.height + 2 * padding;
  clone.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.removeAttribute("preserveAspectRatio");
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("font-family", "Helvetica, Arial, sans-serif");
  return { svg: clone, width, height };
}

/**
 * Speichert ein Diagramm als eigenständige .svg-Datei (Web: Download,
 * Desktop: Speichern-Dialog).
 */
export async function downloadSvg(svg: SVGSVGElement, fileName: string): Promise<void> {
  const text = new XMLSerializer().serializeToString(exportableSvg(svg).svg);
  await saveTextFile(fileName, text, "image/svg+xml");
}
