import { describe, expect, it } from "vitest";
import { child, childValue, childrenOf, parseGedcom } from "./parser";
import { GedcomModel, citationsOf } from "./model";
import { serializeGedcom } from "./serializer";
import { diffRecords } from "./diff";
import { checkIntegrity } from "./integrity";
import { loadSample, loadTestFile } from "./test-files";
import {
  addCitation,
  citationUses,
  createRepository,
  createSource,
  deleteSource,
  findDuplicateSources,
  linkRepository,
  listRepositories,
  listSources,
  mergeSources,
  removeCitation,
  setCitationFields,
  setSourceFields,
  unlinkRepository,
} from "./sources";


describe("Quellen lesen", () => {
  it("listet Quellen mit Archiv und Zitatanzahl", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const sources = listSources(model);
    expect(sources.map((s) => [s.xref, s.title, s.citationCount])).toEqual([
      ["@S1@", "Evangelisches Kirchenbuch Lahr 1680–1750", 3],
      ["@S2@", "Familienchronik Brenner", 0],
    ]);
    expect(sources[0].repositories).toEqual([{ xref: "@R1@", name: "Evangelisches Kirchenbuchamt Lahr", callNumber: "KB 12" }]);
    expect(listRepositories(model)).toMatchObject([{ xref: "@R1@", sourceCount: 1, address: "Kirchstraße 1" }]);
  });

  it("findet Fundstellen mit Kontext", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const uses = citationUses(model).get("@S1@")!.map((u) => [u.personXref, u.context, u.page]);
    expect(uses).toEqual([
      ["@I1@", "Geburt", "Taufen 1690, S. 14, Nr. 7"],
      ["@I3@", "Geburt", "Taufen 1725, S. 88"],
      ["@I1@", "Heirat", "Trauungen 1721, S. 3"],
    ]);
  });

  it("Zitat liefert Datum und Text", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const birth = child(model.individuals.get("@I1@")!, "BIRT")!;
    expect(citationsOf(model, birth)[0]).toMatchObject({ quality: "3", date: "5 MAR 1690", sourceTitle: "Evangelisches Kirchenbuch Lahr 1680–1750" });
  });
});

describe("Quellen bearbeiten", () => {
  it("legt Quelle, Archiv und Zitat an", () => {
    const { text, model, file } = loadTestFile("sonderfaelle.ged");
    const repo = createRepository(model, { name: "Stadtarchiv Lahr", address: "Rathausplatz 4\n77933 Lahr" });
    const src = createSource(model, { title: "Bürgerbuch Lahr", author: "Stadt Lahr" });
    linkRepository(src, repo.xref!, "BB 3");
    const death = child(model.individuals.get("@I4@")!, "DEAT")!;
    addCitation(death, src.xref!, { page: "S. 17", quality: "2", date: "12 MAY 1779", text: "Jakob Wendel, Bürger\nund Bäcker" });
    expect(src.xref).toBe("@S3@");
    expect(repo.xref).toBe("@R2@");

    const out = serializeGedcom(file);
    // Die Testdatei hat LF-Zeilenenden — neue Zeilen übernehmen sie.
    expect(out).not.toContain("\r\n");
    expect(out).toContain("0 @S3@ SOUR\n1 TITL Bürgerbuch Lahr\n1 AUTH Stadt Lahr\n1 REPO @R2@\n2 CALN BB 3\n");
    expect(out).toContain("1 DEAT\n2 DATE BEF 1780\n2 SOUR @S3@\n3 PAGE S. 17\n3 QUAY 2\n3 DATA\n4 DATE 12 MAY 1779\n4 TEXT Jakob Wendel, Bürger\n5 CONT und Bäcker\n");
    expect(out).toContain("1 ADDR Rathausplatz 4\n2 CONT 77933 Lahr\n");
    // Nur die betroffenen Datensätze ändern sich
    const d = diffRecords(text, out);
    expect(d.changed.map((r) => r.xref)).toEqual(["@I4@"]);
    expect(d.added.map((r) => r.xref)).toEqual(["@R2@", "@S3@"]);
    expect(checkIntegrity(new GedcomModel(parseGedcom(out))).filter((i) => i.code === "missingRecord")).toEqual([]);
  });

  it("ändert und entfernt Zitatfelder", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const cit = child(child(model.individuals.get("@I1@")!, "BIRT")!, "SOUR")!;
    setCitationFields(cit, { page: "S. 15", quality: "", date: "", text: "" });
    expect(childValue(cit, "PAGE")).toBe("S. 15");
    expect(child(cit, "QUAY")).toBeUndefined();
    expect(child(cit, "DATA")).toBeUndefined();
    removeCitation(child(model.individuals.get("@I1@")!, "BIRT")!, cit);
    expect(childrenOf(child(model.individuals.get("@I1@")!, "BIRT")!, "SOUR")).toEqual([]);
  });

  it("bearbeitet Quellenfelder und Archiv-Verknüpfung", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const src = model.sources.get("@S1@")!;
    setSourceFields(src, { title: "KB Lahr", author: "", abbreviation: "KB" });
    unlinkRepository(src, "@R1@");
    const info = listSources(model).find((s) => s.xref === "@S1@")!;
    expect(info).toMatchObject({ title: "KB Lahr", author: undefined, abbreviation: "KB", repositories: [] });
  });

  it("löscht nur unbenutzte Quellen (außer erzwungen)", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(deleteSource(model, "@S1@")).toBe(false);
    expect(deleteSource(model, "@S2@")).toBe(true);
    expect(deleteSource(model, "@S1@", true)).toBe(true);
    expect(citationUses(model).size).toBe(0);
    expect(model.sources.size).toBe(0);
  });
});

describe("Doppelte Quellen", () => {
  it("findet und führt zusammen", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const dup = createSource(model, { title: "Evangelisches  Kirchenbuch Lahr 1680-1750", author: "evangelische Kirchengemeinde Lahr", text: "Mikrofilm" });
    addCitation(model.individuals.get("@I4@")!, dup.xref!, { page: "S. 1" });
    const groups = findDuplicateSources(model);
    expect(groups.map((g) => g.map((s) => s.xref))).toEqual([["@S1@", "@S3@"]]);

    expect(mergeSources(model, "@S1@", "@S3@")).toBe(true);
    expect(model.sources.has("@S3@")).toBe(false);
    expect(citationUses(model).get("@S1@")).toHaveLength(4);
    // TEXT fehlte bei @S1@ und wird übernommen
    expect(childValue(model.sources.get("@S1@")!, "TEXT")).toBe("Mikrofilm");
    expect(findDuplicateSources(model)).toEqual([]);
  });
});

describe("Musterfamilie", () => {
  it("29 Quellen, 203 Zitate, Unterstrukturen (EVEN/ROLE) bleiben", () => {
    const { model } = loadSample();
    const sources = listSources(model);
    expect(sources).toHaveLength(29);
    expect(sources.reduce((n, s) => n + s.citationCount, 0)).toBe(203); // „1 SOUR STEMMLY“ im Kopf ist kein Zitat
    // Bearbeiten eines Zitats lässt EVEN/ROLE unberührt
    const uses = citationUses(model).get(sources[0].xref)!;
    setCitationFields(uses[0].node, { quality: "2" });
    expect(child(uses[0].node, "EVEN")).toBeDefined();
  });
});
