// Smoke-Test Ordnung im Medien-Ordner (PLAN-ERWEITERUNGEN 21, Desktop-Frontend
// mit nachgebildeter Tauri-IPC): Ablage festlegen, Vorschlag beim Hinzufügen,
// Medien sortieren (Vorschau, ändern, abwählen, Reihenfolge der Schritte,
// Fehler in jedem Schritt), Rückweg, wiederhergestellte Sicherung, Quelle,
// Weitergabe ohne Namen Lebender.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> für Bildschirmfotos, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const DIR = "/fake/ordner/";
const GED_PATH = `${DIR}musterfamilie.ged`;
const SHOTS = process.env.SHOTS;
const SAMPLE = fileURLToPath(new URL("../testdata/musterfamilie.ged", import.meta.url));
const crlf = (s) => s.replaceAll("\n", "\r\n");

// Karls Geburt mit Scan am Zitat; einige Fotos liegen wie bei den meisten direkt in `medien`
const GED = readFileSync(SAMPLE, "utf8")
  .replace(crlf("3 PAGE Nr. 119/1925\n3 QUAY 3\n"), crlf("3 PAGE Nr. 119/1925\n3 QUAY 3\n3 OBJE\n4 FILE medien/scan0815.jpg\n"))
  .replace("medien/musterfamilie/wegener-karl-1925.png", "medien/karl.png")
  .replace("medien/musterfamilie/diehl-elisabeth-1928.png", "medien/elisabeth.png")
  .replace("medien/musterfamilie/wegener-jonas-1984.png", "medien/jonas-wegener.png");
if (!GED.includes("scan0815") || !GED.includes("medien/karl.png")) throw new Error("Testdaten nicht eingefügt");
const FILES = [...new Set([...GED.matchAll(/ FILE (medien\/\S+)/g)].map((m) => m[1]))];

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("console", (m) => m.type() === "error" && !/404 \(Not Found\)/.test(m.text()) && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: GED, startupPath: GED_PATH });
await page.addInitScript(([dir, files]) => {
  for (const f of files) window.__fake.fs.set(dir + f, "x");
  window.__fake.fs.set("/home/ida/Oma Käthe.jpg", "x");
  window.__fake.fs.set("/home/ida/Brief.pdf", "x");
  window.__fake.fs.set(`${dir}zweig.ged`, "0 HEAD\n0 TRLR\n");
}, [DIR, FILES]);
await serveMedia(page, SAMPLE);
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const calls = (cmd) => page.evaluate((c) => window.__fake.calls.filter((x) => x.cmd === c).map((x) => x.args), cmd);
const has = (f) => page.evaluate((p) => window.__fake.fs.has(p), DIR + f);
const disk = () => page.evaluate((p) => window.__fake.fs.get(p), GED_PATH);
const mediaFiles = () => page.evaluate((d) => [...window.__fake.fs.keys()].filter((k) => k.startsWith(`${d}medien/`) && !k.endsWith(".csv")).sort(), DIR);
const dialog = page.getByRole("dialog").last();
const openPerson = async (name) => {
  await page.keyboard.press("Control+k");
  await page.keyboard.type(name);
  await page.locator("[role='option']").filter({ hasText: name }).first().click();
  await page.locator("aside h2").filter({ hasText: name }).waitFor();
};
const openSort = async () => {
  await gotoView(page, "photos");
  await page.locator("[data-action='media-sort']").click();
  await dialog.locator("[data-tab='move'], [data-action='media-rules'], [data-action='media-sort-save']").first().waitFor();
};

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });

// --- Ohne Regel: alles wie bisher ---
await openSort();
check("Ohne Regel: erst Ablage festlegen", (await dialog.locator("[data-action='media-rules']").count()) === 1 && (await dialog.locator("[data-action='media-sort-apply']").count()) === 0);

// --- Ablage festlegen ---
await dialog.locator("[data-action='media-rules']").click();
await dialog.locator("[data-example]").waitFor();
const example = () => dialog.locator("[data-example]").innerText();
check("Beispiel aus dem eigenen Stammbaum", /^medien\/(kirchenbuch\/[a-z-]+|standesamt)\/\d{4}-\d{2}-\d{2}_\S+_(Taufe|Geburt)_\S+\.jpg$/.test(await example()), await example());
await dialog.locator("[data-template='flat']").check();
check("Vorlage wirkt sofort auf das Beispiel", /^medien\/\d{4}/.test(await example()));
await dialog.locator("[data-template='source']").check();
await dialog.locator("[data-part='date'] button").last().click();
check("Reihenfolge der Bausteine änderbar", !/\/\d{4}-\d{2}-\d{2}_/.test(await example()), await example());
await dialog.locator("[data-part='date'] button").first().click();
await dialog.locator("[data-folder='photos']").fill("Bilder: alt");
await dialog.locator("[data-folder='photos']").blur();
check("Ordnername wird bereinigt", (await dialog.locator("[data-folder='photos']").inputValue()) === "Bilder-alt");
await dialog.locator("[data-folder='photos']").fill("bilder");
await dialog.locator("[data-folder='photos']").blur();
await shot("ablage-festlegen");
let a11y = await findA11yProblems(page);
check("Barrierefreiheit: Ablage", a11y.length === 0, a11y.join("; "));
await dialog.locator("[data-action='media-rules-save']").click();
await page.getByRole("dialog").waitFor({ state: "detached" });
const settings = await page.evaluate((p) => JSON.parse(window.__fake.fs.get(`${p}.stemmly.json`)), GED_PATH);
check("Regel in der Begleitdatei", settings.media.template === "source" && settings.media.folders.photos === "bilder", JSON.stringify(settings.media.pattern));

// --- Vorschlag beim Hinzufügen ---
await openPerson("Karl Wegener");
await page.locator("aside [data-action='edit'], aside button").filter({ hasText: "Bearbeiten" }).first().click();
await page.evaluate(() => window.__fake.dialogQueue.push(["/home/ida/Oma Käthe.jpg", "/home/ida/Brief.pdf"]));
await page.locator("aside button").filter({ hasText: /Foto.*hinzufügen|Datei.*hinzufügen/ }).first().click();
await dialog.locator("[data-place]").first().waitFor();
const place = (name) => dialog.locator(`[data-place='${name}'] input`);
check("Vorschlag für Foto und Dokument", (await place("Oma Käthe.jpg").inputValue()) === "bilder/oJ_Wegener_Karl_Foto.jpg" && /^dokumente\/oJ_Wegener_Karl_Dokument\.pdf$/.test(await place("Brief.pdf").inputValue()), `${await place("Oma Käthe.jpg").inputValue()} · ${await place("Brief.pdf").inputValue()}`);
const accept = dialog.locator("[data-action='media-place']");
for (const [value, why] of [["../x.jpg", "Pfad nach außen"], ["bilder/x.png", "andere Endung"], ["karl.png", "belegt/Endung"], ["a/b/c/x.jpg", "zu tief"], ["con.jpg", "reserviert"]]) {
  await place("Oma Käthe.jpg").fill(value);
  check(`Abgelehnt: ${why}`, (await accept.isDisabled()) && (await dialog.locator("[role='alert']").count()) === 1);
}
await place("Oma Käthe.jpg").fill("bilder/oJ_Wegener_Karl_mit-Kaethe.jpg");
await shot("ablage-vorschlag");
await accept.click();
await page.getByRole("dialog").waitFor({ state: "detached" });
const imports = (await calls("import_media")).slice(-2).map((c) => c.target);
check("Dateien landen am gewählten Ort", imports[0] === "medien/bilder/oJ_Wegener_Karl_mit-Kaethe.jpg" && imports[1] === "medien/dokumente/oJ_Wegener_Karl_Dokument.pdf", imports.join(", "));
await page.evaluate(() => window.__fake.dialogQueue.push(["/home/ida/Brief.pdf"]));
await page.locator("aside button").filter({ hasText: /Foto.*hinzufügen|Datei.*hinzufügen/ }).first().click();
await dialog.locator("[data-place]").first().waitFor();
check("Belegter Name wird umgangen", (await place("Brief.pdf").inputValue()) === "dokumente/oJ_Wegener_Karl_Dokument_2.pdf");
await dialog.getByRole("button", { name: "Abbrechen" }).click();
check("Abbrechen fügt nichts hinzu", (await calls("import_media")).length === 2);

// --- Sortieren: nur gespeichert ---
await openSort();
check("Ungespeichert: erst speichern", (await dialog.locator("[data-action='media-sort-apply']").count()) === 0);
await dialog.locator("[data-action='media-sort-save']").click();
await dialog.locator("[data-tab='move']").waitFor();
const row = (key) => dialog.locator(`[data-row='${key}']`);
const target = (key) => row(key).locator("input[type='text']").inputValue();
check("Scan → Standesamt, Name aus dem Ereignis", /^standesamt\/1925-\d\d-\d\d_Wegener_Karl\S*_Geburt_Standesamt-\S+\.jpg$/.test(await target("medien/scan0815.jpg")), await target("medien/scan0815.jpg"));
check("Foto → Bilder", (await target("medien/karl.png")) === "bilder/oJ_Wegener_Karl_Foto.png", await target("medien/karl.png"));
check("Hinweis auf weiteren Stammbaum im Ordner", /zweig\.ged/.test(await dialog.locator("[data-other-trees]").innerText()));
await shot("medien-sortieren");
a11y = await findA11yProblems(page);
check("Barrierefreiheit: Sortieren", a11y.length === 0, a11y.join("; "));
await dialog.locator("[data-tab='ok']").click();
check("Neue Dateien sind schon richtig", (await row("medien/bilder/oJ_Wegener_Karl_mit-Kaethe.jpg").count()) === 1);
await dialog.locator("[data-tab='unclear']").click();
check("Eigener Ordner gilt als unklar und ist nicht ausgewählt", /eigenen Ordner/.test(await dialog.locator("[data-rows='unclear'] li").first().innerText()) && (await dialog.locator("[data-rows='unclear'] input:checked").count()) === 0);
await dialog.locator("[data-tab='move']").click();
await row("medien/jonas-wegener.png").locator("input[type='checkbox']").uncheck();
await row("medien/elisabeth.png").locator("input[type='text']").fill("bilder/oJ_Wegener_Karl_Foto.png");
const apply = dialog.locator("[data-action='media-sort-apply']");
check("Zwei Dateien mit gleichem Ziel: gesperrt", await apply.isDisabled());
await row("medien/elisabeth.png").locator("input[type='text']").fill("bilder/elisabeth.png");

// --- Fehler: nichts darf sich ändern ---
const before = { files: await mediaFiles(), ged: await disk() };
const unchanged = async () => JSON.stringify(await mediaFiles()) === JSON.stringify(before.files) && (await disk()) === before.ged;
await page.evaluate(() => (window.__fake.moveFails = "copy"));
await apply.click();
await dialog.locator("[role='alert']").waitFor();
check("Kopieren scheitert: alles wie zuvor, mit Meldung", (await unchanged()) && /nichts verschoben: Datenträger voll/.test(await dialog.locator("[role='alert']").innerText()));
await page.evaluate(() => {
  window.__fake.moveFails = null;
  window.__fake.backupFails = true;
});
await apply.click();
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "media_discard"));
await apply.and(page.locator(":enabled")).waitFor();
check("Sicherung scheitert: Kopien zurückgenommen, nichts gespeichert", await unchanged());
await page.evaluate(() => (window.__fake.backupFails = false));

// --- Sortieren ---
await page.evaluate(() => (window.__fake.calls.length = 0));
const scanTarget = `medien/${await target("medien/scan0815.jpg")}`;
await apply.click();
await page.getByRole("dialog").waitFor({ state: "detached" });
const order = await page.evaluate(() => window.__fake.calls.map((c) => c.cmd).filter((c) => /^(media_copy|save_gedcom|media_finish)$/.test(c)));
check("Reihenfolge: kopieren, speichern, entfernen", order.join() === "media_copy,save_gedcom,media_finish", order.join());
const archive = (await calls("save_gedcom"))[0].archive;
check("Geschützte Sicherung vorher", archive.keep && archive.mode === "auto");
const sorted = await disk();
check("Verweise und Dateien am neuen Ort", sorted.includes(scanTarget) && !sorted.includes("scan0815") && (await has(scanTarget)) && !(await has("medien/scan0815.jpg")) && (await has("medien/bilder/elisabeth.png")));
check("Abgewähltes bleibt", sorted.includes("medien/jonas-wegener.png") && (await has("medien/jonas-wegener.png")));
check("Nur Pfade geändert", sorted.replaceAll("\r\n", "\n").split("\n").length === before.ged.replaceAll("\r\n", "\n").split("\n").length);
await page.keyboard.press("Control+z");
check("Strg+Z geht nicht hinter das Sortieren zurück", (await page.locator("[data-action='undo']:enabled").count()) === 0);

// --- Alte Sicherung wiederherstellen: Verweise anpassen ---
await page.keyboard.press("Control+k");
await page.keyboard.type("Sicherungen");
await page.locator("[role='option']").first().click();
await dialog.locator("li button, [role='option'], .items button").first().click();
await dialog.getByRole("button", { name: /Wiederherstellen/ }).click();
await page.getByRole("dialog").waitFor({ state: "detached" });
await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "plugin:dialog|message" && /vor dem Sortieren/.test(c.args.message)));
await page.locator("[data-action='save']:enabled").first().click();
await page.waitForFunction(([p, t]) => window.__fake.fs.get(p).includes(t), [GED_PATH, scanTarget]);
check("Wiederhergestellte Sicherung: Verweise folgen den Dateien", !(await disk()).includes("scan0815"));

// --- Rückgängig machen ---
await openSort();
await dialog.locator("[data-action='media-sort-undo']").click();
await page.getByRole("dialog").waitFor({ state: "detached" });
const back = await disk();
check("Rückgängig: alte Pfade und Dateien", back.includes("medien/scan0815.jpg") && back.includes("medien/elisabeth.png") && (await has("medien/scan0815.jpg")) && !(await has(scanTarget)));
await openSort();
check("Danach nichts mehr rückgängig zu machen", (await dialog.locator("[data-action='media-sort-undo']").count()) === 0);

// --- Abbruch nach dem Speichern: Stammbaum stimmt, alte Dateien liegen doppelt ---
await page.evaluate(() => (window.__fake.moveFails = "finish"));
await apply.click();
await page.getByRole("dialog").waitFor({ state: "detached" });
check("Entfernen scheitert: neue Pfade gelten, alte Datei bleibt", (await disk()).includes(scanTarget) && (await has(scanTarget)) && (await has("medien/scan0815.jpg")));

// --- Quelle: Ordner und Kurzname ---
await gotoView(page, "sources");
await page.locator(".items button").filter({ hasText: "Evangelisches Kirchenbuch Hungen, Taufen" }).click();
const folder = page.locator("[data-field='source-folder']");
check("Vorschlag an der Quelle", (await folder.getAttribute("placeholder")) === "kirchenbuch/hungen-ev", await folder.getAttribute("placeholder"));
await folder.fill("Kirchenbuch / Hungen Stadt");
await folder.blur();
check("Eigener Ordner wird bereinigt gespeichert", (await folder.inputValue()) === "Kirchenbuch/Hungen-Stadt");
await shot("ablage-quelle");

// --- Weitergabe: keine Namen Lebender in Dateinamen ---
await page.locator("[data-action='export']").first().click();
await page.evaluate(() => window.__fake.dialogQueue.push("/home/ida/weitergabe.ged"));
await dialog.getByRole("button", { name: /Speichern|Exportieren/ }).last().click();
await page.waitForFunction(() => window.__fake.fs.has("/home/ida/weitergabe.ged"));
const shared = await page.evaluate(() => window.__fake.fs.get("/home/ida/weitergabe.ged"));
check("Weitergabe nennt Lebende auch nicht im Dateinamen", !/jonas/i.test(shared) && /FILE medien\//.test(shared));

check("Keine Fehler in der Konsole", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures ? `\n${failures} Prüfung(en) fehlgeschlagen` : "\nAlles in Ordnung");
process.exit(failures ? 1 : 0);
