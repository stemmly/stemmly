// Smoke-Test Ansicht „Fotos“ (PLAN-ERWEITERUNGEN 15, Desktop-Frontend mit
// nachgebildeter Tauri-IPC): Übersicht mit Filtern, „Datei fehlt“ mit Ordner
// durchsuchen, In „medien“ kopieren und Verweis entfernen, „Nicht verwendet“
// mit Zuordnen, „Aus dem Internet“ mit Jetzt sichern, Speichern.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> für Bildschirmfotos, CHROMIUM_PATH=… eigener Browser.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const DIR = "/fake/ordner/";
const GED_PATH = `${DIR}musterfamilie.ged`;
const SHOTS = process.env.SHOTS;
const SAMPLE = fileURLToPath(new URL("../testdata/musterfamilie.ged", import.meta.url));
const PHOTOS = readdirSync(fileURLToPath(new URL("../testdata/medien/musterfamilie", import.meta.url)));

// Thomas bekommt vier weitere Verweise: eine fehlende Datei, eine Datei
// außerhalb des Ordners, ein fehlendes PDF und eine Internetadresse.
const EXTRA =
  "1 OBJE\n2 FORM png\n2 FILE medien/alt/konfirmation.png\n2 TITL Konfirmation 1969\n" +
  "1 OBJE\n2 FILE /home/ida/Bilder/einschulung.jpg\n" +
  "1 OBJE\n2 FILE medien/zeugnis.pdf\n" +
  "1 OBJE\n2 FILE https://example.org/bild/klassenfoto.jpg\n" +
  // dieselben Bilder in einer Geschichte: Pfade müssen mitwandern
  "1 NOTE Geschichte: Schulzeit\n2 CONT\n2 CONT ![Konfirmation](medien/alt/konfirmation.png)\n2 CONT\n" +
  "2 CONT ![Klasse](https://example.org/bild/klassenfoto.jpg)\n2 CONT\n2 CONT ![Zeugnis](medien/zeugnis.pdf)\n";
// Die Musterfamilie hat Windows-Zeilenenden
const GED = readFileSync(SAMPLE, "utf8").replace(
  "2 TITL Thomas Wegener, um 1975\r\n2 _PRIM Y\r\n",
  `2 TITL Thomas Wegener, um 1975\r\n2 _PRIM Y\r\n${EXTRA.replaceAll("\n", "\r\n")}`,
);
if (!GED.includes("konfirmation.png")) throw new Error("Testdaten nicht eingefügt");

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && !/404 \(Not Found\)/.test(m.text()) && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: GED, startupPath: GED_PATH });
await serveMedia(page, SAMPLE);
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const tab = (id) => page.locator(`[data-tab='${id}']`);
const cards = page.locator("[data-photo]");
const messages = () => page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "plugin:dialog|message").map((c) => c.args.message));

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });
// Dateien im nachgebildeten Ordner: die Fotos der Musterfamilie, ein übriges
// Bild, eines außerhalb und eines in einem Ordner zum Durchsuchen
await page.evaluate(
  ({ dir, photos }) => {
    const fs = window.__fake.fs;
    for (const p of photos) fs.set(`${dir}medien/musterfamilie/${p}`, "x");
    fs.set(`${dir}medien/musterfamilie/uebrig-1950.jpg`, "x");
    fs.set("/home/ida/Bilder/einschulung.jpg", "x");
    fs.set("/home/ida/Fotokiste/1969/Konfirmation.PNG", "x");
  },
  { dir: DIR, photos: PHOTOS },
);

// --- Übersicht ---
await gotoView(page, "Fotos");
await cards.first().waitFor({ timeout: 5000 });
// die Dateiprüfung läuft kurz nach dem Öffnen der Ansicht
await page.waitForFunction(() => /\d/.test(document.querySelector("[data-tab='missing']")?.textContent ?? ""), null, { timeout: 5000 });
const total = await cards.count();
check("Übersicht zeigt alle Dateien", total === 20, String(total));
check("Reiter mit Zahlen", /Alle\s*20/.test(await tab("all").innerText()) && /Datei fehlt\s*3/.test(await tab("missing").innerText()), await tab("missing").innerText());
check("Nicht verwendet: 1", /Nicht verwendet\s*1/.test(await tab("unused").innerText()), await tab("unused").innerText());
check("Aus dem Internet: 1", /Aus dem Internet\s*1/.test(await tab("remote").innerText()));
await page.locator("[data-kind='family']").click();
check("Filter Familien: Hochzeitsfoto", (await cards.count()) >= 1 && (await cards.allInnerTexts()).every((x) => /Familie/.test(x)), String(await cards.count()));
await page.locator("[data-kind='all']").click();
await page.getByPlaceholder("Name, Titel oder Datei…").fill("Konfirmation");
check("Suche nach Titel", (await cards.count()) === 1);
await page.getByPlaceholder("Name, Titel oder Datei…").fill("");
await shot("fotos-uebersicht");
let a11y = await findA11yProblems(page);
check("Barrierefreiheit: Übersicht", a11y.length === 0, a11y.slice(0, 5).join(" | "));

// Klick auf ein Foto öffnet den Dialog zum Markieren
await page.locator("[data-photo='medien/musterfamilie/hochzeit-wegener-diehl.png'] .thumb").click();
await page.getByRole("dialog").waitFor({ timeout: 5000 });
check("Foto öffnet sich", (await page.getByRole("dialog").count()) === 1);
await page.keyboard.press("Escape");

// --- Datei fehlt ---
await tab("missing").click();
await cards.first().waitFor();
check("Drei fehlende Dateien", (await cards.count()) === 3, (await cards.allInnerTexts()).map((x) => x.split("\n")[0]).join(" | "));
check("Außerhalb des Ordners erkannt", /außerhalb des Stammbaum-Ordners/.test(await page.locator("[data-photo='/home/ida/Bilder/einschulung.jpg']").innerText()));
check("Auch ein PDF lässt sich suchen", (await page.locator("[data-photo='medien/zeugnis.pdf'] [data-action='photos-locate']").count()) === 1);
await shot("fotos-fehlt");
a11y = await findA11yProblems(page);
check("Barrierefreiheit: Datei fehlt", a11y.length === 0, a11y.slice(0, 5).join(" | "));

// Ordner durchsuchen findet Konfirmation.PNG (andere Schreibweise)
await page.evaluate(() => window.__fake.dialogQueue.push("/home/ida/Fotokiste"));
await page.locator("[data-action='photos-search-folder']").click();
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "plugin:dialog|message" && /gefunden/.test(c.args.message)), null, { timeout: 5000 });
check("Ordner durchsucht: Meldung", (await messages()).some((m) => /^1 von 2 fehlenden Dateien gefunden/.test(m)), (await messages()).at(-1));
await page.waitForFunction(() => !document.querySelector("[data-photo='medien/alt/konfirmation.png']"), null, { timeout: 5000 });
await page.waitForFunction(() => document.querySelectorAll("[data-photo]").length === 2, null, { timeout: 5000 }).catch(() => {});
check("Konfirmation verknüpft", (await page.locator("[data-photo='medien/Konfirmation.PNG']").count()) === 0 && (await cards.count()) === 2, String(await cards.count()));

// Datei außerhalb in den Ordner kopieren
await page.locator("[data-photo='/home/ida/Bilder/einschulung.jpg'] [data-action='photos-copy-in']").click();
await page.waitForFunction(() => !document.querySelector("[data-photo='/home/ida/Bilder/einschulung.jpg']"), null, { timeout: 5000 });
await page.waitForFunction(() => document.querySelectorAll("[data-photo]").length === 1, null, { timeout: 5000 }).catch(() => {});
check("Einschulung kopiert", (await cards.count()) === 1, String(await cards.count()));

// Verweis auf das PDF entfernen (Rückfrage beantwortet die Attrappe mit Ja)
await page.locator("[data-photo='medien/zeugnis.pdf'] [data-action='photos-remove']").click();
await page.getByText("Alle Dateien sind da.").waitFor({ timeout: 5000 });
check("Verweis entfernt, Liste leer", (await cards.count()) === 0);
check("Rückfrage vor dem Entfernen", (await messages()).some((m) => /Verweis auf „zeugnis.pdf“ entfernen/.test(m)));

// --- Nicht verwendet ---
await tab("unused").click();
const unused = page.locator("[data-unused]");
await unused.first().waitFor();
check("Übriges Bild gelistet", (await unused.count()) === 1 && /uebrig-1950\.jpg/.test(await unused.innerText()));
await shot("fotos-nicht-verwendet");
await page.locator("[data-action='photos-assign']").click();
const picker = page.getByRole("dialog");
await picker.getByRole("searchbox").or(picker.locator("input").first()).fill("Karl Wegener");
await picker.getByRole("button", { name: /Karl Wegener/ }).first().click();
await page.getByText("Alle Dateien im Ordner „medien“ hängen").waitFor({ timeout: 5000 });
check("Zugeordnet: nichts mehr übrig", (await unused.count()) === 0);

// --- Aus dem Internet ---
await tab("remote").click();
await cards.first().waitFor();
check("Internet-Foto gelistet", (await cards.count()) === 1);
await page.locator("[data-action='photos-rescue']").click();
await page.getByText("Kein Foto steht nur als Internetadresse").waitFor({ timeout: 5000 });
check("Gesichert", (await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "download_media").length)) === 1);

// Übersicht: alle Verweise zeigen jetzt in den Ordner medien
await tab("all").click();
check("Übersicht nach dem Aufräumen", (await cards.count()) === 20, String(await cards.count()));

// --- Speichern ---
await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "save_gedcom"), null, { timeout: 5000 });
const saved = await page.evaluate((p) => window.__fake.fs.get(p), GED_PATH);
check("Gespeichert: Konfirmation", saved.includes("2 FILE medien/Konfirmation.PNG\r\n2 TITL Konfirmation 1969"));
check(
  "Gespeichert: Bilder in der Geschichte zeigen auf die neuen Dateien",
  saved.includes("2 CONT ![Konfirmation](medien/Konfirmation.PNG)\r\n") && /2 CONT !\[Klasse\]\(medien\/[^)]+\)\r\n/.test(saved) && !saved.includes("![Zeugnis]"),
  /1 NOTE Geschichte: Schulzeit[\s\S]*?(?=\r\n1 )/.exec(saved)?.[0].replaceAll("\r\n", " / "),
);
check("Gespeichert: Einschulung", saved.includes("2 FILE medien/einschulung.jpg"));
check("Gespeichert: kein PDF, keine Adresse", !saved.includes("zeugnis.pdf") && !saved.includes("https://example.org"));
check("Gespeichert: übriges Bild an Karl", /1 NAME Karl[\s\S]*?2 FILE medien\/musterfamilie\/uebrig-1950\.jpg/.test(saved));

check("Keine Fehler in der Konsole", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
if (failures > 0) {
  console.log(`\n${failures} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log("\nAlle Prüfungen bestanden.");
