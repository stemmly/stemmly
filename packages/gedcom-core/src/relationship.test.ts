import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { GedcomModel, nameOf } from "./model";
import { bloodLabel, relationship } from "./relationship";
import { loadRealGed, loadSample, REAL_GED } from "./test-files";

/**
 * Testfamilie:
 *   Opa(I1) ∞ Oma(I2)        Opa(I1) ∞ Zweitfrau(I9)
 *     ├─ Vater(I3) ∞ Mutter(I4)        └─ Halbonkel(I10)
 *     │    ├─ Ich(I5) ∞ Partnerin(I11)
 *     │    │    └─ Sohn(I12) ∞ Schwiegertochter(I13)
 *     │    └─ Schwester(I6) ∞ Schwager(I14)
 *     │         └─ Nichte(I15)
 *     └─ Tante(I7)
 *          └─ Cousin(I8)
 *               └─ Cousinkind(I16)
 *   Partnerin(I11) hat Vater SchwVater(I17)
 */
const lines = [
  "0 HEAD",
  ...person("I1", "Opa", "M", { fams: ["F1", "F5"] }),
  ...person("I2", "Oma", "F", { fams: ["F1"] }),
  ...person("I3", "Vater", "M", { famc: "F1", fams: ["F2"] }),
  ...person("I4", "Mutter", "F", { fams: ["F2"] }),
  ...person("I5", "Ich", "M", { famc: "F2", fams: ["F6"] }),
  ...person("I6", "Schwester", "F", { famc: "F2", fams: ["F7"] }),
  ...person("I7", "Tante", "F", { famc: "F1", fams: ["F3"] }),
  ...person("I8", "Cousin", "M", { famc: "F3", fams: ["F4"] }),
  ...person("I9", "Zweitfrau", "F", { fams: ["F5"] }),
  ...person("I10", "Halbonkel", "M", { famc: "F5" }),
  ...person("I11", "Partnerin", "F", { famc: "F9", fams: ["F6"] }),
  ...person("I12", "Sohn", "M", { famc: "F6", fams: ["F8"] }),
  ...person("I13", "Schwiegertochter", "F", { fams: ["F8"] }),
  ...person("I14", "Schwager", "M", { fams: ["F7"] }),
  ...person("I15", "Nichte", "F", { famc: "F7" }),
  ...person("I16", "Cousinkind", "F", { famc: "F4" }),
  ...person("I17", "SchwVater", "M", { fams: ["F9"] }),
  ...fam("F1", "I1", "I2", ["I3", "I7"]),
  ...fam("F2", "I3", "I4", ["I5", "I6"]),
  ...fam("F3", undefined, "I7", ["I8"]),
  ...fam("F4", "I8", undefined, ["I16"]),
  ...fam("F5", "I1", "I9", ["I10"]),
  ...fam("F6", "I5", "I11", ["I12"]),
  ...fam("F7", "I14", "I6", ["I15"]),
  ...fam("F8", "I12", "I13", []),
  ...fam("F9", "I17", undefined, ["I11"]),
  "0 TRLR",
];

function person(id: string, name: string, sex: string, o: { famc?: string; fams?: string[] }): string[] {
  return [
    `0 @${id}@ INDI`,
    `1 NAME ${name} /Test/`,
    `1 SEX ${sex}`,
    ...(o.famc ? [`1 FAMC @${o.famc}@`] : []),
    ...(o.fams ?? []).map((f) => `1 FAMS @${f}@`),
  ];
}

function fam(id: string, husb: string | undefined, wife: string | undefined, children: string[]): string[] {
  return [
    `0 @${id}@ FAM`,
    ...(husb ? [`1 HUSB @${husb}@`] : []),
    ...(wife ? [`1 WIFE @${wife}@`] : []),
    ...children.map((c) => `1 CHIL @${c}@`),
  ];
}

const model = new GedcomModel(parseGedcom(lines.join("\r\n")));
const rel = (b: string, a = "I5") => relationship(model, `@${a}@`, `@${b}@`).label;

describe("relationship: Bezeichnungen", () => {
  it("Vorfahren, Nachkommen, Geschwister", () => {
    expect(rel("I3")).toBe("Vater");
    expect(rel("I1")).toBe("Großvater");
    expect(rel("I2")).toBe("Großmutter");
    expect(rel("I5", "I1")).toBe("Enkel");
    expect(rel("I12", "I1")).toBe("Urenkel");
    expect(rel("I6")).toBe("Schwester");
  });

  it("Onkel/Tante, Neffe/Nichte, Cousins, halbbürtig", () => {
    expect(rel("I7")).toBe("Tante");
    expect(rel("I10")).toBe("Onkel (halbbürtig)");
    expect(rel("I15")).toBe("Nichte");
    expect(rel("I8")).toBe("Cousin 1. Grades");
    expect(rel("I16")).toBe("Cousine 1. Grades, 1 Generation jünger");
    expect(rel("I5", "I16")).toBe("Cousin 1. Grades, 1 Generation älter");
    expect(rel("I12", "I8")).toBe("Cousin 1. Grades, 1 Generation jünger");
  });

  it("Partner und angeheiratete Verwandte", () => {
    expect(rel("I11")).toBe("Ehefrau");
    expect(rel("I13")).toBe("Schwiegertochter");
    expect(rel("I14")).toBe("Schwager");
    expect(rel("I17")).toBe("Schwiegervater");
    expect(rel("I4", "I1")).toBe("Schwiegertochter");
    expect(rel("I9")).toBe("Ehefrau des Großvaters");
    expect(rel("I14", "I3")).toBe("Schwiegersohn");
    expect(rel("I14", "I1")).toBe("Ehemann der Enkelin");
  });

  it("liefert Pfade zum gemeinsamen Vorfahren", () => {
    const r = relationship(model, "@I5@", "@I8@");
    expect(r.blood!.ancestors.sort()).toEqual(["@I1@", "@I2@"]);
    expect(r.blood!.pathA).toEqual(["@I5@", "@I3@", "@I1@"]);
    expect(r.blood!.pathB).toEqual(["@I8@", "@I7@", "@I1@"]);
  });

  it("Blutsverwandte des Partners", () => {
    expect(rel("I17", "I13")).toBe("Großvater des Ehemanns");
  });

  it("findet weitläufige Verbindungen als Kette", () => {
    const r = relationship(model, "@I13@", "@I14@");
    expect(r.kind).toBe("path");
    expect(r.label).toBe("Ehemann → Vater → Vater → Tochter → Ehemann");
  });

  it("Bezeichnungen für entfernte Generationen", () => {
    expect(bloodLabel(4, 0, "M")).toBe("Ururgroßvater");
    expect(bloodLabel(7, 0, "F")).toBe("5× Ur-Großmutter");
    expect(bloodLabel(4, 1, "M")).toBe("Urgroßonkel");
    expect(bloodLabel(1, 3, "F")).toBe("Großnichte");
    expect(bloodLabel(3, 3, "M")).toBe("Cousin 2. Grades");
    expect(bloodLabel(4, 2, "F")).toBe("Cousine 1. Grades, 2 Generationen älter");
  });
});

describe("Verwandtschaft in der Musterfamilie", () => {
  const { model } = loadSample();
  const label = (xref: string) => relationship(model, "@I500001@", xref).label;
  it("benennt Verwandte des Probanden", () => {
    expect(label("@I500255@")).toBe("Cousin 1. Grades"); // Tim Seibert
    expect(label("@I500035@")).toBe("Urgroßvater"); // Heinrich Wegener
    expect(label("@I500184@")).toBe("Großonkel (halbbürtig)"); // Walter Wegener, zweite Ehe von Nr. 8
    expect(label("@I500257@")).toBe("Cousine 1. Grades (durch Adoption)"); // Lea Kraft
    expect(label("@I500192@")).toBe("Urururgroßonkel"); // Auswanderer Johann Georg Weber
  });
  it("ordnet alle Personen ein", () => {
    const kinds: Record<string, number> = {};
    for (const x of model.individuals.keys()) {
      const k = relationship(model, "@I500001@", x).kind;
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    // „none“: das nicht verknüpfte MyHeritage-Doppel Katharina Roth / Catharina Rothe
    expect(kinds).toEqual({ self: 1, blood: 227, inlaw: 32, spouse: 1, social: 1, none: 2 });
  });
});

describe.skipIf(!REAL_GED)("Verwandtschaft in der eigenen Datei (STEMMLY_REAL_GED)", () => {
  const real = REAL_GED ? loadRealGed().model : loadSample().model;
  it("berechnet alle Beziehungen zur Bezugsperson schnell", () => {
    const home = real.file.records.find((r) => r.tag === "INDI")!.xref!;
    const t = performance.now();
    const kinds: Record<string, number> = {};
    for (const x of real.individuals.keys()) {
      const k = relationship(real, home, x).kind;
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    const ms = performance.now() - t;
    console.log(`Bezugsperson ${nameOf(real.individual(home)!).full}: ${JSON.stringify(kinds)} in ${ms.toFixed(0)} ms`);
    expect(kinds.none ?? 0).toBeLessThan(real.individuals.size);
    expect(ms / real.individuals.size).toBeLessThan(20);
  });
});

describe("Verwandtschaft auf Englisch", () => {
  const en = (up: number, down: number, sex: "M" | "F" | "U" | undefined, half = false) => bloodLabel(up, down, sex, half, "en");
  it.each([
    [0, 1, "M", false, "son"],
    [0, 2, "F", false, "granddaughter"],
    [0, 3, "M", false, "great-grandson"],
    [0, 4, "M", false, "great-great-grandson"],
    [0, 5, "F", false, "3rd great-granddaughter"],
    [1, 0, "F", false, "mother"],
    [3, 0, "M", false, "great-grandfather"],
    [6, 0, "M", false, "4th great-grandfather"],
    [1, 1, "M", false, "brother"],
    [1, 1, "F", true, "half-sister"],
    [1, 2, "F", false, "niece"],
    [1, 3, "M", false, "great-nephew"],
    [2, 1, "F", false, "aunt"],
    [3, 1, "M", true, "half-great-uncle"],
    [2, 2, undefined, false, "first cousin"],
    [3, 3, "F", false, "second cousin"],
    [2, 3, "M", false, "first cousin once removed"],
    [4, 2, "M", false, "first cousin twice removed"],
    [5, 2, "M", false, "first cousin 3 times removed"],
    [3, 3, "M", true, "half second cousin"],
    [12, 12, "M", false, "11th cousin"],
  ] as const)("up %i, down %i, %s, halb %s → %s", (up, down, sex, half, label) => {
    expect(en(up, down, sex, half)).toBe(label);
  });
});

describe("Musterfamilie auf Englisch", () => {
  const { model } = loadSample();
  const label = (xref: string) => relationship(model, "@I500001@", xref, "en").label;
  it("Blutsverwandte, Adoption, Angeheiratete", () => {
    expect(label("@I500255@")).toBe("first cousin");
    expect(label("@I500035@")).toBe("great-grandfather");
    expect(label("@I500184@")).toBe("half-great-uncle");
    expect(label("@I500257@")).toBe("first cousin (by adoption)");
    expect(label("@I500192@")).toBe("4th great-uncle"); // „Urururgroßonkel“
  });
});
