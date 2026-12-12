/**
 * Vergleich zweier GEDCOM-Stände auf Datensatz-Ebene (nach Xref) — für die
 * Zusammenfassung im Versionsverlauf und später zum Zusammenführen.
 */

import { localized } from "./i18n";
import { parseGedcom, type GedcomNode } from "./parser";

export interface RecordRef {
  xref: string;
  tag: string;
}

export interface RecordDiff {
  added: RecordRef[];
  changed: RecordRef[];
  removed: RecordRef[];
  /** Kopf (HEAD) oder andere Datensätze ohne Xref geändert. */
  headerChanged: boolean;
}

/** Inhalt eines Datensatzes ohne Zeilenenden/Leerraum-Details. */
function recordContent(node: GedcomNode): string {
  const lines: string[] = [];
  const walk = (n: GedcomNode) => {
    lines.push(`${n.level} ${n.xref ?? ""} ${n.tag} ${n.value ?? ""}`);
    for (const c of n.children) walk(c);
  };
  walk(node);
  return lines.join("\n");
}

function index(text: string): { records: Map<string, { tag: string; content: string }>; header: string } {
  const records = new Map<string, { tag: string; content: string }>();
  const header: string[] = [];
  for (const r of parseGedcom(text).records) {
    if (r.xref) records.set(r.xref, { tag: r.tag, content: recordContent(r) });
    else if (r.tag !== "TRLR") header.push(recordContent(r));
  }
  return { records, header: header.join("\n") };
}

export function diffRecords(oldText: string, newText: string): RecordDiff {
  const a = index(oldText);
  const b = index(newText);
  const diff: RecordDiff = { added: [], changed: [], removed: [], headerChanged: a.header !== b.header };
  for (const [xref, rec] of b.records) {
    const old = a.records.get(xref);
    if (!old) diff.added.push({ xref, tag: rec.tag });
    else if (old.content !== rec.content) diff.changed.push({ xref, tag: rec.tag });
  }
  for (const [xref, rec] of a.records) if (!b.records.has(xref)) diff.removed.push({ xref, tag: rec.tag });
  return diff;
}

const NOUNS_DE: Record<string, [string, string]> = {
  INDI: ["Person", "Personen"],
  FAM: ["Familie", "Familien"],
  SOUR: ["Quelle", "Quellen"],
  NOTE: ["Notiz", "Notizen"],
  REPO: ["Archiv", "Archive"],
  OBJE: ["Medienobjekt", "Medienobjekte"],
};
const NOUNS_EN: Record<string, [string, string]> = {
  INDI: ["person", "people"],
  FAM: ["family", "families"],
  SOUR: ["source", "sources"],
  NOTE: ["note", "notes"],
  REPO: ["repository", "repositories"],
  OBJE: ["media object", "media objects"],
};

const SUMMARY_DE = {
  nouns: NOUNS_DE,
  record: ["Datensatz", "Datensätze"] as [string, string],
  changed: "geändert",
  added: "neu",
  removed: "gelöscht",
  header: "Dateikopf geändert",
  none: "keine inhaltlichen Änderungen",
};
const SUMMARY_EN: typeof SUMMARY_DE = {
  nouns: NOUNS_EN,
  record: ["record", "records"],
  changed: "changed",
  added: "added",
  removed: "deleted",
  header: "file header changed",
  none: "no changes to the content",
};

function count(refs: RecordRef[], verb: string): string[] {
  const S = localized({ de: SUMMARY_DE, en: SUMMARY_EN });
  const byTag = new Map<string, number>();
  for (const r of refs) byTag.set(r.tag, (byTag.get(r.tag) ?? 0) + 1);
  const order = Object.keys(S.nouns);
  return [...byTag]
    .sort((x, y) => (order.indexOf(x[0]) + 99) % 99 - (order.indexOf(y[0]) + 99) % 99)
    .map(([tag, n]) => {
      const [one, many] = S.nouns[tag] ?? S.record;
      return `${n} ${n === 1 ? one : many} ${verb}`;
    });
}

/** Kurzfassung in der aktuellen Sprache, z. B. „2 Personen geändert, 1 Familie neu“. */
export function summarizeDiff(d: RecordDiff): string {
  const S = localized({ de: SUMMARY_DE, en: SUMMARY_EN });
  const parts = [...count(d.changed, S.changed), ...count(d.added, S.added), ...count(d.removed, S.removed)];
  if (d.headerChanged) parts.push(S.header);
  return parts.length ? parts.join(", ") : S.none;
}
