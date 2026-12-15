// Smoke-Test der Geschichten (Desktop-Frontend mit nachgebildeter Tauri-IPC):
// schreiben mit Werkzeugleiste und getippter Formatierung, Foto einfügen,
// Vorschau, Speichern als GEDCOM-Notiz, Seitenpanel und Ansicht
// „Geschichten“, Bearbeiten, Löschen, Rückgängig, Familiengeschichte, Suche.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const JONAS = "@I500001@";
const FAMILY = "@F500059@"; // Jonas Wegener und Sarah Hofmann
const PHOTO = "medien/musterfamilie/wegener-jonas-1984.png";
const NOTE = "1 NOTE Stammbaum begonnen 2024 mit den Unterlagen von Oma Elisabeth.";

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
await page.addInitScript(installFakeTauri, {
  gedPath: GED_PATH,
  gedText: readFileSync(GED, "utf8"),
  startupPath: GED_PATH,
});
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));

const dialog = page.getByRole("dialog");
const panel = page.locator("aside");
const main = page.locator("main");
const titleField = page.locator("[data-field='story-title']");
const bodyField = page.locator("[data-field='story-body']");
const preview = page.locator("[data-story-preview]");
const act = (name) => dialog.locator(`[data-action='${name}']`);
const format = (name) => dialog.locator(`[data-format='${name}']`);
/** Markiert das erste Vorkommen von `text` im Textfeld. */
const select = (text) =>
  bodyField.evaluate((el, t) => {
    const i = el.value.indexOf(t);
    el.focus();
    el.setSelectionRange(i, i + t.length);
  }, text);
const caretToEnd = () =>
  bodyField.evaluate((el) => {
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  });
/** Rückfragen (ask) der Desktop-Schicht, die `text` enthalten; die Nachbildung antwortet immer mit „Ja“. */
const asked = (text) => page.evaluate((t) => window.__fake.calls.filter((c) => c.cmd === "plugin:dialog|message" && JSON.stringify(c.args).includes(t)).length, text);
/** Strg+S und der danach geschriebene GEDCOM-Text. */
async function saveFile() {
  const before = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length);
  await page.keyboard.press("Control+s");
  await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length > n, before);
  return page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
}
/** Datensatz `xref` aus dem GEDCOM-Text. */
function record(text, xref) {
  const start = text.search(new RegExp(`^0 ${xref} `, "m"));
  const end = text.indexOf("\n0 ", start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}
/** Knöpfe ohne Namen, Felder ohne Beschriftung, nur mit der Maus Bedienbares. */
async function a11y(where) {
  const found = await findA11yProblems(page);
  check(`Barrierefreiheit: ${where}`, found.length === 0, found.slice(0, 5).join(" | "));
}
/** Klick auf eine neutrale Stelle, damit Tastenkürzel nicht in einem Feld landen. */
const blur = () => page.locator("body").click({ position: { x: 5, y: 300 } });

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Leerer Zustand der Ansicht ---
await gotoView(page, "stories");
check("Ansicht leer: einladender Zustand mit Anregungen", (await main.locator(".empty li").count()) >= 2 && (await main.locator("[data-action='story-new']").count()) === 1);
check(
  "Ansicht leer: Knopf nennt die Person",
  /Jonas Wegener/.test((await main.locator("[data-action='story-new']").getAttribute("title")) ?? ""),
  (await main.locator("[data-action='story-new']").getAttribute("title")) ?? "",
);
await shot("geschichten-leer");

// --- Geschichte bei Jonas schreiben ---
await gotoView(page, "list");
await page.locator("tr", { hasText: "Jonas" }).filter({ hasText: "Wegener" }).first().click();
check("Seitenpanel: Abschnitt „Geschichten“ mit Knopf, noch ohne Einträge", (await panel.locator("h3", { hasText: /^Geschichten$/ }).count()) === 1 && (await panel.locator("[data-story]").count()) === 0);
await panel.locator("[data-action='story-new']").click();
await titleField.waitFor();
check("Neue Geschichte: Titel hat den Fokus", await titleField.evaluate((el) => el === document.activeElement));
check("Neue Geschichte: Auswahl „Gehört zu“ (Person und Familie)", (await page.locator("[data-field='story-owner'] option").count()) === 2);

await act("story-save").click();
check("Ohne Titel wird nicht gespeichert", (await titleField.getAttribute("aria-invalid")) === "true" && (await dialog.getByRole("alert").count()) === 1);
await titleField.fill("Der Sommer in der Werkstatt");

// Werkzeugleiste: fett, kursiv (Strg+I), Aufzählung, Zwischenüberschrift, Zitat
await bodyField.fill("Im Sommer 1998 half Jonas in der Werkstatt.");
await select("Werkstatt");
await format("bold").click();
check("Fett über die Werkzeugleiste", (await bodyField.inputValue()) === "Im Sommer 1998 half Jonas in der **Werkstatt**.", await bodyField.inputValue());
await format("bold").click();
check("Fett noch einmal: Sternchen wieder weg", (await bodyField.inputValue()) === "Im Sommer 1998 half Jonas in der Werkstatt.", await bodyField.inputValue());
await bodyField.press("Control+b");
await select("Sommer");
await bodyField.press("Control+i");
check("Strg+B und Strg+I im Textfeld", (await bodyField.inputValue()) === "Im *Sommer* 1998 half Jonas in der **Werkstatt**.", await bodyField.inputValue());
await select("Werkstatt");
await bodyField.press("Control+i");
check("Fett und kursiv zugleich", (await bodyField.inputValue()) === "Im *Sommer* 1998 half Jonas in der ***Werkstatt***.", await bodyField.inputValue());
await bodyField.press("Control+i");
check("… und kursiv wieder weg, fett bleibt", (await bodyField.inputValue()) === "Im *Sommer* 1998 half Jonas in der **Werkstatt**.", await bodyField.inputValue());

await caretToEnd();
await page.keyboard.press("Enter");
await page.keyboard.press("Enter");
await format("heading").click();
await page.keyboard.type("Was er lernte");
await page.keyboard.press("Enter");
await format("list").click();
await page.keyboard.type("hobeln");
await page.keyboard.press("Enter"); // setzt die Aufzählung fort
await page.keyboard.type("schleifen");
await page.keyboard.press("Enter");
await page.keyboard.press("Enter"); // leerer Punkt beendet die Aufzählung
await format("quote").click();
await page.keyboard.type("Zweimal messen, einmal sägen.");
await page.keyboard.press("Enter");
await page.keyboard.press("Enter");
// getippte Formatierung, ohne Leiste
await page.keyboard.type("Zum Schluss **getippt** und _betont_.");
const typed = await bodyField.inputValue();
check(
  "Überschrift, Aufzählung (mit Fortsetzung) und Zitat über die Leiste",
  typed.includes("\n\n## Was er lernte\n- hobeln\n- schleifen\n> Zweimal messen, einmal sägen.\nZum Schluss **getippt** und _betont_."),
  JSON.stringify(typed),
);

// vorhandenes Foto einfügen
await act("story-photo").click();
const thumb = dialog.locator(`[data-photo='${PHOTO}']`);
await thumb.locator("img").waitFor();
check("Fotoauswahl zeigt das Foto der Person und „Neues Foto hinzufügen“", (await dialog.locator("[data-photo]").count()) === 1 && (await act("story-photo-new").count()) === 1);
await shot("geschichte-fotoauswahl");
await a11y("Schreiben mit Fotoauswahl");
await page.keyboard.press("Escape");
check("Escape schließt nur die Fotoauswahl", (await dialog.locator("[data-photo]").count()) === 0 && (await titleField.count()) === 1);
await act("story-photo").click();
await thumb.click();
const IMAGE_LINE = `![Jonas Wegener, um 2004](${PHOTO})`;
check("Foto als eigene Zeile mit Bildunterschrift eingefügt", (await bodyField.inputValue()).endsWith(`_betont_.\n\n${IMAGE_LINE}\n\n`), JSON.stringify((await bodyField.inputValue()).slice(-110)));

// HTML im Text bleibt Text
await caretToEnd();
await page.keyboard.type("<script>window.__xss = 1</script> <b>kein Element</b>");
await shot("geschichte-schreiben");

// --- Vorschau ---
await dialog.locator("[data-mode='preview']").click();
await preview.locator("img").waitFor();
await page.waitForFunction(() => document.querySelector("[data-story-preview] img")?.naturalWidth > 0);
check("Vorschau: fett und kursiv als Elemente", (await preview.locator("strong").allInnerTexts()).join("|") === "Werkstatt|getippt" && (await preview.locator("em").allInnerTexts()).join("|") === "Sommer|betont");
check("Vorschau: Zwischenüberschrift, Aufzählung, Zitat", (await preview.locator("h3").innerText()) === "Was er lernte" && (await preview.locator("li").count()) === 2 && (await preview.locator("blockquote").innerText()) === "Zweimal messen, einmal sägen.");
check("Vorschau: Bild mit Bildunterschrift", (await preview.locator("figure img").count()) === 1 && (await preview.locator("figcaption").innerText()) === "Jonas Wegener, um 2004");
check(
  "<script> erscheint als Text, nicht als Element",
  (await preview.locator("script, b").count()) === 0 &&
    (await preview.innerText()).includes("<script>window.__xss = 1</script> <b>kein Element</b>") &&
    (await page.evaluate(() => window.__xss)) === undefined,
);
check("Vorschau neben dem Textfeld (breites Fenster)", await bodyField.isVisible());
await shot("geschichte-vorschau");
await a11y("Schreiben mit Vorschau");

// --- Speichern ---
await act("story-save").click();
await dialog.locator("[data-story-reading]").waitFor();
check("Nach dem Speichern: Lesemodus mit Titel und formatiertem Text", (await dialog.locator("h2").innerText()) === "Der Sommer in der Werkstatt" && (await dialog.locator("[data-story-reading] strong").count()) === 2 && (await dialog.locator("[data-story-reading] script").count()) === 0);
check("Lesemodus nennt die Person", (await dialog.locator("[data-story-owner]").innerText()) === "Jonas Wegener");
check("Als Änderung markiert", (await page.locator(".dirty").count()) === 1);
await shot("geschichte-lesen");
await a11y("Lesen");
await act("story-close").click();

const row = panel.locator("[data-story]");
check("Seitenpanel zeigt die Geschichte mit Textanfang", (await row.count()) === 1 && /Der Sommer in der Werkstatt/.test(await row.innerText()) && /Im Sommer 1998 half Jonas/.test(await row.innerText()), await row.innerText().catch(() => ""));
const notes = await panel.locator(".note").allInnerTexts();
check("Gewöhnliche Notiz bleibt, Geschichte steht nicht unter „Notizen“", notes.length === 1 && notes[0] === NOTE.slice(7), notes.join(" | "));
await shot("geschichte-seitenpanel");

await gotoView(page, "stories");
check("Ansicht „Geschichten“ listet sie mit Besitzer", (await main.locator("[data-story]").count()) === 1 && /Jonas Wegener/.test(await main.locator("[data-story]").innerText()));
check("Ansicht zeigt den Text zum Lesen", (await main.locator("[data-story-reading] h2").innerText()) === "Der Sommer in der Werkstatt" && (await main.locator("[data-story-reading] li").count()) === 2);
await shot("geschichten-ansicht");

// --- Datei: gewöhnliche GEDCOM-Notiz ---
await blur();
let saved = await saveFile();
let jonas = record(saved, JONAS);
check("GEDCOM: 1 NOTE Geschichte: Titel", /\r?\n1 NOTE Geschichte: Der Sommer in der Werkstatt\r?\n2 CONT ?\r?\n2 CONT Im \*Sommer\* 1998 half Jonas in der \*\*Werkstatt\*\*\.\r?\n/.test(jonas));
check("GEDCOM: Zeilen als 2 CONT, Bildzeile enthalten", /\r?\n2 CONT - hobeln\r?\n2 CONT - schleifen\r?\n/.test(jonas) && jonas.includes(`\n2 CONT ${IMAGE_LINE}`), jonas.split(/\r?\n/).filter((l) => /^2 CON[CT]/.test(l)).join(" | "));
check("GEDCOM: gewöhnliche Notiz unverändert", jonas.includes(`\n${NOTE}`) && (jonas.match(/\n1 NOTE /g) ?? []).length === 2);

// --- Bearbeiten ---
await main.locator("[data-action='story-edit']").click();
await titleField.waitFor();
check("Bearbeiten: Titel und Text sind vorbelegt", (await titleField.inputValue()) === "Der Sommer in der Werkstatt" && (await bodyField.inputValue()).startsWith("Im *Sommer* 1998"));
// Abbrechen mit ungespeichertem Text fragt nach
await titleField.fill("Verworfen");
await act("story-cancel").click();
await titleField.waitFor({ state: "detached" });
check("Abbrechen mit ungespeichertem Text fragt nach", (await asked("verwerfen")) === 1);
check("Verworfene Änderung ist nicht übernommen", (await main.locator("[data-story-reading] h2").innerText()) === "Der Sommer in der Werkstatt");

await main.locator("[data-action='story-edit']").click();
await titleField.fill("Der Sommer in Opas Werkstatt");
await select("hobeln");
await page.keyboard.type("sägen");
await bodyField.press("Control+s"); // übernimmt die Geschichte und speichert die Datei
await dialog.locator("[data-story-reading]").waitFor();
check("Bearbeiten ändert Titel und Text", (await dialog.locator("h2").innerText()) === "Der Sommer in Opas Werkstatt" && (await dialog.locator("[data-story-reading] li").first().innerText()) === "sägen");
await act("story-close").click();
check("Ansicht zeigt die geänderte Geschichte", (await main.locator("[data-story]").innerText()).includes("Der Sommer in Opas Werkstatt") && (await main.locator("[data-story-reading] li").first().innerText()) === "sägen");
await page.waitForFunction(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length >= 2);
saved = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
jonas = record(saved, JONAS);
check("Strg+S im Schreibfeld: geänderte Geschichte steht in der Datei", jonas.includes("\n1 NOTE Geschichte: Der Sommer in Opas Werkstatt") && jonas.includes("\n2 CONT - sägen") && !jonas.includes("- hobeln") && (jonas.match(/\n1 NOTE /g) ?? []).length === 2);

// --- Löschen und Rückgängig ---
await main.locator("[data-story-owner]").click();
await panel.locator("[data-story]").click();
await act("story-delete").click();
await dialog.waitFor({ state: "detached" });
check("Löschen fragt nach und entfernt die Geschichte", (await asked("wirklich löschen")) === 1 && (await panel.locator("[data-story]").count()) === 0 && (await main.locator("[data-story]").count()) === 0);
check("Ansicht ist wieder leer", (await main.locator(".empty").count()) === 1);
await blur();
await page.keyboard.press("Control+z");
check("Rückgängig stellt die Geschichte wieder her", (await panel.locator("[data-story]").count()) === 1 && (await main.locator("[data-story]").innerText()).includes("Der Sommer in Opas Werkstatt"));

// --- Familiengeschichte ---
await panel.locator("[data-action='story-new']").click();
await page.locator("[data-field='story-owner']").selectOption(FAMILY);
await titleField.fill("Wie wir uns kennenlernten");
await bodyField.fill("Am Tag der Kirmes regnete es in Strömen.");
await act("story-save").click();
await dialog.locator("[data-story-reading]").waitFor();
check("Familiengeschichte: Lesemodus nennt beide Partner", (await dialog.locator("[data-story-owner]").allInnerTexts()).join(" + ") === "Jonas Wegener + Sarah Hofmann");
// aus dem Lesen heraus bearbeiten: „Abbrechen“ führt zurück zum Lesen
await act("story-edit").click();
await titleField.waitFor();
check("Bearbeiten aus dem Lesemodus: Text vorbelegt, Fokus im Textfeld", (await bodyField.inputValue()) === "Am Tag der Kirmes regnete es in Strömen." && (await bodyField.evaluate((el) => el === document.activeElement)));
await act("story-cancel").click();
await dialog.locator("[data-story-reading]").waitFor();
check("Abbrechen ohne Änderung: zurück im Lesemodus, keine Rückfrage", (await titleField.count()) === 0 && (await asked("verwerfen")) === 1);
await act("story-close").click();
const familyRow = panel.locator("[data-story='Wie wir uns kennenlernten']");
check("Seitenpanel: Familiengeschichte mit Zusatz „Familie“", (await panel.locator("[data-story]").count()) === 2 && /Familie/.test(await familyRow.innerText()), await familyRow.innerText().catch(() => ""));
await blur();
saved = await saveFile();
check("Familiengeschichte steht am FAM-Datensatz", /\r?\n1 NOTE Geschichte: Wie wir uns kennenlernten\r?\n2 CONT ?\r?\n2 CONT Am Tag der Kirmes regnete es in Strömen\.(\r?\n|$)/.test(record(saved, FAMILY)));
check("… und nicht an der Person", !record(saved, JONAS).includes("kennenlernten") && record(saved, JONAS).includes("Geschichte: Der Sommer in Opas Werkstatt"));

// --- Suche in der Ansicht ---
const filter = main.locator("input[type='search']");
check("Ansicht listet beide Geschichten", (await main.locator("[data-story]").count()) === 2);
await filter.fill("kirmes");
check("Suche im Text", (await main.locator("[data-story]").count()) === 1 && (await main.locator("[data-story-reading] h2").innerText()) === "Wie wir uns kennenlernten");
await filter.fill("sarah");
check("Suche im Besitzer", (await main.locator("[data-story]").count()) === 1 && (await main.locator("[data-story]").getAttribute("data-story")) === "Wie wir uns kennenlernten");
await filter.fill("opas werkstatt");
check("Suche im Titel", (await main.locator("[data-story]").count()) === 1 && (await main.locator("[data-story-reading] h2").innerText()) === "Der Sommer in Opas Werkstatt");
await filter.fill("xyz");
check("Suche ohne Treffer: Hinweis mit „Suche leeren“", (await main.locator("[data-story]").count()) === 0 && (await main.locator(".empty").count()) === 1);
await shot("geschichten-keine-treffer");
await main.locator(".empty button").click();
check("Suche geleert", (await filter.inputValue()) === "" && (await main.locator("[data-story]").count()) === 2);
await shot("geschichten-ansicht-zwei");
await a11y("Ansicht und Seitenpanel mit Geschichten");

// --- Befehlspalette ---
await blur();
await page.keyboard.press("Control+k");
await page.keyboard.type("Geschichte schreiben");
await page.keyboard.press("Enter");
await titleField.waitFor();
await page.waitForTimeout(100);
check("Befehl „Geschichte schreiben …“ öffnet den Dialog, Fokus im Titel", await titleField.evaluate((el) => el === document.activeElement));
await page.keyboard.press("Escape");
await titleField.waitFor({ state: "detached" });
check("Escape schließt den leeren Entwurf ohne Rückfrage", (await asked("verwerfen")) === 1);

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
