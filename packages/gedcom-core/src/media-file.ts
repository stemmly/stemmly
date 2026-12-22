/**
 * Medien-Dateien nach Name und Inhalt: Vergleichsschlüssel eines Pfads,
 * Endung, Art (Bild oder Dokument). Ohne Abhängigkeit vom Modell, damit
 * alle Teilmodule dieselben Regeln nutzen.
 */

/** Bildtypen, die Stemmly annimmt. */
export const IMAGE_EXTENSIONS: readonly string[] = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "tif", "tiff"];
/** Dokumenttypen, die Stemmly annimmt (Anzeige im Standardprogramm). */
export const DOCUMENT_EXTENSIONS: readonly string[] = ["pdf"];
/** Alle Dateitypen, die sich hinzufügen und weitergeben lassen. */
export const MEDIA_EXTENSIONS: readonly string[] = [...IMAGE_EXTENSIONS, ...DOCUMENT_EXTENSIONS];

const REMOTE_RE = /^https?:\/\//i;

/** Gleiche Datei trotz anderer Schreibweise (`medien\\a.jpg`, `./medien/a.jpg`). */
export function photoKey(url: string): string {
  return url.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/{2,}/g, "/");
}

export function isRemoteMedia(url: string): boolean {
  return REMOTE_RE.test(url.trim());
}

/** Endung eines Pfads oder einer Adresse in Kleinbuchstaben (ohne Abfrageteil). */
export function mediaExtension(url: string): string {
  const name = mediaFileName(url);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** Dateiname ohne Ordner (Anzeige, Suche nach gleichnamigen Dateien). */
export function mediaFileName(url: string): string {
  return url.trim().split(/[?#]/)[0].split(/[\\/]/).pop() ?? url;
}

/** Bild (nach Endung oder FORM); sonst z. B. PDF oder Tondatei. */
export function isImageMedia(url: string, form?: string): boolean {
  const ext = mediaExtension(url);
  if (ext) return IMAGE_EXTENSIONS.includes(ext);
  const f = (form ?? "").trim().toLowerCase().replace(/^image\//, "");
  // Internetadressen ohne Endung (z. B. MyHeritage) sind fast immer Fotos
  return f ? IMAGE_EXTENSIONS.includes(f) : isRemoteMedia(url);
}

/** Dokument, das Stemmly annimmt und im Standardprogramm öffnet (PDF). */
export function isDocumentMedia(url: string): boolean {
  return DOCUMENT_EXTENSIONS.includes(mediaExtension(url));
}

/** Inhaltstyp nach der Endung (Hochladen, Anzeige aus Bytes); unbekannt = JPEG. */
export function mediaMimeType(name: string): string {
  const types: Record<string, string> = {
    png: "image/png", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff",
    pdf: "application/pdf",
  };
  return types[mediaExtension(name)] ?? "image/jpeg";
}
