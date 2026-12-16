// Smoke-Test „Familienchronik als Buch“ (Desktop-Frontend mit nachgebildeter
// Tauri-IPC): Aufruf über Berichte und Befehlspalette, Ausgangsperson,
// Vorschau, Lebende anonymisieren/weglassen, PDF in A4 und A5 mit
// eingebetteter Schrift, Bildern und Inhaltsverzeichnis.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: PDF_OUT=<ordner> speichert die erzeugten PDFs, CHROMIUM_PATH=… eigener Browser.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { action } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const PDF_OUT = process.env.PDF_OUT;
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

const dialog = page.getByRole("dialog", { name: "Familienchronik als Buch" });
const preview = dialog.locator("section.preview");

/** Erzeugt das Buch und liefert das PDF als Latin-1-Text. */
async function createPdf(name) {
  const writes = () => page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length);
  const n0 = await writes();
  await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/chronik.pdf"));
  await dialog.locator("[data-action='chronicle-create']").click();
  await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length > n, n0, { timeout: 60000 });
  const b64 = await page.evaluate(() => {
    const a = window.__fake.calls.filter((c) => c.cmd === "write_binary_file").at(-1).args;
    const u8 = a instanceof Uint8Array ? a : new Uint8Array(a);
    let s = "";
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return btoa(s);
  });
  const bytes = Buffer.from(b64, "base64");
  if (PDF_OUT) writeFileSync(`${PDF_OUT}/${name}.pdf`, bytes);
  return bytes.toString("latin1");
}
const pageCount = (pdf) => (pdf.match(/\/Type \/Page\b/g) ?? []).length;

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Aufruf über „Berichte“ ---
await action(page, "reports").click();
await page.getByRole("dialog").locator("[data-action='chronicle']").click();
await dialog.waitFor();
check("„Berichte“ → „Familienchronik als Buch…“ öffnet den Dialog", true);
await dialog.getByRole("button", { name: "ändern…" }).click();
const picker = page.getByRole("dialog", { name: "Ausgangsperson wählen" });
await picker.locator("input[type='search']").fill("Karl Wegener");
await picker.locator("li button").first().click();
await preview.locator("h2").waitFor();
check("Vorschau: Titel nach Familienname", (await preview.locator("h2").innerText()) === "Die Vorfahren der Familie Wegener");
const stats = await preview.locator(".stats").innerText();
check("Vorschau: Personen, Kapitel, Fotos, Quellen", /Personen in 5 Kapiteln · \d+ Fotos · \d+ Quellen/.test(stats), stats);
const sections = await preview.locator(".toc .sec").allInnerTexts();
check("Vorschau: Ahnentafel, Generationen, Zeitleiste, Quellen, Register", sections[0] === "Ahnentafel" && sections.includes("Namensregister") && sections.includes("Ortsregister") && sections.some((s) => s.startsWith("Zeitleiste")), sections.join(" | "));
const found = await findA11yProblems(page);
check("Barrierefreiheit: Chronik-Dialog", found.length === 0, found.slice(0, 5).join(" | "));

// --- PDF A4 ---
const a4 = await createPdf("chronik-a4");
check("PDF A4 erzeugt", a4.startsWith("%PDF"));
check("Schrift eingebettet (Noto Serif)", /\/FontFile2/.test(a4) && /NotoSerif/.test(a4));
check("Porträts und Fotos enthalten", /\/Subtype\s*\/Image/.test(a4));
check("Inhaltsverzeichnis mit Links", /\/Subtype\s*\/Link/.test(a4));
const pagesA4 = pageCount(a4);
check("Mehrseitiges Buch, bei Bindung gerade Seitenzahl nicht erzwungen, aber > 10 Seiten", pagesA4 > 10, `${pagesA4} Seiten`);
check("Dialog schließt nach dem Speichern", (await dialog.count()) === 0);

// --- Befehlspalette, Nachkommen, Lebende weglassen, A5 ---
await page.keyboard.press("Control+k");
await page.getByRole("dialog", { name: "Suchen" }).getByRole("combobox").fill("Familienchronik");
await page.getByRole("option", { name: /Familienchronik als Buch/ }).first().click();
await dialog.waitFor();
await dialog.getByRole("button", { name: "ändern…" }).click();
await picker.locator("input[type='search']").fill("Karl Wegener");
await picker.locator("li button").first().click();
await dialog.getByLabel("Nachkommen").check();
await dialog.getByLabel("weglassen").check();
await dialog.getByLabel("A5").check();
await preview.locator("h2").waitFor();
check("Nachkommen: Titel", (await preview.locator("h2").innerText()) === "Die Nachkommen der Familie Wegener");
check("Hinweis auf weggelassene Lebende", /lebende Personen sind weggelassen/.test(await preview.locator(".note").innerText()));
check("Keine anonymisierten Einträge in der Vorschau", !(await preview.innerText()).includes("Lebende Person"));
const a5 = await createPdf("chronik-a5-nachkommen");
check("PDF A5 erzeugt (148 × 210 mm)", a5.startsWith("%PDF") && /\/MediaBox \[0 0 419\.5\d* 595\.2\d*\]/.test(a5));

// --- lebende Ausgangsperson und „weglassen“ ---
await page.keyboard.press("Control+k");
await page.getByRole("dialog", { name: "Suchen" }).getByRole("combobox").fill("Familienchronik");
await page.getByRole("option", { name: /Familienchronik als Buch/ }).first().click();
await dialog.waitFor();
await dialog.getByRole("button", { name: "ändern…" }).click();
await picker.locator("input[type='search']").fill("Jonas Wegener");
await picker.locator("li button").first().click();
await dialog.getByLabel("weglassen").check();
check("Lebende Ausgangsperson + weglassen: Hinweis, kein Buch", (await preview.innerText()).includes("lebt vermutlich noch") && (await dialog.locator("[data-action='chronicle-create']").isDisabled()));
await dialog.getByLabel("anonymisieren").check();
check("… mit „anonymisieren“ wieder möglich", !(await dialog.locator("[data-action='chronicle-create']").isDisabled()));

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
