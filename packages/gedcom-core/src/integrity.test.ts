import { describe, expect, it } from "vitest";
import { GedcomModel } from "./model";
import { serializeGedcom } from "./serializer";
import { parseGedcom, childValue } from "./parser";
import {
  checkIntegrity,
  findAncestorLoops,
  findInvalidDates,
  importReport,
  integrityKey,
  repairIntegrity,
  setDateValue,
} from "./integrity";
import { loadRealGed, loadSample, loadTestFile, REAL_GED } from "./test-files";
import { addEvent, deleteIndividual, validate } from "./edit";
import { checkPlausibility } from "./plausibility";
import { findGaps } from "./research";
import { livingPersons, privatize } from "./privacy";
import { relationship } from "./relationship";


describe("Ungültige Datumswerte", () => {
  it("findet alle ungültigen Daten mit Vorschlag", () => {
    const { model } = loadTestFile("integritaet.ged");
    const found = findInvalidDates(model).map((d) => [d.recordXref, d.raw, d.suggestion, d.kind]);
    expect(found).toEqual([
      ["@I2@", "UM 1820", "ABT 1820", "date"],
      ["@I3@", "VOR 1830", "BEF 1830", "date"],
      ["@I4@", "MAI 1890", "MAY 1890", "date"],
      ["@I5@", "31 FEB 1890", "(31 FEB 1890)", "phrase"],
      ["@I6@", "tot geboren", "(tot geboren)", "phrase"],
      ["@I7@", "FROM ABT 1670", "(FROM ABT 1670)", "phrase"],
    ]);
    const feb = findInvalidDates(model).find((d) => d.raw === "31 FEB 1890")!;
    expect(feb.reason).toBe("Den 31. Februar 1890 gibt es nicht.");
    expect(feb.label).toBe("Geburt");
    expect(feb.personXref).toBe("@I5@");
  });

  it("Korrektur macht alle Daten gültig", () => {
    const { model } = loadTestFile("integritaet.ged");
    for (const d of findInvalidDates(model)) setDateValue(d.node, d.suggestion);
    expect(findInvalidDates(new GedcomModel(model.file))).toEqual([]);
    expect(childValue(model.individuals.get("@I2@")!.children.find((c) => c.tag === "BIRT")!, "DATE")).toBe("ABT 1820");
  });

  it("Sonderfälle-Datei hat nur gültige Daten", () => {
    expect(findInvalidDates(loadTestFile("sonderfaelle.ged").model)).toEqual([]);
  });

  it("Musterfamilie: genau die 3 eingebauten ungültigen Daten", () => {
    const { model } = loadSample();
    expect(findInvalidDates(model).map((d) => d.raw).sort()).toEqual(["FROM ABT 1805", "tot geboren", "unbekannt"]);
  });
});

describe("Integritätsprüfung", () => {
  const codes = (m: GedcomModel) => checkIntegrity(m).map((i) => `${i.code} ${i.recordXref} ${i.otherXref ?? ""}`.trim());

  it("findet die Ahnenschleife", () => {
    const { model } = loadTestFile("integritaet.ged");
    const loops = findAncestorLoops(model).map((l) => [...l].sort().join(","));
    // Anton ↔ Clara, dazu Ida als ihr eigenes Elternteil (eigener Befund)
    expect(loops.sort()).toEqual(["@I10@", "@I1@,@I3@"]);
    const issue = checkIntegrity(model).find((i) => i.code === "ancestorLoop")!;
    expect(issue.message).toContain("ist Kind von");
    expect(issue.repairLabel).toBeUndefined();
  });

  it("meldet alle eingebauten Fehler", () => {
    const { model } = loadTestFile("integritaet.ged");
    expect(codes(model).sort()).toEqual(
      [
        "ancestorLoop @I1@",
        "famcWithoutChil @I4@ @F3@",
        "chilWithoutFamc @F3@ @I5@",
        "duplicateRef @F3@ @I5@",
        "famsWithoutSpouse @I6@ @F4@",
        "childInOwnFamily @F6@ @I10@",
        "emptyFamily @F5@",
        "missingRecord @I8@ @F99@",
        "missingRecord @I8@ @S99@",
        "missingRecord @I8@ @N99@",
        "missingRecord @I8@ @O99@",
        "unusedRecord @S1@",
        "unusedRecord @N1@",
      ].sort(),
    );
  });

  it("Reparaturen beseitigen alle reparierbaren Befunde", () => {
    const { model } = loadTestFile("integritaet.ged");
    for (const issue of checkIntegrity(model)) {
      expect(repairIntegrity(model, issue)).toBe(issue.repairLabel !== undefined);
    }
    // Ida ist nicht mehr Kind ihrer eigenen Familie: Die besteht jetzt nur noch aus ihr
    const rest = checkIntegrity(model).filter((i) => i.repairLabel);
    expect(rest.map((i) => `${i.code} ${i.recordXref}`)).toEqual(["lonePartner @F6@"]);
    expect(repairIntegrity(model, rest[0])).toBe(true);
    const after = new GedcomModel(model.file);
    // Übrig bleibt nur die Schleife (Handarbeit); Anton verliert dabei nichts.
    expect(codes(after)).toEqual(["ancestorLoop @I1@"]);
    expect(validate(after)).toEqual([]);
    // Partner wurde eingetragen statt Verweis gelöscht (Platz war frei)
    expect(childValue(after.families.get("@F4@")!, "HUSB")).toBe("@I6@");
    // Doppelter CHIL wurde auf einen reduziert
    expect(after.families.get("@F3@")!.children.filter((c) => c.tag === "CHIL")).toHaveLength(2);
  });

  describe("Familie mit nur einer Person", () => {
    const tree = (fam: string, extra = "") =>
      new GedcomModel(
        parseGedcom(`0 HEAD\n0 @I1@ INDI\n1 NAME Robert /Muster/\n1 FAMS @F1@\n0 @I2@ INDI\n1 NAME //\n${extra}0 @F1@ FAM\n1 HUSB @I1@\n${fam}0 TRLR\n`),
      );
    const lone = (m: GedcomModel) => checkIntegrity(m).filter((i) => i.code === "lonePartner");

    it("bleibt nach dem Löschen des unbekannten Partners übrig und lässt sich löschen", () => {
      const model = tree("1 WIFE @I2@\n1 RIN MH:F1\n1 _UID 1\n", "1 FAMS @F1@\n");
      expect(lone(model)).toEqual([]);
      deleteIndividual(model, model.individuals.get("@I2@")!);
      const [issue] = lone(model);
      expect(issue).toMatchObject({ severity: "warning", recordXref: "@F1@", personXref: "@I1@", repairLabel: "Familie löschen" });
      expect(issue.message).toBe("Familie @F1@ besteht nur aus Robert Muster (@I1@) – ohne Partner, Kinder und weitere Angaben.");
      expect(repairIntegrity(model, issue)).toBe(true);
      expect(model.families.size).toBe(0);
      expect(serializeGedcom(model.file)).toBe("0 HEAD\n0 @I1@ INDI\n1 NAME Robert /Muster/\n0 TRLR\n");
    });

    it("mit Kind, Heirat oder Notiz kein Befund, ebenso bei einseitigem Verweis", () => {
      expect(lone(tree(""))).toHaveLength(1);
      expect(lone(tree("1 CHIL @I2@\n", "1 FAMC @F1@\n"))).toEqual([]);
      expect(lone(tree("1 MARR\n2 DATE 1953\n"))).toEqual([]);
      expect(lone(tree("1 NOTE Partnerin unbekannt\n"))).toEqual([]);
      expect(lone(tree("", "1 FAMS @F1@\n"))).toEqual([]);
      expect(lone(tree("", "1 FAMC @F1@\n"))).toEqual([]);
    });

    it("löscht nicht, wenn inzwischen etwas eingetragen wurde", () => {
      const model = tree("");
      const [issue] = lone(model);
      addEvent(model.families.get("@F1@")!, "MARR");
      expect(repairIntegrity(model, issue)).toBe(false);
      expect(model.families.size).toBe(1);
    });
  });

  it("Schlüssel sind eindeutig", () => {
    const { model } = loadTestFile("integritaet.ged");
    const keys = checkIntegrity(model).map(integrityKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("Sonderfälle-Datei ist strukturell sauber", () => {
    expect(codes(loadTestFile("sonderfaelle.ged").model)).toEqual(["unusedRecord @S2@"]);
  });

  it("Musterfamilie ist strukturell sauber", () => {
    expect(codes(loadSample().model)).toEqual([]);
  });

  it.skipIf(!REAL_GED)("eigene Datei (STEMMLY_REAL_GED): Prüfung läuft schnell", () => {
    const { model } = loadRealGed();
    const t = performance.now();
    checkIntegrity(model);
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe("Ansichten-Logik übersteht Ahnenschleifen", () => {
  it("Auswertungen terminieren", () => {
    const { model } = loadTestFile("integritaet.ged");
    expect(() => checkPlausibility(model)).not.toThrow();
    expect(() => findGaps(model)).not.toThrow();
    expect(() => livingPersons(model)).not.toThrow();
    expect(() => privatize(model, { mode: "anonymize" } as never)).not.toThrow();
    expect(() => relationship(model, "@I1@", "@I3@")).not.toThrow();
    expect(() => relationship(model, "@I1@", "@I10@")).not.toThrow();
  });
});

describe("Importbericht", () => {
  it("fasst die Datei zusammen", () => {
    const r = importReport(loadTestFile("integritaet.ged").model);
    expect(r).toMatchObject({ individuals: 10, families: 6, invalidDates: 6, sourceSystem: "STAMMBAUM-TEST" });
    expect(r.integrityErrors).toBeGreaterThan(0);
  });

  it("zählt Herstellertags", () => {
    const r = importReport(loadTestFile("sonderfaelle.ged").model);
    expect(r.vendorTags).toEqual([["_UID", 1], ["_RUFNAME", 1], ["_PRIMARY", 1]]);
    expect(r.sourceSystem).toBe("Testdaten Sonderfälle");
  });

  it("Round-Trip bleibt nach der Prüfung unverändert", () => {
    const { text, model } = loadTestFile("sonderfaelle.ged");
    importReport(model);
    expect(serializeGedcom(model.file)).toBe(text);
  });
});
