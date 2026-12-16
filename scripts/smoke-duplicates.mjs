// Smoke-Test Duplikate (Plan 2.2, Desktop-Frontend mit nachgebildeter Tauri-IPC):
// Reiter „Duplikate“, Vergleichsdialog mit Auswahl, Zusammenführen, „Kein
// Duplikat“, „Zusammenführen mit…“ aus dem Detailpanel, Rückgängig, Speichern.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/sonderfaelle.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/sonderfaelle.ged";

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
const nav = (label) => gotoView(page, label);
const rows = () => page.locator(".research tbody tr");

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

await nav("Prüfen");
await page.getByRole("tab", { name: /Duplikate/ }).click();
check("Zwei Duplikat-Paare", (await rows().count()) === 2);
check("Begründungen sichtbar", /Geburt passt/.test(await rows().first().innerText()));

// Vergleichen: Anna Maria Keller ~ Keler; Name und Geburt des zweiten Eintrags wählen
await rows().filter({ hasText: "Keler" }).getByRole("button", { name: "Vergleichen…" }).click();
const dlg = page.getByRole("dialog", { name: "Personen zusammenführen" });
await dlg.waitFor();
check("Abweichende Geburt markiert", (await dlg.locator("tr.diff").count()) >= 2);
await shot("zusammenfuehren");
await dlg.locator("tr.diff", { hasText: "Hauptname" }).locator("label", { hasText: "Keler" }).click();
await dlg.locator("tr.diff", { hasText: "Geburt" }).locator("label", { hasText: /^\s*1695$/ }).click();
await dlg.getByRole("button", { name: "Zusammenführen" }).click();
check("Dialog geschlossen, Person geöffnet", (await dlg.count()) === 0 && /Anna Maria Keler/.test(await page.locator("aside").innerText()));
check("Nur noch ein Paar", (await rows().count()) === 1);

// „Kein Duplikat“ → ausgeblendet und in den Einstellungen gemerkt
await rows().first().getByRole("button", { name: "Kein Duplikat" }).click();
check("Paar ausgeblendet", (await rows().count()) === 0);
await page.waitForFunction((p) => /@I12@\|@I1@|@I1@\|@I12@/.test(window.__fake.fs.get(p + ".stemmly.json") ?? ""), GED_PATH);
check("Ignoriertes Paar in Begleitdatei", true);
await page.getByRole("button", { name: /ausgeblendete wieder anzeigen/ }).click();
check("Wieder einblenden", (await rows().count()) === 1);

// Zusammenführen aus dem Detailpanel
await nav("Personen");
await page.locator("tr", { hasText: "Johann Georg Brenner" }).filter({ hasText: "1850" }).first().click();
await page.locator("aside .head-actions .menu > button").click();
await page.getByRole("menuitem", { name: "Zusammenführen mit…" }).click();
await page.getByPlaceholder("Name suchen…").fill("Prenner");
await page.locator(".dialog ul button").first().click();
const dlg2 = page.getByRole("dialog", { name: "Personen zusammenführen" });
await dlg2.waitFor();
check("Vergleich aus dem Detailpanel", /Johan Georg Prenner/.test(await dlg2.innerText()));
await dlg2.getByRole("button", { name: "Abbrechen" }).click();

// Die eigentlichen Duplikate I1/I12 zusammenführen, Rückgängig prüfen
await nav("Prüfen");
await page.getByRole("tab", { name: /Duplikate/ }).click();
await rows().first().getByRole("button", { name: "Vergleichen…" }).click();
await dlg.getByRole("button", { name: "Zusammenführen" }).click();
check("Keine Duplikate mehr", (await rows().count()) === 0);
await page.locator("body").click({ position: { x: 5, y: 890 } });
await page.keyboard.press("Control+z");
check("Rückgängig: Paar wieder da", (await rows().count()) === 1);
await page.keyboard.press("Control+y");
check("Wiederholen", (await rows().count()) === 0);

// Speichern: Duplikate weg, Familien zusammengeführt, Integrität sauber
await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "save_gedcom"));
const text = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
check("Duplikat-Datensätze entfernt", !/0 @I12@ INDI/.test(text) && !/0 @I13@ INDI/.test(text) && !/0 @F4@ FAM/.test(text));
check("Weiterer Name bleibt erhalten", /1 NAME Johan Georg \/Prenner\//.test(text));
const integrity = page.getByRole("tab", { name: /Datenfehler/ });
check("Datenfehler: keine Fehler", /Datenfehler\s*1/.test(await integrity.innerText()), await integrity.innerText()); // nur „unbenutzte Quelle“

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
