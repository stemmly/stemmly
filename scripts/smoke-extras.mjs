// Smoke-Test Plan 4.5 im Desktop-Frontend (nachgebildete Tauri-IPC):
// Statistik und Jahrestage, Markierungen (auch als Filterregel), Aufgaben,
// Website-Export und Öffnen einer Gramps-Datei (.gramps, gzip).
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const SHOTS = process.env.SHOTS;

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = [];

async function openApp(gedPath, init) {
  const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  await page.route("**/__gedmedia/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.addInitScript(installFakeTauri, { gedPath, startupPath: gedPath, ...init });
  await page.goto(BASE);
  await page.locator(".filename").waitFor({ timeout: 15000 });
  return page;
}

// --- Sonderfälle: Statistik, Markierungen, Aufgaben, Website ---
const GED_PATH = "/fake/ordner/sonderfaelle.ged";
const page = await openApp(GED_PATH, { gedText: readFileSync(new URL("../testdata/sonderfaelle.ged", import.meta.url), "utf8") });
const nav = (label) => page.locator("header nav").getByRole("button", { name: label, exact: true }).click();
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));

await nav("Statistik");
const stats = page.locator(".stats");
const statsText = await stats.innerText();
check("Statistik: Personen und Familien", /16\s*Personen/.test(statsText) && /5\s*Familien/.test(statsText));
check("Statistik: Lebenserwartung nach Jahrhundert", /1700–1799/.test(statsText));
check("Statistik: häufigster Nachname", /Häufigste Nachnamen[\s\S]*Brenner/i.test(statsText));
await shot("statistik");
await stats.getByRole("tab", { name: "Jahrestage" }).click();
await stats.locator("select").selectOption("365");
const days = await stats.locator("table.days tr").count();
check("Jahrestage im nächsten Jahr", days > 0, `${days} Einträge`);
await shot("jahrestage");

// Markierung und Aufgabe bei Maria Brenner
await nav("Personen");
await page.locator("tbody tr", { hasText: "Maria Brenner" }).first().click();
const detail = page.locator("aside").first();
await detail.locator(".tags select").selectOption("__new");
await detail.locator(".tags input").fill("Forschung offen");
await detail.locator(".tags input").press("Enter");
check("Markierung am Detailpanel", (await detail.locator(".tags .tag", { hasText: "Forschung offen" }).count()) === 1);
check("Markierung in der Liste", (await page.locator("tbody tr", { hasText: "Maria Brenner" }).first().locator(".tagdot").count()) === 1);
await detail.locator('.new input[placeholder^="Neue Aufgabe"]').fill("Adoptionsakte im Archiv suchen");
await detail.locator('.new input[placeholder^="Neue Aufgabe"]').press("Enter");
check("Aufgabe angelegt", (await detail.locator(".tasks li", { hasText: "Adoptionsakte" }).count()) === 1);
await shot("markierung-aufgabe");

// Filterregel „Hat Markierung“
await page.getByRole("button", { name: "Filter…" }).click();
const fdlg = page.locator('[role="dialog"][aria-label="Personenfilter"]');
await fdlg.locator(".fname").fill("Offen");
await fdlg.locator("li").first().locator("select").first().selectOption("tag");
check("Filter nach Markierung: 1 Treffer", (await fdlg.locator(".result strong").innerText()).trim() === "1");
await fdlg.getByRole("button", { name: "Speichern und anwenden" }).click();
check("Liste zeigt markierte Person", (await page.locator("tbody tr").count()) === 1);
await page.locator(".list .filter-select select").selectOption("");

// Prüfen → Aufgaben
await nav("Prüfen");
await page.getByRole("tab", { name: "Aufgaben" }).click();
const taskRow = page.locator(".research tbody tr", { hasText: "Adoptionsakte" });
check("Reiter „Aufgaben“", (await taskRow.count()) === 1);
await taskRow.locator('input[type="checkbox"]').click();
check("Erledigte ausgeblendet", (await page.locator(".research tbody tr", { hasText: "Adoptionsakte" }).count()) === 0);

// Speichern: Aufgabe als GEDCOM-Notiz, Markierung in der Begleitdatei
await page.keyboard.press("Control+s");
await page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 5000 });
const saved = await page.evaluate((p) => window.__fake.fs.get(p), GED_PATH);
check("Aufgabe als Notiz gespeichert", saved.includes("1 NOTE Erledigt: Adoptionsakte im Archiv suchen"));
const sidecar = await page.evaluate((p) => window.__fake.fs.get(p + ".stemmly.json"), GED_PATH);
check("Markierung in der Begleitdatei", /Forschung offen/.test(sidecar ?? "") && /"@I5@"/.test(sidecar ?? ""));

// Website-Export
await page.getByRole("button", { name: "Exportieren…" }).click();
const exp = page.locator('[role="dialog"][aria-label="GEDCOM exportieren"]');
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/website.html"));
await exp.getByRole("button", { name: "Als Website (HTML)…" }).click();
await page.waitForFunction(() => window.__fake.fs.has("/fake/ordner/website.html"), null, { timeout: 10000 });
const html = await page.evaluate(() => window.__fake.fs.get("/fake/ordner/website.html"));
check("Website: HTML mit Index und Suche", html.startsWith("<!DOCTYPE html>") && html.includes('id="q"') && html.includes('class="index"'));
check("Website: ohne Lebende", !html.includes("Sophie") && html.includes("Maria Brenner"));

// --- Gramps-Datei öffnen ---
const GRAMPS_PATH = "/fake/ordner/familie.gramps";
const gz = [...gzipSync(readFileSync(new URL("../testdata/gramps-beispiel.gramps.xml", import.meta.url)))];
const gpage = await openApp(GRAMPS_PATH, { gedBytes: gz });
const banner = await gpage.locator(".banner.report").innerText();
check("Gramps: Hinweis im Importbericht", /Aus Gramps XML nach GEDCOM umgewandelt/.test(banner), banner);
await gpage.locator("header nav").getByRole("button", { name: "Personen", exact: true }).click();
check("Gramps: Personen übernommen", (await gpage.locator("tbody tr").count()) === 5);
check("Gramps: Name mit Titel und Zusatz", (await gpage.locator("tbody tr", { hasText: "Dr. Johann Georg von Brenner" }).count()) === 1);
if (SHOTS) await gpage.screenshot({ path: `${SHOTS}/gramps-import.png` });
await gpage.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/familie.ged"));
await gpage.keyboard.press("Control+s");
await gpage.waitForFunction(() => window.__fake.fs.has("/fake/ordner/familie.ged"), null, { timeout: 5000 });
const ged = await gpage.evaluate(() => window.__fake.fs.get("/fake/ordner/familie.ged"));
const orig = await gpage.evaluate((p) => window.__fake.fs.get(p), GRAMPS_PATH);
check("Gramps: als neue .ged gespeichert", ged.startsWith("0 HEAD") && /0 @I0001@ INDI/.test(ged));
check("Gramps: Original unverändert (gzip)", orig instanceof Object && orig[0] === 0x1f && orig[1] === 0x8b);

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
