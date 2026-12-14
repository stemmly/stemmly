// Release-Bausteine: Versionen, Changelog, Paketnamen und die Update-Liste.
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  archOf,
  assetName,
  changelogDate,
  changelogSection,
  debianVersion,
  CHANGELOGS,
  checksumLines,
  checkVersions,
  isPrerelease,
  isSignature,
  isVersion,
  kindOf,
  releaseChangelog,
  releaseNotes,
  signatureProblem,
  REQUIRED_TARGETS,
  updateManifest,
  VERSION_FILES,
  versionsIn,
  withVersion,
} from "./release.mjs";

const root = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const repoFiles = () => Object.fromEntries(VERSION_FILES.map((f) => [f, root(f)]));
/** So sieht der Inhalt einer .sig-Datei aus: Base64 einer minisign-Signatur. */
const sig = (n) => Buffer.from(`untrusted comment: signature from tauri secret key\nRUT${n}\n`).toString("base64");

describe("Versionsnummern", () => {
  it("erkennt gültige Versionen", () => {
    for (const v of ["0.1.0", "1.0.0", "12.3.45", "1.0.0-beta.1", "1.0.0-rc1"]) expect(isVersion(v), v).toBe(true);
    for (const v of ["1.0", "v1.0.0", "1.0.0.0", "01.0.0", "1.0.0+build", "1.0.0-", ""]) expect(isVersion(v), v).toBe(false);
    expect(isPrerelease("1.0.0-beta.1")).toBe(true);
    expect(isPrerelease("1.0.0")).toBe(false);
  });

  it("im Repository steht überall dieselbe Version", () => {
    const { version, problems } = checkVersions(repoFiles());
    expect(problems).toEqual([]);
    expect(isVersion(version)).toBe(true);
  });

  it("setzt die Version in jeder Datei und ändert sonst nichts", () => {
    const before = repoFiles();
    const { version: old } = checkVersions(before);
    const next = "98.76.54";
    const after = Object.fromEntries(Object.entries(before).map(([f, text]) => [f, withVersion(f, text, next)]));
    expect(checkVersions(after)).toEqual({ version: next, problems: [] });
    for (const [file, text] of Object.entries(after)) {
      // zurückgesetzt ist die Datei wieder Zeichen für Zeichen die alte
      expect(withVersion(file, text, old), file).toBe(before[file]);
      // nur Zeilen mit einer Versionsangabe unterscheiden sich
      const a = before[file].split("\n");
      const b = text.split("\n");
      expect(b.length, file).toBe(a.length);
      const changed = b.filter((line, i) => line !== a[i]);
      expect(changed.length, file).toBe(versionsIn(file, text).length);
      for (const line of changed) expect(line, file).toMatch(/version/);
    }
  });

  it("lässt die Versionen fremder Pakete in Ruhe", () => {
    const lock = withVersion("apps/desktop/src-tauri/Cargo.lock", root("apps/desktop/src-tauri/Cargo.lock"), "98.76.54");
    expect(lock.match(/version = "98\.76\.54"/g)).toHaveLength(1);
    const npm = withVersion("package-lock.json", root("package-lock.json"), "98.76.54");
    expect(npm.match(/"version": "98\.76\.54"/g)).toHaveLength(6);
  });

  it("meldet Abweichungen mit Datei", () => {
    const files = repoFiles();
    files["apps/desktop/src-tauri/Cargo.toml"] = withVersion("apps/desktop/src-tauri/Cargo.toml", files["apps/desktop/src-tauri/Cargo.toml"], "9.9.9");
    const { problems } = checkVersions(files);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/Cargo\.toml: 9\.9\.9 statt /);
  });

  it("lehnt ungültige Versionen ab", () => {
    expect(() => withVersion("package.json", root("package.json"), "1.0")).toThrow(/Keine gültige Version/);
    expect(() => withVersion("package.json", "{}", "1.0.0")).toThrow(/keine Versionsangabe/);
  });
});

describe("Changelog", () => {
  const text = [
    "# Änderungen",
    "",
    "## [Unveröffentlicht]",
    "",
    "### Neu",
    "",
    "- Geschichten",
    "",
    "## [1.0.0] – 2027-01-31",
    "",
    "### Neu",
    "",
    "- Erste Version",
    "",
    "[1.0.0]: https://github.com/stemmly/stemmly/releases/tag/v1.0.0",
    "",
  ].join("\n");

  it("liest den Abschnitt einer Version", () => {
    expect(changelogSection(text, "1.0.0")).toBe("### Neu\n\n- Erste Version");
    expect(changelogSection(text, "Unveröffentlicht")).toBe("### Neu\n\n- Geschichten");
    expect(changelogSection(text, "2.0.0")).toBeNull();
    // 1.0.0 ist nicht 1.0.0-beta.1 und nicht 11.0.0
    expect(changelogSection(text, "1.0")).toBeNull();
    expect(changelogDate(text, "1.0.0")).toBe("2027-01-31");
    expect(changelogDate(text, "Unveröffentlicht")).toBeNull();
  });

  it("schließt „Unveröffentlicht“ zur neuen Version ab", () => {
    const next = releaseChangelog(text, "Unveröffentlicht", "1.1.0", "2027-03-01");
    expect(changelogSection(next, "1.1.0")).toBe("### Neu\n\n- Geschichten");
    expect(changelogDate(next, "1.1.0")).toBe("2027-03-01");
    expect(changelogSection(next, "Unveröffentlicht")).toBe("");
    expect(changelogSection(next, "1.0.0")).toBe("### Neu\n\n- Erste Version");
    // Reihenfolge: Unveröffentlicht, neu, alt
    expect(next.indexOf("[Unveröffentlicht]")).toBeLessThan(next.indexOf("[1.1.0]"));
    expect(next.indexOf("[1.1.0]")).toBeLessThan(next.indexOf("[1.0.0]"));
  });

  it("veröffentlicht nichts Leeres und nichts doppelt", () => {
    expect(() => releaseChangelog(text, "Unveröffentlicht", "1.0.0", "2027-03-01")).toThrow(/gibt es schon/);
    const empty = releaseChangelog(text, "Unveröffentlicht", "1.1.0", "2027-03-01");
    expect(() => releaseChangelog(empty, "Unveröffentlicht", "1.2.0", "2027-04-01")).toThrow(/steht nichts/);
    expect(() => releaseChangelog("# leer\n", "Unveröffentlicht", "1.0.0", "2027-03-01")).toThrow(/fehlt/);
  });

  it("stellt die Neuerungen in beiden Sprachen zusammen", () => {
    const notes = releaseNotes([
      { heading: "Neu in dieser Version", body: "- Geschichten" },
      { heading: "What's new", body: "- Stories" },
    ]);
    expect(notes).toBe("## Neu in dieser Version\n\n- Geschichten\n\n## What's new\n\n- Stories\n");
  });

  it("beide Dateien des Repositorys haben denselben Aufbau", () => {
    const versions = CHANGELOGS.map((c) => {
      const content = root(c.file);
      expect(changelogSection(content, c.unreleased), c.file).not.toBeNull();
      return [...content.matchAll(/^## \[([^\]]+)\]/gm)].map((m) => m[1]).filter((v) => v !== c.unreleased);
    });
    expect(versions[0]).toEqual(versions[1]);
    for (const v of versions[0]) {
      expect(isVersion(v), v).toBe(true);
      // gleiches Datum in beiden Sprachen
      expect(changelogDate(root("CHANGELOG.md"), v)).toBe(changelogDate(root("CHANGELOG.en.md"), v));
    }
  });
});

describe("Installationspakete", () => {
  it("Vorabversionen sortieren im Debian-Paket vor der fertigen Version", () => {
    expect(debianVersion("1.0.0-beta.1")).toBe("1.0.0~beta.1");
    expect(debianVersion("1.0.0-rc.2")).toBe("1.0.0~rc.2");
    expect(debianVersion("1.2.3")).toBe("1.2.3");
  });

  it("erkennt Art und Architektur", () => {
    expect(kindOf("Stemmly_1.2.3_amd64.AppImage")).toEqual({ kind: "appimage", os: "linux", updater: true });
    expect(kindOf("Stemmly_1.2.3_amd64.deb")?.updater).toBe(false);
    expect(kindOf("Stemmly-1.2.3-1.x86_64.rpm")?.kind).toBe("rpm");
    expect(kindOf("Stemmly_1.2.3_x64-setup.exe")).toEqual({ kind: "nsis", os: "windows", updater: true });
    expect(kindOf("Stemmly_1.2.3_universal.dmg")?.kind).toBe("dmg");
    expect(kindOf("Stemmly_1.2.3_universal.app.tar.gz")?.kind).toBe("app");
    expect(kindOf("stemmly-desktop.exe")).toBeNull();
    expect(kindOf("latest.json")).toBeNull();
    expect(archOf("Stemmly_1.2.3_amd64.AppImage")).toBe("x86_64");
    expect(archOf("Stemmly_1.2.3_x64-setup.exe")).toBe("x86_64");
    expect(archOf("Stemmly-1.2.3-1.aarch64.rpm")).toBe("aarch64");
    expect(archOf("Stemmly_1.2.3_universal.dmg")).toBe("universal");
    expect(archOf("Stemmly.exe")).toBeNull();
  });

  it("benennt die Dateien eines Builds für das Release", () => {
    const linux = "/r/target/release/bundle";
    expect(assetName(`${linux}/appimage/Stemmly_1.2.3_amd64.AppImage`, "1.2.3")).toBe("Stemmly_1.2.3_amd64.AppImage");
    expect(assetName(`${linux}/appimage/Stemmly_1.2.3_amd64.AppImage.sig`, "1.2.3")).toBe("Stemmly_1.2.3_amd64.AppImage.sig");
    expect(assetName(`${linux}/rpm/Stemmly-1.2.3-1.x86_64.rpm`, "1.2.3")).toBe("Stemmly-1.2.3-1.x86_64.rpm");
    // macOS-Update-Paket: Version und Architektur kommen aus dem Build-Pfad
    const mac = "/r/target/universal-apple-darwin/release/bundle/macos";
    expect(assetName(`${mac}/Stemmly.app.tar.gz`, "1.2.3")).toBe("Stemmly_1.2.3_universal.app.tar.gz");
    expect(assetName(`${mac}/Stemmly.app.tar.gz.sig`, "1.2.3")).toBe("Stemmly_1.2.3_universal.app.tar.gz.sig");
    expect(assetName("/r/target/release/bundle/macos/Stemmly.app.tar.gz", "1.2.3", "aarch64")).toBe("Stemmly_1.2.3_aarch64.app.tar.gz");
    // Windows-Pfade
    expect(assetName("D:\\a\\target\\release\\bundle\\nsis\\Stemmly_1.2.3_x64-setup.exe", "1.2.3")).toBe("Stemmly_1.2.3_x64-setup.exe");
  });

  it("veröffentlicht Signaturen nur für Update-Pakete", () => {
    expect(assetName("/r/target/release/bundle/deb/Stemmly_1.2.3_amd64.deb.sig", "1.2.3")).toBeNull();
    expect(assetName("/r/target/release/bundle/rpm/Stemmly-1.2.3-1.x86_64.rpm.sig", "1.2.3")).toBeNull();
    expect(assetName("/r/target/release/bundle/nsis/Stemmly_1.2.3_x64-setup.exe.sig", "1.2.3")).toBe("Stemmly_1.2.3_x64-setup.exe.sig");
  });

  it("lässt Fremdes und Überbleibsel älterer Builds weg", () => {
    expect(assetName("/r/target/release/bundle/deb/Stemmly_1.2.2_amd64.deb", "1.2.3")).toBeNull();
    expect(assetName("/r/target/release/bundle/dmg/bundle_dmg.sh", "1.2.3")).toBeNull();
    expect(assetName("/r/target/release/bundle/dmg/icon.icns", "1.2.3")).toBeNull();
  });
});

describe("Update-Liste (latest.json)", () => {
  const baseUrl = "https://github.com/stemmly/stemmly/releases/download/v1.2.3";
  const assets = [
    { name: "Stemmly_1.2.3_amd64.AppImage", signature: sig(1) },
    { name: "Stemmly_1.2.3_amd64.deb", signature: null },
    { name: "Stemmly-1.2.3-1.x86_64.rpm", signature: null },
    { name: "Stemmly_1.2.3_x64-setup.exe", signature: sig(2) },
    { name: "Stemmly_1.2.3_universal.app.tar.gz", signature: `${sig(3)}\n` },
    { name: "Stemmly_1.2.3_universal.dmg", signature: null },
  ];
  const build = (over = {}) => updateManifest({ version: "1.2.3", pubDate: "2027-01-31T10:00:00Z", baseUrl, assets, ...over });

  it("enthält jede Plattform, mit und ohne Paketart", () => {
    const list = build();
    expect(list.version).toBe("1.2.3");
    expect(list.pub_date).toBe("2027-01-31T10:00:00Z");
    expect(Object.keys(list.platforms)).toEqual([
      "darwin-aarch64",
      "darwin-aarch64-app",
      "darwin-x86_64",
      "darwin-x86_64-app",
      "linux-x86_64",
      "linux-x86_64-appimage",
      "windows-x86_64",
      "windows-x86_64-nsis",
    ]);
    for (const target of REQUIRED_TARGETS) expect(list.platforms[target], target).toBeDefined();
    expect(list.platforms["linux-x86_64"]).toEqual({ signature: sig(1), url: `${baseUrl}/Stemmly_1.2.3_amd64.AppImage` });
    expect(list.platforms["windows-x86_64-nsis"].url).toBe(`${baseUrl}/Stemmly_1.2.3_x64-setup.exe`);
    // ein Paket für beide Mac-Architekturen; Zeilenumbruch der .sig-Datei entfernt
    expect(list.platforms["darwin-aarch64"]).toEqual(list.platforms["darwin-x86_64"]);
    expect(list.platforms["darwin-aarch64"].signature).toBe(sig(3));
  });

  it("entspricht der Beispiel-Liste, die auch der Rust-Teil gegen das Updater-Plugin prüft", () => {
    // testdata/release/latest.json neu schreiben: UPDATE_FIXTURES=1 npx vitest run scripts
    const file = new URL("../../testdata/release/latest.json", import.meta.url);
    const text = JSON.stringify(build(), null, 2) + "\n";
    if (process.env.UPDATE_FIXTURES) writeFileSync(file, text);
    expect(readFileSync(file, "utf8")).toBe(text);
  });

  it("bietet .deb und .rpm nicht zum Selbst-Aktualisieren an", () => {
    const list = build();
    expect(list.platforms["linux-x86_64-deb"]).toBeUndefined();
    expect(list.platforms["linux-x86_64-rpm"]).toBeUndefined();
    expect(JSON.stringify(list)).not.toMatch(/\.deb|\.rpm|\.dmg/);
  });

  it("verlangt eine echte Signatur für jedes Update-Paket", () => {
    const without = assets.map((a) => (a.name.endsWith(".exe") ? { ...a, signature: null } : a));
    expect(() => build({ assets: without })).toThrow(/setup\.exe: Signatur \(\.sig\) fehlt/);
    const path = assets.map((a) => (a.name.endsWith(".exe") ? { ...a, signature: "Stemmly_1.2.3_x64-setup.exe.sig" } : a));
    expect(() => build({ assets: path })).toThrow(/enthält keine Signatur/);
    expect(isSignature(sig(1))).toBe(true);
    expect(isSignature("https://example.org/x.sig")).toBe(false);
    expect(isSignature(Buffer.from("irgendwas").toString("base64"))).toBe(false);
  });

  it("bricht ab, wenn eine Plattform fehlt", () => {
    const noMac = assets.filter((a) => !a.name.includes("universal"));
    expect(() => build({ assets: noMac })).toThrow(/fehlen: darwin-aarch64, darwin-x86_64/);
    // Probelauf auf einem Rechner: ausdrücklich unvollständig
    const partial = build({ assets: noMac, allowPartial: true });
    expect(Object.keys(partial.platforms)).toEqual(["linux-x86_64", "linux-x86_64-appimage", "windows-x86_64", "windows-x86_64-nsis"]);
  });

  it("mischt keine Versionen und keine doppelten Pakete", () => {
    const old = [...assets.slice(1), { name: "Stemmly_1.2.2_amd64.AppImage", signature: sig(1) }];
    expect(() => build({ assets: old })).toThrow(/gehört nicht zu Version 1\.2\.3/);
    const twice = [...assets, { name: "Stemmly_1.2.3_x86_64.AppImage", signature: sig(4) }];
    expect(() => build({ assets: twice })).toThrow(/Zwei Pakete für linux-x86_64/);
    expect(() => build({ version: "1.2" })).toThrow(/Keine gültige Version/);
  });

  it("schreibt Prüfsummen im Format von sha256sum", () => {
    expect(checksumLines([{ name: "b.deb", sha256: "22" }, { name: "a.exe", sha256: "11" }])).toBe("11  a.exe\n22  b.deb\n");
  });
});

describe("Update-Signatur prüfen (minisign)", () => {
  /** Schlüsselpaar und Signatur im Format von `tauri signer`: Base64 der ganzen minisign-Datei. */
  function keyPair(id = "A1B2C3D4E5F6A7B8") {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
    const keyId = Buffer.from(id, "hex");
    const pub = Buffer.from(`untrusted comment: minisign public key: ${id}\n${Buffer.concat([Buffer.from("Ed"), keyId, raw]).toString("base64")}\n`).toString("base64");
    const signFile = (bytes, { trusted = "timestamp:1\tfile:x.AppImage", prehash = true } = {}) => {
      const signature = sign(null, prehash ? createHash("blake2b512").update(bytes).digest() : bytes, privateKey);
      const global = sign(null, Buffer.concat([signature, Buffer.from(trusted)]), privateKey);
      const first = Buffer.concat([Buffer.from(prehash ? "ED" : "Ed"), keyId, signature]).toString("base64");
      return Buffer.from(`untrusted comment: signature from tauri secret key\n${first}\ntrusted comment: ${trusted}\n${global.toString("base64")}\n`).toString("base64");
    };
    return { pub, signFile };
  }
  const file = Buffer.from("Inhalt eines Installationspakets");

  it("nimmt eine passende Signatur an", () => {
    const { pub, signFile } = keyPair();
    expect(signatureProblem(pub, signFile(file), file)).toBeNull();
    expect(signatureProblem(pub, signFile(file, { prehash: false }), file)).toBeNull();
    // Zeilenumbruch am Ende der .sig-Datei stört nicht
    expect(signatureProblem(pub, `${signFile(file)}\n`, file)).toBeNull();
  });

  it("erkennt eine veränderte Datei", () => {
    const { pub, signFile } = keyPair();
    expect(signatureProblem(pub, signFile(file), Buffer.from("anderer Inhalt"))).toMatch(/passt nicht zum Inhalt/);
  });

  it("erkennt den falschen Schlüssel", () => {
    const ours = keyPair();
    const other = keyPair("0102030405060708");
    expect(signatureProblem(ours.pub, other.signFile(file), file)).toMatch(/anderen Schlüssel/);
    // gleiche Kennung, anderer Schlüssel
    const forged = keyPair();
    expect(signatureProblem(ours.pub, forged.signFile(file), file)).toMatch(/passt nicht zum Inhalt/);
  });

  it("erkennt einen veränderten Kommentar und Unlesbares", () => {
    const { pub, signFile } = keyPair();
    const lines = Buffer.from(signFile(file), "base64").toString("utf8").replace("file:x.AppImage", "file:y.AppImage");
    expect(signatureProblem(pub, Buffer.from(lines).toString("base64"), file)).toMatch(/Kommentar/);
    expect(signatureProblem(pub, "Stemmly.AppImage.sig", file)).toMatch(/nicht lesbar|unbekanntes Format/);
    expect(signatureProblem("kein Schlüssel", signFile(file), file)).toMatch(/nicht lesbar|unbekanntes Format/);
  });

  it("der Schlüssel in tauri.conf.json ist ein minisign-Schlüssel", () => {
    const conf = JSON.parse(root("apps/desktop/src-tauri/tauri.conf.json"));
    const pubkey = conf.plugins.updater.pubkey;
    const text = Buffer.from(pubkey, "base64").toString("utf8");
    expect(text).toMatch(/^untrusted comment: minisign public key: [0-9A-F]{16}\n/);
    expect(Buffer.from(text.split("\n")[1], "base64")).toHaveLength(42);
    // Updates kommen ausschließlich per HTTPS aus den Releases dieses Projekts
    expect(conf.plugins.updater.endpoints).toEqual(["https://github.com/stemmly/stemmly/releases/latest/download/latest.json"]);
    expect(conf.plugins.updater.dangerousInsecureTransportProtocol).toBeUndefined();
    // Der Grundaufbau braucht keinen privaten Schlüssel (lokale Builds, Beiträge)
    expect(conf.bundle.createUpdaterArtifacts).toBeUndefined();
    expect(JSON.parse(root("apps/desktop/src-tauri/tauri.release.conf.json")).bundle.createUpdaterArtifacts).toBe(true);
  });
});
