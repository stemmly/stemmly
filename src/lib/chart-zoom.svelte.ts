/**
 * Zoomen und Verschieben für die Diagramme (Stammbaum, Ahnentafel, Fächer):
 * Mausrad/Touchpad bzw. zwei Finger zoomen, Ziehen verschiebt. Der Inhalt
 * liegt in einem `<g transform=…>` mit `chart.transform`; der SVG-Export
 * nimmt den Inhalt unabhängig vom Ausschnitt (svg-export.ts).
 */
import { select } from "d3-selection";
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomBehavior, type ZoomTransform } from "d3-zoom";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FitOptions {
  /** Oberkante des freien Bereichs (unter der schwebenden Werkzeugleiste) in Pixeln. */
  top?: number;
  /** Abstand zum Rand in Pixeln. */
  pad?: number;
  /** Kleinster Maßstab beim Einpassen: darunter wird nicht verkleinert, sondern angeschnitten. */
  minScale?: number;
  /** Größter Maßstab beim Einpassen (kleine Diagramme nicht aufblasen). */
  maxScale?: number;
  /**
   * Passt der Inhalt nicht hinein: dieser Punkt (SVG-Einheiten) bleibt im
   * Bild, z. B. die Hauptperson. Ohne Angabe wird die Mitte gezeigt.
   */
  keep?: { x: number; y: number };
}

export class ChartZoom {
  transform = $state<ZoomTransform>(zoomIdentity);
  #svg: SVGSVGElement | null = null;
  #behavior: ZoomBehavior<SVGSVGElement, unknown>;
  /** Breite beim letzten Einpassen bzw. Größenwechsel (Ausgleich beim Öffnen des Seitenpanels). */
  #lastWidth = 0;

  constructor(scaleExtent: [number, number] = [0.15, 3]) {
    this.#behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent(scaleExtent)
      .on("zoom", (e: D3ZoomEvent<SVGSVGElement, unknown>) => {
        this.transform = e.transform;
      });
  }

  /**
   * Schaltet Zoomen und Verschieben am SVG ein. Ändert sich die Breite
   * (Seitenpanel öffnet oder schließt sich), bleibt der Ausschnitt mittig.
   * Liefert die Aufräumfunktion (für onMount).
   */
  attach(svg: SVGSVGElement): () => void {
    this.#svg = svg;
    select(svg).call(this.#behavior);
    const ro = new ResizeObserver(() => {
      const { width } = svg.getBoundingClientRect();
      if (this.#lastWidth && width !== this.#lastWidth) {
        select(svg).call(this.#behavior.translateBy, (width - this.#lastWidth) / 2 / this.transform.k, 0);
      }
      this.#lastWidth = width;
    });
    ro.observe(svg);
    return () => {
      ro.disconnect();
      select(svg).on(".zoom", null);
      this.#svg = null;
    };
  }

  /** Größe der Zeichenfläche in Pixeln (0, solange nicht eingehängt). */
  size(): { width: number; height: number } {
    if (!this.#svg) return { width: 0, height: 0 };
    const { width, height } = this.#svg.getBoundingClientRect();
    return { width, height };
  }

  /** Setzt den Ausschnitt (Verschiebung in Pixeln, Maßstab). */
  set(x: number, y: number, k: number): void {
    if (!this.#svg) return;
    this.#lastWidth = this.#svg.getBoundingClientRect().width;
    select(this.#svg).call(this.#behavior.transform, zoomIdentity.translate(x, y).scale(k));
  }

  /**
   * Passt `box` (SVG-Einheiten) in den freien Bereich ein: mittig, so groß
   * wie möglich zwischen minScale und maxScale. Passt sie auch bei minScale
   * nicht hinein, bleibt `keep` im Bild.
   */
  fit(box: Box, { top = 0, pad = 16, minScale = 0.15, maxScale = 1, keep }: FitOptions = {}): void {
    const { width, height } = this.size();
    if (!width || !height) return;
    const availW = Math.max(width - 2 * pad, 1);
    const availH = Math.max(height - top - 2 * pad, 1);
    const k = Math.min(maxScale, Math.max(minScale, Math.min(availW / box.width, availH / box.height)));
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    let x = pad + availW / 2 - cx * k;
    let y = top + pad + availH / 2 - cy * k;
    if (keep) {
      // Rand des Inhalts nicht weiter hereinholen als nötig, `keep` sichtbar halten
      if (box.width * k > availW) x = clamp(x, pad + availW - (box.x + box.width) * k, pad - box.x * k);
      if (box.height * k > availH) y = clamp(y, top + pad + availH - (box.y + box.height) * k, top + pad - box.y * k);
      x = clamp(x, pad - keep.x * k, pad + availW - keep.x * k);
      y = clamp(y, top + pad - keep.y * k, top + pad + availH - keep.y * k);
    }
    this.set(x, y, k);
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
