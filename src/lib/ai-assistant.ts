/**
 * Eingebauter KI-Assistent mit eigenem Schlüssel (Plan 6C, nur Desktop):
 * schickt den Text aus `aiPrompt` (gleiche Aufgaben und gleiches
 * Antwortformat wie „Für KI kopieren“) mit dem offiziellen Anthropic-SDK an
 * Claude. Der API-Schlüssel liegt im Schlüsselbund des Systems; die Anfragen
 * laufen über den Rust-Befehl `ai_fetch`, der ihn einsetzt – die Webansicht
 * sieht ihn nie.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { AiTask } from "@stemmly/gedcom-core";
import { desktop, errorText, isCmdError } from "./platform/desktop";
import { i18n } from "./i18n.svelte";

export const AI_MODEL = "claude-opus-5-5";
export const AI_MODEL_NAME = "Claude Opus 5.5";
/** Preise in US-Dollar je Token (Claude Opus 5.5: 4 $ / 20 $ je Million). */
const PRICE_INPUT = 4 / 1_000_000;
const PRICE_OUTPUT = 20 / 1_000_000;
/** Übliche Länge einer Antwort samt Denken (Token), für die Schätzung. */
const TYPICAL_OUTPUT: Record<AiTask, number> = { research: 4000, issues: 3000, story: 3000, transcribe: 3500 };

/** `fetch` für das SDK: über den Rust-Teil, der nur api.anthropic.com erlaubt und den Schlüssel einsetzt. */
const viaDesktop: typeof fetch = async (input, init) => {
  const req = new Request(input, init);
  const body = new Uint8Array(await req.arrayBuffer());
  const headers: [string, string][] = [];
  req.headers.forEach((value, name) => headers.push([name, value]));
  const res = await desktop.aiFetch(req.url, req.method, headers, body);
  return new Response(res.body, { status: res.status, headers: res.headers });
};

function client(): Anthropic {
  return new Anthropic({
    // Platzhalter: den echten Schlüssel setzt der Rust-Teil ein
    apiKey: "stemmly-keychain",
    fetch: viaDesktop,
    dangerouslyAllowBrowser: true,
    maxRetries: 2,
    timeout: 10 * 60 * 1000,
  });
}

export interface AiImage {
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  /** Base64 ohne Präfix. */
  data: string;
}

function content(prompt: string, image?: AiImage): Anthropic.Beta.Messages.BetaContentBlockParam[] {
  const blocks: Anthropic.Beta.Messages.BetaContentBlockParam[] = [];
  if (image) blocks.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
  blocks.push({ type: "text", text: prompt });
  return blocks;
}

/** Geschätzte Kosten in US-Dollar: Eingabe gezählt, Antwort typisch. */
export async function estimateCost(prompt: string, task: AiTask, image?: AiImage): Promise<{ inputTokens: number; dollars: number }> {
  const res = await client().beta.messages.countTokens({ model: AI_MODEL, messages: [{ role: "user", content: content(prompt, image) }] });
  return { inputTokens: res.input_tokens, dollars: res.input_tokens * PRICE_INPUT + TYPICAL_OUTPUT[task] * PRICE_OUTPUT };
}

export interface AiReply {
  text: string;
  /** Modell, das geantwortet hat (bei einer Ausweichantwort ein anderes). */
  model: string;
  dollars: number;
}

export class AiRefused extends Error {}

/**
 * Fragt Claude. Bei „Rechercheplan“ darf Claude im Internet suchen (bis zu
 * fünf Suchen, mit Quellenangaben). Wirft mit lesbarem Text.
 */
export async function askClaude(prompt: string, task: AiTask, image?: AiImage): Promise<AiReply> {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: content(prompt, image) }];
  const tools: Anthropic.Beta.Messages.BetaToolUnion[] | undefined =
    task === "research" ? [{ type: "web_search_20260318", name: "web_search", max_uses: 5 }] : undefined;
  let dollars = 0;
  try {
    // Lange Suchen kann der Server unterbrechen (pause_turn): dann mit der Antwort bisher fortsetzen
    for (let round = 0; round < 4; round++) {
      const res = await client().beta.messages.create({
        model: AI_MODEL,
        max_tokens: 16000,
        // Lehnt Claude aus Sicherheitsgründen ab, antwortet ein passendes anderes Modell
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: task === "story" ? "medium" : "high" },
        messages,
        ...(tools ? { tools } : {}),
      });
      dollars += res.usage.input_tokens * PRICE_INPUT + res.usage.output_tokens * PRICE_OUTPUT;
      if (res.stop_reason === "refusal") throw new AiRefused(i18n.t.aiDialog.refused);
      if (res.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: res.content });
        continue;
      }
      const text = res.content
        .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      return { text, model: res.model, dollars };
    }
    throw new Error(i18n.t.aiDialog.tooLong);
  } catch (e) {
    throw new Error(describeError(e));
  }
}

/** Fehlermeldung in der Sprache der Oberfläche. */
function describeError(e: unknown): string {
  const t = i18n.t.aiDialog;
  if (e instanceof AiRefused) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return t.keyRejected;
  if (e instanceof Anthropic.PermissionDeniedError) return t.keyRejected;
  if (e instanceof Anthropic.RateLimitError) return t.rateLimited;
  if (e instanceof Anthropic.APIConnectionError) {
    const cause = (e as { cause?: unknown }).cause;
    return isCmdError(cause) ? errorText(cause) : t.network;
  }
  if (e instanceof Anthropic.APIError) return t.apiError(e.status ?? 0, e.message);
  if (isCmdError(e)) return errorText(e);
  return e instanceof Error ? e.message : String(e);
}

/** Betrag in US-Dollar für die Anzeige („ca. 0,04 $“). */
export function formatDollars(dollars: number): string {
  return new Intl.NumberFormat(i18n.intl, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: dollars < 0.1 ? 3 : 2 }).format(dollars);
}
