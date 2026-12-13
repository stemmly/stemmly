// Zweisprachigkeit im Desktop-Frontend: Systemsprache Englisch → englische
// Oberfläche; Umschalten auf Deutsch ohne Verlust ungespeicherter Änderungen;
// Wahl bleibt nach Neustart erhalten.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/ordner/musterfamilie.ged";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: readFileSync(GED, "utf8"), startupPath: GED_PATH });
const nav = () => page.locator("nav.main-nav button");
const langSelect = page.getByRole("combobox", { name: /Language|Sprache/ });

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });
check("Systemsprache Englisch → englische Navigation", (await nav().first().innerText()) === "Family tree", await nav().first().innerText());
check("Personenzahl englisch", /musterfamilie\.ged · 264 people/.test(await page.locator(".filename").innerText()));
check("<html lang> folgt der Sprache", (await page.evaluate(() => document.documentElement.lang)) === "en");

// Person öffnen: Datum und Ereignis aus dem Kernmodul auf Englisch
await gotoView(page, "list");
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
const aside = await page.locator("aside").innerText();
check("Ereignis und Datum englisch", /Birth/.test(aside) && /2 April 1984/.test(aside), aside.slice(0, 120).replace(/\s+/g, " "));

// Ungespeicherte Änderung (Nachname bearbeiten), dann auf Deutsch umschalten
await page.locator("aside").getByRole("button", { name: /Edit|Bearbeiten/ }).click();
await page.locator('.name-block input').nth(1).fill("Wegener-Test");
await page.locator('.name-block input').nth(1).press("Tab");
await page.locator(".dirty").waitFor({ timeout: 5000 });
// Sprache steht in den Einstellungen (Seitenleiste)
await action(page, "settings").click();
await langSelect.selectOption("de");
await page.getByRole("dialog", { name: "Einstellungen" }).waitFor({ timeout: 5000 });
check("Einstellungen bleiben beim Umschalten offen, jetzt deutsch", true);
await page.keyboard.press("Escape");
await page.locator("nav.main-nav button", { hasText: "Stammbaum" }).first().waitFor({ timeout: 5000 });
check("Umschalten auf Deutsch", (await nav().first().innerText()) === "Stammbaum");
check("Personenzahl deutsch", /264 Personen/.test(await page.locator(".filename").innerText()));
check("Datei bleibt geöffnet", (await page.locator(".filename").count()) === 1);
check("Ungespeicherte Änderung bleibt erhalten", (await page.locator(".dirty").count()) === 1);
await page.keyboard.press("Control+z");
const asideDe = await page.locator("aside").innerText().catch(() => "");
check("Personenansicht bleibt offen, jetzt deutsch", /Geburt/.test(asideDe), asideDe.slice(0, 80).replace(/\s+/g, " "));

// Neustart: Wahl bleibt
await page.reload();
await page.locator(".filename").waitFor({ timeout: 15000 });
check("Sprachwahl bleibt nach Neustart", (await nav().first().innerText()) === "Stammbaum");

check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
