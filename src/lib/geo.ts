/**
 * Geodaten für Karte und Orts-Bereinigung — beide lokal gebündelt, keine
 * Netzwerkdienste: Ortsverzeichnis (GeoNames, public/geo/gazetteer.json) und
 * Ländergrenzen (Natural Earth über world-atlas). Erst bei Bedarf geladen.
 */
import { buildIndex, type Gazetteer, type GazetteerIndex } from "@stemmly/gedcom-core";
import type { FeatureCollection, Geometry } from "geojson";
import worldUrl from "world-atlas/countries-50m.json?url";
import { i18n } from "./i18n.svelte";

/** Quellenangabe der Geodaten in der Sprache der Oberfläche. */
export const geoAttribution = (): string => i18n.t.geo.attribution;

let gazetteer: Promise<GazetteerIndex> | null = null;
let world: Promise<FeatureCollection<Geometry>> | null = null;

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
