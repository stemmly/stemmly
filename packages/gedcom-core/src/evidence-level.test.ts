import { describe, expect, it } from "vitest";
import {
  ancestorReport, applyFilter, childrenOf, child, citationRating, citationsOf, evidenceLabel, evidenceOf, evidenceState, findGaps, GedcomModel, parseGedcom,
  serializeGedcom, setCitationFields,
} from "./index";

const build = (body: string) => new GedcomModel(parseGedcom(`0 HEAD\n1 GEDC\n2 VERS 5.5.1\n1 CHAR UTF-8\n${body}0 TRLR\n`));
const SOURCES = "0 @S1@ SOUR\n1 TITL Kirchenbuch\n0 @S2@ SOUR\n1 TITL Web Site Schulz\n1 _TYPE Smart Matching\n0 @S3@ SOUR\n1 TITL Index\n1 _TYPE Collection\n";
const person = (body: string) => {
  const m = build(`0 @I1@ INDI\n1 NAME Karl /Müller/\n${body}${SOURCES}`);
  return { m, p: m.individual("@I1@")! };
};
const birth = (body: string) => {
  const { m, p } = person(body);
  const s = evidenceState(m, p, "birth");
  return s.media ? `${s.level}+` : s.level;
};
const cite = (xref: string, quay?: string, rest = "") => `2 SOUR ${xref}\n${quay ? `3 QUAY ${quay}\n` : ""}${rest}`;

describe("Belegstand", () => {
  it("nimmt die beste Quellenangabe von Geburt und Taufe", () => {
    expect(birth("1 BIRT\n2 DATE 1810\n" + cite("@S1@", "3"))).toBe("primary");
    expect(birth("1 BIRT\n2 DATE 1810\n1 CHR\n2 DATE 1810\n" + cite("@S1@", "1") + cite("@S1@", "2"))).toBe("secondary");
    expect(birth("1 BIRT\n2 DATE 1810\n" + cite("@S1@", "0"))).toBe("questionable");
    expect(birth("1 BIRT\n2 PLAC Lich\n" + cite("@S1@"))).toBe("unrated");
  });
  it("MyHeritage: QUAY 4 ist keine Bewertung, fremde Stammbäume sind nie primär", () => {
    expect(birth("1 BIRT\n2 DATE 1810\n" + cite("@S1@", "4"))).toBe("unrated");
    expect(birth("1 BIRT\n2 DATE 1810\n" + cite("@S2@", "3"))).toBe("tree");
    expect(birth("1 BIRT\n2 DATE 1810\n" + cite("@S2@", "3") + cite("@S1@", "1"))).toBe("questionable");
    expect(birth("1 BIRT\n2 DATE 1810\n" + cite("@S3@", "3"))).toBe("primary");
  });
  it("Quelle nur an der Person, keine Quelle, keine Angabe, Belegbild", () => {
    expect(birth("1 BIRT\n2 DATE 1810\n1 SOUR @S1@\n")).toBe("general");
    expect(birth("1 BIRT\n2 DATE 1810\n1 SOUR @S2@\n2 QUAY 3\n")).toBe("tree");
    expect(birth("1 BIRT\n2 DATE 1810\n1 SOUR @S2@\n1 SOUR @S1@\n")).toBe("general");
    expect(birth("1 BIRT\n2 DATE 1810\n")).toBe("none");
    expect(birth("1 SOUR @S1@\n")).toBe("missing");
    expect(birth("1 BIRT\n2 DATE 1810\n" + cite("@S1@", "3", "3 OBJE\n4 FILE medien/a.jpg\n"))).toBe("primary+");
    expect(birth("1 BIRT\n2 DATE 1810\n2 OBJE\n3 FILE medien/a.jpg\n")).toBe("none+");
  });
  it("Tod fehlt nur, wenn die Person gestorben sein muss", () => {
    const groups = (body: string) => {
      const { m, p } = person(body);
      return evidenceOf(m, p, 2026).map((s) => `${s.group} ${s.level}`);
    };
    expect(groups("1 BIRT\n2 DATE 1980\n")).toEqual(["birth none"]);
    expect(groups("1 BIRT\n2 DATE 1810\n")).toEqual(["birth none", "death missing"]);
    expect(groups("1 DEAT Y\n")).toEqual(["birth missing", "death missing"]);
  });
  it("Anzeige am Zitat; Ändern lässt die Datei sonst unberührt", () => {
    const { m, p } = person("1 BIRT\n2 DATE 1810\n" + cite("@S2@", "3") + cite("@S1@", "4") + cite("@S1@", "2"));
    const cites = citationsOf(m, child(p, "BIRT")!);
    expect(cites.map((c) => citationRating(c)?.label)).toEqual(["fremder Stammbaum", undefined, "sekundär"]);
    setCitationFields(cites[1].node, { page: "S. 3" });
    expect(serializeGedcom(m.file)).toContain("3 QUAY 4");
  });
});

describe("Listen und Filter", () => {
  const m = build(
    "0 @I1@ INDI\n1 NAME Karl /Müller/\n1 FAMS @F1@\n1 BIRT\n2 DATE 1810\n1 SOUR @S1@\n" +
      "0 @I2@ INDI\n1 NAME Ida /Kern/\n1 FAMS @F1@\n1 BIRT\n2 DATE 1812\n" + cite("@S1@", "4") +
      "0 @I3@ INDI\n1 NAME Max /Müller/\n1 FAMC @F1@\n1 BIRT\n2 DATE 1840\n" + cite("@S2@", "3") +
      "0 @I4@ INDI\n1 NAME Eva /Müller/\n1 FAMC @F1@\n1 BIRT\n2 DATE 1842\n" + cite("@S1@", "3") +
      "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@\n1 CHIL @I4@\n1 MARR\n2 DATE 1835\n2 SOUR @S1@\n3 QUAY 3\n" + SOURCES,
  );
  const run = (rule: Parameters<typeof applyFilter>[1]["rules"][number]) => [...applyFilter(m, { match: "all", rules: [rule] })];
  it("„Ereignis ohne Quelle“ auch mit Quelle an der Person", () => {
    const gaps = findGaps(m, 2026).filter((g) => g.category === "uncited");
    expect(gaps).toEqual([{ xref: "@I1@", category: "uncited", detail: "Geburt/Taufe: 1810 · nur Quelle an der Person" }]);
    expect(run({ type: "uncited" })).toEqual(["@I1@"]);
    expect(run({ type: "noSource" })).toEqual([]);
  });
  it("Filter Vertrauensstufe: 4 und fremde Stammbäume gelten nicht als primär", () => {
    expect(run({ type: "quality", below: 3 })).toEqual(["@I1@", "@I2@", "@I3@"]);
    expect(run({ type: "quality", below: 1 })).toEqual(["@I1@", "@I2@", "@I3@"]);
  });
  it("Ahnenliste mit Belegstand und Übersicht je Generation", () => {
    const plain = ancestorReport(m, "@I4@", { generations: 3 });
    const doc = ancestorReport(m, "@I4@", { generations: 3, evidence: true });
    const notes = (d: typeof doc) => d.blocks.flatMap((b) => (b.type === "entry" ? (b.notes ?? []) : []));
    expect(notes(plain)).toEqual([]);
    expect(notes(doc)).toEqual([
      "Belegstand: Geburt/Taufe primär; Tod/Bestattung Angabe fehlt",
      "Belegstand: Geburt/Taufe nur Quelle an der Person; Heirat primär; Tod/Bestattung Angabe fehlt",
      "Belegstand: Geburt/Taufe ohne Bewertung; Tod/Bestattung Angabe fehlt",
    ]);
    const table = doc.blocks.filter((b) => b.type === "table").at(-1)!;
    expect(table).toMatchObject({ rows: [["1", "1", "1 von 1", "–", "–"], ["2", "2", "0 von 2", "1 von 1", "–"]] });
    expect(plain.blocks.filter((b) => b.type === "table")).toHaveLength(1);
  });
  it("Bezeichnung bei der Familie", () => {
    expect(evidenceLabel({ group: "marriage", level: "general", media: true })).toBe("nur Quelle an der Familie, mit Belegbild");
    expect(childrenOf(m.family("@F1@")!, "MARR")).toHaveLength(1);
  });
});
