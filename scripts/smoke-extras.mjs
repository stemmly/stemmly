// Smoke-Test Plan 4.5 im Desktop-Frontend (nachgebildete Tauri-IPC):
// Statistik und Jahrestage, Markierungen (auch als Filterregel), Aufgaben,
// Suchlinks zu Archiven (PLAN-ERWEITERUNGEN 1),
// Website-Export und Öffnen einer Gramps-Datei (.gramps, gzip), einer
// GEDCOM-7-Datei und einer GEDZIP-Datei, Export nach GEDCOM 7 und als
// GEDZIP (PLAN-ERWEITERUNGEN 2).
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { unzipSync, zipSync } from "fflate";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { gotoView, action } from "./lib/ui.mjs";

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
const nav = (label) => gotoView(page, label);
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

// Im Internet suchen (PLAN-ERWEITERUNGEN 1): Globus-Menü bei Verstorbenen, nicht bei Lebenden
const globe = detail.getByRole("button", { name: "Im Internet suchen" });
await globe.click();
const searchMenu = detail.getByRole("menu");
const searchItems = await searchMenu.getByRole("menuitem").allInnerTexts();
check("Suchmenü: deutsche Angebote zuerst", searchItems[0] === "GEDBAS" && searchItems.includes("Matricula"), searchItems.join(", "));
check("Suchmenü: Verlustlisten 1. WK bei Geburt 1752 gesperrt", await searchMenu.getByRole("menuitem", { name: "Verlustlisten 1. Weltkrieg" }).isDisabled());
await shot("suchlinks");
await searchMenu.getByRole("menuitem", { name: "Matricula" }).click();
const opened = await page.evaluate(() => window.__fake.opened.at(-1));
check("Suchlink im Browser geöffnet", opened === "https://data.matricula-online.eu/de/suchen/?place=Lahr&date_filter=on&date_range=1752%2C1752", opened);
// Ziel in den Einstellungen ausblenden
await globe.click();
await searchMenu.getByRole("menuitem", { name: "Suchziele einstellen…" }).click();
const sdlg = page.getByRole("dialog", { name: "Einstellungen" });
await sdlg.locator('[data-search-target="gedbas"]').uncheck();
await shot("suchziele-einstellungen");
await sdlg.getByRole("button", { name: "Schließen" }).first().click();
await globe.click();
check("Ausgeblendetes Ziel fehlt im Menü", (await searchMenu.getByRole("menuitem", { name: "GEDBAS" }).count()) === 0);
await page.keyboard.press("Escape");
await page.locator("tbody tr", { hasText: "Sophie Brenner" }).first().click();
check("Keine Suchlinks bei Lebenden", (await detail.getByRole("button", { name: "Im Internet suchen" }).count()) === 0);
await page.locator("tbody tr", { hasText: "Maria Brenner" }).first().click();

// Filterregel „Hat Markierung“
await page.getByRole("button", { name: "Filter…" }).click();
const fdlg = page.getByRole("dialog", { name: "Neuer Filter" });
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
await action(page, "export").click();
const exp = page.getByRole("dialog", { name: "GEDCOM exportieren", exact: true });
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/website.html"));
await exp.getByText("Weitere Optionen").click();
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
await gotoView(gpage, "Personen");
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

// --- GEDCOM-7-Datei öffnen (PLAN-ERWEITERUNGEN 2) ---
const G7_PATH = "/fake/ordner/familie7.ged";
const g7text = readFileSync(new URL("../testdata/gedcom7-beispiel.ged", import.meta.url), "utf8");
const g7 = await openApp(G7_PATH, { gedText: g7text });
const png = readFileSync(new URL("../testdata/medien/foto.png", import.meta.url));
await g7.route("**/__gedmedia/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: png }));
const mediaRequests = [];
g7.on("request", (r) => r.url().includes("__gedmedia") && mediaRequests.push(decodeURIComponent(r.url())));
const g7banner = await g7.locator(".banner.report").innerText();
check("GEDCOM 7: Hinweis im Importbericht", /Aus GEDCOM 7\.0 nach GEDCOM 5\.5\.1 umgewandelt/.test(g7banner), g7banner);
await gotoView(g7, "Personen");
check("GEDCOM 7: Personen übernommen", (await g7.locator("tbody tr").count()) === 4);
await g7.locator("tbody tr", { hasText: "Matthias Brandt" }).first().click();
const g7detail = await g7.locator("aside").first().innerText();
check("GEDCOM 7: julianisches Datum", /3\. März 1690 \(jul\.\)/.test(g7detail), g7detail.slice(0, 300));
check("GEDCOM 7: Pate als Beziehung", /Pate/.test(g7detail) && /Georg Keller/.test(g7detail));
check("GEDCOM 7: gemeinsame Notiz", /Vogt des Dorfes/.test(g7detail));
await g7.locator("tbody tr", { hasText: "Anna Keller" }).first().click();
await g7.locator("aside .photo").first().waitFor({ state: "attached", timeout: 5000 }).catch(() => {});
await g7.waitForTimeout(300);
check("GEDCOM 7: Foto aus Medien-Datensatz", mediaRequests.some((u) => u.includes("medien/familie brandt/anna keller.jpg")), mediaRequests.join(", "));
if (SHOTS) await g7.screenshot({ path: `${SHOTS}/gedcom7-import.png` });
await g7.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/familie7-stemmly.ged"));
await g7.keyboard.press("Control+s");
await g7.waitForFunction(() => window.__fake.fs.has("/fake/ordner/familie7-stemmly.ged"), null, { timeout: 5000 });
const g7saved = await g7.evaluate(() => window.__fake.fs.get("/fake/ordner/familie7-stemmly.ged"));
const g7orig = await g7.evaluate((p) => window.__fake.fs.get(p), G7_PATH);
check(
  "GEDCOM 7: als neue 5.5.1-Datei gespeichert",
  /2 VERS 5\.5\.1/.test(g7saved) && /1 CHAR UTF-8/.test(g7saved) && /\d RELA Pate/.test(g7saved),
  JSON.stringify(String(g7saved).split("\n").filter((l) => /ASSO|RELA|VERS|CHAR/.test(l))),
);
check("GEDCOM 7: Original unverändert", g7orig === g7text);

// --- GEDZIP übernehmen: neuer Stammbaum mit Fotos im Ordner medien ---
const GDZ_PATH = "/fake/ordner/brandt.gdz";
const gdz = zipSync({
  "gedcom.ged": new TextEncoder().encode(g7text.replace("anna%20keller.jpg", "anna%20keller.png").replace("image/jpeg", "image/png")),
  "medien/familie brandt/anna keller.png": new Uint8Array(png),
});
await g7.evaluate(
  ({ path, bytes }) => {
    window.__fake.fs.set(path, Uint8Array.from(bytes));
    window.__fake.dialogQueue.push("/fake/ordner/brandt.ged");
    window.__fake.emit("open-file", path);
  },
  { path: GDZ_PATH, bytes: [...gdz] },
);
await g7.waitForFunction(() => window.__fake.fs.has("/fake/ordner/brandt.ged"), null, { timeout: 5000 });
await g7.locator(".filename", { hasText: "brandt.ged" }).waitFor({ timeout: 5000 });
const gdzSaved = await g7.evaluate(() => window.__fake.fs.get("/fake/ordner/brandt.ged"));
const gdzNotice = await g7.locator(".banner.notice").innerText();
check("GEDZIP: als neuer 5.5.1-Stammbaum gespeichert", /2 VERS 5\.5\.1/.test(gdzSaved) && /1 FILE medien\/anna_keller\.png/.test(gdzSaved));
check("GEDZIP: Foto im Ordner medien", await g7.evaluate(() => window.__fake.fs.has("/fake/ordner/medien/anna_keller.png")));
check("GEDZIP: Hinweis", /neuer Stammbaum „brandt\.ged“ übernommen \(aus GEDCOM 7\.0 umgewandelt\)\. 1 Foto wurde übernommen/.test(gdzNotice), gdzNotice);
check("GEDZIP: Original unverändert", await g7.evaluate((p) => window.__fake.fs.get(p).length, GDZ_PATH) === gdz.length);
await gotoView(g7, "Personen");
check("GEDZIP: Personen übernommen", (await g7.locator("tbody tr").count()) === 4);

// --- Kopie zum Weitergeben als GEDCOM 7 und als GEDZIP ---
async function exportAs(format, target) {
  await action(g7, "export").click();
  const dlg = g7.getByRole("dialog", { name: "GEDCOM exportieren" });
  await dlg.waitFor();
  await dlg.getByLabel(format).check();
  if (SHOTS) await dlg.screenshot({ path: `${SHOTS}/export-${target.split(".").pop()}.png` });
  await g7.evaluate((p) => window.__fake.dialogQueue.push(p), target);
  await dlg.getByRole("button", { name: "Exportieren…" }).click();
  await dlg.waitFor({ state: "detached", timeout: 10000 });
  await g7.waitForFunction((p) => window.__fake.fs.has(p), target, { timeout: 5000 });
  return g7.evaluate((p) => {
    const v = window.__fake.fs.get(p);
    return v instanceof Uint8Array ? [...v] : v;
  }, target);
}
const out7 = await exportAs(/GEDCOM 7 \(\.ged\)/, "/fake/ordner/brandt-gedcom7.ged");
check(
  "Export GEDCOM 7: Kopf, Rolle, gemeinsame Notiz",
  /^0 HEAD\r?\n1 GEDC\r?\n2 VERS 7\.0/.test(out7) && /\d ROLE GODP/.test(out7) && /0 @N1@ SNOTE /.test(out7) && !/CONC|1 CHAR/.test(out7),
  JSON.stringify(String(out7).split(/\r?\n/).slice(0, 4)),
);
check("Export GEDCOM 7: Hinweis", /in GEDCOM 7 gespeichert/.test(await g7.locator(".banner.notice").innerText()));
const outZip = await exportAs(/GEDZIP \(\.gdz\)/, "/fake/ordner/brandt-weitergabe.gdz");
const zipFiles = Array.isArray(outZip) ? unzipSync(Uint8Array.from(outZip)) : {};
const zipTree = zipFiles["gedcom.ged"] ? new TextDecoder().decode(zipFiles["gedcom.ged"]) : "";
check("Export GEDZIP: gedcom.ged in GEDCOM 7 mit Fotoverweis", /2 VERS 7\.0/.test(zipTree) && /1 FILE medien\/anna_keller\.png/.test(zipTree), Object.keys(zipFiles).join(", "));
check("Export GEDZIP: Foto im Archiv", zipFiles["medien/anna_keller.png"]?.length === png.length);
const zipNotice = await g7.locator(".banner.notice").innerText();
check("Export GEDZIP: Hinweis", /GEDZIP-Datei wurde gespeichert, mit 1 Foto/.test(zipNotice), zipNotice);
check("Export: geöffnete Datei bleibt unverändert", (await g7.locator(".dirty").count()) === 0);

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
