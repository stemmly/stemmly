/**
 * Strukturierte Angaben für Suchmaschinen (schema.org, JSON-LD) auf Start-
 * und Download-Seite: was Stemmly ist, wofür es läuft und was es kostet.
 * Nur Angaben, die auch auf der Seite stehen — keine Bewertungen, keine
 * Nutzerzahlen.
 */
import { site } from "../config/site";
import { href, t, type Locale } from "../i18n";
import type { Release } from "./release";

export function softwareApplication(locale: Locale, release: Release | null): Record<string, unknown> {
  const absolute = (path: string) => new URL(path, site.url).href;
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: t(locale).meta.siteName,
    description: t(locale).meta.description,
    url: absolute(href(locale)),
    image: absolute("/og.png"),
    applicationCategory: "LifestyleApplication",
    applicationSubCategory: locale === "de" ? "Ahnenforschung" : "Genealogy",
    operatingSystem: "Windows, macOS, Linux",
    inLanguage: ["de", "en"],
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    license: "https://www.apache.org/licenses/LICENSE-2.0",
    downloadUrl: absolute(href(locale, "download")),
    sameAs: [site.repo],
    // Version nur, wenn sie beim Bauen ermittelt wurde (siehe release.ts)
    ...(release ? { softwareVersion: release.version, releaseNotes: release.url } : {}),
  };
}

/** JSON für ein `<script type="application/ld+json">`: „<“ maskiert, damit nichts das Skript-Element beenden kann. */
export const jsonLd = (data: Record<string, unknown>): string => JSON.stringify(data).replace(/</g, "\\u003c");
