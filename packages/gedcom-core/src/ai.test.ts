import { describe, expect, it } from "vitest";
import { loadSample } from "./test-files";
import { parseGedcom, childrenOf, childValue } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, eventsOf, citationsOf } from "./model";
import { validate } from "./edit";
import { matchPersons } from "./exchange-match";
import { applyImport, planImport } from "./exchange-import";
import { storiesOf } from "./stories";
import { tasksOf } from "./tasks";
import { setLocale } from "./i18n";
import { AiAnswerError, aiAllowed, aiContext, aiPackage, aiPrompt, aiProvenance, parseAiAnswer } from "./ai";

const KARL = "@I500004@"; // Karl Wegener 1925–1998
const JONAS = "@I500001@"; // lebt
const NOW = { nowYear: 2026 };

describe("aiContext / aiPrompt", () => {
  const { model } = loadSample();

  it("Auszug mit Ereignissen, GEDCOM-Datum, Quellen, Familie und Lücken", () => {
    const text = aiContext(model, KARL, NOW)!;
    expect(text).toMatch(/^# Auszug: Karl Wegener \(1925–1998\)/);
    expect(text).toContain("- Kennung: @I500004@");
    expect(text).toMatch(/Geburt \(BIRT\) – 22\. Februar 1925 \(GEDCOM: 22 FEB 1925\), Lich/);
    expect(text).toMatch(/\[Quelle: Standesamt Lich/);
    expect(text).toMatch(/## Eltern\n- Vater: Heinrich Wegener \(1894–1961\)/);
    expect(text).toContain("## Partner und Kinder");
    expect(text).toContain("## Lücken");
  });

  it("Lebende Angehörige nur anonymisiert, lebende Hauptperson gar nicht", () => {
    const text = aiContext(model, KARL, NOW)!;
    expect(text).toContain("Lebende Person");
    expect(text).not.toContain("Jonas");
    expect(aiAllowed(model, JONAS, NOW)).toBe(false);
    expect(aiContext(model, JONAS, NOW)).toBeNull();
    expect(aiPrompt(model, JONAS, "research", NOW)).toBeNull();
  });

  it("Prompt: Aufgabe, Regeln, Antwortformat, Auszug", () => {
    const p = aiPrompt(model, KARL, "transcribe", NOW)!;
    expect(p).toContain("Transkribiere den Text buchstabengetreu");
    expect(p).toContain('"stemmly":1,"person":"@I500004@"');
    expect(p).toContain("Erfinde keine Personen");
    expect(p).toContain("# Auszug: Karl Wegener");
  });

  it("Englisch", () => {
    setLocale("en");
    try {
      const p = aiPrompt(model, KARL, "story", NOW)!;
      expect(p).toContain("Write a draft life story of Karl Wegener");
      expect(p).toContain("# Excerpt: Karl Wegener");
    } finally {
      setLocale("de");
    }
  });
});

describe("parseAiAnswer", () => {
  const block = (o: unknown) => `Hier mein Vorschlag.\n\n\`\`\`json\n${JSON.stringify(o, null, 2)}\n\`\`\`\nViel Erfolg!`;

  it("liest den Block auch mit Text davor und danach", () => {
    const a = parseAiAnswer(
      block({
        stemmly: 1,
        person: KARL,
        proposals: [
          { type: "task", text: "Taufbuch Lich 1925 prüfen" },
          { type: "event", tag: "chr", date: "1 mar 1925", place: "Lich", source: { title: "Ev. Kirchenbuch Lich", page: "S. 12" } },
          { type: "event", tag: "MARR", date: "1955" },
          { type: "event", tag: "BIRT", date: "irgendwann" },
          { type: "story", title: "Ein Leben in Lich", text: "Karl wuchs in Lich auf." },
          { type: "unbekannt" },
        ],
      }),
      KARL,
    );
    expect(a.proposals.map((p) => p.type)).toEqual(["task", "event", "story"]);
    expect(a.proposals[1]).toMatchObject({ tag: "CHR", date: "1 MAR 1925", place: "Lich" });
    expect(a.skipped).toBe(3);
  });

  it("verträgt typografische Anführungszeichen und fehlende Person", () => {
    const a = parseAiAnswer('{“stemmly”: 1, “proposals”: [{“type”: “note”, “text”: “Name auch Carl geschrieben”}]}', KARL);
    expect(a).toMatchObject({ person: KARL, proposals: [{ type: "note" }] });
  });

  it("Fehler: kein Block, kaputtes JSON, andere Person, nichts zu übernehmen", () => {
    const code = (text: string) => {
      try {
        parseAiAnswer(text, KARL);
        return "ok";
      } catch (e) {
        return e instanceof AiAnswerError ? e.code : String(e);
      }
    };
    expect(code("Ich weiß es leider nicht.")).toBe("noBlock");
    expect(code('```json\n{"stemmly": 1, "proposals": [\n```')).toBe("invalidJson");
    expect(code(block({ stemmly: 1, person: "@I1@", proposals: [{ type: "task", text: "x" }] }))).toBe("wrongPerson");
    expect(code(block({ stemmly: 1, person: KARL, proposals: [] }))).toBe("empty");
  });
});

describe("aiPackage → Vorschau → Übernahme", () => {
  const answer = {
    person: KARL,
    skipped: 0,
    proposals: [
      { type: "event" as const, tag: "CONF", date: "2 APR 1939", place: "Lich, Gießen, Hessen, Deutschland", source: { title: "Ev. Kirchenbuch Lich, Konfirmationen", page: "1939, Nr. 7", text: "Karl Wegener, Sohn des Heinrich" } },
      { type: "task" as const, text: "Konfirmandenbuch Lich 1939 im Original ansehen" },
      { type: "story" as const, title: "Kindheit in Lich", text: "Karl wuchs in Lich auf." },
      { type: "note" as const, text: "Rufname vermutlich Karl, nicht Carl." },
    ],
  };
  const now = new Date("2026-12-16T12:00:00Z");

  function run(local: GedcomModel) {
    const pkg = aiPackage(local, answer, { now, modelName: "Claude" });
    const incoming = new GedcomModel(parseGedcom(pkg.gedcom));
    const matches = matchPersons(local, incoming, { placeholders: [] });
    const plan = planImport(local, incoming, matches, pkg.manifest);
    return { pkg, incoming, matches, plan };
  }

  it("Person wird über die Kennung erkannt, jeder Vorschlag ist einzeln wählbar", () => {
    const { model } = loadSample();
    const { matches, plan } = run(model);
    expect(matches).toMatchObject([{ incoming: KARL, local: KARL, kind: "uid" }]);
    expect(plan.groups).toHaveLength(1);
    // Ereignis, Aufgabe (als Notiz), Geschichte, Notiz – nichts sonst (Geburt und Tod nur zum Wiedererkennen)
    expect(plan.groups[0].items.map((i) => i.label).sort()).toEqual(["Geschichte", "Konfirmation/Firmung", "Notiz", "Notiz"]);
    expect(plan.newPersons).toBe(0);
  });

  it("Übernahme mit Quelle „KI-Vorschlag (ungeprüft)“ und eigener Quelle der KI", () => {
    const { model } = loadSample();
    const { incoming, matches, plan } = run(model);
    const work = new GedcomModel(parseGedcom(serializeGedcom(model.file)));
    const result = applyImport(work, incoming, matches, plan, { provenance: { ...aiProvenance("Claude", now), created: now } });
    const karl = result.model.individual(KARL)!;
    const conf = eventsOf(karl).find((e) => e.tag === "CONF")!;
    expect(conf.dateText).toBe("2. April 1939");
    const titles = citationsOf(result.model, conf.node).map((c) => c.sourceTitle);
    expect(titles).toEqual(expect.arrayContaining(["Ev. Kirchenbuch Lich, Konfirmationen", "KI-Vorschlag (ungeprüft)"]));
    expect(tasksOf(karl).map((t) => t.text)).toContain("Konfirmandenbuch Lich 1939 im Original ansehen");
    expect(storiesOf(karl).map((s) => s.title)).toContain("Kindheit in Lich");
    const ai = [...result.model.sources.values()].find((s) => childValue(s, "TITL") === "KI-Vorschlag (ungeprüft)")!;
    expect(childrenOf(ai, "TEXT").length + childrenOf(ai, "NOTE").length).toBeGreaterThan(0);
    expect(validate(result.model)).toEqual([]);
  });

  it("ohne Kennung: Zuordnung über Name und Lebensdaten", () => {
    const { model } = loadSample();
    const karl = model.individual(KARL)!;
    karl.children = karl.children.filter((c) => c.tag !== "_UID");
    const fresh = new GedcomModel(model.file);
    const { matches } = run(fresh);
    expect(matches[0]).toMatchObject({ local: KARL });
    expect(["uid", "sure"]).toContain(matches[0].kind);
  });
});
