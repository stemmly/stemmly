/**
 * KI-Unterstützung (Plan 6): Auszug einer Person für eine KI, Aufgaben-
 * Prompts, festes Antwortformat und die Übernahme der Vorschläge als
 * Änderungspaket – die Vorschläge laufen durch dieselbe Vorschau wie ein
 * Paket von Verwandten und erhalten die Quelle „KI-Vorschlag (ungeprüft)“.
 *
 * Grundsätze: Die KI schreibt nie direkt in den Stammbaum. Lebende Personen
 * erscheinen nur anonymisiert, eine lebende Hauptperson gar nicht.
 */

import { getLocale, localized } from "./i18n";
import { parseGedcom, type GedcomNode } from "./parser";
import {
  GedcomModel,
  citationsOf,
  eventsOf,
  lifespanOf,
  nameOf,
  notesOf,
  sexLabels,
  sexOf,
  type EventInfo,
} from "./model";
import { livingPersons, privatize } from "./privacy";
import { findGaps, gapLabels } from "./research";
import { checkPlausibility } from "./plausibility";
import { storiesOf, storyPlainText, addStory } from "./stories";
import { tasksOf, addTask } from "./tasks";
import { addEvent, makeNode, insertChild, setEventFields, setNodeText } from "./edit";
import { addCitation, createSource } from "./sources";
import { serializeGedcom } from "./serializer";
import { namesOf } from "./names";
import { isValidGedcomDate } from "./dates";
import { EXCHANGE_FORMAT, exchangeVersionFor, type ExchangePackage } from "./exchange-package";

export type AiTask = "research" | "issues" | "story" | "transcribe";
export const AI_TASKS: AiTask[] = ["research", "issues", "story", "transcribe"];

/** Ereignisse, die eine KI vorschlagen darf (Personenereignisse mit klarer Bedeutung). */
export const AI_EVENT_TAGS = ["BIRT", "CHR", "BAPM", "CONF", "DEAT", "BURI", "CREM", "OCCU", "RESI", "EMIG", "IMMI", "NATU", "CENS", "EDUC", "RELI"];

export interface AiOptions {
  /** Aktuelles Jahr (Lebend-Erkennung, Tests). */
  nowYear?: number;
}

/** Eigene Anpassungen der Anweisungen (Experten-Einstellungen). */
export interface AiCustomization {
  /** Zusätzliche Hinweise des Nutzers, an die festen Regeln angehängt. */
  instructions?: string;
  /** Eigener Aufgabentext statt des eingebauten; `{name}` steht für die Person. */
  taskText?: string;
}

/** Eine eigene Aufgabe (Experten-Einstellungen): Name, Text und die eingebaute Aufgabe, deren Verhalten sie übernimmt. */
export interface AiCustomTask {
  id: string;
  label: string;
  /** Aufgabentext; `{name}` steht für die Person. */
  text: string;
  /** Verhalten wie diese Aufgabe (Internetsuche beim Rechercheplan, Bild beim Transkribieren). */
  base: AiTask;
}

const TEXT_DE = {
  intro:
    "Du hilfst mir bei der Ahnenforschung. Unten steht ein Auszug aus meinem Stammbaum (erstellt mit dem Programm Stemmly). Lebende Personen sind darin anonymisiert.",
  task: {
    research: (n: string) =>
      `Erstelle einen Rechercheplan für ${n}: Welche Quellen (Kirchenbücher, Standesamtsregister, Archive, Online-Datenbanken) könnten die Lücken schließen, wo liegen sie vermutlich (zuständige Pfarrei bzw. zuständiges Standesamt zur damaligen Zeit), und wonach soll ich dort suchen? Schlage die wichtigsten Schritte als Aufgaben vor.`,
    issues: (n: string) =>
      `Erkläre die Unstimmigkeiten und Lücken bei ${n}: Was könnte dahinterstecken (zum Beispiel Lesefehler, Namensgleichheit, Kalenderumstellung, zwei verschiedene Personen), und wie kann ich es prüfen? Schlage Prüfschritte als Aufgaben vor. Ändere keine Angaben ohne Beleg.`,
    story: (n: string) =>
      `Schreibe den Entwurf einer Lebensgeschichte von ${n} (300 bis 600 Wörter), nur aus den Angaben im Auszug. Die Zeitgeschichte darfst du allgemein einordnen, aber erfinde keine Erlebnisse, Gefühle oder Begegnungen. Gib den Text als Vorschlag vom Typ „story“ mit passendem Titel zurück.`,
    transcribe: (n: string) =>
      `Ich füge ein Bild einer Urkunde oder eines Kirchenbucheintrags bei, das ${n} betrifft. Transkribiere den Text buchstabengetreu (unsichere Stellen in eckigen Klammern mit Fragezeichen), übersetze ihn, falls nötig, und nenne, welche Ereignisse für ${n} daraus hervorgehen. Gib diese Ereignisse als Vorschläge vom Typ „event“ zurück, jeweils mit „source“ (title: Art und Ort der Quelle, page: Fundstelle, soweit erkennbar, text: deine Transkription).`,
  },
  rules: [
    "Erfinde keine Personen, Daten oder Orte. Was weder aus dem Auszug noch aus einer genannten Quelle folgt, kennzeichne als Vermutung.",
    "Nenne Archive, Kirchenbücher und Online-Angebote nur, wenn du sicher bist, dass es sie gibt.",
    "Antworte auf Deutsch.",
  ],
  format: "Gib zuerst deine Antwort als Text. Schließe mit genau einem Block in diesem Format, damit ich die Vorschläge in Stemmly übernehmen kann:",
  kinds: [
    '{"type": "task", "text": "…"} – eine Rechercheaufgabe',
    '{"type": "event", "tag": "BIRT", "date": "12 MAR 1850", "place": "…", "source": {"title": "…", "page": "…", "text": "…"}} – nur mit Beleg',
    '{"type": "note", "text": "…"} – eine Notiz zur Person',
    '{"type": "story", "title": "…", "text": "…"} – eine Geschichte',
  ],
  dates: "Datumsangaben im GEDCOM-Format, zum Beispiel 12 MAR 1850, ABT 1850, BEF 1900, BET 1850 AND 1855.",
  tags: "Erlaubte Ereignisse: BIRT Geburt, CHR Taufe, CONF Konfirmation, DEAT Tod, BURI Bestattung, OCCU Beruf (Bezeichnung in „detail“), RESI Wohnort, EMIG Auswanderung, IMMI Einwanderung, NATU Einbürgerung, CENS Volkszählung, EDUC Ausbildung, RELI Religion (in „detail“).",
  empty: 'Gibt es nichts zu übernehmen, schreibe "proposals": [].',
  extraInstructions: "Zusätzliche Hinweise von mir:",
  excerpt: "Auszug",
  person: "Person",
  id: "Kennung",
  sex: "Geschlecht",
  otherNames: "Weitere Namen",
  events: "Ereignisse",
  source: "Quelle",
  gedcom: "GEDCOM",
  notes: "Notizen",
  stories: "Vorhandene Geschichten",
  tasks: "Offene Aufgaben",
  parents: "Eltern",
  father: "Vater",
  mother: "Mutter",
  parent: "Elternteil",
  families: "Partner und Kinder",
  marriage: "Heirat",
  partnerUnknown: "Partner unbekannt",
  children: "Kinder",
  siblings: "Geschwister",
  gaps: "Lücken",
  issues: "Prüfhinweise",
  none: "keine",
  sender: "KI-Vorschlag",
  sourceTitle: "KI-Vorschlag (ungeprüft)",
  sourceNote: (model: string, date: string) =>
    `Von einer KI vorgeschlagen${model ? ` (${model})` : ""} und in Stemmly übernommen am ${date}. Ungeprüft: bitte am Original belegen.`,
  reviewNote: (model: string, date: string) =>
    `Vorschläge einer KI${model ? ` (${model})` : ""} vom ${date} – ungeprüft. Übernimm nur, was du am Original belegen kannst.`,
};

const TEXT_EN: typeof TEXT_DE = {
  intro:
    "You are helping me with family history research. Below is an excerpt from my family tree (made with the program Stemmly). Living people are anonymized.",
  task: {
    research: (n) =>
      `Draw up a research plan for ${n}: which sources (church records, civil registers, archives, online databases) could fill the gaps, where are they likely to be (the parish or registry office responsible at the time), and what should I look for there? Suggest the main steps as tasks.`,
    issues: (n) =>
      `Explain the inconsistencies and gaps for ${n}: what might be behind them (for example misreadings, people with the same name, calendar changes, two different people), and how can I check? Suggest the checks as tasks. Do not change any details without evidence.`,
    story: (n) =>
      `Write a draft life story of ${n} (300 to 600 words), using only the details in the excerpt. You may place it in its historical context in general terms, but do not invent experiences, feelings or encounters. Return the text as a proposal of type "story" with a fitting title.`,
    transcribe: (n) =>
      `I am attaching an image of a certificate or church record entry concerning ${n}. Transcribe the text letter by letter (uncertain parts in square brackets with a question mark), translate it if necessary, and state which events for ${n} it shows. Return these events as proposals of type "event", each with "source" (title: type and place of the source, page: reference as far as visible, text: your transcription).`,
  },
  rules: [
    "Do not invent people, dates or places. Mark anything that follows neither from the excerpt nor from a source you name as an assumption.",
    "Only name archives, church records and websites if you are sure they exist.",
    "Answer in English.",
  ],
  format: "First give your answer as text. End with exactly one block in this format so that I can import the proposals into Stemmly:",
  kinds: [
    '{"type": "task", "text": "…"} – a research task',
    '{"type": "event", "tag": "BIRT", "date": "12 MAR 1850", "place": "…", "source": {"title": "…", "page": "…", "text": "…"}} – only with evidence',
    '{"type": "note", "text": "…"} – a note on the person',
    '{"type": "story", "title": "…", "text": "…"} – a story',
  ],
  dates: "Dates in GEDCOM format, for example 12 MAR 1850, ABT 1850, BEF 1900, BET 1850 AND 1855.",
  tags: 'Allowed events: BIRT birth, CHR christening, CONF confirmation, DEAT death, BURI burial, OCCU occupation (name in "detail"), RESI residence, EMIG emigration, IMMI immigration, NATU naturalization, CENS census, EDUC education, RELI religion (in "detail").',
  empty: 'If there is nothing to import, write "proposals": [].',
  extraInstructions: "Additional notes from me:",
  excerpt: "Excerpt",
  person: "Person",
  id: "ID",
  sex: "Sex",
  otherNames: "Other names",
  events: "Events",
  source: "Source",
  gedcom: "GEDCOM",
  notes: "Notes",
  stories: "Existing stories",
  tasks: "Open tasks",
  parents: "Parents",
  father: "Father",
  mother: "Mother",
  parent: "Parent",
  families: "Partners and children",
  marriage: "Marriage",
  partnerUnknown: "partner unknown",
  children: "Children",
  siblings: "Siblings",
  gaps: "Gaps",
  issues: "Possible problems",
  none: "none",
  sender: "AI suggestion",
  sourceTitle: "AI suggestion (unverified)",
  sourceNote: (model, date) =>
    `Suggested by an AI${model ? ` (${model})` : ""} and imported in Stemmly on ${date}. Unverified: please check against the original.`,
  reviewNote: (model, date) =>
    `Suggestions from an AI${model ? ` (${model})` : ""} of ${date} – unverified. Only accept what you can check against the original.`,
};

const T = () => localized({ de: TEXT_DE, en: TEXT_EN });

/** Bereinigtes Modell: Lebende anonymisiert (Struktur und Kennungen bleiben). */
function privateModel(model: GedcomModel, o: AiOptions): { model: GedcomModel; living: Set<string> } {
  const living = livingPersons(model, { nowYear: o.nowYear });
  const text = privatize(model, { living: "anonymize", livingSet: living, nowYear: o.nowYear }).text;
  return { model: new GedcomModel(parseGedcom(text)), living };
}

/** Darf diese Person an eine KI gegeben werden? (nicht, wenn sie vermutlich lebt) */
export function aiAllowed(model: GedcomModel, xref: string, o: AiOptions = {}): boolean {
  return model.individuals.has(xref) && !livingPersons(model, { nowYear: o.nowYear }).has(xref);
}

function eventLine(model: GedcomModel, ev: EventInfo): string {
  const t = T();
  const what = [ev.dateText ? `${ev.dateText}${ev.date?.raw && ev.date.raw !== ev.dateText ? ` (${t.gedcom}: ${ev.date.raw})` : ""}` : "", ev.place].filter(Boolean).join(", ");
  const label = ev.detail ? `${ev.label} (${ev.tag}): ${ev.detail}` : `${ev.label} (${ev.tag})`;
  const cites = citationsOf(model, ev.node)
    .map((c) => [c.sourceTitle ?? c.sourceXref, c.page].filter(Boolean).join(", "))
    .filter(Boolean);
  return `- ${label}${what ? ` – ${what}` : ""}${cites.length ? ` [${t.source}: ${cites.join("; ")}]` : ""}`;
}

function brief(model: GedcomModel, p: GedcomNode): string {
  const evs = eventsOf(p).filter((e) => ["BIRT", "CHR", "DEAT", "BURI"].includes(e.tag) && (e.dateText || e.place));
  const facts = evs.map((e) => `${e.label} ${[e.dateText, e.place].filter(Boolean).join(", ")}`).join("; ");
  const life = lifespanOf(p);
  return `${nameOf(p).full}${life ? ` (${life})` : ""}${facts ? ` – ${facts}` : ""}`;
}

/**
 * Auszug einer Person als Markdown: Lebensdaten mit Quellen, Notizen,
 * Familie, Lücken und Prüfhinweise. null, wenn die Person vermutlich lebt
 * oder nicht existiert.
 */
export function aiContext(source: GedcomModel, xref: string, o: AiOptions = {}): string | null {
  if (!aiAllowed(source, xref, o)) return null;
  const { model } = privateModel(source, o);
  const p = model.individual(xref);
  if (!p) return null;
  const t = T();
  const out: string[] = [];
  out.push(`# ${t.excerpt}: ${nameOf(p).full}${lifespanOf(p) ? ` (${lifespanOf(p)})` : ""}`, "");
  out.push(`## ${t.person}`, `- ${t.id}: ${xref}`);
  const sex = sexOf(p);
  if (sex) out.push(`- ${t.sex}: ${sexLabels()[sex]}`);
  const others = namesOf(p).slice(1).map((n) => n.full);
  if (others.length) out.push(`- ${t.otherNames}: ${others.join("; ")}`);
  out.push("", `### ${t.events}`);
  const evs = eventsOf(p);
  out.push(...(evs.length ? evs.map((e) => eventLine(model, e)) : [`- ${t.none}`]));
  const personCites = citationsOf(model, p).map((c) => [c.sourceTitle ?? c.sourceXref, c.page].filter(Boolean).join(", "));
  if (personCites.length) out.push(`- ${t.source}: ${personCites.join("; ")}`);
  const notes = notesOf(p, model);
  if (notes.length) out.push("", `### ${t.notes}`, ...notes.map((n) => `- ${n.replace(/\s*\n\s*/g, " ")}`));
  const stories = storiesOf(p);
  if (stories.length) {
    out.push("", `### ${t.stories}`, ...stories.map((s) => `- ${s.title}: ${storyPlainText(s.body).replace(/\s+/g, " ").slice(0, 400)}`));
  }
  const tasks = tasksOf(p).filter((x) => !x.done);
  if (tasks.length) out.push("", `### ${t.tasks}`, ...tasks.map((x) => `- ${x.text}`));

  const parents = model.parentsOf(p);
  out.push("", `## ${t.parents}`);
  out.push(
    ...(parents.length
      ? parents.map((q) => `- ${sexOf(q) === "M" ? t.father : sexOf(q) === "F" ? t.mother : t.parent}: ${brief(model, q)}`)
      : [`- ${t.none}`]),
  );

  const fams = model.familiesAsSpouse(p);
  if (fams.length) {
    out.push("", `## ${t.families}`);
    for (const fam of fams) {
      const sp = model.spouseIn(fam, p);
      const marr = eventsOf(fam).find((e) => e.tag === "MARR");
      out.push(`- ${sp ? brief(model, sp) : t.partnerUnknown}${marr ? ` – ${t.marriage} ${[marr.dateText, marr.place].filter(Boolean).join(", ")}` : ""}`);
      const kids = model.childrenIn(fam);
      if (kids.length) out.push(`  - ${t.children}: ${kids.map((k) => brief(model, k)).join("; ")}`);
    }
  }
  const sibs = model.siblingsOf(p);
  if (sibs.length) out.push("", `## ${t.siblings}`, ...sibs.map((s) => `- ${brief(model, s)}`));

  const labels = gapLabels();
  const gaps = findGaps(model, o.nowYear).filter((g) => g.xref === xref);
  const issues = checkPlausibility(model, o.nowYear ? { now: o.nowYear } : {}).filter((i) => i.xref === xref || i.otherXref === xref);
  out.push("", `## ${t.gaps}`, ...(gaps.length ? gaps.map((g) => `- ${labels[g.category].title}${g.detail ? `: ${g.detail}` : ""}`) : [`- ${t.none}`]));
  if (issues.length) out.push("", `## ${t.issues}`, ...issues.map((i) => `- ${i.message}`));
  return out.join("\n");
}

/** Eingebauter Aufgabentext mit `{name}` als Platzhalter (Vorlage für eigene Texte). */
export function aiTaskTemplate(task: AiTask): string {
  return T().task[task]("{name}");
}

/** Feste Anweisungen (Systemprompt): Rolle, Regeln, eigene Hinweise und Antwortformat. */
export function aiSystemPrompt(c: AiCustomization = {}): string {
  const t = T();
  const example = JSON.stringify({ stemmly: 1, person: "@I1@", proposals: [] });
  const extra = c.instructions?.trim();
  return [
    t.intro,
    "",
    ...t.rules.map((r) => `- ${r}`),
    ...(extra ? ["", t.extraInstructions, extra] : []),
    "",
    t.format,
    "",
    "```json",
    example.replace('"proposals":[]', '"proposals": [ … ]'),
    "```",
    "",
    ...t.kinds.map((k) => `- ${k}`),
    "",
    t.dates,
    t.tags,
    t.empty,
  ].join("\n");
}

/**
 * Anweisungen und Anfrage getrennt: `system` (Rolle, Regeln, Antwortformat)
 * für den Systemprompt einer Schnittstelle, `user` (Aufgabe und Auszug) als
 * Nachricht. `null` bei einer vermutlich lebenden Person.
 */
export function aiPromptParts(model: GedcomModel, xref: string, task: AiTask, o: AiOptions & AiCustomization = {}): { system: string; user: string } | null {
  const context = aiContext(model, xref, o);
  if (!context) return null;
  const name = nameOf(model.individual(xref)!).full;
  const custom = o.taskText?.trim();
  const taskText = custom ? custom.replaceAll("{name}", name) : T().task[task](name);
  return {
    system: aiSystemPrompt(o).replace('"person":"@I1@"', `"person":"${xref}"`),
    user: [taskText, "", "---", "", context].join("\n"),
  };
}

/** Vollständiger Text für einen KI-Chat: Anweisungen, Aufgabe und Auszug. */
export function aiPrompt(model: GedcomModel, xref: string, task: AiTask, o: AiOptions & AiCustomization = {}): string | null {
  const parts = aiPromptParts(model, xref, task, o);
  return parts ? `${parts.system}\n\n${parts.user}` : null;
}

// --- Antwort lesen ------------------------------------------------------------

export type AiProposal =
  | { type: "event"; tag: string; date?: string; place?: string; detail?: string; source?: { title: string; page?: string; text?: string } }
  | { type: "note"; text: string }
  | { type: "story"; title: string; text: string }
  | { type: "task"; text: string };

export interface AiAnswer {
  person: string;
  proposals: AiProposal[];
  /** Ungültige oder unbekannte Vorschläge, die übergangen wurden. */
  skipped: number;
}

export type AiAnswerErrorCode = "noBlock" | "invalidJson" | "wrongPerson" | "empty";

export class AiAnswerError extends Error {
  constructor(readonly code: AiAnswerErrorCode) {
    super(code);
    this.name = "AiAnswerError";
  }
}

const MAX_TEXT = 20000;
const str = (v: unknown, max = MAX_TEXT): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

function proposalOf(raw: unknown): AiProposal | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  switch (r.type) {
    case "task": {
      const text = str(r.text, 2000);
      return text ? { type: "task", text } : undefined;
    }
    case "note": {
      const text = str(r.text);
      return text ? { type: "note", text } : undefined;
    }
    case "story": {
      const title = str(r.title, 200);
      const text = str(r.text);
      return title && text ? { type: "story", title, text } : undefined;
    }
    case "event": {
      const tag = str(r.tag, 10)?.toUpperCase();
      if (!tag || !AI_EVENT_TAGS.includes(tag)) return undefined;
      const rawDate = str(r.date, 100)?.toUpperCase();
      const date = rawDate && isValidGedcomDate(rawDate) ? rawDate : undefined;
      const place = str(r.place, 300);
      const detail = str(r.detail, 300);
      if (!date && !place && !detail) return undefined;
      const s = r.source && typeof r.source === "object" ? (r.source as Record<string, unknown>) : undefined;
      const title = s ? str(s.title, 300) : undefined;
      const source = title ? { title, page: str(s!.page, 300), text: str(s!.text) } : undefined;
      return { type: "event", tag, date, place, detail, source };
    }
    default:
      return undefined;
  }
}

/** JSON-Kandidaten einer Antwort: Codeblöcke, sonst der Text ab `{"stemmly"`. */
function candidates(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)```/g)) out.push(m[1]);
  const start = text.search(/\{\s*"stemmly"/);
  if (start >= 0) out.push(text.slice(start, text.lastIndexOf("}") + 1));
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) out.push(trimmed);
  return out;
}

/**
 * Liest den Vorschlagsblock aus einer KI-Antwort (auch mit Text davor und
 * danach). Wirft `AiAnswerError`, wenn kein gültiger Block gefunden wird.
 */
export function parseAiAnswer(text: string, expectedXref: string): AiAnswer {
  let found = false;
  let invalid = false;
  for (const c of candidates(text)) {
    let data: unknown;
    try {
      data = JSON.parse(c.replace(/[“”„]/g, '"'));
    } catch {
      if (/"stemmly"/.test(c)) invalid = true;
      continue;
    }
    if (!data || typeof data !== "object" || !("stemmly" in data)) continue;
    found = true;
    const d = data as { person?: unknown; proposals?: unknown };
    const person = typeof d.person === "string" && d.person.trim() ? d.person.trim() : expectedXref;
    if (person !== expectedXref) throw new AiAnswerError("wrongPerson");
    const list = Array.isArray(d.proposals) ? d.proposals : [];
    const proposals = list.map(proposalOf).filter((p): p is AiProposal => !!p);
    if (!proposals.length) throw new AiAnswerError("empty");
    return { person, proposals, skipped: list.length - proposals.length };
  }
  throw new AiAnswerError(found ? "empty" : invalid ? "invalidJson" : "noBlock");
}

// --- Als Änderungspaket -------------------------------------------------------

function cloneNode(n: GedcomNode, level: number): GedcomNode {
  return { ...n, level, xref: level === 0 ? n.xref : undefined, children: n.children.map((c) => cloneNode(c, level + 1)) };
}

export interface AiPackageOptions {
  now: Date;
  /** Name des Modells bzw. Anbieters (für die Quelle), z. B. „Claude“. */
  modelName?: string;
}

/**
 * Baut aus den Vorschlägen ein Änderungspaket für die eigene Person: Name,
 * Kennung und Lebensdaten zum Wiedererkennen, dazu die neuen Angaben.
 */
export function aiPackage(model: GedcomModel, answer: AiAnswer, o: AiPackageOptions): ExchangePackage {
  const t = T();
  const own = model.individual(answer.person);
  if (!own) throw new AiAnswerError("wrongPerson");
  const head = "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n2 FORM LINEAGE-LINKED\n1 CHAR UTF-8\n0 TRLR\n";
  const incoming = new GedcomModel(parseGedcom(head));
  const indi: GedcomNode = { level: 0, xref: answer.person, tag: "INDI", eol: "\n", children: [] };
  // Zum Wiedererkennen: Name, Geschlecht, Kennung, Geburt und Tod unverändert
  for (const c of own.children) {
    if (["NAME", "SEX", "_UID", "BIRT", "CHR", "BAPM", "DEAT", "BURI"].includes(c.tag)) {
      if (c.tag === "NAME" && indi.children.some((x) => x.tag === "NAME")) continue;
      const copy = cloneNode(c, 1);
      // nur Datum und Ort: Quellen, Notizen und Fotos gehören nicht zum Wiedererkennen
      if (["BIRT", "CHR", "BAPM", "DEAT", "BURI"].includes(c.tag)) copy.children = copy.children.filter((x) => x.tag === "DATE" || x.tag === "PLAC");
      indi.children.push(copy);
    }
  }
  incoming.file.records.splice(incoming.file.records.length - 1, 0, indi);
  const work = new GedcomModel(incoming.file);
  const sources = new Map<string, string>();
  for (const p of answer.proposals) {
    if (p.type === "task") addTask(indi, p.text);
    else if (p.type === "story") addStory(indi, p.title, p.text);
    else if (p.type === "note") {
      const note = makeNode(1, "NOTE");
      insertChild(indi, note);
      setNodeText(note, p.text);
    } else {
      const ev = addEvent(indi, p.tag);
      setEventFields(ev, { date: p.date, place: p.place, detail: p.detail });
      if (p.source) {
        let xref = sources.get(p.source.title);
        if (!xref) {
          xref = createSource(work, { title: p.source.title }).xref!;
          sources.set(p.source.title, xref);
        }
        addCitation(ev, xref, { page: p.source.page, text: p.source.text });
      }
    }
  }
  const date = o.now.toLocaleDateString(getLocale() === "de" ? "de-DE" : "en-GB");
  return {
    manifest: {
      format: EXCHANGE_FORMAT,
      version: exchangeVersionFor([]),
      id: `ai-${o.now.getTime()}`,
      created: o.now.toISOString(),
      app: "Stemmly",
      sender: { name: t.sender, id: "" },
      message: t.reviewNote(o.modelName ?? "", date),
      tree: { persons: 1, families: 0 },
      living: "anonymize",
      placeholders: [],
      media: [],
    },
    gedcom: serializeGedcom(work.file),
    media: new Map(),
  };
}

/** Quelle, die übernommene KI-Vorschläge erhalten. */
export function aiProvenance(modelName: string | undefined, now: Date): { sender: string; title: string; note: string; citationNote?: string } {
  const t = T();
  const date = now.toLocaleDateString(getLocale() === "de" ? "de-DE" : "en-GB");
  // Die Quelle gibt es nur einmal; Modell und Tag stehen deshalb (auch) am einzelnen Zitat
  return { sender: t.sender, title: t.sourceTitle, note: t.sourceNote("", date), citationNote: t.sourceNote(modelName ?? "", date) };
}
