// Smoke-Test „Personen auf Fotos markieren“ (Desktop-Frontend mit
// nachgebildeter Tauri-IPC): Hochzeitsfoto der Familie öffnen, Vorschläge,
// Rahmen ziehen und Person wählen, Namen einblenden, Rahmen per Maus und
// Tastatur verschieben/vergrößern, Speichern als _CROP, Porträt aus dem
// Ausschnitt, Markierung entfernen, vom Foto nehmen, Rückgängig.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";
import { gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const KARL = "@I500004@";
const ELISABETH = "@I500005@";
const WEDDING = "medien/musterfamilie/hochzeit-wegener-diehl.png";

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

const detail = page.locator("aside");
const tagger = page.getByRole("dialog").filter({ has: page.locator("svg[aria-label='Markierungen auf dem Foto']") });
const overlay = tagger.locator("svg.overlay");
const region = (xref) => overlay.locator(`[data-xref='${xref}']`);
const frame = (xref) => region(xref).locator("rect.frame");
async function rectOf(xref) {
  return frame(xref).evaluate((r) => ({ x: +r.getAttribute("x"), y: +r.getAttribute("y"), w: +r.getAttribute("width"), h: +r.getAttribute("height") }));
}
async function saveFile() {
  const before = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length);
  await page.keyboard.press("Control+s");
  await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length > n, before);
  return page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
}
function record(text, xref) {
  const start = text.search(new RegExp(`^0 ${xref} `, "m"));
  const end = text.indexOf("\n0 ", start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}
async function openPerson(name) {
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Suchen" }).getByRole("combobox");
  await palette.fill(name);
  await page.getByRole("option", { name: new RegExp(name) }).first().waitFor();
  await page.keyboard.press("Enter");
  await detail.locator("h2").waitFor();
}
async function a11y(where) {
  const found = await findA11yProblems(page);
  check(`Barrierefreiheit: ${where}`, found.length === 0, found.slice(0, 5).join(" | "));
}

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Familienfoto im Personenpanel ---
await openPerson("Karl Wegener");
const famPhoto = detail.locator(".fam-photos button").first();
check("Familienfoto (Hochzeit) erscheint im Familienabschnitt", (await famPhoto.count()) === 1);
await famPhoto.click();
await overlay.waitFor();
await page.waitForTimeout(200);
check("Editor öffnet mit Titel des Fotos", /Hochzeit Karl und Elisabeth/.test(await tagger.locator("h2").first().innerText()));
const sugg = await tagger.locator("section.people li .name-text").allInnerTexts();
check("Vorschläge: Brautpaar und Kinder", sugg.includes("Karl Wegener") && sugg.includes("Elisabeth Diehl") && sugg.length >= 4, sugg.join(", "));
await a11y("Foto-Editor");

// --- Rahmen ziehen → Person wählen ---
let box = await overlay.boundingBox();
// Testbild 120 × 150: Köpfe bei (40, 55) und (82, 52), Radius 22
const at = (x, y) => ({ x: box.x + (x / 120) * box.width, y: box.y + (y / 150) * box.height });
let p = at(18, 33);
await page.mouse.move(p.x, p.y);
await page.mouse.down();
p = at(62, 77);
await page.mouse.move(p.x, p.y, { steps: 5 });
await page.mouse.up();
const picker = page.getByRole("dialog", { name: "Wer ist das?" });
await picker.waitFor();
check("Nach dem Ziehen fragt Stemmly „Wer ist das?“", true);
await picker.locator("input[type='search']").fill("Karl Wegener");
await picker.locator("li button").first().click();
await frame(KARL).waitFor();
const k = await rectOf(KARL);
check("Rahmen für Karl an der gezogenen Stelle", Math.abs(k.x - 18) <= 2 && Math.abs(k.y - 33) <= 2 && Math.abs(k.w - 44) <= 3, JSON.stringify(k));
check("Name wird auf dem Foto eingeblendet", (await tagger.locator(".name", { hasText: "Karl Wegener" }).count()) === 1);

// --- Vorschlag „Markieren“ für Elisabeth, dann mit der Tastatur verschieben und vergrößern ---
await tagger.getByRole("button", { name: "Elisabeth Diehl auf dem Foto markieren" }).click();
await frame(ELISABETH).waitFor();
const e0 = await rectOf(ELISABETH);
await region(ELISABETH).focus();
for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
await page.keyboard.press("Alt+ArrowDown");
await page.waitForTimeout(800); // Tastatur-Änderungen werden gesammelt übernommen
const e1 = await rectOf(ELISABETH);
check("Pfeiltasten verschieben, Alt+Pfeil vergrößert", e1.x > e0.x && e1.h > e0.h, `${JSON.stringify(e0)} → ${JSON.stringify(e1)}`);

// --- Ziehen verschiebt einen Rahmen ---
const before = await rectOf(KARL);
box = await overlay.boundingBox(); // die Liste daneben hat sich geändert, das Foto kann verrutscht sein
p = at(before.x + before.w / 2, before.y + before.h / 2);
await page.mouse.move(p.x, p.y);
await page.mouse.down();
const q = at(before.x + before.w / 2 + 5, before.y + before.h / 2 + 4);
await page.mouse.move(q.x, q.y, { steps: 4 });
await page.mouse.up();
const after = await rectOf(KARL);
check("Maus verschiebt den Rahmen", Math.abs(after.x - before.x - 5) <= 2 && Math.abs(after.y - before.y - 4) <= 2, `${JSON.stringify(before)} → ${JSON.stringify(after)}`);
await shot("foto-markiert");
await a11y("Foto-Editor mit Markierungen");

// --- Namen aus ---
await tagger.getByLabel("Namen anzeigen").uncheck();
check("Namen lassen sich ausblenden", (await tagger.locator(".name").count()) === 0);
await tagger.getByLabel("Namen anzeigen").check();

// --- Speichern: _CROP an den Personen ---
await tagger.getByRole("button", { name: "Schließen" }).last().click();
await overlay.waitFor({ state: "detached" });
const saved = await saveFile();
const karlRec = record(saved, KARL);
check("Gespeichert als _CROP am Foto von Karl", karlRec.includes(`2 FILE ${WEDDING}`) && /2 _CROP\r?\n3 TOP \d+\r?\n3 LEFT \d+\r?\n3 HEIGHT \d+\r?\n3 WIDTH \d+/.test(karlRec), karlRec.split(/\r?\n/).filter((l) => /OBJE|FILE|_CROP|TOP|LEFT|WIDTH|HEIGHT|_PRIM/.test(l)).join(" | "));
check("Karl behält sein bisheriges Porträt", /FILE medien\/musterfamilie\/wegener-karl-1925\.png\r?\n(?:2 [^\n]*\n)*?2 _PRIM Y/.test(karlRec) || !karlRec.includes("hochzeit-wegener-diehl.png\r\n2 _PRIM Y"));

// --- Als Porträt verwenden → Panel zeigt den Ausschnitt ---
await famPhoto.click();
await overlay.waitFor();
await tagger.getByRole("button", { name: "Als Porträt von Karl Wegener verwenden" }).click();
await tagger.getByRole("button", { name: "Schließen" }).last().click();
await overlay.waitFor({ state: "detached" });
const portrait = detail.locator(".photo-btn img");
await portrait.waitFor();
await page.waitForTimeout(200);
check("Porträt im Panel zeigt den Ausschnitt", await portrait.evaluate((img) => img.classList.contains("placed") && parseFloat(img.style.width) > 150), await portrait.getAttribute("style"));
await shot("foto-portraet");

// --- Markierung entfernen (Entf), vom Foto nehmen, Rückgängig ---
await famPhoto.click();
await overlay.waitFor();
await region(ELISABETH).focus();
await page.keyboard.press("Delete");
await page.waitForTimeout(150);
check("Entf entfernt die Markierung, Person bleibt auf dem Foto", (await region(ELISABETH).count()) === 0 && (await tagger.locator("section.people li", { hasText: "Elisabeth Diehl" }).innerText()).includes("nicht markiert"));
await tagger.getByRole("button", { name: "Elisabeth Diehl vom Foto nehmen" }).click();
await page.waitForTimeout(150);
const sugg2 = await tagger.locator("section.people li .name-text").allInnerTexts();
check("„Vom Foto nehmen“: Elisabeth wieder unter den Vorschlägen", sugg2.includes("Elisabeth Diehl"), sugg2.join(", "));
await tagger.getByRole("button", { name: "Schließen" }).last().click();
await overlay.waitFor({ state: "detached" });
await page.keyboard.press("Control+z");
await page.keyboard.press("Control+z");
await famPhoto.click();
await overlay.waitFor();
await page.waitForTimeout(150);
check("Rückgängig stellt die Markierung wieder her", (await region(ELISABETH).count()) === 1);
await tagger.getByRole("button", { name: "Schließen" }).last().click();

// --- Porträts in Stammbaum, Ahnentafel und Personenliste (Schalter „Fotos“) ---
await overlay.waitFor({ state: "detached" });
const main = page.locator("main");
await gotoView(page, "tree");
const karlCard = main.locator("svg g.card").filter({ has: page.locator("title", { hasText: /^Karl Wegener/ }) }).first();
check("Ohne Schalter keine Porträts auf den Karten", (await main.locator("svg g.portrait").count()) === 0);
await main.locator("[data-action='portraits']").click();
await karlCard.locator("image").waitFor({ timeout: 5000 });
const href = await karlCard.locator("image").getAttribute("href");
check("Stammbaum: Karl mit Porträt (Ausschnitt als eingebettetes Bild)", href?.startsWith("data:image/jpeg"), href?.slice(0, 30));
check("Stammbaum: Personen ohne Foto mit Initialen", (await main.locator("svg g.portrait text.initials").count()) > 0);
check("Schalter zeigt seinen Zustand", (await main.locator("[data-action='portraits']").getAttribute("aria-pressed")) === "true");
await shot("portraets-stammbaum");
await a11y("Stammbaum mit Porträts");

// PDF enthält die Porträts
await main.locator(".view-toolbar .menu > button").click();
await page.getByRole("menuitem", { name: "Drucken / PDF…" }).click();
const printDlg = page.getByRole("dialog", { name: "Drucken / PDF" });
await printDlg.waitFor();
const writes = () => page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length);
const n0 = await writes();
// Antwort auf „Speichern unter“
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/stammbaum.pdf"));
await printDlg.locator("button.primary").click();
await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length > n, n0, { timeout: 20000 });
const pdf = await page.evaluate(() => {
  const a = window.__fake.calls.filter((c) => c.cmd === "write_binary_file").at(-1).args;
  const u8 = a instanceof Uint8Array ? a : new Uint8Array(a);
  return new TextDecoder("latin1").decode(u8);
});
check("PDF des Stammbaums enthält Bilder", pdf.startsWith("%PDF") && /\/Subtype\s*\/Image/.test(pdf));

await gotoView(page, "pedigree");
await main.locator("svg g.portrait image").first().waitFor({ timeout: 5000 });
check("Ahnentafel: Porträts auf den Karten", (await main.locator("svg g.portrait").count()) > 0);
await shot("portraets-ahnentafel");

await gotoView(page, "list");
await main.locator("input[type='search']").fill("Karl Wegener");
const row = main.locator("tbody tr", { hasText: "Karl Wegener" }).first();
await row.locator("img.portrait").waitFor({ timeout: 5000 });
check("Personenliste: kleines Porträt", (await row.locator("img.portrait").getAttribute("src"))?.startsWith("data:image/jpeg"));
await main.locator("[data-action='portraits']").click();
check("Schalter aus: keine Porträts in der Liste", (await main.locator(".portrait").count()) === 0);
await a11y("Personenliste");

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
