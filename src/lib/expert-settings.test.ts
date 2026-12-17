import { describe, expect, it } from "vitest";
import { PREF_DEFAULTS, type Prefs } from "./prefs.svelte";
import { aiCustomizationFor, aiEffortFor, aiTaskChoices, customTargets, expertValues, exportProfile, importProfile, ProfileError, searchDomains, searchTargetOptions } from "./expert-settings";
import { SEARCH_TARGETS } from "@stemmly/gedcom-core";

const expert: Prefs = {
  ...PREF_DEFAULTS,
  advancedSettings: true,
  researchCountries: ["PL"],
  customSearchTargets: [
    { id: "a1", name: "Mein Archiv", url: "https://archiv.example.org/s?n={surname}", kind: "person" },
    { id: "kaputt", name: "Kaputt", url: "http://x.example/{surname}", kind: "person" },
  ],
  aiInstructions: "Antworte knapp.",
  aiTaskTexts: { story: "Schreib über {name} ein Gedicht." },
  aiCustomTasks: [
    { id: "t1", label: "Auswanderung", text: "Prüfe {name}.", base: "research" },
    { id: "leer", label: "", text: "", base: "issues" },
  ],
  aiEffort: "low",
  aiWebSearches: 3,
  mcpDisabledTools: ["propose_changes"],
};

describe("Experten-Einstellungen", () => {
  it("wirken nur, solange sie eingeschaltet sind", () => {
    expect(expertValues(expert).aiEffort).toBe("low");
    const off = { ...expert, advancedSettings: false };
    expect(expertValues(off)).toEqual(expertValues(PREF_DEFAULTS));
    expect(aiTaskChoices(off).map((c) => c.id)).toEqual(["research", "issues", "story", "transcribe"]);
    expect(customTargets(off)).toEqual([]);
    expect(aiEffortFor(off, "story")).toBe("medium");
    expect(aiEffortFor(off, "research")).toBe("high");
  });

  it("Suchziele: Länder, eigene (nur gültige)", () => {
    const o = searchTargetOptions(expert);
    expect(o.countries).toEqual(["PL"]);
    expect(o.custom!.map((t) => t.id)).toEqual(["custom:a1"]);
    expect(searchDomains([...SEARCH_TARGETS.slice(0, 2), ...o.custom!])).toEqual(["familysearch.org", "ancestry.com", "archiv.example.org"]);
  });

  it("KI: eigene Aufgaben (nur vollständige), Hinweise und Aufgabentexte", () => {
    const choices = aiTaskChoices(expert);
    expect(choices.map((c) => c.id)).toEqual(["research", "issues", "story", "transcribe", "custom:t1"]);
    expect(aiCustomizationFor(expert, choices[4])).toEqual({ instructions: "Antworte knapp.", taskText: "Prüfe {name}." });
    expect(aiCustomizationFor(expert, choices[2]).taskText).toBe("Schreib über {name} ein Gedicht.");
    expect(aiCustomizationFor(expert, choices[0]).taskText).toBeUndefined();
    expect(aiEffortFor(expert, "research")).toBe("low");
  });

  it("Export und Import ergeben dieselben Werte – ohne Schlüssel", () => {
    const json = exportProfile({ ...expert, aiProvider: "custom", aiModels: { custom: "llama3.3" } }, new Date("2026-12-17T10:00:00Z"));
    expect(json).not.toMatch(/sk-|key/i);
    const back = importProfile(json);
    expect(back.researchCountries).toEqual(["PL"]);
    expect(back.aiCustomTasks).toEqual(expert.aiCustomTasks.slice(0, 1).concat([{ id: "leer", label: "", text: "", base: "issues" }]));
    expect(back.customSearchTargets!.map((d) => d.id)).toEqual(["a1"]);
    expect(back.aiEffort).toBe("low");
    expect(back.aiProvider).toBe("custom");
    expect(back.aiModels).toEqual({ custom: "llama3.3" });
  });

  it("Import übergeht Ungültiges und lehnt fremde oder neuere Dateien ab", () => {
    const file = (settings: unknown, version = 1) => JSON.stringify({ format: "stemmly-settings", version, settings });
    expect(importProfile(file({ aiEffort: "turbo", aiWebSearches: 99, researchCountries: ["de", "AT"], aiProvider: "evil", aiCostWarning: -1 }))).toEqual({ researchCountries: ["AT"] });
    expect(() => importProfile("{}")).toThrow(ProfileError);
    expect(() => importProfile("kein json")).toThrow(ProfileError);
    expect(() => importProfile(file({}, 2))).toThrow("newer");
  });
});
