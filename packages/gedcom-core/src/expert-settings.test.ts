/** Experten-Einstellungen: Forschungsländer, eigene Suchziele, eigene KI-Anweisungen, abgeschaltete MCP-Werkzeuge. */
import { describe, expect, it } from "vitest";
import { loadSample } from "./test-files";
import {
  SEARCH_TARGETS,
  customSearchTarget,
  expandSearchTemplate,
  orderedSearchTargets,
  searchTargetVisible,
  searchTemplateError,
  searchTemplateHost,
  type PersonSearchQuery,
} from "./web-search";
import { aiPrompt, aiPromptParts, aiSystemPrompt, aiTaskTemplate } from "./ai";
import { handleMcpMessage, type McpContext } from "./mcp";

const KARL = "@I500004@";
const NOW = { nowYear: 2026 };
const Q: PersonSearchQuery = {
  given: "Karl Friedrich",
  firstGiven: "Karl",
  surname: "Wegener",
  birth: { year: 1925, from: 1925, to: 1925 },
  birthPlace: "Lich, Gießen, Hessen",
  place: "Lich (Oberhessen), Gießen, Hessen",
};

describe("Forschungsländer", () => {
  it("jedes eingebaute Ziel nennt seine Länder", () => {
    for (const t of SEARCH_TARGETS) expect(t.countries.length, t.id).toBeGreaterThan(0);
  });

  it("ohne Länderwahl: alle Ziele, Reihenfolge nach Sprache wie bisher", () => {
    expect(orderedSearchTargets("de").length).toBe(SEARCH_TARGETS.length);
    expect(orderedSearchTargets("de")[0].region).toBe("de");
    expect(orderedSearchTargets("en")[0].region).toBe("intl");
  });

  it("mit Länderwahl: passende und weltweite Ziele, passende zuerst", () => {
    const ids = orderedSearchTargets("de", [], { countries: ["PL"] }).map((t) => t.id);
    expect(ids).toContain("familysearch");
    expect(ids).toContain("matricula");
    expect(ids).not.toContain("archion");
    expect(ids).not.toContain("verlustlisten");
    // Angebote der gewählten Länder vor den weltweiten
    const persons = orderedSearchTargets("en", [], { countries: ["DE"] }).filter((t) => t.kind === "person").map((t) => t.id);
    expect(persons.slice(0, 2)).toEqual(["gedbas", "ofb"]);
  });

  it("eigene Wahl geht vor: eingeblendet trotz Land, ausgeblendet trotz Land", () => {
    const archion = SEARCH_TARGETS.find((t) => t.id === "archion")!;
    expect(searchTargetVisible(archion, { countries: ["PL"] })).toBe(false);
    expect(searchTargetVisible(archion, { countries: ["PL"], shown: ["archion"] })).toBe(true);
    expect(searchTargetVisible(archion, { countries: ["DE"], hidden: ["archion"] })).toBe(false);
    expect(orderedSearchTargets("de", ["archion"], { all: true }).map((t) => t.id)).toContain("archion");
  });
});

describe("eigene Suchziele", () => {
  it("Vorlage prüfen", () => {
    expect(searchTemplateError("https://archiv.example.org/suche?name={surname}&vorname={given}")).toBeNull();
    expect(searchTemplateError("http://archiv.example.org/suche?name={surname}")).toBe("notHttps");
    expect(searchTemplateError("https://archiv.example.org/suche?name={nachname}")).toBe("unknownPlaceholder");
    expect(searchTemplateError("https://archiv.example.org/suche")).toBe("noPlaceholder");
    expect(searchTemplateError("https://{surname}.example.org/")).toBe("placeholderInHost");
    expect(searchTemplateError("https:// kaputt {surname}")).toBe("invalid");
    expect(searchTemplateHost("https://archiv.example.org/suche?name={surname}")).toBe("archiv.example.org");
  });

  it("Vorlage füllen: kodiert, fehlende Werte leer, ganz ohne Werte keine Suche", () => {
    expect(expandSearchTemplate("https://a.example/s?n={surname}&v={given}&j={birthYear}&t={deathYear}", Q)).toBe(
      "https://a.example/s?n=Wegener&v=Karl%20Friedrich&j=1925&t=",
    );
    expect(expandSearchTemplate("https://a.example/ort/{placeName}", Q)).toBe("https://a.example/ort/Lich");
    expect(expandSearchTemplate("https://a.example/s?t={deathYear}", Q)).toBeUndefined();
    expect(expandSearchTemplate("https://a.example/s?n={surname}&x=%26", { surname: "A&B" })).toBe("https://a.example/s?n=A%26B&x=%26");
  });

  it("als Ziel: Kennung mit Präfix, immer sichtbar, im Menü hinten", () => {
    const t = customSearchTarget({ id: "x1", name: "Mein Archiv", url: "https://archiv.example.org/s?n={surname}", kind: "person" });
    expect(t).toMatchObject({ id: "custom:x1", name: "Mein Archiv", host: "archiv.example.org", custom: true });
    expect(t.url(Q)).toBe("https://archiv.example.org/s?n=Wegener");
    expect(searchTargetVisible(t, { countries: ["PL"] })).toBe(true);
    const persons = orderedSearchTargets("de", [], { custom: [t] }).filter((x) => x.kind === "person");
    expect(persons.at(-1)!.id).toBe("custom:x1");
    expect(orderedSearchTargets("de", ["custom:x1"], { custom: [t] }).map((x) => x.id)).not.toContain("custom:x1");
  });
});

describe("eigene KI-Anweisungen", () => {
  const { model } = loadSample();

  it("Systemprompt mit festen Regeln, Antwortformat und eigenen Hinweisen", () => {
    const s = aiSystemPrompt({ instructions: "Ich forsche vor allem in Oberhessen." });
    expect(s).toContain("Erfinde keine Personen");
    expect(s).toContain("```json");
    expect(s).toContain("Zusätzliche Hinweise von mir:\nIch forsche vor allem in Oberhessen.");
    expect(aiSystemPrompt()).not.toContain("Zusätzliche Hinweise");
  });

  it("Aufgabe und Auszug getrennt; Kopiertext enthält beides", () => {
    const parts = aiPromptParts(model, KARL, "research", NOW)!;
    expect(parts.system).toContain(`"person":"${KARL}"`);
    expect(parts.user).toMatch(/^Erstelle einen Rechercheplan für Karl Wegener/);
    expect(parts.user).toContain("# Auszug: Karl Wegener");
    expect(aiPrompt(model, KARL, "research", NOW)).toBe(`${parts.system}\n\n${parts.user}`);
  });

  it("eigener Aufgabentext mit {name}", () => {
    expect(aiTaskTemplate("story")).toContain("{name}");
    const parts = aiPromptParts(model, KARL, "research", { ...NOW, taskText: "Prüfe, ob {name} ausgewandert ist." })!;
    expect(parts.user).toMatch(/^Prüfe, ob Karl Wegener ausgewandert ist\./);
    expect(parts.system).not.toContain("Rechercheplan");
  });
});

describe("MCP mit Experten-Einstellungen", () => {
  const base: McpContext = {
    model: loadSample().model,
    appVersion: "1.0.0-test",
    nowYear: 2026,
    openProposals: () => null,
    readPhoto: async () => null,
  };
  type Res = { result: { tools?: { name: string }[]; instructions?: string; content?: { text: string }[]; isError?: boolean } };

  it("eigene Hinweise in den Anweisungen des Servers", async () => {
    const init = (await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, { ...base, instructions: "Antworte knapp." })) as Res;
    expect(init.result.instructions).toMatch(/Additional notes from the user:\nAntworte knapp\.$/);
  });

  it("abgeschaltete Werkzeuge fehlen in der Liste und werden abgelehnt", async () => {
    const c = { ...base, disabledTools: ["propose_changes", "read_photo"] };
    const list = (await handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" }, c)) as Res;
    expect(list.result.tools!.map((t) => t.name)).toEqual(["search_people", "read_person", "list_research_gaps", "check_tree"]);
    const res = (await handleMcpMessage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "propose_changes", arguments: {} } }, c)) as Res;
    expect(res.result.isError).toBe(true);
    expect(res.result.content![0].text).toContain("abgeschaltet");
  });
});
