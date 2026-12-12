/**
 * Smoke-Test Versionsverlauf (Plan 1.4) und Baum-Einstellungen (Plan 0.2)
 * über Fastifys inject(). Braucht eine DB.
 */
import "./env";
import { eq } from "drizzle-orm";
import { buildApp } from "./app";
import { db, pool } from "./db/index";
import { treeVersions } from "./db/schema";
import { versionsToKeep } from "./trees/versions";

const app = await buildApp();

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

async function registerUser(): Promise<{ cookie: string; email: string }> {
  const email = `versions+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email, password: "supersecret123" } });
  const c = res.cookies.find((c) => c.name === "sid");
  return { cookie: `sid=${c?.value ?? ""}`, email };
}

const ged = (name: string, extra = "") =>
  `0 HEAD\n1 GEDC\n2 VERS 5.5.1\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME ${name} /Muster/\n${extra}0 TRLR\n`;

// --- Aufbewahrungsregel (rein) ---
{
  const now = new Date("2026-12-12T12:00:00Z");
  const day = (d: number) => new Date(now.getTime() - d * 24 * 3600 * 1000);
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => ({ version: 100 - i, createdAt: day(0) })), // heute 91–100
    { version: 90, createdAt: day(1) },
    { version: 89, createdAt: day(1) },
    { version: 50, createdAt: day(30) },
    { version: 10, createdAt: day(200) },
  ];
  const keep = versionsToKeep(rows, now, 5, 90);
  check(
    "Aufbewahrung: letzte 5 + je Tag der letzte, nichts älter als 90 Tage",
    [...keep].sort((a, b) => a - b).join(",") === "50,90,96,97,98,99,100",
    [...keep].sort((a, b) => a - b).join(","),
  );
}

const owner = await registerUser();
const viewer = await registerUser();
const A = { cookie: owner.cookie };
const V = { cookie: viewer.cookie };

// Baum anlegen → Version 1 im Verlauf
const created = await app.inject({ method: "POST", url: "/api/trees", headers: A, payload: { name: "Verlauf", gedcomText: ged("Max") } });
const id = created.json().tree.id as string;
await app.inject({ method: "POST", url: `/api/trees/${id}/members`, headers: A, payload: { email: viewer.email, role: "viewer" } });

const list = async (h = A) => (await app.inject({ method: "GET", url: `/api/trees/${id}/versions`, headers: h })).json().versions;
let versions = await list();
check("Upload legt Version 1 an", versions.length === 1 && versions[0].version === 1 && versions[0].summary === "Hochgeladen");
check("… mit Autor", versions[0].createdByEmail === owner.email);

// Zweimal speichern
const put = (text: string, version: number) =>
  app.inject({ method: "PUT", url: `/api/trees/${id}`, headers: A, payload: { gedcomText: text, version } });
await put(ged("Moritz"), 1);
await put(ged("Moritz", "0 @I2@ INDI\n1 NAME Erika /Muster/\n"), 2);
versions = await list();
check("Drei Versionen, neueste zuerst", versions.map((v: { version: number }) => v.version).join(",") === "3,2,1");
check("Zusammenfassung v2", versions[1].summary === "1 Person geändert", versions[1].summary);
check("Zusammenfassung v3", versions[0].summary === "1 Person neu", versions[0].summary);

// Text einer Version
const v1 = await app.inject({ method: "GET", url: `/api/trees/${id}/versions/1`, headers: A });
check("Eigentümer lädt Version unverändert", v1.statusCode === 200 && v1.json().gedcomText === ged("Max"));
// Max hat keine Lebensdaten → gilt als lebend → Leser ohne Freigabe sieht ihn anonymisiert (Plan 2.3)
const v1viewer = await app.inject({ method: "GET", url: `/api/trees/${id}/versions/1`, headers: V });
check("Leser lädt Version bereinigt", v1viewer.statusCode === 200 && /Lebende Person/.test(v1viewer.json().gedcomText));
const missing = await app.inject({ method: "GET", url: `/api/trees/${id}/versions/99`, headers: A });
check("Unbekannte Version → 404", missing.statusCode === 404);

// Wiederherstellen
const viewerRestore = await app.inject({ method: "POST", url: `/api/trees/${id}/versions/1/restore`, headers: V, payload: { version: 3 } });
check("Leser darf nicht wiederherstellen → 403", viewerRestore.statusCode === 403);
const stale = await app.inject({ method: "POST", url: `/api/trees/${id}/versions/1/restore`, headers: A, payload: { version: 2 } });
check("Veraltete Version → 409", stale.statusCode === 409);
const restored = await app.inject({ method: "POST", url: `/api/trees/${id}/versions/1/restore`, headers: A, payload: { version: 3 } });
check("Wiederherstellen → neue Version 4", restored.statusCode === 200 && restored.json().tree.version === 4);
const now = await app.inject({ method: "GET", url: `/api/trees/${id}`, headers: A });
check("Baum hat wieder den Stand von v1", now.json().tree.gedcomText === ged("Max"));
versions = await list();
check("Verlauf behält alle Stände", versions.length === 4 && versions[0].summary === "Wiederhergestellt aus Version 1");

// Baum aus der Zeit vor dem Verlauf: Ausgangsstand wird nachgetragen
await db.delete(treeVersions).where(eq(treeVersions.treeId, id));
await put(ged("Nachtrag"), 4);
versions = await list();
check(
  "Altbaum: Ausgangsstand nachgetragen",
  versions.map((v: { version: number }) => v.version).join(",") === "5,4" && versions[1].summary === null,
);

// --- Einstellungen ---
const getS = async (h = A) => (await app.inject({ method: "GET", url: `/api/trees/${id}/settings`, headers: h })).json().settings;
const s0 = await getS();
check("Standard-Einstellungen", s0.data.schema === 1 && s0.data.checkedIssues.length === 0 && s0.updatedAt === null);
const patch = (h: { cookie: string }, payload: object) =>
  app.inject({ method: "PATCH", url: `/api/trees/${id}/settings`, headers: h, payload });
const p1 = await patch(A, { checkedIssues: ["a", "a", "b"], zukunft: { x: 1 } });
check("Einstellungen speichern", p1.statusCode === 200 && p1.json().settings.data.checkedIssues.join() === "a,b");
await patch(A, { checkedIssues: ["c"] });
const s2 = await getS(V);
check("Teiländerung erhält andere Schlüssel", s2.data.checkedIssues.join() === "c" && s2.data.zukunft?.x === 1);
const vp = await patch(V, { checkedIssues: [] });
check("Leser darf nicht ändern → 403", vp.statusCode === 403);
const bad = await patch(A, ["kein", "objekt"]);
check("Ungültiger Body → 400", bad.statusCode === 400);

// Löschen entfernt Verlauf und Einstellungen
await app.inject({ method: "DELETE", url: `/api/trees/${id}`, headers: A });
const rest = await db.select().from(treeVersions).where(eq(treeVersions.treeId, id));
check("Löschen entfernt den Verlauf", rest.length === 0);

await app.close();
await pool.end();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
