/**
 * Meldungen und Berichte des Kernmoduls auf Englisch: Auf der Musterfamilie
 * darf im englischen Modus kein deutscher Programmtext mehr erscheinen.
 * (Daten der Datei — Namen, Orte, Quellentitel, Berufe — bleiben deutsch.)
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLocale } from "./i18n";
import { GedcomModel } from "./model";
import { parseGedcom } from "./parser";
import { loadSample } from "./test-files";
import { checkPlausibility, limitLabels, ruleLabel, PLAUSIBILITY_RULES } from "./plausibility";
import { checkIntegrity, findInvalidDates, integrityLabels } from "./integrity";
import { findGaps, gapLabels } from "./research";
import { findDuplicates } from "./duplicates";
import { describeRule, filterRuleLabels } from "./filters";
import { ancestorReport, descendantReport, familyGroupReport, generationLabel, personListReport } from "./reports";
import { diffRecords, summarizeDiff } from "./diff";
import { exportWebsite } from "./website";
import { nameOf, relationship } from "./index";
import { nameTypeLabel } from "./names";
import { qualityLabels } from "./sources";
import { addTask, tasksOf, setTaskDone } from "./tasks";
import { privatize } from "./privacy";
import { associationRoles, inverseAssociationLabel, type AssociationInfo } from "./associations";

/** Typische deutsche Programmwörter; Daten der Musterfamilie enthalten sie nicht in diesen Formen. */
const GERMAN =
  /\b(Geburt|Taufe|Heirat|Tod|Bestattung|liegt|vor der|nach dem|mindestens|höchstens|Jahre|Monate|Tage|Eltern|Elternteil|Kinder|Mutter|Vater|Familie führt|verweist|fehlt|Quelle|Notiz|geboren|unbekannt|gleicher|ähnlicher|Generation:|Ahnenliste|Nachkommenliste|Familienblatt|Personenliste|Statistik|Vollständigkeit|siehe|Beruf|Tochter|Sohn|und|oder|nicht|wird|ist)\b/;

function expectEnglish(texts: Iterable<string | undefined>, what: string) {
  const german = [...texts].filter((t): t is string => !!t && GERMAN.test(t));
  expect(german.slice(0, 5), what).toEqual([]);
}

describe("Kernmodul auf Englisch (Musterfamilie)", () => {
  const sample = loadSample();
  const model = new GedcomModel(parseGedcom(sample.text));
  beforeAll(() => setLocale("en"));
  afterAll(() => setLocale("de"));

  it("Plausibilität", () => {
    const issues = checkPlausibility(model, { enabled: Object.fromEntries(Object.keys(PLAUSIBILITY_RULES).map((c) => [c, true])) });
    expect(issues.length).toBeGreaterThan(3);
    // Namen der Musterfamilie aus den Meldungen nehmen (z. B. „Vater“ kommt in Namen nicht vor, „und“ auch nicht)
    expectEnglish(issues.map((i) => i.message), "Meldungen");
    expect(issues.find((i) => i.code === "baptismBeforeBirth")?.message).toBe("Baptism is before birth.");
    expect(issues.find((i) => i.code === "bornAfterParentDeath")?.message).toMatch(/^Born after the death of (mother|father) /);
    expect(issues.find((i) => i.code === "spouseAgeGap")?.message).toMatch(/^Age difference to .+ at least \d+ years\.$/);
    expectEnglish(Object.keys(PLAUSIBILITY_RULES).map(ruleLabel), "Regelnamen");
    expectEnglish(Object.values(limitLabels()).flatMap((l) => [l.label, l.unit]), "Grenzwerte");
    expect(ruleLabel("deathBeforeBirth")).toBe("Death before birth");
  });

  it("Integrität und ungültige Daten", () => {
    const broken = new GedcomModel(
      parseGedcom(
        "0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Anna /Test/\n1 BIRT\n2 DATE 31 FEB 1890\n1 FAMC @F9@\n1 FAMS @F1@\n" +
          "0 @I2@ INDI\n1 NAME Bert /Test/\n1 DEAT\n2 DATE irgendwann\n0 @F1@ FAM\n1 CHIL @I2@\n0 @F2@ FAM\n0 @S1@ SOUR\n1 TITL Buch\n0 TRLR\n",
      ),
    );
    const issues = checkIntegrity(broken);
    expect(issues.length).toBeGreaterThan(3);
    expectEnglish(issues.flatMap((i) => [i.message, i.repairLabel]), "Integrität");
    expect(issues.find((i) => i.code === "emptyFamily")?.message).toBe("Family @F2@ has neither partners nor children.");
    expect(issues.find((i) => i.code === "unusedRecord")?.message).toBe("Source @S1@ “Buch” is not used anywhere.");
    expectEnglish(Object.values(integrityLabels()), "Bezeichnungen");

    const dates = findInvalidDates(broken);
    expect(dates.map((d) => [d.label, d.display, d.reason])).toEqual([
      ["Birth", "Text “31 FEB 1890”", "31 February 1890 does not exist."],
      ["Death", "Text “irgendwann”", undefined],
    ]);
    expectEnglish(findInvalidDates(model).flatMap((d) => [d.label, d.reason]), "Musterfamilie");
  });

  it("Lücken", () => {
    const gaps = findGaps(model);
    // Nur die Bezeichnung vor dem Doppelpunkt prüfen — dahinter steht ggf. Datumstext aus der Datei
    expectEnglish(gaps.map((g) => g.detail?.split(":")[0]), "Details");
    expect(gaps.find((g) => g.category === "noDeath")?.detail).toMatch(/^born \d{4}$/);
    expect(gaps.find((g) => g.category === "imprecise")?.detail).toMatch(/^(Birth|Christening|Baptism|Marriage|Death|Burial): /);
    expectEnglish(Object.values(gapLabels()).flatMap((l) => [l.title, l.hint]), "Bezeichnungen");
  });

  it("Duplikate", () => {
    const dups = findDuplicates(model);
    expect(dups.length).toBeGreaterThan(0);
    expectEnglish(dups.flatMap((d) => d.reasons), "Gründe");
  });

  it("Filterbeschreibung", () => {
    expect(describeRule({ type: "descendantOf", xref: "@I7@", generations: 3, not: true }, () => "Karl Seibert")).toBe(
      "NOT Descendant of Karl Seibert (3 gen.)",
    );
    expect(describeRule({ type: "name", text: "Weg", phonetic: true })).toBe("Name contains “Weg” (sounds like)");
    expect(describeRule({ type: "born", from: 1800, to: 1850 })).toBe("Born between 1800 and 1850");
    expect(describeRule({ type: "sex", sex: "none" })).toBe("Sex: not specified");
    expect(describeRule({ type: "changedSince", date: "2026-03-05" })).toBe("Changed since 2026-03-05");
    expectEnglish(Object.values(filterRuleLabels()), "Regelarten");
  });

  it("Berichte", () => {
    const anc = ancestorReport(model, "@I500001@", { generations: 5 });
    expect(anc.title).toBe("Ancestor list of Jonas Wegener");
    expect(anc.subtitle).toContain("Ahnentafel numbering (father 2n, mother 2n+1) · 5 generations");
    const headings = anc.blocks.filter((b) => b.type === "heading").map((b) => (b as { text: string }).text);
    expect(headings.slice(0, 3)).toEqual(["Generation 1: Root person", "Generation 2: Parents", "Generation 3: Grandparents"]);
    expect(headings).toContain("Statistics");
    expect(generationLabel(7)).toBe("Generation 7");
    const first = anc.blocks.find((b) => b.type === "entry") as { text?: string };
    expect(first.text).toMatch(/^b\. 2 April 1984 in Gießen/);

    const desc = descendantReport(model, "@I500035@", { generations: 3 });
    expect(desc.title).toMatch(/^Descendant list of /);
    const fam = familyGroupReport(model, [...model.families.keys()][0]);
    expect(fam.title).toMatch(/^Family group sheet /);
    const list = personListReport(model, ["@I500001@", "@I500002@"]);
    expect(list.title).toBe("List of people");
    expect(list.subtitle).toBe("2 people");

    const programText = (doc: { blocks: { type: string; text?: string; label?: string; head?: string[] }[] }) =>
      doc.blocks.flatMap((b) => (b.type === "heading" || b.type === "table" ? [b.text, ...(b.head ?? [])] : [b.label]));
    for (const doc of [anc, desc, fam, list]) expectEnglish(programText(doc), doc.title);
    // Fließtext: Wendungen wie „Tochter von … und …“ dürfen nicht vorkommen
    const texts = [anc, desc, fam, list].flatMap((d) => d.blocks.map((b) => (b as { text?: string }).text));
    expect(texts.filter((t) => t && /\b(Tochter|Sohn|Kind) von\b|Kinder:|Beruf:|siehe Nr\./.test(t))).toEqual([]);
    expect(texts.some((t) => t && /\b(daughter|son) of .+ and /.test(t))).toBe(true);
  });

  it("Änderungsübersicht, Website, Namen, Vertrauensstufen", () => {
    const changed = sample.text.replace("1 NAME Jonas /Wegener/", "1 NAME Jonas Peter /Wegener/");
    expect(summarizeDiff(diffRecords(sample.text, changed))).toBe("1 person changed");
    expect(summarizeDiff(diffRecords(sample.text, sample.text))).toBe("no changes to the content");

    const site = exportWebsite(model, { now: new Date(2026, 0, 5) });
    expect(site.html).toContain('<html lang="en">');
    expect(site.html).toMatch(/\d+ deceased people\. Living people are not included for privacy reasons\./);
    expect(site.html).toContain("created with Stemmly");
    expect(site.html).not.toMatch(/<b>(Eltern|Quellen):<\/b>|Kinder:|Namen suchen/);

    expect(nameTypeLabel("married")).toBe("Married name");
    expect(nameTypeLabel(undefined)).toBe("Name");
    expect(nameOf(parseGedcom("0 @I1@ INDI\n0 TRLR\n").records[0]).full).toBe("(unknown)");
    expect(qualityLabels()["3"].label).toBe("primary");
    expect(associationRoles()).toContain("Godfather");
    expect(inverseAssociationLabel({ rela: "Godfather" } as AssociationInfo)).toBe("Godfather of");
    expect(relationship(model, "@I500001@", "@I500255@")?.label).toBe("first cousin");
  });

  it("Aufgaben und Datenschutz schreiben englische Texte, lesen aber beide Sprachen", () => {
    const m = new GedcomModel(parseGedcom("0 HEAD\n0 @I1@ INDI\n1 NAME Anna /Test/\n1 NOTE Aufgabe: Taufbuch prüfen\n0 TRLR\n"));
    const indi = m.individual("@I1@")!;
    expect(tasksOf(indi).map((t) => [t.text, t.done])).toEqual([["Taufbuch prüfen", false]]);
    addTask(indi, "check the register");
    expect(indi.children.at(-1)?.value).toBe("Task: check the register");
    setTaskDone(tasksOf(indi)[0], true);
    expect(tasksOf(indi)[0].node.value).toBe("Done: Taufbuch prüfen");
    expect(tasksOf(indi).map((t) => t.done)).toEqual([true, false]);

    const priv = privatize(model, { living: "anonymize" });
    expect(priv.text).toContain("1 NAME Living person /Wegener/");
    expect(priv.text).not.toContain("Lebende Person");
  });
});
