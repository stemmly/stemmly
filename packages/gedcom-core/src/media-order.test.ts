import { describe, expect, it } from "vitest";
import {
  applyMediaMoves, checkMediaPath, childrenOf, child, cleanMediaFolder, dateToken, defaultMediaRules, exampleMediaPath, fileToken, freeMediaPath, GedcomModel,
  formerMediaNames, lastMediaSort, matchPersons, MediaOrder, mediaPath, mediaTargetOf, neutralizeMedia, neutralMediaName, planImport, normalizeMediaRules, normalizeTreeSettings, parseGedcom, parseMediaLog, planMediaOrder, resolveMovedMedia,
  serializeGedcom, suggestMediaPath, type MediaRules,
} from "./index";

const FILES: string[] = [];
/** OBJE auf Ebene `level`; merkt sich die Datei als vorhanden. */
const obje = (level: number, file: string) => {
  FILES.push(file);
  return `${level} OBJE\n${level + 1} FILE ${file}\n`;
};

const build = (body: string) => new GedcomModel(parseGedcom(`0 HEAD\n1 GEDC\n2 VERS 5.5.1\n1 CHAR UTF-8\n${body}0 TRLR\n`));
const rules = (o: Partial<MediaRules> = {}): MediaRules => ({ ...defaultMediaRules("de"), template: "source", ...o });

const SOURCES =
  "0 @S1@ SOUR\n1 TITL Lindau, St. Johannes (kath.): Taufbücher 1800–1850\n" +
  "0 @S2@ SOUR\n1 TITL Standesamt Neuenhagen: Sterberegister 1900\n" +
  "0 @S3@ SOUR\n1 TITL Lindau, St. Johannes (kath.): Heiratsbücher\n" +
  "0 @S4@ SOUR\n1 TITL Adressbuch Gotha 1902\n";

const plan = (m: GedcomModel, r = rules(), files?: string[]) => {
  const list = files ?? [...m.file.records].flatMap((rec) => filesIn(rec));
  return new Map(planMediaOrder(m, r, { files: list }).map((x) => [x.url, x]));
};
const filesIn = (n: ReturnType<typeof childrenOf>[number]): string[] => n.children.flatMap((c) => (c.tag === "FILE" && c.value ? [c.value] : filesIn(c)));

describe("Namen und Pfade", () => {
  it("schreibt Umlaute um und lässt nur Zeichen, die überall gehen", () => {
    expect(fileToken("Großmütterchen, geb. Çelik", true)).toBe("Grossmuetterchen-geb-Celik");
    expect(fileToken("Müller-Łódź", true)).toBe("Mueller-Lodz");
    expect(fileToken("Mu\u0308ller", true)).toBe("Mueller");
    expect(fileToken("Müller ß", false)).toBe("Müller-ß");
    expect(fileToken("a/b\\c:d*?", true)).toBe("a-b-c-d");
  });
  it("Ordner: höchstens zwei Ebenen, keine reservierten Namen", () => {
    expect(cleanMediaFolder("/kirchenbuch/../Lindau St. Johannes/x", true)).toBe("kirchenbuch/Lindau-St-Johannes");
    expect(cleanMediaFolder("con/aux", true)).toBe("con-/aux-");
  });
  it("kürzt lange Namen und umgeht belegte, auch bei anderer Schreibweise", () => {
    expect(mediaPath("fotos", "x".repeat(300), "jpg").split("/").pop()).toHaveLength(120);
    expect(mediaPath("", "NUL", "jpg")).toBe("medien/NUL-.jpg");
    expect(freeMediaPath("medien/fotos/a.jpg", new Set(["medien/fotos/a.jpg", "medien/fotos/a_2.jpg"]))).toBe("medien/fotos/a_3.jpg");
    expect(freeMediaPath("medien/A.jpg", new Set(["medien/a.jpg"]))).toBe("medien/A_2.jpg");
    const long = mediaPath("", "y".repeat(300), "jpg");
    expect(freeMediaPath(long, new Set([long])).split("/").pop()!.length).toBeLessThanOrEqual(120);
  });
  it("prüft von Hand geänderte Ziele", () => {
    expect(checkMediaPath("medien/fotos/a.jpg", "x.JPG")).toBeNull();
    expect(checkMediaPath("medien/fotos/a.jpg", "x.jpeg")).toBeNull();
    expect(checkMediaPath("fotos/a.jpg", "x.jpg")).toBe("folder");
    expect(checkMediaPath("medien/a/b/c/d.jpg", "x.jpg")).toBe("depth");
    expect(checkMediaPath("medien/../a.jpg", "x.jpg")).toBe("chars");
    expect(checkMediaPath("medien/a?.jpg", "x.jpg")).toBe("chars");
    expect(checkMediaPath("medien/com1.jpg", "x.jpg")).toBe("reserved");
    expect(checkMediaPath("medien/a.pdf", "x.jpg")).toBe("extension");
    expect(checkMediaPath("medien//a.jpg", "x.jpg")).toBe("empty");
  });
  it("Datum so genau wie bekannt", () => {
    expect(["26 DEC 1883", "FEB 1763", "1927", "ABT 1940", "BEF 1900", "BET 1939 AND 1945", "BET 15 JUL 1851 AND 30 SEP 1851", "(unbekannt)", ""].map((d) => dateToken(d, "de"))).toEqual([
      "1883-12-26", "1763-02", "1927", "um1940", "vor1900", "1939bis1945", "1851", undefined, undefined,
    ]);
    expect(dateToken("@#DFRENCH R@ 1 VEND 12", "de")).toBe("1803-09-24");
  });
  it("liest beliebige Einstellungen", () => {
    expect(normalizeTreeSettings({}).media.template).toBe("off");
    const r = normalizeMediaRules({ template: "source", language: "de", pattern: ["date", "quatsch", "date"], folders: { photos: "Bilder/x" }, sources: { "@S1@": { folder: "../a/b/c", short: "Ä B" }, "@S2@": 5 } });
    expect(r).toMatchObject({ template: "source", pattern: ["date"], sources: { "@S1@": { folder: "a/b", short: "Ae-B" } } });
    expect(r.folders.photos).toBe("Bilder");
    // zwei Arten im selben Ordner ließen sich nicht mehr unterscheiden
    expect(normalizeMediaRules({ language: "de", folders: { photos: "x", maps: "X" } }).folders.photos).toBe("fotos");
  });
});

describe("Medien sortieren", () => {
  it("Taufe → Kind, Heirat → beide, Tod → Verstorbene; Ordner nach Quelle", () => {
    const m = build(
      "0 @I1@ INDI\n1 NAME Karl /Müller/\n1 BIRT\n2 DATE 25 DEC 1810\n1 CHR\n2 DATE 26 DEC 1810\n2 SOUR @S1@\n" + obje(3, "medien/scan1.jpg") + obje(1, "medien/scan1.jpg") +
        "1 DEAT\n2 DATE 3 MAR 1900\n2 SOUR @S2@\n" + obje(3, "medien/tod.pdf") + "1 FAMS @F1@\n" +
        "0 @I2@ INDI\n1 NAME Anna /Lohr\\/Loor/\n1 FAMS @F1@\n" +
        "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 MARR\n2 DATE 1835\n2 SOUR @S3@\n" + obje(3, "medien/heirat_Seite 2.jpg") +
        SOURCES,
    );
    const p = plan(m);
    expect(p.get("medien/scan1.jpg")).toMatchObject({ state: "move", target: "medien/kirchenbuch/lindau-st-johannes/1810-12-26_Mueller_Karl_Taufe_Lindau-St-Johannes.jpg" });
    expect(p.get("medien/tod.pdf")?.target).toBe("medien/standesamt/1900-03-03_Mueller_Karl_Tod_Standesamt-Neuenhagen.pdf");
    expect(p.get("medien/heirat_Seite 2.jpg")?.target).toMatch(/^medien\/kirchenbuch\/lindau-st-johannes\/1835_Mueller_Karl_und_Lohr\S*_Anna_Heirat_Lindau-St-Johannes_S2\.jpg$/);
    // andere Vorlagen
    expect(plan(m, rules({ template: "kind" })).get("medien/scan1.jpg")?.target).toMatch(/^medien\/kirchenbuch\/1810/);
    expect(plan(m, rules({ template: "flat" })).get("medien/scan1.jpg")?.target).toMatch(/^medien\/1810/);
    expect(plan(m, rules({ pattern: [] })).get("medien/scan1.jpg")?.target).toBe("medien/kirchenbuch/lindau-st-johannes/scan1.jpg");
    expect(exampleMediaPath(m, rules())).toBe("medien/kirchenbuch/lindau-st-johannes/1810-12-26_Mueller_Karl_Taufe_Lindau-St-Johannes.jpg");
  });

  it("nach dem Sortieren ist alles richtig abgelegt (auch nummerierte Dateien)", () => {
    const m = build(
      "0 @I1@ INDI\n1 NAME Karl /Müller/\n1 CHR\n2 DATE 26 DEC 1810\n2 SOUR @S1@\n" + obje(3, "medien/a.jpg") + obje(3, "medien/b.jpg") +
        "1 NOTE Geschichte: Titel\n2 CONT ![Bild](medien/a.jpg)\n" + SOURCES,
    );
    const rows = [...plan(m).values()];
    expect(rows.map((r) => r.target)).toEqual([expect.stringMatching(/Johannes\.jpg$/), expect.stringMatching(/Johannes_2\.jpg$/)]);
    applyMediaMoves(m, rows.map((r) => ({ from: r.url, to: r.target! })));
    expect(serializeGedcom(m.file)).not.toContain("medien/a.jpg");
    expect([...plan(new GedcomModel(parseGedcom(serializeGedcom(m.file)))).values()].map((r) => r.state)).toEqual(["ok", "ok"]);
  });

  it("rät nicht: mehrere Personen, Zwillinge, Widerspruch, eigener Ordner", () => {
    const twin = (x: number, name: string) => `0 @I${x}@ INDI\n1 NAME ${name} /Müller/\n1 CHR\n2 DATE 26 DEC 1810\n2 SOUR @S1@\n` + obje(3, "medien/zwillinge.jpg") + obje(1, "medien/gruppe.jpg");
    const m = build(
      twin(1, "Karl") + twin(2, "Anna") +
        "0 @I3@ INDI\n1 NAME Ida /Kern/\n1 CHR\n2 DATE 1 JAN 1820\n2 SOUR @S1@\n" + obje(3, "medien/kirchenbuch/lindau-st-johannes/1821-05-05_Schulz_Ida_Taufe.jpg") +
        obje(1, "medien/sekundaer/blatt.jpg") + obje(1, "medien/fotos/oJ_Kern_Ida_Portraet.jpg") + SOURCES,
    );
    const p = plan(m);
    expect(p.get("medien/zwillinge.jpg")).toMatchObject({ state: "unclear", reason: "several" });
    expect(p.get("medien/gruppe.jpg")).toMatchObject({ state: "unclear", reason: "several" });
    expect(p.get("medien/kirchenbuch/lindau-st-johannes/1821-05-05_Schulz_Ida_Taufe.jpg")).toMatchObject({ state: "unclear", reason: "contradiction" });
    expect(p.get("medien/sekundaer/blatt.jpg")).toMatchObject({ state: "unclear", reason: "ownFolder" });
    expect(p.get("medien/fotos/oJ_Kern_Ida_Portraet.jpg")?.state).toBe("ok");
  });

  it("Taufbuch auch bei der Heirat der Eltern: es bleibt die Taufe des Kindes", () => {
    const m = build(
      "0 @I1@ INDI\n1 NAME Karl /Müller/\n1 CHR\n2 DATE 1810\n2 SOUR @S1@\n" + obje(3, "medien/x.jpg") +
        "0 @I2@ INDI\n1 NAME Jan /Müller/\n1 FAMS @F1@\n0 @F1@ FAM\n1 HUSB @I2@\n1 MARR\n2 SOUR @S1@\n" + obje(3, "medien/x.jpg") + SOURCES,
    );
    expect(plan(m).get("medien/x.jpg")?.target).toMatch(/1810_Mueller_Karl_Taufe/);
  });

  it("ein Adressbuch bekommt nicht das Todesdatum", () => {
    const m = build("0 @I1@ INDI\n1 NAME Max /Kern/\n1 DEAT\n2 DATE 1 MAY 1910\n2 SOUR @S4@\n3 DATA\n4 DATE 1902\n" + obje(3, "medien/s.jpg") + SOURCES);
    expect(plan(m).get("medien/s.jpg")?.target).toBe("medien/dokumente/1902_Kern_Max_Dokument_Adressbuch-Gotha.jpg");
  });

  it("Ordner und Kurzname aus vorhandenen Dateien, hinterlegte Angaben gehen vor", () => {
    const tauf = (i: number, name: string) => `0 @I${i}@ INDI\n1 NAME ${name} /Voss/\n1 CHR\n2 DATE 180${i}\n2 SOUR @S1@\n` + obje(3, i < 4 ? `medien/kirchenbuch/lindau/180${i}_Voss_${name}_Taufe_Lindau-kath.jpg` : "medien/neu.jpg");
    const m = build(tauf(1, "Al") + tauf(2, "Bo") + tauf(3, "Cy") + tauf(4, "Di") + SOURCES);
    expect(new MediaOrder(m, rules()).source("@S1@")).toEqual({ folder: "kirchenbuch/lindau", short: "Lindau-kath", category: "church" });
    expect(plan(m).get("medien/neu.jpg")?.target).toBe("medien/kirchenbuch/lindau/1804_Voss_Di_Taufe_Lindau-kath.jpg");
    const own = rules({ sources: { "@S1@": { folder: "archiv/lindau", short: "L" } } });
    expect(plan(m, own).get("medien/neu.jpg")?.target).toBe("medien/archiv/lindau/1804_Voss_Di_Taufe_L.jpg");
  });

  it("fehlende, nicht verwendete und außerhalb liegende Dateien kommen nicht vor", () => {
    const m = build("0 @I1@ INDI\n1 NAME A /B/\n" + ["medien/fehlt.jpg", "bilder/a.jpg", "C:\\x\\b.jpg", "https://example.org/c.jpg", "medien/da.jpg"].map((f) => obje(1, f)).join(""));
    expect([...plan(m, rules(), ["medien/da.jpg", "medien/unbenutzt.jpg"]).keys()]).toEqual(["medien/da.jpg"]);
  });

  it("überschreibt keine vorhandene Datei, auch keine nicht verwendete", () => {
    const m = build("0 @I1@ INDI\n1 NAME Karl /Müller/\n" + obje(1, "medien/a.jpg"));
    expect(plan(m, rules(), ["medien/a.jpg", "medien/fotos/OJ_mueller_karl_foto.jpg"]).get("medien/a.jpg")?.target).toBe("medien/fotos/oJ_Mueller_Karl_Foto_2.jpg");
  });
});

describe("Vorschlag beim Hinzufügen", () => {
  it("nutzt Ereignis und Quelle und weicht belegten Namen aus", () => {
    const m = build("0 @I1@ INDI\n1 NAME Karl /Müller/\n1 CHR\n2 DATE 1810\n2 SOUR @S1@\n" + SOURCES);
    const r = rules();
    const order = new MediaOrder(m, r);
    const event = child(m.individual("@I1@")!, "CHR")!;
    const target = { record: "@I1@", event, citation: child(event, "SOUR"), source: "@S1@" };
    const first = suggestMediaPath(order, m, r, target, "/home/x/IMG 1.JPG");
    expect(first).toBe("medien/kirchenbuch/lindau-st-johannes/1810_Mueller_Karl_Taufe_Lindau-St-Johannes.jpg");
    expect(suggestMediaPath(order, m, r, target, "b.jpg", { occupied: new Set([first.toLowerCase()]) })).toMatch(/_2\.jpg$/);
    expect(suggestMediaPath(order, m, r, { record: "@I1@" }, "Oma.png")).toBe("medien/fotos/oJ_Mueller_Karl_Foto.png");
    expect(suggestMediaPath(order, m, r, { record: "@S1@" }, "Titel blatt.jpg")).toBe("medien/kirchenbuch/lindau-st-johannes/Titel-blatt.jpg");
  });
  it("findet zu einem Zitat Person, Ereignis und Quelle", () => {
    const m = build("0 @I1@ INDI\n1 NAME Karl /Müller/\n1 BIRT\n2 DATE 1810\n2 SOUR @S1@\n1 SOUR @S4@\n" + SOURCES);
    const p = m.individual("@I1@")!;
    const birth = child(p, "BIRT")!;
    const cit = child(birth, "SOUR")!;
    expect(mediaTargetOf(m, cit)).toEqual({ record: "@I1@", event: birth, citation: cit, source: "@S1@" });
    expect(mediaTargetOf(m, birth)).toEqual({ record: "@I1@", event: birth });
    expect(mediaTargetOf(m, child(p, "SOUR")!)).toMatchObject({ record: "@I1@", source: "@S4@" });
    expect(mediaTargetOf(m, p)).toEqual({ record: "@I1@" });
    expect(mediaTargetOf(m, parseGedcom("0 HEAD\n").records[0])).toBeUndefined();
  });
  it("Kirchenbuch: Konfession und Ort aus dem Titel, ein Ordner je Pfarrei", () => {
    const m = build(
      ["Taufen", "Trauungen", "Begräbnisse"].map((b, i) => `0 @S${i + 1}@ SOUR\n1 TITL Evangelisches Kirchenbuch Hungen, ${b} 1740–1875\n`).join("") +
        "0 @S4@ SOUR\n1 TITL Kath. Kirchenbuch Hungen, Taufen\n",
    );
    const order = new MediaOrder(m, rules());
    expect(["@S1@", "@S2@", "@S3@", "@S4@"].map((x) => order.suggestSource(x)?.folder)).toEqual([
      "kirchenbuch/hungen-ev", "kirchenbuch/hungen-ev", "kirchenbuch/hungen-ev", "kirchenbuch/hungen",
    ]);
  });
  it("englische Wörter bei englischer Regel", () => {
    const m = build("0 @I1@ INDI\n1 NAME Karl /Miller/\n1 DEAT\n2 DATE ABT 1910\n");
    const r: MediaRules = { ...defaultMediaRules("en"), template: "kind" };
    const event = child(m.individual("@I1@")!, "DEAT")!;
    expect(suggestMediaPath(new MediaOrder(m, r), m, r, { record: "@I1@", event }, "a.jpg")).toBe("medien/photos/about1910_Miller_Karl_Death.jpg");
  });
});

describe("Protokoll", () => {
  const log = parseMediaLog(
    '\ufeffzeitpunkt;aktion;alt;neu\r\n2026-12-01T10:00:00;sortiert;medien/a.jpg;medien/fotos/a.jpg\r\n2026-12-01T10:00:00;sortiert;"medien/b;""x"".jpg";medien/b.jpg\r\nkaputt\r\n' +
      "2026-12-02T10:00:00;sortiert;medien/fotos/a.jpg;medien/bilder/a.jpg\r\n2026-12-03T10:00:00;zurueck;medien/bilder/a.jpg;medien/fotos/a.jpg\r\n",
  );
  it("liest Sortierungen, folgt mehreren Umbenennungen", () => {
    expect(log.map((b) => [b.undo, b.moves.length])).toEqual([[false, 2], [false, 1], [true, 1]]);
    expect(lastMediaSort(log)?.time).toBe("2026-12-01T10:00:00");
    expect([...resolveMovedMedia(log, ["medien/a.jpg", 'medien/b;"x".jpg', "medien\\bilder\\a.jpg", "medien/z.jpg"])]).toEqual([
      ["medien/a.jpg", "medien/fotos/a.jpg"], ['medien/b;"x".jpg', "medien/b.jpg"], ["medien\\bilder\\a.jpg", "medien/fotos/a.jpg"],
    ]);
  });
});

describe("Weitergabe", () => {
  it("neutrale Namen, wo eine lebende Person vorkommt", () => {
    const m = build(
      "0 @I1@ INDI\n1 NAME Karl /Müller/\n" + obje(1, "medien/1810_Mueller_Karl.jpg") + obje(1, "medien/gruppe.jpg") + obje(1, "medien/2001_Kern_Ida-Maria_Taufe.jpg") +
        "1 NOTE Geschichte: T\n2 CONT ![x](medien/gruppe.jpg)\n0 @I2@ INDI\n1 NAME Ida /Kern/\n" + obje(1, "medien/gruppe.jpg"),
    );
    const n = neutralizeMedia(serializeGedcom(m.file), m, new Set(["@I2@"]));
    expect(n.gedcom).toContain("medien/1810_Mueller_Karl.jpg");
    expect(n.gedcom).not.toMatch(/gruppe\.jpg|Kern_Ida/);
    expect([...n.originals.values()].sort()).toEqual(["medien/2001_Kern_Ida-Maria_Taufe.jpg", "medien/gruppe.jpg"]);
    // gleiche Datei, gleicher Name: der Empfänger erkennt sie beim nächsten Mal wieder
    expect(neutralizeMedia(serializeGedcom(m.file), m, new Set(["@I2@"])).gedcom).toBe(n.gedcom);
    expect(neutralizeMedia(serializeGedcom(m.file), m, new Set()).gedcom).toBe(serializeGedcom(m.file));
  });
  it("Austausch: Fotos unter früherem oder neutralem Namen werden nicht erneut vorgeschlagen", () => {
    const uid = "1 _UID 8F1B18FC06D186F52F81F09D2EC74788\n";
    const tree = (file: string) => build(`0 @I1@ INDI\n1 NAME Karl /Müller/\n1 SEX M\n${uid}` + obje(1, file));
    const mine = tree("medien/fotos/oJ_Mueller_Karl_Foto.jpg");
    const former = formerMediaNames(parseMediaLog("zeitpunkt;aktion;alt;neu\r\n2026-12-01T10:00:00;sortiert;medien/opa.jpg;medien/fotos/oJ_Mueller_Karl_Foto.jpg\r\n"));
    const photos = (file: string, formerNames?: ReadonlyMap<string, string[]>) => {
      const theirs = tree(file);
      const media = [{ path: file, file: "media/0001-x.jpg", sha256: "0", size: 1 }];
      const plan = planImport(mine, theirs, matchPersons(mine, theirs, { placeholders: [] }), { media, placeholders: [] }, { formerNames });
      return plan.groups.flatMap((g) => g.items).filter((i) => i.mediaFiles.length > 0).length;
    };
    expect(photos("medien/opa.jpg")).toBe(1);
    expect(photos("medien/opa.jpg", former)).toBe(0);
    expect(photos(neutralMediaName("medien/opa.jpg"), former)).toBe(0);
    expect(photos(neutralMediaName("medien/fotos/oJ_Mueller_Karl_Foto.jpg"))).toBe(0);
    expect(photos("medien/oma.jpg", former)).toBe(1);
  });
});
