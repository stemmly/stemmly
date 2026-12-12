import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, nameOf } from "./model";
import { livingPersons, mediaPaths, privatize } from "./privacy";
import { loadSample } from "./test-files";

const TEXT = [
  "0 HEAD", "1 SOUR TEST", "1 CHAR UTF-8",
  // Urgroßvater ohne Daten, Großvater ohne Daten, Vater 1900 → beide sicher tot
  "0 @I1@ INDI", "1 NAME Ur /Alt/", "1 SEX M", "1 FAMS @F1@",
  "0 @I2@ INDI", "1 NAME Groß /Alt/", "1 SEX M", "1 FAMC @F1@", "1 FAMS @F2@",
  "0 @I3@ INDI", "1 NAME Vater /Alt/", "1 SEX M", "1 BIRT", "2 DATE 1900", "1 FAMC @F2@", "1 FAMS @F3@",
  // Kind 1960 lebend, Enkel ohne Daten (Elternteil lebend → lebend)
  "0 @I4@ INDI", "1 NAME Kind /Alt/", "1 SEX F", "1 BIRT", "2 DATE 12 MAR 1960", "2 PLAC Münster",
  "1 NOTE Geheime Notiz", "1 OBJE", "2 FILE medien/kind.jpg", "1 SOUR @S1@", "1 FAMC @F3@", "1 FAMS @F4@",
  "0 @I5@ INDI", "1 NAME Enkel /Neu/", "1 FAMC @F4@",
  // Partner ohne Daten, mit Kind 1960 verheiratet 1985
  "0 @I6@ INDI", "1 NAME Partner /Neu/", "1 SEX M", "1 FAMS @F4@",
  // Verstorben ohne Datum
  "0 @I7@ INDI", "1 NAME Tot /Alt/", "1 DEAT Y",
  "0 @F1@ FAM", "1 HUSB @I1@", "1 CHIL @I2@",
  "0 @F2@ FAM", "1 HUSB @I2@", "1 CHIL @I3@",
  "0 @F3@ FAM", "1 HUSB @I3@", "1 CHIL @I4@",
  "0 @F4@ FAM", "1 HUSB @I6@", "1 WIFE @I4@", "1 CHIL @I5@", "1 MARR", "2 DATE 1985", "2 PLAC Köln",
  "0 @S1@ SOUR", "1 TITL Geburtsurkunde",
  "0 TRLR",
].join("\r\n");

const model = new GedcomModel(parseGedcom(TEXT));

describe("privacy: lebende Personen", () => {
  it("erkennt Lebende konservativ, Vorfahren über Generationen als verstorben", () => {
    expect([...livingPersons(model, { nowYear: 2026 })].sort()).toEqual(["@I4@", "@I5@", "@I6@"]);
  });

  it("anonymisiert unter Erhalt der Struktur", () => {
    const r = privatize(model, { living: "anonymize", nowYear: 2026 });
    const m = new GedcomModel(parseGedcom(r.text));
    expect(r.living).toBe(3);
    expect(nameOf(m.individual("@I4@")!).full).toBe("Lebende Person Alt");
    expect(r.text).not.toMatch(/1960|Geheime Notiz|kind\.jpg|Münster|Köln|1985/);
    // Beziehungen bleiben erhalten
    expect(m.parentsOf(m.individual("@I5@")!).map((p) => p.xref)).toEqual(["@I6@", "@I4@"]);
    expect(nameOf(m.individual("@I3@")!).full).toBe("Vater Alt");
    expect(r.text).toContain("2 DATE 1900");
    // Original unverändert
    expect(serializeGedcom(model.file)).toBe(TEXT);
  });

  it("entfernt Lebende samt Verweisen", () => {
    const r = privatize(model, { living: "remove", nowYear: 2026 });
    const m = new GedcomModel(parseGedcom(r.text));
    expect(r.persons).toBe(4);
    expect(m.individual("@I4@")).toBeUndefined();
    expect(r.text).not.toContain("@I4@");
    expect(m.families.has("@F4@")).toBe(false);
  });

  it("entfernt auf Wunsch Notizen, Medien und Quellen (HEAD bleibt)", () => {
    const r = privatize(model, { living: "keep", removeNotes: true, removeMedia: true, removeSources: true });
    expect(r.text).toContain("1 SOUR TEST");
    expect(r.text).not.toMatch(/NOTE|OBJE|@S1@|Geburtsurkunde/);
    expect(r.text).toContain("Münster");
  });
});

describe("Datenschutz-Export der Musterfamilie", () => {
  const { model } = loadSample();
  it("anonymisiert Lebende, lässt Verstorbene unverändert", () => {
    expect(livingPersons(model, { nowYear: 2026 }).size).toBe(79);
    const r = privatize(model, { living: "anonymize", nowYear: 2026 });
    const m = new GedcomModel(parseGedcom(r.text));
    expect(m.individuals.size).toBe(264);
    expect(m.families.size).toBe(81);
    expect(r.text).not.toContain("Jonas /Wegener/");
    expect(r.text).not.toContain("jonas.wegener@example.org");
    expect(r.text).toContain("1 NAME Karl /Wegener/");
    expect(r.text.length).toBeLessThan(serializeGedcom(model.file).length);
  });
});

describe("Datenschutz-Sicht: Namensmodi und Medien", () => {
  it("Namensmodi wie Gramps", async () => {
    const { loadTestFile } = await import("./test-files");
    const { model } = loadTestFile("sonderfaelle.ged");
    const living = livingPersons(model, { nowYear: 2026 });
    expect([...living].sort()).toEqual(["@I15@", "@I16@"]);
    const name = (mode: "surname" | "replace" | "full") =>
      /0 @I15@ INDI\n1 NAME ([^\n]*)/.exec(privatize(model, { living: "anonymize", nameMode: mode, nowYear: 2026 }).text)![1];
    expect(name("surname")).toBe("Lebende Person /Brenner/");
    expect(name("replace")).toBe("Lebende Person");
    expect(name("full")).toBe("Sophie /Brenner/");
    const full = privatize(model, { living: "anonymize", nameMode: "full", nowYear: 2026 }).text;
    expect(full).not.toContain("14 MAY 1985");
  });

  it("mediaPaths liefert FILE-Werte", () => {
    expect([...mediaPaths("0 HEAD\n0 @I1@ INDI\n1 OBJE\n2 FILE medien/a.jpg\n0 TRLR\n")]).toEqual(["medien/a.jpg"]);
  });
});

