// Release-Werkzeug: eine Versionsnummer für das ganze Projekt, Neuerungen aus
// den CHANGELOG-Dateien, Installationspakete einsammeln und die Update-Liste
// schreiben. Ablauf eines Releases: docs/release.md.
//
//   node scripts/release.mjs check [--tag v1.2.3]   Versionen stimmen überein (und passen zum Tag)
//   node scripts/release.mjs set 1.2.3              Version überall setzen, CHANGELOG abschließen
//   node scripts/release.mjs notes [1.2.3]          Text des GitHub-Releases (Deutsch und Englisch)
//   node scripts/release.mjs collect --out <ordner> Gebaute Pakete dieses Rechners einsammeln
//   node scripts/release.mjs manifest --dir <ordner> [--partial]
//                                                   latest.json und SHA256SUMS schreiben
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { arch as hostArch, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assetName,
  changelogDate,
  changelogSection,
  CHANGELOGS,
  debianVersion,
  checksumLines,
  checkVersions,
  isPrerelease,
  isVersion,
  kindOf,
  releaseChangelog,
  releaseNotes,
  signatureProblem,
  tagOf,
  updateManifest,
  VERSION_FILES,
  withVersion,
} from "./lib/release.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const REPO = process.env.GITHUB_REPOSITORY || "stemmly/stemmly";
const BUNDLE_ROOT = join(ROOT, "apps/desktop/src-tauri/target");

const read = (file) => readFileSync(join(ROOT, file), "utf8");
const write = (file, text) => writeFileSync(join(ROOT, file), text);
const fail = (message) => {
  console.error(`✗ ${message}`);
  process.exit(1);
};

const [command, ...rest] = process.argv.slice(2);
/** Optionen mit Wert (`--out ordner`); alle anderen sind Schalter. */
const VALUE_OPTIONS = ["out", "dir", "tag"];
function option(name) {
  const i = rest.indexOf(`--${name}`);
  if (i < 0) return undefined;
  return VALUE_OPTIONS.includes(name) ? rest[i + 1] : true;
}
const positional = rest.filter((a, i) => !a.startsWith("--") && !VALUE_OPTIONS.includes(rest[i - 1]?.slice(2)));

function currentVersion() {
  const { version, problems } = checkVersions(Object.fromEntries(VERSION_FILES.map((f) => [f, read(f)])));
  if (problems.length > 0) fail(`Versionsangaben stimmen nicht überein:\n  ${problems.join("\n  ")}\n  Beheben mit: npm run release -- set <version>`);
  return version;
}

/** Abschnitte der Version aus beiden CHANGELOG-Dateien; bricht ab, wenn einer fehlt oder leer ist. */
function notesFor(version) {
  return CHANGELOGS.map((c) => {
    const body = changelogSection(read(c.file), version);
    if (!body) fail(`${c.file}: Abschnitt „## [${version}]“ fehlt oder ist leer.`);
    return { heading: c.heading, body };
  });
}

function check() {
  const version = currentVersion();
  const tag = option("tag");
  if (tag !== undefined) {
    if (tag !== tagOf(version)) fail(`Tag ${tag} passt nicht zur Version ${version} (erwartet: ${tagOf(version)}).`);
    notesFor(version);
    for (const c of CHANGELOGS) {
      if (!changelogDate(read(c.file), version)) fail(`${c.file}: Abschnitt [${version}] hat kein Datum (## [${version}] – JJJJ-MM-TT).`);
    }
  }
  for (const c of CHANGELOGS) {
    if (changelogSection(read(c.file), c.unreleased) === null) fail(`${c.file}: Abschnitt „## [${c.unreleased}]“ fehlt.`);
  }
  console.log(`✓ Version ${version}${tag !== undefined ? ` passt zum Tag ${tag}, Neuerungen in beiden Sprachen vorhanden` : " steht überall gleich"}`);
}

function set() {
  const version = positional[0];
  if (!isVersion(version)) fail("Aufruf: npm run release -- set 1.2.3   (oder 1.2.3-beta.1)");
  const date = new Date().toISOString().slice(0, 10);
  // erst alles berechnen, dann schreiben: bei einem Fehler bleibt nichts halb geändert
  const changed = new Map();
  for (const file of VERSION_FILES) changed.set(file, withVersion(file, read(file), version));
  for (const c of CHANGELOGS) {
    try {
      changed.set(c.file, releaseChangelog(read(c.file), c.unreleased, version, date));
    } catch (e) {
      fail(`${c.file}: ${e.message}`);
    }
  }
  for (const [file, text] of changed) write(file, text);
  console.log(`✓ Version ${version} gesetzt (${VERSION_FILES.length} Dateien), CHANGELOG abgeschlossen (${date}).`);
  console.log(`  Weiter: Änderungen prüfen, committen, dann  git tag ${tagOf(version)}  und den Tag pushen (docs/release.md).`);
}

function notes() {
  const version = positional[0] ?? currentVersion();
  process.stdout.write(releaseNotes(notesFor(version)));
}

/** Alle Dateien unterhalb von `…/release/bundle/` im Build-Ordner. */
function bundleFiles(dir, inBundle = false, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      // .app-Ordner und Zwischenstände der Paketierung nicht durchsuchen
      if (inBundle && /\.app$|^appimage_deb$|\.AppDir$|^share$/.test(entry.name)) continue;
      if (!inBundle && ["build", "deps", "incremental", ".fingerprint", "debug"].includes(entry.name)) continue;
      bundleFiles(path, inBundle || /[\\/]release[\\/]bundle$/.test(path), out);
    } else if (inBundle && entry.isFile()) out.push(path);
  }
  return out;
}

/**
 * Schreibt die Debian-Version einer Vorabversion ins .deb (siehe
 * `debianVersion`). Braucht `dpkg-deb` (auf dem Linux-Runner vorhanden).
 */
function fixDebVersion(file, version) {
  const wanted = debianVersion(version);
  if (wanted === version) return;
  const dir = mkdtempSync(join(tmpdir(), "stemmly-deb-"));
  try {
    chmodSync(dir, 0o755); // Wurzel des Pakets wie üblich, nicht 700 wie der Temp-Ordner
    execFileSync("dpkg-deb", ["-R", file, dir]);
    const control = join(dir, "DEBIAN", "control");
    const text = readFileSync(control, "utf8");
    if (!/^Version: /m.test(text)) fail(`${file}: keine Version in DEBIAN/control`);
    writeFileSync(control, text.replace(/^Version: .*$/m, `Version: ${wanted}`));
    execFileSync("dpkg-deb", ["--root-owner-group", "-b", dir, file], { stdio: "ignore" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function collect() {
  const out = option("out");
  if (typeof out !== "string") fail("Aufruf: npm run release -- collect --out <ordner>");
  const version = currentVersion();
  const host = hostArch() === "arm64" ? "aarch64" : "x86_64";
  mkdirSync(out, { recursive: true });
  const copied = [];
  for (const path of bundleFiles(BUNDLE_ROOT)) {
    const name = assetName(path, version, host);
    if (!name) continue;
    copyFileSync(path, join(out, name));
    if (kindOf(name)?.kind === "deb") fixDebVersion(join(out, name), version);
    copied.push(name);
  }
  if (copied.length === 0) fail(`Keine Pakete der Version ${version} unter ${BUNDLE_ROOT} gefunden. Erst bauen: npm run desktop:build`);
  const updaters = copied.filter((n) => kindOf(n)?.updater);
  const unsigned = updaters.filter((n) => !copied.includes(`${n}.sig`));
  for (const name of copied.sort()) console.log(`  ${name}`);
  console.log(`✓ ${copied.length} Dateien nach ${out}`);
  if (unsigned.length > 0) {
    const text = `Ohne Update-Signatur (.sig): ${unsigned.join(", ")} — für ein Release mit tauri.release.conf.json und TAURI_SIGNING_PRIVATE_KEY bauen.`;
    if (option("signed")) fail(text);
    console.log(`! ${text}`);
  }
}

function manifest() {
  const dir = option("dir");
  if (typeof dir !== "string") fail("Aufruf: npm run release -- manifest --dir <ordner> [--partial]");
  const version = currentVersion();
  const names = readdirSync(dir).filter((n) => statSync(join(dir, n)).isFile() && !["latest.json", "SHA256SUMS"].includes(n));
  const assets = names
    .filter((n) => !n.endsWith(".sig"))
    .map((name) => ({ name, signature: names.includes(`${name}.sig`) ? readFileSync(join(dir, `${name}.sig`), "utf8") : null }));
  let list;
  try {
    list = updateManifest({
      version,
      pubDate: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
      baseUrl: `https://github.com/${REPO}/releases/download/${tagOf(version)}`,
      assets,
      allowPartial: option("partial") === true,
    });
  } catch (e) {
    fail(e.message);
  }
  // Wie die installierte App: Passt jede Signatur zum Schlüssel, der in der App steckt?
  // Ein falsches Secret fiele sonst erst auf, wenn bei allen Anwendern das Update scheitert.
  const pubkey = JSON.parse(read("apps/desktop/src-tauri/tauri.conf.json")).plugins.updater.pubkey;
  const checked = new Set();
  for (const { url, signature } of Object.values(list.platforms)) {
    const name = url.split("/").pop();
    if (checked.has(name)) continue;
    checked.add(name);
    const problem = signatureProblem(pubkey, signature, readFileSync(join(dir, name)));
    if (problem) fail(`${name}: ${problem}.`);
  }
  console.log(`✓ ${checked.size} Update-Signaturen passen zum Schlüssel der App`);
  writeFileSync(join(dir, "latest.json"), JSON.stringify(list, null, 2) + "\n");
  const sums = [...names, "latest.json"].map((name) => ({ name, sha256: createHash("sha256").update(readFileSync(join(dir, name))).digest("hex") }));
  writeFileSync(join(dir, "SHA256SUMS"), checksumLines(sums));
  console.log(`✓ latest.json für ${version}: ${Object.keys(list.platforms).join(", ")}`);
  console.log(`✓ SHA256SUMS für ${sums.length} Dateien`);
  if (isPrerelease(version)) console.log("! Vorabversion: als „Pre-release“ veröffentlichen, dann wird sie installierten Apps nicht angeboten.");
}

const commands = { check, set, notes, collect, manifest };
if (!commands[command]) fail(`Unbekannter Befehl „${command ?? ""}“. Möglich: ${Object.keys(commands).join(", ")}`);
commands[command]();
