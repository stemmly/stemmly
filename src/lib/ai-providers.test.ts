import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AI_PROVIDERS, apiErrorMessage, chatCompletionText, endpoint, modelDisplayName, modelIdsFromList, modelPrice } from "./ai-providers";

describe("KI-Anbieter", () => {
  it("feste Adressen stimmen mit dem Rust-Teil überein (dorthin geht der Schlüssel)", () => {
    const rust = readFileSync(new URL("../../apps/desktop/src-tauri/src/ai.rs", import.meta.url), "utf8");
    for (const p of AI_PROVIDERS.filter((p) => p.baseUrl)) {
      expect(rust, p.id).toContain(`Some("${p.baseUrl}")`);
      expect(rust, p.id).toContain(`"${p.id}" => Self::`);
    }
    expect(rust).toContain(`"custom" => Self::Custom`);
  });

  it("Seiten für Schlüssel sind in den Berechtigungen freigegeben", () => {
    const caps = readFileSync(new URL("../../apps/desktop/src-tauri/capabilities/default.json", import.meta.url), "utf8");
    for (const p of AI_PROVIDERS.filter((p) => p.keyUrl)) expect(caps, p.id).toContain(`"https://${new URL(p.keyUrl!).host}/*"`);
  });

  it("nur Claude sucht selbst im Internet und hat ein vorgewähltes Modell", () => {
    expect(AI_PROVIDERS.filter((p) => p.webSearch).map((p) => p.id)).toEqual(["anthropic"]);
    expect(AI_PROVIDERS.filter((p) => p.defaultModel).map((p) => p.defaultModel)).toEqual(["claude-opus-5-5"]);
  });

  it("Preise und Namen nur für bekannte Claude-Modelle", () => {
    expect(modelPrice("anthropic", "claude-opus-5-5")).toEqual({ input: 4 / 1e6, output: 20 / 1e6 });
    expect(modelPrice("openai", "claude-opus-5-5")).toBeNull();
    expect(modelPrice("anthropic", "claude-unbekannt")).toBeNull();
    expect(modelDisplayName("claude-opus-5-5")).toBe("Claude Opus 5.5");
    expect(modelDisplayName("llama3.3")).toBe("llama3.3");
  });

  it("Endpunkte unter der Basisadresse", () => {
    expect(endpoint("http://localhost:11434/v1/", "/chat/completions")).toBe("http://localhost:11434/v1/chat/completions");
    expect(endpoint("https://generativelanguage.googleapis.com/v1beta/openai", "models")).toBe("https://generativelanguage.googleapis.com/v1beta/openai/models");
  });

  it("Modellliste (OpenAI-kompatibel, Gemini mit Präfix)", () => {
    expect(modelIdsFromList({ data: [{ id: "models/gemini-x" }, { id: "b" }, { id: "a" }, { id: "a" }, { nope: 1 }] })).toEqual(["a", "b", "gemini-x"]);
    expect(modelIdsFromList({})).toEqual([]);
    expect(modelIdsFromList(null)).toEqual([]);
  });

  it("Antworttext aus chat/completions", () => {
    const r = chatCompletionText({ model: "m1", choices: [{ finish_reason: "stop", message: { content: "Hallo" } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
    expect(r).toEqual({ text: "Hallo", finish: "stop", model: "m1", inputTokens: 10, outputTokens: 5 });
    expect(chatCompletionText({ choices: [{ message: { content: [{ type: "text", text: "A" }, { type: "text", text: "B" }] } }] }).text).toBe("AB");
    expect(chatCompletionText({}).text).toBe("");
  });

  it("Fehlermeldungen verschiedener Dienste", () => {
    expect(apiErrorMessage(JSON.stringify({ error: { message: "Invalid key" } }))).toBe("Invalid key");
    expect(apiErrorMessage(JSON.stringify([{ error: { code: 400, message: "API key not valid" } }]))).toBe("API key not valid");
    expect(apiErrorMessage(JSON.stringify({ message: "Unauthorized" }))).toBe("Unauthorized");
    expect(apiErrorMessage(JSON.stringify({ error: "model not found" }))).toBe("model not found");
    expect(apiErrorMessage("Bad Gateway")).toBe("Bad Gateway");
  });
});
