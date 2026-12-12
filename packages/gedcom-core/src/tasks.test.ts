import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, notesOf } from "./model";
import { addTask, allTasks, removeTask, setTaskDone, setTaskText, tasksOf } from "./tasks";
import { setNote } from "./edit";

const make = () => {
  const file = parseGedcom("0 HEAD\n0 @I1@ INDI\n1 NAME Anna /Keller/\n1 NOTE Aufgabe: Taufbuch Lahr 1720 prüfen\n1 NOTE Normale Notiz\n0 @I2@ INDI\n1 NAME Paul /Keller/\n1 NOTE TODO: Grabstein\n0 TRLR\n");
  return { file, model: new GedcomModel(file) };
};

describe("Aufgaben", () => {
  it("liest Aufgaben und trennt sie von Notizen", () => {
    const { model } = make();
    const anna = model.individuals.get("@I1@")!;
    expect(tasksOf(anna).map((t) => [t.text, t.done])).toEqual([["Taufbuch Lahr 1720 prüfen", false]]);
    expect(notesOf(anna)).toEqual(["Normale Notiz"]);
    expect(allTasks(model).map((t) => t.text)).toEqual(["Taufbuch Lahr 1720 prüfen", "Grabstein"]);
  });

  it("anlegen, erledigen, ändern, entfernen", () => {
    const { model, file } = make();
    const paul = model.individuals.get("@I2@")!;
    const node = addTask(paul, "Heiratseintrag suchen\nim Bistumsarchiv");
    expect(serializeGedcom(file)).toContain("1 NOTE Aufgabe: Heiratseintrag suchen\n2 CONT im Bistumsarchiv\n");
    const t = tasksOf(paul).find((x) => x.node === node)!;
    setTaskDone(t, true);
    expect(serializeGedcom(file)).toContain("1 NOTE Erledigt: Heiratseintrag suchen\n2 CONT im Bistumsarchiv\n");
    setTaskText(tasksOf(paul).find((x) => x.node === node)!, "Heiratseintrag gefunden");
    expect(tasksOf(paul).find((x) => x.node === node)).toMatchObject({ text: "Heiratseintrag gefunden", done: true });
    removeTask(tasksOf(paul).find((x) => x.node === node)!);
    expect(tasksOf(paul)).toHaveLength(1);
    expect(allTasks(model)[0].done).toBe(false); // offene zuerst
  });

  it("die Notiz im Editor überschreibt keine Aufgabe", () => {
    const { model, file } = make();
    const anna = model.individuals.get("@I1@")!;
    setNote(anna, "Geänderte Notiz");
    expect(serializeGedcom(file)).toContain("1 NOTE Aufgabe: Taufbuch Lahr 1720 prüfen\n1 NOTE Geänderte Notiz\n");
  });
});
