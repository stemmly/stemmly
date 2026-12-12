/** Gemeinsame Typen der Desktop-Schicht (ohne Tauri-Abhängigkeit). */

/** Vom Rust-Teil gelesene GEDCOM-Datei. `stamp` = Inhalts-Fingerabdruck. */
export interface LocalFile {
  path: string;
  name: string;
  text: string;
  stamp: string;
  /** Datei war nicht UTF-8 und wurde beim Öffnen umgewandelt (Bezeichnung der Kodierung). */
  convertedFrom?: string;
}

/** Fehlerobjekt der Rust-Befehle (`CmdError`). */
export interface CmdError {
  kind: "io" | "conflict" | "encoding" | "invalid" | "http";
  message: string;
}

export function isCmdError(e: unknown): e is CmdError {
  return typeof e === "object" && e !== null && "kind" in e && "message" in e;
}

export function errorText(e: unknown): string {
  if (isCmdError(e)) return e.message;
  if (e instanceof Error) return e.message;
  return String(e);
}
