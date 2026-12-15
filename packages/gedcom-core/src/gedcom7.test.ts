import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  convertAge7,
  convertDate7,
  convertFileRef7,
  gedcomVersion,
  htmlToText,
  importGedcom7,
  isGedcom7,
  languageName551,
} from "./gedcom7";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, eventOf, mediaOf, nameOf, notesOf } from "./model";
import { associationsOf } from "./associations";
import { uidOf } from "./uid";
import { validate } from "./edit";
import { checkIntegrity, findInvalidDates } from "./integrity";
import { setLocale } from "./i18n";
import { TESTDATA_DIR } from "./test-files";

const SAMPLE = readFileSync(resolve(TESTDATA_DIR, "gedcom7-beispiel.ged"), "utf8");

/** Kleine GEDCOM-7-Datei aus Zeilen (Kopf und Schluss kommen dazu). */
const ged7 = (...lines: string[]) => ["0 HEAD", "1 GEDC", "2 VERS 7.0", ...lines, "0 TRLR", ""].join("\n");

/** Umgewandelte Zeilen ohne Kopf und Schluss. */
const body = (text: string) => {
  const lines = importGedcom7(text).gedcom.split("\n");
  return lines.slice(lines.findIndex((l, i) => i > 0 && l.startsWith("0 ")), -2);
};

afterEach(() => setLocale("de"));

describe("GEDCOM 7 erkennen", () => {
  it("liest die Version aus dem Kopf", () => {
    expect(gedcomVersion(SAMPLE)).toBe("7.0");
    expect(isGedcom7(SAMPLE)).toBe(true);
    expect(isGedcom7("\uFEFF0 HEAD\r\n1 SOUR X\r\n1 GEDC\r\n2 VERS 7.0.14\r\n0 TRLR\r\n")).toBe(true);
  });

  it("5.5.1 und Dateien ohne Version sind kein GEDCOM 7", () => {
    expect(isGedcom7("0 HEAD\n1 GEDC\n2 VERS 5.5.1\n2 FORM LINEAGE-LINKED\n0 TRLR\n")).toBe(false);
    expect(isGedcom7("0 HEAD\n1 SOUR X\n0 @I1@ INDI\n1 GEDC\n2 VERS 7.0\n0 TRLR\n")).toBe(false);
    expect(isGedcom7("")).toBe(false);
  });
});

describe("GEDCOM 7 → 5.5.1: Einzelregeln", () => {
  it("Kopf: Version, Form und Zeichensatz", () => {
    const out = importGedcom7(ged7("1 LANG de-AT")).gedcom;
    expect(out).toBe("0 HEAD\n1 GEDC\n2 VERS 5.5.1\n2 FORM LINEAGE-LINKED\n1 CHAR UTF-8\n1 LANG German\n0 TRLR\n");
    expect(isGedcom7(out)).toBe(false);
  });

  it("behält die Zeilenenden der Datei", () => {
    const out = importGedcom7(ged7("0 @I1@ INDI").replace(/\n/g, "\r\n")).gedcom;
    expect(out).toContain("1 CHAR UTF-8\r\n");
    expect(out.replace(/\r\n/g, "")).not.toMatch(/\n/);
  });

  it("@: GEDCOM 7 verdoppelt nur am Anfang, 5.5.1 überall", () => {
    expect(body(ged7("0 @I1@ INDI", "1 NOTE a@b.de", "2 CONT @@x und @@@@y"))).toEqual([
      "0 @I1@ INDI",
      "1 NOTE a@@b.de",
      "2 CONT @@x und @@@@@@@@y",
    ]);
  });

  it("Daten: Kalender, v. Chr., Datumsbeschreibung", () => {
    expect(convertDate7("JULIAN 3 MAR 1690")).toBe("@#DJULIAN@ 3 MAR 1690");
    expect(convertDate7("BET GREGORIAN 1700 AND FRENCH_R 3 VEND 2")).toBe("BET 1700 AND @#DFRENCH R@ 3 VEND 2");
    expect(convertDate7("ABT HEBREW 5400")).toBe("ABT @#DHEBREW@ 5400");
    expect(convertDate7("44 BCE")).toBe("44 B.C.");
    expect(convertDate7("_ROMAN 12 _IDES 750")).toBe("@#D_ROMAN@ 12 _IDES 750");
    expect(body(ged7("0 @I1@ INDI", "1 BIRT", "2 DATE", "3 PHRASE (zu Ostern)"))).toContain("2 DATE ([zu Ostern])");
    expect(body(ged7("0 @I1@ INDI", "1 BIRT", "2 DATE 1700", "3 PHRASE zu Ostern"))).toContain("2 DATE INT 1700 (zu Ostern)");
    // Bei Zeiträumen gibt es in 5.5.1 keinen Platz für die Beschreibung
    expect(body(ged7("0 @I1@ INDI", "1 BIRT", "2 DATE BET 1700 AND 1710", "3 PHRASE um 1705"))).toEqual([
      "0 @I1@ INDI",
      "1 BIRT",
      "2 DATE BET 1700 AND 1710",
      "3 _PHRASE um 1705",
    ]);
  });

  it("Alter: Wochen werden zu Tagen", () => {
    expect(convertAge7("3w")).toBe("21d");
    expect(convertAge7("< 1y 2w 3d")).toBe("< 1y 17d");
    expect(convertAge7("> 10y")).toBe("> 10y");
  });

  it("gemeinsame Notizen werden zu NOTE", () => {
    expect(body(ged7("0 @I1@ INDI", "1 SNOTE @N1@", "0 @N1@ SNOTE Text", "1 MIME text/plain", "1 LANG de"))).toEqual([
      "0 @I1@ INDI",
      "1 NOTE @N1@",
      "0 @N1@ NOTE Text",
      "1 _LANG de",
    ]);
  });

  it("HTML-Notizen werden zu Text mit einfacher Formatierung", () => {
    const html = "<p>Ein <b>fetter</b> und <em>kursiver</em>\nText.</p><p>Zweiter&nbsp;Absatz &lt;3</p>";
    expect(htmlToText(html)).toBe("Ein fetter und kursiver Text.\n\nZweiter Absatz <3");
    expect(htmlToText(html, true)).toBe("Ein **fetter** und *kursiver* Text.\n\nZweiter Absatz <3");
    // Geschichten behalten die Formatierung
    expect(body(ged7("0 @I1@ INDI", "1 NOTE <p>Geschichte: Der Hof</p><p>Ein <b>großer</b> Tag</p>", "2 MIME text/html"))).toEqual([
      "0 @I1@ INDI",
      "1 NOTE Geschichte: Der Hof",
      "2 CONT ",
      "2 CONT Ein **großer** Tag",
    ]);
    expect(htmlToText("<ul><li>eins</li><li>zwei</li></ul>")).toBe("- eins\n- zwei");
    expect(htmlToText("kaputt &#99999999; bleibt")).toBe("kaputt &#99999999; bleibt");
  });

  it("Aufzählungswerte in 5.5.1-Schreibweise, OTHER mit Beschreibung", () => {
    expect(
      body(ged7("0 @I1@ INDI", "1 NAME A /B/", "2 TYPE OTHER", "3 PHRASE Hofname", "1 NAME C /D/", "2 TYPE MAIDEN", "1 FAMC @F1@", "2 PEDI FOSTER", "2 STAT CHALLENGED", "1 RESN LOCKED, PRIVACY")),
    ).toEqual(["0 @I1@ INDI", "1 NAME A /B/", "2 TYPE Hofname", "1 NAME C /D/", "2 TYPE maiden", "1 FAMC @F1@", "2 PEDI foster", "2 STAT challenged", "1 RESN privacy"]);
  });

  it("Rollen: ASSO bekommt RELA, Quellenereignis die 5.5.1-Form", () => {
    setLocale("en");
    expect(body(ged7("0 @I1@ INDI", "1 ASSO @I2@", "2 ROLE GODP", "1 ASSO @I3@", "2 ROLE OTHER", "3 PHRASE Lehrherr"))).toEqual([
      "0 @I1@ INDI",
      "1 ASSO @I2@",
      "2 RELA Godparent",
      "1 ASSO @I3@",
      "2 RELA Lehrherr",
    ]);
    expect(body(ged7("0 @I1@ INDI", "1 SOUR @S1@", "2 EVEN BIRT", "3 ROLE MOTH", "1 SOUR @S1@", "2 EVEN BIRT", "3 ROLE WITN"))).toEqual([
      "0 @I1@ INDI",
      "1 SOUR @S1@",
      "2 EVEN BIRT",
      "3 ROLE MOTH",
      "1 SOUR @S1@",
      "2 EVEN BIRT",
      "3 ROLE (Witness)",
    ]);
  });

  it("Medien: URI → Pfad, MIME → Endung, MEDI → TYPE", () => {
    expect(convertFileRef7("medien/a%20b.jpg")).toBe("medien/a b.jpg");
    expect(convertFileRef7("file:///c:/Bilder/x.png")).toBe("c:/Bilder/x.png");
    expect(convertFileRef7("file:///home/x.png")).toBe("/home/x.png");
    expect(convertFileRef7("file://server/share/x.png")).toBe("//server/share/x.png");
    expect(convertFileRef7("https://example.org/a%20b.jpg")).toBe("https://example.org/a%20b.jpg");
    expect(convertFileRef7("https%3a//x")).toBe("./https://x");
    expect(body(ged7("0 @O1@ OBJE", "1 FILE bild.jpeg", "2 FORM image/jpeg", "3 MEDI TOMBSTONE", "1 FILE ton", "2 FORM audio/x-flac"))).toEqual([
      "0 @O1@ OBJE",
      "1 FILE bild.jpeg",
      "2 FORM jpg",
      "3 TYPE tombstone",
      "1 FILE ton",
      "2 FORM flac",
    ]);
  });

  it("Neues ohne Gegenstück bleibt als Herstellerangabe, samt Inhalt", () => {
    expect(body(ged7("0 @I1@ INDI", "1 UID abc", "1 EXID 1", "2 TYPE https://x", "1 NO MARR", "2 DATE BEF 1800", "1 OBJE @O1@", "2 CROP", "3 TOP 1"))).toEqual([
      "0 @I1@ INDI",
      "1 _UID abc",
      "1 _EXID 1",
      "2 TYPE https://x",
      "1 _NO MARR",
      "2 DATE BEF 1800",
      "1 OBJE @O1@",
      "2 _CROP",
      "3 TOP 1",
    ]);
  });

  it("Herstellerangaben aus der Datei bleiben unverändert", () => {
    expect(body(ged7("0 @X1@ _ORT", "1 DATE FROM 10 BCE TO 5", "0 @I1@ INDI", "1 _HOF", "2 TYPE OTHER"))).toEqual([
      "0 @X1@ _ORT",
      "1 DATE FROM 10 BCE TO 5",
      "0 @I1@ INDI",
      "1 _HOF",
      "2 TYPE OTHER",
    ]);
  });

  it("@VOID@: leer entfernt, mit Angaben als Herstellerangabe, Quelle als Beschreibung", () => {
    expect(body(ged7("0 @F1@ FAM", "1 CHIL @VOID@", "1 HUSB @VOID@", "2 PHRASE unbekannt", "1 SOUR @VOID@", "2 PAGE Erzählung"))).toEqual([
      "0 @F1@ FAM",
      "1 _HUSB",
      "2 PHRASE unbekannt",
      "1 SOUR Erzählung",
    ]);
  });

  it("Datensätze ohne Kennung bekommen eine freie", () => {
    expect(body(ged7("0 @I1@ INDI", "0 INDI", "0 SNOTE x"))).toEqual(["0 @I1@ INDI", "0 @I2@ INDI", "0 @N1@ NOTE x"]);
  });

  it("Sprachen: Sprach-Tag → Name aus 5.5.1", () => {
    expect(languageName551("de")).toBe("German");
    expect(languageName551("en-GB")).toBe("English");
    expect(languageName551("ca-ES")).toBe("Catalan_Spn");
    expect(languageName551("x-unbekannt")).toBe("x-unbekannt");
  });
});

describe("GEDCOM 7 → 5.5.1: Beispielfamilie", () => {
  const result = importGedcom7(SAMPLE);
  const file = parseGedcom(result.gedcom);
  const model = new GedcomModel(file);
  const person = (xref: string) => model.individuals.get(xref)!;

  it("ergibt eine gültige 5.5.1-Datei ohne Fehler", () => {
    expect(result.version).toBe("7.0");
    expect(validate(model)).toEqual([]);
    expect(checkIntegrity(model).filter((i) => i.severity === "error")).toEqual([]);
    expect(findInvalidDates(model)).toEqual([]);
    expect(serializeGedcom(file)).toBe(result.gedcom);
  });

  it("Stemmly versteht die umgewandelten Angaben", () => {
    expect(model.individuals.size).toBe(4);
    expect(model.families.size).toBe(1);
    expect(model.sources.size).toBe(2);
    expect(nameOf(person("@I1@")).surname).toBe("Brandt");
    expect(eventOf(person("@I1@"), "BIRT")?.dateText).toBe("3. März 1690 (jul.)");
    expect(uidOf(person("@I1@"))).toBe("3F2504E04F8911D39A0C0305E82C3301");
    expect(model.pedigreeIn(person("@I3@"), "@F1@")).toBe("adopted");
    expect(associationsOf(model, person("@I1@")).map((a) => [a.targetXref, a.rela])).toEqual([["@I4@", "Pate"]]);
    expect(notesOf(person("@I1@"), model)).toEqual(["Matthias war Vogt des Dorfes.\nSiehe auch das Gerichtsbuch."]);
    expect(notesOf(person("@I3@"), model)[0]).toBe("Erreichbar unter jakob@example.org\n@hof im Kirchenbuch.");
    expect(notesOf(person("@I2@"), model)[0]).toBe("Anna führte nach dem Tod ihres Mannes den Hof weiter.\n\nSie galt als streng & gerecht.");
    expect(mediaOf(person("@I2@"), model)).toMatchObject([
      { url: "medien/familie brandt/anna keller.jpg", form: "jpg", title: "Anna Keller", primary: false },
    ]);
  });

  it("zählt die Umwandlungen für den Bericht", () => {
    expect(result.changes).toMatchObject({ sharedNotes: 2, htmlNotes: 1, voidPointers: 4, xrefsAdded: 1, associations: 1 });
    expect(result.changes.extensions).toBeGreaterThan(0);
  });
});
