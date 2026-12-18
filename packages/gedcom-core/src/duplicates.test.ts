import { describe, expect, it } from "vitest";
import { child, childValue, childrenOf, parseGedcom } from "./parser";
import { GedcomModel, eventsOf, nameOf } from "./model";
import { serializeGedcom } from "./serializer";
import { checkIntegrity } from "./integrity";
import { validate } from "./edit";
import { citationUses } from "./sources";
import { loadRealGed, loadSample, loadTestFile, REAL_GED } from "./test-files";
import { colognePhonetic, duplicateKey, existingMatches, findDuplicates, phoneticCodes, phoneticName, soundex } from "./duplicates";
import { conflictingEvents, mergeFamilies, mergeIndividuals } from "./merge";


describe("Kölner Phonetik", () => {
  it.each([
    ["Müller-Lüdenscheidt", "65752682"],
    ["Wikipedia", "3412"],
    ["Meyer", "67"],
    ["Maier", "67"],
    ["Mayer", "67"],
    ["Schmidt", "862"],
    ["Schmitt", "862"],
    ["Wegener", "3467"],
    ["Wegner", "3467"],
    ["Brenner", "1767"],
    ["Prenner", "1767"],
    ["Christoph", "47823"],
    ["Xaver", "4837"],
  ])("%s → %s", (word, code) => {
    expect(colognePhonetic(word)).toBe(code);
  });

  it("mehrere Wörter", () => {
    expect(phoneticName("Johann Georg")).toBe(phoneticName("Johan Görg"));
  });
});

describe("Duplikate finden", () => {
  it("findet die Duplikat-Paare der Sonderfälle", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const found = findDuplicates(model);
    // Das julianische Taufdatum von @I1@ (3. März 1690) liegt im Jahr 1690 von @I12@
    expect(found.map((d) => duplicateKey(d.a, d.b))).toEqual(["@I12@|@I1@", "@I13@|@I2@"]);
    expect(found[0].reasons).toContain("Geburt passt");
    expect(found[1].reasons).toContain("Geburt passt");
    // Johann Georg Brenner *1790 ist nicht der von 1690 (Lebenszeiten schließen sich aus)
    expect(found.some((d) => [d.a, d.b].includes("@I14@"))).toBe(false);
  });

  it("ignorierte Paare und Schwelle", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(findDuplicates(model, { ignored: [duplicateKey("@I2@", "@I13@")] })).toHaveLength(1);
    expect(findDuplicates(model, { threshold: 100 })).toHaveLength(0);
  });

  it("Musterfamilie: genau das eingebaute MyHeritage-Doppel", () => {
    const { model } = loadSample();
    const found = findDuplicates(model);
    expect(found.map((d) => duplicateKey(d.a, d.b))).toEqual([duplicateKey("@I500263@", "@I500264@")]);
    expect(found[0].reasons).toEqual(expect.arrayContaining(["ähnlicher Vorname", "ähnlicher Nachname", "Geburt passt"]));
  });

  it.skipIf(!REAL_GED)("eigene Datei (STEMMLY_REAL_GED): schnell und mit wenigen Treffern", () => {
    const { model } = loadRealGed();
    const t = performance.now();
    const found = findDuplicates(model);
    expect(performance.now() - t).toBeLessThan(1000);
    expect(found.length).toBeLessThan(40);
    console.log(
      `Duplikat-Kandidaten: ${found.length}; Beispiele: ` +
        found
          .slice(0, 5)
          .map((d) => `${nameOf(model.individuals.get(d.a)!).full} ~ ${nameOf(model.individuals.get(d.b)!).full} (${d.score})`)
          .join("; "),
    );
  });
});

describe("Zusammenführen", () => {
  it("führt Personen und deren Familie zusammen, ohne Daten zu verlieren", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const citationsBefore = [...citationUses(model).values()].flat().length;
    expect(mergeIndividuals(model, "@I1@", "@I12@")).toBe(true);
    expect(mergeIndividuals(model, "@I2@", "@I13@")).toBe(true);
    const after = new GedcomModel(model.file);

    expect(after.individuals.has("@I12@")).toBe(false);
    expect(after.individuals.has("@I13@")).toBe(false);
    // Die doppelte Familie F4 (I12+I13) ist in F1 aufgegangen, ihre Heirat 1721 bleibt als Angabe erhalten
    expect(after.families.has("@F4@")).toBe(false);
    const f1 = after.families.get("@F1@")!;
    expect(childValue(f1, "HUSB")).toBe("@I1@");
    expect(childValue(f1, "WIFE")).toBe("@I2@");
    expect(childrenOf(child(f1, "MARR")!, "SOUR")).toHaveLength(1);
    // Abweichende Namen bleiben als weitere NAME-Einträge
    const i1 = after.individuals.get("@I1@")!;
    expect(childrenOf(i1, "NAME").map((n) => n.value)).toEqual(["Johann Georg /Brenner/", "Johan Georg /Prenner/"]);
    // Geburtsort aus dem Duplikat ergänzt die Geburt nicht doppelt
    expect(childrenOf(i1, "BIRT")).toHaveLength(1);
    expect([...citationUses(after).values()].flat().length).toBe(citationsBefore);
    expect(validate(after)).toEqual([]);
    expect(checkIntegrity(after).filter((i) => i.severity === "error")).toEqual([]);
    expect(findDuplicates(after)).toEqual([]);
  });

  it("Auswahl: Name und Ereignis des Duplikats, oder beide Fassungen", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    // Anna Maria Keller: Geburt ABT 1695 Offenburg vs. 1695
    expect(conflictingEvents(model, "@I2@", "@I13@")).toEqual(["BIRT"]);
    mergeIndividuals(model, "@I2@", "@I13@", { name: "drop", events: { BIRT: "drop" } });
    const i2 = new GedcomModel(model.file).individuals.get("@I2@")!;
    expect(nameOf(i2).full).toBe("Anna Maria Keler");
    const birth = child(i2, "BIRT")!;
    expect(childValue(birth, "DATE")).toBe("1695");
    expect(childValue(birth, "PLAC")).toBe("Offenburg, Ortenaukreis, Baden-Württemberg, Deutschland");

    const m2 = loadTestFile("sonderfaelle.ged").model;
    mergeIndividuals(m2, "@I2@", "@I13@", { events: { BIRT: "both" } });
    expect(eventsOf(m2.individuals.get("@I2@")!).filter((e) => e.tag === "BIRT")).toHaveLength(2);
  });

  it("Kennungen des Duplikats werden nicht übernommen, Herstellertags schon", () => {
    const m = new GedcomModel(
      parseGedcom(
        [
          "0 HEAD",
          "0 @I1@ INDI", "1 _UID AAA", "1 NAME Anna /A/", "1 SEX F",
          "0 @I2@ INDI", "1 _UID BBB", "1 RIN 7", "1 NAME Anna /A/", "1 _MARNM Becker", "1 OCCU Näherin",
          "0 TRLR",
        ].join("\n"),
      ),
    );
    mergeIndividuals(m, "@I1@", "@I2@");
    const out = serializeGedcom(m.file);
    expect(out).toBe("0 HEAD\n0 @I1@ INDI\n1 _UID AAA\n1 NAME Anna /A/\n1 SEX F\n1 _MARNM Becker\n1 OCCU Näherin\n0 TRLR");
  });

  it("Familien mit verschiedenen Partnern werden nicht zusammengeführt", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(mergeFamilies(model, "@F1@", "@F2@")).toBe(false);
  });
});

describe("Soundex für englische Schreibweisen", () => {
  it.each([
    ["Robert", "R163"],
    ["Rupert", "R163"],
    ["Ashcraft", "A261"],
    ["Tymczak", "T522"],
    ["Pfister", "P236"],
    ["Honeyman", "H555"],
    ["Weber", "W160"],
    ["Weaver", "W160"],
    ["Müller", "M460"],
    ["Miller", "M460"],
    ["Lee", "L000"],
    ["", ""],
  ])("%s → %s", (name, code) => {
    expect(soundex(name)).toBe(code);
  });

  it("ergänzt die Kölner Phonetik: Weber/Weaver klingen nur nach Soundex gleich", () => {
    expect(colognePhonetic("Weber")).not.toBe(colognePhonetic("Weaver"));
    expect(phoneticCodes("Weber").some((c) => phoneticCodes("Weaver").includes(c))).toBe(true);
    expect(phoneticCodes("Weber").some((c) => phoneticCodes("Wagner").includes(c))).toBe(false);
  });
});

describe("Hinweis beim Anlegen", () => {
  const GED = [
    "0 HEAD",
    "1 CHAR UTF-8",
    "0 @I1@ INDI",
    "1 NAME Anna /Wegener/",
    "1 SEX F",
    "1 BIRT",
    "2 DATE 1950",
    "1 FAMC @F1@",
    "0 @I2@ INDI",
    "1 NAME Karl /Wegener/",
    "1 SEX M",
    "1 BIRT",
    "2 DATE 1925",
    "0 @I3@ INDI",
    "1 NAME Karl /Wegner/",
    "1 SEX M",
    "1 BIRT",
    "2 DATE 1880",
    "0 @I4@ INDI",
    "1 NAME Karl Friedrich /Wegener/",
    "1 SEX M",
    "0 @I5@ INDI",
    "1 NAME Maria /Wegener/",
    "1 SEX F",
    "1 BIRT",
    "2 DATE 1927",
    "1 FAMS @F1@",
    "0 @I6@ INDI",
    "1 NAME Johann Albert /Wegener/",
    "1 SEX M",
    "0 @F1@ FAM",
    "1 WIFE @I5@",
    "1 CHIL @I1@",
    "0 TRLR",
    "",
  ].join("\n");
  const model = new GedcomModel(parseGedcom(GED));

  it("ohne Vor- und Nachnamen kein Hinweis", () => {
    expect(existingMatches(model, { given: "Karl", surname: "" })).toEqual([]);
    expect(existingMatches(model, { given: "", surname: "Wegener" })).toEqual([]);
  });

  it("gleicher Name ohne Beziehung", () => {
    const found = existingMatches(model, { given: "Karl", surname: "Wegener", sex: "M" });
    expect(found[0].xref).toBe("@I2@");
    expect(found[0].reasons).toContain("gleicher Vorname");
    expect(found.every((m) => !m.linked)).toBe(true);
  });

  it("als Elternteil: Alter muss passen", () => {
    const found = existingMatches(model, { given: "Karl", surname: "Wegener", sex: "M" }, { kind: "parent", of: "@I1@" });
    const xrefs = found.map((m) => m.xref);
    expect(xrefs[0]).toBe("@I2@");
    expect(found[0].reasons).toContain("Alter passt");
    // Karl Wegner * 1880 wäre bei Annas Geburt 70: noch möglich, aber schwächer
    expect(xrefs.indexOf("@I3@")).toBeGreaterThan(0);
    // Als Kind von Anna (* 1950) kommt keiner der Karls infrage
    expect(existingMatches(model, { given: "Karl", surname: "Wegener" }, { kind: "child", of: "@I1@" }).map((m) => m.xref)).not.toContain(
      "@I2@",
    );
  });

  it("schon eingetragen", () => {
    const found = existingMatches(model, { given: "Maria", surname: "Wegener", sex: "F" }, { kind: "parent", of: "@I1@" });
    expect(found[0]).toMatchObject({ xref: "@I5@", linked: true });
    expect(found[0].reasons).toContain("schon als Elternteil eingetragen");
  });

  it("nur der erste von mehreren Vornamen gleich: kein Hinweis", () => {
    const found = existingMatches(model, { given: "Johann Georg", surname: "Wegener" });
    expect(found.map((m) => m.xref)).not.toContain("@I6@");
  });

  it("anderes Geschlecht und die Person selbst fallen heraus", () => {
    expect(existingMatches(model, { given: "Karl", surname: "Wegener", sex: "F" })).toEqual([]);
    expect(existingMatches(model, { given: "Anna", surname: "Wegener" }, { kind: "spouse", of: "@I1@" })).toEqual([]);
  });

  it("Grenze für die Anzahl", () => {
    expect(existingMatches(model, { given: "Karl", surname: "Wegener" }, undefined, { limit: 1 })).toHaveLength(1);
  });
});
