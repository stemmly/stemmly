// Smoke-Test des Desktop-Frontends (vite --mode desktop) im Browser — ohne
// Rust: Die Tauri-IPC (`window.__TAURI_INTERNALS__`) wird nachgebildet, die
// Rust-Befehle arbeiten auf einem Fake-Dateisystem. Geprüft werden Öffnen,
// Fotos sichern, Speichern (Round-Trip, Sicherungsarchiv, Konflikt), externe Änderung,
// Medien-URLs, SVG-Export und „Zuletzt geöffnet".
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const PNG = readFileSync(new URL("../testdata/medien/foto.png", import.meta.url));
const GED_PATH = "/fake/ordner/musterfamilie.ged";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const originalBytes = readFileSync(GED);
// BOM bleibt als U+FEFF erhalten. Wie in einem frischen MyHeritage-Export
// verweisen drei Fotos auf Web-Adressen (für „Fotos sichern“).
const REMOTE = ["wegener-karl-1925.png", "diehl-elisabeth-1928.png", "wegener-heinrich-1894.png"];
let originalText = originalBytes.toString("utf8");
for (const f of REMOTE) originalText = originalText.replace(`FILE medien/musterfamilie/${f}`, `FILE https://media.example.org/export/${f}?token=abc`);
check("Testdatei hat UTF-8-BOM", originalText.charCodeAt(0) === 0xfeff);

// CHROMIUM_PATH: optional eigener Browser, falls `npx playwright install` fehlt.
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
page.on("dialog", (d) => {
  errors.push(`Browser-Dialog statt nativem Dialog: ${d.message()}`);
  d.accept();
});
const mediaRequests = [];
await page.route("**/__gedmedia/**", (route) => {
  mediaRequests.push(decodeURIComponent(new URL(route.request().url()).pathname.replace("/__gedmedia/", "")));
  route.fulfill({ status: 200, contentType: "image/png", body: PNG });
});
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: originalText });

const fake = (fn, arg) => page.evaluate(fn, arg);
const calls = (cmd) => fake((c) => window.__fake.calls.filter((x) => x.cmd === c), cmd);

// 1. Startbildschirm statt Login
await page.goto(BASE);
await page.getByRole("heading", { name: "Willkommen bei Stemmly" }).waitFor({ timeout: 15000 });
check("Startbildschirm (kein Login)", (await page.getByRole("button", { name: "Anmelden" }).count()) === 0);

// 2. Datei über Öffnen-Dialog laden
await fake((p) => window.__fake.dialogQueue.push(p), GED_PATH);
await action(page, "open-file").click();
await page.locator(".filename").waitFor({ timeout: 10000 });
const fn = await page.locator(".filename").innerText();
check("Datei geöffnet", /musterfamilie\.ged · 264 Personen/.test(fn), fn);
const titles = (await calls("plugin:window|set_title")).map((c) => c.args.value);
check("Fenstertitel gesetzt", titles.includes("musterfamilie.ged – Stemmly"), titles.at(-1));

// 3. Entfernte Fotos sichern
const rescueBtn = page.getByRole("button", { name: /Fotos sichern/ });
const rescueLabel = await rescueBtn.innerText();
check("Button „Fotos sichern“ mit Anzahl", /3 Fotos sichern/.test(rescueLabel), rescueLabel);
await rescueBtn.click();
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "plugin:dialog|message" && /gesichert/.test(c.args.message)));
const downloads = await calls("download_media");
check("download_media pro URL aufgerufen", downloads.length === 3, `${downloads.length}`);
check("Button verschwindet nach dem Sichern", (await page.getByRole("button", { name: /Fotos sichern/ }).count()) === 0);
check("Änderungsmarker gesetzt", (await page.locator(".dirty").count()) === 1);

// 4. Speichern (Strg+S): Round-Trip byte-genau bis auf die umgestellten Pfade, Kopie in Stemmly-Backups
await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "save_gedcom"));
await page.locator(".dirty").waitFor({ state: "detached", timeout: 5000 });
const [save1] = await calls("save_gedcom");
let expected = originalText;
for (const d of downloads) {
  const name = new URL(d.args.url).pathname.split("/").pop().replace(/[^\w.\-]/g, "_");
  expected = expected.replace(d.args.url, `medien/${name}`);
}
// Seit Plan 4.4 tragen geänderte Datensätze ein Änderungsdatum (CHAN) —
// ohne diese Blöcke muss der Text byte-genau dem Original entsprechen.
const withoutChan = (t) => t.replace(/\r?\n1 CHAN\r?\n2 DATE [^\r\n]*(\r?\n3 TIME [^\r\n]*)?(?=\r?\n)/g, "");
check("Gespeicherter Text = Original mit umgestellten Foto-Pfaden", withoutChan(save1.args.text) === withoutChan(expected));
const stamped = (t) => (t.match(/\n1 CHAN\r?\n2 DATE [^\r\n]*\r?\n3 TIME /g) ?? []).length;
check("Geänderte Datensätze mit Änderungsdatum (CHAN)", stamped(save1.args.text) === REMOTE.length && stamped(originalText) === 0, String(stamped(save1.args.text)));
check("BOM bleibt erhalten", save1.args.text.charCodeAt(0) === 0xfeff);
check("Erstes Speichern: Archiv + Stand-Prüfung", save1.args.archive?.mode === "auto" && save1.args.expectedStamp === "s1");
const archived = await fake(() => [...window.__fake.fs.keys()].filter((k) => k.startsWith("/fake/ordner/Stemmly-Backups/musterfamilie.ged__")));
check("Kopie im Archiv enthält Original", archived.length === 1 && (await fake((k) => window.__fake.fs.get(k), archived[0])) === originalText, archived.join(", "));

// 5. Medien werden über gedmedia: relativ zur Datei geladen
const photoPerson = await fake((p) => {
  const rec = window.__fake.fs
    .get(p)
    .split(/\r?\n(?=0 )/)
    .find((r) => / INDI\b/.test(r.split(/\r?\n/)[0]) && /\n\d FILE medien\//.test(r));
  const [given, surname] = /\n1 NAME ([^\r\n]*)/.exec(rec)[1].split("/");
  return { given: given.trim(), surname: surname.trim() };
}, GED_PATH);
// Datei schließen und über „Zuletzt geöffnet" erneut öffnen
await action(page, "home").click();
await page.getByRole("heading", { name: "Zuletzt geöffnet" }).waitFor({ timeout: 10000 });
check("„Zuletzt geöffnet“ enthält die Datei", (await page.getByRole("button", { name: /musterfamilie\.ged/ }).count()) === 1);
await page.getByRole("button", { name: /musterfamilie\.ged/ }).click();
await page.locator(".filename").waitFor();
await page.getByRole("button", { name: "Personen", exact: true }).click();
await page.locator("tr", { hasText: photoPerson.surname }).filter({ hasText: photoPerson.given }).first().click();
await page.waitForTimeout(1000);
check(
  "Foto über gedmedia: relativ zur Datei geladen",
  mediaRequests.some((r) => r.startsWith("medien/")) && (await page.locator("aside img").count()) > 0,
  `${mediaRequests[0] ?? "keine Anfrage"} (${photoPerson.given} ${photoPerson.surname})`,
);

// 6. Externe Änderung → Banner; Speichern → Konflikt-Rückfrage → Überschreiben mit Backup
await fake((p) => window.__fake.externalChange(p), GED_PATH);
await page.evaluate(() => window.dispatchEvent(new Event("focus")));
await page.getByText("Die Datei wurde außerhalb der App geändert.").waitFor({ timeout: 5000 });
check("Banner bei externer Änderung", true);
await page.keyboard.press("Control+s");
await page.waitForFunction(() => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length >= 3);
const saves = await calls("save_gedcom");
check(
  "Konflikt erkannt und nach Rückfrage ohne Prüfung überschrieben",
  saves.length === 3 && saves[2].args.expectedStamp === null,
  saves.map((s) => s.args.expectedStamp).join(", "),
);
const asks = (await calls("plugin:dialog|message")).map((c) => c.args.message);
check("Konflikt-Rückfrage auf Deutsch (Ja/Nein)", asks.some((m) => /außerhalb der App geändert/.test(m)));
await page.getByText("Die Datei wurde außerhalb der App geändert.").waitFor({ state: "detached", timeout: 5000 });
check("Banner nach Speichern weg", true);

// 7. SVG-Export über Speichern-Dialog
await gotoView(page, "Ahnentafel");
await fake(() => window.__fake.dialogQueue.push("/fake/ahnentafel.svg"));
await page.locator(".view-toolbar .menu > button").click();
await page.getByRole("menuitem", { name: "SVG exportieren" }).click();
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "write_text_file"));
const svg = await fake(() => window.__fake.fs.get("/fake/ahnentafel.svg"));
check("SVG-Export geschrieben", typeof svg === "string" && svg.startsWith("<svg"));

// 8. Schließen ohne Änderungen → Startbildschirm
await action(page, "home").click();
await page.getByRole("heading", { name: "Willkommen bei Stemmly" }).waitFor({ timeout: 5000 });
check("Zurück zum Startbildschirm", true);

check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
