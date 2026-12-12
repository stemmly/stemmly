import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { importGrampsBytes, importGrampsXml, isGrampsXml } from "./gramps";
import { parseGedcom } from "./parser";
import { GedcomModel, eventOf, nameOf } from "./model";
import { namesOf } from "./names";
import { associationsOf } from "./associations";
import { checkIntegrity } from "./integrity";
import { TESTDATA_DIR } from "./test-files";
import { parseXml } from "./xml";

const XML = readFileSync(resolve(TESTDATA_DIR, "gramps-beispiel.gramps.xml"), "utf8");

describe("XML-Leser", () => {
  it("Elemente, Attribute, Entitäten, selbstschließend", () => {
    const doc = parseXml('<?xml version="1.0"?><a x="1 &amp; 2"><b/><c y=\'z\'>T&lt;e&#228;t</c><!-- k --></a>');
    const a = doc.children[0];
    expect(a.attrs.x).toBe("1 & 2");
    expect(a.children.map((c) => c.name)).toEqual(["b", "c"]);
    expect(a.children[1].text).toBe("T<eät");
  });
});

describe("Gramps-XML-Import", () => {
  it("erkennt Gramps-XML", () => {
    expect(isGrampsXml(XML)).toBe(true);
    expect(isGrampsXml("0 HEAD\n")).toBe(false);
  });

  it("Personen, Namen, Ereignisse, Familie, Quellen", () => {
    const r = importGrampsXml(XML);
    expect(r).toMatchObject({ persons: 5, families: 1, sources: 1, places: 2, skipped: [["Medienobjekte", 1], ["Gramps-Tags", 1]] });
    const model = new GedcomModel(parseGedcom(r.gedcom));
    const jg = model.individuals.get("@I0001@")!;
    expect(nameOf(jg)).toMatchObject({ full: "Dr. Johann Georg von Brenner", callName: "Georg", nickname: "Schorsch", surnamePrefix: "von" });
    expect(eventOf(jg, "BIRT")?.dateText).toBe("3. März 1690 (jul.)");
    expect(eventOf(jg, "BIRT")?.place).toBe("Lahr, Deutschland");
    expect(eventOf(jg, "DEAT")?.dateText).toBe("zwischen 1750 und 1760");
    expect(eventOf(jg, "OCCU")?.detail).toBe("Küfer & Bauer");
    expect(r.gedcom).toContain("1 EVEN\r\n2 TYPE Hofübergabe\r\n2 DATE EST 1745\r\n");
    expect(r.gedcom).toContain("2 PLAC Lahr, Deutschland\r\n3 MAP\r\n4 LATI N48.339\r\n4 LONG E7.873\r\n");
    expect(r.gedcom).toContain("2 SOUR @S0001@\r\n3 PAGE Taufen 1690, S. 14\r\n3 QUAY 3\r\n");
    expect(r.gedcom).toContain("1 NOTE Erwähnt als „der alte Küfer“.\r\n2 CONT Zweite Zeile mit @@-Zeichen.\r\n");
    expect(namesOf(model.individuals.get("@I0002@")!).map((n) => [n.full, n.type])).toEqual([
      ["Anna Maria Keller", "birth"],
      ["Anna Maria Brenner", "married"],
    ]);
    const fam = model.families.get("@F0001@")!;
    expect(eventOf(fam, "MARR")?.dateText).toBe("um Mai 1721");
    expect(model.childrenIn(fam).map((c) => c.xref)).toEqual(["@I0003@", "@I0005@"]);
    expect(model.pedigreeIn(model.individuals.get("@I0005@")!, "@F0001@")).toBe("foster");
    expect(eventOf(model.individuals.get("@I0005@")!, "BIRT")?.dateText).toBe("im Frühjahr 1755");
    // Pate am Taufereignis → ASSO beim Täufling; personref → ASSO
    expect(associationsOf(model, model.individuals.get("@I0003@")!).map((a) => [a.targetXref, a.rela])).toEqual([["@I0004@", "Taufpate"]]);
    expect(associationsOf(model, model.individuals.get("@I0005@")!).map((a) => [a.targetXref, a.rela])).toEqual([["@I0004@", "Vormund"]]);
    expect(r.gedcom).toContain("0 @R0001@ REPO\r\n1 NAME Landeskirchliches Archiv Karlsruhe\r\n");
    expect(r.gedcom).toContain("1 REPO @R0001@\r\n2 CALN KB 12\r\n");
    expect(checkIntegrity(model).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("gzip-komprimierte .gramps-Datei", async () => {
    const gz = new Uint8Array(await new Response(new Blob([XML]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    const r = await importGrampsBytes(gz);
    expect(r.persons).toBe(5);
  });
});
