/**
 * Suchlinks zu Online-Archiven und Datenbanken (PLAN-ERWEITERUNGEN.md, 1):
 * aus den Angaben einer Person werden Adressen für eine vorausgefüllte Suche
 * gebaut. Stemmly ruft diese Adressen nie selbst ab; die Oberfläche öffnet
 * sie auf Klick im Browser.
 */

import { child, childValue, type GedcomNode } from "./parser";
import { nameOf, type GedcomModel } from "./model";
import { birthRange, deathRange, type DateRange } from "./lifedates";
import { localized } from "./i18n";

/** Jahr (bzw. Jahresspanne) eines Lebensereignisses. */
export interface SearchYear {
  /** Mitte der Spanne, auf ein Jahr gerundet. */
  year: number;
  from: number;
  to: number;
}

/** Suchangaben einer Person. Leere Angaben fehlen. */
export interface PersonSearchQuery {
  /** Alle Vornamen, z. B. „Karl Friedrich“. */
  given?: string;
  /** Rufname, sonst erster Vorname. */
  firstGiven?: string;
  /** Nachname ohne Namenszusatz („von“). */
  surname?: string;
  birth?: SearchYear;
  death?: SearchYear;
  /** Geburts- bzw. Taufort (vollständige Angabe). */
  birthPlace?: string;
  /** Sterbe- bzw. Bestattungsort. */
  deathPlace?: string;
  /** Ort für ortsbezogene Suchen (Kirchenbücher): Geburt, Taufe, Heirat, Tod, Bestattung, Wohnort. */
  place?: string;
}

/** Platzhalter für unbekannte Namen, die keine sinnvolle Suche ergeben. */
const UNKNOWN_NAME = /^(?:\?+|n\.?\s?n\.?|unbekannt|unknown|_+|-+)$/i;

function cleanName(s: string | undefined): string | undefined {
  const t = s?.replace(/\s+/g, " ").trim();
  return t && !UNKNOWN_NAME.test(t) ? t : undefined;
}

function searchYear(r: DateRange | undefined): SearchYear | undefined {
  if (!r || !Number.isFinite(r.min) || !Number.isFinite(r.max)) return undefined;
  const from = Math.floor(r.min);
  // `max` ist das Ende der Spanne (exklusiv): 1880 genau → [1880, 1881)
  const to = Math.max(from, Math.ceil(r.max) - 1);
  return { year: Math.floor((r.min + r.max) / 2), from, to };
}

/** Erster Ort unter den genannten Ereignissen. */
function firstPlace(indi: GedcomNode, tags: string[]): string | undefined {
  for (const tag of tags) {
    const ev = child(indi, tag);
    const p = ev ? childValue(ev, "PLAC")?.trim() : undefined;
    if (p) return p;
  }
  return undefined;
}

/** Suchangaben einer Person; Jahresspannen wie bei der Plausibilität (ungefähr = ±2 Jahre). */
export function personSearchQuery(model: GedcomModel, indi: GedcomNode): PersonSearchQuery {
  const name = nameOf(indi);
  const q: PersonSearchQuery = {};
  const given = cleanName(name.given);
  if (given) {
    q.given = given;
    q.firstGiven = cleanName(name.callName) ?? given.split(" ")[0];
  }
  const surname = cleanName(name.surname);
  if (surname) q.surname = surname;
  const birth = searchYear(birthRange(indi, 2));
  if (birth) q.birth = birth;
  const death = searchYear(deathRange(indi, 2));
  if (death) q.death = death;
  const birthPlace = firstPlace(indi, ["BIRT", "CHR", "BAPM"]);
  if (birthPlace) q.birthPlace = birthPlace;
  const deathPlace = firstPlace(indi, ["DEAT", "BURI", "CREM"]);
  if (deathPlace) q.deathPlace = deathPlace;
  const marriagePlace = model
    .familiesAsSpouse(indi)
    .map((fam) => firstPlace(fam, ["MARR"]))
    .find(Boolean);
  const place = birthPlace ?? marriagePlace ?? deathPlace ?? firstPlace(indi, ["RESI", "CENS", "OCCU"]);
  if (place) q.place = place;
  return q;
}

/** Ortsname ohne übergeordnete Teile: „Lauterbach, Vogelsbergkreis, Hessen“ → „Lauterbach“. */
export function placeLocality(place: string): string {
  return place.split(",").map((s) => s.trim()).find(Boolean) ?? "";
}

/**
 * Ortsname für Suchmasken: nur der erste Teil, ohne Klammerzusatz.
 * „Lauterbach (Hessen), Vogelsbergkreis“ → „Lauterbach“ — Zusätze wie
 * „(Hessen)“ lassen die Treffer bei GEDBAS und GOV fast ganz verschwinden.
 */
export function searchPlaceName(place: string | undefined): string | undefined {
  if (!place) return undefined;
  const s = placeLocality(place).replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return s || undefined;
}

/** Ein Ziel für „Im Internet suchen“. */
export interface SearchTarget {
  /** Feste Kennung (Einstellungen, Tests). */
  id: string;
  /** Name des Angebots, wie er im Menü steht (in der aktuellen Sprache). */
  readonly name: string;
  /** Rechner, an den die Suche geht (Freigabe in der Desktop-App). */
  host: string;
  /** Suche nach der Person oder nach Kirchenbüchern/Orten. */
  kind: "person" | "place";
  /** Schwerpunkt: deutschsprachiger Raum oder weltweit (Reihenfolge im Menü). */
  region: "de" | "intl";
  /**
   * Länder, deren Quellen das Angebot abdeckt (ISO-3166-Kürzel), `*` für
   * weltweit. Mit gewählten Forschungsländern zeigt das Menü nur passende Ziele.
   */
  countries: string[];
  /** Vom Nutzer angelegt (Experten-Einstellungen). */
  custom?: boolean;
  /** Adresse der vorausgefüllten Suche; undefined, wenn Angaben fehlen. */
  url(q: PersonSearchQuery): string | undefined;
}

/** Abfrage-Teil einer Adresse; `undefined` entfällt, leere Zeichenketten bleiben stehen. */
function query(params: Record<string, string | number | undefined>, encode: (s: string) => string = encodeURIComponent): string {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encode(k)}=${encode(String(v))}`)
    .join("&");
}

/**
 * Latin-1-Kodierung für das Grabstein-Projekt (ü = %FC). Zeichen außerhalb
 * von Latin-1 lassen sich so nicht ausdrücken → undefined.
 */
function latin1(s: string): string | undefined {
  let out = "";
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (code > 0xff) return undefined;
    out += /[A-Za-z0-9\-_.~]/.test(ch) ? ch : `%${code.toString(16).toUpperCase().padStart(2, "0")}`;
  }
  return out;
}

/** Jahre für eine Ortssuche: Geburt, sonst Tod (Kirchenbücher dieser Zeit). */
function placeYears(q: PersonSearchQuery): { from: number; to: number } | undefined {
  const y = q.birth ?? q.death;
  return y ? { from: y.from, to: y.to } : undefined;
}

/** Konnte die Person im Ersten Weltkrieg gedient haben (oder ist das unbekannt)? */
function maybeWw1(q: PersonSearchQuery): boolean {
  if (q.birth && (q.birth.to < 1850 || q.birth.from > 1905)) return false;
  if (q.death && q.death.to < 1914) return false;
  return true;
}

/**
 * Alle Ziele. Adressformate geprüft am 15.12.2026 (Formulare und
 * Ergebnisseiten); Ancestry ließ sich nicht abrufen, das Format stammt aus
 * öffentlich verlinkten Suchadressen.
 */
export const SEARCH_TARGETS: SearchTarget[] = [
  {
    id: "familysearch",
    name: "FamilySearch",
    host: "www.familysearch.org",
    kind: "person",
    region: "intl",
    countries: ["*"],
    url: (q) =>
      q.surname
        ? `https://www.familysearch.org/search/record/results?${query({
            "q.givenName": q.given,
            "q.surname": q.surname,
            "q.birthLikeDate.from": q.birth?.from,
            "q.birthLikeDate.to": q.birth?.to,
            "q.birthLikePlace": q.birthPlace,
            "q.deathLikeDate.from": q.death?.from,
            "q.deathLikeDate.to": q.death?.to,
            "q.deathLikePlace": q.deathPlace,
          })}`
        : undefined,
  },
  {
    id: "ancestry",
    name: "Ancestry",
    host: "www.ancestry.com",
    kind: "person",
    region: "intl",
    countries: ["*"],
    url: (q) => {
      if (!q.surname) return undefined;
      const lifeEvent = (y?: SearchYear, place?: string) =>
        y || place ? [y?.year ?? "", place?.replace(/\s*,\s*/g, "-") ?? ""].join("_").replace(/_$/, "") : undefined;
      return `https://www.ancestry.com/search/?${query({
        name: `${q.given ?? ""}_${q.surname}`,
        birth: lifeEvent(q.birth, q.birthPlace),
        death: lifeEvent(q.death, q.deathPlace),
      })}`;
    },
  },
  {
    id: "findagrave",
    name: "Find a Grave",
    host: "www.findagrave.com",
    kind: "person",
    region: "intl",
    countries: ["*"],
    url: (q) => {
      if (!q.surname) return undefined;
      // ± Jahre: erlaubt sind 1, 3, 5, 10, 25
      const spread = (y: SearchYear) => [1, 3, 5, 10, 25].find((n) => n >= Math.max(y.year - y.from, y.to - y.year)) ?? 25;
      const year = (y?: SearchYear) =>
        y ? { year: y.year, filter: y.from === y.to ? "exact" : String(spread(y)) } : undefined;
      const b = year(q.birth);
      const d = year(q.death);
      return `https://www.findagrave.com/memorial/search?${query({
        firstname: q.firstGiven,
        lastname: q.surname,
        birthyear: b?.year,
        birthyearfilter: b?.filter,
        deathyear: d?.year,
        deathyearfilter: d?.filter,
      })}`;
    },
  },
  {
    id: "gedbas",
    name: "GEDBAS",
    host: "gedbas.genealogy.net",
    kind: "person",
    region: "de",
    countries: ["DE", "AT", "CH"],
    url: (q) =>
      q.surname
        ? `https://gedbas.genealogy.net/search/simple?${query({
            lastname: q.surname,
            firstname: q.firstGiven,
            placename: searchPlaceName(q.place),
          })}`
        : undefined,
  },
  {
    id: "ofb",
    get name() {
      return localized({ de: "Online-Ortsfamilienbücher", en: "Online local family books (OFB)" });
    },
    host: "meta.genealogy.net",
    kind: "person",
    region: "de",
    countries: ["DE"],
    // Metasuche von genealogy.net, beschränkt auf die Online-OFBs (partner3)
    url: (q) =>
      q.surname
        ? `https://meta.genealogy.net/search?${query({ lastname: q.surname, placename: searchPlaceName(q.place), partner3: "on" })}`
        : undefined,
  },
  {
    id: "grabsteine",
    get name() {
      return localized({ de: "Grabsteine (genealogy.net)", en: "Gravestones (genealogy.net)" });
    },
    host: "grabsteine.genealogy.net",
    kind: "person",
    region: "de",
    countries: ["DE"],
    url: (q) => {
      if (!q.surname) return undefined;
      const nachname = latin1(q.surname);
      const vorname = q.firstGiven ? latin1(q.firstGiven) : undefined;
      if (nachname === undefined) return undefined;
      return `https://grabsteine.genealogy.net/indilist.php?${query({ nachname, vorname, lang: "de" }, (s) => s)}`;
    },
  },
  {
    id: "verlustlisten",
    get name() {
      return localized({ de: "Verlustlisten 1. Weltkrieg", en: "German WWI casualty lists" });
    },
    host: "des.genealogy.net",
    kind: "person",
    region: "de",
    countries: ["DE"],
    // Alle vier Felder müssen vorhanden sein, auch leer — sonst zeigt die Seite nichts.
    url: (q) =>
      q.surname && maybeWw1(q)
        ? `https://des.genealogy.net/eingabe-verlustlisten/search?${query({
            lastname: q.surname,
            firstname: q.firstGiven ?? "",
            value01: searchPlaceName(q.birthPlace) ?? "",
            search: "Suchen",
          })}`
        : undefined,
  },
  {
    id: "matricula",
    name: "Matricula",
    host: "data.matricula-online.eu",
    kind: "place",
    region: "de",
    countries: ["AT", "DE", "PL", "SI", "LU"],
    url: (q) => {
      const place = searchPlaceName(q.place);
      if (!place) return undefined;
      const y = placeYears(q);
      return `https://data.matricula-online.eu/de/suchen/?${query({
        place,
        date_filter: y ? "on" : undefined,
        date_range: y ? `${y.from},${y.to}` : undefined,
      })}`;
    },
  },
  {
    id: "archion",
    name: "Archion",
    host: "www.archion.de",
    kind: "place",
    region: "de",
    countries: ["DE"],
    url: (q) => {
      const place = searchPlaceName(q.place);
      if (!place) return undefined;
      const y = placeYears(q);
      return `https://www.archion.de/de/suche?${query({ location_name: place, from: y?.from, to: y?.to })}`;
    },
  },
  {
    id: "gov",
    get name() {
      return localized({ de: "GOV – Geschichtliches Ortsverzeichnis", en: "GOV – historical gazetteer" });
    },
    host: "gov.genealogy.net",
    kind: "place",
    region: "de",
    countries: ["DE", "AT", "CH", "PL", "CZ"],
    url: (q) => {
      const place = searchPlaceName(q.place);
      return place ? `https://gov.genealogy.net/search/name?${query({ name: place })}` : undefined;
    },
  },
];

/** Länder zur Auswahl als Forschungsländer (ISO-3166-Kürzel; Namen über `Intl.DisplayNames`). */
export const RESEARCH_COUNTRIES = [
  "DE", "AT", "CH", "LU", "LI", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "RU", "UA", "NL", "BE", "FR", "IT",
  "DK", "SE", "NO", "FI", "GB", "IE", "US", "CA", "AU", "BR", "AR",
];

/** Länder, die ohne eigene Wahl vorn stehen (nach Sprache der Oberfläche). */
function defaultCountries(locale: string): string[] {
  return locale === "de" ? ["DE", "AT", "CH"] : [];
}

export interface SearchTargetOptions {
  /** Ausgeblendete Ziele (eigene Wahl). */
  hidden?: Iterable<string>;
  /** Eingeblendete Ziele, auch wenn sie nicht zu den Forschungsländern passen. */
  shown?: Iterable<string>;
  /** Forschungsländer; leer = alle Ziele zeigen, Reihenfolge nach Sprache. */
  countries?: string[];
  /** Eigene Suchziele (hinten angehängt, siehe `customSearchTarget`). */
  custom?: SearchTarget[];
}

/** Passt das Ziel zu den Ländern (weltweite Ziele passen immer)? */
function matchesCountries(t: SearchTarget, countries: string[]): boolean {
  return t.countries.includes("*") || t.countries.some((c) => countries.includes(c));
}

/** Ist das Ziel zu sehen? Eigene Wahl vor Forschungsländern; ohne Länderwahl alle. */
export function searchTargetVisible(t: SearchTarget, o: SearchTargetOptions = {}): boolean {
  if (new Set(o.hidden ?? []).has(t.id)) return false;
  if (new Set(o.shown ?? []).has(t.id) || t.custom) return true;
  return !o.countries?.length || matchesCountries(t, o.countries);
}

/**
 * Ziele in der Reihenfolge fürs Menü: erst Personen-, dann Ortssuchen; die
 * Angebote der Forschungsländer (ohne Wahl: bei Deutsch die
 * deutschsprachigen) vor den weltweiten, eigene Ziele zuletzt. Mit
 * `all: true` auch die ausgeblendeten (für die Einstellungen).
 */
export function orderedSearchTargets(locale: string, hidden: Iterable<string> = [], o: Omit<SearchTargetOptions, "hidden"> & { all?: boolean } = {}): SearchTarget[] {
  const opts: SearchTargetOptions = { ...o, hidden: [...hidden] };
  const front = o.countries?.length ? o.countries : defaultCountries(locale);
  const rank = (t: SearchTarget) =>
    t.custom ? 3 : front.length ? (t.countries.some((c) => front.includes(c)) ? 0 : t.countries.includes("*") ? 1 : 2) : t.region === "intl" ? 0 : 1;
  return [...SEARCH_TARGETS, ...(o.custom ?? [])]
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => o.all || searchTargetVisible(t, opts))
    .sort((a, b) => Number(a.t.kind === "place") - Number(b.t.kind === "place") || rank(a.t) - rank(b.t) || a.i - b.i)
    .map(({ t }) => t);
}

// --- Eigene Suchziele (Experten-Einstellungen) --------------------------------

/** Ein eigenes Suchziel, wie es in den Einstellungen gespeichert wird. */
export interface CustomSearchTargetDef {
  /** Feste Kennung (ohne Präfix). */
  id: string;
  name: string;
  /** Adressvorlage mit Platzhaltern wie `{surname}`, z. B. `https://example.org/suche?name={surname}`. */
  url: string;
  kind: "person" | "place";
}

/** Platzhalter für Adressvorlagen und ihr Wert aus den Suchangaben. */
export const SEARCH_PLACEHOLDERS: Record<string, (q: PersonSearchQuery) => string | number | undefined> = {
  given: (q) => q.given,
  firstGiven: (q) => q.firstGiven,
  surname: (q) => q.surname,
  birthYear: (q) => q.birth?.year,
  birthFrom: (q) => q.birth?.from,
  birthTo: (q) => q.birth?.to,
  deathYear: (q) => q.death?.year,
  deathFrom: (q) => q.death?.from,
  deathTo: (q) => q.death?.to,
  birthPlace: (q) => q.birthPlace,
  deathPlace: (q) => q.deathPlace,
  place: (q) => q.place,
  /** Nur der Ortsname (erster Teil der Ortsangabe, ohne Zusätze in Klammern). */
  placeName: (q) => searchPlaceName(q.place),
};

const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

export type SearchTemplateError = "notHttps" | "invalid" | "unknownPlaceholder" | "noPlaceholder" | "placeholderInHost";

/** Prüft eine Adressvorlage; `null` = in Ordnung. */
export function searchTemplateError(template: string): SearchTemplateError | null {
  const t = template.trim();
  if (!/^https:\/\//i.test(t)) return "notHttps";
  const names = [...t.matchAll(PLACEHOLDER)].map((m) => m[1]);
  if (names.some((n) => !(n in SEARCH_PLACEHOLDERS))) return "unknownPlaceholder";
  if (!names.length) return "noPlaceholder";
  let u: URL;
  try {
    u = new URL(t.replace(PLACEHOLDER, "x"));
  } catch {
    return "invalid";
  }
  // Der Rechner muss fest sein, sonst ließe sich die Adresse aus den Daten umlenken
  const hostPart = t.slice(8).split(/[/?#]/)[0];
  if (/\{[A-Za-z]+\}/.test(hostPart)) return "placeholderInHost";
  return u.hostname ? null : "invalid";
}

/** Rechner einer Adressvorlage (für Anzeige und Freigabe). */
export function searchTemplateHost(template: string): string {
  try {
    return new URL(template.trim().replace(PLACEHOLDER, "x")).host;
  } catch {
    return "";
  }
}

/**
 * Füllt eine Adressvorlage. Werte werden kodiert; fehlt ein Wert, bleibt die
 * Stelle leer. `undefined`, wenn die Vorlage ungültig ist oder keiner der
 * benutzten Platzhalter einen Wert hat.
 */
export function expandSearchTemplate(template: string, q: PersonSearchQuery): string | undefined {
  if (searchTemplateError(template)) return undefined;
  let any = false;
  const url = template.trim().replace(PLACEHOLDER, (_, name: string) => {
    const v = SEARCH_PLACEHOLDERS[name](q);
    if (v === undefined || v === "") return "";
    any = true;
    return encodeURIComponent(String(v));
  });
  return any ? url : undefined;
}

/** Suchziel aus einer eigenen Definition (Kennung mit Präfix `custom:`). */
export function customSearchTarget(def: CustomSearchTargetDef): SearchTarget {
  return {
    id: `custom:${def.id}`,
    name: def.name.trim() || searchTemplateHost(def.url),
    host: searchTemplateHost(def.url),
    kind: def.kind,
    region: "intl",
    countries: ["*"],
    custom: true,
    url: (q) => expandSearchTemplate(def.url, q),
  };
}
