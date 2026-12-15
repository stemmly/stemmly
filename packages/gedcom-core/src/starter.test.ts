import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, nameOf } from "./model";
import { validate } from "./edit";
import { checkIntegrity } from "./integrity";
import { createEmptyTree, createStarterTree, starterFileName, type StarterTree } from "./starter";

const NOW = new Date(2026, 11, 13);
const p = (given: string, surname: string, birthDate?: string) => ({ given, surname, birthDate });

const FULL: StarterTree = {
  self: { ...p("Jonas", "Wegener", "2 APR 1984"), sex: "M", birthPlace: "Gießen, Hessen" },
  father: p("Thomas", "Wegener", "1955"),
  mother: { ...p("Petra", "Seibert", "1958") },
  paternalGrandfather: { ...p("Karl", "Wegener", "1925"), deathDate: "1998" },
  paternalGrandmother: { ...p("Elisabeth", "Diehl"), deceased: true },
  maternalGrandfather: p("Heinrich", "Seibert"),
  maternalGrandmother: p("Margarete", "Jung"),
};

const load = (text: string) => new GedcomModel(parseGedcom(text));

describe("createStarterTree", () => {
  it("legt drei Generationen mit richtigen Verknüpfungen an", () => {
    const model = load(createStarterTree(FULL, NOW));
    expect(model.individuals.size).toBe(7);
    expect(model.families.size).toBe(3);
    const self = model.file.records.find((r) => r.tag === "INDI")!;
    expect(nameOf(self).full).toBe("Jonas Wegener");
    const parents = model.parentFamily(self, "preferred")!;
    const father = model.individual(parents.children.find((c) => c.tag === "HUSB")!.value)!;
    const mother = model.individual(parents.children.find((c) => c.tag === "WIFE")!.value)!;
    expect(nameOf(father).full).toBe("Thomas Wegener");
    expect(nameOf(mother).full).toBe("Petra Seibert");
    const fatherParents = model.parentFamily(father, "preferred")!;
    expect(nameOf(model.individual(fatherParents.children.find((c) => c.tag === "HUSB")!.value)!).full).toBe("Karl Wegener");
    const motherParents = model.parentFamily(mother, "preferred")!;
    expect(nameOf(model.individual(motherParents.children.find((c) => c.tag === "WIFE")!.value)!).full).toBe("Margarete Jung");
  });

  it("schreibt Geburt, Tod und Geschlecht", () => {
    const text = createStarterTree(FULL, NOW).replace(/\r\n/g, "\n");
    expect(text).toContain("1 BIRT\n2 DATE 2 APR 1984\n2 PLAC Gießen, Hessen");
    expect(text).toContain("1 DEAT\n2 DATE 1998");
    expect(text).toContain("1 DEAT Y");
    const model = load(text);
    const sexes = [...model.individuals.values()].map((i) => i.children.find((c) => c.tag === "SEX")?.value);
    expect(sexes).toEqual(["M", "M", "F", "M", "F", "M", "F"]);
  });

  it("ist gültiges GEDCOM ohne Befunde und bleibt beim Round-Trip gleich", () => {
    const text = createStarterTree(FULL, NOW);
    expect(text.startsWith("0 HEAD\r\n1 GEDC\r\n2 VERS 5.5.1")).toBe(true);
    expect(text).toContain("1 CHAR UTF-8");
    expect(text).toContain("1 DATE 13 DEC 2026");
    expect(text).toContain("0 @U1@ SUBM\r\n1 NAME Jonas Wegener");
    expect(text.endsWith("0 TRLR\r\n")).toBe(true);
    expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    const model = load(text);
    expect(validate(model)).toEqual([]);
    expect(checkIntegrity(model).filter((i) => i.severity === "error")).toEqual([]);
    expect(serializeGedcom(model.file)).toBe(text);
  });

  it("lässt leere Personen aus", () => {
    const model = load(
      createStarterTree(
        {
          self: p("Mia", "Bender"),
          father: p("", ""),
          mother: p("Andrea", ""),
          // Großeltern väterlicherseits ohne Vater: werden ausgelassen
          paternalGrandfather: p("Otto", "Bender"),
          maternalGrandmother: p("Erna", "Lotz"),
        },
        NOW,
      ),
    );
    expect([...model.individuals.values()].map((i) => nameOf(i).full)).toEqual(["Mia Bender", "Andrea", "Erna Lotz"]);
    expect(model.families.size).toBe(2);
  });

  it("kommt mit nur einer Person aus", () => {
    const model = load(createStarterTree({ self: p("Ben", "") }, NOW));
    expect(model.individuals.size).toBe(1);
    expect(model.families.size).toBe(0);
    expect(validate(model)).toEqual([]);
  });

  it("maskiert @ in Namen und Orten", () => {
    const text = createStarterTree({ self: { given: "A@B", surname: "C", birthPlace: "X@Y" } }, NOW);
    expect(text).toContain("1 NAME A@@B /C/");
    expect(text).toContain("2 PLAC X@@Y");
  });
});

describe("starterFileName", () => {
  it("nimmt den Nachnamen, sonst den Vornamen, sonst den Rückfall", () => {
    expect(starterFileName({ self: p("Jonas", "Wegener") }, "Stammbaum")).toBe("Wegener.ged");
    expect(starterFileName({ self: p("Jonas", "") }, "Stammbaum")).toBe("Jonas.ged");
    expect(starterFileName({ self: p("", "") }, "Stammbaum")).toBe("Stammbaum.ged");
    expect(starterFileName({ self: p("", 'a/b:c*"d') }, "Stammbaum")).toBe("a b c d.ged");
  });
});

describe("createEmptyTree", () => {
  it("liefert einen gültigen, leeren Stammbaum mit Einreicher", () => {
    const text = createEmptyTree("Jonas", NOW);
    const model = new GedcomModel(parseGedcom(text));
    expect(model.individuals.size).toBe(0);
    expect(text).toContain("1 NAME Jonas");
    expect(text).toContain("1 DATE 13 DEC 2026");
    expect(createEmptyTree("  ", NOW)).toContain("1 NAME Stemmly");
  });
});
