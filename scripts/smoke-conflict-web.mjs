// E2E-Smoke (Plan 4.3): zwei Bearbeiter speichern gleichzeitig.
// 1. Verschiedene Personen geändert → automatisch zusammengeführt.
// 2. Dieselbe Person geändert → Konfliktdialog, Auswahl je Datensatz.
//
// Voraussetzung: `npm run dev:server` (Port 3001) und Web-Vite auf Port 5180.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:5180";
const GED = new URL("../testdata/sonderfaelle.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = [];
const benign = (t) => /Failed to load resource.*(401|409)/.test(t) || /\/api\/auth\/me/.test(t);

async function user(prefix) {
  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } });
  const email = `${prefix}+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await ctx.request.post(`${BASE}/api/auth/register`, { data: { email, password: "supersecret123" } });
  if (!res.ok()) throw new Error(`Registrierung fehlgeschlagen: ${res.status()}`);
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && !benign(m.text()) && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  return { ctx, page, email };
}

const anna = await user("anna");
const ben = await user("ben");
const created = await anna.ctx.request.post(`${BASE}/api/trees`, {
  data: { name: "Konflikt-Test", gedcomText: readFileSync(GED, "utf8") },
});
const treeId = (await created.json()).tree.id;
await anna.ctx.request.post(`${BASE}/api/trees/${treeId}/members`, { data: { email: ben.email, role: "editor" } });

async function open(page) {
  await page.goto(BASE);
  await page.locator("ul li button.open").first().click();
  await page.locator(".filename").waitFor({ timeout: 15000 });
}

/** Vornamen einer Person im Editor ändern (ohne zu speichern). */
async function rename(page, person, given) {
  await gotoView(page, "Personen");
  await page.locator("tbody tr", { hasText: person }).first().click();
  await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
  const field = page.locator(".name-block").first().getByLabel("Vorname(n)");
  await field.fill(given);
  await field.press("Tab");
  await page.locator("aside").getByRole("button", { name: /Fertig$/ }).click();
}

const save = (page) => page.getByRole("button", { name: /^Speichern/ }).click();
const serverText = async () => (await (await anna.ctx.request.get(`${BASE}/api/trees/${treeId}`)).json()).tree.gedcomText;

await open(anna.page);
await open(ben.page);

// --- 1. Verschiedene Datensätze ---
await rename(anna.page, "Lena Seiler", "Helena");
await save(anna.page);
await anna.page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 10000 });

await rename(ben.page, "Karl Seiler", "Carl");
await save(ben.page);
const notice = ben.page.locator(".banner.notice");
await notice.waitFor({ timeout: 10000 });
check("Automatisch zusammengeführt (Hinweis)", /eine fremde Änderung übernommen/.test(await notice.innerText()), await notice.innerText());
let text = await serverText();
check("Server hat beide Änderungen", /NAME Helena \/Seiler\//.test(text) && /NAME Carl \/Seiler\//.test(text));
const benList = await ben.page.locator("table").innerText();
check("Bens Ansicht zeigt Annas Änderung", /Helena Seiler/.test(benList));
check("Ben nicht mehr „geändert“", (await ben.page.locator(".dirty").count()) === 0);
if (SHOTS) await ben.page.screenshot({ path: `${SHOTS}/konflikt-automatisch.png` });

// --- 2. Derselbe Datensatz ---
// Anna hat noch den Stand vor Bens Speichern: beide ändern Rosa Seiler
await rename(ben.page, "Rosa Seiler", "Rosina");
await save(ben.page);
await ben.page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 10000 });

await rename(anna.page, "Rosa Seiler", "Rosalie");
await rename(anna.page, "Eva Roth", "Eva Maria"); // ohne Konflikt
await save(anna.page);
const dlg = anna.page.getByRole("dialog", { name: "Gleichzeitig geändert" });
await dlg.waitFor({ timeout: 10000 });
const items = dlg.locator("li");
check("Konfliktdialog: genau ein Datensatz (Rosa)", (await items.count()) === 1 && /Rosalie Seiler|Rosina Seiler/.test(await items.innerText()), await items.innerText());
check("Unterschiede sichtbar", /Rosalie/.test(await items.innerText()) && /Rosina/.test(await items.innerText()));
if (SHOTS) await anna.page.screenshot({ path: `${SHOTS}/konflikt-dialog.png` });
await dlg.getByLabel(/Fremde Fassung/).check();
await dlg.getByRole("button", { name: "Zusammenführen und speichern" }).click();
await anna.page.locator(".banner.notice").waitFor({ timeout: 10000 });
text = await serverText();
check("Fremde Fassung gewählt: Rosina", /NAME Rosina \/Seiler\//.test(text) && !/Rosalie/.test(text));
check("Konfliktfreie eigene Änderung übernommen", /NAME Eva Maria \/Roth\//.test(text));
check("Bens frühere Änderung erhalten", /NAME Carl \/Seiler\//.test(text));

// Abbrechen lässt die eigenen Änderungen ungespeichert
await rename(ben.page, "Eva Roth", "Evi"); // Ben kennt „Eva Maria“ noch nicht
await save(ben.page);
await ben.page.getByRole("dialog", { name: "Gleichzeitig geändert" }).waitFor({ timeout: 10000 });
await ben.page.locator('[role="dialog"]').getByRole("button", { name: "Abbrechen" }).click();
check("Abbrechen: weiterhin ungespeichert", (await ben.page.locator(".dirty").count()) === 1);
check("Abbrechen: Server unverändert", /NAME Eva Maria \/Roth\//.test(await serverText()));

check("Keine Konsolenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nKonflikt-E2E bestanden." : `\n${failures} Check(s) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
