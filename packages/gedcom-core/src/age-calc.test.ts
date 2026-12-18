import { describe, expect, it } from "vitest";
import { ageToGedcom, birthFromAge, eventAge, parseAge, setEventAge } from "./age-calc";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { formatDate, parseGedcomDate } from "./dates";

const birth = (date: string, years: number, months?: number, days?: number) => {
  const r = birthFromAge(date, { years, months, days });
  return "gedcom" in r ? r.gedcom : r.error;
};

describe("Alter lesen und schreiben", () => {
  it.each([
    ["67y", { years: 67 }],
    ["67", { years: 67 }],
    ["67y 3m", { years: 67, months: 3 }],
    ["67y 3m 12d", { years: 67, months: 3, days: 12 }],
    ["3m", { years: 0, months: 3 }],
    ["12d", { years: 0, days: 12 }],
  ])("%s", (text, age) => {
    expect(parseAge(text)).toEqual(age);
  });

  it("Vergleiche und Wörter werden nicht geraten", () => {
    expect(parseAge("<67y")).toBeUndefined();
    expect(parseAge("CHILD")).toBeUndefined();
    expect(parseAge("")).toBeUndefined();
  });

  it("GEDCOM-Schreibweise", () => {
    expect(ageToGedcom({ years: 67 })).toBe("67y");
    expect(ageToGedcom({ years: 67, months: 3, days: 0 })).toBe("67y 3m 0d");
  });
});

describe("Geburt aus Alter", () => {
  it("genaues Datum, nur Jahre: Zeitraum auf den Tag", () => {
    // gestorben 3.3.1850 mit 67: geboren zwischen 4.3.1782 und 3.3.1783
    expect(birth("3 MAR 1850", 67)).toBe("BET 4 MAR 1782 AND 3 MAR 1783");
  });

  it("mit Monaten und Tagen: ein errechneter Tag", () => {
    expect(birth("3 MAR 1850", 67, 2, 10)).toBe("CAL 24 DEC 1782");
    expect(birthFromAge("3 MAR 1850", { years: 67, months: 2, days: 10 })).toMatchObject({ exact: true });
  });

  it("mit Monaten: Zeitraum von einem Monat", () => {
    expect(birth("3 MAR 1850", 67, 2)).toBe("BET 4 DEC 1782 AND 3 JAN 1783");
  });

  it("nur das Jahr des Ereignisses: Zeitraum in Jahren", () => {
    expect(birth("1850", 67)).toBe("BET 1782 AND 1783");
    expect(birth("MAR 1850", 67)).toBe("BET MAR 1782 AND MAR 1783");
  });

  it("fällt der Zeitraum zusammen: errechnet", () => {
    // im ersten Lebensmonat gestorben (0 Monate): Geburt im selben oder im Vormonat
    expect(birth("DEC 1850", 0, 0)).toBe("BET NOV 1850 AND DEC 1850");
    expect(birth("1850", 0, undefined, 0)).toBe("CAL 1850");
  });

  it("Schaltjahr: 29. Februar wird gekappt", () => {
    expect(birth("29 FEB 1904", 1, undefined, 0)).toBe("CAL 28 FEB 1903");
  });

  it("vor, nach, zwischen, um", () => {
    expect(birth("BEF 1850", 67)).toBe("BEF 1783");
    expect(birth("AFT 1850", 67)).toBe("AFT 1782");
    expect(birth("BET 1850 AND 1852", 67)).toBe("BET 1782 AND 1785");
    expect(birth("ABT 1850", 67)).toBe("ABT 1783");
    expect(birth("FROM 1850", 67)).toBe("AFT 1782");
  });

  it("julianischer Kalender bleibt julianisch", () => {
    const r = birth("@#DJULIAN@ 3 MAR 1690", 40);
    expect(r).toBe("BET @#DJULIAN@ 4 MAR 1649 AND @#DJULIAN@ 3 MAR 1650");
    expect(formatDate(parseGedcomDate(r), "de")).toContain("jul.");
  });

  it("jüdischer und französischer Kalender", () => {
    expect(birth("@#DHEBREW@ 10 NSN 5610", 30, 0, 0)).toBe("CAL @#DHEBREW@ 10 NSN 5580");
    // 5584 ist ein Schaltjahr, 5583 nicht: aus Adar II wird Adar
    expect(birth("@#DHEBREW@ 15 ADS 5584", 1, 0, 0)).toBe("CAL @#DHEBREW@ 15 ADR 5583");
    expect(birth("@#DFRENCH R@ 1 VEND 12", 10, 0, 0)).toBe("CAL @#DFRENCH R@ 1 VEND 2");
  });

  it("Fehler", () => {
    expect(birth("", 67)).toBe("noDate");
    expect(birth("(im Frühjahr)", 67)).toBe("noDate");
    expect(birth("1850", -1)).toBe("invalidAge");
    expect(birth("1850", 2.5)).toBe("invalidAge");
    expect(birth("1850", 200)).toBe("tooOld");
  });
});

describe("Alter am Ereignis", () => {
  const GED = ["0 HEAD", "0 @I1@ INDI", "1 DEAT", "2 DATE 3 MAR 1850", "0 @F1@ FAM", "1 MARR", "2 DATE 1810", "0 TRLR", ""].join("\n");

  it("eigenes Ereignis: AGE direkt darunter", () => {
    const file = parseGedcom(GED);
    const deat = file.records[1].children[0];
    setEventAge(deat, "67y");
    expect(eventAge(deat)).toBe("67y");
    expect(serializeGedcom(file)).toContain("1 DEAT\n2 DATE 3 MAR 1850\n2 AGE 67y\n");
    setEventAge(deat, undefined);
    expect(serializeGedcom(file)).toBe(GED);
  });

  it("Familienereignis: unter HUSB bzw. WIFE", () => {
    const file = parseGedcom(GED);
    const marr = file.records[2].children[0];
    setEventAge(marr, "25y", "WIFE");
    expect(eventAge(marr, "WIFE")).toBe("25y");
    expect(eventAge(marr, "HUSB")).toBeUndefined();
    expect(serializeGedcom(file)).toContain("1 MARR\n2 DATE 1810\n2 WIFE\n3 AGE 25y\n");
    setEventAge(marr, undefined, "WIFE");
    expect(serializeGedcom(file)).toBe(GED);
  });
});
