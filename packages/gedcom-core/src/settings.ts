/**
 * Baum-Einstellungen: Daten pro Baum, die nicht ins GEDCOM gehören
 * („geprüft“-Markierungen, Prüfgrenzen, ignorierte Duplikate …). Web-App:
 * Tabelle `tree_settings`; Desktop: Begleitdatei `<datei>.ged.stammbaum.json`.
 *
 * Unbekannte Schlüssel (von neueren Programmversionen) bleiben erhalten.
 */

import { normalizeFilters, type PersonFilter } from "./filters";

export const TREE_SETTINGS_SCHEMA = 1;

export interface PlausibilitySettings {
  /** Abweichende Grenzwerte (Schlüssel aus `PlausibilityLimits`). */
  limits: Record<string, number>;
  /** Regeln, die abweichend vom Standard ein-/ausgeschaltet sind. */
  enabled: Record<string, boolean>;
}

export interface PrivacySettings {
  /** Lebende anonymisieren oder ganz ausblenden. */
  viewerMode: "anonymize" | "remove";
  /** Was vom Namen bleibt (siehe `LivingNameMode`). */
  nameMode: "surname" | "replace" | "full";
  /** Jünger als so viele Jahre ohne Tod → gilt als lebend. */
  years: number;
}

export const DEFAULT_PRIVACY: PrivacySettings = { viewerMode: "anonymize", nameMode: "surname", years: 100 };

/** Markierung für Personen, z. B. „Forschung offen“ (Plan 4.5). */
export interface PersonTag {
  id: string;
  name: string;
  /** CSS-Farbe, z. B. "#b8860b". */
  color: string;
}

export interface TagSettings {
  defs: PersonTag[];
  /** Xref → Ids der Markierungen. */
  assigned: Record<string, string[]>;
}

export interface TreeSettings {
  schema: number;
  /** Als „geprüft“ markierte Plausibilitätsbefunde (Schlüssel aus `issueKey`). */
  checkedIssues: string[];
  /** Prüfregeln und Grenzwerte (Plan 1.6). */
  plausibility: PlausibilitySettings;
  /** Duplikatsuche (Plan 2.2): ignorierte Paare (`duplicateKey`) und Schwelle. */
  duplicates: { ignored: string[]; threshold?: number };
  /** Datenschutz-Sicht für Leser ohne Freigabe für Lebende (Plan 2.3). */
  privacy: PrivacySettings;
  /** Beim Bearbeiten `CHAN` (Änderungsdatum) setzen (Plan 4.4); Standard: ja. */
  changeDates: boolean;
  /** Gespeicherte Personenfilter (Plan 4.1). */
  filters: PersonFilter[];
  /** Markierungen für Personen (Plan 4.5). */
  tags: TagSettings;
  /** Weitere, hier (noch) nicht bekannte Schlüssel. */
  [key: string]: unknown;
}

export function defaultTreeSettings(): TreeSettings {
  return {
    schema: TREE_SETTINGS_SCHEMA,
    checkedIssues: [],
    plausibility: { limits: {}, enabled: {} },
    duplicates: { ignored: [] },
    privacy: { ...DEFAULT_PRIVACY },
    changeDates: true,
    filters: [],
    tags: { defs: [], assigned: {} },
  };
}

const stringArray = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : [];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

function numberRecord(v: unknown): Record<string, number> {
  if (!isRecord(v)) return {};
  return Object.fromEntries(
    Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1])),
  );
}

function booleanRecord(v: unknown): Record<string, boolean> {
  if (!isRecord(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, boolean] => typeof e[1] === "boolean"));
}

function normalizePrivacy(v: unknown): PrivacySettings {
  const p = isRecord(v) ? v : {};
  return {
    viewerMode: p.viewerMode === "remove" ? "remove" : "anonymize",
    nameMode: p.nameMode === "replace" || p.nameMode === "full" ? p.nameMode : "surname",
    years: typeof p.years === "number" && p.years >= 50 && p.years <= 130 ? Math.round(p.years) : DEFAULT_PRIVACY.years,
  };
}

function normalizeDuplicates(v: unknown): TreeSettings["duplicates"] {
  const d = isRecord(v) ? v : {};
  const t = d.threshold;
  return {
    ignored: stringArray(d.ignored),
    ...(typeof t === "number" && Number.isFinite(t) && t >= 0 && t <= 100 ? { threshold: t } : {}),
  };
}

function normalizeTags(v: unknown): TagSettings {
  const t = isRecord(v) ? v : {};
  const defs = Array.isArray(t.defs)
    ? t.defs.filter(
        (d): d is PersonTag => isRecord(d) && typeof d.id === "string" && typeof d.name === "string" && typeof d.color === "string",
      ).map((d) => ({ id: d.id, name: d.name, color: d.color }))
    : [];
  const ids = new Set(defs.map((d) => d.id));
  const assigned: Record<string, string[]> = {};
  if (isRecord(t.assigned)) {
    for (const [x, list] of Object.entries(t.assigned)) {
      const valid = stringArray(list).filter((id) => ids.has(id));
      if (valid.length) assigned[x] = valid;
    }
  }
  return { defs, assigned };
}

/** Liest beliebige (auch fehlerhafte oder ältere) Daten als gültige Einstellungen. */
export function normalizeTreeSettings(raw: unknown): TreeSettings {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    ...obj,
    schema: TREE_SETTINGS_SCHEMA,
    checkedIssues: stringArray(obj.checkedIssues),
    plausibility: {
      limits: numberRecord(isRecord(obj.plausibility) ? obj.plausibility.limits : undefined),
      enabled: booleanRecord(isRecord(obj.plausibility) ? obj.plausibility.enabled : undefined),
    },
    duplicates: normalizeDuplicates(obj.duplicates),
    privacy: normalizePrivacy(obj.privacy),
    changeDates: obj.changeDates !== false,
    filters: normalizeFilters(obj.filters),
    tags: normalizeTags(obj.tags),
  };
}

/** Teiländerung: oberste Schlüssel werden ersetzt (wie `jsonb ||` auf dem Server). */
export function mergeTreeSettings(base: TreeSettings, patch: Partial<TreeSettings>): TreeSettings {
  return normalizeTreeSettings({ ...base, ...patch });
}
