// Barrierefreiheit: geht alle Ansichten, Reiter und Dialoge durch und meldet
// Knöpfe ohne Namen, Eingabefelder ohne Beschriftung und Elemente, die sich
// nur mit der Maus bedienen lassen. (Kontrast: src/lib/design-tokens.test.ts,
// Tastaturführung der Dialoge: smoke-shell.mjs.)
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const BASE = process.env.BASE_URL ?? "http://localhost:1420";
let failures = 0;
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, { gedPath: "/fake/o/musterfamilie.ged", gedText: readFileSync(GED, "utf8"), startupPath: "/fake/o/musterfamilie.ged" });
const scan = async (where) => {
  await page.waitForTimeout(400);
  const found = await findA11yProblems(page);
  if (found.length) failures++;
  console.log(`${found.length ? "✗" : "✓"} ${where}${found.length ? "\n   " + found.slice(0, 8).join("\n   ") : ""}`);
};
await page.goto(BASE);
await page.locator(".filename").waitFor();
for (const v of ["tree", "list", "pedigree", "fan", "relation", "map", "stories", "family", "sources", "research", "stats", "timeline"]) { await gotoView(page, v); await scan("Ansicht " + v); }
await gotoView(page, "list");
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
await scan("Detailpanel");
await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
await scan("Bearbeiten (alles aufgeklappt)");
for (const a of ["export", "reports", "settings", "about", "exchange-send"]) {
  await page.goto(BASE);
  await page.locator(".filename").waitFor();
  // „Funde senden“ liegt im Bereich „Familie“
  if (a === "exchange-send") await gotoView(page, "family");
  await action(page, a).click();
  await scan("Dialog " + a);
}
await page.goto(BASE); await page.locator(".filename").waitFor();
await gotoView(page, "research");
for (const t of ["Lücken", "Datenfehler", "Duplikate", "Änderungen", "Aufgaben"]) { await page.getByRole("tab", { name: new RegExp(t) }).click(); await scan("Prüfen " + t); }
await gotoView(page, "map"); await page.getByRole("tab", { name: "Orte bereinigen" }).click(); await scan("Orte bereinigen");
await gotoView(page, "sources"); await page.locator(".sources li button, .sources li").first().click().catch(() => {}); await scan("Quelle offen");
await action(page, "home").click(); await scan("Start");
await action(page, "new-tree").click(); await scan("Assistent");
await browser.close();
if (failures > 0) {
  console.log(`\n${failures} Ansicht(en) mit Befunden.`);
  process.exit(1);
}
console.log("\nAlle Prüfungen bestanden.");
