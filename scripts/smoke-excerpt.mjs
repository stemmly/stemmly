// Smoke-Test „Ausschnitt weitergeben“ (PLAN-ERWEITERUNGEN 17, Desktop-Frontend
// mit nachgebildeter Tauri-IPC): Aufruf aus dem Personenpanel und dem Bereich
// „Familie“, Linie mit Ehepartnern, Vorschau mit Fotos, ZIP mit GEDCOM 5.5.1
// und Ordner „medien“, reine .ged-Datei ohne Fotos, Hinweis „nur für die
// Familie“, Barrierefreiheit.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> für Bildschirmfotos, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const SHOTS = process.env.SHOTS;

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

const dialog = page.getByRole("dialog", { name: "Ausschnitt weitergeben" });
const preview = dialog.locator("[data-excerpt-preview]");

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Aufruf aus dem Personenpanel ---
await gotoView(page, "Personen");
await page.locator("tr", { hasText: "Karl Wegener" }).filter({ hasText: "1925" }).first().click();
await page.locator("aside .head-actions .menu > button").click();
await page.getByRole("menuitem", { name: "Ausschnitt weitergeben…" }).click();
await dialog.waitFor();
check("Ausgangsperson vorbelegt", /Karl Wegener/.test(await dialog.locator("[data-excerpt-root]").innerText()));

// Linie: nur Nachkommen, mit Ehepartnern (vorgewählt)
await dialog.getByLabel("Vorfahren", { exact: true }).uncheck();
await dialog.getByLabel("Nachkommen (eine ganze Linie)", { exact: true }).check();
check("Vorschau: Linie mit Ehepartnern", /27 Personen, 10 Familien/.test(await preview.innerText()), await preview.innerText());
await dialog.getByLabel("mit Ehepartnern").uncheck();
check("Ohne Ehepartner weniger Personen", /17 Personen/.test(await preview.innerText()), await preview.innerText());
await dialog.getByLabel("mit Ehepartnern").check();
await preview.getByText(/Fotos?, zusammen etwa/).waitFor({ timeout: 10000 });
check("Fotos geprüft, keine fehlen", !/fehlen/.test(await preview.innerText()), await preview.innerText());

// Lebende vollständig → Hinweis „nur für die Familie“
await dialog.getByLabel("Unverändert lassen").check();
check("Hinweis „Nur für die Familie“", (await dialog.getByText(/Nur für die Familie/).count()) === 1);
const a11y = await findA11yProblems(page);
check("Barrierefreiheit: Dialog", a11y.length === 0, a11y.slice(0, 5).join(" | "));
await shot("ausschnitt-dialog");

// --- Speichern als ZIP ---
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/Ausschnitt Karl Wegener.zip"));
await dialog.getByRole("button", { name: "Speichern…" }).click();
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "write_binary_file"), null, { timeout: 30000 });
const b64 = await page.evaluate(() => {
  const a = window.__fake.calls.filter((c) => c.cmd === "write_binary_file").at(-1).args;
  const u8 = a instanceof Uint8Array ? a : new Uint8Array(a);
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
});
const files = unzipSync(new Uint8Array(Buffer.from(b64, "base64")));
const names = Object.keys(files);
const gedName = "Ausschnitt Karl Wegener.ged";
check("ZIP: GEDCOM-Datei zuerst", names[0] === gedName, names.join(", "));
check("ZIP: Fotos im Ordner medien", names.includes("medien/wegener-karl-1925.png") && names.slice(1).every((n) => n.startsWith("medien/")), names.join(", "));
const ged = new TextDecoder().decode(files[gedName]);
check("GEDCOM 5.5.1", /2 VERS 5\.5\.1/.test(ged));
check("27 Personen in der Datei", (ged.match(/^0 @[^@]+@ INDI/gm) ?? []).length === 27);
check("Fotoverweise relativ auf medien/", /FILE medien\/wegener-karl-1925\.png/.test(ged) && !/medien\/musterfamilie\//.test(ged));
check("Lebende unverändert (Jonas mit Namen)", /1 NAME Jonas \/Wegener\//.test(ged));
check("Heinrich Wegener (Vater) nicht dabei", !/1 NAME Heinrich \/Wegener\//.test(ged));
await dialog.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
const bodyText = await page.locator("body").innerText();
check("Dialog zu, Meldung", (await dialog.count()) === 0 && /Ausschnitt gespeichert: 27 Personen, 8 Fotos/.test(bodyText), `${await dialog.count()} | ${bodyText.match(/Ausschnitt[^\n]*/g)}`);

// --- Aufruf aus „Familie“, nur .ged ohne Fotos ---
await gotoView(page, "family");
await page.locator("[data-action='excerpt']").click();
await dialog.waitFor();
await dialog.getByLabel("Gespeicherter Filter").check();
check("Ohne Filter: Hinweis, Speichern gesperrt", (await dialog.getByText("Noch kein Filter gespeichert.").count()) === 1 && (await dialog.getByRole("button", { name: "Speichern…" }).isDisabled()));
await dialog.getByLabel("Rund um eine Person").check();
await dialog.getByRole("radio", { name: /Nur GEDCOM-Datei/ }).check();
await dialog.getByLabel("Nachkommen (eine ganze Linie)", { exact: true }).check();
check("Vorschau: Fotos gehen nicht mit", /Fotos werden nicht mitgeschickt/.test(await preview.innerText()));
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/ausschnitt.ged"));
await dialog.getByRole("button", { name: "Speichern…" }).click();
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "write_text_file"), null, { timeout: 30000 });
const text = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "write_text_file").at(-1).args.text);
check(".ged ohne Fotoverweise", /^\uFEFF?0 HEAD/.test(text) && !/^\d+ FILE medien/m.test(text), text.slice(0, 80) + " … " + (text.match(/^.*FILE.*$/m) ?? [""])[0]);
check("Lebende anonymisiert (Vorgabe)", /Lebende Person/.test(text), (text.match(/^1 NAME .*$/gm) ?? []).slice(0, 4).join(" | "));

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
