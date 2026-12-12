import { describe, expect, it } from "vitest";
import { defaultTreeSettings, mergeTreeSettings, normalizeTreeSettings } from "./settings";
import { diffRecords, summarizeDiff } from "./diff";
import { loadTestFile } from "./test-files";
import { serializeGedcom } from "./serializer";
import { setName, createIndividual } from "./edit";
import { removeRecord } from "./edit";

describe("Baum-Einstellungen", () => {
  it("normalisiert fehlerhafte Daten", () => {
    expect(normalizeTreeSettings(null)).toEqual(defaultTreeSettings());
    expect(normalizeTreeSettings([1, 2])).toEqual(defaultTreeSettings());
    expect(normalizeTreeSettings({ checkedIssues: ["a", 3, "a", "b"] }).checkedIssues).toEqual(["a", "b"]);
  });

  it("erhält unbekannte Schlüssel neuerer Versionen", () => {
    const s = normalizeTreeSettings({ schema: 7, kuenftig: { x: 1 } });
    expect(s.kuenftig).toEqual({ x: 1 });
    expect(s.schema).toBe(1);
  });

  it("Prüfregeln: nur Zahlen bzw. Wahrheitswerte", () => {
    const s = normalizeTreeSettings({ plausibility: { limits: { maxAge: 120, x: "a", y: Infinity }, enabled: { tooOld: false, z: 1 } } });
    expect(s.plausibility).toEqual({ limits: { maxAge: 120 }, enabled: { tooOld: false } });
    expect(normalizeTreeSettings({ plausibility: 5 }).plausibility).toEqual({ limits: {}, enabled: {} });
  });

  it("Teiländerung ersetzt oberste Schlüssel", () => {
    const s = mergeTreeSettings(normalizeTreeSettings({ checkedIssues: ["a"], other: 1 }), { checkedIssues: ["b"] });
    expect(s.checkedIssues).toEqual(["b"]);
    expect(s.other).toBe(1);
  });
});

describe("Datensatz-Vergleich", () => {
  it("erkennt geänderte, neue und gelöschte Datensätze", () => {
    const { text, file, model } = loadTestFile("sonderfaelle.ged");
    setName(model.individuals.get("@I1@")!, "Hans", "Brenner");
    setName(model.individuals.get("@I2@")!, "Anna", "Keller");
    createIndividual(model, { given: "Neu", surname: "Person" });
    removeRecord(file, model.families.get("@F4@")!);
    const d = diffRecords(text, serializeGedcom(file));
    expect(d.changed.map((r) => r.xref)).toEqual(["@I1@", "@I2@"]);
    expect(d.added).toEqual([{ xref: "@I17@", tag: "INDI" }]);
    expect(d.removed).toEqual([{ xref: "@F4@", tag: "FAM" }]);
    expect(summarizeDiff(d)).toBe("2 Personen geändert, 1 Person neu, 1 Familie gelöscht");
  });

  it("ignoriert Zeilenenden", () => {
    const { text } = loadTestFile("sonderfaelle.ged");
    const d = diffRecords(text, text.replace(/\n/g, "\r\n"));
    expect(summarizeDiff(d)).toBe("keine inhaltlichen Änderungen");
  });
});
