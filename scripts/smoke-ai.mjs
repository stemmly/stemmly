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
await page.locator("[data-settings-tab='ai']").click();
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

// --- Claude direkt fragen (eigener Schlüssel) ---
await action(page, "settings").click();
await page.locator("[data-settings-tab='ai']").click();
const keyBox = page.locator("[data-setting='ai-key']");
await keyBox.waitFor();
check("Einstellungen: Schlüsselbereich, noch kein Schlüssel", (await keyBox.innerText()).includes("Kein Schlüssel hinterlegt"));
await keyBox.getByLabel("API-Schlüssel").fill("falsch");
await keyBox.getByRole("button", { name: "Schlüssel speichern" }).click();
check("Ungültiger Schlüssel wird abgelehnt", (await keyBox.getByRole("status").innerText()).includes("sk-ant-"));
await keyBox.getByLabel("API-Schlüssel").fill("sk-ant-test-0123456789abcdef");
await keyBox.getByRole("button", { name: "Schlüssel speichern" }).click();
check("Schlüssel gespeichert, Feld wieder leer", (await keyBox.innerText()).includes("Ein Schlüssel ist hinterlegt") && (await keyBox.getByLabel("API-Schlüssel").inputValue()) === "");
await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).first().click();

await page.evaluate((karl) => {
  window.__fake.aiReply =
    "Laut Adressbuch wohnte Karl 1950 in Lich.\n\n```json\n" +
    JSON.stringify({ stemmly: 1, person: karl, proposals: [{ type: "event", tag: "RESI", date: "1950", place: "Lich, Gießen, Hessen, Deutschland", source: { title: "Adressbuch Lich 1950", page: "S. 31" } }] }) +
    "\n```";
}, KARL);
await openPerson("Karl Wegener");
await moreActions();
await page.getByRole("menuitem", { name: "Mit KI recherchieren…" }).click();
const direct = page.locator("[data-ai-direct]");
await direct.waitFor();
const before = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "plugin:dialog|message").length);
await direct.locator("[data-action='ai-ask']").click();
await page.locator("[data-field='ai-answer']").evaluate((el) => new Promise((r) => { const t = setInterval(() => el.value && (clearInterval(t), r()), 50); }));
const confirmText = await page.evaluate((n) => JSON.stringify(window.__fake.calls.filter((c) => c.cmd === "plugin:dialog|message").slice(n)), before);
check("Vor dem Senden: Rückfrage mit Modell, Token und Kostenschätzung", confirmText.includes("Claude Opus 5.5") && confirmText.includes("2.345 Token") && /Geschätzte Kosten: ca\. [\d,]+/.test(confirmText) && confirmText.includes("Internet"));
const requests = await page.evaluate(() =>
  window.__fake.calls.filter((c) => c.cmd === "ai_fetch").map((c) => ({ url: decodeURIComponent(c.options.headers["x-url"]), headers: JSON.parse(decodeURIComponent(c.options.headers["x-headers"])), body: new TextDecoder().decode(c.args) })),
);
const msg = requests.find((r) => r.url.endsWith("/v1/messages") || r.url.includes("/v1/messages?"));
const body = msg ? JSON.parse(msg.body) : {};
const headerOf = (name) => msg?.headers.find(([k]) => k.toLowerCase() === name)?.[1] ?? "";
check("Anfrage: Claude Opus 5.5, Ausweichmodell bei Ablehnung, Websuche beim Rechercheplan", body.model === "claude-opus-5-5" && body.fallbacks === "default" && headerOf("anthropic-beta").includes("server-side-fallback-2026-07-01") && body.tools?.[0]?.type === "web_search_20260318");
// Das SDK schickt nur den Platzhalter (je nach Version in x-api-key oder authorization); der Rust-Teil verwirft beide und setzt den echten Schlüssel ein
check("Der echte Schlüssel erscheint nie in der Webansicht", !JSON.stringify(requests).includes("0123456789abcdef") && `${headerOf("x-api-key")} ${headerOf("authorization")}`.includes("stemmly-keychain"));
check("Antwort steht im Antwortfeld, Hinweis mit Modell und Kosten", (await page.locator("[data-field='ai-answer']").inputValue()).includes("Adressbuch Lich") && (await page.getByRole("dialog").getByRole("status").innerText()).includes("Claude Opus 5.5"));
await page.locator("[data-action='ai-review']").click();
await review.waitFor();
await action(page, "exchange-apply").click();
await review.waitFor({ state: "detached" });
const saved2 = await saveFile();
check("Wohnort übernommen, Zitat nennt das Modell", /1 RESI\r?\n2 DATE 1950/.test(saved2) && /NOTE Von einer KI vorgeschlagen \(Claude Opus 5\.5\)/.test(saved2));

// --- Anderer Anbieter: eigener Dienst mit OpenAI-kompatibler Schnittstelle (z. B. Ollama) ---
await action(page, "settings").click();
await page.locator("[data-settings-tab='ai']").click();
await keyBox.waitFor();
await keyBox.locator("[data-setting='ai-provider']").selectOption("custom");
check("Eigener Dienst: noch nicht eingerichtet, Hinweis auf Ollama", (await keyBox.innerText()).includes("Kein Schlüssel hinterlegt") && (await keyBox.innerText()).includes("localhost:11434"));
await keyBox.locator("[data-field='ai-url']").fill("http://ki.example.org/v1");
await keyBox.getByRole("button", { name: "Dienst einrichten" }).click();
check("HTTP nur für Dienste auf diesem Rechner", (await keyBox.getByRole("status").first().innerText()).includes("https://"));
await keyBox.locator("[data-field='ai-url']").fill("http://localhost:11434/v1/");
await keyBox.getByRole("button", { name: "Dienst einrichten" }).click();
await keyBox.getByText("Eingerichtet: http://localhost:11434/v1").waitFor();
const confirms = await page.evaluate(() => window.__fake.aiConfirms ?? []);
check("Adresse wird im Systemdialog bestätigt", confirms.length === 1 && confirms[0].includes("Auszüge aus deinem Stammbaum") && confirms[0].endsWith("http://localhost:11434/v1"));
check("Ohne gewähltes Modell: Hinweis, nur Claude sucht im Internet", (await keyBox.innerText()).includes("nur Claude selbst im Internet") && (await keyBox.locator("[data-field='ai-model']").inputValue()) === "");
await keyBox.locator("[data-action='ai-models']").click();
await keyBox.getByText("2 Modelle gefunden.").waitFor();
check("Modelle geladen (für die Auswahl)", (await keyBox.locator("datalist option").count()) === 2);
await keyBox.locator("[data-field='ai-model']").fill("llama3.3");
await keyBox.locator("[data-field='ai-model']").press("Tab");
check("Modell gemerkt", await page.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.includes("prefs"))[1]).aiModels.custom === "llama3.3"));
await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).first().click();

await openPerson("Karl Wegener");
await moreActions();
await page.getByRole("menuitem", { name: "Mit KI recherchieren…" }).click();
await direct.waitFor();
check("Dialog nennt Dienst und Modell", (await direct.innerText()).includes("localhost:11434, Modell llama3.3") && (await direct.locator("[data-action='ai-ask']").innerText()).includes("KI fragen"));
const nCalls = await page.evaluate(() => window.__fake.calls.length);
await page.locator("[data-field='ai-answer']").fill("");
await direct.locator("[data-action='ai-ask']").click();
await page.locator("[data-field='ai-answer']").evaluate((el) => new Promise((r) => { const t = setInterval(() => el.value && (clearInterval(t), r()), 50); }));
const newCalls = await page.evaluate((n) => window.__fake.calls.slice(n).map((c) => ({ cmd: c.cmd, options: c.options, args: c.args instanceof Uint8Array ? new TextDecoder().decode(c.args) : c.args })), nCalls);
const confirm2 = JSON.stringify(newCalls.filter((c) => c.cmd === "plugin:dialog|message"));
check("Rückfrage ohne Kostenschätzung und ohne Internetsuche", confirm2.includes("localhost:11434, Modell llama3.3: ca.") && confirm2.includes("Tarif") && !confirm2.includes("Internet"));
const chat = newCalls.find((c) => c.cmd === "ai_fetch");
const chatUrl = decodeURIComponent(chat?.options.headers["x-url"] ?? "");
const chatBody = chat ? JSON.parse(chat.args) : {};
check("Anfrage an /chat/completions des eigenen Dienstes", chat?.options.headers["x-provider"] === "custom" && chatUrl === "http://localhost:11434/v1/chat/completions" && chatBody.model === "llama3.3" && typeof chatBody.messages?.[0]?.content === "string");
check("Antwort mit Modell und Token", (await page.getByRole("dialog").getByRole("status").innerText()).includes("llama3.3 (2.800 Token)"));
await page.evaluate(() => (window.__fake.aiStatus = 401));
await page.locator("[data-field='ai-answer']").fill("");
await direct.locator("[data-action='ai-ask']").click();
await page.getByRole("dialog").getByRole("alert").waitFor();
check("Abgelehnter Schlüssel: verständliche Meldung", (await page.getByRole("dialog").getByRole("alert").innerText()).includes("localhost:11434 hat den API-Schlüssel abgelehnt"));
await page.evaluate(() => (window.__fake.aiStatus = 0));
await page.getByRole("dialog").getByRole("button", { name: "Abbrechen" }).click();
await action(page, "settings").click();
await page.locator("[data-settings-tab='ai']").click();
await keyBox.locator("[data-setting='ai-provider']").selectOption("anthropic");
await keyBox.getByText("Ein Schlüssel ist hinterlegt.").waitFor();
check("Zurück zu Claude: dessen Schlüssel und Modell sind noch da", (await keyBox.locator("[data-field='ai-model']").inputValue()) === "claude-opus-5-5");
await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).first().click();

// --- Zugang für KI-Programme (MCP) ---
await action(page, "settings").click();
await page.locator("[data-settings-tab='ai']").click();
const mcpBox = page.locator("[data-setting='mcp']");
await mcpBox.locator("[data-setting='mcp-enabled']").check();
await mcpBox.getByRole("status").filter({ hasText: "Bereit" }).waitFor();
check("MCP: eingeschaltet, Endpunkt mit zufälligem Token gestartet", /^[0-9a-f]{64}$/.test(await page.evaluate(() => window.__fake.mcpToken ?? "")));
let mcpId = 100;
async function mcpCall(message) {
  const id = ++mcpId;
  await page.evaluate(([id, body]) => window.__fake.emit("mcp-request", { id, body }), [id, JSON.stringify(message)]);
  await page.waitForFunction((id) => window.__fake.mcpResponses?.[id] !== undefined, id);
  const out = await page.evaluate((id) => window.__fake.mcpResponses[id], id);
  return out ? JSON.parse(out) : null;
}
const init = await mcpCall({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", clientInfo: { name: "claude-ai", title: "Claude" } } });
check("MCP: initialize mit Serverinfo", init?.result?.serverInfo?.name === "stemmly");
check("MCP: Benachrichtigung ohne Antwort", (await mcpCall({ jsonrpc: "2.0", method: "notifications/initialized" })) === null);
await mcpBox.getByRole("status").filter({ hasText: "verbunden mit Claude" }).waitFor();
check("Einstellungen zeigen das verbundene Programm", true);
const tools = await mcpCall({ jsonrpc: "2.0", id: 2, method: "tools/list" });
check("MCP: sechs Werkzeuge", tools?.result?.tools?.length === 6);
const read = await mcpCall({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "read_person", arguments: { person: KARL } } });
check("MCP: read_person liefert den Auszug", read?.result?.content?.[0]?.text?.includes("# Auszug: Karl Wegener"));
const photo = await mcpCall({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "read_photo", arguments: { person: KARL } } });
check("MCP: read_photo liefert ein Bild", photo?.result?.content?.[1]?.type === "image" && photo.result.content[1].data.length > 100);
await mcpBox.locator("details summary").click();
const logText = await mcpBox.locator("details").innerText();
check("Protokoll der Abrufe", (await mcpBox.locator("details li").count()) >= 2 && /read_person\s*·\s*@I500004@/.test(logText), logText.replace(/\s+/g, " ").slice(0, 200));
const n0 = await page.evaluate(() => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length);
await page.evaluate(() => window.__fake.dialogQueue.push("/fake/ordner/stemmly.mcpb"));
await mcpBox.locator("[data-action='mcp-bundle']").click();
await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "write_binary_file").length > n, n0);
const zipHead = await page.evaluate(() => {
  const a = window.__fake.calls.filter((c) => c.cmd === "write_binary_file").at(-1).args;
  const u8 = a instanceof Uint8Array ? a : new Uint8Array(a);
  return String.fromCharCode(u8[0], u8[1]);
});
check("Erweiterung für Claude Desktop gespeichert (.mcpb, ZIP)", zipHead === "PK");
await mcpBox.locator("[data-action='mcp-other']").click();
const entry = JSON.parse(await mcpBox.locator("[data-field='mcp-entry']").innerText());
check("Andere MCP-Programme: Brücke abgelegt, Eintrag mit Pfad", entry.mcpServers.stemmly.command === "node" && entry.mcpServers.stemmly.args[0].endsWith("mcp-bridge.js") && (await page.evaluate(() => window.__fake.mcpBridge ?? "")).startsWith("#!/usr/bin/env node"));
await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).first().click();
const proposed = await mcpCall({
  jsonrpc: "2.0", id: 5, method: "tools/call",
  params: { name: "propose_changes", arguments: { person: KARL, proposals: [{ type: "task", text: "Melderegister Lich 1950 anfragen" }] } },
});
check("MCP: propose_changes öffnet die Vorschau", proposed?.result?.content?.[0]?.text?.startsWith("1 Vorschlag liegt in Stemmly zur Prüfung bereit"));
await review.waitFor();
check("Vorschau „Vorschläge der KI“ mit dem Vorschlag", (await review.locator("h1").innerText()) === "Vorschläge der KI" && (await review.innerText()).includes("Melderegister Lich 1950"));
const busy = await mcpCall({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "propose_changes", arguments: { person: KARL, proposals: [{ type: "task", text: "x" }] } } });
check("MCP: zweite Vorschau wird nicht über eine offene gelegt", busy?.result?.isError === true && busy.result.content[0].text.includes("bereits eine Vorschau offen"));
await action(page, "exchange-close").click();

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
