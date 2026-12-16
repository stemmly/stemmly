/**
 * Fotos des offenen Stammbaums als JPEG-Daten-URL in gewünschter Größe, auf
 * Wunsch auf einen Ausschnitt zugeschnitten. Grundlage für Porträts in
 * Diagrammen (klein, quadratisch) und für die Familienchronik (PDF).
 */
import { fitCrop, type Crop } from "@stemmly/gedcom-core";
import { resolveMedia } from "./media";

export interface ImageData {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Lädt ein Foto (FILE-Wert) und verkleinert es auf höchstens `maxSize` Pixel
 * Kantenlänge. `square`: quadratischer Ausschnitt um `crop` bzw. die Bildmitte.
 * null, wenn das Foto nicht geladen werden kann.
 */
export async function loadImageData(url: string, o: { crop?: Crop; maxSize: number; square?: boolean; quality?: number }): Promise<ImageData | null> {
  try {
    const href = await resolveMedia(url);
    if (!href) return null;
    const res = await fetch(href, { credentials: "include" });
    if (!res.ok) return null;
    const bitmap = await createImageBitmap(await res.blob());
    const full = { left: 0, top: 0, width: bitmap.width, height: bitmap.height };
    const src = o.square ? fitCrop(o.crop ?? full, bitmap.width, bitmap.height, 1) : (o.crop ?? full);
    const scale = Math.min(1, o.maxSize / Math.max(src.width, src.height));
    // kleine Bilder für Porträts trotzdem auf die Zielgröße bringen (gleichmäßige Qualität)
    const factor = o.square ? o.maxSize / src.width : scale;
    const width = Math.max(1, Math.round(src.width * factor));
    const height = Math.max(1, Math.round(src.height * factor));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, src.left, src.top, src.width, src.height, 0, 0, width, height);
    bitmap.close();
    return { dataUrl: canvas.toDataURL("image/jpeg", o.quality ?? 0.85), width, height };
  } catch {
    return null;
  }
}
