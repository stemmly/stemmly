// Umzugshilfe: Auswertung der heruntergeladenen Datei (Herkunft, Zahlen,
// Fotos, Kodierung) an den erfundenen Testdateien aus `testdata/`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeGedcomBytes, ENCODING_LABELS_DE, GedcomModel, importGrampsXml, importReport, isGrampsXml, parseGedcom } from "@stemmly/gedcom-core";
import type { LocalFile } from "./platform/types";
import { analyzeMove, detectOrigin, NotGedcomError, samePath, suggestedFileName } from "./migration";

/** Liest eine Testdatei so, wie es die Desktop-Schicht tut (`desktop.openGedcom`). */
function localFile(name: string, change: (text: string) => string = (t) => t): LocalFile {
  const bytes = new Uint8Array(readFileSync(new URL(`../../testdata/${name}`, import.meta.url)));
  const decoded = decodeGedcomBytes(bytes);
  const base = { path: `/downloads/${name}`, name, stamp: "s1" };
  if (isGrampsXml(decoded.text)) return { ...base, text: importGrampsXml(decoded.text).gedcom, convertedFrom: "Gramps XML" };
  return { ...base, text: change(decoded.text), convertedFrom: decoded.converted ? ENCODING_LABELS_DE[decoded.encoding] : undefined };
}

/** Wie ein frischer MyHeritage-Export: drei Fotos stehen als Internetadresse in der Datei. */
const REMOTE = ["wegener-karl-1925.png", "diehl-elisabeth-1928.png", "wegener-heinrich-1894.png"];
function withRemotePhotos(text: string): string {
  for (const f of REMOTE) text = text.replace(`FILE medien/musterfamilie/${f}`, `FILE https://media.example.org/export/${f}?token=abc`);
  return text;
}

const originOf = (text: string, convertedFrom?: string) => {
  const model = new GedcomModel(parseGedcom(text));
  return detectOrigin({ ...importReport(model), convertedFrom }, model);
};

describe("detectOrigin", () => {
  it("erkennt MyHeritage und Ancestry am Dateikopf", () => {
    expect(originOf("0 HEAD\n1 SOUR MYHERITAGE\n2 NAME MyHeritage Family Tree Builder\n0 TRLR\n")).toBe("myheritage");
    expect(originOf("0 HEAD\n1 SOUR Ancestry.com Family Trees\n2 NAME Ancestry.com Member Trees\n0 TRLR\n")).toBe("ancestry");
    expect(originOf("0 HEAD\n1 SOUR Gramps\n2 VERS 5.2.3\n0 TRLR\n")).toBe("gramps");
  });

  it("erkennt die Herkunft an Herstellerangaben, wenn der Kopf nichts sagt", () => {
    expect(originOf("0 HEAD\n0 @I1@ INDI\n1 NAME Anna /Test/\n2 SOUR @S1@\n3 _APID 1,1::1\n0 TRLR\n")).toBe("ancestry");
    expect(originOf("0 HEAD\n1 SOUR X\n2 _TREE Familie Test\n0 TRLR\n")).toBe("ancestry");
    expect(originOf("0 HEAD\n0 @I1@ INDI\n1 _UPD 1 JAN 2020 00:00:00 GMT\n0 TRLR\n")).toBe("myheritage");
    expect(originOf("0 HEAD\n0 @I1@ INDI\n1 RIN MH:I1\n0 TRLR\n")).toBe("myheritage");
    expect(originOf("0 HEAD\n0 @I1@ INDI\n1 RIN 17\n0 TRLR\n")).toBe("other");
  });

  it("der Dateikopf geht vor Herstellerangaben, Gramps-XML vor allem", () => {
    expect(originOf("0 HEAD\n1 SOUR Ancestry.com Family Trees\n0 @I1@ INDI\n1 _UPD 1 JAN 2020\n0 TRLR\n")).toBe("ancestry");
    expect(originOf("0 HEAD\n0 @I1@ INDI\n1 _UPD 1 JAN 2020\n0 TRLR\n", "Gramps XML")).toBe("gramps");
  });
});

describe("analyzeMove", () => {
  it("Musterfamilie wie aus MyHeritage: Zahlen und Fotos im Internet", () => {
    const a = analyzeMove(localFile("musterfamilie.ged", withRemotePhotos));
    expect(a.origin).toBe("myheritage");
    expect([a.individuals, a.families, a.sources]).toEqual([264, 81, 29]);
    expect(a.remotePhotos).toBe(3);
    expect(a.localPhotos).toBe(13);
    expect(a.mediaWithoutFile).toBe(0);
    expect(a.invalidDates).toBe(3);
    expect(a.convertedFrom).toBeUndefined();
    expect(a.fromGrampsXml).toBe(false);
    expect(a.living).toBeGreaterThan(0);
    expect(a.living).toBeLessThan(a.individuals);
    expect(a.vendorTags[0][0]).toBe("_UPD");
    expect(a.suggestedName).toBe("musterfamilie.ged");
  });

  it("dieselbe Internetadresse an mehreren Stellen zählt als ein Foto", () => {
    const twice = (t: string) => withRemotePhotos(t).replace("FILE medien/musterfamilie/wegener-jonas-1984.png", `FILE https://media.example.org/export/${REMOTE[0]}?token=abc`);
    const a = analyzeMove(localFile("musterfamilie.ged", twice));
    expect(a.remotePhotos).toBe(3);
    expect(a.localPhotos).toBe(12);
  });

  it("Ancestry: keine Fotos, Foto-Einträge ohne Datei, ein unlesbares Datum", () => {
    const a = analyzeMove(localFile("ancestry-beispiel.ged"));
    expect(a.origin).toBe("ancestry");
    expect(a.sourceSystem).toBe("Ancestry.com Member Trees");
    expect([a.individuals, a.families, a.sources]).toEqual([6, 2, 2]);
    expect(a.remotePhotos).toBe(0);
    expect(a.localPhotos).toBe(0);
    expect(a.mediaWithoutFile).toBe(2);
    expect(a.invalidDates).toBe(1);
    expect(a.linkProblems).toBe(0);
    expect(a.vendorTags[0]).toEqual(["_APID", 5]);
  });

  it("Gramps-XML: als Gramps erkannt, neue Datei bekommt die Endung .ged", () => {
    const a = analyzeMove(localFile("gramps-beispiel.gramps.xml"));
    expect(a.origin).toBe("gramps");
    expect(a.fromGrampsXml).toBe(true);
    expect(a.convertedFrom).toBeUndefined();
    expect(a.individuals).toBe(5);
    expect(a.suggestedName).toBe("gramps-beispiel.ged");
  });

  it("andere Kodierung: nennt die Umwandlung, Umlaute stimmen", () => {
    const file = localFile("ansi.ged");
    const a = analyzeMove(file);
    expect(a.origin).toBe("other");
    expect(a.convertedFrom).toBe("ANSI (Windows-1252)");
    expect(a.individuals).toBe(1);
    expect(file.text).toContain("Jürgen /Müller/");
    expect(file.text).toContain("1 CHAR UTF-8");
  });

  it("Verknüpfungsfehler werden gezählt", () => {
    const a = analyzeMove(localFile("integritaet.ged"));
    expect(a.linkProblems).toBe(13);
    expect(a.invalidDates).toBe(6);
  });

  it("kein Stammbaum: verständlicher Fehler statt eines leeren Berichts", () => {
    const text = (t: string): LocalFile => ({ path: "/downloads/x.ged", name: "x.ged", text: t, stamp: "s1" });
    expect(() => analyzeMove(text("Liebe Tante Erna,\nanbei die Fotos.\n"))).toThrow(NotGedcomError);
    expect(() => analyzeMove(text(""))).toThrow(NotGedcomError);
    expect(() => analyzeMove(text("1 NOTE nur eine Zeile\n"))).toThrow(NotGedcomError);
    expect(() => analyzeMove(text("0 HEAD\n1 CHAR UTF-8\n0 TRLR\n"))).not.toThrow();
  });
});

describe("Dateinamen und Pfade", () => {
  it("schlägt den Namen der heruntergeladenen Datei mit der Endung .ged vor", () => {
    expect(suggestedFileName("Familie Hartmann.GED")).toBe("Familie Hartmann.ged");
    expect(suggestedFileName("stammbaum.gramps")).toBe("stammbaum.ged");
    expect(suggestedFileName("export.2026.ged")).toBe("export.2026.ged");
    expect(suggestedFileName(".ged")).toBe("Stammbaum.ged");
  });

  it("erkennt denselben Pfad (unter Windows ohne Groß-/Kleinschreibung)", () => {
    expect(samePath("/home/a/baum.ged", "/home/a/baum.ged")).toBe(true);
    expect(samePath("/home/a/baum.ged", "/home/a/Baum.ged")).toBe(false);
    expect(samePath("C:\\Users\\A\\baum.ged", "c:/users/a/BAUM.ged")).toBe(true);
    expect(samePath("C:\\Users\\A\\baum.ged", "C:\\Users\\A\\baum2.ged")).toBe(false);
  });
});
