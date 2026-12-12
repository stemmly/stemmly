// Vor dem Veröffentlichen lokal ausführen: Sucht Namen aus der eigenen,
// echten GEDCOM-Datei in allen Dateien, die ins Repository kämen
// (eingecheckt oder neu, ohne .gitignore-Treffer). Die Namen selbst werden
// nirgends gespeichert.
//
//   STEMMLY_REAL_GED=/pfad/zur/datei.ged node scripts/check-private-data.mjs
//
// Fehler: vollständige Namen (Vorname + Nachname) oder die E-Mail-Adressen
// aus der Datei — außer den bewusst öffentlichen Namen in PUBLIC_NAMES
// (Projektautor in NOTICE/Cargo.toml). Hinweise: seltene Nachnamen (häufige wie Müller/Schmidt und
// Orts-/Wortdaten wie das Ortsverzeichnis werden übergangen).
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const GED = process.env.STEMMLY_REAL_GED;
if (!GED) {
  console.error("Bitte STEMMLY_REAL_GED=/pfad/zur/echten/datei.ged setzen.");
  process.exit(2);
}

/** Sehr häufige Nachnamen, die auch in erfundenen Daten vorkommen dürfen. */
const COMMON = new Set(
  ("Müller Schmidt Schneider Fischer Weber Meyer Meier Wagner Becker Schulz Hoffmann Hofmann Schäfer Koch Bauer Richter " +
    "Klein Wolf Schröder Neumann Schwarz Zimmermann Braun Krüger Hofmann Hartmann Lange Schmitt Werner Schmitz Krause Meier " +
    "Lehmann Schmid Schulze Maier Köhler Herrmann König Walter Mayer Huber Kaiser Fuchs Peters Lang Scholz Möller Weiß Jung " +
    "Hahn Schubert Vogel Friedrich Keller Günther Frank Berger Winkler Roth Beck Lorenz Baumann Franke Albrecht Schuster " +
    "Simon Ludwig Böhm Winter Kraus Martin Schumacher Krämer Vogt Stein Jäger Otto Sommer Groß Seidel Heinrich Brandt Haas " +
    "Schreiber Graf Schulte Dietrich Ziegler Kuhn Kühn Pohl Engel Horn Busch Bergmann Thomas Voigt Sauer Arnold Wolff Pfeiffer")
    .split(" "),
);
/** Bewusst öffentliche Namen (Rechteinhaber/Autor). */
const PUBLIC_NAMES = new Set(["Nico Hilgert"]);
/** Ausgenommene Dateien (Orts-/Wörterdaten, generierte Berichte). */
const SKIP = [/^public\/geo\//, /^THIRD-PARTY-LICENSES\.md$/, /package-lock\.json$/, /Cargo\.lock$/, /\.(png|jpg|ico|icns)$/];

const text = readFileSync(GED, "utf8");
const fullNames = new Set();
const surnames = new Set();
for (const m of text.matchAll(/^1 NAME ([^/\r\n]*)\/([^/\r\n]+)\//gm)) {
  const given = m[1].trim();
  const surname = m[2].trim();
  if (surname.length >= 4 && !COMMON.has(surname)) surnames.add(surname);
  const full = `${given.split(/\s+/)[0]} ${surname}`;
  if (given && surname && !PUBLIC_NAMES.has(full)) fullNames.add(full);
}
const emails = new Set([...text.matchAll(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g)].map((m) => m[0].toLowerCase()));

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: ROOT })
  .toString()
  .split("\n")
  .filter((f) => f && !SKIP.some((re) => re.test(f)));

const errors = [];
const hints = new Map();
for (const f of files) {
  let content;
  try {
    if (statSync(resolve(ROOT, f)).size > 5_000_000) continue;
    content = readFileSync(resolve(ROOT, f), "utf8");
  } catch {
    continue;
  }
  const lower = content.toLowerCase();
  for (const n of fullNames) if (content.includes(n)) errors.push(`${f}: vollständiger Name „${n}“`);
  for (const e of emails) if (lower.includes(e)) errors.push(`${f}: E-Mail-Adresse aus der Datei`);
  for (const s of surnames) {
    if (new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(content)) hints.set(s, [...(hints.get(s) ?? []), f]);
  }
}

console.log(`${files.length} Dateien geprüft gegen ${fullNames.size} Namen aus ${GED.split("/").pop()}.`);
for (const [s, fs] of hints) console.log(`Hinweis: Nachname „${s}“ in ${fs.slice(0, 5).join(", ")}${fs.length > 5 ? " …" : ""}`);
if (errors.length) {
  for (const e of errors) console.error(`FEHLER ${e}`);
  process.exit(1);
}
console.log(errors.length === 0 && hints.size === 0 ? "Keine Treffer." : "Keine vollständigen Namen gefunden.");
