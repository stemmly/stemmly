// Smoke-Test des Sicherungsarchivs (PLAN-ERWEITERUNGEN 18) im Desktop-Frontend
// mit nachgebildeter Tauri-IPC: Kopie vor der ersten Änderung des Tages,
// keine zweite am selben Tag, Kopie beim Überschreiben fremder Änderungen,
// Wächter gegen Datenverlust (geschützte Kopie), fehlgeschlagene Sicherung,
// Dialog „Sicherungen…“ mit Vergleich, Wiederherstellen, als Kopie öffnen,
// Abschalten mit Sicherheitshinweis.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { action, menuItem } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED_PATH = "/fake/ordner/familie.ged";
const ARCHIVE = "/fake/ordner/Stemmly-Backups/";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

// Kleine Familie: zwölf Personen ohne Verbindungen (erfundene Namen)
const NAMES = ["Anna", "Bernd", "Clara", "Dieter", "Emma", "Franz", "Greta", "Hugo", "Ida", "Jakob", "Karla", "Ludwig"];
const ORIGINAL =
  "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n2 FORM LINEAGE-LINKED\n1 CHAR UTF-8\n" +
  NAMES.map((n, i) => `0 @I${i + 1}@ INDI\n1 NAME ${n} /Probe/\n1 SEX ${i % 2 ? "M" : "F"}\n1 BIRT\n2 DATE ${1900 + i}\n`).join("") +
  "0 TRLR\n";

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
page.on("dialog", (d) => {
  errors.push(`Browser-Dialog statt nativem Dialog: ${d.message()}`);
  d.accept();
});
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: ORIGINAL, startupPath: GED_PATH });

const fake = (fn, arg) => page.evaluate(fn, arg);
const calls = (cmd) => fake((c) => window.__fake.calls.filter((x) => x.cmd === c), cmd);
const archive = () => fake((dir) => [...window.__fake.fs.keys()].filter((k) => k.startsWith(dir)).map((k) => k.slice(dir.length)).sort(), ARCHIVE);
const asks = async () => (await calls("plugin:dialog|message")).map((c) => c.args.message);

/** Löscht eine Person über das Detailpanel (Rückfrage beantwortet die Attrappe mit Ja). */
async function deletePerson(given) {
  await page.getByRole("button", { name: "Personen", exact: true }).click();
  await page.locator("tr", { hasText: given }).first().click();
  await page.locator("aside").getByRole("button", { name: "Bearbeiten", exact: true }).click();
  await page.locator("aside").getByRole("button", { name: new RegExp(`${given} .*löschen…`) }).click();
  await page.locator("tr", { hasText: given }).waitFor({ state: "detached", timeout: 5000 });
}

/** Speichert mit Strg+S und wartet auf den n-ten Aufruf von save_gedcom. */
async function save(n) {
  await page.keyboard.press("Control+s");
  await page.waitForFunction((k) => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length >= k, n, { timeout: 5000 });
  await page.waitForTimeout(200);
  return (await calls("save_gedcom"))[n - 1];
}

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });
check("Datei geöffnet", /12 Personen/.test(await page.locator(".filename").innerText()));

// 1. Erste Änderung des Tages: Kopie des Originals
await deletePerson("Ludwig");
const s1 = await save(1);
check("Speichern im Modus „auto“ mit Ortszeit", s1.args.archive.mode === "auto" && /^\d{4}-\d{2}-\d{2}_\d{4}$/.test(s1.args.archive.now), JSON.stringify(s1.args.archive));
let files = await archive();
check("Kopie in Stemmly-Backups angelegt", files.length === 1 && /^familie\.ged__\d{4}-\d{2}-\d{2}_\d{4}\.ged$/.test(files[0]), files.join(", "));
check("Kopie enthält den Stand vor der Änderung", (await fake((p) => window.__fake.fs.get(p), ARCHIVE + files[0])) === ORIGINAL);

// 2. Zweite Änderung am selben Tag: keine weitere Kopie
await deletePerson("Karla");
await save(2);
check("Am selben Tag keine zweite Kopie", (await archive()).length === 1);

// 3. Fremde Änderung überschreiben: immer sichern
await fake((p) => window.__fake.externalChange(p), GED_PATH);
await page.evaluate(() => window.dispatchEvent(new Event("focus")));
await page.getByText("Die Datei wurde außerhalb der App geändert.").waitFor({ timeout: 5000 });
await deletePerson("Jakob");
await save(4); // 3 = Konflikt, 4 = Überschreiben ohne Prüfung
check("Beim Überschreiben fremder Änderungen gesichert", (await archive()).length === 2);

// 4. Wächter: fünf von neun Personen gelöscht → Rückfrage und geschützte Kopie
for (const given of ["Ida", "Hugo", "Greta", "Franz", "Emma"]) await deletePerson(given);
const s5 = await save(5);
check("Wächter fragt nach", (await asks()).some((m) => /fehlen viele Einträge/.test(m) && /Personen: 9 → 4/.test(m)), (await asks()).at(-1));
check("Speichern mit geschützter Kopie", s5.args.archive.keep === true && (await archive()).some((f) => f.endsWith("__keep.ged")), (await archive()).join(", "));

// 5. Sicherung schlägt fehl → Rückfrage, dann ohne Sicherung
await fake(() => (window.__fake.backupFails = true));
await deletePerson("Dieter");
const s7 = await save(7);
check("Rückfrage bei fehlgeschlagener Sicherung", (await asks()).some((m) => /Sicherungskopie konnte nicht angelegt werden/.test(m)));
check("Danach ohne Sicherung gespeichert", s7.args.archive.mode === "skip" && (await page.locator(".dirty").count()) === 0);
await fake(() => (window.__fake.backupFails = false));

// 6. Dialog „Sicherungen…“: Liste, Vergleich, Wiederherstellen
await menuItem(page, "Sicherungen…");
const dialog = page.getByRole("dialog");
await dialog.locator("[data-backups-list]").waitFor({ timeout: 5000 });
const entries = dialog.locator("[data-backup]");
check("Dialog listet die Kopien", (await entries.count()) === 3, String(await entries.count()));
check("Geschützte Kopie gekennzeichnet", (await dialog.locator(".badge", { hasText: "geschützt" }).count()) === 1);
await entries.last().click(); // die älteste: Original
await dialog.locator("[data-backup-summary]").waitFor({ timeout: 5000 });
check("Personenzahl der Kopie", /12 Personen/.test(await dialog.locator("[data-backup-persons]").innerText()));
const summary = await dialog.locator("[data-backup-summary]").innerText();
check("Vergleich mit dem aktuellen Stand", /9 Personen gelöscht/.test(summary), summary);
await dialog.locator("[data-action='backup-restore']").click();
await page.locator(".banner.notice").waitFor({ timeout: 5000 });
check("Wiederhergestellt: Datei = Original", (await fake((p) => window.__fake.fs.get(p), GED_PATH)) === ORIGINAL);
check("Wiederhergestellt: App zeigt den Stand", /12 Personen/.test(await page.locator(".filename").innerText()));
check("Vorher geschützt gesichert", (await archive()).filter((f) => f.endsWith("__keep.ged")).length === 2, (await archive()).join(", "));

// 7. Abschalten nur mit Sicherheitshinweis; dann Modus „off“
await action(page, "settings").click();
await page.locator("[data-setting='auto-backup']").uncheck();
check("Sicherheitshinweis beim Abschalten", (await asks()).some((m) => /wirklich ausschalten/.test(m)));
check("Einstellung aus", !(await page.locator("[data-setting='auto-backup']").isChecked()));
await page.keyboard.press("Escape");
await deletePerson("Clara");
const s8 = await save(8);
check("Abgeschaltet: Modus „off“", s8.args.archive.mode === "off");

// 8. Als Kopie öffnen: Datei bleibt unverändert, Kopie ohne Pfad
await menuItem(page, "Sicherungen…");
await dialog.locator("[data-action='backup-turn-on']").click();
check("Einschalten im Dialog", (await dialog.locator("[data-action='backup-turn-on']").count()) === 0);
const before = await fake((p) => window.__fake.fs.get(p), GED_PATH);
await entries.first().click();
await dialog.locator("[data-action='backup-open-copy']").click();
await page.locator(".banner.notice").waitFor({ timeout: 5000 });
check("Kopie geöffnet (Hinweis)", /Kopie vom .* geöffnet/.test(await page.locator(".banner.notice").innerText()));
check("Datei unverändert", (await fake((p) => window.__fake.fs.get(p), GED_PATH)) === before);
await page.locator("header.topbar .menu > button").click();
check("Kopie hat keine Sicherungen", (await page.getByRole("menuitem", { name: "Sicherungen…" }).count()) === 0);
await page.keyboard.press("Escape");

check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
