import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { mediaExtension, mediaFileName } from "./media-file";
import { mediaOverview, relinkMedia, removeMediaReferences } from "./media-overview";

const TEXT =
  "0 HEAD\n1 CHAR UTF-8\n1 FILE stammbaum.ged\n" +
  "0 @I1@ INDI\n1 NAME Karl /Probe/\n1 OBJE\n2 FORM jpg\n2 FILE medien/karl.jpg\n2 TITL Karl 1920\n2 _PRIM Y\n" +
  "1 BIRT\n2 DATE 1900\n2 OBJE\n3 FILE medien\\taufschein.pdf\n" +
  "1 OBJE @O1@\n" +
  "0 @I2@ INDI\n1 NAME Ida /Probe/\n1 OBJE\n2 FILE ./medien/karl.jpg\n1 OBJE\n2 FILE https://example.org/bild?id=7\n" +
  "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 OBJE @O1@\n1 MARR\n2 OBJE\n3 FILE medien/hochzeit.jpg\n3 FORM JPG\n" +
  "0 @S1@ SOUR\n1 TITL Kirchenbuch\n1 OBJE\n2 FILE medien/kb-seite.png\n" +
  "0 @O1@ OBJE\n1 FILE medien/gruppe.jpg\n2 FORM jpg\n2 TITL Familienfeier\n" +
  "0 @O2@ OBJE\n1 FILE medien/vergessen.jpg\n2 FORM jpg\n" +
  "0 TRLR\n";

const model = () => new GedcomModel(parseGedcom(TEXT));

describe("Foto-Übersicht", () => {
  it("sammelt jede Datei einmal mit allen Verwendungen", () => {
    const items = mediaOverview(model());
    const byUrl = new Map(items.map((i) => [i.url, i]));
    expect(items.map((i) => i.url)).toEqual([
      "medien/karl.jpg",
      "medien\\taufschein.pdf",
      "medien/gruppe.jpg",
      "https://example.org/bild?id=7",
      "medien/hochzeit.jpg",
      "medien/kb-seite.png",
      "medien/vergessen.jpg",
    ]);
    // gleiche Datei trotz „./“: Karl und Ida
    expect(byUrl.get("medien/karl.jpg")!.uses.map((u) => [u.kind, u.record.xref])).toEqual([
      ["person", "@I1@"],
      ["person", "@I2@"],
    ]);
    expect(byUrl.get("medien/karl.jpg")!.title).toBe("Karl 1920");
    expect(byUrl.get("medien\\taufschein.pdf")!.uses).toEqual([expect.objectContaining({ kind: "event", event: "BIRT" })]);
    expect(byUrl.get("medien\\taufschein.pdf")!.image).toBe(false);
    expect(byUrl.get("medien/gruppe.jpg")!.uses.map((u) => u.kind)).toEqual(["person", "family"]);
    expect(byUrl.get("medien/gruppe.jpg")!.title).toBe("Familienfeier");
    expect(byUrl.get("medien/hochzeit.jpg")!.uses[0]).toMatchObject({ kind: "event", event: "MARR" });
    expect(byUrl.get("medien/kb-seite.png")!.uses[0].kind).toBe("source");
    expect(byUrl.get("medien/vergessen.jpg")!.uses[0].kind).toBe("unlinked");
    const remote = byUrl.get("https://example.org/bild?id=7")!;
    expect(remote.remote).toBe(true);
    expect(remote.image).toBe(true);
  });

  it("zerlegt Pfade und Adressen", () => {
    expect(mediaExtension("medien\\Bild.JPG")).toBe("jpg");
    expect(mediaExtension("https://x.org/a/b.png?token=1")).toBe("png");
    expect(mediaExtension("medien/ohne")).toBe("");
    expect(mediaFileName("C:\\Users\\Ida\\Fotos\\oma.jpg")).toBe("oma.jpg");
  });

  it("biegt alle Verweise auf eine Datei um, auch FORM", () => {
    const m = model();
    expect(relinkMedia(m, "medien/karl.jpg", "medien/karl-1920.png")).toBe(2);
    expect(relinkMedia(m, "medien/hochzeit.jpg", "medien/hochzeit-2.jpeg")).toBe(1);
    const out = serializeGedcom(m.file);
    expect(out).toContain("1 OBJE\n2 FORM png\n2 FILE medien/karl-1920.png\n");
    expect(out).toContain("1 OBJE\n2 FILE medien/karl-1920.png\n");
    expect(out).toContain("3 FILE medien/hochzeit-2.jpeg\n3 FORM JPEG\n");
    // sonst bleibt alles Zeichen für Zeichen gleich
    const before = TEXT.split("\n");
    const after = out.split("\n");
    expect(after).toHaveLength(before.length);
    expect(before.filter((l, i) => l !== after[i])).toEqual([
      "2 FORM jpg",
      "2 FILE medien/karl.jpg",
      "2 FILE ./medien/karl.jpg",
      "3 FILE medien/hochzeit.jpg",
      "3 FORM JPG",
    ]);
  });

  it("entfernt Verweise auf eine fehlende Datei samt leerem Medien-Datensatz", () => {
    const m = model();
    expect(removeMediaReferences(m, "medien/karl.jpg")).toBe(2);
    expect(removeMediaReferences(m, "medien/taufschein.pdf")).toBe(1);
    expect(removeMediaReferences(m, "medien/gruppe.jpg")).toBe(2);
    const out = serializeGedcom(m.file);
    expect(out).not.toContain("karl.jpg");
    expect(out).not.toContain("taufschein");
    expect(out).not.toContain("@O1@");
    expect(out).toContain("1 BIRT\n2 DATE 1900\n0 @I2@");
    expect(out).toContain("0 @O2@ OBJE\n1 FILE medien/vergessen.jpg\n");
    const again = new GedcomModel(parseGedcom(out));
    expect(mediaOverview(again).map((i) => i.url)).toEqual([
      "https://example.org/bild?id=7",
      "medien/hochzeit.jpg",
      "medien/kb-seite.png",
      "medien/vergessen.jpg",
    ]);
  });

  it("findet die Fotos der Musterfamilie", () => {
    const text = readFileSync(new URL("../../../testdata/musterfamilie.ged", import.meta.url), "utf8");
    const items = mediaOverview(new GedcomModel(parseGedcom(text)));
    expect(items.length).toBeGreaterThan(5);
    expect(items.every((i) => i.url.startsWith("medien/musterfamilie/") && i.image && !i.remote)).toBe(true);
    expect(items.some((i) => i.url === "musterfamilie.ged")).toBe(false);
  });

  describe("Bilder in Geschichten", () => {
    const STORY =
      "0 HEAD\n1 CHAR UTF-8\n" +
      "0 @I1@ INDI\n1 NAME Karl /Probe/\n1 OBJE\n2 FILE medien/oma küche.jpg\n" +
      "1 NOTE Geschichte: Die Küche\n2 CONT\n2 CONT Vorher.\n2 CONT\n2 CONT ![Oma am Herd](medien/oma%20küche.jpg)\n2 CONT\n2 CONT Nachher.\n" +
      "1 NOTE Gewöhnliche Notiz\n2 CONT zweite Zeile\n" +
      "0 @F1@ FAM\n1 HUSB @I1@\n1 NOTE Story: Trip\n2 CONT\n2 CONT ![](./medien/oma%20küche.jpg)\n2 CONT ![See](medien/nur-hier.jpg)\n" +
      "0 @N1@ NOTE Gemeinsam ![x](medien/oma%20küche.jpg)\n" +
      "0 TRLR\n";
    const story = () => new GedcomModel(parseGedcom(STORY));

    it("zählt sie als Verwendung, auch ohne eigenen Verweis", () => {
      const items = mediaOverview(story());
      expect(items.map((i) => [i.url, i.uses.map((u) => [u.kind, u.record.xref])])).toEqual([
        ["medien/oma küche.jpg", [["person", "@I1@"], ["story", "@I1@"], ["story", "@F1@"]]],
        ["medien/nur-hier.jpg", [["story", "@F1@"]]],
      ]);
      expect(items[1].image).toBe(true);
    });

    it("biegt sie mit um und lässt andere Notizen unverändert", () => {
      const m = story();
      expect(relinkMedia(m, "medien/oma küche.jpg", "medien/oma (neu).jpg")).toBe(4);
      const before = STORY.split("\n");
      const after = serializeGedcom(m.file).split("\n");
      expect(after).toHaveLength(before.length);
      expect(after.filter((l, i) => l !== before[i])).toEqual([
        "2 FILE medien/oma (neu).jpg",
        "2 CONT ![Oma am Herd](medien/oma%20%28neu%29.jpg)",
        "2 CONT ![](medien/oma%20%28neu%29.jpg)",
        "0 @N1@ NOTE Gemeinsam ![x](medien/oma%20%28neu%29.jpg)",
      ]);
    });

    it("biegt einen Pfad um, der über zwei Zeilen geht", () => {
      const m = new GedcomModel(parseGedcom("0 HEAD\n0 @I1@ INDI\n1 NOTE Story: A\n2 CONT ![x](medien/al\n2 CONC t.jpg)\n0 TRLR\n"));
      expect(relinkMedia(m, "medien/alt.jpg", "medien/neu.jpg")).toBe(1);
      expect(serializeGedcom(m.file)).toContain("2 CONT ![x](medien/neu.jpg)\n0 TRLR");
    });

    it("entfernt sie zusammen mit den übrigen Verweisen", () => {
      const m = story();
      expect(removeMediaReferences(m, "medien/oma küche.jpg")).toBe(3);
      expect(mediaOverview(m).map((i) => i.url)).toEqual(["medien/nur-hier.jpg"]);
      // leere Zeilen schreibt setNodeText als „CONT “ mit Leerzeichen
      const out = serializeGedcom(m.file).replaceAll("CONT \n", "CONT\n");
      expect(out).toContain("1 NOTE Geschichte: Die Küche\n2 CONT\n2 CONT Vorher.\n2 CONT\n2 CONT Nachher.\n");
      expect(out).toContain("1 NOTE Story: Trip\n2 CONT\n2 CONT ![See](medien/nur-hier.jpg)\n");
      expect(out).toContain("1 NOTE Gewöhnliche Notiz\n2 CONT zweite Zeile\n");
    });
  });
});
