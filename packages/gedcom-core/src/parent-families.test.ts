import { describe, expect, it } from "vitest";
import { loadTestFile } from "./test-files";
import { GedcomModel } from "./model";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { relationship } from "./relationship";
import { checkPlausibility } from "./plausibility";
import { checkIntegrity, repairIntegrity } from "./integrity";
import { ancestorEntries } from "./reports";
import { addEvent, linkChild, setAdoptionFamily, setPedigree, setPreferredParentFamily, unlinkChild } from "./edit";

const xrefs = (nodes: { xref?: string }[]) => nodes.map((n) => n.xref);

describe("Mehrere Elternfamilien", () => {
  it("liest Art und Vorrang (PEDI, _PRIMARY)", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const maria = model.individuals.get("@I5@")!;
    expect(model.parentFamiliesOf(maria).map((p) => [p.fam.xref, p.pedi, p.primary])).toEqual([
      ["@F2@", "birth", false],
      ["@F3@", "adopted", true],
    ]);
    expect(xrefs(model.parentsOf(maria))).toEqual(["@I7@", "@I8@"]); // bevorzugt: Adoptiveltern
    expect(xrefs(model.parentsOf(maria, "birth"))).toEqual(["@I3@", "@I6@"]);
    expect(xrefs(model.siblingsOf(maria, "birth"))).toEqual(["@I10@"]);
    expect(xrefs(model.parentsOf(maria, "preferred", "@F2@"))).toEqual(["@I3@", "@I6@"]); // Umschalter
    const lena = model.individuals.get("@I9@")!;
    expect(model.pedigreeIn(lena, "@F3@")).toBe("foster");
    expect(xrefs(model.parentsOf(lena))).toEqual(["@I7@", "@I8@"]);
    expect(model.parentsOf(lena, "birth")).toEqual([]);
  });

  it("ADOP-Ereignis ohne PEDI zählt als Adoption", () => {
    const text = [
      "0 HEAD", "0 @I1@ INDI", "1 NAME Kind /A/", "1 ADOP", "2 FAMC @F2@", "1 FAMC @F1@", "1 FAMC @F2@",
      "0 @F1@ FAM", "1 CHIL @I1@", "0 @F2@ FAM", "1 CHIL @I1@", "0 TRLR", "",
    ].join("\n");
    const model = new GedcomModel(parseGedcom(text));
    expect(model.parentFamiliesOf(model.individuals.get("@I1@")!).map((p) => p.pedi)).toEqual(["birth", "adopted"]);
  });

  it("Verwandtschaft: leiblich vs. Adoptiv-/Pflegeverhältnis", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(relationship(model, "@I5@", "@I3@").label).toBe("Vater");
    expect(relationship(model, "@I5@", "@I7@")).toMatchObject({ kind: "social", label: "Adoptivvater", pedigree: "adopted" });
    expect(relationship(model, "@I5@", "@I8@").label).toBe("Adoptivmutter");
    expect(relationship(model, "@I7@", "@I5@").label).toBe("Adoptivtochter");
    expect(relationship(model, "@I7@", "@I9@").label).toBe("Pflegetochter");
    expect(relationship(model, "@I5@", "@I10@").label).toBe("Geschwister");
    expect(relationship(model, "@I5@", "@I9@").label).toBe("Adoptivschwester");
    // Großvater über die Adoptivfamilie gibt es nicht, aber über die leibliche
    expect(relationship(model, "@I5@", "@I1@").label).toBe("Großvater");
  });

  it("Plausibilität prüft Elternalter nur bei leiblichen Kindern", () => {
    const text = [
      "0 HEAD",
      "0 @I1@ INDI", "1 NAME Mutter /A/", "1 SEX F", "1 BIRT", "2 DATE 1800", "1 FAMS @F1@",
      "0 @I2@ INDI", "1 NAME Kind /A/", "1 BIRT", "2 DATE 1862", "1 FAMC @F1@", "2 PEDI adopted",
      "0 @I3@ INDI", "1 NAME Kind2 /A/", "1 BIRT", "2 DATE 1863", "1 FAMC @F1@",
      "0 @F1@ FAM", "1 WIFE @I1@", "1 CHIL @I2@", "1 CHIL @I3@", "0 TRLR", "",
    ].join("\n");
    const model = new GedcomModel(parseGedcom(text));
    const old = checkPlausibility(model).filter((i) => i.code === "parentTooOld").map((i) => i.xref);
    expect(old).toEqual(["@I3@"]);
  });

  it("Ahnenliste folgt den leiblichen Eltern", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(ancestorEntries(model, "@I5@", 2).map((e) => [e.number, e.xref])).toEqual([
      [1, "@I5@"], [2, "@I3@"], [3, "@I6@"],
    ]);
  });
});

describe("Elternfamilien bearbeiten", () => {
  it("zweite Elternfamilie mit Art; Vorrang; Lösen", () => {
    const { model, file } = loadTestFile("sonderfaelle.ged");
    const peter = model.individuals.get("@I3@")!;
    const f3 = model.families.get("@F3@")!;
    linkChild(f3, peter, "foster");
    expect(model.parentFamiliesOf(peter).map((p) => [p.fam.xref, p.pedi])).toEqual([
      ["@F1@", "birth"],
      ["@F3@", "foster"],
    ]);
    setPedigree(peter, "@F3@", "adopted");
    setPreferredParentFamily(peter, "@F3@");
    expect(xrefs(model.parentsOf(peter))).toEqual(["@I7@", "@I8@"]);
    expect(serializeGedcom(file)).toContain("1 FAMC @F1@\n1 FAMC @F3@\n2 PEDI adopted\n2 _PRIMARY Y\n");
    setPreferredParentFamily(peter, "@F1@");
    expect(serializeGedcom(file)).toContain("1 FAMC @F1@\n2 _PRIMARY Y\n1 FAMC @F3@\n2 PEDI adopted\n");
    unlinkChild(f3, peter);
    expect(model.parentFamiliesOf(peter).map((p) => p.fam.xref)).toEqual(["@F1@"]);
    expect(model.childrenIn(f3).map((c) => c.xref)).not.toContain("@I3@");
  });

  it("ADOP-Ereignis mit Adoptivfamilie", () => {
    const { model, file } = loadTestFile("sonderfaelle.ged");
    const lena = model.individuals.get("@I9@")!;
    const ev = addEvent(lena, "ADOP");
    setAdoptionFamily(ev, "@F3@", "WIFE");
    expect(serializeGedcom(file)).toContain("1 ADOP\n2 FAMC @F3@\n3 ADOP WIFE\n");
    setAdoptionFamily(ev, undefined);
    expect(serializeGedcom(file)).toContain("2 PEDI foster\n1 ADOP\n0 @I10@ INDI");
  });

  it("Integrität: mehrere leibliche/bevorzugte Familien, Adoption ohne Familie", () => {
    const text = [
      "0 HEAD", "0 @I1@ INDI", "1 NAME Kind /A/",
      "1 FAMC @F1@", "2 _PRIMARY Y", "1 FAMC @F2@", "2 _PRIMARY Y", "2 PEDI step",
      "1 ADOP", "2 FAMC @F3@",
      "0 @F1@ FAM", "1 CHIL @I1@", "0 @F2@ FAM", "1 CHIL @I1@", "0 @F3@ FAM", "1 HUSB @I2@",
      "0 @I2@ INDI", "1 NAME Vater /B/", "1 FAMS @F3@", "0 TRLR", "",
    ].join("\n");
    const model = new GedcomModel(parseGedcom(text));
    const codes = checkIntegrity(model).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(["invalidPedigree", "multipleBirthFamilies", "multiplePrimary", "adoptionFamilyMismatch"]));
    for (const issue of checkIntegrity(model).filter((i) => i.repairLabel)) repairIntegrity(model, issue);
    const after = checkIntegrity(model).map((i) => i.code);
    expect(after).not.toContain("multiplePrimary");
    expect(after).not.toContain("adoptionFamilyMismatch");
    expect(model.pedigreeIn(model.individuals.get("@I1@")!, "@F3@")).toBe("adopted");
  });
});
