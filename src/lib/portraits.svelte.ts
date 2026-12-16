/**
 * Kleine, quadratische Porträts für Diagramme und Listen: das Hauptfoto der
 * Person, auf ihren Ausschnitt (`_CROP`) zugeschnitten, einmal geladen und
 * als Daten-URL zwischengespeichert. So bleiben große Bäume flüssig, und
 * SVG-/PDF-Export enthalten die Bilder ohne weiteres Nachladen.
 */
import { SvelteMap } from "svelte/reactivity";
import { nameOf, primaryPhotoOf, type Crop, type GedcomModel, type GedcomNode } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { loadImageData } from "./image-data";

/** Kantenlänge der zwischengespeicherten Bilder (Pixel; reicht für 2× Auflösung). */
const SIZE = 128;

/** Schlüssel → Daten-URL; `null` = Foto nicht ladbar. Fehlt der Schlüssel, wird noch geladen. */
const cache = new SvelteMap<string, string | null>();
const loading = new Set<string>();

function keyOf(url: string, crop: Crop | undefined): string {
  const c = crop ? `${crop.left},${crop.top},${crop.width},${crop.height}` : "";
  return `${app.mediaVersion}|${url}|${c}`;
}

async function load(key: string, url: string, crop: Crop | undefined): Promise<void> {
  const img = await loadImageData(url, { crop, maxSize: SIZE, square: true });
  cache.set(key, img?.dataUrl ?? null);
  loading.delete(key);
}

/**
 * Porträt-Bild (Daten-URL) eines Fotos mit optionalem Ausschnitt; undefined,
 * solange es lädt, null ohne ladbares Foto. Startet das Laden bei Bedarf.
 */
export function portraitHref(url: string, crop?: Crop): string | null | undefined {
  const key = keyOf(url, crop);
  if (!cache.has(key) && !loading.has(key)) {
    loading.add(key);
    // nicht während des Renderns Zustand ändern
    queueMicrotask(() => void load(key, url, crop));
  }
  return cache.get(key);
}

/** Porträt einer Person (Hauptfoto, ggf. Ausschnitt); null ohne Foto. */
export function personPortrait(model: GedcomModel, person: GedcomNode): string | null | undefined {
  const photo = primaryPhotoOf(person, model);
  if (!photo) return null;
  return portraitHref(photo.url, photo.crop);
}

/** Initialen für Personen ohne Foto („Karl Wegener“ → „KW“). */
export function initialsOf(person: GedcomNode): string {
  const n = nameOf(person);
  const first = (s: string | undefined) => (s?.trim() ? [...s.trim()][0].toUpperCase() : "");
  return (first(n.given) + first(n.surname)) || "?";
}
