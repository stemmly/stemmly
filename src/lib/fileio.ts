/** Lesen von .ged-Dateien im Browser (Upload, Drag&Drop). */
import { decodeGedcomBytes, ENCODING_LABELS_DE, importGrampsBytes, isGrampsXml, isGzip } from "@stemmly/gedcom-core";

/** Kennzeichnung im Importbericht für umgewandelte Gramps-Dateien. */
export const GRAMPS_LABEL = "Gramps XML";

export interface ReadGedcom {
  text: string;
  /** Datei war nicht UTF-8 und wurde umgewandelt (Bezeichnung der Kodierung). */
  convertedFrom?: string;
}

/**
 * Liest eine GEDCOM-Datei. UTF-8 bleibt byte-genau (ein BOM bleibt als
 * U+FEFF im Text, sonst ginge der Round-Trip verloren); ANSEL, ANSI und
 * UTF-16 werden nach UTF-8 umgewandelt, `1 CHAR` wird angepasst.
 */
export async function readGedcomFile(file: Blob): Promise<ReadGedcom> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Gramps XML (.gramps, meist gzip-komprimiert) → GEDCOM
  if (isGzip(bytes) || isGrampsXml(new TextDecoder().decode(bytes.subarray(0, 2000)))) {
    const r = await importGrampsBytes(bytes);
    return { text: r.gedcom, convertedFrom: GRAMPS_LABEL };
  }
  const decoded = decodeGedcomBytes(bytes);
  return {
    text: decoded.text,
    convertedFrom: decoded.converted ? ENCODING_LABELS_DE[decoded.encoding] : undefined,
  };
}

export interface DroppedFile extends ReadGedcom {
  name: string;
}

export async function readDroppedFile(dt: DataTransfer): Promise<DroppedFile | null> {
  const file = dt.items[0]?.getAsFile();
  return file ? { name: file.name, ...(await readGedcomFile(file)) } : null;
}
