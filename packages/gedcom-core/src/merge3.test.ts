import { describe, expect, it } from "vitest";
import { mergeThreeWay } from "./merge3";

const doc = (...records: string[]) => ["0 HEAD", "1 CHAR UTF-8", ...records, "0 TRLR", ""].join("\n");
const BASE = doc("0 @I1@ INDI\n1 NAME Anna /Keller/", "0 @I2@ INDI\n1 NAME Paul /Keller/", "0 @F1@ FAM\n1 HUSB @I2@");

describe("Dreiwege-Zusammenführung", () => {
  it("verschiedene Datensätze: automatisch", () => {
    const mine = BASE.replace("Anna /Keller/", "Anna Maria /Keller/");
    const theirs = BASE.replace("Paul /Keller/", "Paul /Keller-Roth/");
    const r = mergeThreeWay(BASE, mine, theirs);
    expect(r.conflicts).toEqual([]);
    expect(r.fromMine).toBe(1);
    expect(r.fromTheirs).toBe(1);
    const out = r.build();
    expect(out).toContain("1 NAME Anna Maria /Keller/");
    expect(out).toContain("1 NAME Paul /Keller-Roth/");
  });

  it("neue Datensätze beider Seiten, Löschung der anderen Seite", () => {
    const mine = BASE.replace("0 TRLR", "0 @I3@ INDI\n1 NAME Eva /Roth/\n0 TRLR");
    const theirs = BASE.replace("0 @F1@ FAM\n1 HUSB @I2@\n", "").replace("0 TRLR", "0 @I9@ INDI\n1 NAME Karl /Seiler/\n0 TRLR");
    const out = mergeThreeWay(BASE, mine, theirs).build();
    expect(out).toContain("0 @I3@ INDI");
    expect(out).toContain("0 @I9@ INDI");
    expect(out).not.toContain("@F1@");
    expect(out.endsWith("0 @I3@ INDI\n1 NAME Eva /Roth/\n0 TRLR\n")).toBe(true);
  });

  it("gleicher Datensatz verschieden geändert: Konflikt mit Auswahl", () => {
    const mine = BASE.replace("Anna /Keller/", "Anna /Brenner/");
    const theirs = BASE.replace("Anna /Keller/", "Anne /Keller/");
    const r = mergeThreeWay(BASE, mine, theirs);
    expect(r.conflicts).toMatchObject([{ key: "@I1@", tag: "INDI", mine: "changed", theirs: "changed" }]);
    expect(r.build()).toContain("Anna /Brenner/"); // Standard: eigene Fassung
    expect(r.build({ "@I1@": "theirs" })).toContain("Anne /Keller/");
  });

  it("geändert gegen gelöscht ist ein Konflikt; gleiche Änderung nicht", () => {
    const mine = BASE.replace("Paul /Keller/", "Paul /Roth/").replace("Anna /Keller/", "Anna /X/");
    const theirs = BASE.replace("0 @I2@ INDI\n1 NAME Paul /Keller/\n", "").replace("Anna /Keller/", "Anna /X/");
    const r = mergeThreeWay(BASE, mine, theirs);
    expect(r.conflicts.map((c) => [c.key, c.mine, c.theirs])).toEqual([["@I2@", "changed", "deleted"]]);
    expect(r.build({ "@I2@": "theirs" })).not.toContain("@I2@ INDI");
    expect(r.build({ "@I2@": "mine" })).toContain("Paul /Roth/");
  });

  it("Kopf und BOM, unverändert = byte-identisch", () => {
    const base = "﻿" + BASE.replace(/\n/g, "\r\n");
    expect(mergeThreeWay(base, base, base).build()).toBe(base);
  });
});
