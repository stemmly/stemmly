// Smoke-Test der Zeitleiste (Desktop-Frontend mit nachgebildeter Tauri-IPC):
// Aufruf über Seitenleiste und Personenpanel, eigene und Angehörigen-Ereignisse
// mit Alter, Umschalter „Angehörige“ und „Weltgeschehen“ (Auswanderer sieht
// deutsche und amerikanische Ereignisse passend zur Zeit), Klick auf einen
// Angehörigen, Personenwahl, Drucken/SVG-Menü, Englisch, Barrierefreiheit.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const WEBER = "I500192"; // Johann Georg Weber, um 1846 Laubach, 1868 nach Amerika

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
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }));

const main = page.locator("main");
const svg = main.locator("svg[data-timeline]");
const lines = () => svg.locator(".line1").allTextContents();
const toggle = (name) => main.locator("label.toggle", { hasText: name }).locator("input");
async function a11y(where) {
  const found = await findA11yProblems(page);
  check(`Barrierefreiheit: ${where}`, found.length === 0, found.slice(0, 5).join(" | "));
}

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Aufruf über die Seitenleiste: Hauptperson des Baums ---
await gotoView(page, "timeline");
await svg.waitFor();
const first = await lines();
check("Seitenleiste öffnet die Zeitleiste der Hauptperson", first.some((l) => l.startsWith("Geburt")), first.slice(0, 3).join(" | "));
check("Spalten Datum, Ereignis, Alter", (await svg.locator(".head").allTextContents()).join(",").includes("Alter"));
await shot("zeitleiste-start");
await a11y("Zeitleiste");

// --- Auswanderer über das Personenpanel ---
await page.evaluate((id) => (location.hash = `#/tree/${id}`), WEBER);
await page.waitForTimeout(200);
await page.locator(`[data-view='tree']`).first().click();
await page.evaluate((id) => (location.hash = `#/tree/${id}`), WEBER);
await page.waitForTimeout(200);
// Personenpanel öffnen: über die Personenliste suchen ist umständlich – Fokusperson im Baum anklicken
await main.locator("svg [role='button']").filter({ hasText: "Johann Georg Weber" }).first().click();
await page.locator("aside").waitFor();
await page.locator("aside .head-actions .menu > button").click();
await page.getByRole("menuitem", { name: "Zeitleiste" }).click();
await svg.waitFor();
const weber = await lines();
check("Personenpanel → Zeitleiste der gewählten Person", weber.some((l) => l.startsWith("Auswanderung")), weber.join(" | "));
const ages = await svg.locator(".age").allTextContents();
check("Alter bei ungenauer Geburt als „ca.“", ages.some((a) => a.startsWith("ca. ")), ages.slice(0, 5).join(", "));

// --- Angehörige ein/aus ---
const relRow = svg.locator("g.row.link .line1.muted");
const withRel = await relRow.count();
await toggle("Angehörige").uncheck();
await page.waitForTimeout(100);
check("„Angehörige“ aus blendet Ereignisse der Angehörigen aus", withRel > 0 && (await relRow.count()) === 0, `${withRel} → ${await relRow.count()}`);
await toggle("Angehörige").check();

// --- Weltgeschehen ---
await toggle("Weltgeschehen").check();
await page.waitForTimeout(100);
const hist = await svg.locator(".line1.history").allTextContents();
check("Weltgeschehen: Revolution 1848/49 (vor der Auswanderung)", hist.some((h) => h.startsWith("Revolution von 1848")), hist.join(" | "));
check("Weltgeschehen: Ellis Island (nach der Auswanderung)", hist.some((h) => h.includes("Ellis Island")));
check("Weltgeschehen: kein Kaiserreich 1871 (lebte schon in Amerika)", !hist.some((h) => h.includes("Kaiserreichs")));
check("Hinweis zur Auswahl des Weltgeschehens", (await main.locator(".note").count()) === 1);
await shot("zeitleiste-weltgeschehen");
await a11y("Zeitleiste mit Weltgeschehen");

// Einstellung bleibt nach Neuladen
await page.reload();
await page.locator(".filename").waitFor({ timeout: 15000 });
await gotoView(page, "timeline");
await svg.waitFor();
check("Umschalter „Weltgeschehen“ bleibt gespeichert", await toggle("Weltgeschehen").isChecked());
await toggle("Weltgeschehen").uncheck();

// --- Klick auf Angehörigen wechselt die Person ---
const before = await main.locator(".toolbar .person").textContent();
const link = svg.locator("g.row.link").first();
if ((await link.count()) > 0) {
  await link.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  const after = await main.locator(".toolbar .person").textContent();
  check("Enter auf einem Angehörigen zeigt dessen Zeitleiste", before !== after, `${before} → ${after}`);
  check("… und öffnet das Personenpanel", (await page.locator("aside").count()) === 1);
} else check("Angehörige vorhanden", false);

// --- Person wählen ---
await main.locator(".toolbar .person").click();
const dialog = page.getByRole("dialog");
await dialog.waitFor();
await dialog.locator("input[type='search']").fill("Johann Georg Weber");
await dialog.locator("li button").first().click();
await page.waitForTimeout(150);
check("„Andere Person…“ wählt eine neue Hauptperson", /Johann Georg Weber/.test((await main.locator(".toolbar .person").textContent()) ?? ""));

// --- Ausgabe ---
await main.locator(".toolbar .menu > button").click();
check("Menü „Drucken & Export“ mit PDF und SVG", (await page.getByRole("menuitem").count()) === 2);
await page.getByRole("menuitem", { name: "Drucken / PDF…" }).click();
await dialog.waitFor();
check("Druckdialog mit Titel „Zeitleiste von …“", ((await dialog.locator("input[type='text']").first().inputValue()) ?? "").startsWith("Zeitleiste von"));
await page.keyboard.press("Escape");

// --- Englisch ---
await page.evaluate(() => {
  localStorage.setItem(Object.keys(localStorage).find((k) => k.endsWith("locale")) ?? "stemmly.locale", "en");
});
await page.reload();
await page.locator(".filename").waitFor({ timeout: 15000 });
await gotoView(page, "timeline");
await svg.waitFor();
const en = await lines();
check("Englisch: Ereignisse und Spalten übersetzt", en.some((l) => l.startsWith("Birth")) && (await svg.locator(".head").allTextContents()).includes("Age"), en.slice(0, 2).join(" | "));

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
