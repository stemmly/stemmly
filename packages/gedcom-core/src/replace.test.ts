import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { applyReplace, findReplaceHits, replacePattern } from "./replace";

const TEXT =
  "0 HEAD\n1 SOUR Hungen-Export\n1 CHAR UTF-8\n" +
  "0 @I1@ INDI\n1 NAME Karl /Müller/\n2 GIVN Karl\n2 SURN Müller\n1 SEX M\n" +
  "1 BIRT\n2 DATE 1 MAR 1850\n2 PLAC Hungen, Hessen\n1 DEAT Y\n1 OCCU Müller in Hungen\n" +
  "1 NOTE Der Müller von Hungen hatte eine Mühle am Bach. Später zog er nach Hunge\n" +
  "2 CONC n zurück.\n2 CONT Hungener Kirchenbuch S. 12\n1 FAMS @F1@\n" +
  "1 SOUR @S1@\n2 PAGE Hungen, S. 4\n" +
  "0 @I2@ INDI\n1 NAME Anna /Hungen/\n1 FAMS @F1@\n1 OBJE\n2 FILE medien/hungen.jpg\n" +
  "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 MARR\n2 PLAC Hungen\n" +
  "0 @S1@ SOUR\n1 TITL Kirchenbuch Hungen\n" +
  "0 @N1@ NOTE Notiz über hungen\n" +
  "0 TRLR\n";

const model = () => new GedcomModel(parseGedcom(TEXT));
const opts = (o: Partial<Parameters<typeof findReplaceHits>[1]> = {}) => ({ find: "Hungen", replace: "Lich", ...o });

describe("Suchen und Ersetzen", () => {
  it("findet Textfelder, aber keine Daten, Verweise, Dateipfade oder den Kopf", () => {
    const hits = findReplaceHits(model(), opts());
    expect(hits.map((h) => `${h.record.xref ?? h.record.tag} ${h.path.join(".")}`)).toEqual([
      "@I1@ BIRT.PLAC",
      "@I1@ OCCU",
      "@I1@ NOTE",
      "@I1@ SOUR.PAGE",
      "@I2@ NAME",
      "@F1@ MARR.PLAC",
      "@S1@ TITL",
      "@N1@ ",
    ]);
    const note = hits.find((h) => h.path.join() === "NOTE")!;
    expect(note.count).toBe(3); // „Hungen“, über CONC geteiltes „Hungen“, „Hungener“
    expect(note.before).toContain("nach Hungen zurück.\nHungener");
  });

  it("beachtet Groß-/Kleinschreibung, ganze Wörter und Bereiche", () => {
    expect(findReplaceHits(model(), opts({ caseSensitive: true })).some((h) => h.record.xref === "@N1@")).toBe(false);
    const whole = findReplaceHits(model(), opts({ wholeWord: true }));
    expect(whole.find((h) => h.path.join() === "NOTE")!.count).toBe(2);
    expect(findReplaceHits(model(), opts({ scope: "places" })).map((h) => h.path.join("."))).toEqual(["BIRT.PLAC", "MARR.PLAC"]);
    expect(findReplaceHits(model(), opts({ scope: "names" })).map((h) => h.record.xref)).toEqual(["@I2@"]);
    expect(findReplaceHits(model(), opts({ scope: "sources" })).map((h) => h.path.join("."))).toEqual(["SOUR.PAGE", "TITL"]);
    expect(findReplaceHits(model(), opts({ scope: "notes" })).map((h) => h.record.xref)).toEqual(["@I1@", "@N1@"]);
    expect(findReplaceHits(model(), { find: "Y", replace: "N" })).toEqual([]);
    expect(replacePattern({ find: "" })).toBeNull();
  });

  it("ersetzt nur ausgewählte Felder und lässt den Rest Zeichen für Zeichen gleich", () => {
    const m = model();
    const hits = findReplaceHits(m, opts());
    const ids = hits.filter((h) => h.path.join() !== "OCCU").map((h) => h.id);
    expect(applyReplace(m, opts(), ids)).toBe(9);
    const out = serializeGedcom(m.file);
    const before = TEXT.split("\n");
    const after = out.split("\n");
    const changed = before.map((l, i) => (l === after[i] ? null : `${l} → ${after[i]}`)).filter(Boolean);
    expect(changed).toEqual([
      "2 PLAC Hungen, Hessen → 2 PLAC Lich, Hessen",
      "1 NOTE Der Müller von Hungen hatte eine Mühle am Bach. Später zog er nach Hunge → 1 NOTE Der Müller von Lich hatte eine Mühle am Bach. Später zog er nach Lich",
      "2 CONC n zurück. → 2 CONC  zurück.",
      "2 CONT Hungener Kirchenbuch S. 12 → 2 CONT Licher Kirchenbuch S. 12",
      "2 PAGE Hungen, S. 4 → 2 PAGE Lich, S. 4",
      "1 NAME Anna /Hungen/ → 1 NAME Anna /Lich/",
      "2 PLAC Hungen → 2 PLAC Lich",
      "1 TITL Kirchenbuch Hungen → 1 TITL Kirchenbuch Lich",
      "0 @N1@ NOTE Notiz über hungen → 0 @N1@ NOTE Notiz über Lich",
    ]);
    expect(out).toContain("1 OCCU Müller in Hungen");
    expect(out).toContain("2 FILE medien/hungen.jpg");
    expect(out.startsWith("0 HEAD\n1 SOUR Hungen-Export\n")).toBe(true);
  });

  it("entfernt eine CONC-Zeile, die durch das Ersetzen leer wird", () => {
    const m = new GedcomModel(parseGedcom("0 HEAD\n0 @I1@ INDI\n1 NOTE Ein Wort: Hun\n2 CONC gen\n2 CONC  steht hier\n0 TRLR\n"));
    applyReplace(m, opts(), findReplaceHits(m, opts()).map((h) => h.id));
    expect(serializeGedcom(m.file)).toBe("0 HEAD\n0 @I1@ INDI\n1 NOTE Ein Wort: Lich\n2 CONC  steht hier\n0 TRLR\n");
  });

  it("ersetzt @ korrekt und bleibt bei der Beispielfamilie stabil", () => {
    const m = new GedcomModel(parseGedcom("0 HEAD\n0 @I1@ INDI\n1 NOTE Mail an a@@b.de\n0 TRLR\n"));
    applyReplace(m, { find: "b.de", replace: "c@d.de" }, findReplaceHits(m, { find: "b.de", replace: "c@d.de" }).map((h) => h.id));
    expect(serializeGedcom(m.file)).toContain("1 NOTE Mail an a@@c@@d.de");

    const text = readFileSync(resolve(__dirname, "../../../testdata/musterfamilie.ged"), "utf8");
    const big = new GedcomModel(parseGedcom(text));
    const o = { find: "Gießen", replace: "Giessen" };
    const found = findReplaceHits(big, o);
    expect(found.length).toBeGreaterThan(10);
    applyReplace(big, o, found.map((h) => h.id));
    // Nur Zeilen mit „Gießen“ ändern sich, und zwar genau dort
    const before = text.split("\n");
    const after = serializeGedcom(big.file).split("\n");
    expect(after).toHaveLength(before.length);
    const changed = before.filter((l, i) => l !== after[i]);
    expect(changed.length).toBeGreaterThan(10);
    before.forEach((l, i) => expect(after[i]).toBe(l.replaceAll("Gießen", "Giessen")));
  });
});
