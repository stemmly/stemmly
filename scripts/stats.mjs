// Kennzahlen des Projekts abfragen: Sterne, Downloads je Paketart, Issues,
// Discussions – nur, was GitHub ohnehin öffentlich zeigt. Die Homepage hat
// bewusst keine Statistik; das hier ist der Ersatz.
//
//   npm run stats                          # Übersicht ausgeben
//   npm run stats -- --append zahlen.md    # zusätzlich eine Zeile an die Tabelle anhängen
//   npm run stats -- --append zahlen.md --note "Vortrag im Verein"
//
// Ohne Anmeldung reichen die öffentlichen Angaben (60 Abfragen je Stunde). Die
// Zahl der Discussions gibt es nur mit Anmeldung: GH_TOKEN bzw. GITHUB_TOKEN
// setzen oder mit der GitHub-CLI angemeldet sein (`gh auth login`).
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { COLUMNS, downloadTotals, issueTotals, tableHeader, tableRow } from "./lib/stats.mjs";

const REPO = { owner: "stemmly", name: "stemmly" };
const API = "https://api.github.com";

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  const value = args[i + 1];
  if (!value || value.startsWith("--")) fail(`${name} braucht eine Angabe.`);
  return value;
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Zugangstoken, falls vorhanden – nötig nur für die Discussions. */
function token() {
  const fromEnv = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (fromEnv) return fromEnv;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
  } catch {
    return null;
  }
}

const TOKEN = token();
const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "stemmly-stats",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function get(path) {
  const response = await fetch(`${API}${path}`, { headers });
  if (!response.ok) fail(`GitHub antwortet auf ${path} mit ${response.status} ${response.statusText}.`);
  return response.json();
}

/** Alle Seiten einer Liste (je 100 Einträge). */
async function getAll(path) {
  const out = [];
  for (let page = 1; ; page++) {
    const items = await get(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    out.push(...items);
    if (items.length < 100) return out;
  }
}

/** Zahl der Discussions (GraphQL, nur mit Anmeldung); sonst null. */
async function discussionCount() {
  if (!TOKEN) return null;
  const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { discussions { totalCount } } }`;
  const response = await fetch(`${API}/graphql`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: REPO }),
  });
  if (!response.ok) return null;
  const body = await response.json();
  return body.data?.repository?.discussions?.totalCount ?? null;
}

const repoPath = `/repos/${REPO.owner}/${REPO.name}`;
const [repo, releases, issues, discussions] = await Promise.all([
  get(repoPath),
  getAll(`${repoPath}/releases`),
  getAll(`${repoPath}/issues?state=all`),
  discussionCount(),
]);

const downloads = downloadTotals(releases);
const values = {
  date: new Date().toISOString().slice(0, 10),
  stars: repo.stargazers_count,
  forks: repo.forks_count,
  ...downloads,
  ...issueTotals(issues),
  discussions,
  note: option("--note"),
};

const width = Math.max(...COLUMNS.map(([, title]) => title.length));
for (const [key, title] of COLUMNS) {
  if (key === "note" && !values.note) continue;
  const extra = key === "latest" && downloads.latestVersion ? ` (${downloads.latestVersion})` : "";
  console.log(`${title.padEnd(width)}  ${values[key] ?? "–"}${extra}`);
}
if (discussions === null) console.log("\nDiscussions: nur mit Anmeldung (GH_TOKEN oder `gh auth login`).");
console.log("\nPakete: Installer, .dmg, AppImage, .deb, .rpm aller Versionen. Windows und AppImage enthalten auch Updates.");

const file = option("--append");
if (file) {
  const row = tableRow(values);
  if (!existsSync(file)) writeFileSync(file, `${tableHeader()}\n`);
  else if (!readFileSync(file, "utf8").endsWith("\n")) appendFileSync(file, "\n");
  appendFileSync(file, `${row}\n`);
  console.log(`\nZeile angehängt: ${file}`);
}
