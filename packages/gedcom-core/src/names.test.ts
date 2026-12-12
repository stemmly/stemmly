import { describe, expect, it } from "vitest";
import { loadTestFile } from "./test-files";
import { nameOf } from "./model";
import { allNameTexts, givenWithCallName, namesOf, nameTypeLabel, parseNameNode, surnameSortKey } from "./names";
import { addName, makePrimaryName, removeName, setName, setNameFields } from "./edit";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";

const indiOf = (lines: string[]) => {
  const text = ["0 HEAD", "0 @I1@ INDI", ...lines, "0 TRLR", ""].join("\n");
  const file = parseGedcom(text);
  return { file, indi: new GedcomModel(file).individuals.get("@I1@")! };
};

describe("Namen lesen", () => {
  it("Titel, Namenszusatz, Rufname, Spitzname", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const fr = nameOf(model.individuals.get("@I11@")!);
    expect(fr).toMatchObject({ given: "Friedrich", surname: "Brenner", prefix: "Dr.", surnamePrefix: "von" });
    expect(fr.full).toBe("Dr. Friedrich von Brenner");
    const jg = nameOf(model.individuals.get("@I1@")!);
    expect(jg).toMatchObject({ given: "Johann Georg", callName: "Georg", nickname: "Schorsch" });
    expect(givenWithCallName(jg).filter((w) => w.call).map((w) => w.text)).toEqual(["Georg"]);
  });

  it("mehrere Namen mit Typ, Hauptname zuerst", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const names = namesOf(model.individuals.get("@I2@")!);
    expect(names.map((n) => [n.full, n.type, n.index])).toEqual([
      ["Anna Maria Keller", "birth", 0],
      ["Anna Maria Brenner", "married", 1],
    ]);
    expect(nameTypeLabel("married")).toBe("Ehename");
    expect(nameTypeLabel("aka")).toBe("auch bekannt als");
    expect(nameTypeLabel("_custom")).toBe("_custom");
    expect(allNameTexts(model.individuals.get("@I2@")!)).toEqual(["Anna Maria Keller", "Anna Maria Brenner"]);
  });

  it("Titel und Zusatz nur im NAME-Wert werden nicht doppelt angezeigt", () => {
    const { indi } = indiOf(["1 NAME Dr. Friedrich /von Brenner/ jr.", "2 NPFX Dr.", "2 SPFX von"]);
    expect(nameOf(indi)).toMatchObject({ given: "Friedrich", surname: "Brenner", suffix: "jr.", full: "Dr. Friedrich von Brenner jr." });
  });

  it("Sortierung ohne Namenszusatz", () => {
    const n = (v: string) => parseNameNode({ level: 1, tag: "NAME", value: v, eol: "\n", children: [] });
    expect(surnameSortKey(n("Johann Wolfgang /von Goethe/"))).toBe("Goethe");
    expect(surnameSortKey(n("Ludwig /van Beethoven/"))).toBe("Beethoven");
    expect(surnameSortKey(n("Hans /von der Heide/"))).toBe("Heide");
    expect(surnameSortKey(n("Johann Wolfgang /von Goethe/"), false)).toBe("von Goethe");
    expect(surnameSortKey(n("Anna /Vondran/"))).toBe("Vondran"); // kein Zusatz
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(surnameSortKey(nameOf(model.individuals.get("@I11@")!))).toBe("Brenner");
    expect(surnameSortKey(nameOf(model.individuals.get("@I11@")!), false)).toBe("von Brenner");
  });

  it("MyHeritage _MARNM bleibt beim Bearbeiten unverändert", () => {
    const { indi, file } = indiOf(["1 NAME Paula /Becker/", "2 GIVN Paula", "2 SURN Becker", "2 _MARNM Wegener", "1 SEX F"]);
    expect(nameOf(indi).marriedName).toBe("Wegener");
    setName(indi, "Paula Maria", "Becker");
    const out = serializeGedcom(file);
    expect(out).toContain("1 NAME Paula Maria /Becker/\n2 GIVN Paula Maria\n2 SURN Becker\n2 _MARNM Wegener\n");
    expect(allNameTexts(indi)).toContain("Paula Maria Wegener");
  });
});

describe("Namen bearbeiten", () => {
  it("setNameFields baut NAME-Wert und Unterfelder auf", () => {
    const { indi, file } = indiOf(["1 NAME Friedrich /Brenner/", "1 SEX M"]);
    const node = namesOf(indi)[0].node;
    setNameFields(node, { prefix: "Dr.", surnamePrefix: "von", suffix: "jr.", nickname: "Fritz", callName: "Friedrich" });
    expect(serializeGedcom(file)).toBe(
      [
        "0 HEAD", "0 @I1@ INDI",
        "1 NAME Dr. Friedrich /von Brenner/ jr.",
        "2 NPFX Dr.", "2 GIVN Friedrich", "2 SPFX von", "2 SURN Brenner", "2 NSFX jr.", "2 NICK Fritz", "2 _RUFNAME Friedrich",
        "1 SEX M", "0 TRLR", "",
      ].join("\n"),
    );
    expect(nameOf(indi).full).toBe("Dr. Friedrich von Brenner jr.");
    // Felder wieder entfernen
    setNameFields(node, { prefix: "", surnamePrefix: "", suffix: "", nickname: "", callName: "" });
    expect(serializeGedcom(file)).toBe(["0 HEAD", "0 @I1@ INDI", "1 NAME Friedrich /Brenner/", "2 GIVN Friedrich", "2 SURN Brenner", "1 SEX M", "0 TRLR", ""].join("\n"));
  });

  it("Rufname muss ein Vorname sein", () => {
    const { indi } = indiOf(["1 NAME Johann Georg /Brenner/"]);
    const node = namesOf(indi)[0].node;
    setNameFields(node, { callName: "Peter" });
    expect(nameOf(indi).callName).toBeUndefined();
    setNameFields(node, { callName: "georg" });
    expect(nameOf(indi).callName).toBe("georg");
  });

  it("Namen hinzufügen, Hauptname wählen, entfernen", () => {
    const { indi, file } = indiOf(["1 NAME Anna /Keller/", "2 TYPE birth", "1 SEX F"]);
    const married = addName(indi, { given: "Anna", surname: "Brenner", type: "married" });
    expect(namesOf(indi).map((n) => n.full)).toEqual(["Anna Keller", "Anna Brenner"]);
    expect(serializeGedcom(file)).toContain("2 TYPE birth\n1 NAME Anna /Brenner/\n2 GIVN Anna\n2 SURN Brenner\n2 TYPE married\n1 SEX F");
    makePrimaryName(indi, married);
    expect(nameOf(indi).full).toBe("Anna Brenner");
    expect(removeName(indi, married)).toBe(true);
    expect(namesOf(indi).map((n) => n.full)).toEqual(["Anna Keller"]);
    expect(removeName(indi, namesOf(indi)[0].node)).toBe(false); // letzter Name bleibt
  });

  it("neuer Name übernimmt CRLF der Datei", () => {
    const file = parseGedcom("0 HEAD\r\n0 @I1@ INDI\r\n1 NAME Anna /Keller/\r\n0 TRLR\r\n");
    const indi = new GedcomModel(file).individuals.get("@I1@")!;
    addName(indi, { given: "Anna", surname: "Brenner", type: "married" });
    expect(serializeGedcom(file)).not.toMatch(/[^\r]\n/);
  });
});

describe("Reihenfolge der Namensfelder", () => {
  it("später ergänzter Nachname steht vor TYPE", () => {
    const { indi, file } = indiOf(["1 NAME Lena /Seiler/"]);
    const node = addName(indi, { given: "Lena", surname: "", type: "married" });
    setNameFields(node, { surname: "Roth" });
    expect(serializeGedcom(file)).toContain("1 NAME Lena /Roth/\n2 GIVN Lena\n2 SURN Roth\n2 TYPE married\n");
  });
});
