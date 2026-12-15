import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";
import { orderedSearchTargets, personSearchQuery, SEARCH_TARGETS, searchPlaceName, type PersonSearchQuery } from "./web-search";

function load(lines: string[]): GedcomModel {
  return new GedcomModel(parseGedcom(["0 HEAD", ...lines, "0 TRLR", ""].join("\n")));
}

const model = load([
  "0 @I1@ INDI", "1 NAME Karl Friedrich /Müller/", "2 _RUFNAME Friedrich", "1 SEX M",
  "1 BIRT", "2 DATE 3 APR 1880", "2 PLAC Lauterbach (Hessen), Vogelsbergkreis, Hessen, Deutschland",
  "1 DEAT", "2 DATE ABT 1944", "2 PLAC Gießen, Hessen", "1 FAMS @F1@",
  "0 @I2@ INDI", "1 NAME ? /N.N./", "1 FAMS @F1@",
  "0 @I3@ INDI", "1 NAME Anna /Łukasiewicz/", "1 CHR", "2 DATE BEF 1750",
  "0 @F1@ FAM", "1 HUSB @I1@", "1 WIFE @I2@", "1 MARR", "2 PLAC Alsfeld, Hessen",
]);
const q1 = personSearchQuery(model, model.individual("@I1@")!);
const url = (id: string, q: PersonSearchQuery) => SEARCH_TARGETS.find((t) => t.id === id)!.url(q);

describe("Suchangaben einer Person", () => {
  it("Namen, Jahre und Orte", () => {
    expect(q1).toMatchObject({
      given: "Karl Friedrich",
      firstGiven: "Friedrich",
      surname: "Müller",
      birth: { year: 1880, from: 1880, to: 1880 },
      death: { year: 1944, from: 1942, to: 1946 },
      birthPlace: "Lauterbach (Hessen), Vogelsbergkreis, Hessen, Deutschland",
      deathPlace: "Gießen, Hessen",
      place: "Lauterbach (Hessen), Vogelsbergkreis, Hessen, Deutschland",
    });
  });

  it("Platzhalter für unbekannte Namen zählen nicht; Heiratsort als Ort", () => {
    const q = personSearchQuery(model, model.individual("@I2@")!);
    expect(q.given).toBeUndefined();
    expect(q.surname).toBeUndefined();
    expect(q.place).toBe("Alsfeld, Hessen");
    // Ohne Nachnamen keine Personensuche, Ortssuche geht
    expect(SEARCH_TARGETS.filter((t) => t.kind === "person").every((t) => t.url(q) === undefined)).toBe(true);
    expect(url("gov", q)).toBe("https://gov.genealogy.net/search/name?name=Alsfeld");
  });

  it("offene Spannen (vor 1750) ergeben kein Jahr", () => {
    const q = personSearchQuery(model, model.individual("@I3@")!);
    expect(q.birth).toBeUndefined();
    expect(q.firstGiven).toBe("Anna");
  });

  it("Ortsname ohne Klammerzusatz und übergeordnete Teile", () => {
    expect(searchPlaceName("Lauterbach (Hessen), Vogelsbergkreis")).toBe("Lauterbach");
    expect(searchPlaceName("Bad Homburg v. d. Höhe")).toBe("Bad Homburg v. d. Höhe");
    expect(searchPlaceName(", ")).toBeUndefined();
  });
});

describe("Suchadressen", () => {
  it("FamilySearch mit Jahresspannen und vollem Ort", () => {
    expect(url("familysearch", q1)).toBe(
      "https://www.familysearch.org/search/record/results?q.givenName=Karl%20Friedrich&q.surname=M%C3%BCller" +
        "&q.birthLikeDate.from=1880&q.birthLikeDate.to=1880" +
        "&q.birthLikePlace=Lauterbach%20(Hessen)%2C%20Vogelsbergkreis%2C%20Hessen%2C%20Deutschland" +
        "&q.deathLikeDate.from=1942&q.deathLikeDate.to=1946&q.deathLikePlace=Gie%C3%9Fen%2C%20Hessen",
    );
  });

  it("Ancestry: Vorname_Nachname, Jahr_Ort mit Bindestrichen", () => {
    const u = new URL(url("ancestry", q1)!);
    expect(u.searchParams.get("name")).toBe("Karl Friedrich_Müller");
    expect(u.searchParams.get("birth")).toBe("1880_Lauterbach (Hessen)-Vogelsbergkreis-Hessen-Deutschland");
    expect(u.searchParams.get("death")).toBe("1944_Gießen-Hessen");
  });

  it("Find a Grave: genaues Jahr bzw. ± Spielraum", () => {
    expect(url("findagrave", q1)).toBe(
      "https://www.findagrave.com/memorial/search?firstname=Friedrich&lastname=M%C3%BCller" +
        "&birthyear=1880&birthyearfilter=exact&deathyear=1944&deathyearfilter=3",
    );
  });

  it("GEDBAS und Online-OFB mit bereinigtem Ortsnamen", () => {
    expect(url("gedbas", q1)).toBe(
      "https://gedbas.genealogy.net/search/simple?lastname=M%C3%BCller&firstname=Friedrich&placename=Lauterbach",
    );
    expect(url("ofb", q1)).toBe("https://meta.genealogy.net/search?lastname=M%C3%BCller&placename=Lauterbach&partner3=on");
  });

  it("Grabsteine in Latin-1; Zeichen außerhalb von Latin-1 → kein Link", () => {
    expect(url("grabsteine", q1)).toBe("https://grabsteine.genealogy.net/indilist.php?nachname=M%FCller&vorname=Friedrich&lang=de");
    expect(url("grabsteine", { surname: "Łukasiewicz" })).toBeUndefined();
  });

  it("Verlustlisten: alle Felder vorhanden, nur für mögliche Kriegsteilnehmer", () => {
    expect(url("verlustlisten", q1)).toBe(
      "https://des.genealogy.net/eingabe-verlustlisten/search?lastname=M%C3%BCller&firstname=Friedrich&value01=Lauterbach&search=Suchen",
    );
    expect(url("verlustlisten", { surname: "Müller" })).toBe(
      "https://des.genealogy.net/eingabe-verlustlisten/search?lastname=M%C3%BCller&firstname=&value01=&search=Suchen",
    );
    expect(url("verlustlisten", { surname: "Müller", birth: { year: 1790, from: 1790, to: 1790 } })).toBeUndefined();
    expect(url("verlustlisten", { surname: "Müller", death: { year: 1900, from: 1900, to: 1900 } })).toBeUndefined();
  });

  it("Kirchenbuch- und Ortssuchen", () => {
    expect(url("matricula", q1)).toBe("https://data.matricula-online.eu/de/suchen/?place=Lauterbach&date_filter=on&date_range=1880%2C1880");
    expect(url("archion", q1)).toBe("https://www.archion.de/de/suche?location_name=Lauterbach&from=1880&to=1880");
    expect(url("gov", q1)).toBe("https://gov.genealogy.net/search/name?name=Lauterbach");
    expect(url("archion", {})).toBeUndefined();
  });

  it("jede Adresse geht an den angegebenen Rechner", () => {
    for (const t of SEARCH_TARGETS) expect(new URL(t.url(q1)!).host).toBe(t.host);
  });
});

describe("Reihenfolge im Menü", () => {
  it("Deutsch: deutsche Personensuchen zuerst, Ortssuchen am Ende", () => {
    const ids = orderedSearchTargets("de").map((t) => t.id);
    expect(ids.slice(0, 4)).toEqual(["gedbas", "ofb", "grabsteine", "verlustlisten"]);
    expect(ids.slice(-3)).toEqual(["matricula", "archion", "gov"]);
  });

  it("Englisch: weltweite zuerst; ausgeblendete fehlen", () => {
    const ids = orderedSearchTargets("en", ["ancestry"]).map((t) => t.id);
    expect(ids[0]).toBe("familysearch");
    expect(ids).not.toContain("ancestry");
    expect(new Set(SEARCH_TARGETS.map((t) => t.id)).size).toBe(SEARCH_TARGETS.length);
  });
});
