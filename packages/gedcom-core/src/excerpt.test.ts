import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { unzipSync } from "fflate";
import { GedcomModel } from "./model";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { subsetGedcom } from "./filters";
import { checkIntegrity } from "./integrity";
import { buildExcerptZip, excerptMediaPaths, removeTaskNotes, selectExcerpt } from "./excerpt";
import { loadSample, TESTDATA_DIR } from "./test-files";

const { model } = loadSample();
const KARL = "@I500004@";
const JONAS = "@I500001@";

const readMedia = async (path: string) => {
  const full = resolve(TESTDATA_DIR, path);
  return existsSync(full) ? new Uint8Array(readFileSync(full)) : null;
};

describe("Ausschnitt auswählen", () => {
  it("Linie: alle Nachkommen mit eingeheirateten Partnern", () => {
    const set = selectExcerpt(model, { root: KARL, ancestors: 0, descendants: Infinity, spouses: true, siblings: false });
    // Kinder, Enkel, Urenkel
    for (const x of ["@I500002@", "@I500006@", "@I500001@", "@I500009@", "@I500011@", "@I500014@"]) expect(set).toContain(x);
    // Ehefrau, Schwiegerkinder, Partner der Enkel
    for (const x of ["@I500005@", "@I500003@", "@I500008@", "@I500010@", "@I500015@", "@I500017@"]) expect(set).toContain(x);
    // Eltern und Geschwister von Karl nicht
    expect(set).not.toContain("@I500035@");
    expect(set).not.toContain("@I500037@");
  });

  it("Linie ohne Partner und mit Generationengrenze", () => {
    const set = selectExcerpt(model, { root: KARL, ancestors: 0, descendants: 1, spouses: false, siblings: false });
    expect([...set].sort()).toEqual([KARL, "@I500002@", "@I500006@", "@I500007@", "@I500258@"].sort());
  });

  it("Ahnen mit Generationengrenze", () => {
    const set = selectExcerpt(model, { root: JONAS, ancestors: 2, descendants: 0, spouses: false, siblings: false });
    expect([...set].sort()).toEqual([JONAS, "@I500002@", "@I500003@", KARL, "@I500005@", "@I500019@", "@I500020@"].sort());
  });

  it("Ahnen mit Geschwistern", () => {
    const set = selectExcerpt(model, { root: JONAS, ancestors: 2, descendants: 0, spouses: false, siblings: true });
    // Schwester, Tanten und Onkel, Geschwister der Großeltern
    for (const x of ["@I500177@", "@I500258@", "@I500022@", "@I500037@", "@I500040@"]) expect(set).toContain(x);
    // aber nicht deren Kinder (Cousinen)
    expect(set).not.toContain("@I500009@");
  });

  it("beides: Ahnen und Nachkommen", () => {
    const set = selectExcerpt(model, { root: "@I500002@", ancestors: 1, descendants: 1, spouses: true, siblings: false });
    for (const x of [KARL, "@I500005@", JONAS, "@I500177@", "@I500003@"]) expect(set).toContain(x);
  });

  it("unbekannte Person ergibt einen leeren Ausschnitt", () => {
    expect(selectExcerpt(model, { root: "@X@", ancestors: 9, descendants: 9, spouses: true, siblings: true }).size).toBe(0);
  });
});

describe("Ausschnitt als ZIP", () => {
  const keep = selectExcerpt(model, { root: KARL, ancestors: 0, descendants: Infinity, spouses: true, siblings: false });
  const text = subsetGedcom(model, keep).text;

  it("Fotos des Ausschnitts, ohne den Dateinamen aus HEAD", () => {
    const paths = excerptMediaPaths(text);
    expect(paths).toContain("medien/musterfamilie/wegener-karl-1925.png");
    expect(paths).not.toContain("musterfamilie.ged");
    // Heinrich Wegener gehört nicht zum Ausschnitt
    expect(paths).not.toContain("medien/musterfamilie/wegener-heinrich-1894.png");
  });

  it("GEDCOM 5.5.1 mit Ordner medien; Verweise relativ, Datei sauber", async () => {
    const zip = await buildExcerptZip(text, "Linie Karl Wegener", readMedia);
    const files = unzipSync(zip.bytes);
    const names = Object.keys(files);
    expect(names[0]).toBe("Linie Karl Wegener.ged");
    expect(names).toContain("medien/wegener-karl-1925.png");
    expect(zip.media).toBe(names.length - 1);

    const ged = new TextDecoder().decode(files["Linie Karl Wegener.ged"]);
    expect(ged).toMatch(/^0 HEAD/);
    expect(ged).toContain("2 VERS 5.5.1");
    expect(ged).toContain("2 FILE medien/wegener-karl-1925.png");
    expect(ged).not.toContain("medien/musterfamilie/");
    // Jeder Verweis zeigt auf eine Datei im Archiv
    const refs = [...ged.matchAll(/^\d+ FILE (.+)$/gm)].map((m) => m[1].trim()).filter((p) => p.startsWith("medien/"));
    for (const r of refs) expect(names).toContain(r);

    const back = new GedcomModel(parseGedcom(ged));
    expect(back.individuals.size).toBe(keep.size);
    expect(checkIntegrity(back).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("fehlende Fotos werden genannt, der Verweis bleibt", async () => {
    const zip = await buildExcerptZip(text, "x", async (p) => (p.includes("karl") ? null : readMedia(p)));
    expect(zip.skipped).toEqual(["medien/musterfamilie/wegener-karl-1925.png"]);
    const ged = new TextDecoder().decode(unzipSync(zip.bytes)["x.ged"]);
    expect(ged).toContain("FILE medien/musterfamilie/wegener-karl-1925.png");
  });

  it("gleiche Dateinamen aus verschiedenen Ordnern bleiben getrennt; Bilder in Geschichten", async () => {
    const src = [
      "0 HEAD",
      "1 CHAR UTF-8",
      "0 @I1@ INDI",
      "1 NAME Anna /Test/",
      "1 OBJE",
      "2 FILE a/foto.jpg",
      "1 OBJE",
      "2 FILE b/foto.jpg",
      "1 NOTE Geschichte: Sommer",
      "2 CONT ![Am See](c/see.jpg)",
      "0 TRLR",
      "",
    ].join("\n");
    const zip = await buildExcerptZip(src, "t", async () => new Uint8Array([1, 2, 3]));
    const files = unzipSync(zip.bytes);
    expect(Object.keys(files).sort()).toEqual(["medien/foto-2.jpg", "medien/foto.jpg", "medien/see.jpg", "t.ged"]);
    const ged = new TextDecoder().decode(files["t.ged"]);
    expect(ged).toContain("2 FILE medien/foto.jpg");
    expect(ged).toContain("2 FILE medien/foto-2.jpg");
    expect(ged).toContain("![Am See](medien/see.jpg)");
  });
});

describe("Aufgaben entfernen", () => {
  it("nur Aufgaben-Notizen fallen weg", () => {
    const src = ["0 HEAD", "0 @I1@ INDI", "1 NAME A /B/", "1 NOTE Aufgabe: Kirchenbuch prüfen", "1 NOTE Bleibt", "0 TRLR", ""].join("\n");
    const out = removeTaskNotes(src);
    expect(out).not.toContain("Aufgabe:");
    expect(out).toContain("1 NOTE Bleibt");
    // ohne Aufgaben unverändert
    expect(removeTaskNotes(serializeGedcom(parseGedcom(out)))).toBe(out);
  });
});
