// Online-Demo der Homepage: die Web-App ohne Server und ohne Anmeldung, mit
// der Beispiel-Familie, ausgeliefert unter /demo/. Geprüft wird vor allem,
// dass alles im Browser bleibt: keine Anfrage an eine API oder fremde Adresse.
//
// Voraussetzung: `npm run build:demo` (Ordner dist-demo).
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { serveStatic } from "./lib/static-server.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";
import { gotoView } from "./lib/ui.mjs";

const DIST = new URL("../dist-demo/", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
if (!existsSync(`${DIST}index.html`)) {
  console.error("dist-demo fehlt. Erst bauen: npm run build:demo");
  process.exit(1);
}

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

// Die Demo liegt auf der Homepage unter /demo/; alles andere gibt es hier nicht.
const server = await serveStatic([{ prefix: "/demo/", dir: DIST }]);
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });

async function open(locale, query = "") {
  const context = await browser.newContext({ locale, viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const log = { errors: [], failed: [], foreign: [], api: [] };
  page.on("console", (m) => m.type() === "error" && log.errors.push(m.text()));
  page.on("pageerror", (e) => log.errors.push(String(e)));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (!["blob:", "data:"].includes(url.protocol) && url.origin !== server.url) log.foreign.push(r.url());
    if (url.pathname.includes("/api/")) log.api.push(url.pathname);
  });
  page.on("response", (r) => r.status() >= 400 && log.failed.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.goto(`${server.url}/demo/${query}`);
  await page.locator(".filename").waitFor({ timeout: 20000 });
  return { page, log };
}

// --- Deutsch ---
{
  const { page, log } = await open("de-DE");
  const name = await page.locator(".filename").innerText();
  check("Beispiel-Familie ohne Anmeldung geladen", /musterfamilie\.ged · 264 Personen/.test(name), name);
  check("Keine Anmeldeseite, keine Baum-Übersicht", (await page.getByRole("button", { name: "Anmelden" }).count()) === 0);
  const banner = page.locator("[data-demo-banner]");
  check("Hinweis: erfundene Familie, Änderungen gehen verloren", /erfundenen Familie/.test(await banner.innerText()) && /gehen beim Schließen verloren/.test(await banner.innerText()));
  check("Hinweis führt zum Download", (await banner.locator("[data-action='demo-download']").getAttribute("href")) === "../download/");
  check("„Webseite“ führt zur Homepage", (await page.locator("[data-action='home']").getAttribute("href")) === "../");
  check("Seite ist für Suchmaschinen gesperrt", (await page.locator("meta[name='robots']").getAttribute("content")) === "noindex");
  check("Titel nennt die Demo", (await page.title()) === "Stemmly – Online-Demo");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/demo-start.png` });

  // Alle Ansichten
  for (const view of ["tree", "pedigree", "fan", "list", "map", "stories", "family", "research", "sources", "relation", "stats"]) {
    await gotoView(page, view);
    await page.waitForTimeout(250);
  }
  check("Alle Ansichten öffnen ohne Fehler", log.errors.length === 0, log.errors.slice(0, 3).join(" | "));

  // Karte: Ländergrenzen und Städte zur Orientierung, auch im Hauptgebiet
  await gotoView(page, "map");
  await page.waitForFunction(() => document.querySelectorAll(".map path.country").length > 100 && document.querySelectorAll(".map .towns text").length >= 5, null, { timeout: 20000 });
  const towns = await page.locator(".map .towns text").allTextContents();
  check("Karte mit Ländern und Städten zur Orientierung", towns.length >= 5 && towns.length <= 30, towns.slice(0, 6).join(", "));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/demo-karte.png` });
  const a11y = await findA11yProblems(page);
  check("Bedienelemente benannt (mit Demo-Hinweis)", a11y.length === 0, a11y.slice(0, 3).join("; "));

  // Fotos der Beispiel-Familie
  await gotoView(page, "list");
  await page.locator("tr", { hasText: "Elisabeth" }).filter({ hasText: "Diehl" }).first().click();
  const photo = page.locator("aside img").first();
  await photo.waitFor({ timeout: 10000 });
  await page.waitForFunction(() => [...document.querySelectorAll("aside img")].some((i) => i.complete && i.naturalWidth > 0));
  const src = await photo.getAttribute("src");
  check("Fotos kommen aus dem Ordner der Demo", /^\.\/medien\/musterfamilie\/.+\.png$/.test(src ?? ""), src ?? "");

  // Bearbeiten und „Speichern“ (= Datei herunterladen)
  await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
  const given = page.locator("aside input").first();
  const before = await given.inputValue();
  await given.fill(`${before} Marie`);
  await given.press("Tab");
  await page.locator(".dirty").waitFor();
  check("Bearbeiten funktioniert", true);
  // Eigene Fotos: verständliche Absage statt Fehler
  let dialogText = "";
  page.once("dialog", (d) => {
    dialogText = d.message();
    void d.accept();
  });
  await page.locator("aside").getByRole("button", { name: "Foto oder Dokument hinzufügen…" }).click();
  await page.waitForFunction(() => true);
  check("Eigene Fotos: klare Auskunft", /In der Online-Demo lassen sich keine eigenen Fotos/.test(dialogText), dialogText);
  const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  check("Speichern lädt die GEDCOM-Datei herunter", download.suggestedFilename() === "musterfamilie.ged", download.suggestedFilename());
  const saved = await (await import("node:fs/promises")).readFile(await download.path(), "utf8");
  check("… mit der Änderung", saved.includes(`${before} Marie`) && saved.startsWith("0 HEAD"));

  // Befehlspalette
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  const commands = await page.getByRole("dialog").innerText();
  check("Befehlspalette ohne „Zur Übersicht der Bäume“", !/Übersicht der Bäume|Datei schließen/.test(commands));
  await page.keyboard.press("Escape");

  // Austausch: Paket erstellen (Download statt Server)
  await gotoView(page, "family");
  check("Bereich „Familie“ ist da", (await page.locator("[data-action='exchange-send']").count()) > 0);

  // Hinweis ausblenden
  await banner.getByRole("button", { name: "Hinweis ausblenden" }).click();
  check("Hinweis lässt sich ausblenden", (await banner.count()) === 0);

  check("Keine Anfrage an eine API", log.api.length === 0, log.api.slice(0, 3).join(", "));
  check("Keine Anfrage an fremde Adressen", log.foreign.length === 0, log.foreign.slice(0, 3).join(", "));
  check("Keine fehlenden Dateien (404)", log.failed.length === 0, log.failed.slice(0, 5).join(", "));
  check("Keine Konsolenfehler", log.errors.length === 0, log.errors.slice(0, 3).join(" | "));
  await page.context().close();
}

// --- Englisch über die Adresse (Link von der englischen Homepage) ---
{
  const { page, log } = await open("de-DE", "?lang=en");
  const banner = await page.locator("[data-demo-banner]").innerText();
  check("?lang=en schaltet auf Englisch", /Online demo with an invented family/.test(banner), banner.replace(/\n/g, " | "));
  check("… Links zeigen auf die englische Homepage", (await page.locator("[data-action='home']").getAttribute("href")) === "../en/" && (await page.locator("[data-action='demo-download']").getAttribute("href")) === "../en/download/");
  check("Englisch: 264 people", /264 people/.test(await page.locator(".filename").innerText()), await page.locator(".filename").innerText());
  check("Englisch: keine Fehler", log.errors.length === 0 && log.api.length === 0 && log.foreign.length === 0, [...log.errors, ...log.api, ...log.foreign].slice(0, 3).join(" | "));
  await page.context().close();
}

// --- Browser auf Englisch, ohne Parameter ---
{
  const { page } = await open("en-US");
  check("Sprache des Browsers gilt", /Online demo/.test(await page.locator("[data-demo-banner]").innerText()));
  await page.context().close();
}

const served = server.requests.filter((p) => !p.startsWith("/demo/"));
check("Alle Dateien liegen unter /demo/", served.length === 0, served.slice(0, 5).join(", "));
await browser.close();
await server.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
