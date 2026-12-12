import { describe, expect, it } from "vitest";
import { loadTestFile } from "./test-files";
import {
  addAssociation,
  associationLabel,
  associationsOf,
  associationsTo,
  inverseAssociationLabel,
  removeAssociation,
  setAssociationRela,
} from "./associations";
import { addEvent, deleteIndividual, setEventFields } from "./edit";
import { eventsOf, EVENT_LABELS_DE, FAMILY_EVENT_TAGS, INDIVIDUAL_EVENT_TAGS } from "./model";
import { relationship } from "./relationship";
import { mergeIndividuals } from "./merge";
import { serializeGedcom } from "./serializer";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";
import { checkIntegrity } from "./integrity";

describe("Beziehungen (ASSO/RELA)", () => {
  it("liest Paten in beide Richtungen", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const peter = model.individuals.get("@I3@")!;
    const [a] = associationsOf(model, peter);
    expect(a.targetXref).toBe("@I4@");
    expect(associationLabel(a)).toBe("Taufpate");
    const back = associationsTo(model, "@I4@");
    expect(back.map((b) => [b.owner.xref, inverseAssociationLabel(b)])).toEqual([["@I3@", "Taufpate von"]]);
  });

  it("anlegen, Rolle ändern, entfernen", () => {
    const { model, file } = loadTestFile("sonderfaelle.ged");
    const eva = model.individuals.get("@I6@")!;
    const node = addAssociation(eva, "@I7@", "Trauzeuge");
    expect(serializeGedcom(file)).toContain("1 FAMS @F2@\n1 ASSO @I7@\n2 RELA Trauzeuge\n");
    setAssociationRela(node, "Trauzeugin");
    expect(associationsOf(model, eva)[0].rela).toBe("Trauzeugin");
    setAssociationRela(node, "");
    expect(associationLabel(associationsOf(model, eva)[0])).toBe("Bezugsperson");
    removeAssociation(eva, node);
    expect(associationsOf(model, eva)).toEqual([]);
  });

  it("ASSO an einem Ereignis wird mit Zusammenhang gelesen", () => {
    const text = [
      "0 HEAD", "0 @I1@ INDI", "1 NAME Kind /A/", "1 BAPM", "2 DATE 1800", "2 ASSO @I2@", "3 RELA Taufpate",
      "0 @I2@ INDI", "1 NAME Pate /B/", "0 TRLR", "",
    ].join("\n");
    const model = new GedcomModel(parseGedcom(text));
    const [a] = associationsOf(model, model.individuals.get("@I1@")!);
    expect(a).toMatchObject({ targetXref: "@I2@", rela: "Taufpate", context: "Taufe" });
    removeAssociation(model.individuals.get("@I1@")!, a.node);
    expect(associationsOf(model, model.individuals.get("@I1@")!)).toEqual([]);
  });

  it("Verwandtschaftsrechner ignoriert ASSO", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(relationship(model, "@I3@", "@I4@").kind).toBe("none");
  });

  it("Löschen einer Person entfernt Verweise auf sie; Zusammenführen schreibt sie um", () => {
    const { model, file } = loadTestFile("sonderfaelle.ged");
    deleteIndividual(model, model.individuals.get("@I4@")!);
    expect(serializeGedcom(file)).not.toContain("ASSO @I4@");
    expect(checkIntegrity(model).filter((i) => i.code === "missingRecord")).toEqual([]);

    const m2 = loadTestFile("sonderfaelle.ged").model;
    expect(mergeIndividuals(m2, "@I7@", "@I4@")).toBe(true);
    expect(associationsOf(m2, m2.individuals.get("@I3@")!)[0].targetXref).toBe("@I7@");
  });
});

describe("Ereignistypen", () => {
  it("deutsche Bezeichnungen und Zuordnung Person/Familie", () => {
    expect(EVENT_LABELS_DE.CONF).toBe("Konfirmation/Firmung");
    expect(EVENT_LABELS_DE.FCOM).toBe("Erstkommunion");
    expect(EVENT_LABELS_DE.MARB).toBe("Aufgebot");
    expect(FAMILY_EVENT_TAGS).toContain("ENGA");
    expect(INDIVIDUAL_EVENT_TAGS).not.toContain("MARR");
    expect(INDIVIDUAL_EVENT_TAGS).toContain("ADOP");
  });

  it("Familienereignis anlegen; EVEN-Beschreibung steht in TYPE", () => {
    const { model, file } = loadTestFile("sonderfaelle.ged");
    const fam = model.families.get("@F2@")!;
    const enga = addEvent(fam, "ENGA");
    setEventFields(enga, { date: "ABT 1749", place: "Lahr" });
    const even = addEvent(fam, "EVEN");
    setEventFields(even, { detail: "Hofübergabe", date: "1770" });
    expect(eventsOf(fam).map((e) => [e.label, e.detail, e.dateText])).toEqual([
      ["Verlobung", undefined, "um 1749"],
      ["Heirat", undefined, "1750"],
      ["Ereignis", "Hofübergabe", "1770"],
    ]);
    expect(serializeGedcom(file)).toContain("1 EVEN\n2 TYPE Hofübergabe\n2 DATE 1770\n");
  });
});
