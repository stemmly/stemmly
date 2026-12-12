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
    // Nicht gefunden: „bei Orel, Russland“ (kein Ort) und bisher „New York“ (GeoNames: „New York City“)
    expect(res.size).toBeGreaterThanOrEqual(places.size - 2);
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
