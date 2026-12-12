import { describe, expect, it } from "vitest";
import { anniversaries, treeStatistics } from "./statistics";
import { loadTestFile } from "./test-files";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";

describe("Statistik", () => {
  it("Überblick über die Sonderfälle", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const s = treeStatistics(model);
    expect(s.persons).toBe(16);
    expect(s.male + s.female + s.unknownSex).toBe(16);
    expect(s.unknownSex).toBe(1);
    expect(s.surnames[0]).toEqual({ label: "Brenner", count: expect.any(Number) });
    expect(s.givenMale.map((g) => g.label)).toContain("Johann");
    expect(s.byCentury.map((c) => c.century)).toEqual(expect.arrayContaining([1700, 1900]));
    expect(s.ageGroups.reduce((n, g) => n + g.count, 0)).toBe(s.byCentury.reduce((n, c) => n + c.withAge, 0));
    expect(s.oldest[0].age).toBeGreaterThan(60);
    expect(s.mostChildren[0].children).toBeGreaterThanOrEqual(2);
  });
});

describe("Jahrestage", () => {
  const model = new GedcomModel(
    parseGedcom(
      [
        "0 HEAD",
        "0 @I1@ INDI", "1 NAME Anna /A/", "1 BIRT", "2 DATE 12 DEC 1900", "1 DEAT", "2 DATE 14 DEC 1980", "1 FAMS @F1@",
        "0 @I2@ INDI", "1 NAME Paul /A/", "1 BIRT", "2 DATE ABT 12 DEC 1899", "1 FAMS @F1@",
        "0 @I3@ INDI", "1 NAME Lea /A/", "1 BIRT", "2 DATE 29 FEB 1904",
        "0 @I4@ INDI", "1 NAME Jul /A/", "1 BIRT", "2 DATE @#DJULIAN@ 30 NOV 1690",
        "0 @F1@ FAM", "1 HUSB @I2@", "1 WIFE @I1@", "1 MARR", "2 DATE 20 DEC 1925",
        "0 TRLR", "",
      ].join("\n"),
    ),
  );

  it("heute vor … Jahren (nur genaue Daten, julianisch umgerechnet)", () => {
    const today = anniversaries(model, new Date(2026, 11, 12));
    // Paul (ABT) zählt nicht, die julianische Geburt fällt auf den 10. Dezember
    expect(today.map((a) => [a.xref, a.label, a.years])).toEqual([["@I1@", "Geburt", 126]]);
  });

  it("nächste Tage inkl. Heirat und Todestag", () => {
    const next = anniversaries(model, new Date(2026, 11, 12), 10);
    expect(next.map((a) => [a.label, a.inDays, a.years])).toEqual([
      ["Geburt", 0, 126],
      ["Tod", 2, 46],
      ["Heirat", 8, 101],
    ]);
  });

  it("29. Februar wird in Nicht-Schaltjahren am 28. gefeiert", () => {
    expect(anniversaries(model, new Date(2027, 1, 28)).map((a) => [a.xref, a.years])).toEqual([["@I3@", 123]]);
  });

  it("julianisches Datum zählt nach gregorianischer Entsprechung", () => {
    // 30. November 1690 jul. = 10. Dezember 1690 greg.
    expect(anniversaries(model, new Date(2026, 11, 10)).map((a) => [a.xref, a.years])).toEqual([["@I4@", 336]]);
  });
});
