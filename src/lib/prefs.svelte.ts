import { storageKey } from "./storage";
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
}

const DEFAULTS: Prefs = { highlightCallName: true, sortIgnorePrefix: true };

function load(): Prefs {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return { ...DEFAULTS, ...(raw ? (JSON.parse(raw) as Partial<Prefs>) : {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

class PrefsState {
  value = $state<Prefs>(load());

  set<K extends keyof Prefs>(key: K, v: Prefs[K]): void {
    this.value = { ...this.value, [key]: v };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.value));
    } catch {
      // Speicher voll oder gesperrt: gilt dann nur für diese Sitzung
    }
  }
}

export const prefs = new PrefsState();
