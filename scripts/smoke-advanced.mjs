// Smoke-Test Experten-Einstellungen (Desktop-Frontend mit nachgebildeter
// Tauri-IPC): Bereiche der Einstellungen, „Erweitert“ erst nach dem
// Einschalten, Forschungsländer und eigene Suchziele im Menü „Im Internet
// suchen“, eigene KI-Hinweise, Aufgabentexte und Aufgaben, Feineinstellungen
// für Claude, MCP-Werkzeuge, Export/Import und Zurücksetzen.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
const context = await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 1000 } });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
const page = await context.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: readFileSync(GED, "utf8"), startupPath: GED_PATH });
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));

const settings = page.getByRole("dialog", { name: "Einstellungen" });
const tab = (id) => settings.locator(`[data-settings-tab='${id}']`);
const detail = page.locator("aside");
const globe = detail.getByRole("button", { name: "Im Internet suchen" });
const searchMenu = detail.getByRole("menu");
async function openSettings(tabId) {
  await action(page, "settings").click();
  await settings.waitFor();
  if (tabId) await tab(tabId).click();
}
const closeSettings = () => settings.getByRole("button", { name: "Schließen" }).first().click();
async function openPerson(name) {
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Suchen" }).getByRole("combobox").fill(name);
  await page.getByRole("option", { name: new RegExp(name) }).first().waitFor();
  await page.keyboard.press("Enter");
  await detail.locator("h2").waitFor();
}
async function menuItems() {
  await globe.click();
  await searchMenu.waitFor();
  const items = await searchMenu.getByRole("menuitem").allInnerTexts();
  await page.keyboard.press("Escape");
  return items.map((s) => s.trim());
}
const storedPrefs = () => page.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.includes("prefs"))?.[1] ?? "{}"));

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Bereiche, „Erweitert“ erst nach dem Einschalten ---
await openSettings();
const tabNames = await settings.getByRole("tab").allInnerTexts();
check("Einstellungen in Bereichen: Allgemein, Recherche, KI", JSON.stringify(tabNames.map((s) => s.trim())) === JSON.stringify(["Allgemein", "Recherche", "KI"]));
check("Allgemein ist gewählt", (await tab("general").getAttribute("aria-selected")) === "true");
await tab("general").focus();
await page.keyboard.press("ArrowRight");
check("Pfeiltaste wechselt den Bereich", (await tab("research").getAttribute("aria-selected")) === "true" && (await settings.locator("[data-search-target='gedbas']").count()) === 1);
await tab("general").click();
await settings.locator("[data-setting='advanced']").check();
await tab("advanced").waitFor();
check("Nach dem Einschalten: Bereich „Erweitert“", (await settings.getByRole("tab").count()) === 4);
const a11ySettings = await findA11yProblems(page);
await tab("advanced").click();
const a11yAdvanced = await findA11yProblems(page);
check("Barrierefreiheit: Einstellungen und „Erweitert“", a11ySettings.length === 0 && a11yAdvanced.length === 0, [...a11ySettings, ...a11yAdvanced].join(" | "));

// --- Forschungsländer ---
await settings.locator("[data-field='country-add']").selectOption("PL");
check("Land gewählt", (await settings.locator("[data-country='PL']").innerText()).includes("Polen"));
await shot("erweitert-laender");
await tab("research").click();
check(
  "Recherche: Archion (nur DE) aus, Matricula (u. a. PL) und FamilySearch (weltweit) an",
  !(await settings.locator("[data-search-target='archion']").isChecked()) &&
    (await settings.locator("[data-search-target='matricula']").isChecked()) &&
    (await settings.locator("[data-search-target='familysearch']").isChecked()),
);
await closeSettings();
await openPerson("Karl Wegener");
let items = await menuItems();
check("Menü: nur passende und weltweite Ziele", items.includes("Matricula") && items.includes("FamilySearch") && !items.includes("Archion") && !items.includes("GEDBAS"), items.join(", "));
await openSettings("research");
await settings.locator("[data-search-target='archion']").check();
await closeSettings();
items = await menuItems();
check("Ausdrücklich eingeblendet: Archion trotz Länderwahl", items.includes("Archion"));

// --- Eigene Suchziele ---
await openSettings("advanced");
await settings.locator("[data-action='add-target']").click();
const target = settings.locator("[data-custom-target]").first();
await target.getByLabel("Name").fill("Stadtarchiv Lich");
await target.getByLabel("Suchadresse").fill("http://archiv.example.org/suche?name={surname}");
check("Vorlage ohne HTTPS: Fehler", (await target.getByRole("alert").innerText()).includes("https://"));
await target.getByLabel("Suchadresse").fill("https://archiv.example.org/suche?name={nachname}");
check("Unbekannter Platzhalter: Fehler", (await target.getByRole("alert").innerText()).includes("Unbekannter Platzhalter"));
await target.getByLabel("Suchadresse").fill("https://archiv.example.org/suche?name={surname}&jahr={birthYear}");
check("Gültige Vorlage: Beispiel mit Karl Wegener", (await target.innerText()).includes("https://archiv.example.org/suche?name=Wegener&jahr=1925"));
await settings.locator("details.placeholders summary").click();
check("Platzhalter erklärt", (await settings.locator("details.placeholders").innerText()).includes("{surname}"));
await shot("erweitert-suchziele");
await closeSettings();
items = await menuItems();
check("Eigenes Ziel im Menü, nach den eingebauten Personensuchen", items.includes("Stadtarchiv Lich") && items.indexOf("Stadtarchiv Lich") < items.indexOf("Matricula"), items.join(", "));
await globe.click();
await searchMenu.getByRole("menuitem", { name: "Stadtarchiv Lich" }).click();
const fake = await page.evaluate(() => ({ opened: window.__fake.opened.at(-1), confirms: window.__fake.hostConfirms ?? [] }));
check("Geöffnet über den Rust-Teil, Rechner einmal bestätigt", fake.opened === "https://archiv.example.org/suche?name=Wegener&jahr=1925" && fake.confirms.length === 1 && fake.confirms[0].endsWith("archiv.example.org"));

// --- KI: eigene Hinweise, Aufgabentext, eigene Aufgabe ---
await openSettings("ai");
await settings.locator("[data-setting='ai-enabled']").check();
await tab("advanced").click();
await settings.locator("[data-field='ai-instructions']").fill("Ich forsche vor allem in Oberhessen.");
await settings.locator("details.task-text").nth(2).locator("summary").click();
const storyText = settings.locator("[data-task-text='story']");
check("Aufgabentext zeigt den eingebauten Text mit {name}", (await storyText.inputValue()).includes("{name}"));
await storyText.fill("Schreibe über {name} eine kurze Chronik in Stichpunkten.");
await storyText.blur();
await settings.locator("[data-action='add-task']").click();
const task = settings.locator("[data-custom-task]").first();
await task.getByLabel("Name").fill("Auswanderung prüfen");
check("Neue Aufgabe mit Vorlage", (await task.getByLabel("Aufgabentext").inputValue()).includes("{name}"));
check("Änderungen markiert", (await settings.locator("section[data-advanced='ai'] .badge").count()) >= 3);
await shot("erweitert-ki");
await closeSettings();
await openPerson("Karl Wegener");
await detail.locator(".head-actions .menu > button").click();
await page.getByRole("menuitem", { name: "Mit KI recherchieren…" }).click();
const aiDialog = page.getByRole("dialog").filter({ has: page.locator("[data-action='ai-review']") });
await aiDialog.waitFor();
check("Eigene Aufgabe im Dialog", (await aiDialog.locator("[data-task^='custom:']").innerText()).includes("Auswanderung prüfen"));
const promptBox = aiDialog.locator("textarea.prompt");
check("Kopiertext: eigene Hinweise nach den Regeln", (await promptBox.inputValue()).includes("Zusätzliche Hinweise von mir:\nIch forsche vor allem in Oberhessen."));
await aiDialog.locator("[data-task='story']").click();
check("Eigener Aufgabentext mit Namen", (await promptBox.inputValue()).includes("Schreibe über Karl Wegener eine kurze Chronik"));
await aiDialog.locator("[data-task^='custom:']").click();
check("Eigene Aufgabe mit Namen", (await promptBox.inputValue()).includes("Prüfe, ob Karl Wegener ausgewandert sein könnte"));
await aiDialog.getByRole("button", { name: "Abbrechen" }).click();

// --- Feineinstellungen für Claude: Aufwand, Zahl und Seiten der Internetsuche, Kostenwarnung ---
await openSettings("ai");
await settings.getByLabel("API-Schlüssel").fill("sk-ant-test-0123456789abcdef");
await settings.getByRole("button", { name: "Schlüssel speichern" }).click();
await settings.getByText("Ein Schlüssel ist hinterlegt.").waitFor();
await tab("advanced").click();
await settings.locator("[data-field='ai-effort']").selectOption("low");
await settings.locator("[data-field='ai-web-searches']").fill("2");
await settings.locator("[data-field='ai-web-searches']").blur();
await settings.locator("[data-field='ai-web-restrict']").check();
await settings.locator("[data-field='ai-cost-warning']").fill("0.01");
await settings.locator("[data-field='ai-cost-warning']").blur();
await closeSettings();
await detail.locator(".head-actions .menu > button").click();
await page.getByRole("menuitem", { name: "Mit KI recherchieren…" }).click();
await aiDialog.waitFor();
const nCalls = await page.evaluate(() => window.__fake.calls.length);
await aiDialog.locator("[data-action='ai-ask']").click();
await aiDialog.locator("[data-field='ai-answer']").evaluate((el) => new Promise((r) => { const t = setInterval(() => el.value && (clearInterval(t), r()), 50); }));
const calls = await page.evaluate(
  (n) => window.__fake.calls.slice(n).map((c) => ({ cmd: c.cmd, url: c.options?.headers?.["x-url"] ? decodeURIComponent(c.options.headers["x-url"]) : "", body: c.args instanceof Uint8Array ? new TextDecoder().decode(c.args) : JSON.stringify(c.args) })),
  nCalls,
);
const confirmText = calls.filter((c) => c.cmd === "plugin:dialog|message").map((c) => c.body).join(" ");
check("Rückfrage: Kostenwarnung, zwei Suchen nur auf den Seiten der Suchziele", confirmText.includes("Achtung: Diese Anfrage kostet voraussichtlich mehr als") && confirmText.includes("bis zu 2-mal") && /nur auf den \d+ Seiten deiner Suchziele/.test(confirmText), confirmText.slice(0, 300));
const msg = calls.find((c) => c.cmd === "ai_fetch" && /\/v1\/messages(\?|$)/.test(c.url));
const body = msg ? JSON.parse(msg.body) : {};
const ws = body.tools?.[0] ?? {};
check(
  "Anfrage: Aufwand gering, höchstens zwei Suchen, nur erlaubte Seiten, eigene Hinweise im Systemprompt",
  body.output_config?.effort === "low" && ws.max_uses === 2 && ws.allowed_domains?.includes("archiv.example.org") && ws.allowed_domains?.includes("familysearch.org") && ws.allowed_domains?.includes("archion.de") && !ws.allowed_domains?.includes("gedbas.genealogy.net") &&
    String(body.system).includes("Ich forsche vor allem in Oberhessen") && !JSON.stringify(body.messages).includes("Ich forsche vor allem"),
  JSON.stringify({ effort: body.output_config?.effort, ws }).slice(0, 300),
);
await aiDialog.getByRole("button", { name: "Abbrechen" }).click();

// --- MCP: Werkzeuge abschalten, eigene Hinweise in den Anweisungen ---
await openSettings("ai");
await settings.locator("[data-setting='mcp-enabled']").check();
await settings.locator("[data-setting='mcp']").getByRole("status").filter({ hasText: "Bereit" }).waitFor();
await tab("advanced").click();
await settings.locator("[data-mcp-tool='propose_changes']").uncheck();
await closeSettings();
let mcpId = 100;
async function mcpCall(message) {
  const id = ++mcpId;
  await page.evaluate(([id, body]) => window.__fake.emit("mcp-request", { id, body }), [id, JSON.stringify(message)]);
  await page.waitForFunction((id) => window.__fake.mcpResponses?.[id] !== undefined, id);
  const out = await page.evaluate((id) => window.__fake.mcpResponses[id], id);
  return out ? JSON.parse(out) : null;
}
const init = await mcpCall({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", clientInfo: { name: "test" } } });
check("MCP: eigene Hinweise in den Anweisungen", init?.result?.instructions?.includes("Ich forsche vor allem in Oberhessen."));
const tools = await mcpCall({ jsonrpc: "2.0", id: 2, method: "tools/list" });
check("MCP: „Änderungen vorschlagen“ abgeschaltet – nur lesen", tools?.result?.tools?.length === 5 && !tools.result.tools.some((t) => t.name === "propose_changes"));
const refused = await mcpCall({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "propose_changes", arguments: { person: KARL, proposals: [] } } });
check("MCP: Aufruf des abgeschalteten Werkzeugs abgelehnt", refused?.result?.isError === true);

// --- Export, Zurücksetzen, Import ---
await openSettings("advanced");
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/stemmly-einstellungen.json"));
await settings.locator("[data-action='profile-export']").click();
await settings.getByRole("status").filter({ hasText: "gespeichert" }).waitFor();
const exported = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "write_text_file").at(-1).args.text);
const profile = JSON.parse(exported);
check(
  "Export: Länder, Suchziele, Hinweise, Aufgaben, Feineinstellungen – ohne Schlüssel",
  profile.format === "stemmly-settings" && profile.settings.researchCountries[0] === "PL" && profile.settings.customSearchTargets.length === 1 &&
    profile.settings.aiCustomTasks.length === 1 && profile.settings.aiEffort === "low" && !exported.includes("0123456789abcdef"),
);
await settings.locator("[data-action='advanced-reset']").click();
await page.waitForFunction(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.includes("prefs"))[1]).researchCountries.length === 0);
const afterReset = await storedPrefs();
check("Zurücksetzen: alles auf die Vorgaben", afterReset.customSearchTargets.length === 0 && afterReset.aiInstructions === "" && afterReset.aiEffort === "auto" && afterReset.mcpDisabledTools.length === 0);
const dir = mkdtempSync(join(tmpdir(), "stemmly-adv-"));
writeFileSync(join(dir, "einstellungen.json"), exported);
writeFileSync(join(dir, "fremd.json"), JSON.stringify({ hallo: 1 }));
await settings.locator("[data-field='profile-file']").setInputFiles(join(dir, "fremd.json"));
check("Fremde Datei abgelehnt", (await settings.getByRole("status").innerText()).includes("keine Datei mit Stemmly-Einstellungen"));
await settings.locator("[data-field='profile-file']").setInputFiles(join(dir, "einstellungen.json"));
await settings.getByRole("status").filter({ hasText: "übernommen" }).waitFor();
const afterImport = await storedPrefs();
check("Import: Werte wieder da", afterImport.researchCountries[0] === "PL" && afterImport.customSearchTargets[0]?.name === "Stadtarchiv Lich" && afterImport.aiEffort === "low");
await shot("erweitert-teilen");

// --- Ausschalten: Stemmly wie ohne Experten-Einstellungen, Werte bleiben ---
await tab("general").click();
await settings.locator("[data-setting='advanced']").uncheck();
check("Ausgeschaltet: Bereich „Erweitert“ verschwindet", (await settings.getByRole("tab").count()) === 3);
await closeSettings();
items = await menuItems();
check("Menü wieder mit allen Zielen, ohne eigenes", items.includes("GEDBAS") && items.includes("Archion") && !items.includes("Stadtarchiv Lich"));
check("Werte bleiben gespeichert", (await storedPrefs()).customSearchTargets.length === 1);

check("Keine Konsolenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlle Prüfungen bestanden");
process.exit(failures ? 1 : 0);
