/**
 * KI-Anbieter für „KI direkt fragen“ (Plan 6C). Claude spricht Stemmly über
 * das Anthropic-SDK an (mit Internetsuche und Kostenschätzung); alle anderen
 * über die verbreitete OpenAI-kompatible Schnittstelle (`/chat/completions`,
 * `/models`) – das deckt OpenAI, Gemini, Mistral und eigene Dienste wie
 * Ollama, LM Studio oder OpenRouter ab. Die Adressen der festen Anbieter
 * stehen zusätzlich im Rust-Teil (`ai.rs`), der den Schlüssel nur dorthin
 * schickt.
 */

export type AiProviderId = "anthropic" | "openai" | "google" | "mistral" | "custom";

export interface AiProvider {
  id: AiProviderId;
  /** Anzeigename des Anbieters. */
  name: string;
  /** Kurzname für Knöpfe und Meldungen („Claude fragen“). */
  short: string;
  /** Firma, bei der man den Schlüssel anlegt. */
  vendor: string;
  /** Schnittstelle: Anthropic-SDK oder OpenAI-kompatibel. */
  api: "anthropic" | "openai";
  /** Feste Adresse (ohne `/` am Ende); beim eigenen Dienst gibt sie der Nutzer an. */
  baseUrl?: string;
  /** Seite, auf der man einen Schlüssel anlegt. */
  keyUrl?: string;
  /** Beispiel für das Schlüsselfeld. */
  keyPlaceholder: string;
  /** Vorgewähltes Modell (nur wo es sicher passt; sonst wählt der Nutzer). */
  defaultModel?: string;
  /** Darf beim Rechercheplan selbst im Internet suchen. */
  webSearch: boolean;
}

export const AI_PROVIDERS: AiProvider[] = [
  {
    id: "anthropic",
    vendor: "Anthropic",
    name: "Anthropic (Claude)",
    short: "Claude",
    api: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyPlaceholder: "sk-ant-…",
    defaultModel: "claude-opus-5-5",
    webSearch: true,
  },
  {
    id: "openai",
    vendor: "OpenAI",
    name: "OpenAI (GPT)",
    short: "OpenAI",
    api: "openai",
    baseUrl: "https://api.openai.com/v1",
    keyUrl: "https://platform.openai.com/api-keys",
    keyPlaceholder: "sk-…",
    webSearch: false,
  },
  {
    id: "google",
    vendor: "Google",
    name: "Google (Gemini)",
    short: "Gemini",
    api: "openai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyPlaceholder: "AIza…",
    webSearch: false,
  },
  {
    id: "mistral",
    vendor: "Mistral AI",
    name: "Mistral AI",
    short: "Mistral",
    api: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    keyUrl: "https://console.mistral.ai/api-keys",
    keyPlaceholder: "…",
    webSearch: false,
  },
  {
    id: "custom",
    vendor: "",
    name: "",
    short: "",
    api: "openai",
    keyPlaceholder: "",
    webSearch: false,
  },
];

export function aiProvider(id: AiProviderId): AiProvider {
  return AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0];
}

/** Bekannte Claude-Modelle: Anzeigename und Preise in US-Dollar je Million Token (Eingabe, Ausgabe). */
const CLAUDE_MODELS: Record<string, { name: string; input: number; output: number }> = {
  "claude-opus-5-5": { name: "Claude Opus 5.5", input: 4, output: 20 },
  "claude-sonnet-5-5": { name: "Claude Sonnet 5.5", input: 2, output: 10 },
  "claude-haiku-5-5": { name: "Claude Haiku 5.5", input: 0.1, output: 0.5 },
  "claude-fable-5-2": { name: "Claude Fable 5.2", input: 8, output: 40 },
  "claude-opus-5": { name: "Claude Opus 5", input: 5, output: 25 },
  "claude-sonnet-5": { name: "Claude Sonnet 5", input: 2, output: 10 },
};

/** Preise je Token, falls bekannt (sonst keine Kostenschätzung). */
export function modelPrice(provider: AiProviderId, model: string): { input: number; output: number } | null {
  const m = provider === "anthropic" ? CLAUDE_MODELS[model] : undefined;
  return m ? { input: m.input / 1_000_000, output: m.output / 1_000_000 } : null;
}

/** Lesbarer Modellname („Claude Opus 5.5“ statt „claude-opus-5-5“), sonst die Kennung. */
export function modelDisplayName(model: string): string {
  return CLAUDE_MODELS[model]?.name ?? model;
}

/** Gesamte Adresse eines Endpunkts unter der Basisadresse. */
export function endpoint(base: string, path: string): string {
  return `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** Modellkennungen aus der Antwort von `GET /models` (OpenAI-kompatibel), sortiert. */
export function modelIdsFromList(json: unknown): string[] {
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const ids = data
    .map((m) => (m && typeof m === "object" && typeof (m as { id?: unknown }).id === "string" ? (m as { id: string }).id : ""))
    // Gemini liefert „models/gemini-…“, erwartet beim Fragen aber die Kennung ohne Präfix
    .map((id) => id.replace(/^models\//, ""))
    .filter(Boolean);
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}

/** Text der Antwort aus `POST /chat/completions` (OpenAI-kompatibel). */
export function chatCompletionText(json: unknown): { text: string; finish: string; model?: string; inputTokens?: number; outputTokens?: number } {
  const j = json as {
    model?: string;
    choices?: { finish_reason?: string; message?: { content?: unknown } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const choice = j?.choices?.[0];
  const content = choice?.message?.content;
  // Manche Dienste liefern den Inhalt als Liste von Teilen
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content.map((p) => (p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string" ? (p as { text: string }).text : "")).join("")
        : "";
  return { text, finish: choice?.finish_reason ?? "", model: j?.model, inputTokens: j?.usage?.prompt_tokens, outputTokens: j?.usage?.completion_tokens };
}

/** Fehlermeldung aus dem Inhalt einer Fehlerantwort (OpenAI-kompatibel oder Liste wie bei Gemini). */
export function apiErrorMessage(body: string): string {
  try {
    const j = JSON.parse(body) as unknown;
    const first = Array.isArray(j) ? j[0] : j;
    const err = (first as { error?: { message?: unknown } | string; message?: unknown })?.error ?? first;
    if (typeof err === "string") return err;
    const msg = (err as { message?: unknown })?.message;
    if (typeof msg === "string") return msg;
  } catch {
    // kein JSON
  }
  return body.slice(0, 300);
}
