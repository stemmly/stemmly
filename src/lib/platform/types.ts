/** Gemeinsame Typen der Desktop-Schicht (ohne Tauri-Abhängigkeit). */
import { i18n } from "../i18n.svelte";

/** Vom Rust-Teil gelesene GEDCOM-Datei. `stamp` = Inhalts-Fingerabdruck. */
export interface LocalFile {
  path: string;
  name: string;
  text: string;
  stamp: string;
  /** Datei war nicht UTF-8 und wurde beim Öffnen umgewandelt (Bezeichnung der Kodierung). */
  convertedFrom?: string;
}

/**
 * Wie diese Installation an neue Versionen kommt: gar nicht über die App
 * (Paketmanager, Entwickler-Build), nur als Hinweis (Installation von Hand)
 * oder vollständig (die App ersetzt sich selbst).
 */
export type UpdateMode = "none" | "manual" | "self";

/** Gefundene neuere Version. */
export interface PendingUpdate {
  version: string;
  /** Lädt das Paket und prüft seine Signatur; `fraction` 0–1, null = Größe unbekannt. */
  download(onProgress: (fraction: number | null) => void): Promise<void>;
  /** Spielt das geladene Paket ein. Unter Windows endet die App dabei sofort. */
  install(): Promise<void>;
  /** Gibt die Daten im Rust-Teil frei. */
  close(): Promise<void>;
}

/** Fehlerobjekt der Rust-Befehle (`CmdError`). */
export interface CmdError {
  kind: "io" | "conflict" | "encoding" | "invalid" | "http" | "keyring" | "network" | "backup";
  /** Deutsche Fassung als Rückfall. */
  message: string;
  /** Sprachunabhängiger Name der Meldung (Schlüssel in `cmdErrors`). */
  code?: string;
  /** Ergänzung: `notFound`, `permissionDenied`, Text des Betriebssystems, Dateiendung … */
  detail?: string;
}

export function isCmdError(e: unknown): e is CmdError {
  return typeof e === "object" && e !== null && "kind" in e && "message" in e;
}

/** Datei fehlt (z. B. verschoben oder gelöscht)? */
export function isNotFound(e: unknown): boolean {
  return isCmdError(e) && e.kind === "io" && e.detail === "notFound";
}

/** Meldung eines Rust-Fehlers in der Sprache der Oberfläche. */
function cmdErrorText(e: CmdError): string {
  const t = i18n.t.cmdErrors as Record<string, string | ((...args: string[]) => string)>;
  const text = e.code ? t[e.code] : undefined;
  if (text === undefined) return e.message;
  if ((e.kind === "io" || e.kind === "backup") && typeof text === "string") {
    const known = e.detail === "notFound" ? i18n.t.cmdErrors.notFound : e.detail === "permissionDenied" ? i18n.t.cmdErrors.permissionDenied : e.detail;
    return known ? i18n.t.cmdErrors.io(text, known) : text;
  }
  return typeof text === "function" ? text(e.detail ?? "") : text;
}

export function errorText(e: unknown): string {
  if (isCmdError(e)) return cmdErrorText(e);
  if (e instanceof Error) return e.message;
  return String(e);
}
