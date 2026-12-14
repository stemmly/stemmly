/**
 * Angaben zur Seite, die nur der Betreiber machen kann: Anbieterkennzeichnung
 * (Impressum, § 5 DDG), Wege zum Unterstützen und der Stand der
 * Code-Signierung.
 *
 * Solange Pflichtangaben fehlen, zeigt die Seite einen deutlichen Hinweis; der
 * Build für die Veröffentlichung (`STEMMLY_SITE_STRICT=1`) bricht ab.
 */
const defaults = {
  url: "https://stemmly.app",
  repo: "https://github.com/stemmly/stemmly",

  /** Anbieter der Seite und Verantwortlicher im Sinne der DSGVO. */
  legal: {
    name: "Nico Hilgert",
    /** Straße und Hausnummer (ladungsfähige Anschrift, kein Postfach). */
    street: "Alte Turnhalle 5",
    postalCode: "27299",
    city: "Langwedel",
    country: { de: "Deutschland", en: "Germany" },
    /** E-Mail-Adresse für Anfragen. */
    email: "info@stemmly.app",
    /** Zweiter schneller Kontaktweg neben der E-Mail (z. B. Telefon); darf leer bleiben, wenn das Postfach verlässlich beantwortet wird. */
    phone: "",
  },

  /**
   * Adressen der Profile zum Unterstützen. Leer = wird nicht angeboten.
   * Gezeigt werden sie erst, wenn es eine Version zum Herunterladen gibt.
   */
  support: {
    githubSponsors: "",
    liberapay: "",
    kofi: "",
  },

  /**
   * Wo die Seite liegt (Datenschutzerklärung). `logDays` muss zur
   * Protokollrotation im Webhosting passen: Plesk → stemmly.app → Protokolle
   * → Protokollrotation, täglich, höchstens `logDays - 1` alte Dateien.
   * Webstatistiken (Webalizer/AWStats) sind dort abgeschaltet.
   */
  hosting: {
    provider: { name: "netcup GmbH", address: "Emmy-Noether-Straße 10, 76131 Karlsruhe" },
    location: { de: "Nürnberg", en: "Nuremberg, Germany" },
    logDays: 7,
  },

  /** Windows-Signatur über die SignPath Foundation eingerichtet? (Dann erscheint deren Pflichtangabe.) */
  signpath: false,
};

type Site = typeof defaults;

/**
 * Nur für Tests (scripts/smoke-website.mjs): `STEMMLY_SITE_TEST_CONFIG` ist
 * JSON, das einzelne Angaben überschreibt — so lässt sich die Seite mit
 * vollständigem Impressum und freigeschaltetem „Unterstützen“ prüfen, ohne
 * dass erfundene Angaben in dieser Datei stehen.
 */
function withTestConfig(base: Site): Site {
  const raw = process.env.STEMMLY_SITE_TEST_CONFIG;
  if (!raw) return base;
  const over = JSON.parse(raw) as Partial<{ legal: Partial<Site["legal"]>; support: Partial<Site["support"]>; signpath: boolean }>;
  return {
    ...base,
    legal: { ...base.legal, ...over.legal },
    support: { ...base.support, ...over.support },
    signpath: over.signpath ?? base.signpath,
  };
}

export const site: Site = withTestConfig(defaults);

export type SupportPlatform = keyof Site["support"];

/** Fehlende Pflichtangaben (leer = die Seite darf veröffentlicht werden). */
export function legalProblems(legal: { street: string; postalCode: string; city: string; email: string } = site.legal): string[] {
  const missing: string[] = [];
  if (!legal.street.trim()) missing.push("legal.street (Straße und Hausnummer)");
  if (!legal.postalCode.trim()) missing.push("legal.postalCode (Postleitzahl)");
  if (!legal.city.trim()) missing.push("legal.city (Ort)");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(legal.email.trim())) missing.push("legal.email (E-Mail-Adresse)");
  return missing;
}

/** Build für die Veröffentlichung: bricht bei fehlenden Angaben ab und ruft die neueste Version ab. */
export const STRICT = process.env.STEMMLY_SITE_STRICT === "1";
