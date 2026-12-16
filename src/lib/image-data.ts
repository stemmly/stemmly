/**
 * Fotos des offenen Stammbaums als JPEG-Daten-URL in gewünschter Größe, auf
 * Wunsch auf einen Ausschnitt zugeschnitten. Grundlage für Porträts in
 * Diagrammen (klein, quadratisch) und für die Familienchronik (PDF).
 */
import { fitCrop, type Crop } from "@stemmly/gedcom-core";
import { readMediaBytes } from "./media";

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
    const bytes = await readMediaBytes(url);
    if (!bytes) return null;
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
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

/**
 * Bilddatei für eine KI vorbereiten: auf höchstens `maxSize` Pixel Kantenlänge
 * verkleinern (spart Token, bleibt gut lesbar) und als JPEG in Base64 liefern.
 */
export async function imageFileForAi(file: Blob, maxSize = 2000): Promise<{ mediaType: "image/jpeg"; data: string } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return { mediaType: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.9).split(",")[1] };
  } catch {
    return null;
  }
}
