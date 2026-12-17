/** Sprachen und Adressen der Homepage: Deutsch unter `/`, Englisch unter `/en/`. */
import { de, type Messages } from "./de";
import { en } from "./en";

export type Locale = "de" | "en";
export const LOCALES: Locale[] = ["de", "en"];
export const DEFAULT_LOCALE: Locale = "de";

const CATALOGS: Record<Locale, Messages> = { de, en };
export const t = (locale: Locale): Messages => CATALOGS[locale];
export const otherLocale = (locale: Locale): Locale => (locale === "de" ? "en" : "de");

/** Seiten, die es in beiden Sprachen unter demselben Namen gibt ("" = Startseite). */
export const PAGES = ["", "features", "download", "help", "learn", "project", "support", "imprint", "privacy"] as const;
export type PageId = (typeof PAGES)[number] | "guide" | "article";

/** Adresse einer Seite in einer Sprache, immer mit Schrägstrich am Ende. */
export function href(locale: Locale, path = ""): string {
  const clean = path.replace(/^\/+|\/+$/g, "");
  const hash = clean.includes("#") ? clean.slice(clean.indexOf("#")) : "";
  const page = hash ? clean.slice(0, clean.indexOf("#")).replace(/\/+$/, "") : clean;
  return `/${locale === DEFAULT_LOCALE ? "" : `${locale}/`}${page ? `${page}/` : ""}${hash}`;
}

/** Adresse der Online-Demo in der Sprache der Seite. */
export const demoHref = (locale: Locale): string => `/demo/?lang=${locale}`;

/** Datum wie „13. Dezember 2026“ bzw. “13 December 2026”. */
export function formatDate(locale: Locale, iso: string): string {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}
