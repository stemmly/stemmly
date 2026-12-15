// Baut das Offline-Ortsverzeichnis public/geo/gazetteer.json aus GeoNames-Dumps
// (https://download.geonames.org/export/dump/, Lizenz CC BY 4.0):
//   DE.txt               — alle bewohnten Orte/Ortsteile in Deutschland (mit Kreis, Gemeinde)
//   cities500.txt        — Orte ab 500 Einwohnern; davon nur ausgewählte Länder
//   admin1CodesASCII.txt — Namen der Bundesländer/Regionen
//
// Aufruf: npx tsx scripts/build-gazetteer.ts <ordner-mit-den-entpackten-dateien>
// Danach `npm run geo:towns` (Orientierungsstädte der Karte, public/geo/towns.json).
//
// Gepackt mit packGazetteer() aus @stemmly/gedcom-core — dieselbe
// Normalisierung der Suchschlüssel wie in der App.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { packGazetteer, type GazetteerRow } from "../packages/gedcom-core/src/geocode";

const dir = process.argv[2];
if (!dir) {
  console.error("Aufruf: npx tsx scripts/build-gazetteer.ts <geonames-ordner>");
  process.exit(1);
}

/** Länder außer DE (aus cities500): Nachbarn, historische Ostgebiete, Auswanderungsziel USA. */
const COUNTRIES = new Set(["NL", "BE", "LU", "FR", "CH", "AT", "CZ", "PL", "DK", "LT", "RU", "US"]);
/** Russland nur Oblast Kaliningrad (ehem. Ostpreußen). */
const ONLY_ADMIN1: Record<string, Set<string>> = { RU: new Set(["23"]) };
/** Länder, deren Orte oft unter deutschen historischen Namen erscheinen → Alternativnamen behalten. */
const WITH_ALTERNATES = new Set(["PL", "CZ", "RU", "LT"]);

/** Bundesländer mit deutschen Namen (GeoNames mischt Deutsch und Englisch). */
const DE_STATES: Record<string, string> = {
  "01": "Baden-Württemberg", "02": "Bayern", "03": "Bremen", "04": "Hamburg", "05": "Hessen",
  "06": "Niedersachsen", "07": "Nordrhein-Westfalen", "08": "Rheinland-Pfalz", "09": "Saarland",
  "10": "Schleswig-Holstein", "11": "Brandenburg", "12": "Mecklenburg-Vorpommern", "13": "Sachsen",
  "14": "Sachsen-Anhalt", "15": "Thüringen", "16": "Berlin",
};

const lines = (file: string) =>
  readFileSync(join(dir, file), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
// 3 Nachkommastellen ≈ 100 m — für eine Familienkarte genau genug
const round = (v: string) => Math.round(Number(v) * 1e3) / 1e3;
/** Nur lateinische Schreibweisen ohne Ziffern/Klammern. */
const latin = (a: string) => a.length <= 40 && /^[\p{Script=Latin}\s'.-]+$/u.test(a);
const alternates = (c: string[]) => (c[3] ?? "").split(",").filter((a) => a && a !== c[1] && latin(a));

const admin1 = new Map(lines("admin1CodesASCII.txt").map((c) => [c[0], c[1]]));
const rows: GazetteerRow[] = [];

// --- Deutschland: Kreise (ADM3) und Gemeinden (ADM4) aus DE.txt ---------------
const de = lines("DE.txt");
const kreise = new Map<string, string>();
const gemeinden = new Map<string, string>();
for (const c of de) {
  if (c[6] !== "A") continue;
  if (c[7] === "ADM3") kreise.set(c[12], c[1]);
  if (c[7] === "ADM4") gemeinden.set(c[13], c[1]);
}
for (const c of de) {
  if (c[6] !== "P") continue;
  const population = Number(c[14]) || 0;
  rows.push({
    name: c[1],
    lat: round(c[4]),
    lon: round(c[5]),
    country: "DE",
    state: DE_STATES[c[10]],
    district: kreise.get(c[12]),
    municipality: gemeinden.get(c[13]),
    population,
    // Großstädte führt GeoNames teils unter englischem Namen (Munich, Hanover) →
    // deren Alternativnamen behalten, damit „München" usw. gefunden werden.
    alternates: population >= 50000 ? alternates(c) : undefined,
  });
}
const deCount = rows.length;

// --- Weitere Länder aus cities500 --------------------------------------------
for (const c of lines("cities500.txt")) {
  const cc = c[8];
  if (!COUNTRIES.has(cc)) continue;
  if (ONLY_ADMIN1[cc] && !ONLY_ADMIN1[cc].has(c[10])) continue;
  rows.push({
    name: c[1],
    lat: round(c[4]),
    lon: round(c[5]),
    country: cc,
    state: admin1.get(`${cc}.${c[10]}`),
    population: Number(c[14]) || 0,
    alternates: WITH_ALTERNATES.has(cc) ? alternates(c) : undefined,
  });
}

const out = packGazetteer(rows, "Ortsdaten: GeoNames (geonames.org), CC BY 4.0");
const target = new URL("../public/geo/gazetteer.json", import.meta.url);
mkdirSync(new URL(".", target), { recursive: true });
writeFileSync(target, JSON.stringify(out));
console.log(`${rows.length} Orte (${deCount} in DE), ${out.admin.length} Verwaltungsnamen → ${target.pathname}`);
