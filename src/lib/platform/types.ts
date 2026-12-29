/** Gemeinsame Typen der Desktop-Schicht (ohne Tauri-Abhängigkeit). */
import { i18n } from "../i18n.svelte";

/** Vom Rust-Teil gelesene GEDCOM-Datei. `stamp` = Inhalts-Fingerabdruck. */
export interface LocalFile {
  path: string;
  name: string;
  text: string;
  stamp: string;
  /**
   * Datei wurde beim Öffnen umgewandelt (Bezeichnung der Kodierung bzw. des
   * Formats); „UTF-8“ = nur beschädigte Zeichen repariert.
   */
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

/** Ursache eines Datei-Fehlers (`detail`) in der Sprache der Oberfläche, sonst undefined. */
export function errorCause(e: CmdError): string | undefined {
  if (e.detail === "notFound") return i18n.t.cmdErrors.notFound;
  if (e.detail === "permissionDenied") return i18n.t.cmdErrors.permissionDenied;
  return e.detail || undefined;
}

/** Meldung eines Rust-Fehlers in der Sprache der Oberfläche. */
function cmdErrorText(e: CmdError): string {
  const t = i18n.t.cmdErrors as Record<string, string | ((...args: string[]) => string)>;
  const text = e.code ? t[e.code] : undefined;
  if (text === undefined) return e.message;
  if ((e.kind === "io" || e.kind === "backup") && typeof text === "string") {
    const known = errorCause(e);
    return known ? i18n.t.cmdErrors.io(text, known) : text;
  }
  return typeof text === "function" ? text(e.detail ?? "") : text;
}

export function errorText(e: unknown): string {
  if (isCmdError(e)) return cmdErrorText(e);
  if (e instanceof Error) return e.message;
  return String(e);
}

// --- Sicherungsarchiv (Plan 18): gemeinsam für Desktop- und Web-Build ---

/**
 * Sicherung vor dem Überschreiben (Rust: `archive::ArchiveOptions`):
 * `auto` nach den Regeln des Archivs, `off` (abgeschaltet: nur beim
 * Überschreiben fremder Änderungen), `skip` (gar nicht). `force` sichert in
 * jedem Fall, `keep` legt eine geschützte Kopie an. Ohne `mode` gilt die
 * Einstellung „Automatische Sicherungen“.
 */
export interface ArchiveRequest {
  mode?: "auto" | "off" | "skip";
  force?: boolean;
  keep?: boolean;
}

/** Ergebnis des Speicherns: neuer Fingerabdruck und ggf. Name der Kopie. */
export interface SaveResult {
  stamp: string;
  backup?: string;
}

/** Kopie im Sicherungsarchiv (Rust: `archive::BackupEntry`). */
export interface BackupEntry {
  name: string;
  /** JJJJ-MM-TT */
  date: string;
  /** HHMM */
  time: string;
  seq: number;
  keep: boolean;
  size: number;
}

/** Ortszeit als `JJJJ-MM-TT_HHMM` (Name der Kopien, Tagesgrenze). */
export function archiveNow(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Zeitpunkt einer Kopie als `Date` (Ortszeit). */
export function backupDate(b: BackupEntry): Date {
  const [y, m, d] = b.date.split("-").map(Number);
  return new Date(y, m - 1, d, Number(b.time.slice(0, 2)), Number(b.time.slice(2)));
}
