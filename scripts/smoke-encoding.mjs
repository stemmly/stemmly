// Smoke-Test: Öffnen einer ANSEL- bzw. ANSI-Datei und einer UTF-8-Datei mit
// zerteilten Umlauten (MyHeritage) in der Desktop-App
// (nachgebildete Tauri-IPC): Umlaute korrekt, Hinweis im Importbericht,
// erstes Speichern als neue UTF-8-Datei, Original bleibt unverändert.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const SHOTS = process.env.SHOTS;

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });

for (const [file, label] of [
  ["ansel.ged", "ANSEL"],
  ["ansi.ged", "ANSI (Windows-1252)"],
  ["utf8-zerteilt.ged", null],
]) {
  const gedPath = `/fake/ordner/${file}`;
  const original = [...readFileSync(new URL(`../testdata/${file}`, import.meta.url))];
  const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(installFakeTauri, { gedPath, gedBytes: original, startupPath: gedPath });

  await page.goto(BASE);
  await page.locator(".filename").waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Personen", exact: true }).click();
  check(`${file}: Name mit Umlauten`, (await page.locator("tr", { hasText: "Jürgen" }).filter({ hasText: "Müller" }).count()) === 1);
  const banner = page.locator(".banner.report");
  const bannerText = (await banner.count()) ? await banner.innerText() : "";
  const hint = label ? `Zeichenkodierung ${label} wurde nach UTF-8 umgewandelt` : "Beschädigte Umlaute und Sonderzeichen wurden so weit wie möglich repariert";
  check(`${file}: Hinweis auf Umwandlung`, bannerText.includes(hint), bannerText);
  check(`${file}: als geändert markiert`, (await page.locator(".dirty").count()) === 1);
  if (file === "ansel.ged") await (SHOTS && page.screenshot({ path: `${SHOTS}/kodierung-ansel.png` }));

  // Speichern: Rückfrage „als neue Datei?“ → Ja (Fake beantwortet mit dem ersten Knopf),
  // Speichern-Dialog liefert den neuen Pfad
  const newPath = gedPath.replace(".ged", label ? "-utf8.ged" : "-stemmly.ged");
  await page.evaluate((p) => window.__fake.dialogQueue.push(p), newPath);
  await page.keyboard.press("Control+s");
  await page.waitForFunction((p) => window.__fake.fs.has(p), newPath, { timeout: 5000 });
  const saved = await page.evaluate((p) => window.__fake.fs.get(p), newPath);
  const orig = await page.evaluate((p) => [...window.__fake.fs.get(p)], gedPath);
  check(`${file}: neue Datei in UTF-8 mit CHAR UTF-8`, saved.includes("1 CHAR UTF-8") && saved.includes("Jürgen /Müller/"));
  check(`${file}: ß und Akzente erhalten`, saved.includes("Straße") && saved.includes("Görlitz"));
  if (!label) check(`${file}: zerteilte Zeichen zusammengesetzt`, saved.includes("Tor, Bä\r\n2 CONC ckermeister, zahlte 5 €\r\n") && !saved.includes("\ufffd"));
  check(`${file}: Original unverändert`, orig.length === original.length && orig.every((b, i) => b === original[i]));
  check(`${file}: Dateiname gewechselt`, (await page.locator(".filename").innerText()).includes(newPath.split("/").pop()));
  check(`${file}: nicht mehr geändert`, (await page.locator(".dirty").count()) === 0);

  // Zweites Speichern schreibt in die neue Datei, ohne erneut zu fragen
  await page.evaluate(() => (window.__fake.calls.length = 0));
  await page.getByRole("button", { name: "Personen", exact: true }).click();
  await page.keyboard.press("Control+s");
  await page.waitForTimeout(300);
  const saveCalls = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").map((c) => c.args.path));
  check(`${file}: weiteres Speichern ohne Rückfrage in neue Datei`, saveCalls.every((p) => p === newPath), JSON.stringify(saveCalls));
  check(`${file}: keine Konsolenfehler`, errors.length === 0, errors.join(" | "));
  await page.close();
}

await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
