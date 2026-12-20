// Smoke-Test Schreibweisen und Suchen/Ersetzen (PLAN-ERWEITERUNGEN 14,
// Desktop-Frontend mit nachgebildeter Tauri-IPC): Reiter „Schreibweisen“ unter
// „Prüfen“ mit Vorschlägen (zusammenfassen, „gehört nicht zusammen“),
// Umbenennen mehrerer Werte, Rückgängig; Dialog „Suchen und Ersetzen“ mit
// Vorschau, Abwahl einzelner Treffer, Bereich und Speichern.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> für Bildschirmfotos, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const SHOTS = process.env.SHOTS;
// Zwei abweichende Schreibweisen in die Beispielfamilie einbauen
const GED = readFileSync(new URL("../testdata/musterfamilie.ged", import.meta.url), "utf8")
  .replace("1 OCCU Tagelöhner", "1 OCCU Taglöhner")
  .replace("1 OCCU Bäcker", "1 OCCU Baecker");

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
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: GED, startupPath: GED_PATH });
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const status = page.locator(".research p.status");
const row = (value) => page.locator(`tr[data-value="${value}"]`);

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Reiter „Schreibweisen“ ---
await gotoView(page, "Prüfen");
await page.locator("[data-tab='spelling']").click();
check("Berufe vorgewählt mit Zahl", /Berufe\s*43/.test(await page.locator("[data-kind='OCCU']").innerText()), await page.locator("[data-kind='OCCU']").innerText());
const sugg = page.locator("[data-suggestion]");
check("Zwei Vorschläge", (await sugg.count()) === 2, (await sugg.allInnerTexts()).join(" | "));
check("Vorschlag Baecker → Bäcker", /„Baecker“ 1\s*→\s*„Bäcker“ 2/.test(await page.locator("[data-suggestion='Bäcker']").innerText()));
await shot("schreibweisen");
const a11y = await findA11yProblems(page);
check("Barrierefreiheit: Reiter", a11y.length === 0, a11y.slice(0, 5).join(" | "));

// Zusammenfassen
await page.locator("[data-suggestion='Tagelöhner'] [data-action='spelling-merge']").click();
check("Zusammengefasst: Meldung", /1 Stelle in „Tagelöhner“ geändert/.test(await status.innerText()), await status.innerText());
check("Taglöhner verschwunden", (await row("Taglöhner").count()) === 0 && /2/.test(await row("Tagelöhner").innerText()));

// „Gehört nicht zusammen“ wird in der Begleitdatei gemerkt
await page.locator("[data-suggestion='Bäcker']").getByRole("button", { name: "Gehört nicht zusammen" }).click();
await page.waitForFunction((p) => (window.__fake.fs.get(p + ".stemmly.json") ?? "").includes("spelling|OCCU|"), GED_PATH, { timeout: 5000 });
check("Ausgeblendet und gemerkt", (await sugg.count()) === 0);
await page.getByLabel(/1 ausgeblendeter Vorschlag zeigen/).check();
check("Ausgeblendete wieder sichtbar", (await sugg.count()) === 1);

// Mehrere Werte umbenennen: Vorgabe ist die häufigste Schreibweise
await row("Ackermann").getByRole("checkbox").check();
await row("Landwirt").getByRole("checkbox").check();
const target = page.locator("[data-field='spelling-target']");
check("Ziel vorbelegt (häufigste)", (await target.inputValue()) === "Landwirt", await target.inputValue());
await page.getByRole("button", { name: "Umbenennen", exact: true }).click();
check("Umbenannt: Meldung", /3 Stellen in „Landwirt“ geändert/.test(await status.innerText()), await status.innerText());
check("Ackermann aufgegangen in Landwirt", (await row("Ackermann").count()) === 0 && /7/.test(await row("Landwirt").innerText()));

// Personen zu einem Wert
await row("Landwirt").getByRole("button", { name: "7" }).click();
check("Personen aufklappbar", (await row("Landwirt").locator(".people li").count()) === 7);

// Rückgängig
await page.locator(".research h3").first().click();
await page.keyboard.press("Control+z");
await row("Ackermann").waitFor({ timeout: 3000 });
check("Rückgängig stellt Ackermann wieder her", (await row("Ackermann").count()) === 1);

// --- Suchen und Ersetzen ---
await page.keyboard.press("Control+h");
const dialog = page.getByRole("dialog", { name: "Suchen und Ersetzen" });
await dialog.waitFor();
await dialog.locator("[data-field='find']").fill("Gießen");
await dialog.locator("[data-field='replace']").fill("Giessen");
const summary = dialog.locator("[data-summary]");
const allText = await summary.innerText();
check("Fundstellen in allen Angaben", /\d+ Fundstellen in \d+ Feldern/.test(allText), allText);
await dialog.locator("[data-option='scope']").selectOption("places");
const placesText = await summary.innerText();
const [hits] = placesText.match(/\d+/).map(Number);
check("Nur Orte: weniger oder gleich viele", hits > 10 && hits <= Number(allText.match(/\d+/)[0]), placesText);
check("Vorschau mit Markierung und Ersatz", (await dialog.locator("mark").first().innerText()) === "Gießen" && (await dialog.locator("ins").first().innerText()) === "Giessen");
const firstHit = dialog.locator("[data-hit]").first();
const firstCount = Number(((await firstHit.locator(".n").count()) ? (await firstHit.locator(".n").innerText()).replace("×", "") : "1"));
await firstHit.getByRole("checkbox").uncheck();
const apply = dialog.locator("[data-action='replace-apply']");
check("Knopf zählt nur ausgewählte", (await apply.innerText()).includes(String(hits - firstCount)), await apply.innerText());
const a11yDialog = await findA11yProblems(page);
check("Barrierefreiheit: Dialog", a11yDialog.length === 0, a11yDialog.slice(0, 5).join(" | "));
await shot("suchen-ersetzen");
await apply.click();
await dialog.waitFor({ state: "detached" });
check("Meldung nach dem Ersetzen", (await page.getByText(`${hits - firstCount} Fundstellen ersetzt`).count()) === 1);

await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "save_gedcom"), null, { timeout: 5000 });
const call = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args);
const count = (s, w) => s.split(w).length - 1;
check("Gespeichert: ersetzt wie ausgewählt", count(call.text, "Gießen") === count(GED, "Gießen") - (hits - firstCount), `${count(call.text, "Gießen")} übrig`);
check("Riskante Aktion: Sicherung erzwungen", call.archive.force === true, JSON.stringify(call.archive));

// Lesen ohne Treffer
await page.keyboard.press("Control+h");
await dialog.locator("[data-field='find']").fill("xyzzy");
check("Keine Fundstellen", (await dialog.getByText("Keine Fundstellen").count()) === 1);
await page.keyboard.press("Escape");

check("Keine Konsolenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
