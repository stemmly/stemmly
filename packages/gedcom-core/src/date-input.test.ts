import { describe, expect, it } from "vitest";
import { dateInputToGedcom, dateToInput, parseDateInput } from "./date-input";
import { formatDateDe, isValidGedcomDate, parseGedcomDate } from "./dates";

describe("Datumseingabe: deutsch und GEDCOM → GEDCOM", () => {
  it.each([
    // Zahlenformen
    ["10.07.1979", "10 JUL 1979", "10. Juli 1979"],
    ["7.3.1850", "7 MAR 1850", "7. März 1850"],
    ["10. 7. 1979", "10 JUL 1979", "10. Juli 1979"],
    ["07/1979", "JUL 1979", "Juli 1979"],
    ["7.1979", "JUL 1979", "Juli 1979"],
    ["1979", "1979", "1979"],
    ["1979-07-10", "10 JUL 1979", "10. Juli 1979"],
    ["10-07-1979", "10 JUL 1979", "10. Juli 1979"],
    ["1979-07", "JUL 1979", "Juli 1979"],
    ["29.2.1600", "29 FEB 1600", "29. Februar 1600"],
    // Monatsnamen
    ["10. Juli 1979", "10 JUL 1979", "10. Juli 1979"],
    ["10 juli 1979", "10 JUL 1979", "10. Juli 1979"],
    ["Mai 1890", "MAY 1890", "Mai 1890"],
    ["März 1890", "MAR 1890", "März 1890"],
    ["Maerz 1890", "MAR 1890", "März 1890"],
    ["Okt. 1890", "OCT 1890", "Oktober 1890"],
    ["3. Dez 1890", "3 DEC 1890", "3. Dezember 1890"],
    ["Jänner 1900", "JAN 1900", "Januar 1900"],
    ["Sept. 1914", "SEP 1914", "September 1914"],
    // Modifikatoren
    ["um 1880", "ABT 1880", "um 1880"],
    ["UM 1880", "ABT 1880", "um 1880"],
    ["ca. 1880", "ABT 1880", "um 1880"],
    ["ca.1880", "ABT 1880", "um 1880"],
    ["circa 1880", "ABT 1880", "um 1880"],
    ["etwa Mai 1880", "ABT MAY 1880", "um Mai 1880"],
    ["vor 1900", "BEF 1900", "vor 1900"],
    ["vor 21. Februar 1966", "BEF 21 FEB 1966", "vor 21. Februar 1966"],
    ["nach 1.4.1945", "AFT 1 APR 1945", "nach 1. April 1945"],
    ["errechnet 1850", "CAL 1850", "errechnet 1850"],
    ["err. 1850", "CAL 1850", "errechnet 1850"],
    ["geschätzt 1850", "EST 1850", "geschätzt 1850"],
    ["geschätzt um 1850", "EST 1850", "geschätzt 1850"],
    // Spannen
    ["zwischen 1900 und 1910", "BET 1900 AND 1910", "zwischen 1900 und 1910"],
    ["zw. 1900 u. 1910", "BET 1900 AND 1910", "zwischen 1900 und 1910"],
    ["zwischen Juli 1900 und 1900", "BET JUL 1900 AND 1900", "zwischen Juli 1900 und 1900"],
    ["von 1900 bis 1910", "FROM 1900 TO 1910", "von 1900 bis 1910"],
    ["vom 1.1.1900 bis 31.12.1910", "FROM 1 JAN 1900 TO 31 DEC 1910", "von 1. Januar 1900 bis 31. Dezember 1910"],
    ["ab 1900", "FROM 1900", "ab 1900"],
    ["seit Mai 1900", "FROM MAY 1900", "ab Mai 1900"],
    ["bis 1900", "TO 1900", "bis 1900"],
    // Bereits GEDCOM
    ["ABT 1918", "ABT 1918", "um 1918"],
    ["abt 1918", "ABT 1918", "um 1918"],
    ["10 JUL 1979", "10 JUL 1979", "10. Juli 1979"],
    ["bet 1900 and 1910", "BET 1900 AND 1910", "zwischen 1900 und 1910"],
    ["FROM 1900 TO 1910", "FROM 1900 TO 1910", "von 1900 bis 1910"],
    ["1700/01", "1700/01", "1700/01"],
    ["02 FEB 1900", "2 FEB 1900", "2. Februar 1900"],
    ["bet 02 feb 1900 and 1910", "BET 2 FEB 1900 AND 1910", "zwischen 2. Februar 1900 und 1910"],
    // Datum mit Zusatz → INT, Schreibweise des Zusatzes bleibt
    ["1890 (laut Kirchenbuch)", "INT 1890 (laut Kirchenbuch)", "1890 (laut Kirchenbuch)"],
    ["12.3.1890 (lt. Grabstein)", "INT 12 MAR 1890 (lt. Grabstein)", "12. März 1890 (lt. Grabstein)"],
    ["INT 1890 (laut Kirchenbuch)", "INT 1890 (laut Kirchenbuch)", "1890 (laut Kirchenbuch)"],
    ["int 1890 (Laut KB)", "INT 1890 (Laut KB)", "1890 (Laut KB)"],
    // Leerzeichen
    ["  um   1880 ", "ABT 1880", "um 1880"],
  ])("%s → %s", (input, gedcom, display) => {
    const r = parseDateInput(input);
    expect(r.error).toBeUndefined();
    expect(r.phrase).toBeUndefined();
    expect(r.gedcom).toBe(gedcom);
    expect(r.display).toBe(display);
    expect(isValidGedcomDate(r.gedcom!)).toBe(true);
  });

  it.each([
    ["Ostern 1920", "(Ostern 1920)", "Ostern 1920"],
    ["vor Ostern 1920", "(vor Ostern 1920)", "vor Ostern 1920"],
    ["kurz nach dem Krieg", "(kurz nach dem Krieg)", "kurz nach dem Krieg"],
    ["(unbekannt)", "(unbekannt)", "unbekannt"],
    ["um 1880 (lt. Grabstein)", "(um 1880 (lt. Grabstein))", "um 1880 (lt. Grabstein)"],
  ])("Datumstext: %s → %s", (input, gedcom, display) => {
    const r = parseDateInput(input);
    expect(r.error).toBeUndefined();
    expect(r.gedcom).toBe(gedcom);
    expect(r.display).toBe(display);
    // "(unbekannt)" ist schon gültiges GEDCOM, daher kein Hinweis
    expect(r.phrase).toBe(input.startsWith("(") ? undefined : true);
  });

  it.each([
    ["31.02.1890", "Den 31. Februar 1890 gibt es nicht."],
    ["29.2.1900", "Den 29. Februar 1900 gibt es nicht."],
    ["31 FEB 1890", "Den 31. Februar 1890 gibt es nicht."],
    ["13.1890", "Einen Monat 13 gibt es nicht."],
    ["10.07.79", "Bitte das Jahr vollständig angeben (z. B. 1879 statt 79)."],
    ["um 31.4.1880", "Den 31. April 1880 gibt es nicht."],
    ["zwischen 1910 und 1900", "Das erste Datum liegt nach dem zweiten."],
    ["12345", "„12345“ ist keine gültige Jahreszahl."],
  ])("Fehler: %s", (input, error) => {
    const r = parseDateInput(input);
    expect(r.gedcom).toBeUndefined();
    expect(r.error).toBe(error);
  });

  it("leere Eingabe entfernt das Datum", () => {
    expect(parseDateInput("   ")).toEqual({ gedcom: "" });
  });

  it("lässt Kalender-Escapes unverändert", () => {
    expect(parseDateInput("@#DJULIAN@ 3 MAR 1690").gedcom).toBe("@#DJULIAN@ 3 MAR 1690");
  });

  it("dateInputToGedcom erzeugt nie ungültiges GEDCOM", () => {
    expect(dateInputToGedcom("um 1880")).toBe("ABT 1880");
    expect(dateInputToGedcom("31.02.1890")).toBe("(31.02.1890)");
    for (const s of ["vor 1900", "Mai 1890", "zwischen 1900 und 1910", "Ostern 1920", "31.02.1890"]) {
      expect(isValidGedcomDate(dateInputToGedcom(s))).toBe(true);
    }
  });
});

describe("Datumsfeld: GEDCOM → Eingabetext", () => {
  it.each([
    ["10 JUL 1979", "10. Juli 1979"],
    ["ABT 1880", "um 1880"],
    ["BEF 21 FEB 1966", "vor 21. Februar 1966"],
    ["BET 1900 AND 1910", "zwischen 1900 und 1910"],
    ["FROM 1900 TO 1910", "von 1900 bis 1910"],
    ["FROM 1900", "ab 1900"],
    ["TO 1900", "bis 1900"],
    ["EST 1850", "geschätzt 1850"],
    ["CAL 1850", "errechnet 1850"],
    ["INT 1890 (laut Kirchenbuch)", "1890 (laut Kirchenbuch)"],
    ["(Ostern 1920)", "Ostern 1920"],
    ["1700/01", "1700/01"],
    ["02 FEB 1900", "2. Februar 1900"],
    // nicht eindeutig darstellbar → Rohwert
    ["(1890)", "(1890)"],
    ["UM 1880", "UM 1880"],
    ["@#DHEBREW@ 15 NSN 5784", "@#DHEBREW@ 15 NSN 5784"],
    // julianisch: deutsch mit Zusatz (seit 3.5)
    ["@#DJULIAN@ 3 MAR 1690", "3. März 1690 (jul.)"],
    ["", ""],
  ])("%s → %s", (raw, text) => {
    expect(dateToInput(raw)).toBe(text);
  });

  it("Rundweg: angezeigter Text ergibt wieder denselben Wert", () => {
    for (const raw of ["10 JUL 1979", "ABT MAY 1880", "AFT 1 APR 1945", "FROM 1 JAN 1900 TO 31 DEC 1910", "INT 12 MAR 1890 (lt. Grabstein)", "(kurz nach dem Krieg)"]) {
      expect(parseDateInput(dateToInput(raw)).gedcom).toBe(raw);
    }
  });
});

describe("GEDCOM-Datum: neue Formen", () => {
  it("Datumstext, INT und TO werden verstanden", () => {
    expect(formatDateDe(parseGedcomDate("(Ostern 1920)"))).toBe("Ostern 1920");
    expect(parseGedcomDate("INT 1890 (laut KB)").date).toEqual({ year: 1890, month: undefined, day: undefined });
    expect(parseGedcomDate("TO 1900").qualifier).toBe("TO");
  });

  it("ungültige Tage werden nicht als Datum gelesen", () => {
    expect(parseGedcomDate("31 FEB 1890").date).toBeUndefined();
    expect(isValidGedcomDate("31 FEB 1890")).toBe(false);
    expect(isValidGedcomDate("UM 1880")).toBe(false);
    expect(isValidGedcomDate("BET 1900")).toBe(false);
  });
});
