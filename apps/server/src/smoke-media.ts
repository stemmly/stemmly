/**
 * Smoke-Test der Medien-Endpunkte (Phase 5) über Fastifys inject(). Braucht
 * eine DB sowie Schreibrechte im MEDIA_DIR. Prüft Upload, autorisierte
 * Auslieferung, Pfad-Traversal-Schutz, Mime-/ID-Prüfung und Fremdzugriff.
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
  const email = `media+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: "supersecret123" },
  });
  const c = res.cookies.find((c) => c.name === "sid");
  return `sid=${c?.value ?? ""}`;
}

const VALID_GED =
  "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Max /Mustermann/\n0 TRLR\n";

// Minimales gültiges 1x1-PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const sid = await registerUser();
const auth = { cookie: sid };

// Baum anlegen
const created = await app.inject({
  method: "POST",
  url: "/api/trees",
  headers: auth,
  payload: { name: "Mediabaum", gedcomText: VALID_GED },
});
const id = created.json().tree.id as string;

// Upload ohne Anmeldung → 401
const noAuth = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/media?name=foto.png`,
  headers: { "content-type": "image/png" },
  payload: PNG,
});
check("Upload ohne Anmeldung → 401", noAuth.statusCode === 401, `status ${noAuth.statusCode}`);

// Upload mit unzulässigem Typ → 415
const badType = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/media?name=foo.txt`,
  headers: { ...auth, "content-type": "text/plain" },
  payload: "kein bild",
});
check("Upload Nicht-Bild → 415", badType.statusCode === 415, `status ${badType.statusCode}`);

// Upload gültig → 201, relativer Pfad medien/foto.png
const up = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/media?name=foto.png`,
  headers: { ...auth, "content-type": "image/png" },
  payload: PNG,
});
check("Upload PNG → 201", up.statusCode === 201, `status ${up.statusCode}`);
const relPath = up.json().media?.relPath as string;
check("Relativer Pfad medien/foto.png", relPath === "medien/foto.png", relPath);
check("Größe gemeldet", up.json().media?.size === PNG.length);

// Zweiter Upload gleicher Name → eindeutiger Pfad (foto-1.png)
const up2 = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/media?name=foto.png`,
  headers: { ...auth, "content-type": "image/png" },
  payload: PNG,
});
check("Kollision → eindeutiger Pfad", up2.json().media?.relPath === "medien/foto-1.png", up2.json().media?.relPath);

// Auslieferung autorisiert → 200, korrekte Bytes
const get = await app.inject({ method: "GET", url: `/api/trees/${id}/media/${relPath}`, headers: auth });
check("Auslieferung → 200", get.statusCode === 200, `status ${get.statusCode}`);
check("Content-Type image/png", get.headers["content-type"] === "image/png");
check("Bytes stimmen überein", Buffer.compare(get.rawPayload, PNG) === 0);

// PDF-Dokument (Beleg) → 201, ausgeliefert als PDF; der Inhalt muss zum Typ passen
const PDF = Buffer.from("%PDF-1.4\n%%EOF\n");
const upload = (name: string, type: string, payload: Buffer) =>
  app.inject({ method: "POST", url: `/api/trees/${id}/media?name=${name}`, headers: { ...auth, "content-type": type }, payload });
const pdf = await upload("urkunde.pdf", "application/pdf", PDF);
check("Upload PDF → 201", pdf.statusCode === 201 && pdf.json().media?.relPath === "medien/urkunde.pdf", `status ${pdf.statusCode}`);
const gotPdf = await app.inject({ method: "GET", url: `/api/trees/${id}/media/medien/urkunde.pdf`, headers: auth });
check("PDF ausgeliefert, ohne Typraten", gotPdf.headers["content-type"] === "application/pdf" && gotPdf.headers["x-content-type-options"] === "nosniff");
check("Falscher Inhalt als PDF → 415", (await upload("falsch.pdf", "application/pdf", Buffer.from("<html>"))).statusCode === 415);
check("Falscher Inhalt als PNG → 415", (await upload("falsch.png", "image/png", Buffer.from("<html>"))).statusCode === 415);

// Pfad-Traversal → 400
const traversal = await app.inject({
  method: "GET",
  url: `/api/trees/${id}/media/medien/..%2f..%2fsecret`,
  headers: auth,
});
check("Pfad-Traversal abgewehrt", traversal.statusCode === 400 || traversal.statusCode === 404, `status ${traversal.statusCode}`);

// Unbekanntes Medium → 404
const missing = await app.inject({ method: "GET", url: `/api/trees/${id}/media/medien/gibtsnicht.png`, headers: auth });
check("Unbekanntes Medium → 404", missing.statusCode === 404, `status ${missing.statusCode}`);

// Fremder Nutzer kommt nicht an die Medien
const otherSid = await registerUser();
const foreignUp = await app.inject({
  method: "POST",
  url: `/api/trees/${id}/media?name=hack.png`,
  headers: { cookie: otherSid, "content-type": "image/png" },
  payload: PNG,
});
check("Fremder Upload → 404", foreignUp.statusCode === 404, `status ${foreignUp.statusCode}`);
const foreignGet = await app.inject({ method: "GET", url: `/api/trees/${id}/media/${relPath}`, headers: { cookie: otherSid } });
check("Fremde Auslieferung → 404", foreignGet.statusCode === 404, `status ${foreignGet.statusCode}`);

// Aufräumen
await app.inject({ method: "DELETE", url: `/api/trees/${id}`, headers: auth });

await app.close();
await pool.end();
console.log(failures === 0 ? "\nAlle Medien-Smoke-Checks bestanden." : `\n${failures} Check(s) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
