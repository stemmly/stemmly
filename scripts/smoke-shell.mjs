// App-Gerüst: Startbildschirm, Beispiel-Familie, Assistent „Neuer Stammbaum“,
// Seitenleiste, Befehlspalette (Strg+K), Einstellungen (Darstellung,
// Schriftgröße), „Über Stemmly“ und die Tastaturführung der Dialoge.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/daten/sample/musterfamilie.ged";
const NEW_PATH = "/fake/neu/Wegener.ged";
const VERSION = JSON.parse(readFileSync(new URL("../apps/desktop/src-tauri/tauri.conf.json", import.meta.url), "utf8")).version;

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const context = await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 }, colorScheme: "light" });
const page = await context.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: readFileSync(GED, "utf8") });

const fake = (fn, arg) => page.evaluate(fn, arg);
const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
const dialog = (name) => page.getByRole("dialog", { name });
const detail = page.locator("aside").first();

// --- 1. Startbildschirm ---
await page.goto(BASE);
await page.getByRole("heading", { name: "Willkommen bei Stemmly" }).waitFor({ timeout: 15000 });
check(
  "Startbildschirm bietet drei Wege an",
  (await action(page, "new-tree").count()) === 1 && (await action(page, "open-file").count()) === 1 && (await action(page, "open-sample").count()) === 1,
);
check("Ohne geöffnete Datei keine Seitenleiste", (await page.locator("nav.main-nav").count()) === 0);
check("Darstellung folgt dem System (hell)", (await theme()) === "light");

// --- 2. Beispiel-Familie ---
await action(page, "open-sample").click();
await page.locator(".filename").waitFor({ timeout: 15000 });
check("Beispiel-Familie geöffnet", /264 Personen/.test(await page.locator(".filename").innerText()), await page.locator(".filename").innerText());
check("Beispiel wird über die App angelegt", (await fake(() => window.__fake.calls.filter((c) => c.cmd === "install_sample").length)) === 1);

// --- 3. Seitenleiste ---
const navLabels = await page.locator("nav.main-nav button .label").allInnerTexts();
check(
  "Seitenleiste: Hauptbereiche und Werkzeuge",
  JSON.stringify(navLabels) === JSON.stringify(["Stammbaum", "Personen", "Karte", "Geschichten", "Fotos", "Familie", "Prüfen", "Quellen", "Verwandtschaft", "Zeitleiste", "Statistik", "Berichte"]),
  navLabels.join(", "),
);
const badge = await page.locator("nav.main-nav [data-view='research'] .badge [aria-hidden]").innerText();
check("Prüfen zeigt die Zahl offener Befunde", /^\d+$/.test(badge) && Number(badge) > 0, badge);
check(
  "… und nennt sie auch für Screenreader",
  (await page.getByRole("button", { name: `Prüfen , ${badge} offene Befunde` }).count()) === 1,
  await page.locator("nav.main-nav [data-view='research']").innerText(),
);
await gotoView(page, "Ahnentafel");
check(
  "Ahnentafel gehört zum Bereich Stammbaum",
  (await page.locator("nav.main-nav [data-view='tree']").getAttribute("aria-current")) === "page" &&
    (await page.locator(".chart-switch [data-view='pedigree']").getAttribute("aria-pressed")) === "true",
);
await gotoView(page, "Fächer");
check("Fächer über den Umschalter", (await page.locator(".chart-switch [data-view='fan']").getAttribute("aria-pressed")) === "true");
const sidebarWidth = () => page.locator(".sidebar").evaluate((el) => el.getBoundingClientRect().width);
const wide = await sidebarWidth();
await page.getByRole("button", { name: "Einklappen" }).click();
const narrow = await sidebarWidth();
check("Seitenleiste lässt sich einklappen", narrow < wide / 2, `${wide} → ${narrow}`);
await gotoView(page, "Personen");
check("Eingeklappt: Navigation über Symbole", (await page.locator("nav.main-nav [data-view='list']").getAttribute("aria-current")) === "page");
check("Eingeklappt: Symbole haben einen Namen", (await page.getByRole("button", { name: "Personen", exact: true }).count()) === 1);
await page.getByRole("button", { name: "Seitenleiste ausklappen" }).click();
check("Seitenleiste wieder ausgeklappt", (await sidebarWidth()) === wide);
await page.setViewportSize({ width: 950, height: 700 });
check("Schmales Fenster: Seitenleiste von selbst schmal", (await sidebarWidth()) < wide / 2);
check(
  "Schmales Fenster: Kopfzeile ohne Umbruch",
  (await page.locator("header.topbar").evaluate((el) => el.getBoundingClientRect().height)) < 60,
);
await page.setViewportSize({ width: 1440, height: 900 });

// --- 4. Befehlspalette ---
await page.keyboard.press("Control+k");
const palette = dialog("Suchen").getByRole("combobox");
await palette.waitFor();
check("Strg+K öffnet die Befehlspalette mit Fokus im Suchfeld", await palette.evaluate((el) => el === document.activeElement));
await palette.fill("karl wegener");
await page.getByRole("option", { name: /Karl Wegener/ }).first().waitFor();
await page.keyboard.press("Enter");
await detail.locator("h2").waitFor();
check("Palette öffnet eine Person", /Karl Wegener/.test(await detail.locator("h2").innerText()), await detail.locator("h2").innerText());
check("Palette schließt nach der Auswahl", (await palette.count()) === 0);

await page.keyboard.press("Control+k");
await palette.fill("statistik");
await page.keyboard.press("Enter");
check("Palette wechselt die Ansicht", (await page.locator("nav.main-nav [data-view='stats']").getAttribute("aria-current")) === "page");

await action(page, "search").click();
await palette.fill("zzzz");
check("Palette: nichts gefunden", (await dialog("Suchen").getByText("Nichts gefunden.").count()) === 1);
await palette.fill("dunkle");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowUp");
await page.keyboard.press("Enter");
check("Palette schaltet die dunkle Darstellung ein", (await theme()) === "dark");
await page.keyboard.press("Control+k");
await page.keyboard.press("Escape");
check("Escape schließt die Palette", (await palette.count()) === 0);

// --- 5. Einstellungen ---
await action(page, "settings").click();
const settings = dialog("Einstellungen");
await settings.waitFor();
check("Einstellungen zeigen die gewählte Darstellung", (await settings.getByRole("radio", { name: "Dunkel" }).getAttribute("aria-checked")) === "true");
await settings.getByRole("radio", { name: "Hell" }).click();
check("Darstellung hell", (await theme()) === "light");
await settings.getByRole("radio", { name: "Groß", exact: true }).click();
const fontSize = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
check("Schriftgröße „Groß“ vergrößert die Oberfläche", (await fontSize()) === "18px", await fontSize());
await page.keyboard.press("Escape");
check("Escape schließt die Einstellungen", (await settings.count()) === 0);
check(
  "Fokus kehrt zum auslösenden Knopf zurück",
  await page.evaluate(() => document.activeElement?.getAttribute("data-action") === "settings"),
);

// --- 6. Dialog: Tastaturführung ---
await action(page, "export").click();
const exportDialog = page.getByRole("dialog").first();
await exportDialog.waitFor();
const focusInside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
check("Dialog übernimmt den Fokus", await focusInside());
let stayed = true;
for (let i = 0; i < 25; i++) {
  await page.keyboard.press("Tab");
  if (!(await focusInside())) stayed = false;
}
for (let i = 0; i < 5; i++) {
  await page.keyboard.press("Shift+Tab");
  if (!(await focusInside())) stayed = false;
}
check("Tab bleibt im Dialog", stayed);
await page.keyboard.press("Escape");
check("Escape schließt den Dialog", (await page.getByRole("dialog").count()) === 0);

// --- 7. Über Stemmly ---
await action(page, "about").click();
const about = dialog("Über Stemmly");
await about.waitFor();
check("Über Stemmly nennt die Version", (await about.innerText()).includes(`Version ${VERSION}`));
check("Über Stemmly nennt die Lizenz", /Apache-Lizenz 2\.0/.test(await about.innerText()));
await action(page, "support").click();
await page.waitForFunction(() => window.__fake.opened.length > 0);
check(
  "Unterstützen öffnet die Webseite im Browser des Systems",
  (await fake(() => window.__fake.opened[0])) === "https://stemmly.app/support/",
);
await about.getByRole("link", { name: /Quellcode/ }).click();
check("Verweise öffnen außerhalb der App", (await fake(() => window.__fake.opened.length)) === 2 && page.url().startsWith(BASE));
await page.keyboard.press("Escape");

// --- 8. Einstellungen bleiben nach Neustart ---
await page.reload();
await page.getByRole("heading", { name: "Willkommen bei Stemmly" }).waitFor({ timeout: 15000 });
check("Schriftgröße bleibt nach Neustart", (await fontSize()) === "18px");
check("Darstellung bleibt nach Neustart", (await theme()) === "light");
check(
  "„Zuletzt geöffnet“ führt die Beispiel-Familie",
  (await page.getByRole("button", { name: /musterfamilie\.ged/ }).count()) === 1,
);
await action(page, "settings").click();
await dialog("Einstellungen").getByRole("radio", { name: "Normal" }).click();
await page.keyboard.press("Escape");

// --- 9. Assistent „Neuer Stammbaum“ ---
await action(page, "new-tree").click();
const wizard = dialog("Neuer Stammbaum");
await wizard.waitFor();
const next = () => action(page, "wizard-next").click();
const field = (group, label) => (group ? wizard.getByRole("group", { name: group, exact: true }) : wizard).getByLabel(label, { exact: true });
await next();
check("Ohne Namen geht es nicht weiter", (await wizard.getByRole("alert").innerText()).includes("Vor- oder Nachnamen"));
await field(null, "Vorname(n)").fill("Jonas");
await field(null, "Nachname").fill("Wegener");
await wizard.getByLabel("Geschlecht").selectOption("M");
const birth = wizard.getByRole("group", { name: "Geburtsdatum" }).locator("input");
await birth.fill("31.2.1984");
await next();
check(
  "Ungültiges Datum hält den Schritt an",
  /Datumsangaben/.test(await wizard.getByRole("alert").last().innerText()) && (await wizard.getByRole("heading", { name: "Fang bei dir an" }).count()) === 1,
);
await birth.fill("2.4.1984");
await field(null, "Geburtsort").fill("Gießen, Hessen");
await next();
await wizard.getByRole("heading", { name: "Deine Eltern" }).waitFor();
check("Nachname des Vaters ist vorgeschlagen", (await field("Vater", "Nachname").inputValue()) === "Wegener");
await field("Vater", "Vorname(n)").fill("Thomas");
await field("Mutter", "Vorname(n)").fill("Petra");
await field("Mutter", "Geburtsname").fill("Seibert");
await next();
await wizard.getByRole("heading", { name: "Deine Großeltern" }).waitFor();
check("Überschrift nennt den Vater", (await wizard.getByRole("heading", { name: "Eltern von Thomas" }).count()) === 1);
const grandfathers = wizard.getByRole("group", { name: "Großvater", exact: true });
check(
  "Nachnamen der Großväter sind vorgeschlagen",
  (await grandfathers.nth(0).getByLabel("Nachname").inputValue()) === "Wegener" && (await grandfathers.nth(1).getByLabel("Nachname").inputValue()) === "Seibert",
);
await grandfathers.nth(0).getByLabel("Vorname(n)").fill("Karl");
await grandfathers.nth(0).getByLabel("verstorben").check();
await next();
check(
  "Zusammenfassung zählt nur eingetragene Personen",
  (await wizard.innerText()).includes("Dein Stammbaum beginnt mit 4 Personen."),
);
// Speichern-Dialog abgebrochen: der Assistent bleibt offen
await action(page, "wizard-create").click();
await page.waitForTimeout(300);
check("Abbruch im Speichern-Dialog lässt den Assistenten offen", (await wizard.count()) === 1 && (await page.locator(".filename").count()) === 0);
await fake((p) => window.__fake.dialogQueue.push(p), NEW_PATH);
await action(page, "wizard-create").click();
await page.locator(".filename").waitFor({ timeout: 10000 });
check("Neuer Stammbaum ist geöffnet", /Wegener\.ged · 4 Personen/.test(await page.locator(".filename").innerText()), await page.locator(".filename").innerText());
check("Assistent ist geschlossen", (await wizard.count()) === 0);
check("Nichts ist ungespeichert", (await page.locator(".dirty").count()) === 0);
const text = (await fake((p) => window.__fake.fs.get(p), NEW_PATH)).replace(/\r\n/g, "\n");
check("Datei: gültiger Kopf", text.startsWith("0 HEAD\n1 GEDC\n2 VERS 5.5.1") && text.includes("1 CHAR UTF-8") && text.endsWith("0 TRLR\n"));
check("Datei: Ausgangsperson mit Geburt", text.includes("1 NAME Jonas /Wegener/\n2 GIVN Jonas\n2 SURN Wegener\n1 SEX M\n1 BIRT\n2 DATE 2 APR 1984\n2 PLAC Gießen, Hessen"), text.slice(0, 400));
check("Datei: Eltern und Großvater", text.includes("1 NAME Thomas /Wegener/") && text.includes("1 NAME Petra /Seibert/") && /1 NAME Karl \/Wegener\/\n2 GIVN Karl\n2 SURN Wegener\n1 SEX M\n1 DEAT Y/.test(text));
check("Datei: nur vorgeschlagener Nachname erzeugt keine Person", (text.match(/^0 @I\d+@ INDI$/gm) ?? []).length === 4 && (text.match(/^0 @F\d+@ FAM$/gm) ?? []).length === 2);
await detail.locator("h2").waitFor();
check("Ausgangsperson ist ausgewählt", /Jonas Wegener/.test(await detail.locator("h2").innerText()));
check("Stammbaum zeigt drei Generationen", (await page.locator("main svg").getByText("Karl Wegener").count()) >= 1);

// --- 10. Dunkle Systemeinstellung ---
const themeBecomes = (value) =>
  page
    .waitForFunction((v) => document.documentElement.dataset.theme === v, value, { timeout: 5000 })
    .then(() => true, () => false);
await action(page, "settings").click();
await dialog("Einstellungen").getByRole("radio", { name: "Wie das System" }).click();
check(
  "„Wie das System“ ist gewählt",
  (await dialog("Einstellungen").getByRole("radio", { name: "Wie das System" }).getAttribute("aria-checked")) === "true",
);
await page.keyboard.press("Escape");
await page.emulateMedia({ colorScheme: "dark" });
check("„Wie das System“ folgt der dunklen Systemeinstellung", await themeBecomes("dark"));
const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
check("Dunkle Flächen", bg === "rgb(27, 26, 24)", bg);
await page.emulateMedia({ colorScheme: "light" });
check("… und wieder der hellen", await themeBecomes("light"));

check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));

await browser.close();
if (failures > 0) {
  console.log(`\n${failures} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log("\nAlle Prüfungen bestanden.");
