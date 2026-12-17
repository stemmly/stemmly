/**
 * Eingebauter KI-Assistent mit eigenem Schlüssel (Plan 6C, nur Desktop):
 * schickt den Text aus `aiPrompt` (gleiche Aufgaben und gleiches
 * Antwortformat wie „Für KI kopieren“) an den gewählten Anbieter – Claude über
 * das offizielle Anthropic-SDK, alle anderen über die OpenAI-kompatible
 * Schnittstelle. Die API-Schlüssel liegen im Schlüsselbund des Systems; die
 * Anfragen laufen über den Rust-Befehl `ai_fetch`, der den Schlüssel des
 * Anbieters einsetzt und nur dessen Adresse anfragt – die Webansicht sieht
 * ihn nie.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { AiTask } from "@stemmly/gedcom-core";
import { desktop, errorText, isCmdError } from "./platform/desktop";
import { i18n } from "./i18n.svelte";
import { prefs } from "./prefs.svelte";
import { aiProvider, apiErrorMessage, chatCompletionText, endpoint, modelIdsFromList, modelPrice, type AiProviderId } from "./ai-providers";

/** Übliche Länge einer Antwort samt Denken (Token), für die Schätzung. */
const TYPICAL_OUTPUT: Record<AiTask, number> = { research: 4000, issues: 3000, story: 3000, transcribe: 3500 };

/** Gewählter Anbieter mit Modell und Adresse. */
export interface AiConfig {
  provider: AiProviderId;
  /** Anzeigename („Anthropic (Claude)“ bzw. beim eigenen Dienst dessen Adresse). */
  name: string;
  /** Kurzname für Knöpfe und Meldungen. */
  short: string;
  model: string;
  base: string;
  webSearch: boolean;
}

/** Gewähltes Modell eines Anbieters (eigene Wahl, sonst die Vorgabe). */
export function chosenModel(provider: AiProviderId): string {
  return prefs.value.aiModels[provider]?.trim() || aiProvider(provider).defaultModel || "";
}

/**
 * Liest Anbieter, Schlüssel und Modell. `null`, wenn kein Schlüssel (bzw.
 * beim eigenen Dienst keine Adresse) hinterlegt ist.
 */
export async function loadAiConfig(): Promise<{ config: AiConfig | null; keyStored: boolean }> {
  const p = aiProvider(prefs.value.aiProvider);
  const status = await desktop.aiKeyStatus(p.id);
  const base = p.baseUrl ?? status.url ?? "";
  if (!status.stored || !base) return { config: null, keyStored: false };
  const custom = p.id === "custom";
  return {
    keyStored: true,
    config: {
      provider: p.id,
      name: custom ? hostOf(base) : p.name,
      short: custom ? i18n.t.aiDialog.customShort : p.short,
      model: chosenModel(p.id),
      base,
      webSearch: p.webSearch,
    },
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** `fetch` über den Rust-Teil, der nur die Adresse des Anbieters erlaubt und dessen Schlüssel einsetzt. */
function viaDesktop(provider: AiProviderId): typeof fetch {
  return async (input, init) => {
    const req = new Request(input, init);
    const body = new Uint8Array(await req.arrayBuffer());
    const headers: [string, string][] = [];
    req.headers.forEach((value, name) => headers.push([name, value]));
    const res = await desktop.aiFetch(provider, req.url, req.method, headers, body);
    return new Response(res.body, { status: res.status, headers: res.headers });
  };
}

function anthropicClient(): Anthropic {
  return new Anthropic({
    // Platzhalter: den echten Schlüssel setzt der Rust-Teil ein
    apiKey: "stemmly-keychain",
    fetch: viaDesktop("anthropic"),
    dangerouslyAllowBrowser: true,
    maxRetries: 2,
    timeout: 10 * 60 * 1000,
  });
}

/** Anweisungen (Systemprompt) und Anfrage (Aufgabe und Auszug), siehe `aiPromptParts`. */
export interface AiPromptParts {
  system: string;
  user: string;
}

/** Feineinstellungen einer Anfrage (Experten-Einstellungen; wirken bei Claude). */
export interface AiRequestOptions {
  effort: "low" | "medium" | "high" | "xhigh";
  /** Höchstzahl der Internetsuchen beim Rechercheplan; 0 = keine. */
  webSearches: number;
  /** Internetsuche nur auf diesen Seiten (leer = überall). */
  domains: string[];
}

export interface AiImage {
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  /** Base64 ohne Präfix. */
  data: string;
}

function anthropicContent(prompt: string, image?: AiImage): Anthropic.Beta.Messages.BetaContentBlockParam[] {
  const blocks: Anthropic.Beta.Messages.BetaContentBlockParam[] = [];
  if (image) blocks.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
  blocks.push({ type: "text", text: prompt });
  return blocks;
}

/** Fehler einer OpenAI-kompatiblen Schnittstelle. */
class AiHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

class AiRefused extends Error {}

/** Anfrage an eine OpenAI-kompatible Schnittstelle (JSON hin, JSON zurück). */
async function openAiRequest(cfg: AiConfig, path: string, body?: unknown): Promise<unknown> {
  const res = await viaDesktop(cfg.provider)(endpoint(cfg.base, path), {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new AiHttpError(res.status, apiErrorMessage(text));
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AiHttpError(res.status, text.slice(0, 300));
  }
}

export interface AiEstimate {
  inputTokens: number;
  /** Nur gezählt (Claude) oder grob geschätzt (andere Anbieter). */
  counted: boolean;
  /** Geschätzte Kosten in US-Dollar, falls die Preise des Modells bekannt sind. */
  dollars: number | null;
}

/** Größe der Anfrage und – wo bekannt – die geschätzten Kosten: Eingabe gezählt, Antwort typisch. */
export async function estimateCost(cfg: AiConfig, prompt: AiPromptParts, task: AiTask, image?: AiImage): Promise<AiEstimate> {
  const price = modelPrice(cfg.provider, cfg.model);
  if (cfg.provider === "anthropic") {
    try {
      const res = await anthropicClient().beta.messages.countTokens({
        model: cfg.model,
        system: prompt.system,
        messages: [{ role: "user", content: anthropicContent(prompt.user, image) }],
      });
      return { inputTokens: res.input_tokens, counted: true, dollars: price ? res.input_tokens * price.input + TYPICAL_OUTPUT[task] * price.output : null };
    } catch (e) {
      throw new Error(describeError(e, cfg));
    }
  }
  // Ohne Zählschnittstelle: grob vier Zeichen je Token, ein Bild etwa 1.500 Token
  return { inputTokens: Math.round((prompt.system.length + prompt.user.length) / 4) + (image ? 1500 : 0), counted: false, dollars: null };
}

export interface AiReply {
  text: string;
  /** Modell, das geantwortet hat (bei einer Ausweichantwort ein anderes). */
  model: string;
  /** Kosten in US-Dollar, falls die Preise bekannt sind. */
  dollars: number | null;
  /** Verbrauchte Token (Eingabe + Ausgabe), falls gemeldet. */
  tokens: number | null;
}

/**
 * Fragt die KI. Bei „Rechercheplan“ darf Claude im Internet suchen (Vorgabe:
 * bis zu fünf Suchen, mit Quellenangaben). Wirft mit lesbarem Text.
 */
export async function askAi(cfg: AiConfig, prompt: AiPromptParts, task: AiTask, o: AiRequestOptions, image?: AiImage): Promise<AiReply> {
  try {
    return cfg.provider === "anthropic" ? await askClaude(cfg, prompt, task, o, image) : await askOpenAiCompatible(cfg, prompt, image);
  } catch (e) {
    throw new Error(describeError(e, cfg));
  }
}

async function askClaude(cfg: AiConfig, prompt: AiPromptParts, task: AiTask, o: AiRequestOptions, image?: AiImage): Promise<AiReply> {
  const price = modelPrice("anthropic", cfg.model);
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: anthropicContent(prompt.user, image) }];
  const tools: Anthropic.Beta.Messages.BetaToolUnion[] | undefined =
    task === "research" && o.webSearches > 0
      ? [{ type: "web_search_20260318", name: "web_search", max_uses: o.webSearches, ...(o.domains.length ? { allowed_domains: o.domains } : {}) }]
      : undefined;
  let dollars = 0;
  let tokens = 0;
  // Lange Suchen kann der Server unterbrechen (pause_turn): dann mit der Antwort bisher fortsetzen
  for (let round = 0; round < 4; round++) {
    const res = await anthropicClient().beta.messages.create({
      model: cfg.model,
      max_tokens: 16000,
      // Lehnt Claude aus Sicherheitsgründen ab, antwortet ein passendes anderes Modell
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: o.effort },
      system: prompt.system,
      messages,
      ...(tools ? { tools } : {}),
    });
    tokens += res.usage.input_tokens + res.usage.output_tokens;
    if (price) dollars += res.usage.input_tokens * price.input + res.usage.output_tokens * price.output;
    if (res.stop_reason === "refusal") throw new AiRefused();
    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content });
      continue;
    }
    const text = res.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return { text, model: res.model, dollars: price ? dollars : null, tokens };
  }
  throw new Error(i18n.t.aiDialog.tooLong);
}

async function askOpenAiCompatible(cfg: AiConfig, prompt: AiPromptParts, image?: AiImage): Promise<AiReply> {
  // Nur mit Bild als Liste von Teilen – reiner Text als Zeichenkette passt zu jedem Dienst
  const content = image
    ? [
        { type: "text", text: prompt.user },
        { type: "image_url", image_url: { url: `data:${image.mediaType};base64,${image.data}` } },
      ]
    : prompt.user;
  const json = await openAiRequest(cfg, "chat/completions", {
    model: cfg.model,
    messages: [
      { role: "system", content: prompt.system },
      { role: "user", content },
    ],
  });
  const r = chatCompletionText(json);
  if (r.finish === "content_filter") throw new AiRefused();
  const tokens = r.inputTokens !== undefined && r.outputTokens !== undefined ? r.inputTokens + r.outputTokens : null;
  return { text: r.text, model: r.model || cfg.model, dollars: null, tokens };
}

/** Modelle, die der Schlüssel nutzen darf (für die Auswahl in den Einstellungen). */
export async function listModels(cfg: AiConfig): Promise<string[]> {
  try {
    if (cfg.provider === "anthropic") {
      const ids: string[] = [];
      for await (const m of anthropicClient().models.list({ limit: 100 })) ids.push(m.id);
      return ids;
    }
    return modelIdsFromList(await openAiRequest(cfg, "models"));
  } catch (e) {
    throw new Error(describeError(e, cfg));
  }
}

/** Fehlermeldung in der Sprache der Oberfläche. */
function describeError(e: unknown, cfg: AiConfig): string {
  const t = i18n.t.aiDialog;
  if (e instanceof AiRefused) return t.refused(cfg.short);
  const status = e instanceof AiHttpError ? e.status : e instanceof Anthropic.APIError ? (e.status ?? 0) : null;
  if (e instanceof Anthropic.APIConnectionError) {
    const cause = (e as { cause?: unknown }).cause;
    return isCmdError(cause) ? errorText(cause) : t.network(cfg.name);
  }
  if (status === 401 || status === 403) return t.keyRejected(cfg.name);
  if (status === 429) return t.rateLimited;
  if (status !== null && (e instanceof AiHttpError || e instanceof Anthropic.APIError)) return t.apiError(cfg.name, status, e.message);
  if (isCmdError(e)) return errorText(e);
  return e instanceof Error ? e.message : String(e);
}

/** Betrag in US-Dollar für die Anzeige („ca. 0,04 $“). */
export function formatDollars(dollars: number): string {
  return new Intl.NumberFormat(i18n.intl, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: dollars < 0.1 ? 3 : 2 }).format(dollars);
}
