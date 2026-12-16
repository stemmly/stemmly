/**
 * Bildausschnitte an Medienverweisen: Wo auf einem (Gruppen-)Foto ist die
 * Person zu sehen?
 *
 * Speicherform in GEDCOM 5.5.1 (Stemmly): `_CROP` am `OBJE` der Person, mit
 * den Unterangaben von GEDCOM 7 `CROP` in Pixeln des Originalbilds:
 *
 *     1 OBJE
 *     2 FILE medien/familie-1925.jpg
 *     2 _CROP
 *     3 TOP 120
 *     3 LEFT 340
 *     3 HEIGHT 180
 *     3 WIDTH 150
 *
 * Der GEDCOM-7-Import schreibt `CROP` als `_CROP`, der Export macht daraus
 * wieder `CROP` am Medienverweis. Gelesen werden außerdem `CROP` und
 * MyHeritages `_POSITION links oben rechts unten`.
 */

import { DEFAULT_EOL, child, childValue, type GedcomNode } from "./parser";

export interface Crop {
  left: number;
  top: number;
  width: number;
  height: number;
}

function int(v: string | undefined): number | undefined {
  if (v === undefined || !/^\s*\d+\s*$/.test(v)) return undefined;
  return Number(v.trim());
}

/** Ausschnitt eines Medienverweises; undefined ohne gültige Angabe. */
export function cropOf(link: GedcomNode): Crop | undefined {
  const c = child(link, "_CROP") ?? child(link, "CROP");
  if (c) {
    const left = int(childValue(c, "LEFT")) ?? 0;
    const top = int(childValue(c, "TOP")) ?? 0;
    const width = int(childValue(c, "WIDTH"));
    const height = int(childValue(c, "HEIGHT"));
    if (width && height) return { left, top, width, height };
  }
  // MyHeritage: Ausschnitt auf dem Originalfoto als „x1 y1 x2 y2“
  const pos = childValue(link, "_POSITION")?.trim().split(/\s+/).map(Number);
  if (pos && pos.length === 4 && pos.every((n) => Number.isInteger(n) && n >= 0)) {
    const [x1, y1, x2, y2] = pos;
    if (x2 > x1 && y2 > y1) return { left: x1, top: y1, width: x2 - x1, height: y2 - y1 };
  }
  return undefined;
}

/** Ganzzahlig, nicht negativ, mindestens 1 Pixel groß. */
export function normalizeCrop(c: Crop): Crop {
  return {
    left: Math.max(0, Math.round(c.left)),
    top: Math.max(0, Math.round(c.top)),
    width: Math.max(1, Math.round(c.width)),
    height: Math.max(1, Math.round(c.height)),
  };
}

/**
 * Setzt (bzw. entfernt mit `undefined`) den Ausschnitt. Ein MyHeritage-
 * `_POSITION` wird dabei ersetzt, damit keine zwei Angaben widersprechen.
 */
export function setCrop(link: GedcomNode, crop: Crop | undefined): void {
  const eol = link.eol || DEFAULT_EOL;
  link.children = link.children.filter((c) => c.tag !== "_CROP" && c.tag !== "CROP" && c.tag !== "_POSITION");
  if (!crop) return;
  const c = normalizeCrop(crop);
  const lvl = link.level + 1;
  const sub = (tag: string, v: number): GedcomNode => ({ level: lvl + 1, tag, value: String(v), eol, children: [] });
  const node: GedcomNode = {
    level: lvl,
    tag: "_CROP",
    eol,
    children: [sub("TOP", c.top), sub("LEFT", c.left), sub("HEIGHT", c.height), sub("WIDTH", c.width)],
  };
  // hinter FILE/FORM/TITL/_PRIM, vor anderen Unterangaben wie Quellen
  const after = link.children.map((n) => ["FILE", "FORM", "TITL", "_PRIM"].includes(n.tag)).lastIndexOf(true);
  link.children.splice(after + 1, 0, node);
}

/**
 * Ausschnitt mit dem Seitenverhältnis `aspect` (Breite/Höhe) zum Anzeigen,
 * z. B. quadratisch für runde Porträts: um die Mitte erweitert, innerhalb
 * des Bildes gehalten (`imageWidth` × `imageHeight`).
 */
export function fitCrop(c: Crop, imageWidth: number, imageHeight: number, aspect: number): Crop {
  let w = c.width;
  let h = c.height;
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  // größer als das Bild: auf das Bild verkleinern, Verhältnis bleibt
  const scale = Math.min(1, imageWidth / w, imageHeight / h);
  w *= scale;
  h *= scale;
  const cx = c.left + c.width / 2;
  const cy = c.top + c.height / 2;
  const left = Math.min(Math.max(0, cx - w / 2), Math.max(0, imageWidth - w));
  const top = Math.min(Math.max(0, cy - h / 2), Math.max(0, imageHeight - h));
  return { left, top, width: w, height: h };
}

/** Ausschnitt auf die Bildgröße begrenzen (z. B. nach Ziehen über den Rand). */
export function clampCrop(c: Crop, imageWidth: number, imageHeight: number, minSize = 8): Crop {
  const width = Math.min(Math.max(minSize, c.width), imageWidth);
  const height = Math.min(Math.max(minSize, c.height), imageHeight);
  const left = Math.min(Math.max(0, c.left), imageWidth - width);
  const top = Math.min(Math.max(0, c.top), imageHeight - height);
  return { left, top, width, height };
}
