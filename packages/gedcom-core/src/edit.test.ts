import { describe, expect, it } from "vitest";
import { parseGedcom, child, childValue, childrenOf } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, mediaOf, nameOf, primaryPhotoOf, sexOf } from "./model";
import {
  addMediaObject,
  setPrimaryMedia,
  createIndividual,
  createFamily,
  deleteIndividual,
  deleteRecordAndRefs,
  familyDetails,
  linkChild,
  linkSpouse,
  nextXref,
  setEventFields,
  setName,
  setNote,
  unlinkSpouse,
  removeFamilyIfEmpty,
  addEvent,
  validate,
} from "./edit";
import { fullText } from "./notes";

const BASE =
  "0 HEAD\r\n" +
  "1 CHAR UTF-8\r\n" +
  "0 @I1@ INDI\r\n" +
  "1 NAME Anna /Beispiel/\r\n" +
  "2 GIVN Anna\r\n" +
  "2 SURN Beispiel\r\n" +
  "1 SEX F\r\n" +
  "0 TRLR";

function setup() {
  const file = parseGedcom(BASE);
  return new GedcomModel(file);
}

describe("edit: Personen und Familien", () => {
  it("legt Personen mit fortlaufender ID vor TRLR an", () => {
    const model = setup();
    expect(nextXref(model, "I")).toBe("@I2@");
    const indi = createIndividual(model, { given: "Bernd", surname: "Beispiel", sex: "M" });
    expect(indi.xref).toBe("@I2@");
    expect(model.file.records.at(-1)!.tag).toBe("TRLR");
    expect(model.file.records.at(-2)).toBe(indi);

    const reparsed = new GedcomModel(parseGedcom(serializeGedcom(model.file)));
    expect(nameOf(reparsed.individuals.get("@I2@")!).full).toBe("Bernd Beispiel");
    expect(sexOf(reparsed.individuals.get("@I2@")!)).toBe("M");
  });

  it("verknüpft Partner und Kinder konsistent", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;
    const bernd = createIndividual(model, { given: "Bernd", surname: "B", sex: "M" });
    const kind = createIndividual(model, { given: "Carla", surname: "B", sex: "F" });

    const fam = createFamily(model);
    linkSpouse(fam, bernd, "HUSB");
    linkSpouse(fam, anna, "WIFE");
    linkChild(fam, kind);

    const m2 = new GedcomModel(parseGedcom(serializeGedcom(model.file)));
    const fam2 = m2.families.get(fam.xref!)!;
    expect(childValue(fam2, "HUSB")).toBe(bernd.xref);
    expect(childValue(fam2, "WIFE")).toBe("@I1@");
    expect(m2.childrenIn(fam2).map((c) => c.xref)).toEqual([kind.xref]);
    expect(m2.parentsOf(m2.individuals.get(kind.xref!)!).map((p) => p.xref)).toEqual([
      bernd.xref,
      "@I1@",
    ]);
    expect(validate(m2)).toEqual([]);
  });

  it("löscht Personen samt aller Verweise", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;
    const bernd = createIndividual(model, { given: "Bernd", surname: "B", sex: "M" });
    const fam = createFamily(model);
    linkSpouse(fam, bernd, "HUSB");
    linkSpouse(fam, anna, "WIFE");

    deleteIndividual(model, bernd);
    const m2 = new GedcomModel(parseGedcom(serializeGedcom(model.file)));
    expect(m2.individuals.has(bernd.xref!)).toBe(false);
    expect(validate(m2)).toEqual([]);
    // Familie existiert noch (Anna ist Mitglied), aber ohne HUSB
    expect(child(m2.families.get(fam.xref!)!, "HUSB")).toBeUndefined();

    deleteIndividual(model, anna);
    expect(model.file.records.some((r) => r.tag === "FAM")).toBe(false);
  });

  it("entfernt leere Familien nach unlinkSpouse", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;
    const fam = createFamily(model);
    linkSpouse(fam, anna, "WIFE");
    unlinkSpouse(fam, anna);
    removeFamilyIfEmpty(model, fam);
    expect(model.file.records.some((r) => r.tag === "FAM")).toBe(false);
    expect(childrenOf(anna, "FAMS")).toEqual([]);
  });
});

describe("edit: Familie löschen", () => {
  const TREE =
    "0 HEAD\n0 @I1@ INDI\n1 NAME Robert /Muster/\n1 FAMS @F1@\n1 FAMS @F2@\n0 @I2@ INDI\n1 NAME //\n1 FAMS @F1@\n" +
    "0 @I3@ INDI\n1 NAME Kind /Muster/\n1 FAMC @F1@\n2 PEDI adopted\n1 FAMC @F2@\n1 ADOP\n2 DATE 1950\n2 FAMC @F1@\n3 ADOP BOTH\n" +
    "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@\n1 RIN MH:F1\n1 MARR\n2 DATE 1949\n1 NOTE Text\n" +
    "0 @F2@ FAM\n1 HUSB @I1@\n1 CHIL @I3@\n1 _UID 1\n0 TRLR\n";

  it("löst die Familie auf, Personen und andere Familien bleiben", () => {
    const model = new GedcomModel(parseGedcom(TREE));
    deleteRecordAndRefs(model, model.families.get("@F1@")!);
    expect(serializeGedcom(model.file)).toBe(
      "0 HEAD\n0 @I1@ INDI\n1 NAME Robert /Muster/\n1 FAMS @F2@\n0 @I2@ INDI\n1 NAME //\n" +
        "0 @I3@ INDI\n1 NAME Kind /Muster/\n1 FAMC @F2@\n1 ADOP\n2 DATE 1950\n" +
        "0 @F2@ FAM\n1 HUSB @I1@\n1 CHIL @I3@\n1 _UID 1\n0 TRLR\n",
    );
    expect(model.families.has("@F1@")).toBe(false);
    expect(validate(model)).toEqual([]);
  });

  it("nennt nur Angaben, die verloren gingen", () => {
    const model = new GedcomModel(parseGedcom(TREE));
    expect(familyDetails(model.families.get("@F1@")!).map((c) => c.tag)).toEqual(["MARR", "NOTE"]);
    expect(familyDetails(model.families.get("@F2@")!)).toEqual([]);
  });
});

describe("edit: Fakten", () => {
  it("ändert Namen inkl. GIVN/SURN und @-Escape", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;
    setName(anna, "Anna Maria", "Muster@Mail");
    expect(childValue(anna, "NAME")).toBe("Anna Maria /Muster@Mail/");
    expect(child(anna, "NAME")!.children.find((c) => c.tag === "SURN")!.value).toBe(
      "Muster@@Mail",
    );
  });

  it("legt Ereignisse an und entfernt leere Felder", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;
    const ev = addEvent(anna, "BIRT");
    setEventFields(ev, { date: "10 JUL 1979", place: "Ahaus" });
    expect(childValue(ev, "DATE")).toBe("10 JUL 1979");
    setEventFields(ev, { place: "" });
    expect(child(ev, "PLAC")).toBeUndefined();
    expect(childValue(ev, "DATE")).toBe("10 JUL 1979");
  });

  it("schreibt mehrzeilige Notizen als CONT", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;
    setNote(anna, "Zeile 1\nZeile 2");
    const note = child(anna, "NOTE")!;
    expect(fullText(note)).toBe("Zeile 1\nZeile 2");
    setNote(anna, "");
    expect(child(anna, "NOTE")).toBeUndefined();
  });

  it("erkennt baumelnde Verweise", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;
    anna.children.push({ level: 1, tag: "FAMS", value: "@F99@", eol: "\r\n", children: [] });
    expect(validate(model)).toHaveLength(1);
    expect(validate(model)[0]).toContain("@F99@");
  });
});

describe("edit: Medien", () => {
  it("legt Medienobjekte an und round-trippt sie", () => {
    const model = setup();
    const anna = model.individuals.get("@I1@")!;

    addMediaObject(anna, { file: "medien/anna.jpg", form: "jpg", primary: true });
    addMediaObject(anna, { file: "medien/hochzeit.png", form: "png", title: "Hochzeit 1950" });

    const m2 = new GedcomModel(parseGedcom(serializeGedcom(model.file)));
    const media = mediaOf(m2.individuals.get("@I1@")!);
    expect(media.map((m) => m.url)).toEqual(["medien/anna.jpg", "medien/hochzeit.png"]);
    expect(media[1].title).toBe("Hochzeit 1950");
    expect(primaryPhotoOf(m2.individuals.get("@I1@")!)!.url).toBe("medien/anna.jpg");

    // Hauptfoto wechseln
    const zweites = childrenOf(anna, "OBJE")[1];
    setPrimaryMedia(anna, zweites);
    expect(mediaOf(anna).map((m) => m.primary)).toEqual([false, true]);
  });

  it("Verweise auf Medien-Datensätze (5.5.1, GEDCOM 7) werden aufgelöst", () => {
    const model = new GedcomModel(
      parseGedcom(
        [
          "0 HEAD", "0 @I1@ INDI", "1 OBJE @O1@", "1 OBJE @O2@", "2 _PRIM Y", "1 OBJE @FEHLT@",
          "0 @O1@ OBJE", "1 FILE medien/a@@b.jpg", "2 FORM jpg", "2 TITL Taufe",
          "0 @O2@ OBJE", "1 FILE medien/c.png", "2 FORM png", "1 TITL Hochzeit", "0 TRLR", "",
        ].join("\n"),
      ),
    );
    const indi = model.individuals.get("@I1@")!;
    expect(mediaOf(indi)).toEqual([]); // ohne Modell nur eingebettete
    const media = mediaOf(indi, model);
    expect(media.map((m) => [m.url, m.form, m.title, m.primary])).toEqual([
      ["medien/a@b.jpg", "jpg", "Taufe", false],
      ["medien/c.png", "png", "Hochzeit", true],
    ]);
    expect(media[0].node).toBe(childrenOf(indi, "OBJE")[0]);
    expect(primaryPhotoOf(indi, model)!.url).toBe("medien/c.png");
  });
});
