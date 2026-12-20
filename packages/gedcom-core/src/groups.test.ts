import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";
import { findDisconnectedGroups, groupIssueKey } from "./groups";

const model = (body: string) => new GedcomModel(parseGedcom(`0 HEAD\n1 CHAR UTF-8\n${body}0 TRLR\n`));

// Hauptteil: Eltern I1+I2 mit Kind I3 (F1); Gruppe A: Paar I10+I11 (F2); allein: I20
const TREE =
  "0 @I1@ INDI\n1 NAME Karl /Probe/\n1 FAMS @F1@\n" +
  "0 @I2@ INDI\n1 NAME Anna /Probe/\n1 FAMS @F1@\n" +
  "0 @I20@ INDI\n1 NAME Einzeln /Probe/\n" +
  "0 @I3@ INDI\n1 NAME Jonas /Probe/\n1 FAMC @F1@\n" +
  "0 @I10@ INDI\n1 NAME Otto /Fremd/\n1 FAMS @F2@\n" +
  "0 @I11@ INDI\n1 NAME Erna /Fremd/\n1 FAMS @F2@\n" +
  "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@\n" +
  "0 @F2@ FAM\n1 HUSB @I10@\n1 WIFE @I11@\n" +
  "0 @F9@ FAM\n";

describe("findDisconnectedGroups", () => {
  it("findet Gruppen außerhalb des größten Teils", () => {
    const r = findDisconnectedGroups(model(TREE));
    expect(r.mainSize).toBe(3);
    expect(r.mainXref).toBe("@I1@");
    expect(r.groups).toEqual([
      { key: "@I10@", persons: ["@I10@", "@I11@"], families: ["@F2@"] },
      { key: "@I20@", persons: ["@I20@"], families: [] },
    ]);
    expect(groupIssueKey(r.groups[0])).toBe("disconnected|@I10@");
  });

  it("nimmt die Hauptperson als Hauptteil, auch wenn ihre Gruppe kleiner ist", () => {
    const r = findDisconnectedGroups(model(TREE), "@I11@");
    expect(r.mainSize).toBe(2);
    expect(r.groups.map((g) => g.key)).toEqual(["@I1@", "@I20@"]);
  });

  it("zählt einseitige Verweise als Verbindung", () => {
    // I3 verweist auf F1, F1 führt I3 aber nicht als Kind
    const r = findDisconnectedGroups(
      model("0 @I1@ INDI\n1 FAMS @F1@\n0 @I2@ INDI\n1 FAMC @F1@\n0 @F1@ FAM\n1 HUSB @I1@\n"),
    );
    expect(r.groups).toEqual([]);
    expect(r.mainSize).toBe(2);
  });

  it("zählt Beziehungen wie Pate (ASSO) als Verbindung", () => {
    const r = findDisconnectedGroups(model(TREE + "0 @I30@ INDI\n1 NAME Patin /Probe/\n1 ASSO @I3@\n2 RELA Patin\n"));
    expect(r.mainSize).toBe(4);
    expect(r.groups.map((g) => g.key)).toEqual(["@I10@", "@I20@"]);
  });

  it("ein zusammenhängender oder leerer Baum hat keine Gruppen", () => {
    expect(findDisconnectedGroups(model("0 @I1@ INDI\n")).groups).toEqual([]);
    expect(findDisconnectedGroups(model(""))).toEqual({ mainSize: 0, mainXref: null, groups: [] });
  });

  it("Schlüssel ist die kleinste Xref (numerisch), stabil gegenüber der Reihenfolge", () => {
    const r = findDisconnectedGroups(
      model(
        "0 @I1@ INDI\n1 FAMS @F1@\n0 @I2@ INDI\n1 FAMS @F1@\n0 @I5@ INDI\n1 FAMS @F1@\n0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I5@\n" +
          "0 @I12@ INDI\n1 FAMS @F2@\n0 @I9@ INDI\n1 FAMS @F2@\n0 @F2@ FAM\n1 HUSB @I12@\n1 WIFE @I9@\n",
      ),
    );
    expect(r.groups[0].key).toBe("@I9@");
  });
});
