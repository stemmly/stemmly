import { describe, expect, it } from "vitest";
import { loadTestFile } from "./test-files";
import { sexOf, SEX_LABELS_DE } from "./model";
import { setSex } from "./edit";
import { findGaps } from "./research";
import { relationship } from "./relationship";
import { checkPlausibility } from "./plausibility";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";
import { findDuplicates } from "./duplicates";

describe("Geschlecht „unbekannt“ (SEX U)", () => {
  it("sexOf erkennt U, Kleinschreibung und fehlende Angabe", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(sexOf(model.individuals.get("@I10@")!)).toBe("U");
    expect(sexOf(model.individuals.get("@I5@")!)).toBe("F");
    expect(SEX_LABELS_DE.U).toBe("unbekannt");
    const indi = model.individuals.get("@I10@")!;
    setSex(indi, "M");
    expect(sexOf(indi)).toBe("M");
    setSex(indi, "U");
    expect(sexOf(indi)).toBe("U");
    setSex(indi, undefined);
    expect(sexOf(indi)).toBeUndefined();
  });

  it("U ist keine Lücke „Geschlecht fehlt“", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const gaps = findGaps(model).filter((g) => g.category === "noSex").map((g) => g.xref);
    expect(gaps).not.toContain("@I10@");
  });

  it("Verwandtschaft geschlechtsneutral", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(relationship(model, "@I5@", "@I10@").label).toBe("Geschwister");
    expect(relationship(model, "@I3@", "@I10@").label).toBe("Kind");
  });

  it("Plausibilität: U löst keine Partner-Geschlechtsregel aus", () => {
    const text = [
      "0 HEAD", "1 CHAR UTF-8",
      "0 @I1@ INDI", "1 NAME A /X/", "1 SEX U", "1 FAMS @F1@",
      "0 @I2@ INDI", "1 NAME B /X/", "1 SEX U", "1 FAMS @F1@",
      "0 @F1@ FAM", "1 HUSB @I1@", "1 WIFE @I2@",
      "0 TRLR", "",
    ].join("\n");
    const model = new GedcomModel(parseGedcom(text));
    const codes = checkPlausibility(model).map((i) => i.code);
    expect(codes).not.toContain("husbandFemale");
    expect(codes).not.toContain("wifeMale");
  });

  it("Duplikate: unbekannt schließt männlich nicht aus", () => {
    const text = [
      "0 HEAD", "1 CHAR UTF-8",
      "0 @I1@ INDI", "1 NAME Johann /Brenner/", "1 SEX M", "1 BIRT", "2 DATE 3 MAR 1690",
      "0 @I2@ INDI", "1 NAME Johann /Brenner/", "1 SEX U", "1 BIRT", "2 DATE 3 MAR 1690",
      "0 @I3@ INDI", "1 NAME Johann /Brenner/", "1 SEX F", "1 BIRT", "2 DATE 3 MAR 1690",
      "0 TRLR", "",
    ].join("\n");
    const model = new GedcomModel(parseGedcom(text));
    const pairs = findDuplicates(model).map((d) => [d.a, d.b].sort().join("|"));
    expect(pairs).toContain("@I1@|@I2@");
    expect(pairs).toContain("@I2@|@I3@");
    expect(pairs).not.toContain("@I1@|@I3@");
  });
});
