// Baut public/geo/towns.json: größere Städte als Orientierung auf der Karte
// (graue Punkte mit Namen neben den Orten der Familie). Abgeleitet aus dem
// Ortsverzeichnis public/geo/gazetteer.json (GeoNames, CC BY 4.0) — nach
// `npm run geo:build` erneut ausführen.
//
// Aufruf: npm run geo:towns
import { readFileSync, writeFileSync } from "node:fs";
import type { Gazetteer } from "../packages/gedcom-core/src/geocode";

/** Ab dieser Einwohnerzahl erscheint ein Ort als Orientierung. */
const MIN_POPULATION = 20000;

const source = new URL("../public/geo/gazetteer.json", import.meta.url);
const target = new URL("../public/geo/towns.json", import.meta.url);
const g = JSON.parse(readFileSync(source, "utf8")) as Gazetteer;
const names = g.names.split("\n");

/** [Name, Breite × 1000, Länge × 1000, Einwohner], die größten zuerst. */
const towns: [string, number, number, number][] = [];
g.population.forEach((population, i) => {
  if (population >= MIN_POPULATION) towns.push([names[i], g.lat[i], g.lon[i], population]);
});
towns.sort((a, b) => b[3] - a[3]);

writeFileSync(target, JSON.stringify({ attribution: g.attribution, towns }));
console.log(`${towns.length} Orte ab ${MIN_POPULATION} Einwohnern → ${target.pathname}`);
