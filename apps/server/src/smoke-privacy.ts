/**
 * Smoke-Test Datenschutz-Sicht für Leser (Plan 2.3) über Fastifys inject():
 * Leser ohne Freigabe sehen Lebende anonymisiert, Bearbeiter alles; Fotos
 * lebender Personen sind für Leser gesperrt; Namensmodus und Freigabe
 * „sieht Lebende“ wirken sofort. Braucht eine DB.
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

async function registerUser(): Promise<{ cookie: string; email: string; id: string }> {
  const email = `privacy+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email, password: "supersecret123" } });
  const c = res.cookies.find((c) => c.name === "sid");
  return { cookie: `sid=${c?.value ?? ""}`, email, id: res.json().user.id };
}

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const GED = [
  "0 HEAD", "1 GEDC", "2 VERS 5.5.1", "1 CHAR UTF-8",
  "0 @I1@ INDI", "1 NAME Karl /Alt/", "1 SEX M", "1 BIRT", "2 DATE 1890", "1 DEAT", "2 DATE 1960",
  "1 OBJE", "2 FILE medien/alt.png", "1 FAMS @F1@",
  "0 @I2@ INDI", "1 NAME Lena /Alt/", "1 SEX F", "1 BIRT", "2 DATE 12 MAR 1990", "2 PLAC Münster",
  "1 OBJE", "2 FILE medien/lena.png", "1 FAMC @F1@",
  "0 @F1@ FAM", "1 HUSB @I1@", "1 CHIL @I2@",
  "0 TRLR", "",
].join("\n");

const owner = await registerUser();
const viewer = await registerUser();
const editor = await registerUser();
const O = { cookie: owner.cookie };
const V = { cookie: viewer.cookie };
const E = { cookie: editor.cookie };

const created = await app.inject({ method: "POST", url: "/api/trees", headers: O, payload: { name: "Datenschutz", gedcomText: GED } });
const id = created.json().tree.id as string;
for (const name of ["alt.png", "lena.png"]) {
  await app.inject({
    method: "POST",
    url: `/api/trees/${id}/media?name=${name}`,
    headers: { ...O, "content-type": "image/png" },
    payload: PNG,
  });
}
await app.inject({ method: "POST", url: `/api/trees/${id}/members`, headers: O, payload: { email: viewer.email, role: "viewer" } });
await app.inject({ method: "POST", url: `/api/trees/${id}/members`, headers: O, payload: { email: editor.email, role: "editor" } });

const load = async (h: { cookie: string }) => (await app.inject({ method: "GET", url: `/api/trees/${id}`, headers: h })).json().tree;
const media = async (h: { cookie: string }, name: string) =>
  (await app.inject({ method: "GET", url: `/api/trees/${id}/media/medien/${name}`, headers: h })).statusCode;

// Leser ohne Freigabe
let t = await load(V);
check("Leser: Lebende anonymisiert", /1 NAME Lebende Person \/Alt\//.test(t.gedcomText) && !/Lena/.test(t.gedcomText));
check("Leser: Geburtsdaten der Lebenden fehlen", !/12 MAR 1990/.test(t.gedcomText) && !/Münster/.test(t.gedcomText));
check("Leser: Verstorbene unverändert", /1 NAME Karl \/Alt\//.test(t.gedcomText) && /2 DATE 1960/.test(t.gedcomText));
check("Leser: Hinweis in der Antwort", t.privacy?.filtered === true && t.privacy?.living === 1, JSON.stringify(t.privacy));
check("Leser: Foto des Verstorbenen → 200", (await media(V, "alt.png")) === 200);
check("Leser: Foto der Lebenden → 404", (await media(V, "lena.png")) === 404);

// Bearbeiter und Eigentümer sehen alles
t = await load(E);
check("Bearbeiter sieht alles", /Lena/.test(t.gedcomText) && t.privacy === undefined);
check("Bearbeiter: Foto der Lebenden → 200", (await media(E, "lena.png")) === 200);
check("Eigentümer sieht alles", /Lena/.test((await load(O)).gedcomText));

// Namensmodus „replace“ und „remove“ über die Baum-Einstellungen
await app.inject({ method: "PATCH", url: `/api/trees/${id}/settings`, headers: O, payload: { privacy: { viewerMode: "anonymize", nameMode: "replace", years: 100 } } });
t = await load(V);
check("Modus „Lebende Person“ ohne Nachname", /1 NAME Lebende Person\r?\n/.test(t.gedcomText));
await app.inject({ method: "PATCH", url: `/api/trees/${id}/settings`, headers: O, payload: { privacy: { viewerMode: "remove", nameMode: "surname", years: 100 } } });
t = await load(V);
check("Modus „ausblenden“: Person fehlt ganz", !/@I2@ INDI/.test(t.gedcomText) && !/CHIL @I2@/.test(t.gedcomText));

// Ältere Version ebenfalls bereinigt
const v1 = await app.inject({ method: "GET", url: `/api/trees/${id}/versions/1`, headers: V });
check("Version für Leser bereinigt", v1.statusCode === 200 && !/Lena/.test(v1.json().gedcomText));

// Freigabe „sieht Lebende“
const members = (await app.inject({ method: "GET", url: `/api/trees/${id}/members`, headers: O })).json().members;
check("Mitgliederliste mit seeLiving", members.find((m: { email: string }) => m.email === viewer.email)?.seeLiving === false);
const patch = await app.inject({ method: "PATCH", url: `/api/trees/${id}/members/${viewer.id}`, headers: O, payload: { seeLiving: true } });
check("Freigabe setzen", patch.statusCode === 200);
t = await load(V);
check("Leser mit Freigabe sieht alles", /Lena/.test(t.gedcomText) && t.privacy === undefined);
check("… und das Foto", (await media(V, "lena.png")) === 200);
const bad = await app.inject({ method: "PATCH", url: `/api/trees/${id}/members/${viewer.id}`, headers: O, payload: {} });
check("Leerer Patch → 400", bad.statusCode === 400);
const byViewer = await app.inject({ method: "PATCH", url: `/api/trees/${id}/members/${viewer.id}`, headers: V, payload: { seeLiving: true } });
check("Leser darf Freigabe nicht ändern → 403", byViewer.statusCode === 403);

await app.inject({ method: "DELETE", url: `/api/trees/${id}`, headers: O });
await app.close();
await pool.end();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
