import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { countRecords, shrinkCheck, type RecordCounts } from "./shrink";

const counts = (c: Partial<RecordCounts>): RecordCounts => ({ INDI: 0, FAM: 0, SOUR: 0, NOTE: 0, OBJE: 0, REPO: 0, ...c });

describe("shrinkCheck", () => {
  it("zählt Datensätze je Art", () => {
    const file = parseGedcom("0 HEAD\n0 @I1@ INDI\n0 @I2@ INDI\n0 @F1@ FAM\n0 @N1@ NOTE x\n0 @S1@ SOUR\n0 TRLR\n");
    expect(countRecords(file)).toEqual(counts({ INDI: 2, FAM: 1, NOTE: 1, SOUR: 1 }));
  });

  it("schweigt bei kleinen Löschungen und Zuwachs", () => {
    expect(shrinkCheck(counts({ INDI: 15 }), counts({ INDI: 14 }))).toEqual([]);
    expect(shrinkCheck(counts({ INDI: 1000 }), counts({ INDI: 981 }))).toEqual([]);
    expect(shrinkCheck(counts({ INDI: 10 }), counts({ INDI: 50 }))).toEqual([]);
    // 4 von 10 sind zwar 40 %, aber unter der Mindestzahl
    expect(shrinkCheck(counts({ INDI: 10 }), counts({ INDI: 6 }))).toEqual([]);
  });

  it("meldet viele oder anteilig viele fehlende Datensätze", () => {
    expect(shrinkCheck(counts({ INDI: 1000 }), counts({ INDI: 980 }))).toEqual([{ tag: "INDI", before: 1000, after: 980, lost: 20 }]);
    expect(shrinkCheck(counts({ FAM: 40 }), counts({ FAM: 35 }))).toEqual([{ tag: "FAM", before: 40, after: 35, lost: 5 }]);
    expect(shrinkCheck(counts({ INDI: 264, SOUR: 30 }), counts({ INDI: 0, SOUR: 30 })).map((l) => l.tag)).toEqual(["INDI"]);
    // 5 von 100 sind genau 5 %: noch nicht
    expect(shrinkCheck(counts({ NOTE: 100 }), counts({ NOTE: 95 }))).toEqual([]);
  });
});
