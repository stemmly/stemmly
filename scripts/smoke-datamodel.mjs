// Smoke-Test des erweiterten Datenmodells (Phase 3) mit testdata/sonderfaelle.ged
// im Desktop-Frontend (nachgebildete Tauri-IPC): mehrere Namen und Rufname,
// Geschlecht „unbekannt“, julianische Daten, Paten (ASSO), Familienereignisse,
// Adoptiv-/Pflegeeltern samt Umschalter im Stammbaum.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/sonderfaelle.ged";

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
await page.route("**/__gedmedia/**", (route) => route.fulfill({ status: 404, body: "" }));
await page.addInitScript(installFakeTauri, {
  gedPath: GED_PATH,
  gedText: readFileSync(new URL("../testdata/sonderfaelle.ged", import.meta.url), "utf8"),
  startupPath: GED_PATH,
});
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const detail = page.locator("aside").first();
const saved = async () => {
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 5000 });
  return page.evaluate((p) => window.__fake.fs.get(p), GED_PATH);
};
const openPerson = async (text) => {
  await page.locator("nav.main-nav [data-view='list']").click();
  await page.locator("tbody tr", { hasText: text }).first().click();
  await detail.locator("h2").waitFor();
};

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- 3.2 Namen ---
await page.locator("nav.main-nav [data-view='list']").click();
const keller = page.locator("tbody tr", { hasText: "Anna Maria Keller" });
check("Weiterer Name in der Liste", (await keller.innerText()).includes("(Anna Maria Brenner)"), await keller.innerText());
const names = await page.locator("tbody tr td:first-child").allInnerTexts();
const iFriedrich = names.findIndex((n) => n.startsWith("Dr. Friedrich von Brenner"));
const brenner = names.map((n, i) => (/ Brenner\b/.test(n.split("(")[0]) ? i : -1)).filter((i) => i >= 0);
check("„von Brenner“ unter B einsortiert", iFriedrich >= brenner[0] && iFriedrich <= brenner[brenner.length - 1], `${iFriedrich} in ${brenner}`);
const call = page.locator("tbody tr", { hasText: "Johann Georg Brenner" }).first().locator("u.call");
check("Rufname unterstrichen", (await call.count()) === 1 && (await call.innerText()) === "Georg");
await shot("datenmodell-liste");

// Suche in der Befehlspalette (Strg+K)
await page.keyboard.press("Control+k");
const palette = page.getByRole("dialog", { name: "Suchen" }).getByRole("combobox");
await palette.fill("Brenner Anna");
const hit = page.getByRole("option", { name: /Anna Maria Keller/ });
check("Suche findet Ehenamen", (await hit.count()) === 1 && (await hit.innerText()).includes("auch: Anna Maria Brenner"));
await page.keyboard.press("Escape");
check("Escape schließt die Befehlspalette", (await palette.count()) === 0);

// --- 3.5 Kalender, 3.4 Paten ---
await openPerson("Johann Georg Brenner");
const birth = detail.locator(".events li", { hasText: "Geburt" }).first();
check("Julianisches Datum deutsch", (await birth.innerText()).includes("3. März 1690 (jul.)"), await birth.innerText());
check("Gregorianische Entsprechung als Tooltip", (await birth.locator(".ev-data").getAttribute("title")) === "gregorianisch: 13. März 1690");
check("Spitzname", (await detail.innerText()).includes("genannt „Schorsch“"));

await openPerson("Peter Brenner");
const pate = detail.locator(".events li", { hasText: "Taufpate" });
check("Pate am Täufling", (await pate.count()) === 1 && (await pate.innerText()).includes("Jakob Wendel"));
await pate.locator(".person-chip").click();
check("Gegenrichtung „Taufpate von“", (await detail.locator(".events li", { hasText: "Taufpate von" }).innerText()).includes("Peter Brenner"));

// --- 3.3 Geschlecht unbekannt ---
await page.locator("nav.main-nav [data-view='list']").click();
await page.locator("tbody tr", { hasText: /^\s*Brenner/ }).first().click();
check("Symbol für „unbekannt“", (await detail.locator(".sex.u").count()) === 1);

// --- 3.1 Elternfamilien ---
await openPerson("Maria Brenner");
const h3 = (await detail.locator("h3").allTextContents()).map((t) => t.replace(/\s+/g, " ").trim());
check("Leibliche und Adoptiveltern", h3.includes("Leibliche Eltern") && h3.some((h) => h.startsWith("Adoptiveltern")), h3.join(" | "));
check("Adoptiveltern bevorzugt (★)", (await detail.locator("h3", { hasText: "Adoptiveltern" }).locator(".pref").count()) === 1);
check("Adoption als Ereignis", (await detail.locator(".events li", { hasText: "Adoption" }).count()) === 1);
await shot("datenmodell-eltern");

// Stammbaum: Umschalter zeigt erst die Adoptiv-, dann die leiblichen Eltern
await detail.getByRole("button", { name: "Im Stammbaum zeigen" }).click();
const cardNames = () => page.locator("svg g.card text.name").allTextContents();
check("Baum zeigt Adoptiveltern", (await cardNames()).includes("Karl Seiler"), (await cardNames()).join(", "));
await page.locator("svg g.card", { hasText: "Maria Brenner" }).first().locator("g.switch").click();
check("Umschalter zeigt leibliche Eltern", (await cardNames()).includes("Peter Brenner") && !(await cardNames()).includes("Karl Seiler"));
await shot("datenmodell-umschalter");

// Ahnentafel folgt demselben Umschalter
await page.getByRole("button", { name: "Ahnentafel", exact: true }).click();
const pedigreeText = await page.locator(".pedigree > svg").textContent();
check("Ahnentafel mit leiblichen Eltern", pedigreeText.includes("Peter Brenner"));

// Editor: bevorzugte Elternfamilie wechseln, Art ändern
await openPerson("Maria Brenner");
await detail.getByRole("button", { name: "Bearbeiten", exact: true }).click();
const famBlocks = page.locator(".parent-fam");
check("Editor zeigt zwei Elternfamilien", (await famBlocks.count()) === 2);
await famBlocks.nth(0).locator('input[type="radio"]').check();
await famBlocks.nth(1).locator("select").selectOption("foster");
let text = await saved();
check("Bevorzugt + Art gespeichert", text.includes("1 FAMC @F2@\n2 PEDI birth\n2 _PRIMARY Y\n1 FAMC @F3@\n2 PEDI foster\n"), text.match(/1 FAMC[\s\S]{0,80}/)?.[0]);

// Editor: weiterer Name (Ehename) für Lena
await page.getByRole("button", { name: "Fertig", exact: true }).click();
await openPerson("Lena Seiler");
await detail.getByRole("button", { name: "Bearbeiten", exact: true }).click();
await page.getByRole("button", { name: /Weiterer Name/ }).click();
const second = page.locator(".name-block").nth(1);
await second.getByLabel("Nachname").fill("Roth");
await second.getByLabel("Nachname").press("Tab");
check("Neuer Name als Ehename", (await second.locator("select.name-type").inputValue()) === "married");

// Editor: Familienereignis Verlobung bei Karl und Rosa
await page.getByRole("button", { name: "Fertig", exact: true }).click();
await openPerson("Karl Seiler");
await detail.getByRole("button", { name: "Bearbeiten", exact: true }).click();
const famSelect = page.locator("select", { has: page.locator('option[value="ENGA"]') }).first();
await famSelect.selectOption("ENGA");
await page.getByRole("button", { name: "Ereignis der Familie hinzufügen" }).first().click();
const enga = page.locator(".event", { has: page.locator("strong", { hasText: "Verlobung" }) });
await enga.locator(".date-input input").fill("um 1745");
await enga.locator(".date-input input").press("Tab");

// Editor: Beziehung (Trauzeuge) für Karl
// der Abschnitt ist eingeklappt, solange keine Beziehungen eingetragen sind
const addAsso = page.getByRole("button", { name: /Beziehung \(Pate/ });
if (!(await addAsso.isVisible())) await page.locator("aside summary", { hasText: "Paten, Zeugen" }).click();
await addAsso.click();
await page.locator(".dialog input[type=search]").fill("Jakob");
await page.locator(".dialog li button", { hasText: "Jakob Wendel" }).click();
const asso = page.locator(".asso").first();
await asso.locator("input").fill("Trauzeuge");
await asso.locator("input").press("Tab");
await shot("datenmodell-editor");

text = await saved();
check("Ehename gespeichert", text.includes("1 NAME Lena /Roth/\n2 GIVN Lena\n2 SURN Roth\n2 TYPE married\n"));
check("Verlobung an der Familie gespeichert", /0 @F3@ FAM[\s\S]*?1 ENGA\n2 DATE ABT 1745\n/.test(text));
check("Trauzeuge gespeichert", /0 @I7@ INDI[\s\S]*?1 ASSO @I4@\n2 RELA Trauzeuge\n/.test(text));
check("Testdatei sonst unverändert (LF, UTF-8)", !text.includes("\r") && text.includes("Baden-Württemberg"));

// Editor: ganze Familie löschen – die Personen bleiben
const askText = () => page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "plugin:dialog|message").at(-1)?.args.message ?? "");
const persons = (t) => (t.match(/^0 @[^@]+@ INDI/gm) ?? []).length;
const before = text;
await page.getByRole("button", { name: /^Familie löschen: Rosa/ }).click();
const asked = await askText();
check("Rückfrage nennt Partner und verlorene Ereignisse", /Familie mit Rosa .*löschen\?/.test(asked) && /Mit gelöscht wird: .*Verlobung/.test(asked), asked.replace(/\s+/g, " "));
text = await saved();
check("Familie samt Verweisen entfernt", !text.includes("@F3@"), text.match(/.*@F3@.*/)?.[0]);
check("Alle Personen erhalten", persons(text) === persons(before), `${persons(text)} von ${persons(before)}`);
await page.locator("body").click({ position: { x: 5, y: 600 } });
await page.keyboard.press("Control+z");
check("Rückgängig stellt die Familie wieder her", (await saved()) === before);

check("Keine Konsolenfehler", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
