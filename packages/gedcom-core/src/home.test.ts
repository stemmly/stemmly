import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { homeXrefOf, setHomePerson, storedHomeXref } from "./home";
import { deleteIndividual } from "./edit";
import { mergeIndividuals } from "./merge";
import { subsetGedcom } from "./filters";
import { ancestorNumbers } from "./reports";
import { importGrampsXml } from "./gramps";
import { exportGedcom7 } from "./gedcom7-export";
import { importGedcom7 } from "./gedcom7";

// Großeltern I1+I2 (F1) → Vater I3; I3+I4 (F2) → Kind I5; I6 ohne Verbindung
const TREE =
  "0 @I1@ INDI\n1 NAME Karl /Probe/\n1 SEX M\n1 FAMS @F1@\n" +
  "0 @I2@ INDI\n1 NAME Anna /Probe/\n1 SEX F\n1 FAMS @F1@\n" +
  "0 @I3@ INDI\n1 NAME Jonas /Probe/\n1 SEX M\n1 FAMC @F1@\n1 FAMS @F2@\n" +
  "0 @I4@ INDI\n1 NAME Lena /Muster/\n1 SEX F\n1 FAMS @F2@\n" +
  "0 @I5@ INDI\n1 NAME Mia /Probe/\n1 SEX F\n1 FAMC @F2@\n" +
  "0 @I6@ INDI\n1 NAME Otto /Fremd/\n" +
  "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@\n" +
  "0 @F2@ FAM\n1 HUSB @I3@\n1 WIFE @I4@\n1 CHIL @I5@\n";

const model = (head = "") => new GedcomModel(parseGedcom(`0 HEAD\n1 CHAR UTF-8\n${head}${TREE}0 TRLR\n`));

describe("Hauptperson", () => {
  it("nimmt ohne Angabe die erste Person der Datei", () => {
    const m = model();
    expect(storedHomeXref(m)).toBeNull();
    expect(homeXrefOf(m)).toBe("@I1@");
  });

  it("liest _ROOT aus dem Dateikopf, Verweise ins Leere zählen nicht", () => {
    expect(homeXrefOf(model("1 _ROOT @I5@\n"))).toBe("@I5@");
    expect(homeXrefOf(model("1 _ROOT @I99@\n"))).toBe("@I1@");
  });

  it("schreibt, ändert und entfernt _ROOT am Ende des Kopfs", () => {
    const m = model();
    expect(setHomePerson(m.file, "@I5@")).toBe(true);
    expect(serializeGedcom(m.file)).toContain("0 HEAD\n1 CHAR UTF-8\n1 _ROOT @I5@\n0 @I1@ INDI");
    setHomePerson(m.file, "@I3@");
    expect(serializeGedcom(m.file).match(/_ROOT/g)).toHaveLength(1);
    expect(homeXrefOf(m)).toBe("@I3@");
    setHomePerson(m.file, null);
    expect(serializeGedcom(m.file)).not.toContain("_ROOT");
  });

  it("übernimmt das Zeilenende der Datei", () => {
    const m = new GedcomModel(parseGedcom(`0 HEAD\r\n1 CHAR UTF-8\r\n0 @I1@ INDI\r\n0 TRLR\r\n`));
    setHomePerson(m.file, "@I1@");
    expect(serializeGedcom(m.file)).toContain("1 _ROOT @I1@\r\n");
  });

  it("entfällt beim Löschen der Person, folgt beim Zusammenführen", () => {
    const m = model("1 _ROOT @I5@\n");
    deleteIndividual(m, m.individual("@I5@")!);
    expect(serializeGedcom(m.file)).not.toContain("_ROOT");

    const n = model("1 _ROOT @I6@\n");
    mergeIndividuals(n, "@I5@", "@I6@");
    expect(storedHomeXref(new GedcomModel(n.file))).toBe("@I5@");
  });

  it("bleibt im Ausschnitt nur, wenn die Person dabei ist", () => {
    const m = model("1 _ROOT @I5@\n");
    expect(subsetGedcom(m, new Set(["@I3@", "@I4@", "@I5@"])).text).toContain("1 _ROOT @I5@");
    expect(subsetGedcom(m, new Set(["@I1@", "@I2@", "@I3@"])).text).not.toContain("_ROOT");
  });

  it("bleibt beim Export als GEDCOM 7 und zurück erhalten", () => {
    const out = exportGedcom7(serializeGedcom(model("1 _ROOT @I5@\n").file));
    expect(out.gedcom).toMatch(/1 _ROOT @I5@/);
    const back = new GedcomModel(parseGedcom(importGedcom7(out.gedcom).gedcom));
    expect(storedHomeXref(back)).toBe("@I5@");
  });

  it("übernimmt die Hauptperson aus Gramps", () => {
    const xml = readFileSync(resolve(__dirname, "../../../testdata/gramps-beispiel.gramps.xml"), "utf8");
    const r = importGrampsXml(xml.replace("<people>", '<people home="_i3">'));
    expect(homeXrefOf(new GedcomModel(parseGedcom(r.gedcom)))).toBe("@I0003@");
    expect(importGrampsXml(xml).gedcom).not.toContain("_ROOT");
  });
});

describe("ancestorNumbers", () => {
  it("nummeriert nach Kekulé ab der Hauptperson", () => {
    const nums = ancestorNumbers(model(), "@I5@");
    expect(Object.fromEntries(nums)).toEqual({
      "@I5@": [1],
      "@I3@": [2],
      "@I4@": [3],
      "@I1@": [4],
      "@I2@": [5],
    });
    expect(nums.has("@I6@")).toBe(false);
  });

  it("führt bei Ahnenschwund alle Nummern auf", () => {
    // Eltern I3+I4 sind Cousins: beide stammen von F1 (I1+I2) ab
    const m = new GedcomModel(
      parseGedcom(
        "0 HEAD\n" +
          "0 @I1@ INDI\n1 SEX M\n1 FAMS @F1@\n0 @I2@ INDI\n1 SEX F\n1 FAMS @F1@\n" +
          "0 @I3@ INDI\n1 SEX M\n1 FAMC @F1@\n1 FAMS @F3@\n0 @I4@ INDI\n1 SEX F\n1 FAMC @F1@\n1 FAMS @F3@\n" +
          "0 @I5@ INDI\n1 FAMC @F3@\n" +
          "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@\n1 CHIL @I4@\n" +
          "0 @F3@ FAM\n1 HUSB @I3@\n1 WIFE @I4@\n1 CHIL @I5@\n0 TRLR\n",
      ),
    );
    const nums = ancestorNumbers(m, "@I5@");
    expect(nums.get("@I1@")).toEqual([4, 6]);
    expect(nums.get("@I2@")).toEqual([5, 7]);
  });
});
