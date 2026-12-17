/**
 * Experten-Einstellungen: Forschungsländer und eigene Suchziele, eigene
 * KI-Anweisungen und Aufgaben, Feineinstellungen für Claude und MCP. Sie
 * wirken nur, solange „Erweiterte Einstellungen“ eingeschaltet ist – aus
 * heißt: Stemmly verhält sich wie ohne sie, die Werte bleiben aber erhalten.
 * Dazu Export und Import als kleine JSON-Datei (ohne Schlüssel).
 */
import {
  AI_TASKS,
  customSearchTarget,
  searchTemplateError,
  type AiCustomization,
  type AiCustomTask,
  type AiTask,
  type CustomSearchTargetDef,
  type SearchTarget,
  type SearchTargetOptions,
} from "@stemmly/gedcom-core";
import { AI_EFFORTS, PREF_DEFAULTS, type AiEffort, type Prefs } from "./prefs.svelte";
import { AI_PROVIDERS, type AiProviderId } from "./ai-providers";

/** Werte, die nur mit eingeschalteten Experten-Einstellungen gelten. */
export const EXPERT_KEYS = [
  "researchCountries",
  "shownSearchTargets",
  "customSearchTargets",
  "aiInstructions",
  "aiTaskTexts",
  "aiCustomTasks",
  "aiEffort",
  "aiWebSearches",
  "aiWebSearchRestrict",
  "aiCostWarning",
  "mcpDisabledTools",
] as const satisfies readonly (keyof Prefs)[];
export type ExpertKey = (typeof EXPERT_KEYS)[number];
export type ExpertValues = Pick<Prefs, ExpertKey>;

/** Die wirksamen Werte: eigene bei eingeschalteten Experten-Einstellungen, sonst die Vorgaben. */
export function expertValues(p: Prefs): ExpertValues {
  const src = p.advancedSettings ? p : PREF_DEFAULTS;
  return Object.fromEntries(EXPERT_KEYS.map((k) => [k, src[k]])) as unknown as ExpertValues;
}

/** Weicht der Wert von der Vorgabe ab? (Markierung „geändert“.) */
export function isChanged(p: Prefs, key: ExpertKey): boolean {
  return JSON.stringify(p[key]) !== JSON.stringify(PREF_DEFAULTS[key]);
}

// --- Suchziele ------------------------------------------------------------------

export function customTargets(p: Prefs): SearchTarget[] {
  return expertValues(p)
    .customSearchTargets.filter((d) => !searchTemplateError(d.url))
    .map(customSearchTarget);
}

/** Optionen für `orderedSearchTargets` (Menü und Einstellungen). */
export function searchTargetOptions(p: Prefs): Omit<SearchTargetOptions, "hidden"> {
  const e = expertValues(p);
  return { countries: e.researchCountries, shown: e.shownSearchTargets, custom: customTargets(p) };
}

/** Rechner für die Beschränkung der Internetsuche (ohne „www.“, ohne Doppelte). */
export function searchDomains(targets: SearchTarget[]): string[] {
  return [...new Set(targets.map((t) => t.host.replace(/^www\./, "").replace(/:\d+$/, "")).filter(Boolean))];
}

// --- KI ---------------------------------------------------------------------------

/** Kennung einer Aufgabe im Dialog: eingebaut oder `custom:<id>`. */
export type AiTaskId = AiTask | `custom:${string}`;

export interface AiTaskChoice {
  id: AiTaskId;
  /** Eigene Aufgabe: Name und Text; eingebaut: undefined (Texte aus der Übersetzung). */
  custom?: AiCustomTask;
  /** Verhalten (Internetsuche, Bild, Aufwand) wie diese eingebaute Aufgabe. */
  base: AiTask;
}

/** Aufgaben für den Dialog: die eingebauten, dann die eigenen. */
export function aiTaskChoices(p: Prefs): AiTaskChoice[] {
  return [
    ...AI_TASKS.map((t): AiTaskChoice => ({ id: t, base: t })),
    ...expertValues(p)
      .aiCustomTasks.filter((c) => c.label.trim() && c.text.trim())
      .map((c): AiTaskChoice => ({ id: `custom:${c.id}`, custom: c, base: c.base })),
  ];
}

/** Eigene Hinweise und Aufgabentext für eine Aufgabe. */
export function aiCustomizationFor(p: Prefs, choice: AiTaskChoice): AiCustomization {
  const e = expertValues(p);
  const taskText = choice.custom ? choice.custom.text : e.aiTaskTexts[choice.base];
  return { instructions: e.aiInstructions.trim() || undefined, taskText: taskText?.trim() || undefined };
}

/** Denkaufwand für Claude: eigene Wahl oder je nach Aufgabe. */
export function aiEffortFor(p: Prefs, base: AiTask): Exclude<AiEffort, "auto"> {
  const e = expertValues(p).aiEffort;
  return e === "auto" ? (base === "story" ? "medium" : "high") : e;
}

// --- Export und Import --------------------------------------------------------------

export const PROFILE_FORMAT = "stemmly-settings";

/** Was in die Datei kommt: Experten-Werte, Sichtbarkeit der Suchziele, Anbieter und Modelle – nie Schlüssel. */
const PROFILE_KEYS = [...EXPERT_KEYS, "hiddenSearchTargets", "aiProvider", "aiModels"] as const;
type ProfileValues = Pick<Prefs, (typeof PROFILE_KEYS)[number]>;

export function exportProfile(p: Prefs, now = new Date()): string {
  const settings = Object.fromEntries(PROFILE_KEYS.map((k) => [k, p[k]]));
  return JSON.stringify({ format: PROFILE_FORMAT, version: 1, exported: now.toISOString(), settings }, null, 2) + "\n";
}

export class ProfileError extends Error {}

const isStr = (v: unknown): v is string => typeof v === "string";
const strList = (v: unknown, max = 200): string[] | undefined =>
  Array.isArray(v) && v.length <= max && v.every(isStr) ? v.map((s) => s.slice(0, 200)) : undefined;
const text = (v: unknown, max: number): string | undefined => (isStr(v) ? v.slice(0, max) : undefined);
const newId = () => Math.random().toString(36).slice(2, 10);

function targetDef(v: unknown): CustomSearchTargetDef | undefined {
  const r = v as Partial<CustomSearchTargetDef> | null;
  if (!r || !isStr(r.url) || searchTemplateError(r.url) || (r.kind !== "person" && r.kind !== "place")) return undefined;
  return { id: isStr(r.id) && /^[\w-]{1,40}$/.test(r.id) ? r.id : newId(), name: text(r.name, 80) ?? "", url: r.url.slice(0, 2000), kind: r.kind };
}

function customTask(v: unknown): AiCustomTask | undefined {
  const r = v as Partial<AiCustomTask> | null;
  if (!r || !isStr(r.label) || !isStr(r.text) || !AI_TASKS.includes(r.base as AiTask)) return undefined;
  return { id: isStr(r.id) && /^[\w-]{1,40}$/.test(r.id) ? r.id : newId(), label: r.label.slice(0, 80), text: r.text.slice(0, 5000), base: r.base as AiTask };
}

/**
 * Liest eine exportierte Datei. Liefert nur gültige Werte (Unbekanntes und
 * Fehlerhaftes wird übergangen); wirft bei einer fremden Datei.
 */
export function importProfile(json: string): Partial<ProfileValues> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ProfileError("invalid");
  }
  const r = raw as { format?: unknown; version?: unknown; settings?: unknown };
  if (r?.format !== PROFILE_FORMAT || typeof r.settings !== "object" || r.settings === null) throw new ProfileError("invalid");
  if (typeof r.version !== "number" || r.version > 1) throw new ProfileError("newer");
  const s = r.settings as Record<string, unknown>;
  const out: Partial<ProfileValues> = {};
  const countries = strList(s.researchCountries, 50)?.filter((c) => /^[A-Z]{2}$/.test(c));
  if (countries) out.researchCountries = countries;
  const shown = strList(s.shownSearchTargets);
  if (shown) out.shownSearchTargets = shown;
  const hidden = strList(s.hiddenSearchTargets);
  if (hidden) out.hiddenSearchTargets = hidden;
  if (Array.isArray(s.customSearchTargets)) out.customSearchTargets = s.customSearchTargets.slice(0, 50).map(targetDef).filter((d) => !!d);
  const instr = text(s.aiInstructions, 5000);
  if (instr !== undefined) out.aiInstructions = instr;
  if (s.aiTaskTexts && typeof s.aiTaskTexts === "object") {
    const t: Partial<Record<AiTask, string>> = {};
    for (const k of AI_TASKS) {
      const v = text((s.aiTaskTexts as Record<string, unknown>)[k], 5000);
      if (v?.trim()) t[k] = v;
    }
    out.aiTaskTexts = t;
  }
  if (Array.isArray(s.aiCustomTasks)) out.aiCustomTasks = s.aiCustomTasks.slice(0, 30).map(customTask).filter((d) => !!d);
  if (AI_EFFORTS.includes(s.aiEffort as AiEffort)) out.aiEffort = s.aiEffort as AiEffort;
  if (typeof s.aiWebSearches === "number" && Number.isInteger(s.aiWebSearches) && s.aiWebSearches >= 0 && s.aiWebSearches <= 10) out.aiWebSearches = s.aiWebSearches;
  if (typeof s.aiWebSearchRestrict === "boolean") out.aiWebSearchRestrict = s.aiWebSearchRestrict;
  if (typeof s.aiCostWarning === "number" && s.aiCostWarning >= 0 && s.aiCostWarning <= 100) out.aiCostWarning = s.aiCostWarning;
  const tools = strList(s.mcpDisabledTools, 20);
  if (tools) out.mcpDisabledTools = tools;
  if (AI_PROVIDERS.some((p) => p.id === s.aiProvider)) out.aiProvider = s.aiProvider as AiProviderId;
  if (s.aiModels && typeof s.aiModels === "object") {
    const m: Partial<Record<AiProviderId, string>> = {};
    for (const p of AI_PROVIDERS) {
      const v = text((s.aiModels as Record<string, unknown>)[p.id], 200);
      if (v?.trim()) m[p.id] = v.trim();
    }
    out.aiModels = m;
  }
  return out;
}

/** Neue Kennung für ein eigenes Suchziel bzw. eine eigene Aufgabe. */
export const newExpertId = newId;
