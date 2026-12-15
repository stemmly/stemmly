// E2E-Smoke (Phase 4): Login/Registrierung, Upload, Öffnen, Speichern,
// Übersicht, Reload (Session), ANSEL- und GEDZIP-Upload, Logout — über den
// echten Server + Vite-Proxy.
import { readFileSync } from "node:fs";
import { zipSync } from "fflate";
import { chromium } from "playwright";
import { gotoView, action, menuItem } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:5180";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
// Der Session-Probe `GET /api/auth/me` liefert vor dem Login bewusst 401;
// dessen Konsolen-Logeintrag ist kein App-Fehler und wird ignoriert.
const benign = (t) => /Failed to load resource.*401/.test(t) || /\/api\/auth\/me/.test(t);
page.on("console", (m) => m.type() === "error" && !benign(m.text()) && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
page.on("dialog", (d) => d.accept()); // Validierungs-/Bestätigungsdialoge bestätigen

const email = `e2e+${Date.now()}@example.com`;

// 1. Login-Ansicht
await page.goto(BASE);
await page.getByRole("button", { name: "Anmelden" }).waitFor({ timeout: 15000 });
check("Login-Ansicht erscheint", true);

// 2. In den Registrieren-Modus wechseln, ausfüllen, absenden
await page.getByRole("button", { name: "Registrieren" }).click(); // Umschalt-Link
await page.locator('input[type="email"]').fill(email);
await page.locator('input[type="password"]').fill("supersecret123");
await page.getByRole("button", { name: "Registrieren" }).click(); // Submit

// 3. Leere Übersicht
await page.getByRole("heading", { name: "Meine Stammbäume" }).waitFor({ timeout: 10000 });
check("Übersicht nach Registrierung", true);
check("Übersicht ist zunächst leer", (await page.locator("ul li").count()) === 0);

// 4. GEDCOM hochladen → Baum öffnet automatisch
await page.locator('input[type="file"]').setInputFiles(GED);
await page.locator(".filename", { hasText: "264 Personen" }).waitFor({ timeout: 20000 });
check("Upload geladen, 264 Personen", true);
await page.waitForSelector("svg g.card", { timeout: 10000 });
check("Stammbaum-Karten gerendert", (await page.locator("svg g.card").count()) > 0);

// 5. Speichern (Version 1 → 2)
await page.getByRole("button", { name: /Speichern/ }).click();
await page.waitForTimeout(1500);
check("Speichern ohne Fehler", errors.length === 0, errors.join(" | "));

// 6. Zurück zur Übersicht — Baum jetzt mit Version 2 gelistet
await action(page, "home").click();
await page.getByRole("heading", { name: "Meine Stammbäume" }).waitFor();
await page.locator("ul li").first().waitFor({ timeout: 10000 });
check("Ein Baum in der Übersicht", (await page.locator("ul li").count()) === 1);
await page.getByText(/Version 2/).waitFor({ timeout: 5000 }).catch(() => {});
check("Baum zeigt Version 2 (gespeichert)", (await page.getByText(/Version 2/).count()) > 0);

// 7. Reload → Session bleibt bestehen
await page.reload();
await page.getByRole("heading", { name: "Meine Stammbäume" }).waitFor({ timeout: 10000 });
check("Nach Reload weiterhin angemeldet", true);

// 8. Wieder öffnen über die Liste
await page.locator("ul li button.open").first().click();
await page.locator(".filename", { hasText: "264 Personen" }).waitFor({ timeout: 20000 });
check("Baum aus Liste erneut geöffnet", true);

// 8a. „Geprüft“-Markierung wird am Baum gespeichert (Plan 0.2)
const nav = (label) => gotoView(page, label);
await nav("Prüfen");
const issuesTab = page.getByRole("tab", { name: /Unstimmigkeiten/ });
const openBefore = Number((await issuesTab.innerText()).match(/\d+/)[0]);
const patched = page.waitForResponse((r) => r.url().includes("/settings") && r.request().method() === "PATCH");
await page.locator(".research tbody tr").first().getByRole("button", { name: /geprüft/ }).click();
await patched;
check("Als geprüft markiert", new RegExp(`Unstimmigkeiten\\s*${openBefore - 1}`).test(await issuesTab.innerText()));

// 8b. Versionsverlauf (Plan 1.4): v2 aktuell, v1 hochgeladen; v1 wiederherstellen → v3
await menuItem(page, "Versionen…");
const rows = page.locator('[role="dialog"] tbody tr');
await rows.first().waitFor({ timeout: 5000 });
check("Versionen: zwei Stände", (await rows.count()) === 2);
check("Aktuelle Version markiert", /aktuell/.test(await rows.first().innerText()));
check("Upload als „Hochgeladen“", /Hochgeladen/.test(await rows.nth(1).innerText()));
check("Speichern ohne Änderung erkannt", /keine inhaltlichen Änderungen/.test(await rows.first().innerText()));
await rows.nth(1).getByRole("button", { name: "Wiederherstellen" }).click();
await page.waitForFunction(() => document.querySelectorAll('[role="dialog"] tbody tr').length === 3, null, { timeout: 10000 });
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/versionen.png` });
check("Wiederherstellen legt Version 3 an", /Wiederhergestellt aus Version 1/.test(await rows.first().innerText()));
await page.locator('[role="dialog"] .close').click();

// 8c. Nach Neuladen sind Markierung und Version erhalten
await page.reload();
await page.locator("ul li button.open").first().waitFor({ timeout: 10000 }).catch(() => {});
if (await page.locator("ul li button.open").count()) await page.locator("ul li button.open").first().click();
await page.locator(".filename", { hasText: "264 Personen" }).waitFor({ timeout: 20000 });
await nav("Prüfen");
check(
  "Markierung nach Neuladen vom Server",
  new RegExp(`Unstimmigkeiten\\s*${openBefore - 1}`).test(await page.getByRole("tab", { name: /Unstimmigkeiten/ }).innerText()),
);

// 8d. ANSEL-Datei hochladen: wird im Browser nach UTF-8 umgewandelt
await action(page, "home").click();
await page.getByRole("heading", { name: "Meine Stammbäume" }).waitFor();
await page.locator('input[type="file"]').setInputFiles(new URL("../testdata/ansel.ged", import.meta.url).pathname);
await page.locator(".filename", { hasText: "1 Person" }).waitFor({ timeout: 20000 });
const ansel = await page.locator(".banner.report").innerText();
check("ANSEL-Upload: Hinweis auf Umwandlung", /Zeichenkodierung ANSEL wurde nach UTF-8 umgewandelt/.test(ansel), ansel);
await nav("Personen");
check("ANSEL-Upload: Umlaute korrekt", (await page.locator("tbody tr", { hasText: "Jürgen Müller" }).count()) === 1);

// 8e. GEDZIP hochladen (PLAN-ERWEITERUNGEN 2): Baum anlegen, Foto hochladen, Pfad eintragen
const g7text = readFileSync(new URL("../testdata/gedcom7-beispiel.ged", import.meta.url), "utf8")
  .replace("anna%20keller.jpg", "anna%20keller.png")
  .replace("image/jpeg", "image/png");
const gdz = zipSync({
  "gedcom.ged": new TextEncoder().encode(g7text),
  "medien/familie brandt/anna keller.png": new Uint8Array(readFileSync(new URL("../testdata/medien/foto.png", import.meta.url))),
});
await action(page, "home").click();
await page.getByRole("heading", { name: "Meine Stammbäume" }).waitFor();
await page.locator('input[type="file"]').setInputFiles({ name: "brandt.gdz", mimeType: "application/zip", buffer: Buffer.from(gdz) });
await page.locator(".filename", { hasText: "4 Personen" }).waitFor({ timeout: 20000 });
const gdzNotice = await page.locator(".banner.notice").innerText();
check("GEDZIP-Upload: Hinweis", /neuer Stammbaum „brandt“ übernommen \(aus GEDCOM 7\.0 umgewandelt\)\. 1 Foto wurde übernommen/.test(gdzNotice), gdzNotice);
await nav("Personen");
const photo = page.waitForResponse((r) => r.url().includes("/media/") && r.request().method() === "GET", { timeout: 10000 });
await page.locator("tbody tr", { hasText: "Anna Keller" }).first().click();
const photoRes = await photo.catch(() => null);
check("GEDZIP-Upload: Foto vom Server", photoRes?.status() === 200, photoRes ? `${photoRes.status()} ${photoRes.url()}` : "keine Anfrage");

// 9. Abmelden
await action(page, "home").click();
await page.getByRole("button", { name: "Abmelden" }).click();
await page.getByRole("button", { name: "Anmelden" }).waitFor({ timeout: 10000 });
check("Abmelden führt zur Login-Ansicht", true);

check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
console.log(failures === 0 ? "\nWeb-E2E bestanden." : `\n${failures} Check(s) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
