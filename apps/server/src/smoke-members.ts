/**
 * Smoke-Test der Freigabe mit Rollen (Phase 6) über Fastifys inject(). Braucht
 * eine DB. Prüft Einladung per E-Mail, Rollenrechte (viewer liest, editor
 * speichert, nur Eigentümer löscht/verwaltet) und Entzug der Freigabe.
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

async function registerUser(): Promise<{ cookie: string; email: string }> {
  const email = `member+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: "supersecret123" },
  });
  const c = res.cookies.find((c) => c.name === "sid");
  return { cookie: `sid=${c?.value ?? ""}`, email };
}

const VALID_GED =
  "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Max /Mustermann/\n0 TRLR\n";

const owner = await registerUser();
const editor = await registerUser();
const viewer = await registerUser();
const stranger = await registerUser();

// Eigentümer legt einen Baum an
const created = await app.inject({
  method: "POST",
  url: "/api/trees",
  headers: { cookie: owner.cookie },
  payload: { name: "Familienbaum", gedcomText: VALID_GED },
});
const id = created.json().tree.id as string;

// Mitgliederliste enthält zunächst nur den Eigentümer
const initial = await app.inject({ method: "GET", url: `/api/trees/${id}/members`, headers: { cookie: owner.cookie } });
check("Liste nur Eigentümer", initial.json().members?.length === 1 && initial.json().members[0].isOwner === true);

// Fremder kann nicht freigeben
const strangerShare = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/members`,
  headers: { cookie: stranger.cookie },
  payload: { email: editor.email, role: "editor" },
});
check("Fremder Freigabe → 404", strangerShare.statusCode === 404, `status ${strangerShare.statusCode}`);

// Einladung unbekannter E-Mail → 404
const noUser = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/members`,
  headers: { cookie: owner.cookie },
  payload: { email: "gibtsnicht@example.com", role: "viewer" },
});
check("Einladung unbekannter E-Mail → 404", noUser.statusCode === 404, `status ${noUser.statusCode}`);

// Editor und Viewer einladen
const addEditor = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/members`,
  headers: { cookie: owner.cookie },
  payload: { email: editor.email, role: "editor" },
});
check("Editor eingeladen → 201", addEditor.statusCode === 201, `status ${addEditor.statusCode}`);

const addViewer = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/members`,
  headers: { cookie: owner.cookie },
  payload: { email: viewer.email, role: "viewer" },
});
check("Viewer eingeladen → 201", addViewer.statusCode === 201, `status ${addViewer.statusCode}`);

// Geteilter Baum taucht in der Liste des Editors auf (mit Rolle)
const editorList = await app.inject({ method: "GET", url: "/api/trees", headers: { cookie: editor.cookie } });
const editorEntry = editorList.json().trees?.find((t: { id: string }) => t.id === id);
check("Editor sieht geteilten Baum mit Rolle", editorEntry?.role === "editor", JSON.stringify(editorEntry));
check("Eigentümer-E-Mail mitgeliefert", editorEntry?.ownerEmail === owner.email);

// GET /:id liefert die Rolle des Abrufers
const viewerGet = await app.inject({ method: "GET", url: `/api/trees/${id}`, headers: { cookie: viewer.cookie } });
check("Viewer lädt Baum → 200 mit Rolle viewer", viewerGet.statusCode === 200 && viewerGet.json().tree.role === "viewer");

// Editor darf speichern
const editorSave = await app.inject({
  method: "PUT",
  url: `/api/trees/${id}`,
  headers: { cookie: editor.cookie },
  payload: { gedcomText: VALID_GED.replace("Max", "Maximilian"), version: 1 },
});
check("Editor speichert → 200", editorSave.statusCode === 200, `status ${editorSave.statusCode}`);

// Viewer darf nicht speichern → 403
const viewerSave = await app.inject({
  method: "PUT",
  url: `/api/trees/${id}`,
  headers: { cookie: viewer.cookie },
  payload: { gedcomText: VALID_GED, version: 2 },
});
check("Viewer speichert → 403", viewerSave.statusCode === 403, `status ${viewerSave.statusCode}`);

// Viewer darf nicht löschen → 403, Editor auch nicht → 403
const viewerDel = await app.inject({ method: "DELETE", url: `/api/trees/${id}`, headers: { cookie: viewer.cookie } });
check("Viewer löscht → 403", viewerDel.statusCode === 403, `status ${viewerDel.statusCode}`);
const editorDel = await app.inject({ method: "DELETE", url: `/api/trees/${id}`, headers: { cookie: editor.cookie } });
check("Editor löscht → 403", editorDel.statusCode === 403, `status ${editorDel.statusCode}`);

// Rolle des Viewers auf editor hochstufen
const promote = await app.inject({
  method: "PATCH",
  url: `/api/trees/${id}/members/${addViewer.json().member.userId}`,
  headers: { cookie: owner.cookie },
  payload: { role: "editor" },
});
check("Rolle ändern → 200", promote.statusCode === 200, `status ${promote.statusCode}`);
const viewerNowEditor = await app.inject({
  method: "PUT",
  url: `/api/trees/${id}`,
  headers: { cookie: viewer.cookie },
  payload: { gedcomText: VALID_GED, version: 2 },
});
check("Hochgestufter Nutzer speichert → 200", viewerNowEditor.statusCode === 200, `status ${viewerNowEditor.statusCode}`);

// Freigabe für Editor entziehen → danach kein Zugriff
const revoke = await app.inject({
  method: "DELETE",
  url: `/api/trees/${id}/members/${addEditor.json().member.userId}`,
  headers: { cookie: owner.cookie },
});
check("Freigabe entzogen → 204", revoke.statusCode === 204, `status ${revoke.statusCode}`);
const afterRevoke = await app.inject({ method: "GET", url: `/api/trees/${id}`, headers: { cookie: editor.cookie } });
check("Nach Entzug → 404", afterRevoke.statusCode === 404, `status ${afterRevoke.statusCode}`);

// Mitglied entfernt sich selbst (viewer-User, inzwischen editor)
const leave = await app.inject({
  method: "DELETE",
  url: `/api/trees/${id}/members/${addViewer.json().member.userId}`,
  headers: { cookie: viewer.cookie },
});
check("Selbst-Entfernen → 204", leave.statusCode === 204, `status ${leave.statusCode}`);

// Aufräumen
await app.inject({ method: "DELETE", url: `/api/trees/${id}`, headers: { cookie: owner.cookie } });

await app.close();
await pool.end();
console.log(failures === 0 ? "\nAlle Freigabe-Smoke-Checks bestanden." : `\n${failures} Check(s) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
