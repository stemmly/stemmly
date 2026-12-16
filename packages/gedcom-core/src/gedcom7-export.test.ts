import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  convertAge551,
  convertDate551,
  exportGedcom7,
  fileRef551to7,
  languageTag,
  mediaType551to7,
} from "./gedcom7-export";
import { importGedcom7, isGedcom7, resolveDualYear } from "./gedcom7";
import { parseGedcom, type GedcomNode } from "./parser";
import { fullText } from "./notes";
import { GedcomModel, mediaOf, nameOf } from "./model";
import { associationsOf } from "./associations";
import { validate } from "./edit";
import { setLocale } from "./i18n";
import { TESTDATA_DIR } from "./test-files";

const MUSTER = readFileSync(resolve(TESTDATA_DIR, "musterfamilie.ged"), "utf8");
const SAMPLE7 = readFileSync(resolve(TESTDATA_DIR, "gedcom7-beispiel.ged"), "utf8");

/** Kleine GEDCOM-5.5.1-Datei aus Zeilen (Kopf und Schluss kommen dazu). */
const ged = (...lines: string[]) =>
  ["0 HEAD", "1 SOUR TEST", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8", ...lines, "0 TRLR", ""].join("\n");

/** Umgewandelte Zeilen ohne Kopf und Schluss. */
const body = (text: string) => {
  const lines = exportGedcom7(text).gedcom.split("\n");
  return lines.slice(lines.findIndex((l, i) => i > 0 && l.startsWith("0 ")), -2);
};

afterEach(() => setLocale("de"));

describe("Werte nach GEDCOM 7", () => {
  it("Daten: Kalender, B.C., Doppeljahr, INT und Beschreibung", () => {
    expect(convertDate551("12 MAR 1890")).toEqual({ date: "12 MAR 1890" });
    expect(convertDate551("abt 1800")).toEqual({ date: "ABT 1800" });
    expect(convertDate551("@#DJULIAN@ 3 MAR 1690")).toEqual({ date: "JULIAN 3 MAR 1690" });
    expect(convertDate551("@#DGREGORIAN@ 1700")).toEqual({ date: "1700" });
    expect(convertDate551("@#DFRENCH R@ 1 VEND 10")).toEqual({ date: "FRENCH_R 1 VEND 10" });
    expect(convertDate551("@#DHEBREW@ 1 TSH 5700")).toEqual({ date: "HEBREW 1 TSH 5700" });
    expect(convertDate551("@#DROMAN@ 71")).toEqual({ date: "_ROMAN 71" });
    expect(convertDate551("44 B.C.")).toEqual({ date: "44 BCE" });
    expect(convertDate551("BET 1880 AND 1900")).toEqual({ date: "BET 1880 AND 1900" });
    expect(convertDate551("FROM 1900 TO @#DJULIAN@ 1910")).toEqual({ date: "FROM 1900 TO JULIAN 1910" });
    expect(convertDate551("30 JAN 1648/9")).toEqual({ date: "30 JAN 1649", phrase: "30 JAN 1648/9" });
    expect(convertDate551("INT 1900 (laut Kirchenbuch)")).toEqual({ date: "1900", phrase: "laut Kirchenbuch" });
    expect(convertDate551("(im Krieg)")).toEqual({ date: "", phrase: "im Krieg" });
    // was GEDCOM 7 nicht als Datum kennt, bleibt als Beschreibung
    expect(convertDate551("unbekannt")).toEqual({ date: "", phrase: "unbekannt" });
    expect(convertDate551("FROM ABT 1805")).toEqual({ date: "", phrase: "FROM ABT 1805" });
    expect(convertDate551("32 JAN 1900")).toEqual({ date: "", phrase: "32 JAN 1900" });
    expect(convertDate551("1 VEND 1900")).toEqual({ date: "", phrase: "1 VEND 1900" });
  });

  it("Doppeljahre", () => {
    expect(resolveDualYear("1648/9")).toBe("1649");
    expect(resolveDualYear("1699/00")).toBe("1700");
    expect(resolveDualYear("1750/51")).toBe("1751");
    expect(resolveDualYear("1750")).toBeUndefined();
  });

  it("Alter", () => {
    expect(convertAge551("42y 3m")).toEqual({ age: "42y 3m" });
    expect(convertAge551("<10y")).toEqual({ age: "< 10y" });
    expect(convertAge551("> 2Y 5D")).toEqual({ age: "> 2y 5d" });
    expect(convertAge551("CHILD")).toEqual({ age: "< 8y", phrase: "Child" });
    expect(convertAge551("infant")).toEqual({ age: "< 1y", phrase: "Infant" });
    expect(convertAge551("STILLBORN")).toEqual({ age: "0y", phrase: "Stillborn" });
    expect(convertAge551("etwa 40")).toEqual({ age: "", phrase: "etwa 40" });
  });

  it("Dateipfade als URI, Dateiendung als Medientyp", () => {
    expect(fileRef551to7("medien/Anna Keller.jpg")).toBe("medien/Anna%20Keller.jpg");
    expect(fileRef551to7("medien\\foto#1.png")).toBe("medien/foto%231.png");
    expect(fileRef551to7("C:\\Bilder\\Oma.jpg")).toBe("file:///C:/Bilder/Oma.jpg");
    expect(fileRef551to7("/home/x/Ä.png")).toBe("file:///home/x/%C3%84.png");
    expect(fileRef551to7("\\\\server\\fotos\\a.jpg")).toBe("file://server/fotos/a.jpg");
    expect(fileRef551to7("https://example.org/a.jpg")).toBe("https://example.org/a.jpg");
    expect(mediaType551to7("jpg", "a.jpg")).toBe("image/jpeg");
    expect(mediaType551to7("JPEG", "a")).toBe("image/jpeg");
    expect(mediaType551to7(undefined, "scan.PNG")).toBe("image/png");
    expect(mediaType551to7("image/webp", "a")).toBe("image/webp");
    expect(mediaType551to7("xyz", "a.xyz")).toBe("application/octet-stream");
  });

  it("Sprachen", () => {
    expect(languageTag("German")).toBe("de");
    expect(languageTag("english")).toBe("en");
    expect(languageTag("Klingonisch")).toBeUndefined();
  });
});

describe("Export nach GEDCOM 7", () => {
  it("Kopf: Version 7.0, ohne CHAR, FILE, SUBN, GEDC.FORM; Sprache als Tag", () => {
    const out = exportGedcom7(
      ged("1 FILE baum.ged", "1 LANG German", "1 SUBN @N9@", "0 @N9@ SUBN", "1 TEMP SLAKE").replace("1 SOUR TEST\n", "1 SOUR TEST\n"),
    );
    expect(isGedcom7(out.gedcom)).toBe(true);
    expect(out.gedcom).toMatch(/^0 HEAD\n1 GEDC\n2 VERS 7\.0\n1 SOUR TEST\n1 LANG de\n0 TRLR\n$/);
    expect(out.lost).toEqual({ submissions: 1 });
  });

  it("CONC wird angefügt, @ nur am Anfang verdoppelt", () => {
    expect(
      body(ged("0 @I1@ INDI", "1 NOTE Erste Zei", "2 CONC le mit a@@b.de", "2 CONT @@zweite", "1 EMAIL x@@y.de")),
    ).toEqual(["0 @I1@ INDI", "1 NOTE Erste Zeile mit a@b.de", "2 CONT @@zweite", "1 EMAIL x@y.de"]);
  });

  it("gemeinsame Notizen werden SNOTE", () => {
    expect(body(ged("0 @I1@ INDI", "1 NOTE @N1@", "0 @N1@ NOTE Text", "1 CONC  weiter"))).toEqual([
      "0 @I1@ INDI",
      "1 SNOTE @N1@",
      "0 @N1@ SNOTE Text weiter",
    ]);
  });

  it("Daten und Alter mit PHRASE", () => {
    expect(
      body(
        ged(
          "0 @I1@ INDI",
          "1 BIRT",
          "2 DATE INT 1900 (laut Kirchenbuch)",
          "1 DEAT",
          "2 DATE 30 JAN 1648/9",
          "2 AGE CHILD",
          "1 BURI",
          "2 DATE unbekannt",
        ),
      ),
    ).toEqual([
      "0 @I1@ INDI",
      "1 BIRT",
      "2 DATE 1900",
      "3 PHRASE laut Kirchenbuch",
      "1 DEAT",
      "2 DATE 30 JAN 1649",
      "3 PHRASE 30 JAN 1648/9",
      "2 AGE < 8y",
      "3 PHRASE Child",
      "1 BURI",
      "2 DATE",
      "3 PHRASE unbekannt",
    ]);
  });

  it("Änderungsdatum bleibt ein genaues Datum", () => {
    expect(body(ged("0 @I1@ INDI", "1 CHAN", "2 DATE 1 jan 2024", "3 TIME 10:00"))).toEqual([
      "0 @I1@ INDI",
      "1 CHAN",
      "2 DATE 1 JAN 2024",
      "3 TIME 10:00",
    ]);
  });

  it("Aufzählungen groß, Unbekanntes als OTHER + PHRASE", () => {
    expect(
      body(
        ged(
          "0 @I1@ INDI",
          "1 NAME Anna /Keller/",
          "2 TYPE married",
          "1 NAME Anni //",
          "2 TYPE Spitzname",
          "1 SEX f",
          "1 RESN privacy",
          "1 FAMC @F1@",
          "2 PEDI adopted",
          "2 STAT proven",
          "0 @F1@ FAM",
        ),
      ),
    ).toEqual([
      "0 @I1@ INDI",
      "1 NAME Anna /Keller/",
      "2 TYPE MARRIED",
      "1 NAME Anni //",
      "2 TYPE OTHER",
      "3 PHRASE Spitzname",
      "1 SEX F",
      "1 RESN PRIVACY",
      "1 FAMC @F1@",
      "2 PEDI ADOPTED",
      "2 STAT PROVEN",
      "0 @F1@ FAM",
    ]);
  });

  it("Beziehungen: RELA → ROLE", () => {
    expect(
      body(ged("0 @I1@ INDI", "1 ASSO @I2@", "2 RELA Pate", "1 ASSO @I2@", "2 RELA Taufpatin", "0 @I2@ INDI")),
    ).toEqual(["0 @I1@ INDI", "1 ASSO @I2@", "2 ROLE GODP", "1 ASSO @I2@", "2 ROLE OTHER", "3 PHRASE Taufpatin", "0 @I2@ INDI"]);
  });

  it("Rollen in Quellenangaben", () => {
    expect(
      body(
        ged(
          "0 @I1@ INDI",
          "1 BIRT",
          "2 SOUR @S1@",
          "3 EVEN BIRT",
          "4 ROLE PRIN",
          "3 EVEN BIRT",
          "4 ROLE (Hebamme)",
          "3 EVEN BIRT",
          "4 ROLE (Pate)",
          "0 @S1@ SOUR",
        ),
      ),
    ).toEqual([
      "0 @I1@ INDI",
      "1 BIRT",
      "2 SOUR @S1@",
      "3 EVEN BIRT",
      "4 ROLE _PRIN",
      "3 EVEN BIRT",
      "4 ROLE OTHER",
      "5 PHRASE Hebamme",
      "3 EVEN BIRT",
      "4 ROLE GODP",
      "0 @S1@ SOUR",
    ]);
  });

  it("RIN, AFN, RFN → EXID", () => {
    expect(body(ged("0 @I1@ INDI", "1 RIN 42", "1 AFN 9ABC-DE", "1 RFN Verein:123"))).toEqual([
      "0 @I1@ INDI",
      "1 EXID 42",
      "2 TYPE https://gedcom.io/terms/v7/RIN#TEST",
      "1 EXID 9ABC-DE",
      "2 TYPE https://gedcom.io/terms/v7/AFN",
      "1 EXID 123",
      "2 TYPE https://gedcom.io/terms/v7/RFN#Verein",
    ]);
  });

  it("eingebettete Fotos werden Medien-Datensätze, gleiche nur einmal", () => {
    const out = exportGedcom7(
      ged(
        "0 @I1@ INDI",
        "1 OBJE",
        "2 FORM jpg",
        "2 FILE medien/Anna Keller.jpg",
        "2 TITL Anna",
        "2 _PRIM Y",
        "0 @I2@ INDI",
        "1 OBJE",
        "2 FILE medien/Anna Keller.jpg",
        "3 FORM jpg",
        "3 TITL Anna",
        "0 @O1@ OBJE",
        "1 FILE alt.bmp",
        "2 FORM bmp",
        "3 TYPE photo",
        "1 BLOB",
        "2 CONT abc",
      ),
    );
    const lines = out.gedcom.split("\n");
    expect(lines.slice(lines.indexOf("0 @I1@ INDI"), -2)).toEqual([
      "0 @I1@ INDI",
      "1 OBJE @O2@",
      "2 _PRIM Y",
      "0 @I2@ INDI",
      "1 OBJE @O2@",
      "0 @O1@ OBJE",
      "1 FILE alt.bmp",
      "2 FORM image/bmp",
      "3 MEDI PHOTO",
      "0 @O2@ OBJE",
      "1 FILE medien/Anna%20Keller.jpg",
      "2 FORM image/jpeg",
      "2 TITL Anna",
    ]);
    expect(out.changes.mediaRecords).toBe(2);
    expect(out.lost).toEqual({ embeddedMedia: 1 });
  });

  it("Quellenangaben ohne Datensatz werden Quellen-Datensätze", () => {
    expect(
      body(ged("0 @I1@ INDI", "1 DEAT", "2 SOUR Brief von Alice", "3 CONT 13. April 1946", "3 TEXT Vater starb 1910.", "3 QUAY 2")),
    ).toEqual([
      "0 @I1@ INDI",
      "1 DEAT",
      "2 SOUR @S1@",
      "3 QUAY 2",
      "0 @S1@ SOUR",
      "1 TITL Brief von Alice",
      "2 CONT 13. April 1946",
      "1 TEXT Vater starb 1910.",
    ]);
  });

  it("Kennungen nach GEDCOM 7, Verweise ins Leere → @VOID@", () => {
    expect(body(ged("0 @i-1@ INDI", "1 FAMS @F9@", "1 ALIA Hans Huber", "0 @VOID@ NOTE x"))).toEqual([
      "0 @I_1@ INDI",
      "1 FAMS @VOID@",
      "1 NAME Hans Huber",
      "2 TYPE AKA",
      "0 @X1@ SNOTE x",
    ]);
  });

  it("Herstellerangaben bleiben, aus GEDCOM 7 aufbewahrte werden wieder Standard", () => {
    expect(body(ged("0 @I1@ INDI", "1 _UID 123", "1 _RUFNAME Hans", "1 _EXID 7", "2 TYPE https://x.org", "1 _FOO bar", "2 CONC  baz"))).toEqual([
      "0 @I1@ INDI",
      "1 UID 123",
      "1 _RUFNAME Hans",
      "1 EXID 7",
      "2 TYPE https://x.org",
      "1 _FOO bar baz",
    ]);
  });
});

/**
 * Inhalt eines Stammbaums zum Vergleichen: je Datensatz die Angaben als
 * „Pfad=Text“ (sortiert), Medien-Verweise aufgelöst, Kopf ausgenommen.
 */
function content(text: string): Map<string, string[]> {
  const file = parseGedcom(text);
  const records = new Map(file.records.filter((r) => r.xref).map((r) => [r.xref!, r]));
  const out = new Map<string, string[]>();
  for (const r of file.records) {
    if (!r.xref || r.tag === "OBJE") continue;
    const lines: string[] = [];
    const walk = (n: GedcomNode, path: string) => {
      if (n.tag === "CONT" || n.tag === "CONC") return;
      const record = n.tag === "OBJE" && n.value?.startsWith("@") ? records.get(n.value) : undefined;
      let value = record ? "" : fullText(n);
      if (n.tag === "DATE") value = value.replace(/^\((.*)\)$/, "$1");
      lines.push(`${path}${n.tag}=${value}`);
      // Medien: Dateiangaben flach unter OBJE, wie im 5.5-Format der Musterfamilie
      const kids = record ? [...record.children.flatMap((f) => [f, ...f.children.filter((c) => c.tag !== "CONT")]), ...n.children] : n.children;
      for (const c of kids) {
        if (record) {
          const v = c.tag === "FILE" ? c : { ...c, children: [] };
          lines.push(`${path}${n.tag}/${c.tag}=${fullText(v)}`);
        } else walk(c, `${path}${n.tag}/`);
      }
    };
    for (const c of r.children) walk(c, `${r.tag}/`);
    out.set(r.xref, lines.sort());
  }
  return out;
}

describe("Hin und zurück: 5.5.1 → 7 → 5.5.1", () => {
  it("die Musterfamilie verliert nichts", () => {
    const exported = exportGedcom7(MUSTER);
    expect(exported.lost).toEqual({});
    const back = importGedcom7(exported.gedcom);
    const before = content(MUSTER);
    const after = content(back.gedcom);
    // ohne die neuen Medien-Datensätze stimmen die Datensätze überein …
    expect([...after.keys()]).toEqual([...before.keys()]);
    // … und ihr Inhalt
    for (const [xref, lines] of before) {
      const normalized = lines.map((l) => (/\/OBJE\/(FORM|FILE|TITL)=/.test(l) ? l.replace(/\/FILE\/(FORM|TITL)=/, "/$1=") : l));
      expect(after.get(xref), xref).toEqual(normalized.sort());
    }
  });

  it("Fotos, Namen und Beziehungen bleiben, wie Stemmly sie zeigt", () => {
    const a = new GedcomModel(parseGedcom(MUSTER));
    const b = new GedcomModel(parseGedcom(importGedcom7(exportGedcom7(MUSTER).gedcom).gedcom));
    expect(validate(b)).toEqual([]);
    for (const [xref, indi] of a.individuals) {
      const other = b.individual(xref)!;
      expect(nameOf(other).full).toBe(nameOf(indi).full);
      const media = (m: ReturnType<typeof mediaOf>) => m.map(({ url, form, title, primary }) => ({ url, form, title, primary }));
      expect(media(mediaOf(other, b))).toEqual(media(mediaOf(indi, a)));
      const assoc = (list: ReturnType<typeof associationsOf>) => list.map(({ rela, targetXref, context }) => ({ rela, targetXref, context }));
      expect(assoc(associationsOf(b, other))).toEqual(assoc(associationsOf(a, indi)));
    }
  });

  it("GEDCOM 7 → 5.5.1 → 7: nur was 5.5.1 nicht fassen kann, ändert sich", () => {
    const back = exportGedcom7(importGedcom7(SAMPLE7).gedcom).gedcom;
    const lines = (t: string) => t.replace(/\r\n?/g, "\n").split("\n");
    const before = lines(SAMPLE7);
    const after = lines(back);
    const gone = before.filter((l) => !after.includes(l));
    const added = after.filter((l) => !before.includes(l));
    expect(gone).toEqual([
      "2 MIME text/plain", // Standard, entfällt
      "1 LANG de-DE", // Sprachnamen in 5.5.1 ohne Region
      "2 AGE 70y 3w", // keine Wochen in 5.5.1
      "1 RESN CONFIDENTIAL, LOCKED", // nur ein Wert in 5.5.1
      "1 NOTE <p>Anna führte nach dem Tod ihres Mannes den <b>Hof</b> weiter.</p><p>Sie galt als <i>streng</i> &amp; gerecht.</p>",
      "2 MIME text/html", // Notizen in 5.5.1 nur als Text
      "1 CHIL @VOID@", // Platzhalter ohne Angaben entfällt
      "2 SOUR @VOID@",
      "3 PAGE Mündliche Überlieferung", // Quelle ohne Datensatz → Quellen-Datensatz
      "0 SOUR", // Datensatz ohne Kennung bekommt eine
    ]);
    // „1 LANG de“ steht schon im Kopf und zählt hier nicht als neu
    expect(added).toEqual([
      "2 AGE 70y 21d",
      "1 RESN CONFIDENTIAL",
      "1 NOTE Anna führte nach dem Tod ihres Mannes den Hof weiter.",
      "2 CONT",
      "2 CONT Sie galt als streng & gerecht.",
      "2 SOUR @S3@",
      "0 @S2@ SOUR",
      "0 @S3@ SOUR",
      "1 TITL Mündliche Überlieferung",
    ]);
  });
});
