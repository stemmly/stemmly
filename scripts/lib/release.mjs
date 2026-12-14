// Bausteine für Releases: eine Versionsnummer für das ganze Projekt,
// Neuerungen aus den beiden CHANGELOG-Dateien, Namen der Installationspakete
// und die Update-Liste (`latest.json`), aus der installierte Apps erfahren,
// dass es eine neue Version gibt. Aufgerufen von `scripts/release.mjs`.
//
// Alles hier ist ohne Seiteneffekte und in `release.test.mjs` geprüft.
import { createHash, createPublicKey, verify } from "node:crypto";

/** SemVer: 1.2.3 oder Vorabversion 1.2.3-beta.1 (ohne Build-Angabe). */
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$/;

export const isVersion = (v) => typeof v === "string" && SEMVER.test(v);
/** Vorabversion (Beta …): wird als „Pre-release“ veröffentlicht und nicht als Update angeboten. */
export const isPrerelease = (v) => isVersion(v) && v.includes("-");
/** Git-Tag eines Releases. */
export const tagOf = (version) => `v${version}`;

// ---------------------------------------------------------------- Versionen

/** Dateien, in denen die Versionsnummer steht (relativ zur Wurzel des Repos). */
export const VERSION_FILES = [
  "package.json",
  "package-lock.json",
  "apps/desktop/package.json",
  "apps/server/package.json",
  "apps/website/package.json",
  "packages/gedcom-core/package.json",
  "apps/desktop/src-tauri/tauri.conf.json",
  "apps/desktop/src-tauri/Cargo.toml",
  "apps/desktop/src-tauri/Cargo.lock",
];

/** Arbeitsbereiche, deren Version auch in `package-lock.json` steht. */
const LOCK_WORKSPACES = ["", "apps/desktop", "apps/server", "apps/website", "packages/gedcom-core"];
const CARGO_PACKAGE = "stemmly-desktop";

/** `"version": "…"` der obersten Ebene einer JSON-Datei (erste Fundstelle mit zwei Leerzeichen Einzug). */
const JSON_VERSION = /^( {2}"version": ")([^"]*)(")/m;
/** `version = "…"` im Abschnitt `[package]` von Cargo.toml. */
const CARGO_TOML_VERSION = /(\[package\][^[]*?\nversion = ")([^"]*)(")/;
/** Eintrag des eigenen Pakets in Cargo.lock. */
const cargoLockVersion = () => new RegExp(`(\\[\\[package\\]\\]\\nname = "${CARGO_PACKAGE}"\\nversion = ")([^"]*)(")`);

function packageLockVersions(text) {
  const lock = JSON.parse(text);
  const found = [lock.version, ...LOCK_WORKSPACES.map((w) => lock.packages?.[w]?.version)];
  return found.map((v) => v ?? null);
}

/** Alle Versionsangaben einer Datei (normalerweise eine; `package-lock.json` hat mehrere). */
export function versionsIn(file, text) {
  if (file === "package-lock.json") return packageLockVersions(text);
  const re = file.endsWith("Cargo.toml") ? CARGO_TOML_VERSION : file.endsWith("Cargo.lock") ? cargoLockVersion() : JSON_VERSION;
  const m = re.exec(text);
  return [m ? m[2] : null];
}

/** Setzt die Version in einer Datei; alles andere bleibt Zeichen für Zeichen gleich. */
export function withVersion(file, text, version) {
  if (!isVersion(version)) throw new Error(`Keine gültige Version: ${version}`);
  if (file === "package-lock.json") {
    // gezielt ersetzen statt neu zu schreiben: so ändert sich nur, was sich ändern soll
    let out = text.replace(JSON_VERSION, `$1${version}$3`);
    for (const workspace of LOCK_WORKSPACES) {
      const key = JSON.stringify(workspace);
      const re = new RegExp(`(\\n {4}${key.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&")}: \\{\\n(?: {6}"name": "[^"]*",\\n)? {6}"version": ")([^"]*)(")`);
      if (!re.test(out)) throw new Error(`package-lock.json: Arbeitsbereich ${key} nicht gefunden`);
      out = out.replace(re, `$1${version}$3`);
    }
    return out;
  }
  const re = file.endsWith("Cargo.toml") ? CARGO_TOML_VERSION : file.endsWith("Cargo.lock") ? cargoLockVersion() : JSON_VERSION;
  if (!re.test(text)) throw new Error(`${file}: keine Versionsangabe gefunden`);
  return text.replace(re, `$1${version}$3`);
}

/**
 * Prüft, dass überall dieselbe gültige Version steht. `files`: Name → Inhalt.
 * Liefert die Version und die Liste der Abweichungen (leer = in Ordnung).
 */
export function checkVersions(files) {
  const problems = [];
  const seen = new Map();
  for (const [file, text] of Object.entries(files)) {
    for (const v of versionsIn(file, text)) {
      if (v === null) problems.push(`${file}: keine Versionsangabe gefunden`);
      else seen.set(v, [...(seen.get(v) ?? []), file]);
    }
  }
  const version = files["apps/desktop/src-tauri/tauri.conf.json"] ? versionsIn("apps/desktop/src-tauri/tauri.conf.json", files["apps/desktop/src-tauri/tauri.conf.json"])[0] : [...seen.keys()][0];
  if (version && !isVersion(version)) problems.push(`„${version}“ ist keine gültige Version (erwartet: 1.2.3 oder 1.2.3-beta.1)`);
  for (const [v, where] of seen) {
    if (v !== version) problems.push(`${[...new Set(where)].join(", ")}: ${v} statt ${version}`);
  }
  return { version: version ?? null, problems };
}

// ---------------------------------------------------------------- Changelog

/** Die beiden Dateien mit den Neuerungen und die Überschrift für noch nicht Veröffentlichtes. */
export const CHANGELOGS = [
  { file: "CHANGELOG.md", locale: "de", unreleased: "Unveröffentlicht", heading: "Neu in dieser Version" },
  { file: "CHANGELOG.en.md", locale: "en", unreleased: "Unreleased", heading: "What's new" },
];

const escapeRe = (s) => s.replace(/[/\\^$*+?.()|[\]{}-]/g, "\\$&");

/** Text des Abschnitts `## [name]` (ohne Überschrift, ohne Leerzeilen am Rand); null = fehlt. */
export function changelogSection(text, name) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((l) => new RegExp(`^## \\[${escapeRe(name)}\\]`).test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  // Verweise am Dateiende („[1.0.0]: https://…“) gehören nicht zum Abschnitt
  const body = lines.slice(start + 1, end).filter((l) => !/^\[[^\]]+\]: /.test(l));
  return body.join("\n").trim();
}

/** Datum eines Abschnitts (`## [1.0.0] – 2027-01-31`); null = keins. */
export function changelogDate(text, version) {
  const m = new RegExp(`^## \\[${escapeRe(version)}\\]\\s*[–-]\\s*(\\d{4}-\\d{2}-\\d{2})\\s*$`, "m").exec(text);
  return m ? m[1] : null;
}

/**
 * Macht aus „Unveröffentlicht“ den Abschnitt der neuen Version (mit Datum) und
 * legt darüber einen leeren Abschnitt für das Nächste an.
 */
export function releaseChangelog(text, unreleased, version, date) {
  const heading = new RegExp(`^## \\[${escapeRe(unreleased)}\\][^\\n]*$`, "m");
  if (!heading.test(text)) throw new Error(`Abschnitt „## [${unreleased}]“ fehlt`);
  if (changelogSection(text, version) !== null) throw new Error(`Abschnitt für ${version} gibt es schon`);
  if (!changelogSection(text, unreleased)) throw new Error(`Unter „${unreleased}“ steht nichts, das veröffentlicht werden könnte`);
  return text.replace(heading, `## [${unreleased}]\n\n## [${version}] – ${date}`);
}

/**
 * Text des GitHub-Releases: Neuerungen auf Deutsch und Englisch.
 * `sections`: [{ heading, body }] in der Reihenfolge von `CHANGELOGS`.
 */
export function releaseNotes(sections) {
  return sections.map((s) => `## ${s.heading}\n\n${s.body}`).join("\n\n") + "\n";
}

// ---------------------------------------------------------------- Pakete

/** Rechnerarchitektur aus einem Paketnamen bzw. Build-Pfad; `universal` = macOS für Intel und Apple Silicon. */
export function archOf(name) {
  if (/universal/i.test(name)) return "universal";
  if (/aarch64|arm64/i.test(name)) return "aarch64";
  if (/x86_64|amd64|x64/i.test(name)) return "x86_64";
  return null;
}

/** Paketarten, an der Endung erkannt. `updater`: Die App kann sich daraus selbst aktualisieren. */
const KINDS = [
  { kind: "appimage", os: "linux", re: /\.AppImage$/, updater: true },
  { kind: "deb", os: "linux", re: /\.deb$/, updater: false },
  { kind: "rpm", os: "linux", re: /\.rpm$/, updater: false },
  { kind: "nsis", os: "windows", re: /-setup\.exe$/, updater: true },
  { kind: "app", os: "darwin", re: /\.app\.tar\.gz$/, updater: true },
  { kind: "dmg", os: "darwin", re: /\.dmg$/, updater: false },
];

/**
 * Versionsnummer im Debian-Paket. Bei Debian trennt der Bindestrich die
 * Paket-Revision ab: `1.0.0-beta.1` gälte als neuer als `1.0.0`, und apt
 * behandelte das spätere Update als Downgrade. Mit Tilde sortiert die
 * Vorabversion davor (`1.0.0~beta.1` < `1.0.0`); beim rpm setzt Tauri sie
 * selbst so.
 */
export function debianVersion(version) {
  return version.replace("-", "~");
}

/** Art eines Pakets ({ kind, os, updater }); null = keine Datei, die veröffentlicht wird. */
export function kindOf(name) {
  const found = KINDS.find((k) => k.re.test(name));
  return found ? { kind: found.kind, os: found.os, updater: found.updater } : null;
}

/**
 * Name, unter dem ein gebautes Paket veröffentlicht wird. Tauri benennt die
 * Pakete bereits mit Version und Architektur — außer dem macOS-Update-Paket
 * (`Stemmly.app.tar.gz`), das hier beides erhält. `path`: Pfad im Build-Ordner
 * (daraus ergibt sich bei macOS die Architektur). null = nicht veröffentlichen.
 */
export function assetName(path, version, hostArch = "x86_64") {
  const name = path.split(/[\\/]/).pop();
  const sig = name.endsWith(".sig");
  const base = sig ? name.slice(0, -4) : name;
  const kind = kindOf(base);
  if (!kind) return null;
  // .deb und .rpm aktualisieren sich nicht selbst: ihre Signatur braucht niemand
  if (sig && !kind.updater) return null;
  let out = base;
  if (kind.kind === "app") {
    const arch = archOf(path.replace(/[\\/][^\\/]*$/, "")) ?? hostArch;
    out = `Stemmly_${version}_${arch}.app.tar.gz`;
  } else if (!base.includes(version)) {
    // Überbleibsel eines früheren Builds im selben Ordner
    return null;
  }
  return sig ? `${out}.sig` : out;
}

// ---------------------------------------------------------------- Update-Liste

/** Schlüssel der Update-Liste für ein Paket: erst mit, dann ohne Paketart (so sucht der Updater). */
function targetsOf(kind, arch) {
  const archs = arch === "universal" ? ["aarch64", "x86_64"] : [arch];
  return archs.flatMap((a) => [`${kind.os}-${a}-${kind.kind}`, `${kind.os}-${a}`]);
}

/** Plattformen, die in jeder vollständigen Update-Liste stehen müssen. */
export const REQUIRED_TARGETS = ["linux-x86_64", "windows-x86_64", "darwin-aarch64", "darwin-x86_64"];

/**
 * Baut die Update-Liste (`latest.json`) für den Tauri-Updater.
 * `assets`: [{ name, signature }] — `signature` ist der Inhalt der `.sig`-Datei
 * (null, wenn es keine gibt). `baseUrl`: Adresse des Releases ohne Dateiname.
 */
export function updateManifest({ version, pubDate, notes = "", baseUrl, assets, allowPartial = false }) {
  if (!isVersion(version)) throw new Error(`Keine gültige Version: ${version}`);
  const platforms = {};
  for (const asset of assets) {
    const kind = kindOf(asset.name);
    if (!kind?.updater) continue;
    const arch = archOf(asset.name);
    if (!arch) throw new Error(`${asset.name}: Architektur nicht erkennbar`);
    if (!asset.name.includes(version)) throw new Error(`${asset.name}: gehört nicht zu Version ${version}`);
    const signature = asset.signature?.trim();
    if (!signature) throw new Error(`${asset.name}: Signatur (.sig) fehlt — ohne sie lehnt die App das Update ab`);
    if (!isSignature(signature)) throw new Error(`${asset.name}: .sig-Datei enthält keine Signatur`);
    for (const target of targetsOf(kind, arch)) {
      if (platforms[target]) throw new Error(`Zwei Pakete für ${target}: ${platforms[target].url.split("/").pop()} und ${asset.name}`);
      platforms[target] = { signature, url: `${baseUrl.replace(/\/$/, "")}/${asset.name}` };
    }
  }
  const missing = REQUIRED_TARGETS.filter((t) => !platforms[t]);
  if (missing.length > 0 && !allowPartial) throw new Error(`In der Update-Liste fehlen: ${missing.join(", ")}`);
  const sorted = Object.fromEntries(Object.entries(platforms).sort(([a], [b]) => a.localeCompare(b)));
  return { version, notes, pub_date: pubDate, platforms: sorted };
}

/** Signatur des Tauri-Updaters: Base64 einer minisign-Signatur. */
export function isSignature(text) {
  if (!/^[A-Za-z0-9+/=\s]+$/.test(text)) return false;
  try {
    return Buffer.from(text, "base64").toString("utf8").startsWith("untrusted comment:");
  } catch {
    return false;
  }
}

/** Zerlegt eine minisign-Datei (Base64 der ganzen Datei, wie Tauri sie ablegt) in ihre Zeilen. */
function minisignLines(base64) {
  return Buffer.from(base64.trim(), "base64").toString("utf8").split(/\r?\n/);
}

/** Ed25519-Schlüssel aus 32 rohen Bytes. */
function ed25519Key(raw) {
  return createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), raw]), format: "der", type: "spki" });
}

/**
 * Prüft die Update-Signatur einer Datei gegen den öffentlichen Schlüssel aus
 * `tauri.conf.json` — so, wie es die installierte App vor dem Einspielen tut.
 * Liefert null, wenn alles passt, sonst den Grund.
 */
export function signatureProblem(pubkeyBase64, signatureBase64, bytes) {
  let key, sig, globalSig, trusted;
  try {
    key = Buffer.from(minisignLines(pubkeyBase64)[1], "base64");
    const lines = minisignLines(signatureBase64);
    sig = Buffer.from(lines[1], "base64");
    trusted = lines[2].replace(/^trusted comment: /, "");
    globalSig = Buffer.from(lines[3], "base64");
  } catch {
    return "Schlüssel oder Signatur sind nicht lesbar";
  }
  if (key.length !== 42 || key.subarray(0, 2).toString() !== "Ed") return "öffentlicher Schlüssel hat ein unbekanntes Format";
  if (sig.length !== 74 || globalSig.length !== 64) return "Signatur hat ein unbekanntes Format";
  const algorithm = sig.subarray(0, 2).toString();
  if (algorithm !== "ED" && algorithm !== "Ed") return "Signatur hat ein unbekanntes Verfahren";
  if (!sig.subarray(2, 10).equals(key.subarray(2, 10))) return "Signatur stammt von einem anderen Schlüssel als dem in tauri.conf.json";
  const publicKey = ed25519Key(key.subarray(10));
  // „ED“: signiert ist der BLAKE2b-Hash der Datei; „Ed“ (alt): die Datei selbst
  const message = algorithm === "ED" ? createHash("blake2b512").update(bytes).digest() : bytes;
  if (!verify(null, message, publicKey, sig.subarray(10))) return "Signatur passt nicht zum Inhalt der Datei";
  if (!verify(null, Buffer.concat([sig.subarray(10), Buffer.from(trusted, "utf8")]), publicKey, globalSig)) return "Kommentar der Signatur wurde verändert";
  return null;
}

/** Zeilen der Datei SHA256SUMS (Format von `sha256sum`), nach Name sortiert. */
export function checksumLines(entries) {
  return (
    [...entries]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => `${e.sha256}  ${e.name}`)
      .join("\n") + "\n"
  );
}
