/**
 * Sprache der Oberfläche (Deutsch/Englisch). Beim ersten Start gilt die
 * Systemsprache, danach die gespeicherte Wahl. Die Sprache des Kernmoduls
 * (Datumsausgabe, Bezeichnungen, Berichte) wird mitgeführt.
 *
 * In Komponenten: `i18n.t.app.logout`, `i18n.t.common.persons(3)`.
 */
import { normalizeLocale, setLocale, type Locale } from "@stemmly/gedcom-core";
import { de, type Messages } from "./i18n/de";
import { en } from "./i18n/en";
import { storageKey } from "./storage";

const KEY = storageKey("locale");
const CATALOGS: Record<Locale, Messages> = { de, en };

function initialLocale(): Locale {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === "de" || stored === "en") return stored;
  } catch {
    // ohne Speicher: Systemsprache
  }
  return normalizeLocale(typeof navigator !== "undefined" ? navigator.language : undefined);
}

class I18n {
  locale = $state<Locale>(initialLocale());

  constructor() {
    this.apply();
  }

  /** Texte der aktuellen Sprache (reaktiv). */
  get t(): Messages {
    return CATALOGS[this.locale];
  }

  /** Datums-/Zahlenformat der Oberfläche, z. B. für `toLocaleString`. */
  get intl(): string {
    return this.locale === "de" ? "de-DE" : "en-GB";
  }

  set(locale: Locale) {
    if (locale === this.locale) return;
    this.locale = locale;
    this.apply();
    try {
      localStorage.setItem(KEY, locale);
    } catch {
      // nicht speicherbar — gilt dann nur für diese Sitzung
    }
  }

  private apply() {
    setLocale(this.locale);
    if (typeof document !== "undefined") document.documentElement.lang = this.locale;
  }
}

export const i18n = new I18n();
