/**
 * Zuordnung beim Austausch: Welche Person des Pakets ist welche Person im
 * eigenen Stammbaum? Zuerst über die Kennung (`_UID`), sonst über Namen und
 * Lebensdaten wie bei der Duplikatsuche. Sichere Treffer werden zugeordnet,
 * unsichere als Frage vorgelegt („Ist das dieselbe Person?“).
 */
import type { GedcomNode } from "./parser";
import type { GedcomModel } from "./model";
import { matchAcross } from "./duplicates";
import { uidIndex, uidsOf } from "./uid";

/**
 * - `uid`: dieselbe Kennung in beiden Dateien
 * - `sure`: Name und Daten passen eindeutig
 * - `ask`: möglicher Treffer, den der Nutzer bestätigen muss
 * - `new`: keine passende Person
 * - `placeholder`: lebende Person, die der Absender nur als Platzhalter
 *   mitgeschickt hat und die sich nicht über die Kennung zuordnen ließ
 */
export type MatchKind = "uid" | "sure" | "ask" | "new" | "placeholder";

export interface MatchCandidate {
  xref: string;
  score: number;
  reasons: string[];
}

export interface PersonMatch {
  /** Xref der Person im Paket. */
  incoming: string;
  /** Zugeordnete Person im eigenen Stammbaum; bei `ask` der beste Vorschlag. */
  local?: string;
  kind: MatchKind;
  score?: number;
  reasons?: string[];
  /** Mögliche Treffer, beste zuerst (höchstens drei). */
  candidates: MatchCandidate[];
}

/** Ab dieser Punktzahl gilt ein eindeutiger Treffer als sicher. */
export const MATCH_SURE = 85;
/** Ab dieser Punktzahl wird nachgefragt. */
export const MATCH_ASK = 55;
/** So viel Vorsprung braucht der beste Treffer vor dem zweitbesten. */
const MATCH_MARGIN = 10;

/** Schlüssel einer Entscheidung „nicht dieselbe Person“ (Kennung im Paket | lokale Kennung). */
export function notSameKey(incoming: GedcomNode, local: GedcomNode): string | undefined {
  const a = uidsOf(incoming)[0];
  const b = uidsOf(local)[0];
  return a && b ? `${a}|${b}` : undefined;
}

export interface MatchOptions {
  /** Kennungen der Platzhalter-Personen (aus dem Manifest). */
  placeholders?: Iterable<string>;
  /** Früher getroffene Entscheidungen „nicht dieselbe Person“ (`notSameKey`). */
  notSame?: Iterable<string>;
}

/** Ordnet die Personen des Pakets den eigenen zu. */
export function matchPersons(local: GedcomModel, incoming: GedcomModel, o: MatchOptions = {}): PersonMatch[] {
  const placeholders = new Set(o.placeholders ?? []);
  const notSame = new Set(o.notSame ?? []);
  const byUid = uidIndex(local, "INDI");
  const taken = new Set<string>();
  const result = new Map<string, PersonMatch>();
  const open: GedcomNode[] = [];

  // 1. Kennungen
  for (const node of incoming.individuals.values()) {
    const hit = uidsOf(node)
      .map((u) => byUid.get(u))
      .find((r) => r && !taken.has(r.xref!));
    if (hit) {
      taken.add(hit.xref!);
      result.set(node.xref!, { incoming: node.xref!, local: hit.xref!, kind: "uid", candidates: [] });
    } else if (uidsOf(node).some((u) => placeholders.has(u))) {
      result.set(node.xref!, { incoming: node.xref!, kind: "placeholder", candidates: [] });
    } else {
      open.push(node);
    }
  }

  // 2. Namen und Lebensdaten: alle Paare bewerten, beste zuerst vergeben
  const free = () => [...local.individuals.values()].filter((p) => !taken.has(p.xref!));
  const scored = new Map<string, MatchCandidate[]>();
  const pool = free();
  for (const node of open) {
    const list = matchAcross(incoming, node, local, pool).filter((c) => {
      const key = notSameKey(node, local.individuals.get(c.xref)!);
      return !(key && notSame.has(key));
    });
    scored.set(node.xref!, list);
  }
  const pairs = open
    .flatMap((node) => (scored.get(node.xref!) ?? []).slice(0, 1).map((best) => ({ node, best })))
    .sort((a, b) => b.best.score - a.best.score);
  for (const { node, best } of pairs) {
    const list = scored.get(node.xref!)!;
    const second = list[1]?.score ?? 0;
    if (best.score >= MATCH_SURE && best.score - second >= MATCH_MARGIN && !taken.has(best.xref)) {
      taken.add(best.xref);
      result.set(node.xref!, {
        incoming: node.xref!,
        local: best.xref,
        kind: "sure",
        score: best.score,
        reasons: best.reasons,
        candidates: list.slice(0, 3),
      });
    }
  }
  for (const node of open) {
    if (result.has(node.xref!)) continue;
    const list = (scored.get(node.xref!) ?? []).filter((c) => !taken.has(c.xref) && c.score >= MATCH_ASK).slice(0, 3);
    if (list.length) {
      result.set(node.xref!, {
        incoming: node.xref!,
        local: list[0].xref,
        kind: "ask",
        score: list[0].score,
        reasons: list[0].reasons,
        candidates: list,
      });
    } else {
      result.set(node.xref!, { incoming: node.xref!, kind: "new", candidates: [] });
    }
  }
  // 3. Die Familie bestätigt: Ist ein Elternteil, Kind oder Partner schon sicher
  //    zugeordnet und steht der Vorschlag im eigenen Stammbaum in derselben
  //    Beziehung zu ihm, ist die Frage beantwortet. Das setzt sich fort.
  const relatives = (model: GedcomModel, indi: GedcomNode): Record<"parent" | "child" | "spouse", string[]> => {
    const spouses: string[] = [];
    const children: string[] = [];
    for (const fam of model.familiesAsSpouse(indi)) {
      const sp = model.spouseIn(fam, indi);
      if (sp) spouses.push(sp.xref!);
      for (const c of model.childrenIn(fam)) children.push(c.xref!);
    }
    const parents = model.parentFamiliesOf(indi).flatMap((pf) => model.parentsIn(pf.fam).map((p) => p.xref!));
    return { parent: parents, child: children, spouse: spouses };
  };
  for (let again = true; again; ) {
    again = false;
    for (const m of result.values()) {
      if (m.kind !== "ask") continue;
      const theirs = relatives(incoming, incoming.individuals.get(m.incoming)!);
      const confirmed = m.candidates.find((cand) => {
        if (taken.has(cand.xref)) return false;
        const mine = relatives(local, local.individuals.get(cand.xref)!);
        return (["parent", "child", "spouse"] as const).some((rel) =>
          theirs[rel].some((x) => {
            const other = result.get(x);
            return !!other?.local && (other.kind === "uid" || other.kind === "sure") && mine[rel].includes(other.local);
          }),
        );
      });
      if (!confirmed) continue;
      taken.add(confirmed.xref);
      Object.assign(m, { kind: "sure", local: confirmed.xref, score: confirmed.score, reasons: confirmed.reasons });
      again = true;
    }
  }
  // inzwischen vergebene Personen sind für offene Fragen kein Vorschlag mehr
  for (const m of result.values()) {
    if (m.kind !== "ask") continue;
    m.candidates = m.candidates.filter((c) => !taken.has(c.xref));
    if (!m.candidates.length) Object.assign(m, { kind: "new", local: undefined, score: undefined, reasons: undefined });
    else if (m.local !== m.candidates[0].xref) Object.assign(m, { local: m.candidates[0].xref, score: m.candidates[0].score, reasons: m.candidates[0].reasons });
  }

  // in der Reihenfolge der Datei
  return [...incoming.individuals.keys()].map((x) => result.get(x)!);
}

/**
 * Antwort auf „Ist das dieselbe Person?“: `local` = ja, diese; `null` = nein,
 * neue Person. Eine Person des eigenen Stammbaums kann nur einmal zugeordnet
 * sein; andere offene Fragen mit demselben Vorschlag verlieren ihn.
 */
export function resolveMatch(matches: PersonMatch[], incoming: string, local: string | null): void {
  const m = matches.find((x) => x.incoming === incoming);
  if (!m) return;
  if (local === null) {
    m.kind = "new";
    m.local = undefined;
    return;
  }
  m.kind = "sure";
  m.local = local;
  for (const other of matches) {
    if (other === m || other.kind !== "ask") continue;
    other.candidates = other.candidates.filter((c) => c.xref !== local);
    if (other.local === local) {
      const next = other.candidates[0];
      if (next) {
        other.local = next.xref;
        other.score = next.score;
        other.reasons = next.reasons;
      } else {
        other.kind = "new";
        other.local = undefined;
      }
    }
  }
}
