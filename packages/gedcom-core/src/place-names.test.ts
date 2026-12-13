import { describe, expect, it } from "vitest";
import { historicDuplicates, historicNamesIn, modernPlaceKey, placeForm, placeHierarchy, type PlaceTreeNode } from "./place-names";
import { buildIndex, geocodePlaces, packGazetteer, parsePlace } from "./geocode";
import type { PlaceInfo } from "./places";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";

const place = (name: string, n = 1): PlaceInfo => ({ name, refs: Array.from({ length: n }, () => ({}) as PlaceInfo["refs"][number]) });

describe("Ortshierarchie", () => {
  it("Land → Region → Kreis → Ort, Schreibweisen zusammengefasst", () => {
    const root = placeHierarchy([
      place("Lette, Kreis Coesfeld, Nordrhein-Westfalen, Deutschland", 3),
      place("Coesfeld, Kreis Coesfeld, Nordrhein-Westfalen, Deutschland", 2),
      place("Lette, Kreis Coesfeld, North Rhine-Westphalia, Germany", 1),
      place("Findlay, Ohio, USA", 1),
      place("Lahr", 1),
    ]);
    expect(root.count).toBe(8);
    const labels = (n: PlaceTreeNode): unknown => n.children.map((c) => [c.label, c.count, ...(c.children.length ? [labels(c)] : [])]);
    expect(labels(root)).toEqual([
      ["Deutschland", 6, [["Nordrhein-Westfalen", 6, [["Kreis Coesfeld", 6, [["Coesfeld", 2], ["Lette", 4]]]]]]],
      ["USA", 1, [["Ohio", 1, [["Findlay", 1]]]]],
      ["Nur Ortsname", 1, [["Lahr", 1]]],
    ]);
    const lette = root.children[0].children[0].children[0].children[1];
    expect(lette.places.map((p) => p.name)).toHaveLength(2); // beide Schreibweisen enden hier
  });

  it("ordnet verkürzte Angaben ein, statt eigene Zweige anzulegen", () => {
    const root = placeHierarchy([
      place("Lich, Gießen, Hessen, Deutschland", 5),
      place("Lich, Hessen", 2),
      place("Lich", 1),
      place("Hungen, Hessen", 3),
      place("Lahr", 1),
    ]);
    const labels = (n: PlaceTreeNode): unknown => n.children.map((c) => [c.label, c.count, ...(c.children.length ? [labels(c)] : [])]);
    // „Hessen“ ist kein eigenes Land; „Lich“ und „Lich, Hessen“ stehen beim vollständigen Ort
    expect(labels(root)).toEqual([
      ["Deutschland", 11, [["Hessen", 11, [["Gießen", 8, [["Lich", 8]]], ["Hungen", 3]]]]],
      ["Nur Ortsname", 1, [["Lahr", 1]]],
    ]);
    const lich = root.children[0].children[0].children[0].children[0];
    expect(lich.places.map((p) => p.name).sort()).toEqual(["Lich", "Lich, Gießen, Hessen, Deutschland", "Lich, Hessen"]);
    expect(root.count).toBe(12);
  });

  it("lässt mehrdeutige obere Einheiten stehen", () => {
    const root = placeHierarchy([
      place("Springfield, Illinois, USA"),
      place("Georgia, Asien"),
      place("Atlanta, Georgia, USA"),
      place("Savannah, Georgia"),
    ]);
    // „Georgia“ kommt unter „USA“ und unter „Asien“ vor: „Savannah, Georgia“ bleibt oben
    expect(root.children.map((c) => c.label)).toEqual(["Asien", "Georgia", "USA"]);
  });

  it("Ebenen aus HEAD/PLAC/FORM", () => {
    const model = new GedcomModel(parseGedcom("0 HEAD\n1 PLAC\n2 FORM Ort, Kreis, Land, Staat\n0 TRLR\n"));
    const form = placeForm(model);
    expect(form).toEqual(["Ort", "Kreis", "Land", "Staat"]);
    const root = placeHierarchy([place("Lette, Kreis Coesfeld, Nordrhein-Westfalen, Deutschland")], form);
    expect(root.children[0].level).toBe("Staat");
    expect(root.children[0].children[0].children[0].children[0].level).toBe("Ort");
  });
});

describe("Historische Ortsnamen", () => {
  it("erkennt historische und heutige Namen", () => {
    expect(historicNamesIn("Breslau, Schlesien").map((h) => h.text)).toEqual(["heute Wrocław (Polen)"]);
    expect(historicNamesIn("Königsberg i. Pr., Ostpreußen").map((h) => h.text)).toEqual(["heute Kaliningrad (Russland)"]);
    expect(historicNamesIn("Gdańsk, Polen").map((h) => h.text)).toEqual(["früher Danzig"]);
    expect(historicNamesIn("Lette, Coesfeld")).toEqual([]);
    // Mehrdeutige Namen nur mit passender Region
    expect(historicNamesIn("Grünberg, Hessen")).toEqual([]);
    expect(historicNamesIn("Grünberg, Schlesien").map((h) => h.text)).toEqual(["heute Zielona Góra (Polen)"]);
    expect(historicNamesIn("Königsberg, Bayern")).toEqual([]);
    expect(historicNamesIn("Königsberg, Ostpreußen").map((h) => h.text)).toEqual(["heute Kaliningrad (Russland)"]);
    expect(historicNamesIn("Beuthen O.S.").map((h) => h.text)).toEqual(["heute Bytom (Polen)"]);
  });

  it("gleicher Ort mit historischem und heutigem Namen", () => {
    expect(modernPlaceKey("Breslau, Schlesien")).toBe(modernPlaceKey("Wrocław, Schlesien"));
    const groups = historicDuplicates([place("Breslau, Schlesien"), place("Wroclaw, Schlesien"), place("Lette")]);
    expect(groups.map((g) => g.map((p) => p.name))).toEqual([["Breslau, Schlesien", "Wroclaw, Schlesien"]]);
  });
});

describe("Geokodierung mit historischen Namen und Gebietsreform", () => {
  const row = (name: string, lat: number, lon: number, country: string, state?: string, district?: string, municipality?: string, population = 0) =>
    ({ name, lat, lon, country, state, district, municipality, population });
  const index = buildIndex(
    packGazetteer([
      row("Legnica", 51.21, 16.16, "PL", undefined, undefined, undefined, 100000),
      row("Lette", 51.894, 7.185, "DE", "Nordrhein-Westfalen", "Kreis Coesfeld", "Coesfeld"),
      row("Westerholt", 51.603, 7.094, "DE", "Nordrhein-Westfalen", "Kreis Recklinghausen", "Herten"),
    ]),
  );

  it("findet Liegnitz über den heutigen Namen Legnica", () => {
    expect(parsePlace("Liegnitz, Schlesien").names).toContain("legnica");
    const r = geocodePlaces(index, ["Liegnitz, Schlesien"]).get("Liegnitz, Schlesien")!;
    expect(r.label).toContain("Legnica");
    expect(r.note).toBe("historischer Name „Liegnitz“, heute Legnica");
  });

  it("Hinweis bei abweichendem Kreis, keiner bei passender Angabe", () => {
    const r = geocodePlaces(index, ["Lette, Kreis Lüdinghausen, Westfalen", "Westerholt, Herten, Kreis Recklinghausen, NRW"]);
    expect(r.get("Lette, Kreis Lüdinghausen, Westfalen")!.note).toBe(
      "„Kreis Lüdinghausen“ passt nicht zum Ortsverzeichnis (heute Gemeinde Coesfeld, Kreis Coesfeld) – Gebietsreform oder Tippfehler?",
    );
    expect(r.get("Westerholt, Herten, Kreis Recklinghausen, NRW")!.note).toBeUndefined();
  });
});
