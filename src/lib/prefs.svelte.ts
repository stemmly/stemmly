import { storageKey, store } from "./storage";
import type { AiProviderId } from "./ai-providers";
import type { AiCustomTask, AiTask, CustomSearchTargetDef } from "@stemmly/gedcom-core";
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
  /** Desktop-App: vor Änderungen Kopien in `Stemmly-Backups/` anlegen (Plan 18). */
  autoBackup: boolean;
  /** Ausgeblendete Ziele für „Im Internet suchen“ (Kennungen aus `SEARCH_TARGETS`). */
  hiddenSearchTargets: string[];
  /** Zeitleiste: Ereignisse der Angehörigen zeigen. */
  timelineRelatives: boolean;
  /** Zeitleiste: geschichtliche Ereignisse zeigen. */
  timelineHistory: boolean;
  /** Porträts in Stammbaum, Ahnentafel und Personenliste. */
  chartPortraits: boolean;
  /** Ahnentafel: Ahnennummern nach Kekulé (ab der Hauptperson) auf den Karten. */
  chartAncestorNumbers: boolean;
  /** KI-Unterstützung anzeigen (Plan 6; aus, bis der Nutzer sie einschaltet). */
  aiEnabled: boolean;
  /** Zugriff für KI-Programme über MCP (nur Desktop, solange Stemmly läuft). */
  mcpEnabled: boolean;
  /** Anbieter für „KI direkt fragen“ (eigener Schlüssel, nur Desktop). */
  aiProvider: AiProviderId;
  /** Gewähltes Modell je Anbieter (leer: Vorgabe des Anbieters). */
  aiModels: Partial<Record<AiProviderId, string>>;

  // --- Experten-Einstellungen: wirken nur, solange `advancedSettings` an ist ---
  /** Bereich „Erweitert“ in den Einstellungen zeigen und seine Werte anwenden. */
  advancedSettings: boolean;
  /** Forschungsländer (ISO-Kürzel); leer = alle Suchziele. */
  researchCountries: string[];
  /** Suchziele, die trotz Länderwahl im Menü stehen sollen. */
  shownSearchTargets: string[];
  /** Eigene Suchziele mit Adressvorlage. */
  customSearchTargets: CustomSearchTargetDef[];
  /** Eigene Hinweise an die KI (bei allen drei Wegen). */
  aiInstructions: string;
  /** Eigene Texte für die eingebauten Aufgaben. */
  aiTaskTexts: Partial<Record<AiTask, string>>;
  /** Eigene Aufgaben im Dialog „Mit KI recherchieren“. */
  aiCustomTasks: AiCustomTask[];
  /** Denkaufwand bei Claude; „auto“ = je nach Aufgabe. */
  aiEffort: AiEffort;
  /** Höchstzahl der Internetsuchen beim Rechercheplan (Claude); 0 = keine. */
  aiWebSearches: number;
  /** Internetsuche auf die Seiten der Suchziele beschränken. */
  aiWebSearchRestrict: boolean;
  /** Warnung, wenn eine Anfrage voraussichtlich mehr kostet (US-Dollar); 0 = aus. */
  aiCostWarning: number;
  /** Abgeschaltete Werkzeuge für KI-Programme (MCP). */
  mcpDisabledTools: string[];
}

export type AiEffort = "auto" | "low" | "medium" | "high" | "xhigh";
export const AI_EFFORTS: AiEffort[] = ["auto", "low", "medium", "high", "xhigh"];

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
  autoBackup: true,
  hiddenSearchTargets: [],
  timelineRelatives: true,
  timelineHistory: false,
  chartPortraits: false,
  chartAncestorNumbers: false,
  aiEnabled: false,
  mcpEnabled: false,
  aiProvider: "anthropic",
  aiModels: {},
  advancedSettings: false,
  researchCountries: [],
  shownSearchTargets: [],
  customSearchTargets: [],
  aiInstructions: "",
  aiTaskTexts: {},
  aiCustomTasks: [],
  aiEffort: "auto",
  aiWebSearches: 5,
  aiWebSearchRestrict: false,
  aiCostWarning: 0,
  mcpDisabledTools: [],
};

/** Vorgaben (für „Zurücksetzen“ und den Vergleich „geändert“). */
export const PREF_DEFAULTS: Readonly<Prefs> = DEFAULTS;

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
