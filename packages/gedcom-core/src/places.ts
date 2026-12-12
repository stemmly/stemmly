/**
 * Orte: Sammeln aller PLAC-Angaben, Umbenennen/Zusammenführen, Koordinaten
 * (GEDCOM 5.5.1: PLAC → MAP → LATI/LONG, z. B. "N51.894" / "E7.185") und
 * Erkennen uneinheitlicher Schreibweisen.
 */

import { child, childValue, decodeValue, type GedcomNode } from "./parser";
import { EVENT_LABELS_DE, type GedcomModel } from "./model";
import { encodeValue, makeNode } from "./edit";
import { parseGedcomDate, yearOf } from "./dates";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface PlaceRef {
  /** Der PLAC-Knoten. */
  node: GedcomNode;
  /** Ereignisknoten (BIRT, MARR, …). */
  event: GedcomNode;
  /** Person bzw. bei Familienereignissen die Partner. */
  persons: string[];
  /** Datensatz (INDI/FAM), zu dem das Ereignis gehört. */
  recordXref: string;
  year?: number;
}

export interface PlaceInfo {
  name: string;
  refs: PlaceRef[];
  coords?: LatLon;
}

/** "N51.894" / "S12.5" / "E7.1" / "W3.2" / "51.894" → Zahl. */
export function parseCoord(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const m = /^\s*([NSEWO])?\s*(-?\d+(?:[.,]\d+)?)\s*$/i.exec(v);
  if (!m) return undefined;
  const n = Number(m[2].replace(",", "."));
  const dir = m[1]?.toUpperCase();
  return dir === "S" || dir === "W" ? -n : n;
}

export function formatLat(lat: number): string {
  return `${lat < 0 ? "S" : "N"}${Math.abs(lat).toFixed(6).replace(/\.?0+$/, "")}`;
}

export function formatLon(lon: number): string {
  return `${lon < 0 ? "W" : "E"}${Math.abs(lon).toFixed(6).replace(/\.?0+$/, "")}`;
}

export function coordsOf(plac: GedcomNode): LatLon | undefined {
  const map = child(plac, "MAP");
  if (!map) return undefined;
  const lat = parseCoord(childValue(map, "LATI"));
  const lon = parseCoord(childValue(map, "LONG"));
  return lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : undefined;
}

/** Alle Orte mit ihren Verwendungen (Ereignisse von Personen und Familien). */
export function collectPlaces(model: GedcomModel): Map<string, PlaceInfo> {
  const places = new Map<string, PlaceInfo>();
  const visit = (record: GedcomNode, persons: string[]) => {
    for (const ev of record.children) {
      const plac = child(ev, "PLAC");
      if (!plac?.value) continue;
      const name = decodeValue(plac.value).trim();
      if (!name) continue;
      if (!places.has(name)) places.set(name, { name, refs: [] });
      const info = places.get(name)!;
      const date = childValue(ev, "DATE");
      info.refs.push({
        node: plac,
        event: ev,
        persons,
        recordXref: record.xref!,
        year: date ? yearOf(parseGedcomDate(date)) : undefined,
      });
      info.coords ??= coordsOf(plac);
    }
  };
  for (const indi of model.individuals.values()) visit(indi, [indi.xref!]);
  for (const fam of model.families.values()) {
    const partners = [childValue(fam, "HUSB"), childValue(fam, "WIFE")].filter((x): x is string => !!x);
    visit(fam, partners);
  }
  return places;
}

/** Bezeichnung eines Ereignisses für Listen („Geburt", „Heirat" …). */
export function eventLabel(event: GedcomNode): string {
  return EVENT_LABELS_DE[event.tag] ?? event.tag;
}

function setMap(plac: GedcomNode, c: LatLon | null): void {
  plac.children = plac.children.filter((n) => n.tag !== "MAP");
  if (!c) return;
  const map = makeNode(plac.level + 1, "MAP");
  map.children.push(makeNode(plac.level + 2, "LATI", formatLat(c.lat)), makeNode(plac.level + 2, "LONG", formatLon(c.lon)));
  // Zeilenende der Umgebung übernehmen (LF-Dateien bleiben LF)
  for (const n of [map, ...map.children]) n.eol = plac.eol;
  plac.children.push(map);
}

/** Setzt (oder entfernt mit null) die Koordinaten an allen Verwendungen eines Orts. */
export function setPlaceCoords(model: GedcomModel, name: string, c: LatLon | null): number {
  return setPlacesCoords(model, new Map([[name, c]]));
}

/** Wie setPlaceCoords für viele Orte auf einmal (ein Durchlauf über den Baum). */
export function setPlacesCoords(model: GedcomModel, coords: Map<string, LatLon | null>): number {
  const places = collectPlaces(model);
  let n = 0;
  for (const [name, c] of coords) {
    for (const r of places.get(name)?.refs ?? []) {
      setMap(r.node, c);
      n++;
    }
  }
  return n;
}

/**
 * Benennt einen Ort an allen Verwendungen um (= Zusammenführen, wenn `to`
 * schon existiert). Hat das Ziel Koordinaten, werden sie übernommen.
 */
export function renamePlace(model: GedcomModel, from: string, to: string): number {
  return renamePlaces(model, new Map([[from, to]]));
}

/** Wie renamePlace für viele Orte auf einmal (ein Durchlauf über den Baum). */
export function renamePlaces(model: GedcomModel, renames: Map<string, string>): number {
  const places = collectPlaces(model);
  let n = 0;
  for (const [from, to] of renames) {
    const info = places.get(from);
    const target = to.trim();
    if (!info || !target || target === from) continue;
    const coords = places.get(target)?.coords ?? info.coords;
    for (const r of info.refs) {
      r.node.value = encodeValue(target);
      r.node.trail = undefined;
      if (coords && !coordsOf(r.node)) setMap(r.node, coords);
      n++;
    }
  }
  return n;
}

// --- Schreibweisen vereinheitlichen ------------------------------------------

/** Gleichbedeutende Bestandteile (Englisch/Abkürzung → Deutsch). */
const SYNONYMS: Record<string, string> = {
  germany: "deutschland", brd: "deutschland", "west germany": "deutschland", "federal republic of germany": "deutschland",
  "north rhine-westphalia": "nordrhein-westfalen", nrw: "nordrhein-westfalen", "nordrhein westfalen": "nordrhein-westfalen",
  "lower saxony": "niedersachsen", bavaria: "bayern", hesse: "hessen", saxony: "sachsen", "saxony-anhalt": "sachsen-anhalt",
  thuringia: "thuringen", "rhineland-palatinate": "rheinland-pfalz", "mecklenburg-western pomerania": "mecklenburg-vorpommern",
  "baden-wurttemberg": "baden-wurttemberg", prussia: "preussen", silesia: "schlesien", "east prussia": "ostpreussen",
  poland: "polen", netherlands: "niederlande", holland: "niederlande", austria: "osterreich", switzerland: "schweiz",
  france: "frankreich", "czech republic": "tschechien", czechia: "tschechien", russia: "russland", denmark: "danemark",
  usa: "usa", "united states": "usa", "united states of america": "usa", "vereinigte staaten von amerika": "usa",
  "vereinigte staaten": "usa", us: "usa",
};

/** Normalisiert für Vergleiche: klein, ohne Akzente, ä/ae → a usw. */
export function normalizePlaceText(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ae/g, "a")
    .replace(/oe/g, "o")
    .replace(/ue/g, "u")
    .replace(/\s+/g, " ")
    .trim();
}

function canonicalPart(part: string): string {
  const n = normalizePlaceText(part).replace(/[?.]+$/g, "");
  return SYNONYMS[n] ?? SYNONYMS[normalizePlaceText(part)] ?? n;
}

/** Schlüssel für „gleicher Ort, andere Schreibweise". */
export function placeKey(name: string): string {
  return name
    .split(/[,;]/)
    .map(canonicalPart)
    .filter(Boolean)
    .join("|");
}

export interface PlaceSuggestion {
  kind: "spelling" | "incomplete";
  /** Vorgeschlagener einheitlicher Name. */
  target: string;
  /** Abweichende Schreibweisen, die zusammengeführt würden (ohne target). */
  variants: string[];
}

/**
 * Vorschläge zum Vereinheitlichen:
 * - „spelling": gleiche Bestandteile, nur andere Sprache/Schreibung
 *   (z. B. „…, North Rhine-Westphalia, Germany" ↔ „…, Nordrhein-Westfalen, Deutschland")
 * - „incomplete": nur der Ortsname („Münster"), während genau eine vollständige
 *   Angabe mit diesem Ortsnamen existiert.
 * Ziel ist jeweils die häufigste (bei Gleichstand die deutsche/längere) Variante.
 */
export function placeSuggestions(places: Map<string, PlaceInfo>): PlaceSuggestion[] {
  const out: PlaceSuggestion[] = [];
  const byKey = new Map<string, PlaceInfo[]>();
  for (const p of places.values()) {
    const k = placeKey(p.name);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k)!.push(p);
  }
  const germanScore = (s: string) => (/deutschland|nordrhein|niedersachsen|bayern|hessen|[äöüß]/i.test(s) ? 1 : 0);
  const pickTarget = (group: PlaceInfo[]) =>
    [...group].sort(
      (a, b) =>
        b.refs.length - a.refs.length ||
        germanScore(b.name) - germanScore(a.name) ||
        b.name.length - a.name.length ||
        a.name.localeCompare(b.name),
    )[0];

  const representative = new Map<string, string>(); // key → Zielname
  for (const [k, group] of byKey) {
    const target = pickTarget(group);
    representative.set(k, target.name);
    if (group.length > 1) {
      out.push({ kind: "spelling", target: target.name, variants: group.filter((g) => g !== target).map((g) => g.name) });
    }
  }

  // Unvollständige Angaben: Schlüssel mit genau einem Bestandteil
  const fullByFirst = new Map<string, string[]>();
  for (const k of byKey.keys()) {
    const parts = k.split("|");
    if (parts.length < 2) continue;
    if (!fullByFirst.has(parts[0])) fullByFirst.set(parts[0], []);
    fullByFirst.get(parts[0])!.push(k);
  }
  for (const [k] of byKey) {
    if (k.includes("|")) continue;
    const full = fullByFirst.get(k);
    if (full?.length === 1) {
      const variants = byKey.get(k)!.map((p) => p.name);
      out.push({ kind: "incomplete", target: representative.get(full[0])!, variants });
    }
  }
  return out.sort((a, b) => a.target.localeCompare(b.target, "de"));
}
