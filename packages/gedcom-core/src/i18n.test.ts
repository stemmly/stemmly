import { afterEach, describe, expect, it } from "vitest";
import { formatDate, formatDateDe, gregorianEquivalent, monthName, parseGedcomDate } from "./dates";
import { getLocale, normalizeLocale, setLocale } from "./i18n";

const fmt = (raw: string, locale?: "de" | "en") => formatDate(parseGedcomDate(raw), locale);

describe("Sprache des Kernmoduls", () => {
  afterEach(() => setLocale("de"));

  it("Standard ist Deutsch, umschaltbar", () => {
    expect(getLocale()).toBe("de");
    expect(fmt("12 MAR 1890")).toBe("12. März 1890");
    setLocale("en");
    expect(fmt("12 MAR 1890")).toBe("12 March 1890");
    expect(formatDateDe(parseGedcomDate("12 MAR 1890"))).toBe("12. März 1890");
  });

  it("Sprach-Tags des Systems", () => {
    expect(normalizeLocale("de-AT")).toBe("de");
    expect(normalizeLocale("DE")).toBe("de");
    expect(normalizeLocale("en-US")).toBe("en");
    expect(normalizeLocale("fr-FR")).toBe("en");
    expect(normalizeLocale(undefined)).toBe("en");
  });
});

describe("Datumsausgabe Englisch", () => {
  it.each([
    ["ABT 1880", "about 1880"],
    ["CAL 1880", "calculated 1880"],
    ["EST 1880", "estimated 1880"],
    ["BEF MAY 1945", "before May 1945"],
    ["AFT 21 FEB 1966", "after 21 February 1966"],
    ["BET 1900 AND 1910", "between 1900 and 1910"],
    ["FROM 1900 TO 1910", "from 1900 to 1910"],
    ["FROM 1900", "from 1900"],
    ["TO 1910", "to 1910"],
    ["1700/01", "1700/01"],
    ["@#DJULIAN@ 3 MAR 1690", "3 March 1690 (Julian)"],
    ["INT 1725 (im Frühjahr)", "1725 (im Frühjahr)"],
    ["(tot geboren)", "tot geboren"],
  ])("%s → %s", (raw, text) => {
    expect(fmt(raw, "en")).toBe(text);
  });

  it("Deutsch bleibt unverändert", () => {
    expect(fmt("BET 1900 AND 1910", "de")).toBe("zwischen 1900 und 1910");
    expect(fmt("FROM 1900 TO 1910", "de")).toBe("von 1900 bis 1910");
    expect(fmt("@#DJULIAN@ 3 MAR 1690", "de")).toBe("3. März 1690 (jul.)");
  });

  it("gregorianische Entsprechung und Monatsnamen", () => {
    expect(gregorianEquivalent(parseGedcomDate("@#DJULIAN@ 3 MAR 1690"), "en")).toBe("13 March 1690");
    expect(gregorianEquivalent(parseGedcomDate("@#DJULIAN@ 3 MAR 1690"), "de")).toBe("13. März 1690");
    expect(monthName(5, "en")).toBe("May");
    expect(monthName(5, "de")).toBe("Mai");
  });
});
