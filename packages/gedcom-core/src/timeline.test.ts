import { afterEach, describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { GedcomModel } from "./model";
import { parseGedcomDate } from "./dates";
import { setLocale } from "./i18n";
import { loadSample } from "./test-files";
import { HISTORY_EVENTS, type HistoryEvent } from "./history-events";
import { ageAt, timelineOf, timelineRoleLabels, type TimelineEventItem, type TimelineItem } from "./timeline";

const GED = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Karl /Muster/
1 SEX M
1 BIRT
2 DATE 10 MAY 1850
2 PLAC Hungen, Gießen, Hessen, Deutschland
1 OCCU Schmied
2 DATE ABT 1875
1 EMIG
2 DATE 1880
2 PLAC Bremen, Deutschland
1 RESI
2 DATE 1890
2 PLAC Lancaster, Pennsylvania, USA
1 DEAT
2 DATE 3 MAR 1910
2 PLAC Lancaster, Pennsylvania, USA
1 RELI evangelisch
1 FAMC @F1@
1 FAMS @F2@
0 @I2@ INDI
1 NAME Johann /Muster/
1 SEX M
1 BIRT
2 DATE 1820
1 DEAT
2 DATE 1870
1 FAMS @F1@
0 @I3@ INDI
1 NAME Anna /Schmidt/
1 SEX F
1 DEAT
2 DATE 1849
1 FAMS @F1@
0 @I4@ INDI
1 NAME Lina /Muster/
1 SEX F
1 BIRT
2 DATE 1848
1 DEAT
2 DATE BEF 1920
1 FAMC @F1@
0 @I5@ INDI
1 NAME Paul /Muster/
1 SEX M
1 BIRT
2 DATE 1855
1 FAMC @F1@
1 FAMS @F3@
0 @I6@ INDI
1 NAME Maria /Weber/
1 SEX F
1 DEAT
2 DATE 1930
1 FAMS @F2@
0 @I7@ INDI
1 NAME Emil /Muster/
1 SEX M
1 CHR
2 DATE 12 JUN 1878
1 FAMC @F2@
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I3@
1 CHIL @I4@
1 CHIL @I1@
1 CHIL @I5@
0 @F2@ FAM
1 HUSB @I1@
1 WIFE @I6@
1 CHIL @I7@
1 MARR
2 DATE 20 APR 1877
2 PLAC Hungen, Gießen, Hessen, Deutschland
0 @F3@ FAM
1 HUSB @I5@
1 MARR
2 DATE 1882
0 TRLR
`;

const model = () => new GedcomModel(parseGedcom(GED));
const events = (items: TimelineItem[]) => items.filter((i): i is TimelineEventItem => i.kind === "event");
const describeItem = (i: TimelineEventItem) => `${i.year} ${i.event.tag}${i.role ? ` ${i.role}` : ""}`;

afterEach(() => setLocale("de"));

describe("ageAt", () => {
  const age = (b: string, x: string) => ageAt(parseGedcomDate(b), parseGedcomDate(x));

  it("rechnet vollendete Jahre mit Tag und Monat", () => {
    expect(age("10 MAY 1850", "9 MAY 1880")).toEqual({ years: 29, approx: false });
    expect(age("10 MAY 1850", "10 MAY 1880")).toEqual({ years: 30, approx: false });
    expect(age("10 MAY 1850", "APR 1880")).toEqual({ years: 29, approx: false });
  });

  it("kennzeichnet ungenaue Ergebnisse", () => {
    expect(age("10 MAY 1850", "1880")).toEqual({ years: 30, approx: true });
    expect(age("ABT 1850", "3 MAR 1880")).toEqual({ years: 30, approx: true });
    expect(age("MAY 1850", "MAY 1880")).toEqual({ years: 30, approx: true });
    expect(age("1850", "1850")).toEqual({ years: 0, approx: false });
  });

  it("gibt vor der Geburt kein Alter", () => {
    expect(age("10 MAY 1850", "1849")).toBeUndefined();
    expect(age("10 MAY 1850", "1 MAY 1850")).toBeUndefined();
  });
});

describe("timelineOf", () => {
  it("ordnet eigene, Familien- und Angehörigen-Ereignisse chronologisch", () => {
    const m = model();
    const t = timelineOf(m, m.individual("@I1@")!, { now: 2026 });
    expect(events(t.items).map(describeItem)).toEqual([
      "1850 BIRT",
      "1855 BIRT brother",
      "1870 DEAT father",
      "1875 OCCU",
      "1877 MARR wife",
      "1878 CHR son",
      "1880 EMIG",
      "1882 MARR brother",
      "1890 RESI",
      "1910 DEAT",
    ]);
    expect(t.span).toEqual({ from: 1850, to: 1910 });
  });

  it("lässt Angehörige außerhalb der Lebenszeit weg", () => {
    const m = model();
    const t = timelineOf(m, m.individual("@I1@")!);
    const tags = events(t.items).map(describeItem);
    // Mutter starb vor der Geburt, Schwester vor ihr geboren, Ehefrau nach ihm gestorben
    expect(tags).not.toContain("1849 DEAT mother");
    expect(tags).not.toContain("1848 BIRT sister");
    expect(tags).not.toContain("1930 DEAT wife");
  });

  it("zeigt das Alter, bei ungenauen Daten als ungefähr", () => {
    const m = model();
    const t = events(timelineOf(m, m.individual("@I1@")!).items);
    expect(t.find((i) => i.event.tag === "MARR")?.age).toEqual({ years: 26, approx: false });
    expect(t.find((i) => i.event.tag === "OCCU")?.age).toEqual({ years: 25, approx: true });
    expect(t.find((i) => i.event.tag === "BIRT" && i.source === "own")?.age).toBeUndefined();
  });

  it("nennt den Partner bei Familienereignissen", () => {
    const m = model();
    const marr = events(timelineOf(m, m.individual("@I1@")!).items).find((i) => i.source === "family")!;
    expect(marr.person?.xref).toBe("@I6@");
    expect(marr.role).toBe("wife");
  });

  it("sammelt Ereignisse ohne Datum getrennt", () => {
    const m = model();
    const t = timelineOf(m, m.individual("@I1@")!);
    expect(t.undated.map((e) => e.tag)).toEqual(["RELI"]);
  });

  it("ohne Angehörige nur eigene und Familienereignisse", () => {
    const m = model();
    const t = timelineOf(m, m.individual("@I1@")!, { relatives: false });
    expect(events(t.items).every((i) => i.source !== "relative")).toBe(true);
  });

  it("begrenzt den Zeitraum ohne Tod auf 100 Jahre bzw. heute", () => {
    const m = model();
    expect(timelineOf(m, m.individual("@I5@")!, { now: 2026 }).span).toEqual({ from: 1855, to: 1955 });
    const living = new GedcomModel(parseGedcom("0 HEAD\n0 @I1@ INDI\n1 BIRT\n2 DATE 2000\n0 TRLR\n"));
    expect(timelineOf(living, living.individual("@I1@")!, { now: 2026 }).span).toEqual({ from: 2000, to: 2027 });
  });

  it("ohne Daten gibt es keinen Zeitraum und kein Weltgeschehen", () => {
    const m = new GedcomModel(parseGedcom("0 HEAD\n0 @I1@ INDI\n1 NAME X\n0 TRLR\n"));
    const t = timelineOf(m, m.individual("@I1@")!, { history: true });
    expect(t.items).toEqual([]);
    expect(t.span).toBeUndefined();
  });
});

describe("Weltgeschehen", () => {
  const h = (from: number, to: number | undefined, regions: string[], name: string): HistoryEvent => ({
    from,
    ...(to ? { to } : {}),
    regions,
    category: "politics",
    text: { de: name, en: `${name} (en)` },
  });
  const list = [
    h(1840, undefined, ["DE"], "vor der Geburt"),
    h(1848, 1852, ["DE"], "Zeitraum über die Geburt"),
    h(1861, 1865, ["US"], "US vor der Auswanderung"),
    h(1866, undefined, ["DE"], "DE vor der Auswanderung"),
    h(1885, undefined, ["DE"], "DE nach der Auswanderung"),
    h(1892, undefined, ["US"], "US nach der Auswanderung"),
    h(1900, undefined, ["EU"], "Europa nach der Auswanderung"),
    h(1905, undefined, ["*"], "überall"),
    h(1914, 1918, ["*"], "nach dem Tod"),
  ];
  const names = (locale: "de" | "en" = "de") => {
    const m = model();
    return timelineOf(m, m.individual("@I1@")!, { history: true, historyEvents: list, locale })
      .items.filter((i) => i.kind === "history")
      .map((i) => (i.kind === "history" ? i.text : ""));
  };

  it("wählt nach Lebenszeit und Aufenthaltsland", () => {
    expect(names()).toEqual([
      "Zeitraum über die Geburt",
      "DE vor der Auswanderung",
      "US nach der Auswanderung",
      "überall",
    ]);
  });

  it("übersetzt die Texte", () => {
    expect(names("en")[0]).toBe("Zeitraum über die Geburt (en)");
  });

  it("nimmt ohne Länderangaben die häufigsten Länder des Baums", () => {
    const ged = GED.replace(/2 PLAC .*\n/g, "") + "";
    const m = new GedcomModel(parseGedcom(ged));
    const items = timelineOf(m, m.individual("@I1@")!, { history: true, historyEvents: list, locale: "de" }).items;
    expect(items.filter((i) => i.kind === "history").map((i) => (i.kind === "history" ? i.text : ""))).toContain("DE nach der Auswanderung");
  });

  it("Musterfamilie: Auswanderer sieht deutsche Ereignisse vor und amerikanische nach 1868", () => {
    const { model: sample } = loadSample();
    const weber = sample.individual("@I500192@")!;
    const t = timelineOf(sample, weber, { history: true, locale: "de" });
    const texts = t.items.filter((i) => i.kind === "history").map((i) => (i.kind === "history" ? i.text : ""));
    expect(texts).toContain("Revolution von 1848/49, Frankfurter Nationalversammlung");
    expect(texts).toContain("Einwandererstation Ellis Island öffnet");
    expect(texts).not.toContain("Amerikanischer Bürgerkrieg");
    expect(texts).not.toContain("Gründung des Deutschen Kaiserreichs");
  });

  it("jeder Eintrag der Liste ist vollständig und zweisprachig", () => {
    for (const ev of HISTORY_EVENTS) {
      expect(ev.text.de.length, ev.text.de).toBeGreaterThan(3);
      expect(ev.text.en.length, ev.text.de).toBeGreaterThan(3);
      expect(ev.regions.length, ev.text.de).toBeGreaterThan(0);
      if (ev.to !== undefined) expect(ev.to, ev.text.de).toBeGreaterThan(ev.from);
      // passt ungekürzt in eine Zeile der Zeitleiste
      expect(ev.text.de.length, ev.text.de).toBeLessThanOrEqual(72);
      expect(ev.text.en.length, ev.text.en).toBeLessThanOrEqual(72);
    }
    const sorted = [...HISTORY_EVENTS].sort((a, b) => a.from - b.from);
    expect(HISTORY_EVENTS.map((e) => e.from)).toEqual(sorted.map((e) => e.from));
  });
});

describe("timelineRoleLabels", () => {
  it("hat Deutsch und Englisch", () => {
    expect(timelineRoleLabels().daughter).toBe("Tochter");
    setLocale("en");
    expect(timelineRoleLabels().daughter).toBe("Daughter");
  });
});
