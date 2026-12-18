import { describe, expect, it } from "vitest";
import { GedcomModel } from "./model";
import { parseGedcom } from "./parser";
import { calendarEntryText, calendarToIcs, familyCalendar, relativesWithSpouses, type CalendarOptions } from "./family-calendar";

const GED = [
  "0 HEAD",
  "0 @I1@ INDI",
  "1 NAME Karl /Wegener/",
  "1 BIRT",
  "2 DATE 22 FEB 1925",
  "1 DEAT",
  "2 DATE 19 JUN 1998",
  "1 FAMS @F1@",
  "0 @I2@ INDI",
  "1 NAME Elisabeth /Diehl/",
  "1 BIRT",
  "2 DATE ABT 1928",
  "1 DEAT",
  "2 DATE 3 MAR 2015",
  "1 FAMS @F1@",
  "0 @I3@ INDI",
  "1 NAME Thomas /Wegener/",
  "1 BIRT",
  "2 DATE 29 SEP 1955",
  "1 FAMC @F1@",
  "1 FAMS @F2@",
  "0 @I4@ INDI",
  "1 NAME Petra /Seibert/",
  "1 BIRT",
  "2 DATE 29 FEB 1960",
  "1 FAMS @F2@",
  "0 @I5@ INDI",
  "1 NAME Anna /Fremd/",
  "1 BIRT",
  "2 DATE @#DJULIAN@ 1 JAN 1700",
  "1 DEAT",
  "2 DATE 1750",
  "0 @F1@ FAM",
  "1 HUSB @I1@",
  "1 WIFE @I2@",
  "1 CHIL @I3@",
  "1 MARR",
  "2 DATE 13 APR 1955",
  "0 @F2@ FAM",
  "1 HUSB @I3@",
  "1 WIFE @I4@",
  "1 MARR",
  "2 DATE 5 MAY 1983",
  "0 TRLR",
  "",
].join("\n");
const model = new GedcomModel(parseGedcom(GED));
const livingSet = new Set(["@I3@", "@I4@"]);
const opts = (o: Partial<CalendarOptions> = {}): CalendarOptions => ({ livingSet, living: false, births: true, marriages: true, deaths: true, ...o });
const texts = (o: Partial<CalendarOptions> = {}) => familyCalendar(model, opts(o)).map((e) => `${e.day}.${e.month} ${calendarEntryText(e)}`);

describe("Familienkalender", () => {
  it("ohne ausdrücklichen Wunsch keine Lebenden", () => {
    expect(texts()).toEqual([
      "11.1 * Anna Fremd (1700)",
      "22.2 * Karl Wegener (1925)",
      "3.3 † Elisabeth Diehl (2015)",
      "13.4 Hochzeitstag Karl Wegener und Elisabeth Diehl (1955)",
      "19.6 † Karl Wegener (1998)",
    ]);
  });

  it("mit Lebenden: Geburts- und Hochzeitstage", () => {
    const t = texts({ living: true });
    expect(t).toContain("29.2 Geburtstag Petra Seibert (1960)");
    expect(t).toContain("29.9 Geburtstag Thomas Wegener (1955)");
    expect(t).toContain("5.5 Hochzeitstag Thomas Wegener und Petra Seibert (1983)");
    expect(familyCalendar(model, opts({ living: true })).filter((e) => e.living)).toHaveLength(3);
  });

  it("Gedenktage einzeln abwählbar; ungenaue Daten zählen nicht", () => {
    expect(texts({ births: false, marriages: false })).toEqual(["3.3 † Elisabeth Diehl (2015)", "19.6 † Karl Wegener (1998)"]);
    // „um 1928“ und „1750“ fehlen
    expect(texts().join(" ")).not.toMatch(/1928|1750/);
  });

  it("Auswahl von Personen; Hochzeit nur mit beiden Partnern", () => {
    const t = familyCalendar(model, opts({ persons: new Set(["@I1@"]) })).map(calendarEntryText);
    expect(t).toEqual(["* Karl Wegener (1925)", "† Karl Wegener (1998)"]);
  });

  it("Verwandte mit Partnern", () => {
    expect([...relativesWithSpouses(model, "@I3@")].sort()).toEqual(["@I1@", "@I2@", "@I3@", "@I4@"]);
  });

  it("geschiedene Ehen erscheinen nicht", () => {
    const m = new GedcomModel(parseGedcom(GED.replace("2 DATE 5 MAY 1983\n", "2 DATE 5 MAY 1983\n1 DIV\n")));
    expect(familyCalendar(m, opts({ living: true })).some((e) => e.famXref === "@F2@")).toBe(false);
  });
});

describe("Kalenderdatei (.ics)", () => {
  const ics = calendarToIcs(familyCalendar(model, opts({ living: true })), { name: "Familie Wegener, Seibert", now: new Date(Date.UTC(2026, 11, 18, 9, 30, 0)) });

  it("gültiger Rahmen, CRLF, Kalendername maskiert", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("X-WR-CALNAME:Familie Wegener\\, Seibert\r\n");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it("jährliche Termine ab dem Jahr der Ausgabe", () => {
    expect(ics).toContain("UID:birth-I1@stemmly.app\r\nDTSTAMP:20261218T093000Z\r\nDTSTART;VALUE=DATE:20260222\r\nDTEND;VALUE=DATE:20260223\r\nRRULE:FREQ=YEARLY\r\n");
    expect(ics).toContain("SUMMARY:Hochzeitstag Thomas Wegener und Petra Seibert (1983)");
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(8);
  });

  it("29. Februar: letzter Februartag", () => {
    expect(ics).toContain("DTSTART;VALUE=DATE:20260228\r\nDTEND;VALUE=DATE:20260301\r\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1");
    const leap = calendarToIcs(familyCalendar(model, opts({ living: true })), { name: "x", now: new Date(Date.UTC(2028, 0, 1)) });
    expect(leap).toContain("DTSTART;VALUE=DATE:20280229");
  });

  it("lange Zeilen werden gefaltet", () => {
    const long = calendarToIcs([{ kind: "birth", month: 1, day: 1, year: 1900, xrefs: ["@I9@"], names: ["Maximilian Friedrich Wilhelm Alexander von und zu Hohenberg-Ützenfeld"], living: false }], {
      name: "x",
      now: new Date(Date.UTC(2026, 0, 1)),
    });
    expect(long).toMatch(/\r\n [^\r]/);
  });
});
