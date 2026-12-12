import { storageKey } from "./storage";
/**
 * Baum-Einstellungen des offenen Baums (Plan 0.2): „geprüft“-Markierungen,
 * später Prüfgrenzen, ignorierte Duplikate u. a. Ablage je nach Quelle:
 *
 * - Server-Baum: `/api/trees/:id/settings` (Leser ohne Schreibrecht: ihre
 *   eigenen Markierungen bleiben lokal im Browser).
 * - Desktop-Datei: Begleitdatei `<datei>.ged.stemmly.json` (früher
 *   `<datei>.ged.stammbaum.json`, wird weiterhin gelesen).
 * - Sonst (Datei ohne Speicherort): `localStorage`.
 *
 * Absichtlich ohne Import von `state.svelte.ts` (kein Zirkelbezug): der
 * App-Zustand ruft `open()`/`close()` beim Laden bzw. Schließen auf.
 */
import {
  defaultTreeSettings,
  mergeTreeSettings,
  normalizeTreeSettings,
  type TreeSettings,
} from "@stemmly/gedcom-core";
import { api } from "./api";
import { desktop, errorText } from "./platform/desktop";

export type SettingsSource =
  | { kind: "server"; treeId: string; canWrite: boolean }
  | { kind: "desktop"; path: string }
  | { kind: "local"; key: string };

/** Frühere Ablage der „geprüft“-Markierungen (bis Plan 0.2). */
const LEGACY_CHECKED_KEY = "stammbaum.checkedIssues";
/** Lokale Ablage für Dateien ohne Speicherort und für Leser von Server-Bäumen. */
const LOCAL_KEY = storageKey("treeSettings");

function readLocalAll(): Record<string, unknown> {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function localKeyOf(source: SettingsSource): string {
  if (source.kind === "server") return `server:${source.treeId}`;
  if (source.kind === "desktop") return `desktop:${source.path}`;
  return `local:${source.key}`;
}

/** Holt (und entfernt) alte „geprüft“-Markierungen aus dem `localStorage`. */
function takeLegacyChecked(legacyKey: string, remove: boolean): string[] {
  try {
    const all = JSON.parse(localStorage.getItem(LEGACY_CHECKED_KEY) ?? "{}") as Record<string, string[]>;
    const found = Array.isArray(all[legacyKey]) ? all[legacyKey] : [];
    if (remove && found.length) {
      delete all[legacyKey];
      if (Object.keys(all).length) localStorage.setItem(LEGACY_CHECKED_KEY, JSON.stringify(all));
      else localStorage.removeItem(LEGACY_CHECKED_KEY);
    }
    return found;
  } catch {
    return [];
  }
}

class TreeSettingsState {
  data = $state<TreeSettings>(defaultTreeSettings());
  /** Fehlertext des letzten Lade-/Speicherversuchs (null = ok). */
  error = $state<string | null>(null);
  private source: SettingsSource | null = null;
  private seq = 0;

  /** Ob Änderungen für alle Nutzer des Baums gespeichert werden. */
  get shared(): boolean {
    return this.source?.kind === "server" && this.source.canWrite;
  }

  /**
   * Lädt die Einstellungen eines frisch geöffneten Baums. `legacyKey` ist der
   * frühere Schlüssel der „geprüft“-Markierungen (Baum-ID, Pfad oder Name).
   */
  async open(source: SettingsSource, legacyKey: string): Promise<void> {
    const seq = ++this.seq;
    this.source = source;
    this.data = defaultTreeSettings();
    this.error = null;
    let loaded = defaultTreeSettings();
    try {
      loaded = await this.read(source);
    } catch (e) {
      this.error = `Einstellungen konnten nicht geladen werden: ${errorText(e)}`;
    }
    if (seq !== this.seq) return; // inzwischen anderer Baum geöffnet

    const legacy = takeLegacyChecked(legacyKey, false);
    const missing = legacy.filter((k) => !loaded.checkedIssues.includes(k));
    this.data = loaded;
    if (missing.length) {
      const ok = await this.update({ checkedIssues: [...loaded.checkedIssues, ...missing] });
      if (ok && seq === this.seq) takeLegacyChecked(legacyKey, true);
    } else if (legacy.length) {
      takeLegacyChecked(legacyKey, true);
    }
  }

  /**
   * Desktop „Speichern unter“: Die Datei hat einen neuen Pfad; die aktuellen
   * Einstellungen werden neben die neue Datei geschrieben.
   */
  async moveTo(source: SettingsSource): Promise<void> {
    this.seq++;
    this.source = source;
    try {
      await this.write(source, {});
      this.error = null;
    } catch (e) {
      this.error = `Einstellungen konnten nicht gespeichert werden: ${errorText(e)}`;
    }
  }

  close(): void {
    this.seq++;
    this.source = null;
    this.data = defaultTreeSettings();
    this.error = null;
  }

  /** Ändert oberste Schlüssel und speichert. Liefert false bei Fehler. */
  async update(patch: Partial<TreeSettings>): Promise<boolean> {
    const source = this.source;
    if (!source) return false;
    this.data = mergeTreeSettings(this.data, patch);
    try {
      await this.write(source, patch);
      this.error = null;
      return true;
    } catch (e) {
      this.error = `Einstellungen konnten nicht gespeichert werden: ${errorText(e)}`;
      return false;
    }
  }

  private async read(source: SettingsSource): Promise<TreeSettings> {
    const local = normalizeTreeSettings(readLocalAll()[localKeyOf(source)]);
    if (source.kind === "server") {
      const { settings } = await api.getTreeSettings(source.treeId);
      const server = normalizeTreeSettings(settings.data);
      // Leser: eigene lokale Markierungen und Filter zusätzlich anzeigen.
      if (source.canWrite) return server;
      return mergeTreeSettings(server, {
        checkedIssues: [...new Set([...server.checkedIssues, ...local.checkedIssues])],
        // eigene Filter des Lesers (nur in diesem Browser gespeichert)
        filters: [...server.filters, ...local.filters.filter((f) => !server.filters.some((s) => s.id === f.id))],
      });
    }
    if (source.kind === "desktop") {
      const text = await desktop.readSettings(source.path);
      if (!text) return defaultTreeSettings();
      try {
        return normalizeTreeSettings(JSON.parse(text));
      } catch {
        this.error = "Die Einstellungsdatei ist beschädigt und wird beim nächsten Speichern ersetzt.";
        return defaultTreeSettings();
      }
    }
    return local;
  }

  private async write(source: SettingsSource, patch: Partial<TreeSettings>): Promise<void> {
    if (source.kind === "server" && source.canWrite) {
      await api.patchTreeSettings(source.treeId, patch);
      return;
    }
    if (source.kind === "desktop") {
      await desktop.writeSettings(source.path, JSON.stringify(this.data, null, 2) + "\n");
      return;
    }
    const all = readLocalAll();
    all[localKeyOf(source)] = this.data;
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all));
  }
}

export const treeSettings = new TreeSettingsState();
