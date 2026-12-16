/**
 * Kleine, quadratische Porträts für Diagramme und Listen: das Hauptfoto der
 * Person, auf ihren Ausschnitt (`_CROP`) zugeschnitten, einmal geladen und
 * als Daten-URL zwischengespeichert. So bleiben große Bäume flüssig, und
 * SVG-/PDF-Export enthalten die Bilder ohne weiteres Nachladen.
 */
import { SvelteMap } from "svelte/reactivity";
import { fitCrop, nameOf, primaryPhotoOf, type Crop, type GedcomModel, type GedcomNode } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { resolveMedia } from "./media";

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
  try {
    const href = await resolveMedia(url);
    if (!href) throw new Error("no url");
    const res = await fetch(href, { credentials: "include" });
    if (!res.ok) throw new Error(String(res.status));
    const bitmap = await createImageBitmap(await res.blob());
    const full = { left: 0, top: 0, width: bitmap.width, height: bitmap.height };
    const f = fitCrop(crop ?? full, bitmap.width, bitmap.height, 1);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, f.left, f.top, f.width, f.height, 0, 0, SIZE, SIZE);
    bitmap.close();
    cache.set(key, canvas.toDataURL("image/jpeg", 0.85));
  } catch {
    cache.set(key, null);
  } finally {
    loading.delete(key);
  }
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
