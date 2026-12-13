/**
 * Offline-Geokodierung von Ortsangaben gegen ein Ortsverzeichnis (GeoNames,
 * siehe scripts/build-gazetteer.mjs). Keine Netzwerkzugriffe.
 *
 * Ablauf: Ortsangabe in Bestandteile zerlegen, Land/Bundesland erkennen,
 * Kandidaten über den Namen suchen und bewerten (Kreis/Gemeinde/Bundesland
 * passen, Einwohnerzahl). Mehrdeutige Fälle entscheidet die Nähe zum
 * Schwerpunkt der sicher erkannten Orte (Familien leben meist regional).
 */

import { localized } from "./i18n";
import { normalizePlaceText, type LatLon } from "./places";
import { modernNamesFor } from "./place-names";

/** Eine Zeile des Ortsverzeichnisses (Eingabeformat für `packGazetteer`). */
export interface GazetteerRow {
  name: string;
  lat: number;
  lon: number;
  country: string;
  state?: string;
  district?: string;
  municipality?: string;
  population: number;
  alternates?: string[];
}

/**
 * Gepacktes Ortsverzeichnis (spaltenweise, schnell zu laden): Namen und
 * vorab normalisierte Suchschlüssel als \n-getrennte Texte, Zahlen als
 * Arrays (Koordinaten × 1000), Verwaltungsnamen als Stringtabelle.
 */
export interface Gazetteer {
  v: 2;
  attribution?: string;
  admin: string[];
  countries: string[];
  names: string;
  /** Suchschlüssel je Eintrag; weitere Schlüssel (Alternativnamen) in `extraKeys`. */
  keys: string;
  lat: number[];
  lon: number[];
  country: number[];
  state: number[];
  district: number[];
  municipality: number[];
  population: number[];
  /** Zusätzliche Suchschlüssel: [Eintragsindex, Schlüssel]. */
  extraKeys: [number, string][];
}

/** Packt Zeilen in das Ladeformat (genutzt vom Build-Skript und in Tests). */
export function packGazetteer(rows: GazetteerRow[], attribution?: string): Gazetteer {
  const admin: string[] = [];
  const adminIdx = new Map<string, number>();
  const ref = (n?: string) => {
    if (!n) return -1;
    if (!adminIdx.has(n)) {
      adminIdx.set(n, admin.length);
      admin.push(n);
    }
    return adminIdx.get(n)!;
  };
  const countries: string[] = [];
  const g: Gazetteer = {
    v: 2, attribution, admin, countries, names: "", keys: "", lat: [], lon: [], country: [], state: [],
    district: [], municipality: [], population: [], extraKeys: [],
  };
  const names: string[] = [];
  const keys: string[] = [];
  rows.forEach((r, i) => {
    names.push(r.name);
    const key = normalizePlaceText(r.name);
    keys.push(key);
    g.lat.push(Math.round(r.lat * 1000));
    g.lon.push(Math.round(r.lon * 1000));
    let c = countries.indexOf(r.country);
    if (c < 0) c = countries.push(r.country) - 1;
    g.country.push(c);
    g.state.push(ref(r.state));
    g.district.push(ref(r.district));
    g.municipality.push(ref(r.municipality));
    g.population.push(r.population);
    const extra = new Set((r.alternates ?? []).map(normalizePlaceText).filter((k) => k && k !== key));
    for (const k of extra) g.extraKeys.push([i, k]);
  });
  g.names = names.join("\n");
  g.keys = keys.join("\n");
  return g;
}

export interface GeoEntry {
  name: string;
  lat: number;
  lon: number;
  country: string;
  state?: string;
  district?: string;
  municipality?: string;
  population: number;
}

export interface GeocodeResult extends LatLon {
  country: string;
  /** „Westerholt (Herten, Kreis Recklinghausen, Nordrhein-Westfalen)". */
  label: string;
  confidence: "sicher" | "geschätzt";
  /** Anzahl weiterer passender Orte gleichen Namens. */
  alternatives: number;
  /**
   * Hinweis, wenn Kreis/Gemeinde der Angabe nicht zum Ortsverzeichnis passen
   * (Gebietsreform?) oder ein historischer Name umgesetzt wurde.
   */
  note?: string;
}

export interface GazetteerIndex {
  /** Einträge zu einem normalisierten Namen. */
  lookup(key: string): GeoEntry[];
  /** Anzahl verschiedener Suchschlüssel. */
  size: number;
}

const DISTRICT_PREFIX = /^(landkreis|kreis|stadtkreis|kreisfreie stadt|stadt|regionalverband|stadteregion|stadtregion)\s+/;

/**
 * Suchindex: Schlüssel → Eintragsnummern. Die Einträge selbst werden erst bei
 * Treffern erzeugt (schneller Start bei >100 000 Orten).
 */
export function buildIndex(g: Gazetteer): GazetteerIndex {
  if (g.v !== 2) throw new Error(localized({ de: "Unbekanntes Format des Ortsverzeichnisses", en: "Unknown gazetteer format" }));
  const names = g.names.split("\n");
  const keys = g.keys.split("\n");
  const ids = new Map<string, number[]>();
  const add = (k: string, i: number) => {
    const list = ids.get(k);
    if (!list) ids.set(k, [i]);
    else if (list[list.length - 1] !== i) list.push(i);
  };
  keys.forEach((k, i) => add(k, i));
  for (const [i, k] of g.extraKeys) add(k, i);
  const cache = new Map<number, GeoEntry>();
  const entry = (i: number): GeoEntry => {
    let e = cache.get(i);
    if (!e) {
      e = {
        name: names[i],
        lat: g.lat[i] / 1000,
        lon: g.lon[i] / 1000,
        country: g.countries[g.country[i]],
        state: g.state[i] >= 0 ? g.admin[g.state[i]] : undefined,
        district: g.district[i] >= 0 ? g.admin[g.district[i]] : undefined,
        municipality: g.municipality[i] >= 0 ? g.admin[g.municipality[i]] : undefined,
        population: g.population[i],
      };
      cache.set(i, e);
    }
    return e;
  };
  return {
    lookup: (key: string) => (ids.get(key) ?? []).map(entry),
    size: ids.size,
  };
}

/** Erkennungsmerkmale für Länder (normalisiert → ISO-Codes). */
const COUNTRY_HINTS: Record<string, string[]> = {
  deutschland: ["DE"], germany: ["DE"], brd: ["DE"], ddr: ["DE"], "deutsches reich": ["DE", "PL", "RU", "LT", "FR", "DK"],
  preussen: ["DE", "PL", "RU", "LT"], prussia: ["DE", "PL", "RU", "LT"], ostpreussen: ["PL", "RU", "LT"], "east prussia": ["PL", "RU", "LT"],
  westpreussen: ["PL"], pommern: ["DE", "PL"], schlesien: ["PL", "CZ", "DE"], silesia: ["PL", "CZ", "DE"], slask: ["PL"],
  posen: ["PL"], polen: ["PL"], poland: ["PL"], bohmen: ["CZ"], mahren: ["CZ"], tschechien: ["CZ"], sudetenland: ["CZ"],
  niederlande: ["NL"], netherlands: ["NL"], holland: ["NL"], belgien: ["BE"], belgium: ["BE"], luxemburg: ["LU"],
  frankreich: ["FR"], france: ["FR"], elsass: ["FR"], lothringen: ["FR"], schweiz: ["CH"], switzerland: ["CH"],
  osterreich: ["AT"], austria: ["AT"], danemark: ["DK"], denmark: ["DK"], litauen: ["LT"], russland: ["RU"],
  usa: ["US"], "united states": ["US"], "united states of america": ["US"], "vereinigte staaten von amerika": ["US"],
  "vereinigte staaten": ["US"], amerika: ["US"],
};

/** Bundesländer/Regionen (normalisiert → Name wie im Verzeichnis). */
const STATE_HINTS: Record<string, string> = {
  "nordrhein-westfalen": "Nordrhein-Westfalen", nrw: "Nordrhein-Westfalen", "north rhine-westphalia": "Nordrhein-Westfalen",
  westfalen: "Nordrhein-Westfalen", westphalia: "Nordrhein-Westfalen", rheinland: "Nordrhein-Westfalen",
  hessen: "Hessen", hesse: "Hessen", "hesse-darmstadt": "Hessen", "hessen-darmstadt": "Hessen", starkenburg: "Hessen",
  niedersachsen: "Niedersachsen", "lower saxony": "Niedersachsen",
  bayern: "Bayern", bavaria: "Bayern", "baden-wurttemberg": "Baden-Württemberg", baden: "Baden-Württemberg", wurttemberg: "Baden-Württemberg",
  "rheinland-pfalz": "Rheinland-Pfalz", "rhineland-palatinate": "Rheinland-Pfalz", saarland: "Saarland",
  "schleswig-holstein": "Schleswig-Holstein", brandenburg: "Brandenburg", "mecklenburg-vorpommern": "Mecklenburg-Vorpommern",
  mecklenburg: "Mecklenburg-Vorpommern", sachsen: "Sachsen", saxony: "Sachsen", "sachsen-anhalt": "Sachsen-Anhalt",
  thuringen: "Thüringen", thuringia: "Thüringen", berlin: "Berlin", hamburg: "Hamburg", bremen: "Bremen",
  // US-Bundesstaaten werden unten ergänzt
};

const US_STATES = new Set([
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida",
  "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine",
  "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska",
  "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio",
  "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas",
  "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
]);
for (const st of US_STATES) STATE_HINTS[normalizePlaceText(st)] = st;

/**
 * Gebräuchliche Namen, die im Ortsverzeichnis anders heißen
 * (normalisiert → Suchschlüssel): GeoNames führt New York als „New York City“.
 */
const CITY_ALIASES: Record<string, string> = {
  "new york": "new york city",
  nyc: "new york city",
};

/** Wörter, die keine Orte sind (Konfession, Friedhof, Kirche …). */
const NOISE = /^(evangelisch|katholisch|ev\.?|kath\.?|rk|r\.k\.|friedhof.*|kirche.*|st\.? .*|sankt .*|pfarrei.*|cemetery.*|.* cemetery|church.*|unbekannt|unknown)$/;

export interface ParsedPlace {
  /** Kandidaten für den Ortsnamen, wichtigster zuerst. */
  names: string[];
  /** Alle (normalisierten) Bestandteile für Kreis/Gemeinde-Abgleich. */
  parts: string[];
  countries?: string[];
  state?: string;
  /** Normalisierter Bestandteil → Originalschreibweise (für Hinweise). */
  raw: Record<string, string>;
  /** Heutiger Name → historischer Bestandteil (Breslau → wroclaw). */
  modern: Record<string, string>;
}

export function parsePlace(text: string): ParsedPlace {
  const raw = text
    .split(/[,;/]|\s+-\s+/)
    .map((p) => p.replace(/^\d{4,5}\s+/, "").replace(/[?()]/g, "").trim())
    .filter(Boolean);
  const parts = raw.map(normalizePlaceText).map((p) => p.replace(DISTRICT_PREFIX, ""));
  const rawOf: Record<string, string> = {};
  parts.forEach((p, i) => (rawOf[p] = raw[i]));
  const modern: Record<string, string> = {};
  let countries: string[] | undefined;
  let state: string | undefined;
  const names: string[] = [];
  /** Regionsangaben, die zugleich Ortsnamen sein können (Hamburg, Brandenburg, Oldenburg …). */
  const late: string[] = [];
  const hint = (p: string): boolean => {
    if (COUNTRY_HINTS[p]) {
      const next = countries ? countries.filter((c) => COUNTRY_HINTS[p].includes(c)) : [...COUNTRY_HINTS[p]];
      countries = next.length ? next : [...COUNTRY_HINTS[p]];
      return true;
    }
    if (STATE_HINTS[p]) {
      state ??= STATE_HINTS[p];
      late.push(p);
      return true;
    }
    return false;
  };
  for (const p of parts) {
    if (hint(p) || NOISE.test(p)) continue;
    names.push(p);
  }
  // Zusammengesetzte Angaben („herten-westerholt", „sassenberg füchtorf", „bristol amerika")
  // auch einzeln probieren
  for (const n of [...names]) {
    const subs = n.split(/[-\s]+/);
    if (subs.length < 2) continue;
    for (const sub of subs) {
      if (sub.length <= 2 || names.includes(sub)) continue;
      parts.push(sub);
      if (!hint(sub)) names.push(sub);
    }
  }
  for (const l of late) if (!names.includes(l)) names.push(l);
  for (const n of [...names]) {
    const alias = CITY_ALIASES[n];
    if (alias && !names.includes(alias)) names.splice(names.indexOf(n) + 1, 0, alias);
  }
  // Historische Namen: heutigen Namen gleich dahinter probieren (Breslau → Wrocław)
  for (const n of [...names]) {
    for (const m of modernNamesFor(n, parts)) {
      if (names.includes(m)) continue;
      names.splice(names.indexOf(n) + 1, 0, m);
      modern[m] = n;
      // Länderhinweise der historischen Region (Schlesien → PL/CZ/DE) passen dann ggf. nicht mehr
      countries = undefined;
    }
  }
  if (state && !countries && US_STATES.has(state)) countries = ["US"];
  return { names, parts, countries, state, raw: rawOf, modern };
}

interface Scored {
  entry: GeoEntry;
  score: number;
  /** Bestandteil der Angabe, über den der Kandidat gefunden wurde. */
  matched: string;
}

function candidates(index: GazetteerIndex, p: ParsedPlace): Scored[] {
  const out: Scored[] = [];
  const other = new Set(p.parts);
  p.names.forEach((name, i) => {
    for (const e of index.lookup(name)) {
      if (p.countries && !p.countries.includes(e.country)) continue;
      // US-Bundesstaat ist eindeutig (anders als historische deutsche Grenzen)
      if (e.country === "US" && p.state && US_STATES.has(p.state) && e.state !== p.state) continue;
      let score = 10 - Math.min(i, 5) * 1.5;
      if (p.state) score += e.state === p.state ? 5 : -4;
      const district = e.district ? normalizePlaceText(e.district).replace(DISTRICT_PREFIX, "") : undefined;
      const muni = e.municipality ? normalizePlaceText(e.municipality) : undefined;
      if (district && other.has(district) && district !== name) score += 4;
      // Ortsteil einer ebenfalls genannten Gemeinde („Westerholt, Herten") ist die genauere Angabe
      if (muni && other.has(muni) && muni !== name) score += 7;
      if (muni === name) score += 1; // Hauptort einer Gemeinde
      score += Math.log10(e.population + 1) * 0.6;
      if (!out.some((o) => o.entry === e && o.score >= score)) out.push({ entry: e, score, matched: name });
    }
  });
  return out.sort((a, b) => b.score - a.score);
}

function labelOf(e: GeoEntry): string {
  const extra = [e.municipality !== e.name ? e.municipality : undefined, e.district, e.state, e.country !== "DE" ? e.country : undefined]
    .filter(Boolean)
    .join(", ");
  return extra ? `${e.name} (${extra})` : e.name;
}

/** Entfernung in km (Haversine). */
export function distanceKm(a: LatLon, b: LatLon): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function toResult(e: GeoEntry, confidence: GeocodeResult["confidence"], alternatives: number, note?: string): GeocodeResult {
  const r: GeocodeResult = { lat: e.lat, lon: e.lon, country: e.country, label: labelOf(e), confidence, alternatives };
  if (note) r.note = note;
  return r;
}

/** Landschaften, historische Territorien und Kürzel — keine Verwaltungseinheit von heute. */
const REGION_PREFIX = /^(provinz|regierungsbezirk|reg\.?-?bez\.?|grossherzogtum|herzogtum|konigreich|furstentum|kurfurstentum|grafschaft|amt|kirchspiel|bistum)\b/;
const REGION_NAMES = new Set(
  [
    "Sauerland", "Siegerland", "Odenwald", "Starkenburg", "Stkbg", "Eifel", "Westerwald", "Taunus", "Vogelsberg",
    "Spessart", "Rhön", "Harz", "Münsterland", "Emsland", "Ostfriesland", "Oldenburger Land", "Bergisches Land",
    "Ruhrgebiet", "Niederrhein", "Rheinprovinz", "Rheinpreußen", "Kurhessen", "Hessen-Nassau", "Hessen Lande",
    "Oberhessen", "Rheinhessen", "Pfalz", "Franken", "Schwaben", "Allgäu", "Eichsfeld", "Lausitz", "Vogtland",
    "Erzgebirge", "Altmark", "Uckermark", "Prignitz", "BB", "BY", "BW", "NDS", "SH", "MV", "RP", "SN", "ST", "TH", "HE",
  ].map(normalizePlaceText),
);

/**
 * Hinweis zur Verwaltungszugehörigkeit: Bestandteile der Angabe, die weder
 * Ort noch Gemeinde, Kreis oder Bundesland des gefundenen Eintrags sind —
 * oft ein aufgelöster Kreis (Gebietsreform), z. B. „Kreis Ahaus“ → heute
 * Kreis Borken.
 */
function adminNote(p: ParsedPlace, s: Scored): string | undefined {
  const e = s.entry;
  if (p.modern[s.matched]) {
    const historic = p.raw[p.modern[s.matched]] ?? p.modern[s.matched];
    return localized({
      de: `historischer Name „${historic}“, heute ${e.name}`,
      en: `historical name “${historic}”, today ${e.name}`,
    });
  }
  const known = new Set(
    [e.name, e.municipality, e.district, e.state]
      .filter((x): x is string => !!x)
      .map((x) => normalizePlaceText(x).replace(DISTRICT_PREFIX, "")),
  );
  const words = (x: string) => x.split(/[-\s]+/);
  // Nur größere Einheiten hinter dem gefundenen Ort („Lette, Kreis Lüdinghausen“);
  // kleinere davor (Ortsteil fehlt im Verzeichnis, Straße …) sind keine Gebietsreform
  const at = p.parts.findIndex((x) => x === s.matched || words(x).includes(s.matched));
  const after = new Set(p.parts.slice(at + 1));
  const extra = p.names.filter(
    (n) =>
      after.has(n) &&
      !REGION_PREFIX.test(n) &&
      !REGION_NAMES.has(n) &&
      !/\d/.test(n) && // Straße mit Hausnummer
      !words(n).some((w) => known.has(w)) && // „Olpe Stadt“ ≙ Olpe
      n !== s.matched &&
      !known.has(n) &&
      !p.modern[n] &&
      p.raw[n] !== undefined && // Teilwörter zusammengesetzter Angaben überspringen
      !STATE_HINTS[n] &&
      !COUNTRY_HINTS[n] &&
      !words(s.matched).includes(n) &&
      !words(n).includes(s.matched) &&
      ![...known].some((k) => words(k).includes(n)),
  );
  if (!extra.length || !(e.district || e.municipality)) return undefined;
  const municipality = e.municipality && e.municipality !== e.name ? e.municipality : undefined;
  const given = extra.map((n) => p.raw[n] ?? n).join(", ");
  const today = (prefix: string) => [municipality ? `${prefix} ${municipality}` : undefined, e.district].filter(Boolean).join(", ");
  return localized({
    de: `„${given}“ passt nicht zum Ortsverzeichnis (heute ${today("Gemeinde")}) – Gebietsreform oder Tippfehler?`,
    en: `“${given}” does not match the gazetteer (today ${today("municipality")}) – boundary reform or typo?`,
  });
}

/**
 * Geokodiert mehrere Ortsangaben gemeinsam. `known` = bereits vorhandene
 * Koordinaten (verbessern den Schwerpunkt für mehrdeutige Fälle).
 */
export function geocodePlaces(index: GazetteerIndex, names: string[], known: LatLon[] = []): Map<string, GeocodeResult> {
  const result = new Map<string, GeocodeResult>();
  const pending: { name: string; cands: Scored[] }[] = [];

  const parsedOf = new Map<string, ParsedPlace>();
  for (const name of names) {
    const parsed = parsePlace(name);
    parsedOf.set(name, parsed);
    const cands = candidates(index, parsed);
    if (cands.length === 0) continue;
    const best = cands[0];
    // Mehrdeutig nur gegenüber gleichnamigen Orten — „Herten" in „Westerholt, Herten"
    // ist die übergeordnete Gemeinde, kein Konkurrent.
    const second = cands.find((c) => c !== best && c.matched === best.matched);
    if (!second || best.score - second.score >= 3) {
      result.set(name, toResult(best.entry, "sicher", cands.length - 1, adminNote(parsed, best)));
    } else {
      pending.push({ name, cands });
    }
  }

  // Mehrdeutiges: Nähe zum nächstgelegenen sicheren Ort (1 Punkt je 15 km, max. 10)
  // und Bonus für das Land, in dem die meisten sicheren Orte liegen.
  const anchors: LatLon[] = [...known, ...result.values()];
  const countryCount = new Map<string, number>();
  for (const r of result.values()) countryCount.set(r.country, (countryCount.get(r.country) ?? 0) + 1);
  const mainCountry = [...countryCount].sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const { name, cands } of pending) {
    const rescored = cands
      .slice(0, 50)
      .map((c) => {
        const near = anchors.length ? Math.min(...anchors.map((a) => distanceKm(a, c.entry))) : 0;
        return { ...c, score: c.score - Math.min(near / 15, 10) + (c.entry.country === mainCountry ? 2 : 0) };
      })
      .sort((a, b) => b.score - a.score);
    result.set(name, toResult(rescored[0].entry, "geschätzt", cands.length - 1, adminNote(parsedOf.get(name)!, rescored[0])));
  }
  return result;
}
