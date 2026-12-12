import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";
import { loadSample, loadTestFile } from "./test-files";
import {
  ancestorEntries,
  ancestorReport,
  descendantEntries,
  descendantReport,
  familyGroupReport,
  generationStats,
  kekuleGeneration,
} from "./reports";


/** Cousin-Ehe: Kind K hat Eltern V und M, deren Väter Brüder sind (gemeinsame Großeltern). */
const IMPLEX = new GedcomModel(
  parseGedcom(
    [
      "0 HEAD",
      "0 @K@ INDI", "1 NAME Kind /X/", "1 FAMC @F1@",
      "0 @V@ INDI", "1 NAME Vater /X/", "1 SEX M", "1 FAMS @F1@", "1 FAMC @F2@",
      "0 @M@ INDI", "1 NAME Mutter /X/", "1 SEX F", "1 FAMS @F1@", "1 FAMC @F3@",
      "0 @GV@ INDI", "1 NAME Großvater /X/", "1 SEX M", "1 FAMC @F4@", "1 FAMS @F2@",
      "0 @GM@ INDI", "1 NAME Großvater2 /X/", "1 SEX M", "1 FAMC @F4@", "1 FAMS @F3@",
      "0 @U1@ INDI", "1 NAME Ur /X/", "1 SEX M", "1 FAMS @F4@",
      "0 @U2@ INDI", "1 NAME Urin /Y/", "1 SEX F", "1 FAMS @F4@",
      "0 @F1@ FAM", "1 HUSB @V@", "1 WIFE @M@", "1 CHIL @K@",
      "0 @F2@ FAM", "1 HUSB @GV@", "1 CHIL @V@",
      "0 @F3@ FAM", "1 HUSB @GM@", "1 CHIL @M@",
      "0 @F4@ FAM", "1 HUSB @U1@", "1 WIFE @U2@", "1 CHIL @GV@", "1 CHIL @GM@",
      "0 TRLR",
    ].join("\n"),
  ),
);

describe("Ahnenliste nach Kekulé", () => {
  it("Generationen der Nummern", () => {
    expect([1, 2, 3, 4, 7, 8, 15, 16].map(kekuleGeneration)).toEqual([1, 2, 2, 3, 3, 4, 4, 5]);
  });

  it("nummeriert Vater 2n, Mutter 2n+1", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const entries = ancestorEntries(model, "@I5@");
    expect(entries.map((e) => [e.number, e.xref])).toEqual([
      [1, "@I5@"],
      [2, "@I3@"],
      [3, "@I6@"],
      [4, "@I1@"],
      [5, "@I2@"],
    ]);
  });

  it("erkennt Ahnenschwund", () => {
    const entries = ancestorEntries(IMPLEX, "@K@");
    // 4 = GV, 6 = GM; Urgroßeltern: 8/9 über GV, 12/13 über GM sind dieselben → Verweis
    expect(entries.filter((e) => e.duplicateOf).map((e) => [e.number, e.duplicateOf])).toEqual([
      [12, 8],
      [13, 9],
    ]);
    const stats = generationStats(entries, 4);
    expect(stats.at(-1)).toEqual({ generation: 4, possible: 8, known: 4, distinct: 2 });
    const doc = ancestorReport(IMPLEX, "@K@", { generations: 4 });
    expect(doc.blocks.some((b) => b.type === "entry" && /siehe Nr\. 8/.test(b.text ?? ""))).toBe(true);
    expect(doc.blocks.some((b) => b.type === "paragraph" && /Ahnenschwund: 2/.test(b.text))).toBe(true);
  });

  it("Bericht mit Lebensdaten, Beruf und Quellen als Fußnoten", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const doc = ancestorReport(model, "@I5@", { sources: true, notes: true });
    expect(doc.title).toBe("Ahnenliste von Maria Brenner");
    const georg = doc.blocks.find((b) => b.type === "entry" && b.label === "4.");
    expect(georg).toMatchObject({ title: "Johann Georg Brenner" });
    expect((georg as { text: string }).text).toMatch(/Beruf: Küfer/);
    expect((georg as { text: string }).text).toMatch(/\[2\]/);
    expect(doc.footnotes).toEqual([
      "Evangelisches Kirchenbuch Lahr 1680–1750, Taufen 1725, S. 88",
      "Evangelisches Kirchenbuch Lahr 1680–1750, Taufen 1690, S. 14, Nr. 7",
    ]);
    expect((georg as { notes: string[] }).notes).toEqual(["Erwähnt in der Familienchronik als „der alte Küfer“."]);
    const headings = doc.blocks.filter((b) => b.type === "heading").map((b) => (b as { text: string }).text);
    expect(headings).toEqual(["1. Generation: Proband", "2. Generation: Eltern", "3. Generation: Großeltern", "Statistik"]);
  });
});

describe("Nachkommenliste nach d'Aboville", () => {
  it("nummeriert 1, 1.1, 1.1.1 …", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(descendantEntries(model, "@I1@").map((e) => [e.number, e.xref])).toEqual([
      ["1", "@I1@"],
      ["1.1", "@I3@"],
      ["1.1.1", "@I5@"],
      ["1.1.2", "@I10@"],
    ]);
    expect(descendantEntries(model, "@I1@", 2)).toHaveLength(2);
  });

  it("Partner mit Eltern und Kindernummern", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const doc = descendantReport(model, "@I1@");
    const partner = doc.blocks.find((b) => b.type === "entry" && b.title === "Eva Roth");
    expect(partner).toMatchObject({ label: "∞ 1750", text: "* 1728; † 1756; Kinder: 1.1.1, 1.1.2" });
  });

  it("übersteht Ahnenschleifen", () => {
    const { model } = loadTestFile("integritaet.ged");
    expect(() => descendantReport(model, "@I1@", { generations: 30 })).not.toThrow();
    expect(() => ancestorReport(model, "@I1@", { generations: 30 })).not.toThrow();
  });
});

describe("Familienblatt", () => {
  it("Partner mit Eltern, Heirat, Kinder", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const doc = familyGroupReport(model, "@F1@", { sources: true });
    expect(doc.title).toBe("Familienblatt Johann Georg Brenner und Anna Maria Keller");
    expect(doc.blocks.find((b) => b.type === "paragraph" && /^Heirat:/.test(b.text))).toMatchObject({
      text: "Heirat: 14. Februar 1720/21 in Lahr, Ortenaukreis, Baden-Württemberg, Deutschland [2]",
    });
    const kinder = doc.blocks.find((b) => b.type === "heading" && /Kinder/.test(b.text));
    expect(kinder).toMatchObject({ text: "Kinder (1)" });
  });
});

describe("Musterfamilie", () => {
  it("Ahnenliste über 12 Generationen mit Ahnenschwund", () => {
    const { model } = loadSample();
    const t = performance.now();
    const doc = ancestorReport(model, "@I500001@", { generations: 12, sources: true });
    expect(performance.now() - t).toBeLessThan(500);
    expect(doc.title).toBe("Ahnenliste von Jonas Wegener");
    const stats = doc.blocks.find((b) => b.type === "table") as { rows: string[][] };
    // Urgroßvater Nr. 8 und Urgroßmutter Nr. 13 sind Geschwister
    expect(stats.rows.map((r) => `${r[0]}:${r[2]}`).join(" ")).toBe("1:1 2:2 3:4 4:8 5:16 (14 verschiedene) 6:26 7:20 8:16");
    expect(ancestorEntries(model, "@I500001@").filter((e) => e.duplicateOf).map((e) => [e.number, e.duplicateOf])).toEqual([
      [26, 16],
      [27, 17],
    ]);
  });
});

describe("Personenliste", () => {
  it("alphabetisch nach Nachname mit Buchstaben-Überschriften", async () => {
    const { loadTestFile } = await import("./test-files");
    const { personListReport } = await import("./reports");
    const { model } = loadTestFile("sonderfaelle.ged");
    const doc = personListReport(model, ["@I11@", "@I7@", "@I5@", "@I4@"], { title: "Test" });
    expect(doc.subtitle).toBe("4 Personen");
    const flat = doc.blocks.map((b) => (b.type === "heading" ? `#${b.text}` : b.type === "entry" ? b.title : ""));
    expect(flat).toEqual(["#B", "Dr. Friedrich von Brenner", "Maria Brenner", "#S", "Karl Seiler", "#W", "Jakob Wendel"]);
    const maria = doc.blocks.find((b) => b.type === "entry" && b.title === "Maria Brenner");
    expect(maria && maria.type === "entry" && maria.text).toContain("Tochter von Karl Seiler und Rosa Seiler");
  });
});
