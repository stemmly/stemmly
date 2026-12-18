// Smoke-Test „Geburtstags- und Gedenkkalender“ (PLAN-ERWEITERUNGEN 13,
// Desktop-Frontend mit nachgebildeter Tauri-IPC): Aufruf aus „Berichte“ und
// der Statistik, Lebende nur auf ausdrücklichen Wunsch, Auswahl „Verwandte
// von …“, Kalenderdatei (.ics) und PDF mit zwölf Monatsseiten.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> für Bildschirmfotos, PDF_OUT=<ordner> speichert das PDF.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const SHOTS = process.env.SHOTS;
const PDF_OUT = process.env.PDF_OUT;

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

const dialog = page.getByRole("dialog", { name: "Geburtstags- und Gedenkkalender" });
const preview = dialog.locator("[data-calendar-preview]");
const count = async () => Number((/(\d+) Termin/.exec(await preview.innerText()) ?? [])[1] ?? -1);

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Aufruf aus „Berichte“ ---
await action(page, "reports").click();
await page.getByRole("dialog").locator("[data-action='calendar']").click();
await dialog.waitFor();
const memorial = await count();
check("Vorschau: Gedenktage ohne Lebende", memorial > 0 && !/Geburtstag /.test(await preview.innerText()), await preview.innerText());
check("Ohne Häkchen kein Hinweis „Nur für die Familie“", (await dialog.getByText(/Nur für die Familie/).count()) === 0);

await dialog.getByLabel("Geburts- und Hochzeitstage lebender Personen").check();
const withLiving = await count();
check("Mit Lebenden mehr Termine", withLiving > memorial, `${memorial} → ${withLiving}`);
check("Hinweis „Nur für die Familie“", (await dialog.getByText(/Nur für die Familie/).count()) === 1);
check("Vorschau nennt Termine von Lebenden", /davon \d+ von Lebenden/.test(await preview.innerText()));

await dialog.getByLabel("Todestage").uncheck();
check("Todestage abwählbar", (await count()) < withLiving && !/†/.test(await preview.innerText()));
await dialog.getByLabel("Todestage").check();

const a11y = await findA11yProblems(page);
check("Barrierefreiheit: Dialog", a11y.length === 0, a11y.slice(0, 5).join(" | "));
await shot("kalender-dialog");

// --- Kalenderdatei ---
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/kalender.ics"));
await dialog.getByRole("button", { name: "Kalenderdatei (.ics)…" }).click();
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "write_text_file"), null, { timeout: 30000 });
const ics = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "write_text_file").at(-1).args.text);
check("ICS: Rahmen mit CRLF", ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
check("ICS: alle Termine, jährlich", (ics.match(/BEGIN:VEVENT/g) ?? []).length === withLiving && (ics.match(/RRULE:FREQ=YEARLY/g) ?? []).length === withLiving);
check("ICS: Geburtstag Jonas Wegener", /SUMMARY:Geburtstag Jonas Wegener \(1984\)/.test(ics));
check("Meldung nach dem Speichern", /Kalenderdatei mit \d+ Terminen gespeichert/.test(await page.locator("body").innerText()));

// --- Aus der Statistik, Verwandte von …, PDF ---
await gotoView(page, "stats");
await page.getByRole("tab", { name: "Jahrestage" }).click();
await page.locator("[data-action='calendar']").first().click();
await dialog.waitFor();
const all = await count();
await dialog.getByLabel("Verwandte von").check();
check("Verwandte von …: weniger Termine", (await count()) < all && (await count()) > 0, `${all} → ${await count()}`);

const before = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length);
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/kalender.pdf"));
await dialog.getByRole("button", { name: "PDF speichern…" }).click();
await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length > n, before, { timeout: 60000 });
const b64 = await page.evaluate(() => {
  const a = window.__fake.calls.filter((c) => c.cmd === "write_binary_file").at(-1).args;
  const u8 = a instanceof Uint8Array ? a : new Uint8Array(a);
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
});
const bytes = Buffer.from(b64, "base64");
if (PDF_OUT) writeFileSync(`${PDF_OUT}/kalender.pdf`, bytes);
const pdf = bytes.toString("latin1");
check("PDF: zwölf Seiten", pdf.startsWith("%PDF") && (pdf.match(/\/Type \/Page\b/g) ?? []).length === 12);
check("PDF: A4 quer", /\/MediaBox \[0 0 841\.8\d* 595\.2\d*\]/.test(pdf));
check("PDF: Schrift eingebettet", /NotoSerif/.test(pdf));
check("Dialog zu, Meldung", (await dialog.count()) === 0 && /Kalender gespeichert/.test(await page.locator("body").innerText()));

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
