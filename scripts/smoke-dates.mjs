// Smoke-Test der Datumseingabe im Editor (Desktop-Frontend mit nachgebildeter
// Tauri-IPC): deutsche Anzeige gespeicherter Daten, Vorschau während der
// Eingabe, Fehler bei ungültigen Daten, Speichern als gültiges GEDCOM.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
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
await page.addInitScript(installFakeTauri, {
  gedPath: GED_PATH,
  gedText: readFileSync(GED, "utf8"),
  startupPath: GED_PATH,
});
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// Person öffnen und bearbeiten
await page.getByRole("button", { name: "Personen", exact: true }).click();
await page.locator("tr", { hasText: "Jonas" }).filter({ hasText: "Wegener" }).first().click();
await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();

const birth = page.locator(".event", { has: page.locator("strong", { hasText: /^Geburt$/ }) }).first();
const dateField = birth.locator(".date-input input");
check("Gespeichertes Datum deutsch angezeigt", (await dateField.inputValue()) === "2. April 1984", await dateField.inputValue());

// Deutsche Eingabe mit Vorschau
await dateField.fill("um 1880");
const hint = birth.locator(".date-input .hint");
check("Vorschau während der Eingabe", (await hint.innerText()) === "wird gespeichert als: um 1880", await hint.innerText());
await shot("datum-vorschau");
await dateField.press("Tab");
check("Nach dem Übernehmen deutsch angezeigt", (await dateField.inputValue()) === "um 1880", await dateField.inputValue());
check("Als Änderung markiert", (await page.locator(".dirty").count()) === 1);

// Ungültiges Datum wird nicht übernommen
await dateField.fill("31.02.1890");
check("Fehler bei 31. Februar", (await birth.locator(".hint.error").innerText()) === "Den 31. Februar 1890 gibt es nicht.");
check("Feld als ungültig markiert", (await dateField.getAttribute("aria-invalid")) === "true");
await shot("datum-fehler");
await dateField.press("Tab");
check("Ungültige Eingabe bleibt stehen (nicht gespeichert)", (await dateField.inputValue()) === "31.02.1890");
await dateField.press("Escape");
check("Escape verwirft die Eingabe", (await dateField.inputValue()) === "um 1880", await dateField.inputValue());

// Datumstext
await dateField.fill("Ostern 1920");
check("Hinweis bei Datumstext", /als Text gespeichert/.test(await birth.locator(".hint.warning").innerText()));
await dateField.press("Enter");

// Spanne
await dateField.fill("zwischen 1900 und 1910");
await dateField.press("Enter");

// Speichern: gültiges GEDCOM in der Datei
await page.locator("body").click({ position: { x: 5, y: 300 } });
await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "save_gedcom"));
const saved = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
const nico = saved.slice(saved.indexOf("0 @I500001@ INDI"), saved.indexOf("\n0 ", saved.indexOf("0 @I500001@ INDI")));
check("Gespeichert als BET 1900 AND 1910", /1 BIRT\r?\n2 DATE BET 1900 AND 1910\r?\n/.test(nico), nico.split(/\r?\n/).slice(5, 9).join(" | "));

// Rückgängig: Zwischenstände waren gültiges GEDCOM
await page.keyboard.press("Control+z");
check("Rückgängig → Datumstext", (await dateField.inputValue()) === "Ostern 1920", await dateField.inputValue());
await page.keyboard.press("Control+z");
check("Rückgängig → um 1880", (await dateField.inputValue()) === "um 1880", await dateField.inputValue());

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
