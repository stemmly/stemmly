// Smoke-Test „Mit KI recherchieren“ (Plan 6A, Desktop-Frontend mit
// nachgebildeter Tauri-IPC): Einschalten in den Einstellungen, Auszug ohne
// Lebende, Aufgaben, Kopieren, Antwort einfügen, Fehlerfälle, Vorschau als
// „Vorschläge der KI“, Übernahme mit Quelle „KI-Vorschlag (ungeprüft)“.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { action } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const KARL = "@I500004@";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const context = await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
const page = await context.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: readFileSync(GED, "utf8"), startupPath: GED_PATH });
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));

const detail = page.locator("aside");
const dialog = page.getByRole("dialog").filter({ has: page.locator("[data-action='ai-review'], .tasks, .empty") });
async function openPerson(name) {
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Suchen" }).getByRole("combobox").fill(name);
  await page.getByRole("option", { name: new RegExp(name) }).first().waitFor();
  await page.keyboard.press("Enter");
  await detail.locator("h2").waitFor();
}
async function moreActions() {
  await detail.locator(".head-actions .menu > button").click();
  return page.getByRole("menuitem").allInnerTexts();
}
async function saveFile() {
  const before = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length);
  await page.keyboard.press("Control+s");
  await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length > n, before);
  return page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").at(-1).args.text);
}

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Aus bis eingeschaltet ---
await openPerson("Karl Wegener");
check("Ohne Einschalten kein „Mit KI recherchieren“", !(await moreActions()).some((t) => t.includes("KI")));
await page.keyboard.press("Escape");
await action(page, "settings").click();
await page.locator("[data-setting='ai-enabled']").check();
await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).first().click();
check("Einstellungen: KI-Unterstützung eingeschaltet", true);

// --- Dialog: Auszug, Aufgaben, Kopieren ---
await moreActions();
await page.getByRole("menuitem", { name: "Mit KI recherchieren…" }).click();
await dialog.locator("textarea.prompt").waitFor();
const prompt = await dialog.locator("textarea.prompt").inputValue();
check("Auszug zur Person mit Aufgabe und Antwortformat", prompt.includes("# Auszug: Karl Wegener") && prompt.includes("Erstelle einen Rechercheplan") && prompt.includes('"person":"@I500004@"'));
check("Lebende nur anonymisiert", prompt.includes("Lebende Person") && !prompt.includes("Jonas"));
await dialog.getByLabel(/Dokument transkribieren/).check();
check("Aufgabe „Dokument transkribieren“ mit Hinweis auf das Bild", (await dialog.locator("textarea.prompt").inputValue()).includes("Transkribiere") && (await dialog.innerText()).includes("Foto der Urkunde"));
await dialog.locator("[data-action='ai-copy']").click();
const clip = await page.evaluate(() => navigator.clipboard.readText());
check("Text landet in der Zwischenablage", clip.includes("Transkribiere") && clip.includes("# Auszug: Karl Wegener"));
check("Knopf meldet „Kopiert“", (await dialog.locator("[data-action='ai-copy']").innerText()).includes("Kopiert"));
const found = await findA11yProblems(page);
check("Barrierefreiheit: KI-Dialog", found.length === 0, found.slice(0, 5).join(" | "));
await shot("ki-dialog");

// --- Fehlerfälle ---
const answerField = dialog.locator("[data-field='ai-answer']");
await answerField.fill("Leider kann ich das Bild nicht lesen.");
await dialog.locator("[data-action='ai-review']").click();
check("Antwort ohne Block: verständlicher Hinweis", (await dialog.getByRole("alert").innerText()).includes("kein Block mit Vorschlägen"));
await answerField.fill('```json\n{"stemmly": 1, "person": "@I500001@", "proposals": [{"type": "task", "text": "x"}]}\n```');
await dialog.locator("[data-action='ai-review']").click();
check("Vorschläge zu anderer Person werden abgelehnt", (await dialog.getByRole("alert").innerText()).includes("anderen Person"));

// --- Gültige Antwort → Vorschau → Übernahme ---
const reply = `Ich habe den Eintrag gelesen:

> Den 2ten April 1939 wurde confirmirt Karl Wegener, Sohn des Heinrich Wegener zu Lich.

\`\`\`json
${JSON.stringify(
  {
    stemmly: 1,
    person: KARL,
    proposals: [
      { type: "event", tag: "CONF", date: "2 APR 1939", place: "Lich, Gießen, Hessen, Deutschland", source: { title: "Ev. Kirchenbuch Lich, Konfirmationen", page: "1939, Nr. 7", text: "Den 2ten April 1939 wurde confirmirt Karl Wegener" } },
      { type: "task", text: "Konfirmandenbuch Lich 1939 im Original ansehen" },
    ],
  },
  null,
  2,
)}
\`\`\``;
await answerField.fill(reply);
await dialog.locator("[data-action='ai-review']").click();
const review = page.locator("[data-review]");
await review.waitFor();
check("Vorschau öffnet sich als „Vorschläge der KI“", (await review.locator("h1").innerText()) === "Vorschläge der KI");
check("Hinweis auf die Quelle „KI-Vorschlag (ungeprüft)“", (await review.innerText()).includes("KI-Vorschlag (ungeprüft)"));
check("Vorschläge einzeln aufgeführt", (await review.locator("[data-item]").count()) >= 2);
await shot("ki-vorschau");
await action(page, "exchange-apply").click();
await review.waitFor({ state: "detached" });
const saved = await saveFile();
const start = saved.search(/^0 @I500004@ INDI/m);
const karl = saved.slice(start, saved.indexOf("\n0 ", start + 1));
check("Konfirmation übernommen", /1 CONF\r?\n2 DATE 2 APR 1939/.test(karl), karl.split(/\r?\n/).filter((l) => /CONF|DATE 2 APR/.test(l)).join(" | "));
const srcAi = saved.match(/^0 (@S\d+@) SOUR\r?\n1 TITL KI-Vorschlag \(ungeprüft\)/m);
check("Quelle „KI-Vorschlag (ungeprüft)“ angelegt und zitiert", !!srcAi && karl.includes(`SOUR ${srcAi[1]}`));
check("Quelle der KI (Kirchenbuch) mit Transkription", /1 TITL Ev\. Kirchenbuch Lich, Konfirmationen/.test(saved) && karl.includes("TEXT Den 2ten April 1939"));
check("Aufgabe übernommen", karl.includes("Aufgabe: Konfirmandenbuch Lich 1939 im Original ansehen"));

// --- Lebende Person ---
await openPerson("Jonas Wegener");
await moreActions();
await page.getByRole("menuitem", { name: "Mit KI recherchieren…" }).click();
check("Lebende Person: kein Auszug, Hinweis zum Schutz", (await page.getByRole("dialog").innerText()).includes("lebt vermutlich noch") && (await page.locator("textarea.prompt").count()) === 0);
await page.keyboard.press("Escape");

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
