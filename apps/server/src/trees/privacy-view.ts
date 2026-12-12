/**
 * Datenschutz-Sicht für Leser (Plan 2.3; Vorbild: Gramps `LivingProxyDb`):
 * Leser ohne Freigabe „darf lebende Personen sehen“ erhalten Baum, ältere
 * Versionen und Fotos nur in bereinigter Form. Bereinigt wird mit
 * `privatize()` aus `@stemmly/gedcom-core` nach den Baum-Einstellungen
 * (`TreeSettings.privacy`).
 *
 * Ergebnisse werden je (Baum, Version, Einstellungen) zwischengespeichert,
 * damit nicht jeder Foto-Abruf den Baum neu bereinigt.
 */
import { GedcomModel, mediaPaths, parseGedcom, privatize } from "@stemmly/gedcom-core";
import { getTreeSettings } from "./settings-routes";

export interface FilteredTree {
  text: string;
  living: number;
  /** Medienpfade, die nach der Bereinigung noch vorkommen. */
  media: Set<string>;
}

const MAX_CACHE = 50;
const cache = new Map<string, FilteredTree>();

/** Normalisiert einen Medienpfad wie der Medien-Endpunkt (Trenner, `./`). */
export function normalizeMediaPath(p: string): string {
  return p
    .split(/[\\/]+/)
    .filter((s) => s && s !== ".")
    .join("/");
}

export async function filteredTree(treeId: string, version: number, text: string): Promise<FilteredTree> {
  const { data } = await getTreeSettings(treeId);
  const key = `${treeId}:${version}:${JSON.stringify(data.privacy)}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key); // als zuletzt benutzt nach hinten
    cache.set(key, hit);
    return hit;
  }
  const result = privatize(new GedcomModel(parseGedcom(text)), {
    living: data.privacy.viewerMode,
    nameMode: data.privacy.nameMode,
    years: data.privacy.years,
  });
  const entry: FilteredTree = {
    text: result.text,
    living: result.living,
    media: new Set([...mediaPaths(result.text)].map(normalizeMediaPath)),
  };
  cache.set(key, entry);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  return entry;
}
