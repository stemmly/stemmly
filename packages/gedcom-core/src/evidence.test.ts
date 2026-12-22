import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, citationsOf, eventsOf, mediaOf, primaryPhotoOf, sortedMediaOf } from "./model";
import { linkMedia, becomesPortrait, tagPerson } from "./photo-tags";
import { mediaOverview } from "./media-overview";
import { isImageMedia, mediaMimeType } from "./media-file";
import { mediaPaths, privatize } from "./privacy";
import { excerptMediaPaths } from "./excerpt";
import { draftExchange, buildExchange } from "./exchange-create";
import { isAllowedMedia, packExchange, unpackExchange } from "./exchange-package";
import { child, childrenOf } from "./parser";
import { removeChild, validate } from "./edit";
import { matchPersons } from "./exchange-match";
import { applyImport, planImport, requiredMedia } from "./exchange-import";
import { mergeSources } from "./sources";
import { ensureUids } from "./uid";

// Taufe mit Kirchenbuchseite am Zitat; dieselbe Seite hängt zusätzlich an Karl.
const TEXT =
  "0 HEAD\n1 CHAR UTF-8\n" +
  "0 @I1@ INDI\n1 NAME Karl /Probe/\n1 SEX M\n1 OBJE\n2 FILE medien/kb-seite.jpg\n1 OBJE\n2 FILE medien/brief.pdf\n2 _PRIM Y\n1 OBJE\n2 FILE medien/karl.jpg\n" +
  "1 BIRT\n2 DATE 1850\n2 SOUR @S1@\n3 PAGE S. 4\n3 QUAY 3\n3 OBJE\n4 FILE medien\\kb-seite.jpg\n4 TITL Taufen 1850\n3 OBJE @O1@\n1 DEAT\n2 DATE 1910\n" +
  "0 @I2@ INDI\n1 NAME Ida /Probe/\n1 SEX F\n1 OBJE\n2 FILE medien/kb-seite.jpg\n1 DEAT\n2 DATE 1920\n" +
  "0 @I3@ INDI\n1 NAME Max /Probe/\n1 OBJE\n2 FILE medien/kb-seite.jpg\n2 _PRIM Y\n1 DEAT\n2 DATE 1930\n" +
  "0 @S1@ SOUR\n1 TITL Kirchenbuch\n" +
  "0 @O1@ OBJE\n1 FILE medien/abschrift.pdf\n2 FORM pdf\n2 TITL Abschrift\n" +
  "0 TRLR\n";

const model = () => new GedcomModel(parseGedcom(TEXT));
const birth = (m: GedcomModel) => eventsOf(m.individual("@I1@")!).find((e) => e.tag === "BIRT")!.node;

describe("Belege am Zitat", () => {
  it("liest eingebettete Belege und Verweise auf Medien-Datensätze", () => {
    const m = model();
    const [c] = citationsOf(m, birth(m));
    expect(c.media.map((x) => [x.url, x.title])).toEqual([
      ["medien\\kb-seite.jpg", "Taufen 1850"],
      ["medien/abschrift.pdf", "Abschrift"],
    ]);
  });

  it("ein Beleg wird nur ausdrücklich zum Porträt, ein PDF nie", () => {
    const m = model();
    expect(primaryPhotoOf(m.individual("@I1@")!, m)?.url).toBe("medien/karl.jpg");
    expect(primaryPhotoOf(m.individual("@I2@")!, m)).toBeUndefined();
    expect(primaryPhotoOf(m.individual("@I3@")!, m)?.url).toBe("medien/kb-seite.jpg");
  });

  it("trennt Fotos und Unterlagen", () => {
    const m = model();
    const s = sortedMediaOf(m.individual("@I1@")!, m);
    expect(s.photos.map((x) => x.url)).toEqual(["medien/karl.jpg"]);
    expect(s.documents.map((x) => x.url)).toEqual(["medien/kb-seite.jpg", "medien/brief.pdf"]);
  });

  it("verknüpft vorhandene Dateien ohne Doppel und bevorzugt den Medien-Datensatz", () => {
    const m = model();
    const [c] = citationsOf(m, birth(m));
    const before = serializeGedcom(m.file);
    linkMedia(m, c.node, "./medien/kb-seite.jpg");
    linkMedia(m, c.node, "medien/abschrift.pdf");
    expect(serializeGedcom(m.file)).toBe(before);

    linkMedia(m, m.sources.get("@S1@")!, "medien/abschrift.pdf");
    linkMedia(m, c.node, "medien/neu.pdf", { title: "Neu" });
    const text = serializeGedcom(m.file);
    expect(text).toContain("0 @S1@ SOUR\n1 TITL Kirchenbuch\n1 OBJE @O1@\n");
    expect(text).toContain("3 OBJE\n4 FORM pdf\n4 FILE medien/neu.pdf\n4 TITL Neu\n");
    expect(validate(m)).toEqual([]);
  });

  it("neue Dateien: Hauptfoto nur bei Bildern, die kein Beleg sind", () => {
    const m = model();
    const ida = m.individual("@I2@")!;
    expect(becomesPortrait(m, ida, "medien/ida.jpg")).toBe(true);
    expect(becomesPortrait(m, ida, "medien/ida.pdf")).toBe(false);
    expect(becomesPortrait(m, ida, "medien/kb-seite.jpg")).toBe(false);
    expect(becomesPortrait(m, m.individual("@I1@")!, "medien/noch-eins.jpg")).toBe(false);
    tagPerson(m, "medien/ida.jpg", "@I2@", undefined);
    expect(mediaOf(ida, m).find((x) => x.url === "medien/ida.jpg")?.primary).toBe(true);
  });

  it("kennzeichnet Belege in der Übersicht", () => {
    const item = mediaOverview(model()).find((i) => i.key === "medien/kb-seite.jpg")!;
    expect(item.uses.map((u) => [u.kind, u.event, !!u.evidence])).toEqual([
      ["person", undefined, false],
      ["event", "BIRT", true],
      ["person", undefined, false],
      ["person", undefined, false],
    ]);
    expect(isImageMedia("medien/x.pdf")).toBe(false);
    expect(mediaMimeType("a.PDF")).toBe("application/pdf");
  });
});

describe("Belege bei Weitergaben", () => {
  const PDF = new TextEncoder().encode("%PDF-1.4\n");
  const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const read = async (p: string) => (p.endsWith(".pdf") ? PDF : JPG);
  const ALL = { living: "keep" as const, includeMedia: true, includeNotes: true, includeSources: true };

  it("prüft PDF nach dem Inhalt", () => {
    expect(isAllowedMedia("a.pdf", PDF)).toBe(true);
    expect(isAllowedMedia("a.pdf", JPG)).toBe(false);
    expect(isAllowedMedia("a.jpg", PDF)).toBe(false);
  });

  it("Austauschpaket nimmt Belege und PDF mit; nur dann Formatversion 2", async () => {
    const m = model();
    const send = async (persons: string[]) => {
      const draft = draftExchange(m, { ...ALL, persons: new Set(persons) });
      return buildExchange(draft, { app: "T", sender: { name: "A", id: "1" }, living: "keep" }, read);
    };
    const karl = await send(["@I1@"]);
    expect(karl.skippedMedia).toEqual([]);
    expect(karl.pkg.manifest.media.map((x) => x.path)).toContain("medien/abschrift.pdf");
    expect(karl.pkg.manifest.version).toBe(2);
    expect((await unpackExchange(packExchange(karl.pkg))).media.size).toBe(karl.pkg.manifest.media.length);
    expect((await send(["@I2@"])).pkg.manifest.version).toBe(1);
  });

  it("Ausschnitt findet Belege; Belege Lebender fallen weg", () => {
    expect(excerptMediaPaths(TEXT)).toContain("medien/abschrift.pdf");
    const living = new GedcomModel(
      parseGedcom("0 HEAD\n0 @I1@ INDI\n1 NAME Mia /Probe/\n1 BIRT\n2 DATE 2015\n2 SOUR @S1@\n3 OBJE\n4 FILE medien/mia.pdf\n0 @S1@ SOUR\n1 TITL Urkunde\n0 TRLR\n"),
    );
    const r = privatize(living, { living: "anonymize", nowYear: 2026 });
    expect(r.living).toBe(1);
    expect([...mediaPaths(r.text)]).toEqual([]);
  });
});

describe("Belege gehen nicht verloren", () => {
  it("Austausch: ein neues Zitat bringt seinen Beleg mit", () => {
    const sender = model();
    ensureUids(sender);
    const local = new GedcomModel(parseGedcom(serializeGedcom(sender.file)));
    const b = birth(local);
    removeChild(b, child(b, "SOUR")!);
    const draft = draftExchange(sender, { living: "keep", includeMedia: true, includeNotes: true, includeSources: true, persons: new Set(["@I1@"]) });
    const incoming = new GedcomModel(parseGedcom(draft.gedcom));
    const media = draft.mediaPaths.map((path, i) => ({ path, file: `media/${i}`, sha256: "", size: 1 }));
    const matches = matchPersons(local, incoming);
    const plan = planImport(local, incoming, matches, { media, placeholders: [] });
    const needed = requiredMedia(plan);
    const evidenceFiles = media.filter((m) => m.path === "medien\\kb-seite.jpg" || m.path === "medien/abschrift.pdf").map((m) => m.file);
    expect(evidenceFiles).toHaveLength(2);
    expect(needed).toEqual(expect.arrayContaining(evidenceFiles));
    applyImport(local, incoming, matches, plan, { mediaPaths: Object.fromEntries(needed.map((f) => [f, `medien/neu-${f.slice(6)}.x`])) });
    const after = new GedcomModel(local.file);
    const [cit] = citationsOf(after, birth(after));
    expect(cit.media).toHaveLength(2);
    expect(cit.media.every((m) => m.url.startsWith("medien/neu-"))).toBe(true);
    expect(validate(after)).toEqual([]);
  });

  it("Zusammenführen doppelter Quellen behält ihre Dateien", () => {
    const m = new GedcomModel(
      parseGedcom("0 HEAD\n0 @S1@ SOUR\n1 TITL KB\n1 OBJE\n2 FILE medien/a.jpg\n0 @S2@ SOUR\n1 TITL KB\n1 OBJE\n2 FILE ./medien/a.jpg\n1 OBJE\n2 FILE medien/b.pdf\n0 TRLR\n"),
    );
    expect(mergeSources(m, "@S1@", "@S2@")).toBe(true);
    expect(mediaOf(m.sources.get("@S1@")!, m).map((x) => x.url)).toEqual(["medien/a.jpg", "medien/b.pdf"]);
    expect(childrenOf(m.sources.get("@S1@")!, "OBJE")).toHaveLength(2);
  });
});
