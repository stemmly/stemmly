// Smoke-Test Integrität (Desktop-Frontend mit nachgebildeter Tauri-IPC):
// Importbericht, Reiter „Datenfehler“, Datums-Sammelkorrektur, Reparaturen,
// Rückgängig, nicht verbundene Gruppen („bewusst getrennt“) — und dass
// Baum/Ahnentafel/Fächer bei einer Ahnenschleife nicht hängen.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/integritaet.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/integritaet.ged";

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
await page.addInitScript(installFakeTauri, {
  gedPath: GED_PATH,
  gedText: readFileSync(GED, "utf8"),
  startupPath: GED_PATH,
});
// Alte „geprüft“-Ablage (vor Plan 0.2) — soll in die Begleitdatei wandern.
await page.addInitScript((p) => {
  if (!sessionStorage.getItem("seeded")) {
    localStorage.setItem("stammbaum.checkedIssues", JSON.stringify({ [p]: ["alt|@I1@|"] }));
    sessionStorage.setItem("seeded", "1");
  }
}, GED_PATH);
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const nav = (label) => gotoView(page, label);

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// Übernahme alter Markierungen in die Begleitdatei
await page.waitForFunction((p) => window.__fake.fs.has(p + ".stemmly.json"), GED_PATH, { timeout: 5000 });
const migrated = JSON.parse(await page.evaluate((p) => window.__fake.fs.get(p + ".stemmly.json"), GED_PATH));
check("Alte Markierungen übernommen", migrated.checkedIssues.includes("alt|@I1@|"));
check("Alte Ablage geleert", (await page.evaluate(() => localStorage.getItem("stammbaum.checkedIssues"))) === null);

// Importbericht
const report = page.locator(".banner.report");
const reportText = await report.innerText();
check("Importbericht erscheint", /10 Personen, 6 Familien/.test(reportText), reportText.replace(/\s+/g, " "));
check("… mit ungültigen Daten und Fehlern", /6 ungültige Datumswerte/.test(reportText) && /Verknüpfungsfehler/.test(reportText));
check("… und nicht verbundenen Personen", /7 Personen ohne Verbindung zum Hauptteil/.test(reportText), reportText.replace(/\s+/g, " "));
await shot("importbericht");

// Ansichten mit Ahnenschleife: Anton ist sein eigener Urgroßvater
for (const view of ["Stammbaum", "Ahnentafel", "Fächer"]) {
  await nav(view);
  await page.waitForTimeout(300);
  check(`${view} rendert trotz Schleife`, (await page.locator("main svg").count()) > 0);
}

// Zum Reiter „Datenfehler“
await report.getByRole("button", { name: "Ansehen" }).click();
check("Banner verschwindet", (await page.locator(".banner.report").count()) === 0);
const integrityTab = page.getByRole("tab", { name: /Datenfehler/ });
check("Reiter Datenfehler aktiv", (await integrityTab.getAttribute("aria-selected")) === "true");
check("Zähler im Reiter (mit nicht verbundenen Gruppen)", /24/.test(await integrityTab.innerText()), await integrityTab.innerText());
await shot("integritaet");

// Nicht verbundene Gruppen: Hauptteil mit der ersten Person, fünf Gruppen
const groups = page.locator("[data-group]");
const groupHead = page.locator("[data-section='disconnected']");
check("Abschnitt „Nicht verbundene Gruppen“", /Nicht verbundene Gruppen\s*5/i.test(await groupHead.innerText()), await groupHead.innerText());
check("Fünf Gruppen gelistet", (await groups.count()) === 5, String(await groups.count()));
check("Hinweis nennt den Hauptteil", (await page.getByText(/keine Verbindung zum Hauptteil des Stammbaums \(3 Personen\)/).count()) === 1);
const firstGroup = await groups.first().innerText();
check("Größte Gruppe zuerst mit Anzahl", /\b2 Personen, 1 Familie\b/.test(firstGroup), firstGroup.replace(/\s+/g, " "));
await groups.first().locator("[data-action='group-separate']").click();
check("Bewusst getrennt: Gruppe ausgeblendet", (await groups.count()) === 4 && /23/.test(await integrityTab.innerText()), await integrityTab.innerText());
const settings = JSON.parse(await page.evaluate((p) => window.__fake.fs.get(p + ".stemmly.json"), GED_PATH));
check("Markierung in der Begleitdatei", settings.checkedIssues.some((k) => k.startsWith("disconnected|")), settings.checkedIssues.join(", "));
await groupHead.getByRole("checkbox").check();
check("Bewusst getrennte wieder zeigbar", (await groups.count()) === 5 && (await page.locator("[data-action='group-count']").count()) === 1);
await page.locator("[data-action='group-count']").click();
check(
  "Wieder zählen, Schalter verschwindet",
  (await groups.count()) === 5 && /24/.test(await integrityTab.innerText()) && (await groupHead.getByRole("checkbox").count()) === 0,
  await integrityTab.innerText(),
);

const dateSection = page.locator("table").first();
check("6 ungültige Daten gelistet", (await dateSection.locator("tr").count()) === 6);
check("Grund beim 31. Februar", (await page.getByText("Den 31. Februar 1890 gibt es nicht.").count()) === 1);

await page.getByRole("button", { name: "Alle 3 erkannten Daten korrigieren" }).click();
check("Nach Sammelkorrektur bleiben 3 Texte", (await page.locator("table").first().locator("tr").count()) === 3);
check("Als Änderung markiert", (await page.locator(".dirty").count()) === 1);

// Einzelne Reparatur: leere Familie löschen
const before = await page.locator("tr", { hasText: "Leere Familie" }).count();
await page.locator("tr", { hasText: "Leere Familie" }).getByRole("button", { name: "Familie löschen" }).click();
check("Leere Familie repariert", before === 1 && (await page.locator("tr", { hasText: "Leere Familie" }).count()) === 0);
check("Schleife nur von Hand", (await page.locator("tr", { hasText: "Ahnenschleife" }).getByText("von Hand", { exact: true }).count()) === 1);

// Rückgängig
await page.locator("body").click({ position: { x: 5, y: 600 } });
await page.keyboard.press("Control+z");
check("Rückgängig stellt Familie wieder her", (await page.locator("tr", { hasText: "Leere Familie" }).count()) === 1);
await page.keyboard.press("Control+z");
check("Rückgängig stellt Daten wieder her", (await page.locator("table").first().locator("tr").count()) === 6);

// Alles Reparierbare reparieren → nur die Schleife bleibt
await page.getByRole("button", { name: /erkannten Daten korrigieren/ }).click();
for (let i = 0; i < 3; i++) {
  const btns = page.getByRole("button", { name: "Als Text kennzeichnen" });
  if (await btns.count()) await btns.first().click();
}
for (let guard = 0; guard < 20; guard++) {
  const btn = page.locator("table tr td.act button").first();
  if (!(await btn.count())) break;
  await btn.click();
}
const left = await page.locator("table tr").allInnerTexts();
check("Nur die Ahnenschleife bleibt", left.length === 1 && /Ahnenschleife/.test(left[0]), left.join(" | ").replace(/\s+/g, " "));
await shot("integritaet-repariert");

// Speichern ergibt gültiges GEDCOM ohne Leer-Familie
await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "save_gedcom"));
const saved = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
check("Gespeichert: Datum korrigiert", /2 DATE ABT 1820/.test(saved) && /2 DATE \(tot geboren\)/.test(saved));
check("Gespeichert: leere Familie entfernt", !/0 @F5@ FAM/.test(saved));

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
