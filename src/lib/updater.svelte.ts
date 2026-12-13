/**
 * Updates der Desktop-App: nach einer neuen Version fragen, sie laden und
 * einspielen. Die Pakete kommen aus den GitHub-Releases und sind signiert;
 * der Rust-Teil prüft die Signatur vor dem Einspielen.
 *
 * Nichts geschieht ungefragt: Die App meldet eine neue Version, geladen und
 * neu gestartet wird erst auf Knopfdruck — und nie mit ungespeicherten
 * Änderungen.
 */
import { app } from "./state.svelte";
import { i18n } from "./i18n.svelte";
import { prefs } from "./prefs.svelte";
import { ask, message, IS_DESKTOP } from "./platform";
import { desktop, type PendingUpdate, type UpdateMode } from "./platform/desktop";

export type UpdateStatus =
  /** Noch nicht gefragt. */
  | "idle"
  | "checking"
  /** Gefragt: Es gibt nichts Neueres. */
  | "current"
  | "available"
  | "downloading"
  /** Geladen und geprüft, wartet auf den Neustart. */
  | "ready"
  | "installing"
  /** Die Anfrage ist gescheitert (meist: keine Verbindung). */
  | "checkFailed"
  /** Laden oder Einspielen ist gescheitert. */
  | "failed";

class UpdaterState {
  mode = $state<UpdateMode>("none");
  status = $state<UpdateStatus>("idle");
  /** Neue Version (ab `available`). */
  version = $state<string | null>(null);
  /** Fortschritt des Ladens 0–1, null = unbekannt. */
  progress = $state<number | null>(null);
  /** „Später“ gewählt: Hinweis bis zum nächsten Start ausblenden. */
  dismissed = $state(false);

  private pending: PendingUpdate | null = null;
  private started = false;

  /** Ob diese Installation überhaupt nach Updates fragt. */
  get supported(): boolean {
    return this.mode !== "none";
  }

  /** Hinweis-Karte zeigen? */
  get visible(): boolean {
    if (this.dismissed) return false;
    return ["available", "downloading", "ready", "installing", "failed"].includes(this.status);
  }

  /** Beim Start der App: Art der Installation klären und – wenn gewünscht – still nachfragen. */
  async init(): Promise<void> {
    if (!IS_DESKTOP || this.started) return;
    this.started = true;
    try {
      this.mode = await desktop.updateMode();
    } catch {
      this.mode = "none";
    }
    if (this.supported && prefs.value.updateCheck) await this.check(true);
  }

  /**
   * Fragt nach einer neuen Version. `silent`: im Hintergrund beim Start —
   * ohne Verbindung passiert dann einfach nichts.
   */
  async check(silent = false): Promise<void> {
    if (!this.supported || ["checking", "downloading", "ready", "installing"].includes(this.status)) return;
    this.status = "checking";
    try {
      const found = await desktop.checkUpdate();
      await this.pending?.close();
      this.pending = found;
      this.version = found?.version ?? null;
      this.status = found ? "available" : "current";
      if (found && !silent) this.dismissed = false;
    } catch {
      this.status = silent ? "idle" : "checkFailed";
    }
  }

  /** Lädt das Update (nur bei Installationen, die sich selbst ersetzen können). */
  async download(): Promise<void> {
    if (this.mode !== "self" || !this.pending || this.status === "downloading") return;
    this.status = "downloading";
    this.progress = null;
    try {
      await this.pending.download((fraction) => (this.progress = fraction));
      this.status = "ready";
    } catch {
      this.status = "failed";
    }
  }

  /**
   * Spielt das geladene Update ein und startet neu. Ungespeicherte Änderungen
   * werden vorher gespeichert; ohne Speichern gibt es keinen Neustart.
   */
  async installAndRestart(): Promise<void> {
    if (this.status !== "ready" || !this.pending) return;
    if (app.dirty) {
      if (!(await ask(i18n.t.update.saveFirst))) return;
      const error = await app.save();
      if (error) {
        await message(error);
        return;
      }
      // Abgebrochener Speichern-Dialog: lieber nicht neu starten
      if (app.dirty) return;
    }
    this.status = "installing";
    try {
      await this.pending.install();
      await desktop.relaunch();
    } catch {
      this.status = "failed";
    }
  }

  /** Nach einem Fehler: von vorn (neu fragen, dann laden). */
  async retry(): Promise<void> {
    this.status = "idle";
    await this.check();
    const found = (this.status as UpdateStatus) === "available";
    if (found && this.mode === "self") await this.download();
  }

  dismiss(): void {
    this.dismissed = true;
  }
}

export const updater = new UpdaterState();
