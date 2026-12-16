import { describe, expect, it } from "vitest";
import { zipSync } from "fflate";
import { child, childrenOf, childValue, parseGedcom, type GedcomNode } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, nameOf } from "./model";
import { deleteIndividual, removeChild, validate } from "./edit";
import { checkIntegrity } from "./integrity";
import { addTask } from "./tasks";
import { createStarterTree } from "./starter";
import { loadSample } from "./test-files";
import { ensureUids, newUid, normalizeUid, uidOf, uidsOf } from "./uid";
import {
  EXCHANGE_LIMITS,
  ExchangeError,
  isAllowedMedia,
  isSafeMediaEntry,
  mediaEntryName,
  packExchange,
  parseManifest,
  sha256Hex,
  unpackExchange,
  type ExchangeManifest,
} from "./exchange-package";
import { branchOf, buildExchange, draftExchange, exchangeFileName, personsChangedSince, withCloseRelatives } from "./exchange-create";
import { matchPersons, resolveMatch, type PersonMatch } from "./exchange-match";
import { applyImport, planImport, requiredMedia, type Decision, type ImportPlan, type ProposalItem } from "./exchange-import";
import { tagPerson } from "./photo-tags";
import { primaryPhotoOf } from "./model";

const JONAS = "@I500001@";
const THOMAS = "@I500002@";
const KARL = "@I500004@";
const NOW = new Date(2026, 11, 13, 10, 0, 0);

/** Zählende „Zufalls“-Bytes: gleiche Kennungen in jedem Lauf. */
function counter(): (n: number) => Uint8Array {
  let i = 0;
  return (n) => {
    i += 1;
    return Uint8Array.from({ length: n }, (_, k) => (i * 31 + k * 7) % 256);
  };
}

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const copy = (m: GedcomModel) => new GedcomModel(parseGedcom(serializeGedcom(m.file)));
const person = (m: GedcomModel, name: string) => [...m.individuals.values()].find((p) => nameOf(p).full === name)!;
const names = (list: GedcomNode[]) => list.map((p) => nameOf(p).full).sort();

function sample(): GedcomModel {
  const { model } = loadSample();
  ensureUids(model, counter());
  return model;
}

const ALL = { persons: null, living: "keep", includeNotes: true, includeSources: true, includeMedia: true, nowYear: 2026 } as const;
const ENVELOPE = { sender: { name: "Anna Wegener", id: "TREE1" }, app: "Stemmly Test", living: "keep", now: NOW, random: counter() } as const;

async function receive(local: GedcomModel, gedcom: string, manifest: Pick<ExchangeManifest, "media" | "placeholders"> = { media: [], placeholders: [] }) {
  const incoming = new GedcomModel(parseGedcom(gedcom));
  const matches = matchPersons(local, incoming, { placeholders: manifest.placeholders });
  const plan = planImport(local, incoming, matches, manifest);
  return { incoming, matches, plan };
}

const itemsOf = (plan: ImportPlan, title: string) => plan.groups.find((g) => g.title === title)?.items ?? [];
const find = (plan: ImportPlan, title: string, tag: string): ProposalItem => itemsOf(plan, title).find((i) => i.tag === tag)!;

describe("Kennungen", () => {
  it("ergänzt fehlende Kennungen und lässt vorhandene stehen", () => {
    const { model } = loadSample();
    const before = uidOf(model.individual(JONAS)!);
    const changed = ensureUids(model, counter());
    expect(uidOf(model.individual(JONAS)!)).toBe(before);
    expect(before).toBe("8F1B18FC06D186F52F81F09D2EC74788");
    // Personen und Familien hatten schon eine, Quellen und Archive nicht
    expect(changed.length).toBe(model.file.records.filter((r) => ["SOUR", "REPO", "OBJE", "NOTE"].includes(r.tag) && r.xref).length);
    expect(model.file.records.filter((r) => r.xref && ["INDI", "FAM", "SOUR", "REPO"].includes(r.tag)).every((r) => uidOf(r))).toBe(true);
    expect(ensureUids(model, counter())).toEqual([]);
    expect(validate(model)).toEqual([]);
  });

  it("vergleicht unabhängig von Schreibweise und erzeugt 32 Hex-Zeichen", () => {
    expect(normalizeUid("8f1b18fc-06d1-86f5-2f81-f09d2ec74788")).toBe("8F1B18FC06D186F52F81F09D2EC74788");
    expect(newUid()).toMatch(/^[0-9A-F]{32}$/);
    expect(newUid()).not.toBe(newUid());
  });
});

describe("Paket packen und öffnen", () => {
  const manifest = (media: ExchangeManifest["media"] = []): ExchangeManifest => ({
    format: "stemmly-exchange",
    version: 1,
    id: "PKG1",
    created: NOW.toISOString(),
    app: "Stemmly Test",
    sender: { name: "Anna Wegener", id: "TREE1" },
    message: "Schau mal, was ich gefunden habe.",
    tree: { persons: 1, families: 0 },
    living: "keep",
    placeholders: [],
    media,
  });
  const GED = "0 HEAD\r\n1 CHAR UTF-8\r\n0 @I1@ INDI\r\n1 NAME Käthe /Müller/\r\n0 TRLR\r\n";
  const zip = (files: Record<string, Uint8Array | string>) =>
    zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? new TextEncoder().encode(v) : v])));
  const code = async (bytes: Uint8Array, limits = EXCHANGE_LIMITS) => {
    try {
      await unpackExchange(bytes, limits);
      return "ok";
    } catch (e) {
      return e instanceof ExchangeError ? e.code : `anderer Fehler: ${String(e)}`;
    }
  };

  it("Round-Trip mit Medien und Umlauten", async () => {
    const entry = { path: "medien/käthe.png", file: mediaEntryName(0, "medien/käthe.png"), sha256: await sha256Hex(PNG), size: PNG.length };
    expect(entry.file).toBe("media/0001-käthe.png");
    const bytes = packExchange({ manifest: manifest([entry]), gedcom: GED, media: new Map([[entry.file, PNG]]) });
    const pkg = await unpackExchange(bytes);
    expect(pkg.manifest).toEqual(manifest([entry]));
    expect(pkg.gedcom).toBe(GED);
    expect([...pkg.media.get(entry.file)!]).toEqual([...PNG]);
  });

  it("lehnt ab, was kein Paket ist", async () => {
    expect(await code(new TextEncoder().encode("0 HEAD\n0 TRLR\n"))).toBe("notZip");
    expect(await code(zip({ "tree.ged": GED }))).toBe("manifestMissing");
    expect(await code(zip({ "manifest.json": "{", "tree.ged": GED }))).toBe("manifestInvalid");
    expect(await code(zip({ "manifest.json": JSON.stringify({ ...manifest(), format: "etwas-anderes" }), "tree.ged": GED }))).toBe("unknownFormat");
    expect(await code(zip({ "manifest.json": JSON.stringify({ ...manifest(), version: 2 }), "tree.ged": GED }))).toBe("newerVersion");
    expect(await code(zip({ "manifest.json": JSON.stringify(manifest()) }))).toBe("treeMissing");
    expect(await code(zip({ "manifest.json": JSON.stringify(manifest()), "tree.ged": Uint8Array.from([0x30, 0x20, 0xff, 0xfe]) }))).toBe("treeNotUtf8");
  });

  it("prüft Pfade, Dateitypen und Prüfsummen der Medien", async () => {
    const sha = await sha256Hex(PNG);
    const withMedia = (file: string, data: Uint8Array, sha256 = sha) =>
      zip({ "manifest.json": JSON.stringify(manifest([{ path: "a.png", file, sha256, size: data.length }])), "tree.ged": GED, [file]: data });
    expect(await code(withMedia("media/../../boese.png", PNG))).toBe("mediaPath");
    expect(await code(withMedia("media/unter/ordner.png", PNG))).toBe("mediaPath");
    expect(await code(withMedia("/etc/passwd", PNG))).toBe("mediaPath");
    expect(await code(withMedia("media/skript.svg", PNG))).toBe("mediaPath");
    expect(await code(withMedia("media/programm.exe", PNG))).toBe("mediaPath");
    // Endung passt nicht zum Inhalt
    expect(await code(withMedia("media/foto.jpg", PNG))).toBe("mediaType");
    expect(await code(withMedia("media/foto.png", new TextEncoder().encode("<script>alert(1)</script>")))).toBe("mediaType");
    expect(await code(withMedia("media/foto.png", PNG, "0".repeat(64)))).toBe("mediaChecksum");
    expect(await code(zip({ "manifest.json": JSON.stringify(manifest([{ path: "a.png", file: "media/fehlt.png", sha256: sha, size: 1 }])), "tree.ged": GED }))).toBe(
      "mediaMissing",
    );
    expect(await code(withMedia("media/foto.png", PNG))).toBe("ok");
  });

  it("hält die Größengrenzen ein, bevor ausgepackt wird", async () => {
    const big = zip({ "manifest.json": JSON.stringify(manifest()), "tree.ged": `${GED}${"1 NOTE x\r\n".repeat(5000)}` });
    expect(await code(big, { ...EXCHANGE_LIMITS, maxGedcomBytes: 1000 })).toBe("tooLarge");
    expect(await code(big, { ...EXCHANGE_LIMITS, maxTotalBytes: 1000 })).toBe("tooLarge");
    expect(await code(big, { ...EXCHANGE_LIMITS, maxPackageBytes: 10 })).toBe("tooLarge");
    const many = zip({ "manifest.json": JSON.stringify(manifest()), "tree.ged": GED, a: "1", b: "2", c: "3" });
    expect(await code(many, { ...EXCHANGE_LIMITS, maxEntries: 3 })).toBe("tooManyEntries");
    // Einträge, die das Manifest nicht nennt, werden nicht ausgepackt
    const pkg = await unpackExchange(many);
    expect(pkg.media.size).toBe(0);
  });

  it("liest ein Manifest aus fremder Hand vorsichtig", () => {
    const m = parseManifest(
      JSON.stringify({ ...manifest(), sender: { name: `  ${"x".repeat(500)}`, id: 5 }, message: "a\u0000b", extra: { tief: true }, placeholders: ["A", 7] }),
    );
    expect(m.sender.name).toHaveLength(118);
    expect(m.sender.id).toBe("");
    expect(m.message).toBe("ab");
    expect(m.placeholders).toEqual(["A"]);
    expect("extra" in m).toBe(false);
  });

  it("Hilfen für Medien und Dateinamen", () => {
    expect(isSafeMediaEntry("media/0001-foto.jpg")).toBe(true);
    expect(isSafeMediaEntry("media/.versteckt.jpg")).toBe(false);
    expect(isSafeMediaEntry("media\\foto.jpg")).toBe(false);
    expect(isAllowedMedia("a.JPG", JPG)).toBe(true);
    expect(isAllowedMedia("a.png", JPG)).toBe(false);
    expect(mediaEntryName(11, "C:\\Bilder\\..\\Oma: 1950?.JPG")).toBe("media/0012-Oma- 1950.jpg");
    expect(exchangeFileName('Anna "Änni" Wegener/Diehl', NOW)).toBe("Stemmly Anna Änni Wegener Diehl 2026-12-13.stemmly");
  });
});

describe("Paket erstellen", () => {
  it("Auswahl: Zweig, nahe Verwandte, Geändertes", () => {
    const model = sample();
    const up = branchOf(model, JONAS, { ancestors: 2, descendants: 0 });
    expect(names([...up].map((x) => model.individual(x)!))).toEqual(
      ["Elisabeth Diehl", "Heinrich Seibert", "Jonas Wegener", "Karl Wegener", "Margarete Jung", "Petra Seibert", "Thomas Wegener"].sort(),
    );
    const down = branchOf(model, JONAS, { ancestors: 0, descendants: 1 });
    expect(names([...down].map((x) => model.individual(x)!))).toEqual(["Ben Wegener", "Jonas Wegener", "Mia Wegener"]);
    const close = withCloseRelatives(model, [JONAS]);
    expect(names([...close].map((x) => model.individual(x)!))).toEqual(
      ["Ben Wegener", "Jonas Wegener", "Mia Wegener", "Petra Seibert", "Sarah Hofmann", "Thomas Wegener"].sort(),
    );
    expect(personsChangedSince(model, new Date(2025, 8, 1)).has(JONAS)).toBe(true);
    expect(personsChangedSince(model, new Date(2026, 0, 1)).has(JONAS)).toBe(false);
  });

  it("schickt nur die Auswahl, ohne Kopf der eigenen Datei und ohne Aufgaben", () => {
    const model = sample();
    addTask(model.individual(KARL)!, "Taufbuch 1925 prüfen");
    const draft = draftExchange(model, { ...ALL, persons: branchOf(model, JONAS, { ancestors: 2, descendants: 0 }) });
    expect(draft.persons).toBe(7);
    expect(draft.families).toBe(3);
    expect(draft.gedcom.startsWith("0 HEAD\r\n1 GEDC\r\n2 VERS 5.5.1")).toBe(true);
    expect(draft.gedcom).not.toMatch(/SUBM|Musterfamilie|Taufbuch 1925 prüfen/);
    expect(draft.gedcom).toContain("1 _UID 8F1B18FC-06D1-86F5-2F81-F09D2EC74788");
    expect(draft.mediaPaths).toContain("medien/musterfamilie/wegener-jonas-1984.png");
    const out = new GedcomModel(parseGedcom(draft.gedcom));
    expect(validate(out)).toEqual([]);
    expect(checkIntegrity(out).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("lebende Personen als Platzhalter behalten Kennung und Verknüpfungen", () => {
    const model = sample();
    const draft = draftExchange(model, { ...ALL, living: "anonymize", persons: branchOf(model, JONAS, { ancestors: 2, descendants: 0 }) });
    const out = new GedcomModel(parseGedcom(draft.gedcom));
    const jonas = out.individual(JONAS)!;
    expect(nameOf(jonas).full).toBe("Lebende Person Wegener");
    expect(child(jonas, "BIRT")).toBeUndefined();
    expect(uidOf(jonas)).toBe("8F1B18FC06D186F52F81F09D2EC74788");
    expect(draft.placeholders).toContain("8F1B18FC06D186F52F81F09D2EC74788");
    expect(draft.living).toBe(3); // Jonas, Thomas, Petra
    expect(draft.placeholders).toHaveLength(3);
    expect(nameOf(out.individual(KARL)!).full).toBe("Karl Wegener");
    // „weglassen“: nur die Verstorbenen
    expect(draftExchange(model, { ...ALL, living: "remove", persons: branchOf(model, JONAS, { ancestors: 2, descendants: 0 }) }).persons).toBe(4);
  });

  it("ohne Fotos, Notizen, Quellen", () => {
    const model = sample();
    const draft = draftExchange(model, { ...ALL, includeMedia: false, includeNotes: false, includeSources: false, persons: new Set([JONAS, KARL]) });
    expect(draft.mediaPaths).toEqual([]);
    expect(draft.gedcom).not.toMatch(/OBJE|1 NOTE|SOUR @/);
  });

  it("baut das Paket mit Prüfsummen und meldet fehlende Medien", async () => {
    const model = sample();
    const draft = draftExchange(model, { ...ALL, persons: new Set([JONAS, THOMAS]) });
    expect(draft.mediaPaths).toHaveLength(2);
    const { pkg, skippedMedia } = await buildExchange(draft, { ...ENVELOPE, message: " Hallo " }, async (path) => (path.includes("jonas") ? PNG : null));
    expect(skippedMedia).toEqual(["medien/musterfamilie/wegener-thomas-1955.png"]);
    expect(pkg.manifest.media).toEqual([
      { path: "medien/musterfamilie/wegener-jonas-1984.png", file: "media/0001-wegener-jonas-1984.png", sha256: await sha256Hex(PNG), size: PNG.length },
    ]);
    expect(pkg.manifest).toMatchObject({ sender: { name: "Anna Wegener", id: "TREE1" }, message: "Hallo", tree: { persons: 2, families: 1 }, created: NOW.toISOString() });
    const again = await unpackExchange(packExchange(pkg));
    expect(again.gedcom).toBe(draft.gedcom);
    // kein Bild (Text mit Endung .png) wird nicht mitgeschickt
    const fake = await buildExchange(draft, ENVELOPE, async () => new TextEncoder().encode("kein Bild"));
    expect(fake.pkg.manifest.media).toEqual([]);
    expect(fake.skippedMedia).toHaveLength(2);
  });
});

describe("Zuordnung", () => {
  it("über die Kennung, auch wenn der Name geändert wurde", () => {
    const sender = sample();
    const local = copy(sender);
    const karl = local.individual(KARL)!;
    child(karl, "NAME")!.value = "Carl /Wegner/";
    const { matches } = { matches: matchPersons(local, new GedcomModel(parseGedcom(draftExchange(sender, { ...ALL, persons: new Set([KARL, JONAS]) }).gedcom))) };
    expect(matches).toEqual([
      { incoming: JONAS, local: JONAS, kind: "uid", candidates: [] },
      { incoming: KARL, local: KARL, kind: "uid", candidates: [] },
    ]);
  });

  it("ohne Kennungen: sicher bei Name und Datum, Nachfrage bei Unsicherheit, sonst neu", () => {
    const sender = sample();
    const local = new GedcomModel(
      parseGedcom(
        createStarterTree(
          {
            self: { given: "Jonas", surname: "Wegener", sex: "M", birthDate: "2 APR 1984" },
            father: { given: "Thomas", surname: "Wegener", birthDate: "1955" },
            mother: { given: "Petra", surname: "Seibert" },
            paternalGrandfather: { given: "Karl", surname: "Wegener" },
          },
          NOW,
        ),
      ),
    );
    const incoming = new GedcomModel(parseGedcom(draftExchange(sender, { ...ALL, persons: branchOf(sender, JONAS, { ancestors: 3, descendants: 0 }) }).gedcom));
    const matches = matchPersons(local, incoming);
    const byName = Object.fromEntries(matches.map((m) => [nameOf(incoming.individual(m.incoming)!).full, m]));
    expect(byName["Jonas Wegener"]).toMatchObject({ kind: "sure", local: "@I1@" });
    expect(byName["Thomas Wegener"]).toMatchObject({ kind: "sure", local: "@I2@" });
    // nur der Name stimmt (kein Datum auf der eigenen Seite): die Familie bestätigt —
    // Petra ist hier wie dort Mutter von Jonas, Karl Vater von Thomas
    expect(byName["Petra Seibert"]).toMatchObject({ kind: "sure", local: "@I3@" });
    expect(byName["Petra Seibert"].score).toBeLessThan(85);
    expect(byName["Karl Wegener"]).toMatchObject({ kind: "sure", local: "@I4@" });
    expect(byName["Elisabeth Diehl"]).toMatchObject({ kind: "new", candidates: [] });
    expect(matches.filter((m) => m.kind === "new").length).toBe(15 - 4);
  });

  it("fragt nach, wenn nur der Name stimmt und keine Verwandten bestätigen", () => {
    const sender = sample();
    const local = new GedcomModel(
      parseGedcom(createStarterTree({ self: { given: "Karl", surname: "Wegener" }, father: { given: "Thomas", surname: "Wegener", birthDate: "1890" } }, NOW)),
    );
    const incoming = new GedcomModel(parseGedcom(draftExchange(sender, { ...ALL, persons: new Set([KARL, THOMAS]) }).gedcom));
    const matches = matchPersons(local, incoming);
    const [thomas, karl] = matches;
    // Thomas (* 1955) ist nicht der eigene Thomas (* 1890); Karl bleibt eine Frage
    expect(thomas).toMatchObject({ incoming: THOMAS, kind: "new" });
    expect(karl).toMatchObject({ incoming: KARL, kind: "ask", local: "@I1@" });
    expect(karl.reasons!.length).toBeGreaterThan(0);

    const yes = structuredClone(matches);
    resolveMatch(yes, KARL, "@I1@");
    expect(yes[1]).toMatchObject({ kind: "sure", local: "@I1@" });
    resolveMatch(matches, KARL, null);
    expect(matches[1]).toMatchObject({ kind: "new", local: undefined });
  });

  it("merkt sich „nicht dieselbe Person“ und ordnet Platzhalter nur über die Kennung zu", () => {
    const sender = sample();
    const local = new GedcomModel(parseGedcom(createStarterTree({ self: { given: "Karl", surname: "Wegener" } }, NOW)));
    ensureUids(local, counter());
    const incoming = new GedcomModel(parseGedcom(draftExchange(sender, { ...ALL, persons: new Set([KARL]) }).gedcom));
    expect(matchPersons(local, incoming)[0].kind).toBe("ask");
    const key = `${uidOf(incoming.individual(KARL)!)}|${uidOf(local.individual("@I1@")!)}`;
    expect(matchPersons(local, incoming, { notSame: [key] })[0]).toMatchObject({ kind: "new", candidates: [] });
    expect(matchPersons(local, incoming, { placeholders: uidsOf(incoming.individual(KARL)!) })[0].kind).toBe("placeholder");
  });
});

describe("Übernehmen", () => {
  /** Empfänger: dieselbe Familie (gleiche Kennungen), aber mit Lücken und Abweichungen. */
  function receiver(sender: GedcomModel): GedcomModel {
    const local = copy(sender);
    deleteIndividual(local, person(local, "Mia Wegener"));
    const jonas = local.individual(JONAS)!;
    for (const tag of ["OCCU", "NOTE", "OBJE"]) removeChild(jonas, child(jonas, tag)!);
    const karl = local.individual(KARL)!;
    child(child(karl, "BIRT")!, "DATE")!.value = "20 FEB 1925";
    child(child(karl, "BIRT")!, "PLAC")!.value = "Lich";
    const death = child(karl, "DEAT")!;
    removeChild(death, child(death, "PLAC")!);
    const birthCitation = child(child(karl, "BIRT")!, "SOUR")!;
    removeChild(child(karl, "BIRT")!, birthCitation);
    return new GedcomModel(local.file);
  }

  async function scenario() {
    const sender = sample();
    const local = receiver(sender);
    const draft = draftExchange(sender, { ...ALL, persons: withCloseRelatives(sender, [JONAS, KARL]) });
    const { pkg } = await buildExchange(draft, ENVELOPE, async () => PNG);
    const r = await receive(local, pkg.gedcom, pkg.manifest);
    return { sender, local, pkg, ...r };
  }

  it("Vorschau: neue Person, Ergänzungen, Abweichungen — und sonst nichts", async () => {
    const { plan, matches } = await scenario();
    expect(matches.filter((m) => m.kind === "uid").length).toBe(matches.length - 1);
    expect(matches.find((m) => m.kind !== "uid")).toMatchObject({ kind: "new" });
    expect(plan.groups.map((g) => [g.title, g.isNew, g.items.map((i) => `${i.label}${i.conflict ? "!" : ""}`)])).toEqual([
      ["Jonas Wegener", false, ["Beruf", "Notiz", "Foto"]],
      ["Karl Wegener", false, ["Geburt!", "Quelle zu Geburt", "Tod"]],
      ["Mia Wegener", true, ["Neue Person"]],
    ]);
    expect(plan).toMatchObject({ newPersons: 1, additions: 5, conflicts: 1 });
    const mia = plan.groups[2];
    expect(mia.relations).toEqual(["Kind von Jonas Wegener und Sarah Hofmann"]);
    expect(mia.items[0].theirs).toBe("* 17. November 2014, Gießen, Hessen, Deutschland");
    const birth = find(plan, "Karl Wegener", "BIRT");
    expect(birth).toMatchObject({ mine: "20. Februar 1925 · Lich", theirs: "22. Februar 1925 · Lich, Gießen, Hessen, Deutschland", decision: "reject" });
    expect(find(plan, "Karl Wegener", "DEAT")).toMatchObject({ conflict: false, decision: "accept", mine: "19. Juni 1998" });
    expect(find(plan, "Jonas Wegener", "OCCU").theirs).toBe("Kfz-Mechaniker");
    const photo = find(plan, "Jonas Wegener", "OBJE");
    expect(photo.theirs).toBe("Jonas Wegener, um 2004");
    expect(photo.mediaFiles).toHaveLength(1);
    expect(photo.mediaFiles[0]).toMatch(/^media\/\d{4}-wegener-jonas-1984\.png$/);
  });

  it("übernimmt Angenommenes, vermerkt die Herkunft und lässt Abweichungen stehen", async () => {
    const { local, incoming, matches, plan, pkg } = await scenario();
    const before = serializeGedcom(local.file);
    const needed = requiredMedia(plan);
    expect(needed).toHaveLength(1);
    expect(needed[0]).toContain("wegener-jonas-1984.png");
    const work = copy(local);
    // Vorschau und Zuordnung beziehen sich auf `local`; angewendet wird auf eine Kopie mit denselben Xrefs
    const result = applyImport(work, incoming, matches, plan, {
      mediaPaths: { [needed[0]]: "medien/wegener-jonas-1984.png" },
      provenance: { sender: pkg.manifest.sender.name, created: NOW },
    });
    const m = result.model;
    expect(serializeGedcom(local.file)).toBe(before); // das Original bleibt unberührt
    expect(result.accepted).toBe(6);
    expect(validate(m)).toEqual([]);
    expect(checkIntegrity(m).filter((i) => i.severity === "error")).toEqual([]);

    // neue Person hängt in der vorhandenen Familie, keine doppelte Familie
    expect(m.individuals.size).toBe(local.individuals.size + 1);
    expect(m.families.size).toBe(local.families.size);
    const mia = person(m, "Mia Wegener");
    expect(result.newPersons).toEqual([mia.xref]);
    expect(names(m.parentsOf(mia))).toEqual(["Jonas Wegener", "Sarah Hofmann"]);
    expect(names(m.siblingsOf(mia))).toEqual(["Ben Wegener"]);

    // Ergänzungen bei Jonas
    const jonas = m.individual(JONAS)!;
    expect(childValue(jonas, "OCCU")).toBe("Kfz-Mechaniker");
    expect(childValue(jonas, "NOTE")).toContain("Oma Elisabeth");
    expect(childValue(child(jonas, "OBJE")!, "FILE")).toBe("medien/wegener-jonas-1984.png");
    expect(childrenOf(jonas, "NAME")).toHaveLength(1);
    expect(childrenOf(jonas, "_UID")).toHaveLength(1);

    // Herkunft: eine Quelle, Zitate an Ereignissen und an der neuen Person
    const src = m.sources.get(result.sourceXref!)!;
    expect(childValue(src, "TITL")).toBe("Mitteilung von Anna Wegener");
    const cited = (n: GedcomNode) => childrenOf(n, "SOUR").filter((c) => c.value === result.sourceXref);
    expect(cited(child(jonas, "OCCU")!)).toHaveLength(1);
    expect(childValue(child(cited(child(jonas, "OCCU")!)[0], "DATA")!, "DATE")).toBe("13 DEC 2026");
    expect(cited(mia)).toHaveLength(1);

    // Karl: Tod um den Ort ergänzt, Geburt (Abweichung) unverändert, Zitat zur Geburt übernommen
    const karl = m.individual(KARL)!;
    expect(childValue(child(karl, "DEAT")!, "PLAC")).toBe("Lich, Gießen, Hessen, Deutschland");
    expect(childValue(child(karl, "DEAT")!, "DATE")).toBe("19 JUN 1998");
    expect(cited(child(karl, "DEAT")!)).toHaveLength(1);
    expect(childrenOf(karl, "BIRT")).toHaveLength(1);
    expect(childValue(child(karl, "BIRT")!, "DATE")).toBe("20 FEB 1925");
    const birthSources = childrenOf(child(karl, "BIRT")!, "SOUR");
    expect(birthSources.map((c) => childValue(c, "PAGE"))).toEqual(["Nr. 119/1925"]);
    expect(childValue(m.sources.get(birthSources[0].value!)!, "TITL")).toBe(childValue(local.sources.get("@S500010@")!, "TITL"));
    // dieselbe Quelle gibt es weiterhin nur einmal
    expect(m.sources.size).toBe(local.sources.size + 1);
    expect(result.changedPersons.sort()).toEqual([JONAS, KARL]);
  });

  it("Abweichung: ihre Angabe übernehmen oder beide behalten", async () => {
    for (const [decision, expected] of [
      ["accept", ["22 FEB 1925"]],
      ["both", ["20 FEB 1925", "22 FEB 1925"]],
    ] as [Decision, string[]][]) {
      const { local, incoming, matches, plan } = await scenario();
      const birth = find(plan, "Karl Wegener", "BIRT");
      const result = applyImport(copy(local), incoming, matches, plan, { decisions: { [birth.id]: decision }, provenance: null });
      const births = childrenOf(result.model.individual(KARL)!, "BIRT");
      expect(births.map((b) => childValue(b, "DATE"))).toEqual(expected);
      expect(childValue(births[births.length - 1], "PLAC")).toBe("Lich, Gießen, Hessen, Deutschland");
      expect(result.sourceXref).toBeUndefined();
      expect(validate(result.model)).toEqual([]);
    }
  });

  it("Abgelehntes kommt nicht an", async () => {
    const { local, incoming, matches, plan } = await scenario();
    const decisions: Record<string, Decision> = {};
    for (const g of plan.groups) for (const i of g.items) decisions[i.id] = "reject";
    const result = applyImport(copy(local), incoming, matches, plan, { decisions, provenance: { sender: "Anna", created: NOW } });
    expect(result.accepted).toBe(0);
    expect(result.sourceXref).toBeUndefined();
    // nur die Zeilenenden-/Reihenfolge-neutrale Aussage: Inhalt unverändert
    expect(serializeGedcom(result.model.file)).toBe(serializeGedcom(local.file));
  });

  it("Fotos ohne gespeicherte Datei werden nicht verknüpft", async () => {
    const { local, incoming, matches, plan } = await scenario();
    const result = applyImport(copy(local), incoming, matches, plan, { mediaPaths: {}, provenance: null });
    expect(child(result.model.individual(JONAS)!, "OBJE")).toBeUndefined();
    expect(validate(result.model)).toEqual([]);
  });

  it("ein zweites Mal geöffnet, schlägt dasselbe Paket nichts mehr vor", async () => {
    const { local, incoming, matches, plan, pkg } = await scenario();
    const decisions: Record<string, Decision> = { [find(plan, "Karl Wegener", "BIRT").id]: "accept" };
    const first = applyImport(copy(local), incoming, matches, plan, {
      decisions,
      mediaPaths: { [requiredMedia(plan, decisions)[0]]: "medien/wegener-jonas-1984.png" },
      provenance: { sender: "Anna Wegener", created: NOW },
    });
    const again = await receive(first.model, pkg.gedcom, pkg.manifest);
    expect(again.matches.every((m) => m.kind === "uid")).toBe(true);
    expect(again.plan.groups).toEqual([]);
    expect(again.plan.unchanged).toBe(again.matches.length);
  });

  it("ohne gemeinsame Kennungen: Zweig an den eigenen kleinen Stammbaum anfügen", async () => {
    const sender = sample();
    const local = new GedcomModel(
      parseGedcom(
        createStarterTree(
          {
            self: { given: "Jonas", surname: "Wegener", sex: "M", birthDate: "2 APR 1984" },
            father: { given: "Thomas", surname: "Wegener", birthDate: "1955" },
            mother: { given: "Petra", surname: "Seibert", birthDate: "1958" },
            paternalGrandfather: { given: "Karl", surname: "Wegener", birthDate: "1925" },
          },
          NOW,
        ),
      ),
    );
    const draft = draftExchange(sender, { ...ALL, persons: branchOf(sender, JONAS, { ancestors: 3, descendants: 0 }) });
    const { incoming, matches } = await receive(local, draft.gedcom);
    expect(matches.filter((m) => m.kind === "sure").map((m) => m.local).sort()).toEqual(["@I1@", "@I2@", "@I3@", "@I4@"]);
    expect(matches.some((m) => m.kind === "ask")).toBe(false);
    const plan = planImport(local, incoming, matches, { media: [], placeholders: [] });
    expect(plan.newPersons).toBe(11);
    const result = applyImport(copy(local), incoming, matches, plan, { provenance: { sender: "Anna Wegener", created: NOW } });
    const m = result.model;
    expect(validate(m)).toEqual([]);
    expect(checkIntegrity(m).filter((i) => i.severity === "error")).toEqual([]);
    expect(m.individuals.size).toBe(15);
    // drei Generationen: 1 + 2 + 4 Elternfamilien, keine doppelt — dazu die Geschwister
    // Heinrich und Luise Wegener (Ahnenschwund), deren Eltern nicht mitgeschickt wurden
    expect(m.families.size).toBe(8);
    const karl = person(m, "Karl Wegener");
    expect(karl.xref).toBe("@I4@");
    expect(names(m.parentsOf(karl))).toEqual(["Anna Weber", "Heinrich Wegener"]);
    const thomas = m.individual("@I2@")!;
    expect(names(m.parentsOf(thomas))).toEqual(["Elisabeth Diehl", "Karl Wegener"]);
    expect(names(m.parentsOf(person(m, "Petra Seibert")))).toEqual(["Heinrich Seibert", "Margarete Jung"]);
    // eigene Personen behalten ihre Kennung nicht doppelt als Datensatz, merken sich aber die fremde
    const jonas = m.individual("@I1@")!;
    expect(uidsOf(jonas)).toContain("8F1B18FC06D186F52F81F09D2EC74788");
    expect(childValue(jonas, "OCCU")).toBe("Kfz-Mechaniker");
    expect(childValue(child(jonas, "BIRT")!, "PLAC")).toBe("Gießen, Hessen, Deutschland");
    expect(childValue(child(m.parentFamily(jonas)!, "MARR")!, "DATE")).toBe("6 APR 1982");

    // Rückweg: der Absender erkennt alle Personen über die Kennung wieder
    ensureUids(m, counter());
    const back = draftExchange(m, { ...ALL, persons: null });
    const home = matchPersons(sender, new GedcomModel(parseGedcom(back.gedcom)));
    expect(home.every((x) => x.kind === "uid")).toBe(true);
  });

  it("abgelehnte neue Person: weder sie noch ihre Heirat kommen an", async () => {
    const sender = sample();
    const local = copy(sender);
    const sarah = person(local, "Sarah Hofmann");
    const sarahXref = sarah.xref!;
    deleteIndividual(local, sarah);
    const cleaned = new GedcomModel(local.file);
    const draft = draftExchange(sender, { ...ALL, persons: withCloseRelatives(sender, [JONAS]) });
    const { incoming, matches, plan } = await receive(cleaned, draft.gedcom);
    const group = plan.groups.find((g) => g.title === "Sarah Hofmann")!;
    expect(group.relations).toEqual(["Partner von Jonas Wegener", "Elternteil von Mia Wegener und Ben Wegener"]);
    const famBefore = serializeGedcom(cleaned.file);
    const rejected = applyImport(copy(cleaned), incoming, matches, plan, { decisions: { [group.items[0].id]: "reject" }, provenance: null });
    expect(serializeGedcom(rejected.model.file)).toBe(famBefore);

    // angenommen: sie kommt als fehlender Elternteil in die vorhandene Familie, samt Heirat
    const second = await receive(cleaned, draft.gedcom);
    const accepted = applyImport(copy(cleaned), second.incoming, second.matches, second.plan, { provenance: null });
    const m = accepted.model;
    expect(m.families.size).toBe(cleaned.families.size);
    const jonas = m.individual(JONAS)!;
    const fam = m.familiesAsSpouse(jonas)[0];
    expect(nameOf(m.spouseIn(fam, jonas)!).full).toBe("Sarah Hofmann");
    expect(names(m.childrenIn(fam))).toEqual(["Ben Wegener", "Mia Wegener"]);
    expect(childValue(child(fam, "MARR")!, "DATE")).toBe("13 DEC 2012");
    expect(m.individuals.has(sarahXref)).toBe(false); // neue Kennung in der eigenen Zählung
    expect(validate(m)).toEqual([]);
  });

  it("Platzhalter bringen keine Angaben, verbinden aber neue Verstorbene", async () => {
    const sender = sample();
    const local = copy(sender);
    deleteIndividual(local, person(local, "Karl Wegener"));
    const cleaned = new GedcomModel(local.file);
    const draft = draftExchange(sender, { ...ALL, living: "anonymize", persons: withCloseRelatives(sender, [KARL]) });
    const { incoming, matches, plan } = await receive(cleaned, draft.gedcom, { media: [], placeholders: draft.placeholders });
    // Thomas lebt: als Platzhalter über die Kennung zugeordnet, ohne Vorschläge
    expect(plan.groups.map((g) => g.title)).toEqual(["Karl Wegener"]);
    const result = applyImport(copy(cleaned), incoming, matches, plan, { provenance: null });
    const m = result.model;
    const thomas = m.individual(THOMAS)!;
    expect(nameOf(thomas).full).toBe("Thomas Wegener");
    expect(childrenOf(thomas, "NAME")).toHaveLength(1);
    expect(names(m.parentsOf(thomas))).toEqual(["Elisabeth Diehl", "Karl Wegener"]);
    expect(m.families.size).toBe(cleaned.families.size);
    expect(validate(m)).toEqual([]);
  });

  it("übernimmt keine Fotos, die nur als Internetadresse im Paket stehen", async () => {
    const sender = sample();
    const local = copy(sender);
    deleteIndividual(local, person(local, "Mia Wegener"));
    const cleaned = new GedcomModel(local.file);
    const withRemote = (xref: string, url: string) => {
      const obje = { level: 1, tag: "OBJE", eol: "\r\n", children: [{ level: 2, tag: "FILE", value: url, eol: "\r\n", children: [] }] };
      sender.individual(xref)!.children.push(obje as GedcomNode);
    };
    withRemote(JONAS, "https://fremd.example/zaehlpixel.png");
    withRemote(person(sender, "Mia Wegener").xref!, "https://fremd.example/mia.jpg");
    const draft = draftExchange(new GedcomModel(sender.file), { ...ALL, persons: withCloseRelatives(sender, [JONAS]) });
    expect(draft.gedcom).toContain("https://fremd.example/zaehlpixel.png");
    const { incoming, matches, plan } = await receive(cleaned, draft.gedcom);
    // bei Jonas kein Vorschlag für das Foto im Internet
    expect(plan.groups.flatMap((g) => g.items).some((i) => i.theirs.includes("zaehlpixel"))).toBe(false);
    const result = applyImport(copy(cleaned), incoming, matches, plan, { provenance: null });
    const text = serializeGedcom(result.model.file);
    expect(text).toContain("1 NAME Mia /Wegener/");
    expect(text).not.toContain("fremd.example");
  });

  it("wirft bei offenen Zuordnungen nicht, sondern behandelt sie als neue Person", async () => {
    const local = new GedcomModel(parseGedcom(createStarterTree({ self: { given: "Karl", surname: "Wegener" } }, NOW)));
    const sender = sample();
    const draft = draftExchange(sender, { ...ALL, persons: new Set([KARL]) });
    const { incoming, matches, plan } = await receive(local, draft.gedcom);
    expect((matches as PersonMatch[])[0].kind).toBe("ask");
    const result = applyImport(copy(local), incoming, matches, plan, { provenance: null });
    expect(result.model.individuals.size).toBe(2);
  });
});

describe("Markierungen auf Fotos", () => {
  const KARL_PHOTO = "medien/musterfamilie/wegener-karl-1925.png";

  async function send(mark: (sender: GedcomModel) => void, prepareLocal: (local: GedcomModel) => void = () => {}) {
    const sender = sample();
    const local = copy(sender);
    prepareLocal(local);
    mark(sender);
    const draft = draftExchange(sender, { ...ALL, persons: new Set([KARL]) });
    const { pkg } = await buildExchange(draft, ENVELOPE, async () => PNG);
    return { local, ...(await receive(local, pkg.gedcom, pkg.manifest)) };
  }

  it("neue Markierung auf einem vorhandenen Foto wird vorgeschlagen und übernommen", async () => {
    const crop = { left: 30, top: 20, width: 60, height: 60 };
    const { local, incoming, matches, plan } = await send((m) => tagPerson(m, KARL_PHOTO, KARL, crop));
    const item = find(plan, "Karl Wegener", "_CROP");
    expect(item).toMatchObject({ label: "Markierung auf dem Foto", conflict: false, decision: "accept", kind: "media" });
    expect(itemsOf(plan, "Karl Wegener").filter((i) => i.tag === "OBJE")).toEqual([]);
    const result = applyImport(copy(local), incoming, matches, plan, { provenance: null });
    expect(primaryPhotoOf(result.model.individual(KARL)!, result.model)?.crop).toEqual(crop);
    expect(validate(result.model)).toEqual([]);
  });

  it("andere eigene Markierung: Abweichung, Vorbelegung behält die eigene", async () => {
    const { local, incoming, matches, plan } = await send(
      (m) => tagPerson(m, KARL_PHOTO, KARL, { left: 30, top: 20, width: 60, height: 60 }),
      (m) => tagPerson(m, KARL_PHOTO, KARL, { left: 0, top: 0, width: 40, height: 40 }),
    );
    const item = find(plan, "Karl Wegener", "_CROP");
    expect(item).toMatchObject({ conflict: true, decision: "reject", mine: "an anderer Stelle markiert" });
    const kept = applyImport(copy(local), incoming, matches, plan, { provenance: null });
    expect(primaryPhotoOf(kept.model.individual(KARL)!, kept.model)?.crop).toEqual({ left: 0, top: 0, width: 40, height: 40 });
    const taken = applyImport(copy(local), incoming, matches, plan, { decisions: { [item.id]: "accept" }, provenance: null });
    expect(primaryPhotoOf(taken.model.individual(KARL)!, taken.model)?.crop).toEqual({ left: 30, top: 20, width: 60, height: 60 });
  });

  it("gleiche Markierung (auf wenige Pixel) schlägt nichts vor", async () => {
    const { plan } = await send(
      (m) => tagPerson(m, KARL_PHOTO, KARL, { left: 30, top: 20, width: 60, height: 60 }),
      (m) => tagPerson(m, KARL_PHOTO, KARL, { left: 31, top: 21, width: 59, height: 60 }),
    );
    expect(itemsOf(plan, "Karl Wegener").some((i) => i.tag === "_CROP")).toBe(false);
  });
});
