// Updates der Desktop-App: Hinweis auf eine neue Version, Laden mit
// Fortschritt, Neustart erst nach dem Speichern, Installation von Hand
// (.deb/.rpm), Fehlerfälle, Einstellung „beim Start suchen“ und
// Installationen ganz ohne Updates (Paketmanager).
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";
import { action } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/daten/musterfamilie.ged";
const SHOTS = process.env.SHOTS;
const RELEASE = "https://github.com/stemmly/stemmly/releases/tag/v9.9.9";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = [];

/** Frische App (eigener Speicher) mit der angegebenen Update-Lage. */
async function start(update, { locale = "de-DE", open = false } = {}) {
  const context = await browser.newContext({ locale, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await serveMedia(page, GED);
  await page.addInitScript(installFakeTauri, {
    gedPath: GED_PATH,
    gedText: readFileSync(GED, "utf8"),
    startupPath: open ? GED_PATH : null,
    update,
  });
  await page.goto(BASE);
  if (open) await page.locator(".filename").waitFor({ timeout: 15000 });
  else await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 15000 });
  return page;
}

const card = (page) => page.locator("[data-update]");
const state = (page) => card(page).getAttribute("data-update");
const count = (page, cmd) => page.evaluate((c) => window.__fake.calls.filter((x) => x.cmd === c).length, cmd);
const fake = (page, fn, arg) => page.evaluate(fn, arg);
const shot = async (page, name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));

// --- 1. Installation ohne Updates (Flatpak, Entwickler-Build) ---
{
  const page = await start(null);
  await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "update_mode"));
  check("Ohne Update-Unterstützung fragt die App nicht nach", (await count(page, "plugin:updater|check")) === 0);
  check("… und zeigt keinen Hinweis", (await card(page).count()) === 0);
  await action(page, "settings").click();
  check("… keine Einstellung dazu", (await page.locator("[data-setting='update-check']").count()) === 0);
  await page.keyboard.press("Escape");
  await action(page, "about").click();
  check("… und keinen Knopf „Nach Updates suchen“", (await action(page, "update-check").count()) === 0);
  const about = await page.getByRole("dialog").innerText();
  check("„Über Stemmly“ erwähnt dann auch keine Update-Suche", !/GitHub/.test(about));
  await page.context().close();
}

// --- 2. Neue Version: laden, speichern, neu starten ---
{
  const page = await start({ mode: "self", version: "9.9.9", hold: true }, { open: true });
  await card(page).waitFor({ timeout: 10000 });
  check("Hinweis auf die neue Version", /Stemmly 9\.9\.9 ist da/.test(await card(page).innerText()), (await card(page).innerText()).replace(/\n/g, " | "));
  check("Die Suche lief einmal beim Start", (await count(page, "plugin:updater|check")) === 1);
  check("Noch nichts geladen (erst auf Knopfdruck)", (await count(page, "plugin:updater|download")) === 0);
  const problems = await findA11yProblems(page);
  check("Hinweis-Karte: Knöpfe benannt, per Tastatur bedienbar", problems.length === 0, problems.join("; "));
  check("Karte ist als Bereich „Update“ benannt", (await page.getByRole("region", { name: "Update" }).count()) === 1);
  await shot(page, "update-verfuegbar");

  await action(page, "update-notes").click();
  check("„Was ist neu?“ öffnet die Release-Seite", (await fake(page, () => window.__fake.opened.at(-1))) === RELEASE, await fake(page, () => window.__fake.opened.at(-1)));

  // Stammbaum ändern, damit es etwas zu speichern gibt
  await page.getByRole("button", { name: "Personen", exact: true }).click();
  await page.locator("tr", { hasText: "Jonas" }).filter({ hasText: "Wegener" }).first().click();
  await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
  const birth = page.locator(".event", { has: page.locator("strong", { hasText: /^Geburt$/ }) }).first();
  await birth.locator(".date-input input").fill("3. April 1984");
  await birth.locator(".date-input input").press("Tab");
  await page.locator(".dirty").waitFor();

  await action(page, "update-install").click();
  await page.waitForFunction(() => document.querySelector("[data-update]")?.getAttribute("data-update") === "downloading");
  await page.getByText("Update wird geladen … 40 %").waitFor({ timeout: 5000 });
  check("Fortschritt beim Laden", true);
  check("Fortschrittsbalken mit Wert", (await card(page).locator("progress").getAttribute("value")) === "40");
  check("Während des Ladens kein Schließen-Knopf", (await action(page, "update-later").count()) === 0);
  await shot(page, "update-laden");
  await fake(page, () => (window.__fake.update.hold = false));
  await page.waitForFunction(() => document.querySelector("[data-update]")?.getAttribute("data-update") === "ready");
  check("Nach dem Laden: bereit zum Neustart", /Stemmly 9\.9\.9 ist bereit/.test(await card(page).innerText()));
  check("Noch nichts eingespielt", (await fake(page, () => window.__fake.installed)) === 0);
  await shot(page, "update-bereit");

  await action(page, "update-restart").click();
  await page.waitForFunction(() => window.__fake.restarted === 1, null, { timeout: 10000 });
  const order = await fake(page, () => window.__fake.calls.map((c) => c.cmd).filter((c) => /save_gedcom|updater\|install|process\|restart/.test(c)));
  check("Erst speichern, dann einspielen, dann neu starten", order.join(" > ") === "save_gedcom > plugin:updater|install > plugin:process|restart", order.join(" > "));
  const asked = await fake(page, () => window.__fake.calls.filter((c) => c.cmd === "plugin:dialog|message").map((c) => c.args.message));
  check("Vor dem Speichern wird gefragt", asked.some((m) => /ungespeicherte Änderungen.*neu starten/.test(m)), asked.join(" | "));
  await page.context().close();
}

// --- 3. „Später“ und der Weg zurück über „Über Stemmly“ ---
{
  const page = await start({ mode: "self", version: "9.9.9" });
  await card(page).waitFor({ timeout: 10000 });
  await action(page, "update-later").click();
  check("„Später“ blendet den Hinweis aus", (await card(page).count()) === 0);
  await action(page, "about").click();
  const status = page.locator("[data-update-state]");
  check("„Über Stemmly“ nennt die neue Version", /Version 9\.9\.9 ist verfügbar/.test(await status.innerText()), await status.innerText());
  const about = await page.getByRole("dialog").innerText();
  check("… und sagt offen, dass dafür GitHub gefragt wird", /bei GitHub nach der neuesten Version/.test(about));
  const a11y = await findA11yProblems(page);
  check("„Über Stemmly“: Knöpfe benannt", a11y.length === 0, a11y.join("; "));
  await action(page, "update-show").click();
  check("„Anzeigen“ holt den Hinweis zurück", (await card(page).count()) === 1 && (await page.getByRole("dialog").count()) === 0);
  await page.context().close();
}

// --- 4. Paket des Systems (.deb/.rpm): nur Hinweis, Installation von Hand ---
{
  const page = await start({ mode: "manual", version: "9.9.9" });
  await card(page).waitFor({ timeout: 10000 });
  check("Hinweis erklärt die Installation von Hand", /installiere sie wie beim ersten Mal/.test(await card(page).innerText()));
  check("Kein Knopf zum Selbst-Aktualisieren", (await action(page, "update-install").count()) === 0);
  await action(page, "update-download-page").click();
  check("„Zur Download-Seite“ öffnet die Release-Seite", (await fake(page, () => window.__fake.opened.at(-1))) === RELEASE);
  check("Dabei wird nichts geladen oder eingespielt", (await count(page, "plugin:updater|download")) === 0 && (await fake(page, () => window.__fake.installed)) === 0);
  await page.context().close();
}

// --- 5. Aktuell; Suche von Hand ---
{
  const page = await start({ mode: "self", version: null });
  await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "plugin:updater|check"));
  check("Aktuelle Version: kein Hinweis", (await card(page).count()) === 0);
  await action(page, "about").click();
  await action(page, "update-check").click();
  await page.locator("[data-update-state='current']").waitFor({ timeout: 5000 });
  check("Suche von Hand: „Stemmly ist aktuell.“", /Stemmly ist aktuell\./.test(await page.locator("[data-update-state]").innerText()));
  check("… hat noch einmal nachgefragt", (await count(page, "plugin:updater|check")) === 2);
  await page.context().close();
}

// --- 6. Keine Verbindung ---
{
  const page = await start({ mode: "self", version: "9.9.9", checkFails: true });
  await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "plugin:updater|check"));
  check("Ohne Verbindung beim Start: kein Hinweis, keine Meldung", (await card(page).count()) === 0 && (await count(page, "plugin:dialog|message")) === 0);
  await action(page, "about").click();
  check("… und keine Fehlermeldung in „Über Stemmly“", (await page.locator("[data-update-state]").innerText()).trim() === "");
  await action(page, "update-check").click();
  await page.locator("[data-update-state='checkFailed']").waitFor({ timeout: 5000 });
  check("Suche von Hand meldet den Fehler verständlich", /Besteht eine Internetverbindung\?/.test(await page.locator("[data-update-state]").innerText()));
  // Verbindung wieder da
  await fake(page, () => (window.__fake.update.checkFails = false));
  await action(page, "update-check").click();
  await page.locator("[data-update-state='available']").waitFor({ timeout: 5000 });
  check("Nach erneutem Suchen wird die Version gefunden", /9\.9\.9/.test(await page.locator("[data-update-state]").innerText()));
  await page.context().close();
}

// --- 7. Laden scheitert (z. B. Signatur passt nicht) ---
{
  const page = await start({ mode: "self", version: "9.9.9", downloadFails: true });
  await card(page).waitFor({ timeout: 10000 });
  await action(page, "update-install").click();
  await page.waitForFunction(() => document.querySelector("[data-update]")?.getAttribute("data-update") === "failed");
  check("Fehler beim Laden wird gemeldet", /Das Update hat nicht geklappt/.test(await card(page).innerText()));
  check("Nichts eingespielt, kein Neustart", (await fake(page, () => window.__fake.installed + window.__fake.restarted)) === 0);
  check("Ausweg: Download-Seite", (await action(page, "update-download-page").count()) === 1);
  await shot(page, "update-fehler");
  await fake(page, () => (window.__fake.update.downloadFails = false));
  await action(page, "update-retry").click();
  await page.waitForFunction(() => document.querySelector("[data-update]")?.getAttribute("data-update") === "ready");
  check("„Erneut versuchen“ lädt das Update", (await state(page)) === "ready");

  // Einspielen scheitert: App bleibt offen, kein Neustart
  await fake(page, () => (window.__fake.update.installFails = true));
  await action(page, "update-restart").click();
  await page.waitForFunction(() => document.querySelector("[data-update]")?.getAttribute("data-update") === "failed");
  check("Scheitert das Einspielen, startet die App nicht neu", (await fake(page, () => window.__fake.restarted)) === 0);
  await page.context().close();
}

// --- 8. Einstellung „beim Start suchen“ ---
{
  const page = await start({ mode: "self", version: "9.9.9" });
  await card(page).waitFor({ timeout: 10000 });
  await action(page, "update-later").click();
  await action(page, "settings").click();
  const box = page.locator("[data-setting='update-check']");
  check("Einstellung ist an (Vorgabe)", await box.isChecked());
  check("… mit Erklärung, was dabei übertragen wird", /nichts übertragen/.test(await page.getByRole("dialog").innerText()));
  await box.uncheck();
  await page.reload();
  await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 15000 });
  await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "update_mode"));
  await page.waitForTimeout(300);
  check("Abgeschaltet: beim Start keine Anfrage", (await count(page, "plugin:updater|check")) === 0);
  check("… und kein Hinweis", (await card(page).count()) === 0);
  await action(page, "about").click();
  await action(page, "update-check").click();
  await page.locator("[data-update-state='available']").waitFor({ timeout: 5000 });
  check("Von Hand lässt sich weiter suchen", (await count(page, "plugin:updater|check")) === 1);
  await page.context().close();
}

// --- 9. Englisch ---
{
  const page = await start({ mode: "self", version: "9.9.9" }, { locale: "en-GB" });
  await card(page).waitFor({ timeout: 10000 });
  const text = await card(page).innerText();
  check("Englisch: Hinweis übersetzt", /Stemmly 9\.9\.9 is here/.test(text) && /Update now/.test(text) && !/ist da|Jetzt/.test(text), text.replace(/\n/g, " | "));
  await shot(page, "update-englisch");
  await page.context().close();
}

check("Keine Konsolenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
