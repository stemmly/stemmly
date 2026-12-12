/**
 * Server-Job: rettet entfernte Medien-Verweise (z. B. MyHeritage-CDN-URLs mit
 * ablaufenden Tokens) eines Baums in den lokalen Storage. Lädt jede http(s)-
 * FILE-URL herunter, legt sie als Medium unter `medien/<name>` ab und schreibt
 * den FILE-Eintrag auf den relativen Pfad um. Anschließend wird der GEDCOM-Text
 * in der DB ersetzt und die `version` erhöht (optimistisches Sperren).
 *
 * Aufruf:  npm run rescue:media -w @stemmly/server -- <tree-id>
 *
 * Das Frontend-Pendant scripts/rescue-media.ts arbeitet auf einer lokalen
 * .ged-Datei; dieses hier ist die serverseitige Variante für gespeicherte Bäume.
 */
import "../env";
import { basename } from "node:path";
import { eq } from "drizzle-orm";
import { parseGedcom, serializeGedcom, type GedcomNode } from "@stemmly/gedcom-core";
import { db, pool } from "../db/index";
import { trees } from "../db/schema";
import { extForMime, saveMedia } from "./service";
import { updateTree } from "../trees/service";

const treeId = process.argv[2];
if (!treeId) {
  console.error("Aufruf: npm run rescue:media -w @stemmly/server -- <tree-id>");
  process.exit(2);
}

const [tree] = await db.select().from(trees).where(eq(trees.id, treeId));
if (!tree) {
  console.error(`Kein Baum mit ID ${treeId} gefunden.`);
  process.exit(1);
}

const file = parseGedcom(tree.gedcomText);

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
if (remote.length === 0) {
  await pool.end();
  process.exit(0);
}

// Gleiche URL kann mehrfach referenziert sein — nur einmal laden.
const downloaded = new Map<string, string>(); // URL → relativer Pfad
let ok = 0;
const failed: string[] = [];

for (const node of remote) {
  const url = node.value!;
  if (!downloaded.has(url)) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const mime = (res.headers.get("content-type") ?? "").split(";")[0].trim();
      if (!extForMime(mime)) throw new Error(`Nicht unterstützter Typ: ${mime || "unbekannt"}`);
      const data = Buffer.from(await res.arrayBuffer());
      // overwrite: stabiler Pfad pro Dateiname, kein Aufblähen bei Wiederholung.
      const record = await saveMedia(treeId, `medien/${fileNameFor(url)}`, mime, data, {
        overwrite: true,
      });
      downloaded.set(url, record.relPath);
      ok += 1;
      console.log(`  ✓ ${record.relPath}`);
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
      " ein frischer Export aus MyHeritage — direkt danach diesen Job ausführen.",
  );
}

if (ok > 0) {
  const result = await updateTree(treeId, serializeGedcom(file), tree.version, {
    summary: `Fotos gesichert (${ok})`,
  });
  if (result.status !== "ok") {
    console.error("\nDer Baum wurde zwischenzeitlich geändert — bitte den Job erneut ausführen.");
    await pool.end();
    process.exit(1);
  }
  console.log(`\n${ok} Datei(en) gespeichert. GEDCOM aktualisiert (Version ${result.tree.version}).`);
} else {
  console.log("\nKeine Änderungen am Baum.");
}

await pool.end();
process.exit(failed.length > 0 && ok === 0 ? 1 : 0);
