import { storageKey, store } from "./storage";
/**
 * Persönliche Anzeige-Einstellungen (pro Gerät/Browser, nicht pro Baum):
 * gelten für alle Bäume und auch für Leser, die keine Baum-Einstellungen
 * ändern dürfen.
 */

const KEY = storageKey("prefs");

export interface Prefs {
  /** Rufname (`_RUFNAME`) in Namen unterstreichen. */
  highlightCallName: boolean;
  /** Beim Sortieren nach Nachnamen Zusätze wie „von“, „van“ übergehen. */
  sortIgnorePrefix: boolean;
  /** Darstellung: wie das System, hell oder dunkel. */
  theme: Theme;
  /** Schriftgröße der Oberfläche. */
  fontSize: FontSize;
  /** Seitenleiste auf Symbole verkleinert. */
  sidebarCollapsed: boolean;
  /** Desktop-App: beim Start nach einer neuen Version fragen. */
  updateCheck: boolean;
  /** Ausgeblendete Ziele für „Im Internet suchen“ (Kennungen aus `SEARCH_TARGETS`). */
  hiddenSearchTargets: string[];
  /** Zeitleiste: Ereignisse der Angehörigen zeigen. */
  timelineRelatives: boolean;
  /** Zeitleiste: geschichtliche Ereignisse zeigen. */
  timelineHistory: boolean;
  /** Porträts in Stammbaum, Ahnentafel und Personenliste. */
  chartPortraits: boolean;
  /** KI-Unterstützung anzeigen (Plan 6; aus, bis der Nutzer sie einschaltet). */
  aiEnabled: boolean;
  /** Zugriff für KI-Programme über MCP (nur Desktop, solange Stemmly läuft). */
  mcpEnabled: boolean;
}

export type Theme = "system" | "light" | "dark";
export type FontSize = "small" | "normal" | "large" | "xlarge";
export const THEMES: Theme[] = ["system", "light", "dark"];
export const FONT_SIZES: FontSize[] = ["small", "normal", "large", "xlarge"];
const FONT_SCALE: Record<FontSize, number> = { small: 0.9, normal: 1, large: 1.125, xlarge: 1.25 };

const DEFAULTS: Prefs = {
  highlightCallName: true,
  sortIgnorePrefix: true,
  theme: "system",
  fontSize: "normal",
  sidebarCollapsed: false,
  updateCheck: true,
  hiddenSearchTargets: [],
  timelineRelatives: true,
  timelineHistory: false,
  chartPortraits: false,
  aiEnabled: false,
  mcpEnabled: false,
};

function load(): Prefs {
  try {
    const raw = store().getItem(KEY);
    return { ...DEFAULTS, ...(raw ? (JSON.parse(raw) as Partial<Prefs>) : {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

class PrefsState {
  value = $state<Prefs>(load());
  /** Systemeinstellung „dunkel“ (für die Wahl „wie das System“). */
  private systemDark = $state(false);

  constructor() {
    if (typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      this.systemDark = mq.matches;
      mq.addEventListener("change", (e) => {
        this.systemDark = e.matches;
        this.apply();
      });
    }
    this.apply();
  }

  /** Tatsächlich angezeigte Darstellung. */
  get dark(): boolean {
    return this.value.theme === "dark" || (this.value.theme === "system" && this.systemDark);
  }

  /** Überträgt Darstellung und Schriftgröße auf das Dokument (Tokens in app.css). */
  private apply(): void {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.dataset.theme = this.dark ? "dark" : "light";
    root.style.setProperty("--font-scale", String(FONT_SCALE[this.value.fontSize] ?? 1));
  }

  set<K extends keyof Prefs>(key: K, v: Prefs[K]): void {
    this.value = { ...this.value, [key]: v };
    this.apply();
    try {
      store().setItem(KEY, JSON.stringify(this.value));
    } catch {
      // Speicher voll oder gesperrt: gilt dann nur für diese Sitzung
    }
  }
}

export const prefs = new PrefsState();
