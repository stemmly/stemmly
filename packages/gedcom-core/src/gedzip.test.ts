import { describe, expect, it } from "vitest";
import { zipSync } from "fflate";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildGedzip, GedzipError, gedzipTreeName, isZip, readGedzip, replaceFilePaths } from "./gedzip";
import { unzipSync } from "fflate";
import { isGedcom7 } from "./gedcom7";
import { EXCHANGE_LIMITS } from "./exchange-package";
import { loadSample, TESTDATA_DIR } from "./test-files";

const PNG = new Uint8Array(readFileSync(resolve(TESTDATA_DIR, "medien/foto.png")));
const enc = (s: string) => new TextEncoder().encode(s);
const ged = (...lines: string[]) => enc([...lines, "0 TRLR", ""].join("\n"));

const GED7 = ged(
  "0 HEAD",
  "1 GEDC",
  "2 VERS 7.0",
  "0 @I1@ INDI",
  "1 NAME Anna /Keller/",
  "1 OBJE @O1@",
  "0 @O1@ OBJE",
  "1 FILE media/anna%20keller.png",
  "2 FORM image/png",
  "1 FILE media/stimme.mp3",
  "2 FORM audio/mpeg",
);

const GED551 = ged(
  "0 HEAD",
  "1 GEDC",
  "2 VERS 5.5.1",
  "2 FORM LINEAGE-LINKED",
  "1 CHAR UTF-8",
  "0 @I1@ INDI",
  "1 OBJE",
  "2 FILE fotos/a.png",
  "1 OBJE",
  "2 FILE ./fotos/a.png",
  "1 OBJE",
  "2 FILE https://example.org/b.png",
  "1 OBJE",
  "2 FILE fehlt.png",
  "1 OBJE",
  "2 FILE brief.pdf",
  "1 OBJE",
  "2 FILE falsch.png",
  "1 OBJE",
  "2 FILE ../ausserhalb.png",
  "1 OBJE",
  "2 FILE /home/x/absolut.png",
);

describe("GEDZIP lesen", () => {
  it("GEDCOM 7 mit Foto: umgewandelt, Pfad dekodiert, Ton nicht übernommen", () => {
    const zip = zipSync({ "gedcom.ged": GED7, "media/anna keller.png": PNG, "media/stimme.mp3": enc("ID3") });
    expect(isZip(zip)).toBe(true);
    const r = readGedzip(zip);
    expect(r.convertedFrom).toBe("GEDCOM 7.0");
    expect(r.gedcom).toContain("2 VERS 5.5.1");
    expect(r.media.map((m) => [m.path, m.entry, m.bytes.length])).toEqual([["media/anna keller.png", "media/anna keller.png", PNG.length]]);
    expect(r.skipped).toEqual([{ path: "media/stimme.mp3", reason: "notImage" }]);
  });

  it("GEDCOM 5.5.1: Adressen, absolute Pfade, fehlende, unsichere und falsche Dateien", () => {
    const zip = zipSync({
      "gedcom.ged": GED551,
      "fotos/a.png": PNG,
      "brief.pdf": enc("%PDF-1.4"),
      "falsch.png": enc("kein Bild"),
      "../ausserhalb.png": PNG,
    });
    const r = readGedzip(zip);
    expect(r.convertedFrom).toBeUndefined();
    expect(r.media.map((m) => m.path)).toEqual(["fotos/a.png", "./fotos/a.png"]);
    expect(r.media.every((m) => m.entry === "fotos/a.png")).toBe(true);
    expect(r.skipped).toEqual([
      { path: "fehlt.png", reason: "missing" },
      { path: "brief.pdf", reason: "notImage" },
      { path: "../ausserhalb.png", reason: "unsafe" },
      { path: "falsch.png", reason: "notImage" },
    ]);
  });

  it("Nicht-UTF-8 (ANSI) wird umgewandelt", () => {
    const ansi = new Uint8Array([...enc("0 HEAD\n1 CHAR ANSI\n0 @I1@ INDI\n1 NAME J"), 0xfc, ...enc("rgen /M/\n0 TRLR\n")]);
    const r = readGedzip(zipSync({ "gedcom.ged": ansi }));
    expect(r.convertedFrom).toBe("ANSI (Windows-1252)");
    expect(r.gedcom).toContain("1 NAME Jürgen /M/");
  });

  it("Fehler: kein ZIP, ohne gedcom.ged, zu viele Einträge, zu groß", () => {
    const code = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return e instanceof GedzipError ? e.code : String(e);
      }
      return "kein Fehler";
    };
    expect(code(() => readGedzip(GED551))).toBe("notZip");
    expect(code(() => readGedzip(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])))).toBe("notZip");
    expect(code(() => readGedzip(zipSync({ "tree.ged": GED551 })))).toBe("treeMissing");
    const many = zipSync({ "gedcom.ged": GED551, "a.png": PNG, "b.png": PNG });
    expect(code(() => readGedzip(many, { ...EXCHANGE_LIMITS, maxEntries: 2 }))).toBe("tooManyEntries");
    expect(code(() => readGedzip(many, { ...EXCHANGE_LIMITS, maxGedcomBytes: 10 }))).toBe("tooLarge");
  });

  it("zu große Bilder werden nicht übernommen", () => {
    const zip = zipSync({ "gedcom.ged": GED551, "fotos/a.png": PNG });
    const r = readGedzip(zip, { ...EXCHANGE_LIMITS, maxMediaBytes: 10 });
    expect(r.media).toEqual([]);
    expect(r.skipped).toContainEqual({ path: "fotos/a.png", reason: "tooLarge" });
  });
});

describe("FILE-Pfade umschreiben", () => {
  it("ersetzt nur die genannten Pfade, mit @-Schreibweise", () => {
    const text = "0 @I1@ INDI\n1 OBJE\n2 FILE a.png\n1 OBJE\n2 FILE b.png\n0 TRLR\n";
    expect(replaceFilePaths(text, new Map([["a.png", "medien/a@b.png"]]))).toBe(
      "0 @I1@ INDI\n1 OBJE\n2 FILE medien/a@@b.png\n1 OBJE\n2 FILE b.png\n0 TRLR\n",
    );
    expect(replaceFilePaths(text, new Map())).toBe(text);
  });

  it("Name des neuen Stammbaums", () => {
    expect(gedzipTreeName("Familie Keller.gdz")).toBe("Familie Keller");
    expect(gedzipTreeName("export.GDZ")).toBe("export");
  });
});

describe("GEDZIP schreiben", () => {
  const tree = new TextDecoder().decode(
    ged(
      "0 HEAD",
      "1 GEDC",
      "2 VERS 5.5.1",
      "2 FORM LINEAGE-LINKED",
      "1 CHAR UTF-8",
      "0 @I1@ INDI",
      "1 NAME Anna /Keller/",
      "1 OBJE",
      "2 FILE medien/Anna Keller.png",
      "3 FORM png",
      "2 _PRIM Y",
      "1 OBJE",
      "2 FILE ../außerhalb/b.png",
      "3 FORM png",
      "1 OBJE",
      "2 FILE medien/fehlt.png",
      "3 FORM png",
      "1 OBJE",
      "2 FILE https://example.org/c.png",
      "3 FORM png",
    ),
  );
  const read = async (path: string) => (path === "medien/fehlt.png" ? null : PNG);

  it("packt gedcom.ged (GEDCOM 7) und die Fotos", async () => {
    const built = await buildGedzip(tree, read);
    expect(built.media).toBe(2);
    expect(built.skipped).toEqual(["medien/fehlt.png"]);
    const files = unzipSync(built.bytes);
    expect(Object.keys(files)).toEqual(["gedcom.ged", "media/0001-b.png", "medien/Anna Keller.png"]);
    const text = new TextDecoder().decode(files["gedcom.ged"]);
    expect(isGedcom7(text)).toBe(true);
    expect(text).toContain("1 FILE medien/Anna%20Keller.png\n2 FORM image/png");
    expect(text).toContain("1 FILE media/0001-b.png");
    // fehlende Datei und Internetadresse bleiben Verweise
    expect(text).toContain("1 FILE medien/fehlt.png");
    expect(text).toContain("1 FILE https://example.org/c.png");
  });

  it("Stemmly liest die eigene GEDZIP-Datei wieder", async () => {
    const back = readGedzip((await buildGedzip(tree, read)).bytes);
    expect(back.convertedFrom).toBe("GEDCOM 7.0");
    expect(back.media.map((m) => [m.path, m.entry])).toEqual([
      ["medien/Anna Keller.png", "medien/Anna Keller.png"],
      ["media/0001-b.png", "media/0001-b.png"],
    ]);
    expect(back.skipped).toEqual([{ path: "medien/fehlt.png", reason: "missing" }]);
  });

  it("zu große Dateien bleiben draußen", async () => {
    const built = await buildGedzip(tree, read, { ...EXCHANGE_LIMITS, maxMediaBytes: 10 });
    expect(built.media).toBe(0);
    expect(built.skipped).toHaveLength(3);
  });
});

describe("GEDZIP: Dateiname im Kopf", () => {
  it("HEAD.FILE ist kein Foto", async () => {
    const { text } = loadSample();
    const read: string[] = [];
    const z = await buildGedzip(text, async (p) => (read.push(p), null));
    expect(read).not.toContain("musterfamilie.ged");
    expect(z.skipped).not.toContain("musterfamilie.ged");
  });
});
