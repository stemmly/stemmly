/**
 * Anzeigesprache des Kernmoduls: Bezeichnungen, Datumsausgabe, Prüfhinweise
 * und Berichte gibt es auf Deutsch und Englisch. Die Oberfläche setzt die
 * Sprache mit `setLocale`; ohne Aufruf gilt Deutsch.
 *
 * Übersetzungen liegen als Tabellen je Sprache neben der Logik
 * (`EVENT_LABELS_DE` / `EVENT_LABELS_EN` …). Fehlt in einer Tabelle ein
 * Schlüssel, meldet die Typprüfung einen Fehler.
 */

export type Locale = "de" | "en";
export const LOCALES: readonly Locale[] = ["de", "en"];

let current: Locale = "de";

export function setLocale(locale: Locale): void {
  current = locale;
}

export function getLocale(): Locale {
  return current;
}

/** Eintrag der gewünschten (sonst der aktuellen) Sprache. */
export function localized<T>(byLocale: Record<Locale, T>, locale: Locale = current): T {
  return byLocale[locale];
}

/** Sprache aus einem Sprach-Tag wie „de-AT“ oder „en-US“; alles außer Deutsch → Englisch. */
export function normalizeLocale(tag: string | null | undefined): Locale {
  return tag?.toLowerCase().startsWith("de") ? "de" : "en";
}
