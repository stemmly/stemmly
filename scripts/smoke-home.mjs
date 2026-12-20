// Smoke-Test Hauptperson (PLAN-ERWEITERUNGEN 16b, Desktop-Frontend mit
// nachgebildeter Tauri-IPC): erste Person als Vorgabe, Ahnennummern nach
// Kekulé im Personenpanel, „Als Hauptperson festlegen“ (gespeichert als
// `_ROOT` im Dateikopf), Nummern in der Ahnentafel, Vorgabe im Bericht,
// Rückgängig.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> für Bildschirmfotos, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const SHOTS = process.env.SHOTS;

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
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: readFileSync(GED, "utf8"), startupPath: GED_PATH });
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));

const aside = page.locator("aside");
const ancestry = aside.locator(".ancestry");
async function open(name) {
  await page.locator("tr", { hasText: name }).first().click();
  await aside.locator("h2", { hasText: name }).waitFor({ timeout: 5000 });
}
const ancestryText = async () => ((await ancestry.count()) ? (await ancestry.innerText()).trim() : "");

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Vorgabe: erste Person der Datei ---
await gotoView(page, "Personen");
await open("Jonas Wegener");
check("Erste Person ist Hauptperson", (await ancestryText()) === "Hauptperson", await ancestryText());
await open("Thomas Wegener");
check("Vater: Ahnennummer 2", (await ancestryText()) === "Ahnennummer 2", await ancestryText());
await open("Petra Seibert");
check("Mutter: Ahnennummer 3", (await ancestryText()) === "Ahnennummer 3", await ancestryText());
check("Erklärung als Tooltip", /Ahnenliste von Jonas Wegener/.test((await ancestry.getAttribute("title")) ?? ""));
await shot("hauptperson-nummer");

// --- Hauptperson ändern ---
await open("Thomas Wegener");
await aside.locator(".head-actions .menu > button").click();
await page.getByRole("menuitem", { name: "Als Hauptperson festlegen" }).click();
await ancestry.filter({ hasText: "Hauptperson" }).waitFor({ timeout: 5000 });
check("Thomas ist jetzt Hauptperson", (await ancestryText()) === "Hauptperson");
await aside.locator(".head-actions .menu > button").click();
check("Menüpunkt fehlt bei der Hauptperson", (await page.getByRole("menuitem", { name: "Als Hauptperson festlegen" }).count()) === 0);
await page.keyboard.press("Escape");
await open("Karl Wegener");
check("Großvater jetzt Ahnennummer 2", (await ancestryText()) === "Ahnennummer 2", await ancestryText());
await open("Jonas Wegener");
check("Sohn hat keine Ahnennummer", (await ancestryText()) === "", await ancestryText());
const a11y = await findA11yProblems(page);
check("Barrierefreiheit: Personenpanel", a11y.length === 0, a11y.slice(0, 5).join(" | "));

// --- Gespeichert als _ROOT im Dateikopf ---
await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "save_gedcom"), null, { timeout: 5000 });
const saved = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
const head = saved.slice(0, saved.search(/\n0 /) + 1);
check("_ROOT im Dateikopf gespeichert", /\n1 _ROOT @I500002@\r?\n/.test(head), head.replace(/\s+/g, " ").slice(0, 200));

// --- Ahnennummern in der Ahnentafel (wahlweise) ---
await gotoView(page, "Ahnentafel");
const numbers = page.locator("main svg .node .number");
await page.waitForTimeout(300);
check("Ahnentafel: ohne Schalter keine Nummern", (await numbers.count()) === 0);
await page.locator("[data-action='ancestor-numbers']").click();
await page.waitForTimeout(300);
const shown = await numbers.allTextContents();
check("Ahnentafel: Nummern auf den Karten", shown.includes("1") && shown.includes("2") && shown.includes("3"), shown.slice(0, 8).join(" "));
check("Schalter gemerkt", await page.evaluate(() => Object.values(localStorage).some((v) => v.includes('"chartAncestorNumbers":true'))));
await shot("ahnentafel-nummern");
await page.locator("[data-action='ancestor-numbers']").click();

// --- Bericht: Vorgabe Hauptperson, Knopf „Hauptperson“ ---
await aside.getByRole("button", { name: "Schließen" }).click().catch(() => {});
await action(page, "reports").click();
const dialog = page.getByRole("dialog");
await dialog.waitFor();
check("Bericht: Hauptperson vorbelegt", /Thomas Wegener/.test(await dialog.locator("strong").first().innerText()));
check("Bericht: kein Knopf, wenn schon Hauptperson", (await dialog.locator("[data-action='use-home']").count()) === 0);
await page.keyboard.press("Escape");

// --- Rückgängig ---
await gotoView(page, "Personen");
await page.keyboard.press("Control+z");
await open("Jonas Wegener");
check("Rückgängig: wieder erste Person", (await ancestryText()) === "Hauptperson", await ancestryText());

check("Keine Konsolenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
if (failures) {
  console.log(`\n${failures} Prüfung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log("\nAlles in Ordnung.");
