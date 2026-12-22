import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";
import { dateRange } from "./lifedates";
import { parseGedcomDate } from "./dates";
import { findGaps } from "./research";
import { checkPlausibility } from "./plausibility";
import { loadRealGed, loadSample, REAL_GED } from "./test-files";

/** Baut eine Testdatei aus GEDCOM-Zeilen (ohne HEAD/TRLR). */
function ged(lines: string[]): GedcomModel {
  return new GedcomModel(parseGedcom(["0 HEAD", ...lines, "0 TRLR"].join("\r\n")));
}

describe("lifedates: Intervalle", () => {
  it("Jahr, Monat, Tag und Qualifizierer", () => {
    expect(dateRange(parseGedcomDate("1900"))).toEqual({ min: 1900, max: 1901 });
    expect(dateRange(parseGedcomDate("ABT 1900"))).toEqual({ min: 1898, max: 1903 });
    expect(dateRange(parseGedcomDate("BEF 1900"))!.min).toBe(-Infinity);
    expect(dateRange(parseGedcomDate("AFT 1900"))!.max).toBe(Infinity);
    expect(dateRange(parseGedcomDate("BET 1900 AND 1910"))).toEqual({ min: 1900, max: 1911 });
    const d = dateRange(parseGedcomDate("15 MAR 1900"))!;
    expect(d.min).toBeGreaterThan(1900.16);
    expect(d.max - d.min).toBeCloseTo(1 / 365);
    expect(dateRange(parseGedcomDate("unbekannt"))).toBeUndefined();
  });
});

describe("research: Lücken", () => {
  const model = ged([
    "0 @I1@ INDI", "1 NAME Anna /Alt/", "1 SEX F", "1 BIRT", "2 DATE 1850", "1 FAMS @F1@",
    "0 @I2@ INDI", "1 NAME /Ohne/", "1 FAMC @F1@", "1 SOUR @S1@",
    "0 @I3@ INDI", "1 NAME Karl /Kind/", "1 SEX M", "1 BIRT", "2 DATE 3 MAR 1990", "2 PLAC Münster", "1 FAMC @F1@",
    "0 @F1@ FAM", "1 WIFE @I1@", "1 CHIL @I2@", "1 CHIL @I3@", "1 MARR", "2 DATE ABT 1875",
    "0 @S1@ SOUR", "1 TITL Kirchenbuch",
  ]);
  const gaps = findGaps(model, 2026);
  const of = (xref: string) => gaps.filter((g) => g.xref === xref).map((g) => g.category).sort();

  it("findet die erwarteten Kategorien", () => {
    expect(of("@I1@")).toEqual(["imprecise", "imprecise", "noDeath", "noParents", "noPlace", "noPlace", "noSource", "uncited", "uncited"]);
    expect(of("@I2@")).toEqual(["noBirth", "noName", "noSex"]);
    expect(of("@I3@")).toEqual(["noSource", "uncited"]);
  });

  it("liefert lesbare Details", () => {
    const d = gaps.filter((g) => g.xref === "@I1@" && g.category === "imprecise").map((g) => g.detail);
    expect(d).toContain("Geburt: 1850");
    expect(d).toContain("Heirat: um 1875");
  });
});

describe("plausibility: Befunde", () => {
  const model = ged([
    "0 @I1@ INDI", "1 NAME Vater /Test/", "1 SEX M", "1 BIRT", "2 DATE 1800", "1 DEAT", "2 DATE 1850", "1 FAMS @F1@",
    "0 @I2@ INDI", "1 NAME Mutter /Test/", "1 SEX F", "1 BIRT", "2 DATE 1830", "1 DEAT", "2 DATE 1860", "1 FAMS @F1@",
    // 10 Jahre nach Mutter geboren → Mutter zu jung
    "0 @I3@ INDI", "1 NAME Früh /Test/", "1 SEX M", "1 BIRT", "2 DATE 10 JAN 1840", "1 FAMC @F1@",
    // nach dem Tod der Mutter geboren
    "0 @I4@ INDI", "1 NAME Spät /Test/", "1 SEX F", "1 BIRT", "2 DATE 1862", "1 FAMC @F1@",
    // 5 Monate nach I3
    "0 @I5@ INDI", "1 NAME Knapp /Test/", "1 SEX F", "1 BIRT", "2 DATE 10 JUN 1840", "1 FAMC @F1@",
    // Tod vor Geburt; Taufe vor Geburt
    "0 @I6@ INDI", "1 NAME Kaputt /Test/", "1 BIRT", "2 DATE 1900", "1 CHR", "2 DATE 1899", "1 DEAT", "2 DATE 1890",
    // ungenau: um 1840 und Mutter um 1830 → kein Befund
    "0 @I7@ INDI", "1 NAME Ungenau /Test/", "1 BIRT", "2 DATE ABT 1843", "1 FAMC @F1@",
    "0 @F1@ FAM", "1 HUSB @I1@", "1 WIFE @I2@", "1 CHIL @I3@", "1 CHIL @I4@", "1 CHIL @I5@", "1 CHIL @I7@",
    "1 MARR", "2 DATE 1835",
  ]);
  const issues = checkPlausibility(model);
  const codes = (xref: string) => issues.filter((i) => i.xref === xref).map((i) => i.code).sort();

  it("erkennt Widersprüche", () => {
    expect(codes("@I3@")).toEqual(["parentTooYoung"]);
    expect(codes("@I4@")).toEqual(["bornAfterParentDeath", "bornAfterParentDeath"]);
    expect(codes("@I5@")).toEqual(["parentTooYoung", "siblingsTooClose"]);
    expect(codes("@I6@")).toEqual(["baptismBeforeBirth", "deathBeforeBaptism", "deathBeforeBirth"]);
    expect(codes("@I2@")).toEqual(["marriageTooYoung"]);
  });

  it("schlägt bei ungenauen Daten nur an, wenn der Widerspruch sicher ist", () => {
    // Mutter 1830, Kind um 1843 (1841–1846) → 11–16 Jahre: nicht sicher zu jung
    expect(codes("@I7@")).toEqual([]);
  });

  it("formuliert deutsche Meldungen mit Namen", () => {
    const m = issues.find((i) => i.xref === "@I3@")!.message;
    expect(m).toMatch(/^Mutter Mutter Test war bei der Geburt höchstens 10 Jahre alt\.$/);
  });
});

describe("Analyse der Musterfamilie", () => {
  const { model } = loadSample();
  it("findet genau die eingebauten Lücken und Befunde", () => {
    const gaps = findGaps(model, 2026);
    const count = (c: string) => gaps.filter((g) => g.category === c).length;
    expect(count("noBirth")).toBe(23);
    expect(count("noDeath")).toBe(4);
    expect(count("noParents")).toBe(77);
    expect(count("noName")).toBe(1); // Totgeburt ohne Vornamen
    const issues = checkPlausibility(model, { now: 2026 });
    expect(issues.map((i) => `${i.code} ${i.xref}`).sort()).toEqual([
      "baptismBeforeBirth @I500086@",
      "bornAfterParentDeath @I500052@",
      "spouseAgeGap @I500260@", // Otto Busch, 34 Jahre älter als Gertrud Wegener
    ]);
  });
});

describe.skipIf(!REAL_GED)("Analyse der eigenen Datei (STEMMLY_REAL_GED)", () => {
  const { model } = REAL_GED ? loadRealGed() : loadSample();
  it("läuft schnell", () => {
    const t = performance.now();
    const gaps = findGaps(model, 2026);
    const issues = checkPlausibility(model);
    const ms = performance.now() - t;
    expect(ms).toBeLessThan(500);
    const count = (c: string) => gaps.filter((g) => g.category === c).length;
    console.log(
      `Lücken: ${gaps.length} (${["noBirth", "noParents", "noDeath", "imprecise", "noPlace", "noSource", "noName", "noSex"]
        .map((c) => `${c}=${count(c)}`)
        .join(", ")}); Befunde: ${issues.length} (${[...new Set(issues.map((i) => i.code))]
        .map((c) => `${c}=${issues.filter((i) => i.code === c).length}`)
        .join(", ")}) in ${ms.toFixed(0)} ms`,
    );
  });
});

describe("plausibility: erweiterte Regeln und Einstellungen", () => {
  const model = ged([
    // Bestattung vor Taufe und vor Geburt; Ereignis in der Zukunft
    "0 @I1@ INDI", "1 NAME Bestattung /Früh/", "1 SEX M", "1 BIRT", "2 DATE 1900", "1 CHR", "2 DATE 1901",
    "1 BURI", "2 DATE 1899", "1 FAMS @F1@", "1 FAMS @F2@", "1 FAMS @F3@",
    // Bestattung 2 Jahre nach dem Tod
    "0 @I2@ INDI", "1 NAME Bestattung /Spät/", "1 SEX F", "1 BIRT", "2 DATE 1850", "1 DEAT", "2 DATE 3 MAR 1900",
    "1 BURI", "2 DATE 1902", "1 FAMS @F1@",
    // Ehemann weiblich, Altersunterschied 40, gleicher Nachname, späte Heirat
    "0 @I3@ INDI", "1 NAME Erna /Früh/", "1 SEX F", "1 BIRT", "2 DATE 1860", "1 FAMS @F2@",
    "0 @I4@ INDI", "1 NAME Kind /Früh/", "1 BIRT", "2 DATE 1880", "1 FAMC @F2@",
    "0 @I5@ INDI", "1 NAME Zukunft /Test/", "1 BIRT", "2 DATE 2999",
    "0 @F1@ FAM", "1 HUSB @I1@", "1 WIFE @I2@",
    "0 @F2@ FAM", "1 HUSB @I3@", "1 WIFE @I1@", "1 CHIL @I4@", "1 MARR", "2 DATE 1935",
    "0 @F3@ FAM", "1 HUSB @I1@",
  ]);
  const codesOf = (issues: ReturnType<typeof checkPlausibility>, xref: string) =>
    issues.filter((i) => i.xref === xref).map((i) => i.code).sort();

  it("findet die neuen Befunde mit Standardgrenzen", () => {
    const issues = checkPlausibility(model, { now: 2026 });
    // Bestattung 1899 gilt ersatzweise als Tod → auch Tod vor Geburt und Heirat danach
    expect(codesOf(issues, "@I1@")).toEqual([
      "burialBeforeBaptism", "burialBeforeBirth", "deathBeforeBirth", "husbandFemale", "marriageAfterDeath", "spouseAgeGap",
    ]);
    expect(codesOf(issues, "@I2@")).toEqual(["burialLongAfterDeath"]);
    expect(codesOf(issues, "@I3@")).toEqual(["husbandFemale", "marriageTooOld", "spouseAgeGap"]);
    expect(codesOf(issues, "@I5@")).toEqual(["futureEvent"]);
    expect(issues.find((i) => i.code === "spouseAgeGap" && i.xref === "@I3@")!.message).toMatch(/mindestens 39 Jahre/);
  });

  it("standardmäßig aus: gleicher Nachname, Geburt vor Heirat", () => {
    const issues = checkPlausibility(model, { now: 2026, enabled: { sameSurname: true, bornBeforeMarriage: true } });
    expect(codesOf(issues, "@I3@")).toContain("sameSurname");
    expect(codesOf(issues, "@I4@")).toContain("bornBeforeMarriage");
  });

  it("Grenzwerte und Regeln sind einstellbar", () => {
    const issues = checkPlausibility(model, {
      now: 2026,
      limits: { spouseAgeGap: 50, maxMarriages: 2, burialDelayDays: 1000 },
      enabled: { husbandFemale: false },
    });
    expect(codesOf(issues, "@I1@")).toEqual([
      "burialBeforeBaptism", "burialBeforeBirth", "deathBeforeBirth", "marriageAfterDeath", "marriedOften",
    ]);
    expect(codesOf(issues, "@I2@")).toEqual([]);
    expect(codesOf(issues, "@I3@")).toEqual(["marriageTooOld"]);
  });

  it("Spielraum für ungenaue Daten wirkt", () => {
    const m = ged([
      "0 @I1@ INDI", "1 NAME Mutter /M/", "1 SEX F", "1 BIRT", "2 DATE 1830", "1 FAMS @F1@",
      "0 @I2@ INDI", "1 NAME Kind /M/", "1 BIRT", "2 DATE ABT 1840", "1 FAMC @F1@",
      "0 @F1@ FAM", "1 WIFE @I1@", "1 CHIL @I2@",
    ]);
    // ±2 Jahre: Mutter höchstens 13 → nicht sicher zu jung; ±0: höchstens 11 → zu jung
    expect(checkPlausibility(m).map((i) => i.code)).toEqual([]);
    expect(checkPlausibility(m, { limits: { approxYears: 0 } }).map((i) => i.code)).toEqual(["parentTooYoung"]);
  });

  it("ungültige Grenzwerte werden ignoriert", () => {
    const issues = checkPlausibility(model, { now: 2026, limits: { spouseAgeGap: -5, maxAge: Number.NaN } as never });
    expect(codesOf(issues, "@I3@")).toContain("spouseAgeGap");
  });
});
