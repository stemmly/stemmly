import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { changeDateOf, gedcomDateTime, recentlyChanged, recordSnapshot, stampChanges } from "./changes";
import { setEventFields, createIndividual, setName } from "./edit";
import { normalizeTreeSettings } from "./settings";

const TEXT = [
  "0 HEAD",
  "0 @I1@ INDI", "1 NAME Anna /Keller/", "1 BIRT", "2 DATE 1900", "1 _UPD 8 FEB 2025 10:28:22 GMT -0600",
  "0 @I2@ INDI", "1 NAME Paul /Keller/",
  "0 TRLR", "",
].join("\n");

describe("Änderungsdatum (CHAN)", () => {
  it("stempelt nur geänderte und neue Datensätze", () => {
    const file = parseGedcom(TEXT);
    const model = new GedcomModel(file);
    const before = recordSnapshot(file);
    setEventFields(model.individuals.get("@I1@")!.children[1], { place: "Lahr" });
    const neu = createIndividual(model, { given: "Eva", surname: "Roth" });
    const when = new Date(2026, 11, 12, 14, 3, 5);
    expect(stampChanges(file, before, when)).toEqual(["@I1@", neu.xref]);
    const out = serializeGedcom(file);
    expect(out).toContain("2 PLAC Lahr\n1 _UPD 8 FEB 2025 10:28:22 GMT -0600\n1 CHAN\n2 DATE 12 DEC 2026\n3 TIME 14:03:05\n0 @I2@");
    expect(out).toContain("0 @I2@ INDI\n1 NAME Paul /Keller/\n0 @I3@");
  });

  it("aktualisiert ein vorhandenes CHAN statt ein zweites anzulegen", () => {
    const file = parseGedcom(TEXT);
    const model = new GedcomModel(file);
    for (const [n, when] of [["Anna", new Date(2026, 0, 1)], ["Anne", new Date(2026, 5, 2, 8, 0, 0)]] as const) {
      const before = recordSnapshot(file);
      setName(model.individuals.get("@I1@")!, n, "Keller");
      stampChanges(file, before, when);
    }
    const out = serializeGedcom(file);
    expect(out.match(/1 CHAN/g)).toHaveLength(1);
    expect(out).toContain("1 CHAN\n2 DATE 2 JUN 2026\n3 TIME 08:00:00\n");
  });

  it("liest CHAN und ersatzweise _UPD (mit Zeitzone)", () => {
    const file = parseGedcom(TEXT);
    const i1 = new GedcomModel(file).individuals.get("@I1@")!;
    const upd = changeDateOf(i1)!;
    expect(upd.source).toBe("_UPD");
    expect(upd.when.toISOString()).toBe("2025-02-08T16:28:22.000Z");
    const before = recordSnapshot(file);
    setEventFields(i1.children[1], { place: "Lahr" });
    stampChanges(file, before, new Date(2026, 11, 12, 9, 30, 0));
    expect(changeDateOf(i1)).toMatchObject({ source: "CHAN", when: new Date(2026, 11, 12, 9, 30, 0) });
    expect(recentlyChanged(file).map((r) => r.xref)).toEqual(["@I1@"]);
    expect(recentlyChanged(file, { since: new Date(2027, 0, 1) })).toEqual([]);
  });

  it("Format und Einstellung", () => {
    expect(gedcomDateTime(new Date(2026, 2, 5, 7, 8, 9))).toEqual({ date: "5 MAR 2026", time: "07:08:09" });
    expect(normalizeTreeSettings({}).changeDates).toBe(true);
    expect(normalizeTreeSettings({ changeDates: false }).changeDates).toBe(false);
  });
});
