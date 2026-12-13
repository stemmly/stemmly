import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import {
  collectPlaces,
  formatLat,
  formatLon,
  parseCoord,
  placeKey,
  placeSuggestions,
  completeForms,
  isIncompleteForm,
  type PlaceInfo,
  renamePlace,
  setPlaceCoords,
} from "./places";
import { buildIndex, geocodePlaces, packGazetteer, parsePlace } from "./geocode";
import { loadSample } from "./test-files";

const TEXT = [
  "0 HEAD",
  "0 @I1@ INDI", "1 NAME A /X/", "1 BIRT", "2 DATE 1900", "2 PLAC Münster, North Rhine-Westphalia, Germany",
  "1 DEAT", "2 DATE 1970", "2 PLAC Münster, Nordrhein-Westfalen, Deutschland", "3 MAP", "4 LATI N51.96", "4 LONG E7.62",
  "0 @I2@ INDI", "1 NAME B /X/", "1 BIRT", "2 PLAC Münster", "1 FAMS @F1@",
  "0 @I3@ INDI", "1 NAME C /X/", "1 FAMS @F1@",
  "0 @F1@ FAM", "1 HUSB @I3@", "1 WIFE @I2@", "1 MARR", "2 DATE 1925", "2 PLAC Lette, Coesfeld, NRW, Deutschland",
  "0 TRLR",
].join("\r\n");

describe("places: Sammeln, Koordinaten, Umbenennen", () => {
  it("sammelt Orte inkl. Familienereignisse und vorhandener Koordinaten", () => {
    const m = new GedcomModel(parseGedcom(TEXT));
    const places = collectPlaces(m);
    expect([...places.keys()].sort()).toEqual([
      "Lette, Coesfeld, NRW, Deutschland",
      "Münster",
      "Münster, Nordrhein-Westfalen, Deutschland",
      "Münster, North Rhine-Westphalia, Germany",
    ]);
    const lette = places.get("Lette, Coesfeld, NRW, Deutschland")!;
    expect(lette.refs[0].persons).toEqual(["@I3@", "@I2@"]);
    expect(lette.refs[0].year).toBe(1925);
    expect(places.get("Münster, Nordrhein-Westfalen, Deutschland")!.coords).toEqual({ lat: 51.96, lon: 7.62 });
  });

  it("Koordinatenformat GEDCOM 5.5.1", () => {
    expect(parseCoord("N51.96")).toBe(51.96);
    expect(parseCoord("W3,5")).toBe(-3.5);
    expect(parseCoord("7.1")).toBe(7.1);
    expect(parseCoord("abc")).toBeUndefined();
    expect(formatLat(-12.5)).toBe("S12.5");
    expect(formatLon(7.185)).toBe("E7.185");
  });

  it("setzt Koordinaten als PLAC/MAP/LATI/LONG", () => {
    const m = new GedcomModel(parseGedcom(TEXT));
    expect(setPlaceCoords(m, "Lette, Coesfeld, NRW, Deutschland", { lat: 51.894, lon: 7.185 })).toBe(1);
    expect(serializeGedcom(m.file)).toContain("2 PLAC Lette, Coesfeld, NRW, Deutschland\r\n3 MAP\r\n4 LATI N51.894\r\n4 LONG E7.185");
    setPlaceCoords(m, "Lette, Coesfeld, NRW, Deutschland", null);
    expect(serializeGedcom(m.file)).not.toContain("E7.185");
  });

  it("führt Schreibweisen zusammen und übernimmt Koordinaten des Ziels", () => {
    const m = new GedcomModel(parseGedcom(TEXT));
    expect(renamePlace(m, "Münster, North Rhine-Westphalia, Germany", "Münster, Nordrhein-Westfalen, Deutschland")).toBe(1);
    const places = collectPlaces(m);
    expect(places.has("Münster, North Rhine-Westphalia, Germany")).toBe(false);
    const target = places.get("Münster, Nordrhein-Westfalen, Deutschland")!;
    expect(target.refs).toHaveLength(2);
    expect(target.refs.every((r) => r.node.children.some((c) => c.tag === "MAP"))).toBe(true);
  });
});

describe("places: Vorschläge zum Vereinheitlichen", () => {
  it("erkennt Sprachvarianten und unvollständige Angaben", () => {
    expect(placeKey("Münster, North Rhine-Westphalia, Germany")).toBe(placeKey("Muenster, Nordrhein-Westfalen, Deutschland"));
    const s = placeSuggestions(collectPlaces(new GedcomModel(parseGedcom(TEXT))));
    const spelling = s.find((x) => x.kind === "spelling")!;
    expect(spelling.variants).toHaveLength(1);
    expect(spelling.target).toBe("Münster, Nordrhein-Westfalen, Deutschland");
    const incomplete = s.find((x) => x.kind === "incomplete")!;
    expect(incomplete).toEqual({ kind: "incomplete", target: "Münster, Nordrhein-Westfalen, Deutschland", variants: ["Münster"] });
  });
});

describe("places: unvollständige Angaben", () => {
  const info = (name: string, n = 1): PlaceInfo => ({ name, refs: Array.from({ length: n }, () => ({}) as PlaceInfo["refs"][number]) });
  const map = (...names: string[]) => new Map(names.map((name) => [name, info(name)]));

  it("erkennt verkürzte Formen über die Reihenfolge der Bestandteile", () => {
    const full = ["lich", "giessen", "hessen", "deutschland"];
    expect(isIncompleteForm(["lich"], full)).toBe(true);
    expect(isIncompleteForm(["lich", "hessen"], full)).toBe(true);
    expect(isIncompleteForm(["lich", "hessen", "deutschland"], full)).toBe(true);
    expect(isIncompleteForm(["lich", "deutschland", "hessen"], full)).toBe(false);
    expect(isIncompleteForm(["lich", "bayern"], full)).toBe(false);
    expect(isIncompleteForm(["laubach", "hessen"], full)).toBe(false);
    expect(isIncompleteForm(full, full)).toBe(false);
  });

  it("schlägt die vollständigste Form vor, auch über Zwischenstufen", () => {
    const s = placeSuggestions(map("Lich", "Lich, Hessen", "Lich, Gießen, Hessen, Deutschland"));
    expect(s).toEqual([{ kind: "incomplete", target: "Lich, Gießen, Hessen, Deutschland", variants: ["Lich", "Lich, Hessen"] }]);
  });

  it("schlägt nichts vor, wenn mehrere vollständige Angaben in Frage kommen", () => {
    const s = placeSuggestions(map("Neustadt", "Neustadt, Hessen, Deutschland", "Neustadt, Bayern, Deutschland", "Neustadt, Hessen"));
    // „Neustadt“ ist mehrdeutig, „Neustadt, Hessen“ nicht
    expect(s).toEqual([{ kind: "incomplete", target: "Neustadt, Hessen, Deutschland", variants: ["Neustadt, Hessen"] }]);
    expect(completeForms(["neustadt", "neustadt|hessen|deutschland", "neustadt|bayern|deutschland"]).size).toBe(0);
  });

  it("fasst Schreibweisen der verkürzten Form zusammen", () => {
    const s = placeSuggestions(map("Giessen", "Gießen", "Gießen, Hessen, Deutschland"));
    expect(s).toContainEqual({ kind: "incomplete", target: "Gießen, Hessen, Deutschland", variants: ["Giessen", "Gießen"] });
  });
});

describe("geocode: Offline-Abgleich", () => {
  const row = (name: string, lat: number, lon: number, country: string, state?: string, district?: string, municipality?: string, population = 0, alternates?: string[]) =>
    ({ name, lat, lon, country, state, district, municipality, population, alternates });
  const g = packGazetteer([
    row("Lette", 51.894, 7.185, "DE", "Nordrhein-Westfalen", "Kreis Coesfeld", "Coesfeld"),
    row("Lette", 51.883, 8.16, "DE", "Nordrhein-Westfalen"),
    row("Westerholt", 53.59, 7.457, "DE", "Niedersachsen", undefined, undefined, 2353),
    row("Westerholt", 51.603, 7.094, "DE", "Nordrhein-Westfalen", "Kreis Recklinghausen", "Herten"),
    row("Herten", 51.6, 7.13, "DE", "Nordrhein-Westfalen", "Kreis Recklinghausen", "Herten", 60000),
    row("Helden", 51.116, 7.954, "DE", "Nordrhein-Westfalen", "Kreis Olpe", "Attendorn"),
    row("Helden", 48.1, 11.5, "DE", "Bayern"),
    row("Attendorn", 51.127, 7.904, "DE", "Nordrhein-Westfalen", "Kreis Olpe", "Attendorn", 24000),
    row("Findlay", 41.044, -83.65, "US", "Ohio", undefined, undefined, 41000),
    row("New York City", 40.714, -74.006, "US", "New York", undefined, undefined, 8804190),
    row("York", 39.963, -76.728, "US", "Pennsylvania", undefined, undefined, 44800),
    row("Wrocław", 51.1, 17.03, "PL", undefined, undefined, undefined, 640000, ["Breslau"]),
  ]);
  const index = buildIndex(g);

  it("zerlegt Angaben und erkennt Land/Bundesland", () => {
    const p = parsePlace("48336 Sassenberg - Füchtorf, NRW, Deutschland");
    expect(p.names.slice(0, 2)).toEqual(["sassenberg", "fuchtorf"]);
    expect(p.state).toBe("Nordrhein-Westfalen");
    expect(p.countries).toEqual(["DE"]);
    expect(parsePlace("Evangelisch, Reichenbach, Starkenburg, Hesse-Darmstadt").names[0]).toBe("reichenbach");
  });

  it("nutzt Kreis, Gemeinde und Bundesland zur Auswahl", () => {
    const r = geocodePlaces(index, [
      "Lette, Coesfeld, Nordrhein-Westfalen, Deutschland",
      "Westerholt, Herten, Recklinghausen, North Rhine-Westphalia, Germany",
      "Herten-Westerholt",
      "Attendorn",
      "Maple Grove Cemetery, Findlay, Hancock, Ohio",
      "Breslau, Schlesien",
    ]);
    expect(r.get("Lette, Coesfeld, Nordrhein-Westfalen, Deutschland")).toMatchObject({ lat: 51.894, confidence: "sicher" });
    expect(r.get("Westerholt, Herten, Recklinghausen, North Rhine-Westphalia, Germany")).toMatchObject({ lat: 51.603, confidence: "sicher" });
    expect(r.get("Herten-Westerholt")!.lat).toBeCloseTo(51.6, 1);
    expect(r.get("Maple Grove Cemetery, Findlay, Hancock, Ohio")).toMatchObject({ lon: -83.65 });
    expect(r.get("Breslau, Schlesien")!.label).toContain("Wrocław");
  });

  it("findet New York unter dem Namen des Verzeichnisses", () => {
    const r = geocodePlaces(index, ["New York, New York, USA", "New York, USA", "NYC", "York, Pennsylvania, USA"]);
    for (const name of ["New York, New York, USA", "New York, USA", "NYC"]) {
      expect(r.get(name), name).toMatchObject({ lat: 40.714, lon: -74.006, country: "US" });
    }
    expect(r.get("York, Pennsylvania, USA")).toMatchObject({ lat: 39.963 });
  });

  it("entscheidet Mehrdeutiges über die Nähe zu sicher erkannten Orten", () => {
    const r = geocodePlaces(index, ["Helden", "Attendorn", "Lette, Coesfeld, NRW"]);
    expect(r.get("Helden")).toMatchObject({ lat: 51.116, confidence: "geschätzt" });
  });
});

const GAZ = resolve(import.meta.dirname, "../../../public/geo/gazetteer.json");
describe.skipIf(!existsSync(GAZ))("Orte der Musterfamilie", () => {
  it("findet Schreibvarianten und Koordinaten", () => {
    const { model } = loadSample();
    const places = collectPlaces(model);
    const sugg = placeSuggestions(places);
    const index = buildIndex(JSON.parse(readFileSync(GAZ, "utf-8")));
    const res = geocodePlaces(index, [...places.keys()]);
    expect(sugg).toContainEqual(expect.objectContaining({ kind: "spelling", target: "Gießen, Hessen, Deutschland", variants: ["Giessen, Hessen, Germany"] }));
    expect(sugg).toContainEqual(expect.objectContaining({ kind: "incomplete", variants: ["Butzbach"] }));
    // Nicht gefunden: „bei Orel, Russland“ (kein Ort)
    expect(res.size).toBeGreaterThanOrEqual(places.size - 1);
    expect(res.get("New York, New York, USA")).toMatchObject({ label: expect.stringContaining("New York City") });
    // verkürzte Angaben, obwohl es mehrere längere Formen gibt
    expect(sugg).toContainEqual({ kind: "incomplete", target: "Lich, Gießen, Hessen, Deutschland", variants: ["Lich", "Lich, Hessen"] });
    expect(res.get("Lich, Gießen, Hessen, Deutschland")).toMatchObject({ confidence: "sicher" });
    expect(res.get("Lititz, Lancaster County, Pennsylvania, USA")?.lat).toBeCloseTo(40.16, 1);
  });
});

describe("places: Sammeländerungen", () => {
  it("setzt viele Koordinaten und Umbenennungen in einem Durchlauf", async () => {
    const { setPlacesCoords, renamePlaces } = await import("./places");
    const m = new GedcomModel(parseGedcom(TEXT));
    expect(
      setPlacesCoords(m, new Map([["Münster", { lat: 51.96, lon: 7.62 }], ["Lette, Coesfeld, NRW, Deutschland", { lat: 51.894, lon: 7.185 }]])),
    ).toBe(2);
    expect(renamePlaces(m, new Map([["Münster", "Münster, Nordrhein-Westfalen, Deutschland"], ["Gibt es nicht", "X"]]))).toBe(1);
    const places = collectPlaces(m);
    expect(places.get("Münster, Nordrhein-Westfalen, Deutschland")!.refs).toHaveLength(2);
    expect(places.get("Lette, Coesfeld, NRW, Deutschland")!.coords).toEqual({ lat: 51.894, lon: 7.185 });
  });
});
