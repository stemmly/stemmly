import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { mediaExtension, mediaFileName, mediaOverview, relinkMedia, removeMediaReferences } from "./media-overview";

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
});
