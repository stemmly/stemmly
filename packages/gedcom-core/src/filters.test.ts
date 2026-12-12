import { describe, expect, it } from "vitest";
import { loadTestFile } from "./test-files";
import { applyFilter, describeRule, normalizeFilters, subsetGedcom, type FilterItem } from "./filters";
import { GedcomModel } from "./model";
import { parseGedcom } from "./parser";
import { livingPersons } from "./privacy";
import { normalizeTreeSettings } from "./settings";

const { model } = loadTestFile("sonderfaelle.ged");
const run = (rules: FilterItem[], match: "all" | "any" = "all", ctx = {}) => [...applyFilter(model, { match, rules }, ctx)].sort();

describe("Filterregeln", () => {
  it("Name, auch phonetisch und über weitere Namen", () => {
    expect(run([{ type: "name", text: "keller" }])).toEqual(["@I2@"]);
    expect(run([{ type: "name", text: "Keller", phonetic: true }])).toEqual(["@I13@", "@I2@"]); // Keler klingt gleich
    expect(run([{ type: "name", text: "anna brenner" }])).toEqual(["@I2@"]); // Ehename
    expect(run([{ type: "name", text: "Schorsch" }])).toEqual(["@I1@"]); // Spitzname
  });

  it("Geschlecht, Lebensdaten, Ort, Ereignis", () => {
    expect(run([{ type: "sex", sex: "U" }])).toEqual(["@I10@"]);
    expect(run([{ type: "born", from: 1750, to: 1760 }])).toEqual(["@I5@", "@I9@"]);
    expect(run([{ type: "born", from: 1750, to: 1761 }])).toEqual(["@I11@", "@I5@", "@I9@"]); // „1760/61“ = 1761
    expect(run([{ type: "died", to: 1760 }])).toEqual(expect.arrayContaining(["@I10@", "@I6@"]));
    expect(run([{ type: "place", text: "offenburg" }])).toEqual(["@I2@"]);
    expect(run([{ type: "event", tag: "ADOP" }])).toEqual(["@I5@"]);
    expect(run([{ type: "lived", from: 1800, to: 1800 }])).toEqual(expect.arrayContaining(["@I5@", "@I9@", "@I11@"]));
  });

  it("Vorfahren, Nachkommen, Blutsverwandte", () => {
    expect(run([{ type: "ancestorOf", xref: "@I5@" }])).toEqual(["@I1@", "@I2@", "@I3@", "@I6@"]);
    expect(run([{ type: "ancestorOf", xref: "@I5@", generations: 1 }])).toEqual(["@I3@", "@I6@"]);
    expect(run([{ type: "descendantOf", xref: "@I7@" }])).toEqual(["@I5@", "@I9@"]); // auch Adoptiv-/Pflegekinder
    const rel = run([{ type: "relatedTo", xref: "@I5@" }]);
    expect(rel).toEqual(expect.arrayContaining(["@I1@", "@I3@", "@I10@"]));
    expect(rel).not.toContain("@I7@"); // Adoptivvater ist nicht blutsverwandt
  });

  it("Quellen, Vertrauensstufe, Lebende, Prüfbefunde, geändert seit", () => {
    const noSrc = run([{ type: "noSource" }]);
    expect(noSrc).not.toContain("@I1@");
    expect(noSrc).toContain("@I4@");
    expect(run([{ type: "quality", below: 3 }])).not.toContain("@I1@"); // QUAY 3 vorhanden
    expect(run([{ type: "quality", below: 3 }])).toContain("@I3@"); // nur QUAY 2
    const living = livingPersons(model);
    expect(run([{ type: "living" }], "all", { living })).toEqual([...living].sort());
    expect(run([{ type: "hasIssue" }], "all", { withIssues: new Set(["@I4@"]) })).toEqual(["@I4@"]);
    const m = new GedcomModel(parseGedcom("0 HEAD\n0 @I1@ INDI\n1 CHAN\n2 DATE 5 MAR 2026\n0 @I2@ INDI\n1 CHAN\n2 DATE 1 JAN 2020\n0 TRLR\n"));
    expect([...applyFilter(m, { match: "all", rules: [{ type: "changedSince", date: "2026-01-01" }] })]).toEqual(["@I1@"]);
  });

  it("UND, ODER, NICHT", () => {
    expect(run([{ type: "sex", sex: "F" }, { type: "born", from: 1750 }])).toEqual(["@I15@", "@I5@", "@I9@"].filter((x) => run([{ type: "sex", sex: "F" }]).includes(x) && run([{ type: "born", from: 1750 }]).includes(x)));
    const any = run([{ type: "sex", sex: "U" }, { type: "event", tag: "ADOP" }], "any");
    expect(any).toEqual(["@I10@", "@I5@"]);
    expect(run([{ type: "sex", sex: "M", not: true }])).not.toContain("@I1@");
    expect(run([])).toHaveLength(model.individuals.size);
  });

  it("Beschreibung und robustes Einlesen", () => {
    expect(describeRule({ type: "descendantOf", xref: "@I7@", generations: 3, not: true }, () => "Karl Seiler")).toBe(
      "NICHT Nachkomme von Karl Seiler (3 Gen.)",
    );
    expect(describeRule({ type: "changedSince", date: "2026-03-05" })).toBe("Geändert seit 05.03.2026");
    expect(normalizeFilters([{ id: "a", name: "X", match: "any", rules: [{ type: "living" }, { type: "kaputt" }, null] }, "unsinn"])).toEqual([
      { id: "a", name: "X", match: "any", rules: [{ type: "living" }] },
    ]);
    expect(normalizeTreeSettings({}).filters).toEqual([]);
  });
});

describe("Teilbaum exportieren", () => {
  it("nur Vorfahren von Maria: Familien und Quellen passend", () => {
    const keep = new Set(["@I5@", ...applyFilter(model, { match: "all", rules: [{ type: "ancestorOf", xref: "@I5@" }] })]);
    const r = subsetGedcom(model, keep);
    const sub = new GedcomModel(parseGedcom(r.text));
    expect([...sub.individuals.keys()].sort()).toEqual([...keep].sort());
    expect([...sub.families.keys()].sort()).toEqual(["@F1@", "@F2@"]);
    // Adoptivfamilie F3 hat nur noch Maria → entfällt samt FAMC
    expect(r.text).not.toContain("@F3@");
    expect(r.text).not.toContain("@I7@");
    expect(sub.sources.size).toBeGreaterThan(0); // S1 wird von I1/I3 zitiert
    expect(r.text).toMatch(/0 TRLR\n?$/);
  });
});

describe("Markierungen", () => {
  it("Filterregel und Einstellungen", () => {
    const ctx = { tags: { "@I1@": ["t1"], "@I5@": ["t1", "t2"] } };
    expect(run([{ type: "tag", tag: "t1" }], "all", ctx)).toEqual(["@I1@", "@I5@"]);
    expect(run([{ type: "tag", tag: "t2" }], "all", ctx)).toEqual(["@I5@"]);
    expect(describeRule({ type: "tag", tag: "t1" }, undefined, () => "Forschung offen")).toBe("Hat Markierung „Forschung offen“");
    const s = normalizeTreeSettings({
      tags: { defs: [{ id: "t1", name: "Offen", color: "#b00" }, { id: 5 }], assigned: { "@I1@": ["t1", "weg"], "@I2@": ["weg"] } },
    });
    expect(s.tags).toEqual({ defs: [{ id: "t1", name: "Offen", color: "#b00" }], assigned: { "@I1@": ["t1"] } });
  });
});
