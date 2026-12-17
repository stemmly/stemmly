// Kennzahlen des Projekts aus den öffentlichen Angaben von GitHub: Sterne,
// Downloads je Paketart, Issues. Reine Funktionen (ohne Netz), getestet in
// stats.test.mjs; der Aufruf steht in scripts/stats.mjs.
import { kindOf } from "./release.mjs";

/** Wer nicht „von außen“ kommt: Eigentümer, Mitglieder der Organisation, Mitarbeitende. */
const INSIDERS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

/** Spalten der Tabelle, in dieser Reihenfolge. */
export const COLUMNS = [
  ["date", "Datum"],
  ["stars", "Sterne"],
  ["forks", "Forks"],
  ["installers", "Pakete gesamt"],
  ["latest", "davon neueste Version"],
  ["windows", "Windows"],
  ["macos", "macOS"],
  ["linux", "Linux"],
  ["updateChecks", "Update-Abfragen"],
  ["issues", "Issues"],
  ["issuesOutside", "davon von außen"],
  ["discussions", "Discussions"],
  ["note", "Notiz"],
];

/**
 * Downloads aus der Release-Liste der GitHub-API zusammenzählen.
 *
 * Gezählt werden die Pakete, die Menschen installieren: Installer für Windows,
 * `.dmg`, AppImage, `.deb`, `.rpm`. Windows-Installer und AppImage lädt auch
 * das eingebaute Update – ihre Zahl enthält also Updates. Nicht mitgezählt
 * werden Signaturen, Prüfsummen und das macOS-Update-Paket (`.app.tar.gz`).
 * `latest.json` holt die App bei jeder Suche nach Updates: eigene Zahl.
 */
export function downloadTotals(releases) {
  const out = { installers: 0, latest: 0, latestVersion: null, windows: 0, macos: 0, linux: 0, updateChecks: 0 };
  const published = releases.filter((r) => !r.draft);
  // „Neueste Version“: das jüngste Release, das keine Vorabversion ist
  const newest = published
    .filter((r) => !r.prerelease)
    .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)))[0];
  out.latestVersion = newest ? newest.tag_name.replace(/^v/, "") : null;
  for (const release of published) {
    for (const asset of release.assets ?? []) {
      const n = asset.download_count ?? 0;
      if (asset.name === "latest.json") {
        out.updateChecks += n;
        continue;
      }
      const kind = kindOf(asset.name);
      if (!kind || kind.kind === "app") continue;
      out.installers += n;
      if (release === newest) out.latest += n;
      out[kind.os === "darwin" ? "macos" : kind.os] += n;
    }
  }
  return out;
}

/** Issues zählen (Pull Requests liefert die API in derselben Liste – sie zählen nicht). */
export function issueTotals(items) {
  const issues = items.filter((i) => !i.pull_request);
  return {
    issues: issues.length,
    issuesOutside: issues.filter((i) => !INSIDERS.has(i.author_association)).length,
  };
}

/** Eine Zeile der Tabelle; fehlende Werte (nicht abgefragt) als Gedankenstrich. */
export function tableRow(values) {
  const cell = (v) => (v === null || v === undefined || v === "" ? "–" : String(v).replaceAll("|", "/").replace(/\s+/g, " "));
  return `| ${COLUMNS.map(([key]) => cell(values[key])).join(" | ")} |`;
}

/** Kopf der Tabelle, für eine neue Datei. */
export function tableHeader() {
  return [
    `| ${COLUMNS.map(([, title]) => title).join(" | ")} |`,
    `|${COLUMNS.map(([key]) => (key === "date" || key === "note" ? "---" : "---:")).join("|")}|`,
  ].join("\n");
}
