import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import {
  GedcomModel,
  eventsOf,
  lifespanOf,
  nameOf,
} from "./model";
import { formatDateDe, parseGedcomDate, dateSortKey } from "./dates";
import { fullText } from "./notes";
import { loadRealGed, loadSample, REAL_GED } from "./test-files";

describe("Musterfamilie (MyHeritage-Eigenheiten: BOM, CRLF, eingebettete Umbrüche)", () => {
  const { text, file, model } = loadSample();

  it("Round-Trip ist byte-identisch", () => {
    expect(text.startsWith("\uFEFF0 HEAD\r\n")).toBe(true);
    expect(serializeGedcom(file)).toBe(text);
  });

  it("enthält die erwarteten Datensatz-Zahlen", () => {
    expect(model.individuals.size).toBe(264);
    expect(model.families.size).toBe(81);
    expect(model.sources.size).toBe(29);
  });

  it("liest Personendaten korrekt", () => {
    const jonas = model.individuals.get("@I500001@")!;
    expect(nameOf(jonas).full).toBe("Jonas Wegener");
    expect(lifespanOf(jonas)).toBe("* 1984");

    const events = eventsOf(jonas);
    expect(events[0].label).toBe("Geburt");
    expect(events[0].dateText).toBe("2. April 1984");
    expect(events[0].place).toBe("Gießen, Hessen, Deutschland");
  });

  it("verknüpft Familienbeziehungen", () => {
    const jonas = model.individuals.get("@I500001@")!;
    expect(model.parentsOf(jonas).map((p) => nameOf(p).full)).toEqual(["Thomas Wegener", "Petra Seibert"]);
  });
});

describe.skipIf(!REAL_GED)("Eigene Datei (STEMMLY_REAL_GED)", () => {
  it("Round-Trip ist byte-identisch", () => {
    const { text, file } = loadRealGed();
    expect(serializeGedcom(file)).toBe(text);
  });
});

describe("Parser-Edge-Cases", () => {
  it("erhält Trailing-Spaces, @@-Escapes und Werte ohne/mit leerem Wert", () => {
    const src =
      "0 HEAD\r\n" +
      "1 _UPD 8 FEB 2025 10:28:22 GMT -0600 \r\n" +
      "1 EMAIL mail@@example.de\r\n" +
      "1 BIRT\r\n" +
      "1 DEAT \r\n" +
      "0 TRLR";
    const file = parseGedcom(src);
    expect(serializeGedcom(file)).toBe(src);
  });

  it("erhält eingebettete Zeilenumbrüche in Werten (Trail-Mechanik)", () => {
    const src =
      "0 HEAD\r\n" +
      "1 NOTE Zeile mit\r\n" +
      "\tEinschub\r\r\n" +
      "2 CONC weiter\n\n\tnoch was\r\n" +
      "0 TRLR";
    const file = parseGedcom(src);
    expect(serializeGedcom(file)).toBe(src);
    const note = file.records[0].children[0];
    expect(fullText(note)).toBe("Zeile mit\r\n\tEinschub\rweiter\n\n\tnoch was");
  });

  it("erhält BOM und gemischte Zeilenenden", () => {
    const src = "﻿0 HEAD\r\n1 SOUR TEST\n0 TRLR\r";
    expect(serializeGedcom(parseGedcom(src))).toBe(src);
  });
});

describe("Datums-Parsing", () => {
  it.each([
    ["10 JUL 1979", "10. Juli 1979", 19790710],
    ["JUL 1979", "Juli 1979", 19790700],
    ["1979", "1979", 19790000],
    ["ABT 1918", "um 1918", 19180000.1],
    ["BEF 21 FEB 1966", "vor 21. Februar 1966", 19660220.5],
    ["AFT 1900", "nach 1900", 19001231.5],
    ["BET 1900 AND 1910", "zwischen 1900 und 1910", 19000000.2],
    ["EST 1850", "geschätzt 1850", 18500000.1],
  ])("%s → %s", (raw, expected, key) => {
    const d = parseGedcomDate(raw);
    expect(formatDateDe(d)).toBe(expected);
    expect(dateSortKey(d)).toBe(key);
  });

  it("sortiert ungenaue Daten sinnvoll ein", () => {
    const order = [
      "DEC 1899",
      "BEF 1900",
      "1900",
      "ABT 1900",
      "BET 1900 AND 1910",
      "JAN 1900",
      "31 DEC 1900",
      "AFT 1900",
      "JAN 1901",
    ];
    const keys = order.map((r) => dateSortKey(parseGedcomDate(r))!);
    expect([...keys].sort((a, b) => a - b)).toEqual(keys);
    expect(new Set(keys).size).toBe(order.length);
  });

  it("gibt unparsebare Werte unverändert zurück", () => {
    const d = parseGedcomDate("Ostern 1920");
    expect(formatDateDe(d)).toBe("Ostern 1920");
    expect(dateSortKey(d)).toBeUndefined();
  });
});
