// Smoke-Test Berichte (Plan 2.4, Desktop-Frontend mit nachgebildeter Tauri-IPC):
// Ahnenliste (Kekulé), Nachkommenliste (d'Aboville), Familienblatt — Vorschau
// und PDF mit echtem Text; Lebende anonymisiert.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/musterfamilie.ged";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: readFileSync(GED, "utf8"), startupPath: GED_PATH });
const fake = (fn, arg) => page.evaluate(fn, arg);

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });
// Bezugsperson öffnen
await page.locator("header nav").getByRole("button", { name: "Personen", exact: true }).click();
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();

await page.getByRole("button", { name: "Berichte…" }).click();
const dlg = page.locator('[role="dialog"][aria-label="Berichte"]');
const preview = dlg.locator(".preview");
await preview.locator("h1").waitFor();

// Ahnenliste
let text = await preview.innerText();
check("Ahnenliste: Titel (Proband lebt → anonymisiert)", /Ahnenliste von Lebende Person Wegener/.test(text));
check("Ahnenliste: Kekulé-Nummern und Generationen", /2\. Generation: Eltern/.test(text) && /\n2\.\s/.test(text) && /\n3\.\s/.test(text));
check("Ahnenliste: Statistik und Fußnoten", /Statistik/i.test(text) && /Vollständigkeit/.test(text) && /Quellen/i.test(text));
check("Ahnenliste: Proband ist lebend → anonymisiert", /Lebende Person/.test(text));
if (SHOTS) await page.screenshot({ path: `${SHOTS}/bericht-ahnenliste.png` });

async function savePdf(file) {
  await fake((p) => window.__fake.dialogQueue.push(p), file);
  await dlg.getByRole("button", { name: "PDF speichern" }).click();
  await page.waitForFunction((p) => window.__fake.fs.has(p), file, { timeout: 20000 });
  const bytes = await fake((p) => Array.from(window.__fake.fs.get(p)), file);
  const raw = Buffer.from(bytes).toString("latin1");
  if (SHOTS) writeFileSync(`${SHOTS}/${file.split("/").pop()}`, Buffer.from(bytes));
  return { isPdf: raw.startsWith("%PDF-"), pages: (raw.match(/\/Type \/Page\b/g) ?? []).length, raw };
}

const pdf1 = await savePdf("/fake/ahnenliste.pdf");
check("Ahnenliste als PDF", pdf1.isPdf && pdf1.pages >= 2, `${pdf1.pages} Seiten`);
check("PDF enthält Text (durchsuchbar)", pdf1.raw.includes("Ahnenliste von") && pdf1.raw.includes("Seite 1 von"));

// Ohne Anonymisieren erscheint der Name; weniger Generationen
await dlg.getByLabel("Lebende anonymisieren").uncheck();
await dlg.getByRole("spinbutton").fill("3");
text = await preview.innerText();
check("Ohne Anonymisieren: Name sichtbar", /\n1\.\s+Jonas Wegener/.test(text));
check("3 Generationen", /3\. Generation/.test(text) && !/4\. Generation/.test(text));

// Nachkommenliste einer Vorfahrin mit Nachkommen
await dlg.getByLabel("Nachkommenliste (d'Aboville)").check();
await dlg.getByRole("button", { name: "ändern…" }).click();
await page.getByPlaceholder("Name suchen…").fill("Heinrich Wegener");
await page.locator(".dialog ul button").first().click();
text = await preview.innerText();
check("Nachkommenliste: d'Aboville-Nummern", /Nachkommenliste von Heinrich Wegener/.test(text) && /\n1\.1\s/.test(text), text.slice(0, 120));
check("Nachkommenliste: Partner mit ∞", /∞/.test(text));
const pdf2 = await savePdf("/fake/nachkommen.pdf");
check("Nachkommenliste als PDF, ∞ ersetzt", pdf2.isPdf && !pdf2.raw.includes("∞") && /\boo\b/.test(pdf2.raw));

// Familienblatt
await dlg.getByLabel("Familienblatt").check();
text = await preview.innerText();
check("Familienblatt: Ehemann/Ehefrau/Kinder", /Familienblatt/.test(text) && /Ehemann/i.test(text) && /Kinder \(\d+\)/i.test(text));
if (SHOTS) await page.screenshot({ path: `${SHOTS}/bericht-familienblatt.png` });
const pdf3 = await savePdf("/fake/familienblatt.pdf");
check("Familienblatt als PDF", pdf3.isPdf && pdf3.pages >= 1);

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
