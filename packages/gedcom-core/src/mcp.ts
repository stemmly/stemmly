/**
 * Stemmly als MCP-Server (Plan 6B): Claude Desktop und andere KI-Programme
 * lesen den geöffneten Stammbaum über Werkzeuge und schlagen Änderungen vor.
 *
 * Diese Datei beantwortet JSON-RPC-Nachrichten des Model Context Protocol
 * (initialize, tools/list, tools/call, ping) ohne eigenen Transport; die
 * Desktop-App reicht sie über einen lokalen Endpunkt durch.
 *
 * Grundsätze wie bei der übrigen KI-Unterstützung: Lebende Personen nur
 * anonymisiert (für sie selbst gibt es keinen Auszug, kein Foto), und
 * Änderungen nur als Vorschlag – sie erscheinen in Stemmly in der Vorschau
 * und werden erst übernommen, wenn der Nutzer zustimmt.
 */

import { localized } from "./i18n";
import { lifespanOf, mediaOf, nameOf, type GedcomModel } from "./model";
import { isImageMedia } from "./media-file";
import { allNameTexts } from "./names";
import { livingPersons } from "./privacy";
import { findGaps, gapLabels } from "./research";
import { checkPlausibility } from "./plausibility";
import { AI_EVENT_TAGS, AiAnswerError, aiContext, aiPackage, parseAiAnswer } from "./ai";
import type { ExchangePackage } from "./exchange-package";

export const MCP_PROTOCOL_VERSION = "2025-06-18";

export interface McpPhoto {
  /** Base64 ohne Präfix. */
  data: string;
  mimeType: string;
}

export interface McpContext {
  model: GedcomModel | null;
  appVersion: string;
  nowYear?: number;
  /** Öffnet Vorschläge in der Vorschau; liefert eine Fehlermeldung oder null. */
  openProposals(pkg: ExchangePackage): string | null;
  /** Lädt ein Foto (FILE-Wert) als Bild für die KI. */
  readPhoto(url: string): Promise<McpPhoto | null>;
  /** Protokoll: welches Werkzeug mit welchem Ziel aufgerufen wurde. */
  log?(tool: string, detail: string): void;
  /** Eigene Hinweise des Nutzers für die KI (Experten-Einstellungen). */
  instructions?: string;
  /** Abgeschaltete Werkzeuge (Experten-Einstellungen), z. B. `propose_changes` für reines Lesen. */
  disabledTools?: string[];
}

type Json = Record<string, unknown>;

const TEXT_DE = {
  noTree: "In Stemmly ist gerade kein Stammbaum geöffnet.",
  living: "Diese Person lebt vermutlich noch oder existiert nicht. Zu ihrem Schutz gibt Stemmly keine Angaben heraus.",
  hiddenLiving: (n: number) => `${n} vermutlich lebende ${n === 1 ? "Person ist" : "Personen sind"} ausgeblendet.`,
  noMatches: "Keine passenden Personen gefunden.",
  noGaps: "Keine Lücken gefunden.",
  noIssues: "Keine Prüfhinweise.",
  noPhoto: "Diese Person hat kein Foto mit dieser Nummer, oder das Foto lässt sich nicht lesen.",
  photoOf: (name: string, title: string, n: number, total: number) => `Foto ${n} von ${total} zu ${name}${title ? `: ${title}` : ""}`,
  proposed: (n: number) =>
    `${n} ${n === 1 ? "Vorschlag liegt" : "Vorschläge liegen"} in Stemmly zur Prüfung bereit. Übernommen wird erst, was der Nutzer dort annimmt; dabei erhalten die Angaben die Quelle „KI-Vorschlag (ungeprüft)“.`,
  errors: {
    noBlock: "Die Vorschläge fehlen.",
    invalidJson: "Die Vorschläge sind fehlerhaft.",
    wrongPerson: "Diese Person gibt es im Stammbaum nicht.",
    empty: "Kein gültiger Vorschlag. Erlaubt sind task, note, story und event (mit erlaubtem tag und Datum im GEDCOM-Format).",
  },
  unknownTool: (name: string) => `Unbekanntes Werkzeug: ${name}`,
  disabledTool: (name: string) => `Das Werkzeug ${name} ist in Stemmly abgeschaltet.`,
};

const TEXT_EN: typeof TEXT_DE = {
  noTree: "No family tree is currently open in Stemmly.",
  living: "This person is probably still alive or does not exist. To protect them, Stemmly does not hand out any details.",
  hiddenLiving: (n) => `${n} ${n === 1 ? "person who is" : "people who are"} probably alive ${n === 1 ? "is" : "are"} hidden.`,
  noMatches: "No matching people found.",
  noGaps: "No gaps found.",
  noIssues: "No warnings.",
  noPhoto: "This person has no photo with this number, or the photo cannot be read.",
  photoOf: (name, title, n, total) => `Photo ${n} of ${total} for ${name}${title ? `: ${title}` : ""}`,
  proposed: (n) =>
    `${n} ${n === 1 ? "suggestion is" : "suggestions are"} waiting for review in Stemmly. Nothing is imported until the user accepts it there; accepted details get the source “AI suggestion (unverified)”.`,
  errors: {
    noBlock: "The suggestions are missing.",
    invalidJson: "The suggestions are broken.",
    wrongPerson: "This person does not exist in the family tree.",
    empty: "No valid suggestion. Allowed are task, note, story and event (with an allowed tag and a date in GEDCOM format).",
  },
  unknownTool: (name) => `Unknown tool: ${name}`,
  disabledTool: (name) => `The tool ${name} is switched off in Stemmly.`,
};

const T = () => localized({ de: TEXT_DE, en: TEXT_EN });

const PERSON = { type: "string", description: 'Person ID as returned by search_people, e.g. "@I500004@".' };

/** Werkzeuge mit Beschreibung für das Modell (englisch, damit jedes Modell sie versteht). */
export const MCP_TOOLS = [
  {
    name: "search_people",
    description:
      "Search the family tree open in Stemmly by name (all name forms, also maiden and married names). Returns person IDs, names, life years and birthplace. People who are probably alive are hidden.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Name or part of a name." }, limit: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
      required: ["query"],
    },
  },
  {
    name: "read_person",
    description:
      "Read everything about one person: names, events with dates (also in GEDCOM form) and places, cited sources, notes, existing stories and open research tasks, parents, partners, children, siblings, research gaps and plausibility warnings. Living relatives appear anonymized.",
    inputSchema: { type: "object", properties: { person: PERSON }, required: ["person"] },
  },
  {
    name: "list_research_gaps",
    description: "List research gaps in the tree (missing birth, death, parents, places, sources, imprecise dates), people who are probably alive excluded.",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 200, default: 50 } } },
  },
  {
    name: "check_tree",
    description: "List plausibility warnings (for example a child born before its parents), people who are probably alive excluded.",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 200, default: 50 } } },
  },
  {
    name: "read_photo",
    description:
      "Get a photo or scanned document attached to a person as an image, for example to transcribe a certificate or church record entry. Not available for people who are probably alive.",
    inputSchema: {
      type: "object",
      properties: { person: PERSON, index: { type: "integer", minimum: 1, default: 1, description: "Number of the photo (1 = first)." } },
      required: ["person"],
    },
  },
  {
    name: "propose_changes",
    description:
      "Propose additions for one person. Nothing is written directly: the proposals open in Stemmly's review, the user accepts or rejects each one, and accepted details get the source “AI suggestion (unverified)”. Never invent facts – only propose events you can back with a source (give it in `source`). Dates in GEDCOM format (12 MAR 1850, ABT 1850, BEF 1900, BET 1850 AND 1855).",
    inputSchema: {
      type: "object",
      properties: {
        person: PERSON,
        proposals: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              type: { type: "string", enum: ["task", "note", "story", "event"] },
              text: { type: "string", description: "For task, note and story." },
              title: { type: "string", description: "For story." },
              tag: { type: "string", enum: AI_EVENT_TAGS, description: "For event." },
              date: { type: "string" },
              place: { type: "string" },
              detail: { type: "string", description: "For OCCU (occupation), RELI and similar." },
              source: {
                type: "object",
                properties: { title: { type: "string" }, page: { type: "string" }, text: { type: "string", description: "Transcription." } },
                required: ["title"],
              },
            },
            required: ["type"],
          },
        },
      },
      required: ["person", "proposals"],
    },
  },
] as const;

const text = (t: string, isError = false) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });
const limitOf = (v: unknown, def: number, max: number) => (typeof v === "number" && v >= 1 ? Math.min(Math.floor(v), max) : def);

async function callTool(name: string, args: Json, ctx: McpContext): Promise<Json> {
  const t = T();
  const model = ctx.model;
  if (!model) return text(t.noTree, true);
  const living = livingPersons(model, { nowYear: ctx.nowYear });
  const person = typeof args.person === "string" ? args.person.trim() : "";
  switch (name) {
    case "search_people": {
      const terms = String(args.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      ctx.log?.(name, terms.join(" "));
      const hits = [...model.individuals.values()].filter((p) => {
        const all = allNameTexts(p).join(" ").toLowerCase();
        return terms.length > 0 && terms.every((x) => all.includes(x));
      });
      const shown = hits.filter((p) => !living.has(p.xref!)).slice(0, limitOf(args.limit, 25, 100));
      const hidden = hits.filter((p) => living.has(p.xref!)).length;
      const lines = shown.map((p) => {
        const birth = p.children.find((c) => c.tag === "BIRT" || c.tag === "CHR");
        const place = birth?.children.find((c) => c.tag === "PLAC")?.value;
        return `${p.xref} – ${nameOf(p).full}${lifespanOf(p) ? ` (${lifespanOf(p)})` : ""}${place ? ` – ${place}` : ""}`;
      });
      if (hidden) lines.push(t.hiddenLiving(hidden));
      return text(lines.length ? lines.join("\n") : t.noMatches);
    }
    case "read_person": {
      ctx.log?.(name, person);
      const ctxText = aiContext(model, person, { nowYear: ctx.nowYear });
      return ctxText ? text(ctxText) : text(t.living, true);
    }
    case "list_research_gaps": {
      ctx.log?.(name, "");
      const labels = gapLabels();
      const gaps = findGaps(model, ctx.nowYear).filter((g) => !living.has(g.xref)).slice(0, limitOf(args.limit, 50, 200));
      const lines = gaps.map((g) => {
        const p = model.individual(g.xref);
        return `${g.xref} – ${p ? nameOf(p).full : "?"}: ${labels[g.category].title}${g.detail ? ` (${g.detail})` : ""}`;
      });
      return text(lines.length ? lines.join("\n") : t.noGaps);
    }
    case "check_tree": {
      ctx.log?.(name, "");
      const issues = checkPlausibility(model, ctx.nowYear ? { now: ctx.nowYear } : {})
        .filter((i) => !living.has(i.xref) && !(i.otherXref && living.has(i.otherXref)))
        .slice(0, limitOf(args.limit, 50, 200));
      const lines = issues.map((i) => `${i.xref} – ${nameOf(model.individual(i.xref)!).full}: ${i.message}`);
      return text(lines.length ? lines.join("\n") : t.noIssues);
    }
    case "read_photo": {
      ctx.log?.(name, person);
      const p = model.individual(person);
      if (!p || living.has(person)) return text(t.living, true);
      const media = mediaOf(p, model).filter((m) => isImageMedia(m.url, m.form));
      const n = limitOf(args.index, 1, Math.max(1, media.length));
      const m = media[n - 1];
      const photo = m ? await ctx.readPhoto(m.url) : null;
      if (!m || !photo) return text(t.noPhoto, true);
      return {
        content: [
          { type: "text", text: t.photoOf(nameOf(p).full, m.title ?? "", n, media.length) },
          { type: "image", data: photo.data, mimeType: photo.mimeType },
        ],
      };
    }
    case "propose_changes": {
      ctx.log?.(name, person);
      if (!model.individual(person)) return text(t.errors.wrongPerson, true);
      if (living.has(person)) return text(t.living, true);
      try {
        const answer = parseAiAnswer(JSON.stringify({ stemmly: 1, person, proposals: args.proposals ?? [] }), person);
        const failed = ctx.openProposals(aiPackage(model, answer, { now: new Date() }));
        return failed ? text(failed, true) : text(t.proposed(answer.proposals.length));
      } catch (e) {
        return text(e instanceof AiAnswerError ? t.errors[e.code] : String(e), true);
      }
    }
    default:
      return text(t.unknownTool(name), true);
  }
}

/**
 * Beantwortet eine JSON-RPC-Nachricht. null bei Benachrichtigungen (ohne
 * `id`), die keine Antwort bekommen.
 */
export async function handleMcpMessage(message: unknown, ctx: McpContext): Promise<Json | null> {
  const m = (message && typeof message === "object" ? message : {}) as Json;
  const id = m.id;
  if (id === undefined || id === null) return null;
  const reply = (result: Json) => ({ jsonrpc: "2.0", id, result });
  const fail = (code: number, msg: string) => ({ jsonrpc: "2.0", id, error: { code, message: msg } });
  const params = (m.params && typeof m.params === "object" ? m.params : {}) as Json;
  switch (m.method) {
    case "initialize":
      return reply({
        protocolVersion: typeof params.protocolVersion === "string" ? params.protocolVersion : MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "stemmly", title: "Stemmly", version: ctx.appVersion },
        instructions:
          "Stemmly is a family history program. Use search_people and read_person to look things up, and propose_changes to suggest additions – the user reviews every suggestion in Stemmly. Never invent people, dates or places; mark assumptions as such. Living people are anonymized for privacy." +
          (ctx.instructions?.trim() ? `\n\nAdditional notes from the user:\n${ctx.instructions.trim()}` : ""),
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: MCP_TOOLS.filter((t) => !ctx.disabledTools?.includes(t.name)) as unknown as Json[] });
    case "tools/call": {
      const name = typeof params.name === "string" ? params.name : "";
      const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Json;
      if (ctx.disabledTools?.includes(name)) return reply({ content: [{ type: "text", text: T().disabledTool(name) }], isError: true });
      return reply(await callTool(name, args, ctx));
    }
    default:
      return fail(-32601, `Method not found: ${String(m.method)}`);
  }
}
