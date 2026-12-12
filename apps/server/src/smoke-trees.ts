/**
 * Smoke-Test des Baum-CRUD (Phase 3) über Fastifys inject(). Braucht eine DB.
 */
import "./env";
import { buildApp } from "./app";
import { pool } from "./db/index";

const app = await buildApp();

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

async function registerUser(): Promise<string> {
  const email = `tree+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: "supersecret123" },
  });
  const c = res.cookies.find((c) => c.name === "sid");
  return `sid=${c?.value ?? ""}`;
}

const VALID_GED = "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Max /Mustermann/\n0 TRLR\n";
const BROKEN_GED = "0 HEAD\n0 @I1@ INDI\n1 FAMS @F404@\n0 TRLR\n"; // FAMS verweist ins Leere
const NOT_GED = "das ist keine gedcom-datei";

const sid = await registerUser();
const auth = { cookie: sid };

// Leere Liste
const empty = await app.inject({ method: "GET", url: "/api/trees", headers: auth });
check("Liste leer für neuen Nutzer", empty.statusCode === 200 && empty.json().trees.length === 0);

// Ohne Auth abgewiesen
const noAuth = await app.inject({ method: "GET", url: "/api/trees" });
check("Liste ohne Anmeldung → 401", noAuth.statusCode === 401, `status ${noAuth.statusCode}`);

// Upload Müll → 400
const bad = await app.inject({ method: "POST", url: "/api/trees", headers: auth, payload: { gedcomText: NOT_GED } });
check("Upload ohne HEAD → 400", bad.statusCode === 400, `status ${bad.statusCode}`);

// Upload gültig → 201
const created = await app.inject({
  method: "POST",
  url: "/api/trees",
  headers: auth,
  payload: { name: "Familie Mustermann", gedcomText: VALID_GED },
});
check("Upload gültig → 201", created.statusCode === 201, `status ${created.statusCode}`);
const tree = created.json().tree;
check("Upload meldet 1 Person", created.json().info?.personCount === 1);
check("Neuer Baum hat version 1", tree?.version === 1);
const id = tree?.id as string;

// Laden liefert Text
const loaded = await app.inject({ method: "GET", url: `/api/trees/${id}`, headers: auth });
check("Laden → 200 mit GEDCOM-Text", loaded.statusCode === 200 && loaded.json().tree.gedcomText === VALID_GED);

// Speichern mit korrekter Version → version 2
const upd = await app.inject({
  method: "PUT",
  url: `/api/trees/${id}`,
  headers: auth,
  payload: { gedcomText: VALID_GED.replace("Max", "Maximilian"), version: 1 },
});
check("Speichern (version 1) → 200, version 2", upd.statusCode === 200 && upd.json().tree.version === 2, `status ${upd.statusCode}`);

// Speichern mit veralteter Version → 409
const conflict = await app.inject({
  method: "PUT",
  url: `/api/trees/${id}`,
  headers: auth,
  payload: { gedcomText: VALID_GED, version: 1 },
});
check("Speichern mit veralteter Version → 409", conflict.statusCode === 409, `status ${conflict.statusCode}`);
check("Konflikt nennt aktuelle Version 2", conflict.json().currentVersion === 2);

// Speichern mit strukturellem Problem ohne force → 422
const broken = await app.inject({
  method: "PUT",
  url: `/api/trees/${id}`,
  headers: auth,
  payload: { gedcomText: BROKEN_GED, version: 2 },
});
check("Defektes GEDCOM ohne force → 422", broken.statusCode === 422, `status ${broken.statusCode}`);
check("422 listet Probleme auf", Array.isArray(broken.json().problems) && broken.json().problems.length > 0);

// Mit force → 200
const forced = await app.inject({
  method: "PUT",
  url: `/api/trees/${id}`,
  headers: auth,
  payload: { gedcomText: BROKEN_GED, version: 2, force: true },
});
check("Defektes GEDCOM mit force → 200", forced.statusCode === 200, `status ${forced.statusCode}`);

// Fremder Nutzer sieht den Baum nicht
const otherSid = await registerUser();
const foreign = await app.inject({ method: "GET", url: `/api/trees/${id}`, headers: { cookie: otherSid } });
check("Fremder Nutzer → 404 (kein Zugriff)", foreign.statusCode === 404, `status ${foreign.statusCode}`);
const foreignList = await app.inject({ method: "GET", url: "/api/trees", headers: { cookie: otherSid } });
check("Fremder Nutzer hat leere Liste", foreignList.json().trees.length === 0);

// Löschen → 204, danach 404
const del = await app.inject({ method: "DELETE", url: `/api/trees/${id}`, headers: auth });
check("Löschen → 204", del.statusCode === 204, `status ${del.statusCode}`);
const gone = await app.inject({ method: "GET", url: `/api/trees/${id}`, headers: auth });
check("Nach Löschen → 404", gone.statusCode === 404, `status ${gone.statusCode}`);

await app.close();
await pool.end();
console.log(failures === 0 ? "\nAlle Baum-Smoke-Checks bestanden." : `\n${failures} Check(s) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
