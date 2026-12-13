// Smoke-Test Phase 4.1/4.4 im Desktop-Frontend (nachgebildete Tauri-IPC):
// Filter anlegen und anwenden (Personenliste, Karte), Teilbaum-Export,
// Personenliste als Bericht, Änderungsdatum (CHAN) und Reiter „Änderungen“.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { gotoView, action } from "./lib/ui.mjs";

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
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const nav = (label) => gotoView(page, label);
const fsGet = (p) => page.evaluate((x) => window.__fake.fs.get(x), p);
const countText = () => page.locator(".list .bar .muted").first().innerText();

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- 4.1 Filter anlegen ---
await nav("Personen");
check("Ohne Filter alle Personen", /264 von 264/.test(await countText()));
await page.getByRole("button", { name: "Filter…" }).click();
const dlg = page.getByRole("dialog", { name: /Neuer Filter|Filter bearbeiten/ });
await dlg.locator(".fname").fill("Wegeners ab 1900");
await dlg.locator("li").first().locator('input[type="text"]').fill("Wegener");
await dlg.getByRole("button", { name: "Regel hinzufügen" }).click();
const rule2 = dlg.locator("li").nth(1);
await rule2.locator("select").first().selectOption("born");
await rule2.locator('input[placeholder="von"]').fill("1900");
await rule2.locator('input[placeholder="von"]').press("Tab");
const preview = Number((await dlg.locator(".result strong").innerText()).trim());
check("Vorschau der Trefferzahl", preview > 0 && preview < 264, String(preview));
await shot("filter-dialog");
await dlg.getByRole("button", { name: "Speichern und anwenden" }).click();
await dlg.waitFor({ state: "detached" });
check("Liste gefiltert", new RegExp(`^${preview} von 264`).test(await countText()), await countText());
const names = await page.locator("tbody tr td:first-child").allInnerTexts();
check("Nur Wegeners in der Liste", names.every((n) => /Wegener/.test(n)), names.slice(0, 3).join(", "));
const sidecar = await fsGet(GED_PATH + ".stemmly.json");
check("Filter in der Begleitdatei gespeichert", /Wegeners ab 1900/.test(sidecar ?? ""));

// ODER + NICHT: bearbeiten
await page.getByRole("button", { name: "Filter…" }).click();
await dlg.locator("li").nth(1).locator(".not input").check();
const notCount = Number((await dlg.locator(".result strong").innerText()).trim());
check("NICHT ändert die Trefferzahl", notCount > 0 && notCount !== preview, `${notCount}`);
await dlg.getByRole("button", { name: "Abbrechen" }).click();

// Karte nutzt denselben Filter
await nav("Karte");
const mapFilter = page.locator(".map .filter-select select");
check("Karte zeigt aktiven Filter", (await mapFilter.inputValue()) !== "");

// --- Teilbaum-Export ---
await action(page, "export").click();
const exp = page.getByRole("dialog", { name: "GEDCOM exportieren", exact: true });
check("Export mit Filter vorbelegt", /Teilbaum mit \d+ von 264/.test(await exp.innerText()));
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/teilbaum.ged"));
await exp.getByRole("button", { name: "Exportieren…" }).click();
await page.waitForFunction(() => window.__fake.fs.has("/fake/ordner/teilbaum.ged"), null, { timeout: 10000 });
const sub = await fsGet("/fake/ordner/teilbaum.ged");
const subPersons = (sub.match(/^0 @[^@]+@ INDI/gm) ?? []).length;
check("Teilbaum enthält genau die Filter-Personen", subPersons === preview, `${subPersons} vs. ${preview}`);
check("Teilbaum ist vollständiges GEDCOM", sub.replace(/^\uFEFF/, "").startsWith("0 HEAD") && /0 TRLR\s*$/.test(sub));

// --- Personenliste als Bericht ---
await action(page, "reports").click();
const rep = page.getByRole("dialog", { name: "Berichte", exact: true });
await rep.getByLabel("Personenliste (Filter)").check();
const repText = await rep.locator(".preview").innerText();
check("Bericht Personenliste mit Filtername", /Personenliste: Wegeners ab 1900/.test(repText));
check("Bericht nennt die Anzahl", new RegExp(`${preview} Personen`).test(repText));
await shot("filter-bericht");
await rep.locator(".close").click();

// Filter wieder aus
await nav("Personen");
await page.locator(".list .filter-select select").selectOption("");
check("Filter abwählbar", /264 von 264/.test(await countText()));

// --- 4.4 Änderungsdatum ---
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
await page.locator(".name-block").first().getByLabel("Nachname").fill("Wegener-Test");
await page.locator(".name-block").first().getByLabel("Nachname").press("Tab");
await page.getByRole("button", { name: "Fertig", exact: true }).click();
await nav("Prüfen");
await page.getByRole("tab", { name: /Änderungen/ }).click();
const firstChange = page.locator(".research tbody tr").first();
check("Reiter „Änderungen“ zeigt die Bearbeitung zuoberst", /Jonas Wegener-Test/.test(await firstChange.innerText()), await firstChange.innerText());
await shot("aenderungen");
await page.keyboard.press("Control+s");
await page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 5000 });
const saved = await fsGet(GED_PATH);
const d = new Date();
const today = `${d.getDate()} ${["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][d.getMonth()]} ${d.getFullYear()}`;
const record = saved.split(/\r?\n(?=0 )/).find((r) => /NAME Jonas \/Wegener-Test\//.test(r)) ?? "";
check("CHAN am geänderten Datensatz", record.includes(`1 CHAN\r\n2 DATE ${today}\r\n3 TIME `), record.slice(-120));
check("_UPD bleibt unverändert", /1 _UPD /.test(record));
const stampedToday = (text) => (text.match(new RegExp(`\\n1 CHAN\\r?\\n2 DATE ${today}\\r?\\n`, "g")) ?? []).length;
check("Nur ein Datensatz gestempelt", stampedToday(saved) === 1, String(stampedToday(saved)));

// Abschalten (unter „Weitere Einstellungen“): weitere Änderung ohne CHAN
await page.locator(".research details.more > summary").click();
await page.getByLabel(/Änderungsdatum \(CHAN\) beim Bearbeiten setzen/).uncheck();
await nav("Personen");
await page.locator("tr", { hasText: "Elisabeth Diehl" }).first().click();
await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
await page.locator(".name-block").first().getByLabel("Vorname(n)").fill("Elisabeth Maria");
await page.locator(".name-block").first().getByLabel("Vorname(n)").press("Tab");
await page.keyboard.press("Control+s");
await page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 5000 });
const saved2 = await fsGet(GED_PATH);
check("Ohne CHAN gespeichert, wenn abgeschaltet", stampedToday(saved2) === 1 && /NAME Elisabeth Maria \/Diehl\//.test(saved2));
check("Einstellung in der Begleitdatei", /"changeDates": false/.test((await fsGet(GED_PATH + ".stemmly.json")) ?? ""));

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
