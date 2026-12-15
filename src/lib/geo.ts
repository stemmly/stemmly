/**
 * Geodaten für Karte und Orts-Bereinigung — alle lokal gebündelt, keine
 * Netzwerkdienste: Ortsverzeichnis (GeoNames, public/geo/gazetteer.json),
 * größere Städte zur Orientierung (daraus abgeleitet, public/geo/towns.json)
 * und Ländergrenzen (Natural Earth über world-atlas). Erst bei Bedarf geladen.
 */
import { buildIndex, type Gazetteer, type GazetteerIndex } from "@stemmly/gedcom-core";
import type { FeatureCollection, Geometry } from "geojson";
import worldUrl from "world-atlas/countries-50m.json?url";
import { i18n } from "./i18n.svelte";

/** Quellenangabe der Geodaten in der Sprache der Oberfläche. */
export const geoAttribution = (): string => i18n.t.geo.attribution;

let gazetteer: Promise<GazetteerIndex> | null = null;
let world: Promise<FeatureCollection<Geometry>> | null = null;
let towns: Promise<Town[]> | null = null;

/** Größere Stadt als Orientierung auf der Karte. */
export interface Town {
  name: string;
  lat: number;
  lon: number;
  population: number;
}

/**
 * Deutsche Namen großer Städte, die GeoNames unter englischem Namen führt
 * (in der englischen Oberfläche bleibt es beim Namen aus dem Verzeichnis).
 */
const GERMAN_NAMES: Record<string, string> = {
  Munich: "München",
  Nuremberg: "Nürnberg",
  Hanover: "Hannover",
  Cologne: "Köln",
  Brunswick: "Braunschweig",
  Vienna: "Wien",
  Prague: "Prag",
  Warsaw: "Warschau",
  Copenhagen: "Kopenhagen",
  Brussels: "Brüssel",
  Antwerp: "Antwerpen",
  "The Hague": "Den Haag",
  Kraków: "Krakau",
  Luxembourg: "Luxemburg",
  Geneva: "Genf",
  Strasbourg: "Straßburg",
};

/** Städte ab 20 000 Einwohnern, die größten zuerst; leer, wenn die Datei fehlt. */
export function loadTowns(): Promise<Town[]> {
  towns ??= fetch(`${import.meta.env.BASE_URL}geo/towns.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ towns: [string, number, number, number][] }>) : { towns: [] }))
    .then((data) => data.towns.map(([name, lat, lon, population]) => ({ name, lat: lat / 1000, lon: lon / 1000, population })))
    .catch(() => {
      towns = null;
      return [];
    });
  return towns;
}

/** Name einer Orientierungsstadt in der Sprache der Oberfläche. */
export const townName = (name: string): string => (i18n.locale === "de" ? (GERMAN_NAMES[name] ?? name) : name);

export function loadGazetteer(): Promise<GazetteerIndex> {
  gazetteer ??= fetch(`${import.meta.env.BASE_URL}geo/gazetteer.json`)
    .then((r) => {
      if (!r.ok) throw new Error(i18n.t.geo.gazetteerNotFound(r.status));
      return r.json() as Promise<Gazetteer>;
    })
    .then(buildIndex)
    .catch((e) => {
      gazetteer = null;
      throw e;
    });
  return gazetteer;
}

export function loadWorld(): Promise<FeatureCollection<Geometry>> {
  world ??= Promise.all([fetch(worldUrl).then((r) => r.json()), import("topojson-client")]).then(
    ([topo, { feature }]) => feature(topo, topo.objects.countries) as unknown as FeatureCollection<Geometry>,
  );
  return world;
}
