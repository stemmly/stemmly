import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, mediaOf, primaryPhotoOf } from "./model";
import { validate } from "./edit";
import { exportGedcom7 } from "./gedcom7-export";
import { importGedcom7 } from "./gedcom7";
import { clampCrop, cropOf, fitCrop, setCrop } from "./crop";
import { photoKey, photoMarkers, photoSuggestions, sharedPhoto, sharedPhotos, tagPerson, untagPerson, usePhotoAsPortrait } from "./photo-tags";

const HEAD = "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n2 FORM LINEAGE-LINKED\n1 CHAR UTF-8\n";

const GED =
  HEAD +
  `0 @I1@ INDI
1 NAME Karl /Muster/
1 OBJE
2 FORM jpg
2 FILE medien/hochzeit-1925.jpg
2 TITL Hochzeit 1925
2 _PRIM Y
2 _CROP
3 TOP 40
3 LEFT 100
3 HEIGHT 120
3 WIDTH 90
0 @I2@ INDI
1 NAME Anna /Schmidt/
1 OBJE
2 FORM jpg
2 FILE medien\\hochzeit-1925.jpg
0 @I3@ INDI
1 NAME Paul /Muster/
1 OBJE
2 FORM jpg
2 FILE medien/paul.jpg
0 @I4@ INDI
1 NAME Lina /Muster/
0 TRLR
`;

const model = () => new GedcomModel(parseGedcom(GED));

describe("cropOf / setCrop", () => {
  it("liest _CROP, CROP und MyHeritage-_POSITION", () => {
    const m = model();
    expect(mediaOf(m.individual("@I1@")!)[0].crop).toEqual({ left: 100, top: 40, width: 90, height: 120 });
    const f = parseGedcom(HEAD + "0 @I1@ INDI\n1 OBJE\n2 FILE a.jpg\n2 _POSITION 330 69 958 906\n0 @I2@ INDI\n1 OBJE @O1@\n2 CROP\n3 WIDTH 10\n3 HEIGHT 20\n0 TRLR\n");
    expect(cropOf(f.records[1].children[0])).toEqual({ left: 330, top: 69, width: 628, height: 837 });
    expect(cropOf(f.records[2].children[0])).toEqual({ left: 0, top: 0, width: 10, height: 20 });
  });

  it("ignoriert ungültige Angaben", () => {
    const f = parseGedcom(HEAD + "0 @I1@ INDI\n1 OBJE\n2 _CROP\n3 WIDTH 0\n3 HEIGHT 5\n2 _POSITION 5 5 3 9\n0 TRLR\n");
    expect(cropOf(f.records[1].children[0])).toBeUndefined();
  });

  it("schreibt _CROP in der Reihenfolge von GEDCOM 7 und ersetzt _POSITION", () => {
    const f = parseGedcom(HEAD + "0 @I1@ INDI\n1 OBJE\n2 FILE a.jpg\n2 _POSITION 1 2 3 4\n2 SOUR @S1@\n0 TRLR\n");
    const link = f.records[1].children[0];
    setCrop(link, { left: 10.4, top: 20.6, width: 30, height: 40 });
    // Zeilenende wie in der Datei
    expect(serializeGedcom(f)).toContain("1 OBJE\n2 FILE a.jpg\n2 _CROP\n3 TOP 21\n3 LEFT 10\n3 HEIGHT 40\n3 WIDTH 30\n2 SOUR @S1@");
    setCrop(link, undefined);
    expect(link.children.map((c) => c.tag)).toEqual(["FILE", "SOUR"]);
  });
});

describe("fitCrop / clampCrop", () => {
  it("erweitert auf das Seitenverhältnis um die Mitte", () => {
    expect(fitCrop({ left: 100, top: 40, width: 90, height: 120 }, 1000, 800, 1)).toEqual({ left: 85, top: 40, width: 120, height: 120 });
  });

  it("bleibt im Bild", () => {
    expect(fitCrop({ left: 0, top: 0, width: 50, height: 100 }, 400, 300, 1)).toEqual({ left: 0, top: 0, width: 100, height: 100 });
    const big = fitCrop({ left: 0, top: 0, width: 400, height: 100 }, 400, 300, 1);
    expect(big).toEqual({ left: 50, top: 0, width: 300, height: 300 });
  });

  it("clampCrop hält Mindestgröße und Bildgrenzen", () => {
    expect(clampCrop({ left: -5, top: 290, width: 2, height: 30 }, 400, 300)).toEqual({ left: 0, top: 270, width: 8, height: 30 });
  });
});

describe("sharedPhotos", () => {
  it("erkennt dieselbe Datei trotz anderer Schreibweise", () => {
    expect(photoKey("medien\\a.jpg")).toBe(photoKey("./medien/a.jpg"));
    const photos = sharedPhotos(model());
    const wedding = photos.get("medien/hochzeit-1925.jpg")!;
    expect(wedding.tags.map((t) => t.person.xref)).toEqual(["@I1@", "@I2@"]);
    expect(wedding.title).toBe("Hochzeit 1925");
    expect(photoMarkers(wedding).map((x) => x.name)).toEqual(["Karl Muster"]);
  });

  it("fasst eingebettete Fotos und Medien-Datensätze zusammen", () => {
    const m = new GedcomModel(parseGedcom(HEAD + "0 @I1@ INDI\n1 OBJE @O1@\n0 @I2@ INDI\n1 OBJE\n2 FILE x.jpg\n0 @O1@ OBJE\n1 FILE x.jpg\n0 TRLR\n"));
    expect(sharedPhoto(m, "x.jpg")?.tags.length).toBe(2);
  });
});

describe("tagPerson / untagPerson", () => {
  it("setzt den Ausschnitt an einem vorhandenen Verweis", () => {
    const m = model();
    tagPerson(m, "medien/hochzeit-1925.jpg", "@I2@", { left: 200, top: 50, width: 80, height: 110 });
    expect(mediaOf(m.individual("@I2@")!)[0].crop).toEqual({ left: 200, top: 50, width: 80, height: 110 });
  });

  it("hängt das Foto an; ohne eigenes Foto wird es das Porträt", () => {
    const m = model();
    tagPerson(m, "medien/hochzeit-1925.jpg", "@I4@", { left: 1, top: 2, width: 3, height: 4 });
    const lina = new GedcomModel(m.file).individual("@I4@")!;
    const photo = primaryPhotoOf(lina)!;
    expect(photo.url).toBe("medien/hochzeit-1925.jpg");
    expect(photo.title).toBe("Hochzeit 1925");
    expect(photo.crop).toEqual({ left: 1, top: 2, width: 3, height: 4 });
    expect(validate(m)).toEqual([]);
  });

  it("verweist auf einen vorhandenen Medien-Datensatz", () => {
    const m = new GedcomModel(parseGedcom(HEAD + "0 @I1@ INDI\n1 OBJE @O1@\n0 @I2@ INDI\n1 OBJE\n2 FILE y.jpg\n0 @O1@ OBJE\n1 FILE x.jpg\n0 TRLR\n"));
    tagPerson(m, "x.jpg", "@I2@", { left: 0, top: 0, width: 5, height: 5 });
    const links = m.individual("@I2@")!.children.filter((c) => c.tag === "OBJE");
    expect(links[1].value).toBe("@O1@");
    expect(cropOf(links[1])).toEqual({ left: 0, top: 0, width: 5, height: 5 });
    // Wer schon ein Foto hat, behält sein Porträt
    expect(links[1].children.some((c) => c.tag === "_PRIM")).toBe(false);
  });

  it("nimmt eine Person vom Foto", () => {
    const m = model();
    expect(untagPerson(m, "medien/hochzeit-1925.jpg", "@I1@")).toBe(true);
    expect(mediaOf(m.individual("@I1@")!)).toEqual([]);
    expect(untagPerson(m, "medien/hochzeit-1925.jpg", "@I4@")).toBe(false);
  });

  it("Foto als Porträt", () => {
    const m = model();
    tagPerson(m, "medien/hochzeit-1925.jpg", "@I3@", { left: 0, top: 0, width: 9, height: 9 });
    expect(primaryPhotoOf(m.individual("@I3@")!)?.url).toBe("medien/paul.jpg");
    usePhotoAsPortrait(m, "medien/hochzeit-1925.jpg", "@I3@");
    expect(primaryPhotoOf(m.individual("@I3@")!)?.url).toBe("medien/hochzeit-1925.jpg");
  });

  it("Round-Trip: unveränderte Datei bleibt byte-identisch", () => {
    const text = GED.replace(/\n/g, "\r\n");
    expect(serializeGedcom(parseGedcom(text))).toBe(text);
  });
});

describe("GEDCOM 7", () => {
  it("Export: _CROP wird CROP am Verweis, der Datensatz bleibt ohne Ausschnitt", () => {
    const out = exportGedcom7(GED).gedcom;
    const lines = out.split(/\r?\n/);
    const karl = lines.indexOf("0 @I1@ INDI");
    const block = lines.slice(karl, lines.indexOf("0 @I2@ INDI"));
    expect(block).toEqual(expect.arrayContaining(["2 CROP", "3 TOP 40", "3 LEFT 100", "3 HEIGHT 120", "3 WIDTH 90"]));
    expect(block.some((l) => /^1 OBJE @O\d+@$/.test(l))).toBe(true);
    expect(out).not.toContain("_CROP");
  });

  it("Import und Export: Ausschnitt bleibt erhalten", () => {
    const back = importGedcom7(exportGedcom7(GED).gedcom).gedcom;
    const m = new GedcomModel(parseGedcom(back));
    expect(primaryPhotoOf(m.individual("@I1@")!, m)?.crop).toEqual({ left: 100, top: 40, width: 90, height: 120 });
  });
});

describe("Familienfotos", () => {
  const FAM =
    HEAD +
    `0 @I1@ INDI
1 NAME Karl /Muster/
1 FAMS @F1@
0 @I2@ INDI
1 NAME Anna /Schmidt/
1 FAMS @F1@
0 @I3@ INDI
1 NAME Paul /Muster/
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
1 OBJE
2 FORM png
2 FILE medien/hochzeit.png
2 TITL Hochzeit
0 TRLR
`;

  it("kennt das Foto der Familie und schlägt Partner und Kinder vor", () => {
    const m = new GedcomModel(parseGedcom(FAM));
    const photo = sharedPhoto(m, "medien/hochzeit.png")!;
    expect(photo.families.map((f) => f.xref)).toEqual(["@F1@"]);
    expect(photo.tags).toEqual([]);
    expect(photoSuggestions(m, photo).map((p) => p.xref)).toEqual(["@I1@", "@I2@", "@I3@"]);
  });

  it("Markieren übernimmt Titel und Dateityp vom Familienfoto", () => {
    const m = new GedcomModel(parseGedcom(FAM));
    tagPerson(m, "medien/hochzeit.png", "@I1@", { left: 18, top: 33, width: 44, height: 44 });
    const karl = primaryPhotoOf(m.individual("@I1@")!)!;
    expect(karl).toMatchObject({ url: "medien/hochzeit.png", title: "Hochzeit", form: "png", primary: true });
    const photo = sharedPhoto(new GedcomModel(m.file), "medien/hochzeit.png")!;
    expect(photoSuggestions(m, photo).map((p) => p.xref)).toEqual(["@I2@", "@I3@"]);
  });
});
