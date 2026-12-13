// Austausch in der Familie in der Web-Variante (Server zum Selbst-Hosten):
// Paket als Download erstellen, Paket über das Dateifeld öffnen, übernehmen
// (Fotos gehen über den Medien-Endpunkt des Servers).
//
// Voraussetzung: Server (Port 3001) und `npx vite --port 5180` laufen.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
// @ts-expect-error – JavaScript-Hilfsmodul ohne Typen
import { action, gotoView } from "./lib/ui.mjs";
import {
  GedcomModel,
  buildExchange,
  child,
  deleteIndividual,
  draftExchange,
  ensureUids,
  nameOf,
  packExchange,
  parseGedcom,
  removeChild,
  serializeGedcom,
  unpackExchange,
  withCloseRelatives,
} from "../packages/gedcom-core/src/index";

const BASE = process.env.BASE_URL ?? "http://localhost:5180";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const PHOTO = readFileSync(new URL("../testdata/medien/musterfamilie/wegener-jonas-1984.png", import.meta.url));
const JONAS = "@I500001@";

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

// Paket der „Absenderin“: Jonas mit nahen Verwandten, mit einem Foto
const sender = new GedcomModel(parseGedcom(readFileSync(GED, "utf8")));
ensureUids(sender);
const draft = draftExchange(sender, { persons: withCloseRelatives(sender, [JONAS]), living: "keep", includeNotes: true, includeSources: true, includeMedia: true });
const { pkg } = await buildExchange(draft, { sender: { name: "Anna Wegener", id: "T1" }, app: "Stemmly", living: "keep", message: "Für euch." }, async (path) =>
  path.includes("wegener-jonas") ? PHOTO : null,
);
const packageBytes = Buffer.from(packExchange(pkg));

// Stammbaum des Empfängers: ohne Mia, Jonas ohne Beruf und Foto
const reduced = new GedcomModel(parseGedcom(readFileSync(GED, "utf8")));
deleteIndividual(reduced, [...reduced.individuals.values()].find((p) => nameOf(p).full === "Mia Wegener")!);
const j = reduced.individual(JONAS)!;
for (const tag of ["OCCU", "OBJE"]) removeChild(j, child(j, tag)!);

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
const errors: string[] = [];
// 401: Sitzungsprobe vor der Anmeldung. 404 unter /media/: Der hochgeladene Stammbaum nennt Fotos,
// die nicht auf dem Server liegen — beim Senden werden sie übersprungen.
const benign = (t: string, url: string) => /Failed to load resource.*401/.test(t) || /\/api\/auth\/me/.test(t) || (/404/.test(t) && /\/media\//.test(url));
page.on("console", (m) => m.type() === "error" && !benign(m.text(), m.location().url) && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
page.on("dialog", (d) => d.accept());

await page.goto(BASE);
await page.getByRole("button", { name: "Anmelden" }).waitFor({ timeout: 20000 });
await page.getByRole("button", { name: "Registrieren" }).click();
await page.locator('input[type="email"]').fill(`austausch+${Date.now()}@example.com`);
await page.locator('input[type="password"]').fill("supersecret123");
await page.getByRole("button", { name: "Registrieren" }).click();
await page.getByRole("heading", { name: "Meine Stammbäume" }).waitFor({ timeout: 15000 });
await page.locator('input[type="file"]').first().setInputFiles({ name: "familie.ged", mimeType: "text/plain", buffer: Buffer.from(serializeGedcom(reduced.file)) });
await page.locator(".filename", { hasText: "263 Personen" }).waitFor({ timeout: 20000 });

// Senden: Paket kommt als Download
await gotoView(page, "family");
await action(page, "exchange-send").click();
const send = page.getByRole("dialog");
await send.locator("[data-field='sender']").fill("Jonas Wegener");
await send.locator("[data-scope='all']").check();
const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), action(page, "exchange-save").click()]);
const sent = await unpackExchange(new Uint8Array(readFileSync(await download.path())));
check("Web: Paket als Download", download.suggestedFilename().endsWith(".stemmly") && sent.manifest.sender.name === "Jonas Wegener" && sent.manifest.tree.persons === 263, download.suggestedFilename());
await send.locator("[data-done]").waitFor({ timeout: 10000 });
await page.keyboard.press("Escape");

// Empfangen: Paket über das Dateifeld
await page.locator('input[type="file"][accept=".stemmly"]').setInputFiles({ name: "fund.stemmly", mimeType: "application/zip", buffer: packageBytes });
await page.locator("[data-review] [data-item]").first().waitFor({ timeout: 20000 });
const text = await page.locator("[data-review]").innerText();
check("Web: Durchsicht mit Absenderin, neuer Person und Ergänzungen", text.includes("Anna Wegener") && text.includes("Mia Wegener") && text.includes("Kfz-Mechaniker"));
await action(page, "exchange-apply").click();
await page.locator("[data-review]").waitFor({ state: "detached", timeout: 20000 });
check("Web: übernommen", /übernommen/.test(await page.locator(".banner.notice").innerText()) && !/nicht gespeichert/.test(await page.locator(".banner.notice").innerText()), await page.locator(".banner.notice").innerText());
await page.locator(".filename", { hasText: "264 Personen" }).waitFor({ timeout: 10000 });
check("Web: 264 Personen", true);

// Speichern auf dem Server; das Foto wird vom Medien-Endpunkt ausgeliefert
await action(page, "save").click();
await page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 15000 });
await gotoView(page, "list");
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
const img = page.locator("aside img").first();
await img.waitFor({ timeout: 10000 });
await page.waitForFunction((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0, await img.elementHandle(), { timeout: 10000 });
check("Web: Foto wurde auf den Server geladen und wird angezeigt", /\/api\/trees\/.+\/media\//.test((await img.getAttribute("src")) ?? ""), (await img.getAttribute("src")) ?? "");
check("Web: Beruf steht im Detailpanel", (await page.locator("aside").innerText()).includes("Kfz-Mechaniker"));

check("Keine Konsolen-/Seitenfehler", errors.length === 0, [...new Set(errors)].slice(0, 3).join(" | "));
await browser.close();
if (failures > 0) {
  console.log(`\n${failures} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log("\nAlle Prüfungen bestanden.");
