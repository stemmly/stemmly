// Smoke-Test Quellen (Plan 2.1, Desktop-Frontend mit nachgebildeter Tauri-IPC):
// Ansicht „Quellen“, Bearbeiten, Archiv, Zitat im Editor anlegen, Anzeige im
// Detailpanel, doppelte Quellen zusammenführen, Löschen, Speichern.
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
const saved = async () => {
  await page.locator("body").click({ position: { x: 5, y: 890 } });
  const before = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length);
  await page.keyboard.press("Control+s");
  await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length > n, before);
  return page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
};

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Ansicht „Quellen“ ---
await nav("Quellen");
const items = page.locator(".sources .items li");
check("Zwei Quellen gelistet", (await items.count()) === 2);
await items.filter({ hasText: "Kirchenbuch Lahr" }).click();
check("Fundstellen der Quelle", /Zitiert bei \(3\)/i.test(await page.locator(".sources .detail").innerText()));
check("Archiv mit Signatur", (await page.locator(".repo .caln").first().inputValue()) === "KB 12");

// Titel ändern
const titleInput = page.locator(".detail label", { hasText: "Titel" }).locator("input").first();
await titleInput.fill("Kirchenbuch Lahr (ev.) 1680–1750");
await titleInput.press("Tab");
check("Titel geändert", /Kirchenbuch Lahr \(ev\.\)/.test(await items.first().innerText()) || /Kirchenbuch Lahr \(ev\.\)/.test(await page.locator(".sources .items").innerText()));

// Neues Archiv verknüpfen
await page.getByPlaceholder("… oder neues Archiv").fill("Landeskirchliches Archiv Karlsruhe");
await page.getByPlaceholder("… oder neues Archiv").press("Enter");
check("Neues Archiv verknüpft", (await page.locator(".repo:not(.add)").count()) === 2);
await shot("quellen");

// Fundstelle anklicken öffnet die Person
await page.locator(".uses button").first().click();
await page.locator("aside").waitFor();
check("Klick auf Fundstelle öffnet Person", /Johann Georg Brenner/.test(await page.locator("aside").innerText()));
check("Detailpanel zeigt Vertrauensstufe", (await page.locator("aside .quay.q3").count()) > 0);

// --- Zitat im Editor anlegen: Jakob Wendel, Tod ---
await nav("Personen");
await page.locator("tr", { hasText: "Jakob Wendel" }).first().click();
await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
const death = page.locator(".event", { has: page.locator("strong", { hasText: /^Tod$/ }) });
await death.getByRole("button", { name: "Quelle", exact: true }).click();
await death.getByPlaceholder("Quelle suchen oder neuen Titel eingeben…").fill("Chronik");
await death.getByRole("button", { name: /Familienchronik Brenner/ }).click();
check("Zitat angelegt", /Quellen \(1\)/.test(await death.locator(".citations .toggle").innerText()));
await death.getByPlaceholder("Fundstelle (Seite, Nr., Link)").fill("Bl. 7r");
await death.getByPlaceholder("Fundstelle (Seite, Nr., Link)").press("Tab");
await death.locator(".cit select").selectOption("2");
await death.getByPlaceholder("Datum des Eintrags").fill("um 1820");
await death.getByPlaceholder("Datum des Eintrags").press("Tab");
await death.getByPlaceholder("Transkription / Text aus der Quelle").fill("Jakob Wendel, Pate\nunseres Peter");
await death.getByPlaceholder("Transkription / Text aus der Quelle").press("Tab");
await shot("zitat-editor");

// Neue Quelle direkt aus dem Editor
const person = page.locator(".citations").last();
await person.getByRole("button", { name: "Quelle", exact: true }).click();
await person.getByPlaceholder("Quelle suchen oder neuen Titel eingeben…").fill("Bürgerbuch Lahr");
await person.getByRole("button", { name: "Neue Quelle „Bürgerbuch Lahr“" }).click();
check("Neue Quelle aus dem Editor", /Allgemeine Quellen \(1\)/.test(await person.locator(".toggle").innerText()));

let text = await saved();
const wendel = text.slice(text.indexOf("0 @I4@ INDI"), text.indexOf("0 @I5@ INDI"));
check(
  "Zitat am Tod gespeichert",
  /1 DEAT\n2 DATE BEF 1780\n2 SOUR @S2@\n3 PAGE Bl\. 7r\n3 QUAY 2\n3 DATA\n4 DATE ABT 1820\n4 TEXT Jakob Wendel, Pate\n5 CONT unseres Peter\n/.test(wendel),
  wendel.split("\n").slice(5, 14).join(" | "),
);
check("Neue Quelle als Datensatz", /0 @S3@ SOUR\n1 TITL Bürgerbuch Lahr\n/.test(text) && /1 SOUR @S3@\n/.test(wendel));
check("Datei bleibt bei LF", !text.includes("\r\n"));

// --- Doppelte Quellen zusammenführen ---
await page.getByRole("button", { name: "Fertig", exact: true }).click();
await nav("Quellen");
await page.getByRole("button", { name: "Neue Quelle", exact: true }).click();
const t2 = page.locator(".detail label", { hasText: "Titel" }).locator("input").first();
await t2.fill("Familienchronik  Brenner");
await t2.press("Tab");
const author = page.locator(".detail label", { hasText: "Autor" }).locator("input");
await author.fill("Friedrich von Brenner");
await author.press("Tab");
await page.getByRole("button", { name: /mögliche doppelte Quelle/ }).click();
check("Duplikat erkannt", (await page.locator(".dups li").count()) === 1);
await page.locator(".dups").getByRole("button", { name: "Zusammenführen" }).click();
check("Nach Zusammenführen wieder 3 Quellen", (await items.count()) === 3, String(await items.count()));

// --- Löschen mit Zitaten (Rückfrage wird bestätigt) ---
await items.filter({ hasText: "Bürgerbuch" }).click();
await page.locator(".detail").getByRole("button", { name: "Löschen" }).click();
await page.waitForFunction(() => document.querySelectorAll(".sources .items li").length === 2);
text = await saved();
check("Quelle und Zitat gelöscht", !/Bürgerbuch/.test(text) && !/SOUR @S3@/.test(text));

// --- Lücke „ohne Quelle“ öffnet den Editor ---
await nav("Prüfen");
await page.getByRole("tab", { name: /Lücken/ }).click();
await page.getByRole("button", { name: /Ohne Quelle/ }).click();
await page.locator(".research tbody tr").first().click();
check("„Ohne Quelle“ öffnet den Editor", (await page.getByRole("heading", { name: "Bearbeiten" }).count()) === 1);

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
