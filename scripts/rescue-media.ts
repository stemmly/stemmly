/**
 * Rettet entfernte Medien-Verweise (MyHeritage-CDN-URLs mit ablaufenden
 * Tokens) in einen lokalen Ordner: lädt jede http(s)-FILE-URL herunter nach
 * <ged-ordner>/medien/ und schreibt den FILE-Eintrag auf den relativen Pfad
 * um. Die GEDCOM-Datei wird vorher gesichert; fehlgeschlagene Downloads
 * bleiben unverändert.
 *
 * Aufruf:  npx tsx scripts/rescue-media.ts pfad/zur/datei.ged
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parseGedcom, type GedcomNode } from "../packages/gedcom-core/src/parser";
import { serializeGedcom } from "../packages/gedcom-core/src/serializer";

if (!process.argv[2]) {
  console.error("Aufruf: npx tsx scripts/rescue-media.ts pfad/zur/datei.ged");
  process.exit(1);
}
const gedPath = resolve(process.argv[2]);
const gedDir = dirname(gedPath);
const mediaDir = join(gedDir, "medien");

const original = readFileSync(gedPath, "utf-8");
const file = parseGedcom(original);

/** Alle FILE-Knoten mit http(s)-URL, rekursiv über alle Datensätze. */
function collectRemoteFiles(nodes: GedcomNode[], out: GedcomNode[] = []): GedcomNode[] {
  for (const n of nodes) {
    if (n.tag === "FILE" && n.value && /^https?:\/\//.test(n.value)) out.push(n);
    collectRemoteFiles(n.children, out);
  }
  return out;
}

function fileNameFor(url: string): string {
  const name = basename(new URL(url).pathname).replace(/[^\w.\-]/g, "_");
  return name || "bild.jpg";
}

const remote = collectRemoteFiles(file.records);
console.log(`${remote.length} entfernte Medien-Verweise gefunden.`);
if (remote.length === 0) process.exit(0);

mkdirSync(mediaDir, { recursive: true });

// Gleiche URL kann mehrfach referenziert sein — nur einmal laden.
const downloaded = new Map<string, string>(); // URL → relativer Pfad
let ok = 0;
const failed: string[] = [];

for (const node of remote) {
  const url = node.value!;
  if (!downloaded.has(url)) {
    const name = fileNameFor(url);
    const target = join(mediaDir, name);
    try {
      if (!existsSync(target)) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        writeFileSync(target, Buffer.from(await res.arrayBuffer()));
      }
      downloaded.set(url, `medien/${name}`);
      ok += 1;
      console.log(`  ✓ ${name}`);
    } catch (e) {
      failed.push(`  ✗ ${url.slice(0, 70)}… (${(e as Error).message})`);
      continue;
    }
  }
  node.value = downloaded.get(url)!;
  node.trail = undefined;
}

if (failed.length > 0) {
  console.log(`\n${failed.length} Download(s) fehlgeschlagen (Verweis bleibt unverändert):`);
  for (const f of failed) console.log(f);
  console.log(
    "\nHinweis: MyHeritage-URLs enthalten Ablauf-Tokens. Bei HTTP 403 hilft nur" +
      " ein frischer Export aus MyHeritage — direkt danach dieses Skript ausführen.",
  );
}

if (ok > 0) {
  const backup = gedPath + `.vor-fotorettung-${new Date().toISOString().slice(0, 10)}.bak`;
  if (!existsSync(backup)) copyFileSync(gedPath, backup);
  writeFileSync(gedPath, serializeGedcom(file));
  console.log(`\n${ok} Datei(en) gespeichert in ${mediaDir}`);
  console.log(`GEDCOM aktualisiert (Backup: ${basename(backup)}).`);
} else {
  console.log("\nKeine Änderungen an der GEDCOM-Datei.");
}
