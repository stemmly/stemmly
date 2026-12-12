import { describe, expect, it } from "vitest";
import { jdnToGregorian, jdnToJulian, toJdn, gregorianToJdn, roman } from "./calendar";
import {
  dateSortKey,
  formatDateDe,
  gregorianEquivalentDe,
  isValidGedcomDate,
  parseGedcomDate,
  yearOf,
} from "./dates";
import { dateRange } from "./lifedates";
import { dateToInput, parseDateInput } from "./date-input";

const greg = (jdn: number) => {
  const g = jdnToGregorian(jdn);
  return `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`;
};

describe("Kalender-Umrechnung", () => {
  it("julianisch ↔ gregorianisch an bekannten Stichtagen", () => {
    // Einführung 1582: auf den 4. Oktober (jul.) folgte der 15. Oktober (greg.)
    expect(greg(toJdn("julian", 1582, 10, 4))).toBe("1582-10-14");
    expect(greg(toJdn("julian", 1582, 10, 5))).toBe("1582-10-15");
    // Protestantische Gebiete 1700: auf den 18. Februar folgte der 1. März
    expect(greg(toJdn("julian", 1700, 2, 18))).toBe("1700-02-28");
    expect(greg(toJdn("julian", 1700, 2, 19))).toBe("1700-03-01");
    // Russland 1918: 31. Januar (jul.) → 14. Februar (greg.) war der Folgetag
    expect(greg(toJdn("julian", 1918, 2, 1))).toBe("1918-02-14");
    // Rückweg
    const j = jdnToJulian(gregorianToJdn(1690, 3, 13));
    expect(j).toEqual({ year: 1690, month: 3, day: 3 });
  });

  it("jüdischer Kalender", () => {
    expect(greg(toJdn("hebrew", 5785, 1, 1))).toBe("2024-10-03"); // Rosch ha-Schana 5785
    expect(greg(toJdn("hebrew", 5784, 8, 15))).toBe("2024-04-23"); // Pessach 5784
    expect(greg(toJdn("hebrew", 5784, 7, 1))).toBe("2024-03-11"); // Adar II (Schaltjahr)
    expect(greg(toJdn("hebrew", 5600, 1, 1))).toBe("1839-09-09");
  });

  it("französischer Revolutionskalender", () => {
    expect(greg(toJdn("french", 1, 1, 1))).toBe("1792-09-22");
    expect(greg(toJdn("french", 8, 2, 18))).toBe("1799-11-09"); // 18. Brumaire VIII
    expect(greg(toJdn("french", 14, 4, 10))).toBe("1805-12-31"); // letzter Tag
    expect(roman(14)).toBe("XIV");
  });
});

describe("GEDCOM-Daten mit Kalender", () => {
  it("julianisches Datum: Anzeige, Entsprechung, Sortierung", () => {
    const d = parseGedcomDate("@#DJULIAN@ 3 MAR 1690");
    expect(d.date).toEqual({ year: 1690, month: 3, day: 3, calendar: "julian" });
    expect(formatDateDe(d)).toBe("3. März 1690 (jul.)");
    expect(gregorianEquivalentDe(d)).toBe("13. März 1690");
    expect(dateSortKey(d)).toBe(16900313);
    // nach dem 10. März (greg.), vor dem 20. März (greg.)
    expect(dateSortKey(d)!).toBeGreaterThan(dateSortKey(parseGedcomDate("10 MAR 1690"))!);
    expect(dateSortKey(d)!).toBeLessThan(dateSortKey(parseGedcomDate("20 MAR 1690"))!);
  });

  it("Kalender vor dem Qualifizierer und in Spannen", () => {
    expect(formatDateDe(parseGedcomDate("ABT @#DJULIAN@ 1690"))).toBe("um 1690 (jul.)");
    expect(formatDateDe(parseGedcomDate("@#DJULIAN@ ABT 1690"))).toBe("um 1690 (jul.)");
    expect(formatDateDe(parseGedcomDate("BET @#DJULIAN@ 1 JAN 1700 AND @#DJULIAN@ 5 JAN 1700"))).toBe(
      "zwischen 1. Januar 1700 und 5. Januar 1700 (jul.)",
    );
    expect(formatDateDe(parseGedcomDate("FROM @#DJULIAN@ 1690 TO 1720"))).toBe("von 1690 (jul.) bis 1720");
    expect(formatDateDe(parseGedcomDate("INT @#DJULIAN@ 1690 (laut Chronik)"))).toBe("1690 (jul.) (laut Chronik)");
  });

  it("jüdische und französische Daten", () => {
    const h = parseGedcomDate("@#DHEBREW@ 15 NSN 5784");
    expect(formatDateDe(h)).toBe("15. Nisan 5784 (jüd.)");
    expect(gregorianEquivalentDe(h)).toBe("23. April 2024");
    expect(yearOf(h)).toBe(2024);
    const f = parseGedcomDate("@#DFRENCH R@ 18 BRUM 8");
    expect(formatDateDe(f)).toBe("18. Brumaire VIII (frz. Rev.)");
    expect(dateSortKey(f)).toBe(17991109);
    expect(yearOf(parseGedcomDate("@#DHEBREW@ 5600"))).toBe(1839);
  });

  it("Gültigkeit nach dem jeweiligen Kalender", () => {
    expect(isValidGedcomDate("@#DJULIAN@ 29 FEB 1700")).toBe(true); // julianisch Schaltjahr
    expect(isValidGedcomDate("29 FEB 1700")).toBe(false); // gregorianisch nicht
    expect(isValidGedcomDate("@#DJULIAN@ 30 FEB 1700")).toBe(false);
    expect(isValidGedcomDate("@#DHEBREW@ 1 ADS 5785")).toBe(false); // 5785 ist kein Schaltjahr
    expect(isValidGedcomDate("@#DHEBREW@ 1 ADS 5784")).toBe(true);
    expect(isValidGedcomDate("@#DFRENCH R@ 6 COMP 11")).toBe(true);
    expect(isValidGedcomDate("@#DFRENCH R@ 6 COMP 10")).toBe(false);
    expect(isValidGedcomDate("@#DROMAN@ 12 AUC")).toBe(true); // unbekannter Kalender: nicht prüfen
  });

  it("Zeitraum (Lebensdaten) rechnet gregorianisch", () => {
    const r = dateRange(parseGedcomDate("@#DJULIAN@ 1700"))!;
    // 1. Januar 1700 jul. = 11. Januar 1700 greg.
    expect(r.min).toBeCloseTo(1700 + 10 / 365, 5);
    expect(r.max).toBeGreaterThan(1701);
  });
});

describe("Doppeldatierung", () => {
  it("1700/01 zählt als 1701 (Jahresbeginn 1. Januar)", () => {
    const d = parseGedcomDate("10 FEB 1700/01");
    expect(formatDateDe(d)).toBe("10. Februar 1700/01");
    expect(yearOf(d)).toBe(1701);
    expect(dateSortKey(d)).toBe(17010210);
    expect(dateSortKey(d)!).toBeGreaterThan(dateSortKey(parseGedcomDate("1 DEC 1700"))!);
    expect(dateRange(d)!.min).toBeGreaterThan(1701);
    expect(yearOf(parseGedcomDate("1699/00"))).toBe(1700);
  });

  it("julianisch mit Doppeldatierung (England bis 1752)", () => {
    const d = parseGedcomDate("@#DJULIAN@ 11 FEB 1731/32");
    expect(formatDateDe(d)).toBe("11. Februar 1731/32 (jul.)");
    expect(gregorianEquivalentDe(d)).toBe("22. Februar 1732"); // Geburtstag George Washingtons
  });
});

describe("Eingabe julianischer Daten", () => {
  it.each([
    ["3.3.1690 jul.", "@#DJULIAN@ 3 MAR 1690", "3. März 1690 (jul.)"],
    ["3. März 1690 (jul.)", "@#DJULIAN@ 3 MAR 1690", "3. März 1690 (jul.)"],
    ["um 1690 julianisch", "ABT @#DJULIAN@ 1690", "um 1690 (jul.)"],
    ["29.2.1700 a. St.", "@#DJULIAN@ 29 FEB 1700", "29. Februar 1700 (jul.)"],
    ["zwischen 1700 und 1710 jul.", "BET @#DJULIAN@ 1700 AND @#DJULIAN@ 1710", "zwischen 1700 und 1710 (jul.)"],
    ["@#djulian@ 3 mar 1690", "@#DJULIAN@ 3 MAR 1690", "3. März 1690 (jul.)"],
    ["@#DHEBREW@ 15 NSN 5784", "@#DHEBREW@ 15 NSN 5784", "15. Nisan 5784 (jüd.)"],
  ])("%s → %s", (input, gedcom, display) => {
    expect(parseDateInput(input)).toEqual({ gedcom, display });
  });

  it("30.2.1700 jul. ist ungültig", () => {
    expect(parseDateInput("30.2.1700 jul.").error).toBe("Den 30. Februar 1700 gibt es im julianischen Kalender nicht.");
  });

  it("Eingabefeld zeigt julianische Daten deutsch an", () => {
    expect(dateToInput("@#DJULIAN@ 3 MAR 1690")).toBe("3. März 1690 (jul.)");
    expect(dateToInput("@#DHEBREW@ 15 NSN 5784")).toBe("@#DHEBREW@ 15 NSN 5784");
  });
});
