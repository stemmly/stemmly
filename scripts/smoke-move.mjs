// Smoke-Test der Umzugshilfe (Startbildschirm → „Umzug von MyHeritage,
// Ancestry …“) im Browser mit nachgebildeter Tauri-IPC:
//   a) MyHeritage: Anleitung, Umzugsbericht, neue Datei, Fotos sichern, Abschluss
//   b) Ancestry: Hinweis „keine Fotos“, kein Foto-Schritt, Datei byte-gleich
//   c) andere Kodierung (ANSI) und Gramps-XML: Umwandlung, neue Datei in UTF-8
//   d) Abbruch in den Dialogen, falsche Datei, gleiche Datei als Ziel
//   e) Fotos: fehlgeschlagene Downloads, „Erneut versuchen“, „Später“
//   f) englische Oberfläche: englische Menünamen in den Anleitungen
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri } from "./lib/fake-tauri.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";
import { action } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const testdata = (name) => new URL(`../testdata/${name}`, import.meta.url);

const MYHERITAGE_URL =
  "https://www.myheritage.com/help/en/articles/12851866-how-do-i-download-export-a-gedcom-file-of-my-family-tree-from-my-family-site";
const ANCESTRY_URL = "https://help-redir.ancestry.com/hc/en-ca/articles/53933352542867-Uploading-and-Downloading-Trees";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

// Wie in einem frischen MyHeritage-Export verweisen drei Fotos auf Web-Adressen.
const REMOTE = ["wegener-karl-1925.png", "diehl-elisabeth-1928.png", "wegener-heinrich-1894.png"];
let mhText = readFileSync(testdata("musterfamilie.ged"), "utf8");
for (const f of REMOTE) mhText = mhText.replace(`FILE medien/musterfamilie/${f}`, `FILE https://media.example.org/export/${f}?token=abc`);
const ancestryText = readFileSync(testdata("ancestry-beispiel.ged"), "utf8");
const grampsText = readFileSync(testdata("gramps-beispiel.gramps.xml"), "utf8");
const ansiBytes = [...readFileSync(testdata("ansi.ged"))];

const MH_PATH = "/fake/downloads/musterfamilie-export.ged";
const ANCESTRY_PATH = "/fake/downloads/Familie Hartmann.ged";
const ANSI_PATH = "/fake/downloads/ansi.ged";
const GRAMPS_PATH = "/fake/downloads/gramps-beispiel.gramps";
const LETTER_PATH = "/fake/downloads/brief.ged";

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const allErrors = [];

/** Neue Seite mit eigenem Fake-Dateisystem; öffnet die Umzugshilfe vom Startbildschirm aus. */
async function start(label, { gedPath, gedText, gedBytes = null, files = {}, locale = "de-DE" }) {
  const page = await (await browser.newContext({ locale, viewport: { width: 1280, height: 860 } })).newPage();
  page.on("console", (m) => m.type() === "error" && allErrors.push(`${label}: ${m.text()}`));
  page.on("pageerror", (e) => allErrors.push(`${label}: ${e}`));
  page.on("dialog", (d) => {
    allErrors.push(`${label}: Browser-Dialog statt nativem Dialog: ${d.message()}`);
    d.accept();
  });
  await page.addInitScript(installFakeTauri, { gedPath, gedText, gedBytes });
  await page.goto(BASE);
  await action(page, "move").waitFor({ timeout: 15000 });
  await page.evaluate((f) => {
    for (const [path, text] of Object.entries(f)) window.__fake.fs.set(path, text);
  }, files);
  await action(page, "move").click();
  await page.getByRole("dialog").waitFor({ timeout: 5000 });
  return page;
}

/** Bedienhilfen für eine Seite. */
function wizard(page) {
  const fake = (fn, arg) => page.evaluate(fn, arg);
  return {
    fake,
    calls: (cmd) => fake((c) => window.__fake.calls.filter((x) => x.cmd === c), cmd),
    queue: (path) => fake((p) => window.__fake.dialogQueue.push(p), path),
    fsGet: (path) => fake((p) => window.__fake.fs.get(p), path),
    fsHas: (path) => fake((p) => window.__fake.fs.has(p), path),
    dialog: page.getByRole("dialog"),
    step: () => page.locator(".step").getAttribute("data-step"),
    subtitle: () => page.locator(".dialog .subtitle").innerText(),
    next: action(page, "move-next"),
    report: page.locator("[data-report]"),
    line: (name) => page.locator(`[data-report-line='${name}']`).first(),
    alert: page.getByRole("dialog").getByRole("alert"),
    /** Wählt die Herkunft und geht bis zum Schritt „Datei“. */
    async toFileStep(origin) {
      await page.locator(`[data-origin='${origin}']`).click();
      await action(page, "move-next").click();
      await page.locator(".step[data-step='download']").waitFor();
      await action(page, "move-next").click();
      await page.locator(".step[data-step='file']").waitFor();
    },
    /** Wählt im Schritt „Datei“ eine Datei und wartet auf den Umzugsbericht. */
    async pick(path) {
      await fake((p) => window.__fake.dialogQueue.push(p), path);
      await action(page, "move-pick").click();
      await page.locator("[data-report]").waitFor({ timeout: 10000 });
    },
    /** Geht vom Bericht zum Schritt „Speicherort“ und legt die neue Datei an. */
    async saveAs(path) {
      await action(page, "move-next").click();
      await page.locator(".step[data-step='save']").waitFor();
      await fake((p) => window.__fake.dialogQueue.push(p), path);
      await action(page, "move-save").click();
      await page.waitForFunction((p) => window.__fake.fs.has(p), path, { timeout: 5000 });
    },
  };
}

// ---------------------------------------------------------------------------
// a) MyHeritage-Weg (mit d: Abbruch in den Dialogen, falsche Datei)
// ---------------------------------------------------------------------------
{
  const NEW_PATH = "/fake/stammbaum/Wegener.ged";
  const page = await start("a", { gedPath: MH_PATH, gedText: mhText, files: { [LETTER_PATH]: "Liebe Tante Erna,\nanbei die Fotos vom Familienfest.\n" } });
  const w = wizard(page);
  const a11y = [];
  const audit = async (where) => a11y.push(...(await findA11yProblems(page)).map((p) => `${where}: ${p}`));

  // Schritt 1: Herkunft
  check("a: Dialog „Umzug zu Stemmly“ mit vier Wegen", (await page.getByRole("dialog", { name: "Umzug zu Stemmly" }).count()) === 1 && (await page.locator("[data-origin]").count()) === 4);
  check("a: Hinweis „Stemmly arbeitet mit einer Kopie“", (await w.dialog.innerText()).includes("bleibt beim bisherigen Anbieter unverändert"));
  check("a: „Weiter“ erst nach der Wahl", await w.next.isDisabled());
  await audit("Herkunft");
  await page.locator("[data-origin='myheritage']").click();
  check("a: Wahl ist markiert", (await page.locator("[data-origin='myheritage']").getAttribute("aria-pressed")) === "true");
  check("a: MyHeritage hat sechs Schritte", (await w.subtitle()) === "Schritt 1 von 6", await w.subtitle());

  // Schritt 2: Anleitung
  await w.next.click();
  await page.locator(".step[data-step='download']").waitFor();
  check("a: Fokus liegt nach dem Schrittwechsel auf der Überschrift", await page.evaluate(() => document.activeElement?.tagName === "H3"));
  const guide = await page.locator("[data-guide='myheritage'] li").allInnerTexts();
  check(
    "a: Anleitung für MyHeritage",
    guide.length === 5 && guide[1].includes("„Stammbäume verwalten“") && guide[2].includes("„In GEDCOM exportieren“") && guide[4].includes("E-Mail"),
    `${guide.length} Schritte`,
  );
  const downloadText = await w.dialog.innerText();
  check("a: Hinweis auf ablaufende Foto-Adressen", downloadText.includes("Internetadressen, die nach einiger Zeit ablaufen"));
  check("a: Stand der Anleitung genannt", downloadText.includes("Stand Dezember 2026; die Bezeichnungen können dort leicht abweichen."));
  await action(page, "move-guide").click();
  await page.waitForFunction(() => window.__fake.opened.length > 0);
  check("a: offizielle Anleitung im Browser geöffnet", (await w.fake(() => window.__fake.opened))[0] === MYHERITAGE_URL);
  await audit("Anleitung");

  // Schritt 3: Datei — Abbruch, falsche Datei, fehlende Datei, richtige Datei
  await w.next.click();
  await page.locator(".step[data-step='file']").waitFor();
  check("a: „Weiter“ erst nach gelesener Datei", await w.next.isDisabled());
  await action(page, "move-pick").click();
  await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "plugin:dialog|open"));
  await page.waitForTimeout(200);
  check("d: Abbruch im Öffnen-Dialog lässt den Schritt offen", (await w.step()) === "file" && (await w.report.count()) === 0 && (await w.alert.count()) === 0);

  await w.queue(LETTER_PATH);
  await action(page, "move-pick").click();
  await w.alert.waitFor({ timeout: 5000 });
  const wrong = await w.alert.innerText();
  check("d: falsche Datei → verständliche Meldung", wrong.includes("keine Stammbaum-Datei, die Stemmly lesen kann") && (await w.report.count()) === 0, wrong);
  check("d: „Weiter“ bleibt gesperrt", await w.next.isDisabled());

  await w.queue("/fake/downloads/gibt-es-nicht.ged");
  await action(page, "move-pick").click();
  await page.waitForFunction(() => /konnte nicht gelesen werden/.test(document.querySelector("[role=dialog] [role=alert]")?.textContent ?? ""));
  check("d: fehlende Datei → Meldung", /Datei nicht gefunden/.test(await w.alert.innerText()), await w.alert.innerText());

  await w.pick(MH_PATH);
  check("a: Meldung verschwindet nach gelesener Datei", (await w.alert.count()) === 0);
  const counts = await page.locator("[data-report-counts]").innerText();
  check("a: Bericht nennt 264 Personen", counts === "264 Personen, 81 Familien, 29 Quellen", counts);
  check("a: Bericht nennt die Herkunft", (await w.line("origin").innerText()).includes("Herkunft: MyHeritage"), await w.line("origin").innerText());
  check("a: kein Hinweis auf abweichende Herkunft", (await page.locator("[data-report-line='origin-hint']").count()) === 0);
  const remoteLine = await w.line("remote-photos").innerText();
  check("a: Bericht nennt 3 Fotos im Internet", remoteLine === "3 Fotos liegen noch im Internet und werden gleich gesichert.", remoteLine);
  check("a: unlesbare Datumsangaben", /^3 Datumsangaben kann Stemmly nicht lesen/.test(await w.line("invalid-dates").innerText()));
  const vendor = await w.line("vendor").innerText();
  check("a: Herstellerangaben bleiben erhalten", vendor === "Angaben, die Stemmly nicht kennt (z. B. von MyHeritage: _UPD), bleiben in der Datei erhalten.", vendor);
  check("a: Datei wurde nur gelesen", (await w.calls("save_gedcom")).length === 0 && (await page.locator(".filename").count()) === 0);
  await audit("Bericht");

  // Schritt 4: Speicherort — Abbruch, gleiche Datei, neue Datei
  await w.next.click();
  await page.locator(".step[data-step='save']").waitFor();
  check("a: Erklärung zum Speicherort", /Ordner „medien“/.test(await w.dialog.innerText()) && /„musterfamilie-export\.ged“ bleibt unverändert/.test(await w.dialog.innerText()));
  await action(page, "move-save").click();
  await page.waitForFunction(() => window.__fake.calls.some((c) => c.cmd === "plugin:dialog|save"));
  await page.waitForTimeout(200);
  check("d: Abbruch im Speichern-Dialog lässt den Schritt offen", (await w.step()) === "save" && (await w.alert.count()) === 0 && (await w.calls("save_gedcom")).length === 0);
  const suggested = (await w.calls("plugin:dialog|save"))[0].args.options.defaultPath;
  check("a: Vorschlag für den Dateinamen", suggested === "musterfamilie-export.ged", suggested);

  await w.queue(MH_PATH);
  await action(page, "move-save").click();
  await w.alert.waitFor({ timeout: 5000 });
  check("d: heruntergeladene Datei ist als Ziel gesperrt", /anderen Namen oder Ordner/.test(await w.alert.innerText()) && (await w.calls("save_gedcom")).length === 0);
  await audit("Speicherort");

  await w.queue(NEW_PATH);
  await action(page, "move-save").click();
  await page.locator(".step[data-step='photos']").waitFor({ timeout: 10000 });
  check("a: neue Datei im Dateisystem, gleich der heruntergeladenen", (await w.fsGet(NEW_PATH)) === mhText);
  check("a: Stammbaum ist geöffnet", /Wegener\.ged · 264 Personen/.test(await page.locator(".filename").innerText()), await page.locator(".filename").innerText());
  check("a: kein Zurück mehr, sobald der Stammbaum angelegt ist", (await w.dialog.getByRole("button", { name: "Zurück" }).count()) === 0);

  // Schritt 5: Fotos sichern
  check("a: Foto-Schritt ist Schritt 5 von 6", (await w.subtitle()) === "Schritt 5 von 6", await w.subtitle());
  check("a: „Später“ wird angeboten", (await action(page, "move-later").count()) === 1);
  await audit("Fotos");
  await action(page, "move-rescue").click();
  await page.locator("[data-rescued]").waitFor({ timeout: 10000 });
  const bar = page.getByRole("progressbar");
  check(
    "a: Fortschrittsbalken „3 von 3“",
    (await bar.getAttribute("aria-valuenow")) === "3" && (await bar.getAttribute("aria-valuemax")) === "3" && (await page.locator("[data-progress]").innerText()) === "3 von 3",
  );
  check("a: Ergebnis „3 Fotos gesichert“", /3 Fotos gesichert/.test(await page.locator("[data-rescued]").innerText()), await page.locator("[data-rescued]").innerText());
  const downloads = await w.calls("download_media");
  check("a: drei Downloads neben die neue Datei", downloads.length === 3 && downloads.every((d) => d.args.gedPath === NEW_PATH), `${downloads.length}`);
  const saved = await w.fsGet(NEW_PATH);
  check(
    "a: Verweise in der gespeicherten Datei auf medien/… umgestellt",
    !/FILE https?:/.test(saved) && REMOTE.every((f) => saved.includes(`FILE medien/${f}`)),
  );
  check("a: automatisch gespeichert", (await page.locator(".dirty").count()) === 0 && (await page.getByRole("button", { name: /Fotos sichern/ }).count()) === 0);
  check("a: heruntergeladene Datei ist unverändert", (await w.fsGet(MH_PATH)) === mhText);
  await audit("Fotos gesichert");

  // Schritt 6: Geschafft
  await w.next.click();
  await page.locator("[data-done]").waitFor();
  const done = await w.dialog.innerText();
  check("a: Abschluss mit Zusammenfassung", done.includes("Geschafft!") && done.includes("264 Personen") && done.includes("„Wegener.ged“") && done.includes("3 Fotos sind im Ordner „medien“ gesichert."));
  check("a: drei nächste Schritte", (await page.locator("[data-next]").count()) === 3);
  check("a: kein Ancestry-Hinweis", (await page.locator("[data-note='ancestry-photos']").count()) === 0);
  await audit("Geschafft");
  check("a: Barrierefreiheit der Schritte", a11y.length === 0, a11y.slice(0, 3).join(" | "));
  await page.locator("[data-next='check']").click();
  await w.dialog.waitFor({ state: "detached" });
  check("a: „Datenfehler prüfen“ führt zum Reiter „Datenfehler“", (await page.locator("main [role=tab][aria-selected=true]").innerText()).includes("Datenfehler"));
  check("a: kein zweiter Importbericht hinter dem Dialog", (await page.locator(".banner.report").count()) === 0);
  await page.close();
}

// ---------------------------------------------------------------------------
// b) Ancestry-Weg
// ---------------------------------------------------------------------------
{
  const NEW_PATH = "/fake/stammbaum/Hartmann.ged";
  const page = await start("b", { gedPath: ANCESTRY_PATH, gedText: ancestryText });
  const w = wizard(page);

  await page.locator("[data-origin='ancestry']").click();
  check("b: Ancestry hat fünf Schritte (kein Foto-Schritt)", (await w.subtitle()) === "Schritt 1 von 5", await w.subtitle());
  await w.next.click();
  const guide = await page.locator("[data-guide='ancestry'] li").allInnerTexts();
  check(
    "b: Anleitung für Ancestry",
    guide.length === 5 && guide[3].includes("unter „Stammbaum verwalten“ auf „Stammbaum exportieren“") && guide[4].includes("„GEDCOM-Datei herunterladen“"),
    `${guide.length} Schritte`,
  );
  const downloadText = await w.dialog.innerText();
  check("b: nur der Eigentümer kann exportieren", downloadText.includes("Nur der Eigentümer des Stammbaums kann exportieren."));
  check("b: ehrlicher Hinweis „keine Fotos und Dokumente“", (await page.locator("[data-note]").innerText()).includes("Die Datei enthält keine Fotos und Dokumente."));
  await action(page, "move-guide").click();
  await page.waitForFunction(() => window.__fake.opened.length > 0);
  check("b: offizielle Anleitung im Browser geöffnet", (await w.fake(() => window.__fake.opened))[0] === ANCESTRY_URL);

  await w.next.click();
  await w.pick(ANCESTRY_PATH);
  const counts = await page.locator("[data-report-counts]").innerText();
  check("b: Bericht nennt 6 Personen", counts === "6 Personen, 2 Familien, 2 Quellen", counts);
  check("b: Herkunft erkannt", (await w.line("origin").innerText()) === "Herkunft: Ancestry", await w.line("origin").innerText());
  const noPhotos = await w.line("no-photos").innerText();
  check("b: Hinweis „keine Fotos“", noPhotos.includes("Diese Datei enthält keine Fotos (2 Foto-Einträge ohne Datei)."), noPhotos);
  const dates = (await w.line("invalid-dates").innerText()).replace(/\u00a0/g, " ");
  check("b: 1 unlesbares Datum", dates === "1 Datumsangabe kann Stemmly nicht lesen – sie bleibt erhalten und steht später unter „Prüfen → Datenfehler“.", dates);
  check("b: Zusicherung nennt _APID", (await w.line("vendor").innerText()).includes("(z. B. von Ancestry: _APID)"));
  check("b: keine Fotos im Internet", (await page.locator("[data-report-line='remote-photos']").count()) === 0);

  await w.saveAs(NEW_PATH);
  await page.locator("[data-done]").waitFor({ timeout: 10000 });
  check("b: kein Foto-Schritt", (await w.subtitle()) === "Schritt 5 von 5" && (await w.calls("download_media")).length === 0, await w.subtitle());
  check("b: Hinweis, wie man Fotos hinzufügt", (await page.locator("[data-note='ancestry-photos']").innerText()).includes("Person öffnen, „Bearbeiten“ wählen, dann „Foto oder Dokument hinzufügen…“"));
  await page.locator("[data-next='tree']").click();
  await w.dialog.waitFor({ state: "detached" });
  check("b: Datei ist geöffnet", /Hartmann\.ged · 6 Personen/.test(await page.locator(".filename").innerText()), await page.locator(".filename").innerText());
  check("b: Stammbaum-Ansicht, nichts Ungespeichertes", (await page.locator("nav.main-nav [data-view='tree'][aria-current]").count()) + (await page.locator("nav.main-nav [data-view='tree'].active").count()) > 0 && (await page.locator(".dirty").count()) === 0);
  const saves = await w.calls("save_gedcom");
  const bytes = (s) => Buffer.from(s, "utf8");
  check("b: einmal gespeichert, byte-gleich zur Quelle", saves.length === 1 && bytes(await w.fsGet(NEW_PATH)).equals(readFileSync(testdata("ancestry-beispiel.ged"))));
  check("b: heruntergeladene Datei ist unverändert", (await w.fsGet(ANCESTRY_PATH)) === ancestryText);
  await page.close();
}

// ---------------------------------------------------------------------------
// c) Andere Kodierung (ANSI) und Gramps-XML
// ---------------------------------------------------------------------------
{
  const NEW_PATH = "/fake/stammbaum/Müller.ged";
  const GRAMPS_NEW = "/fake/stammbaum/Brenner.ged";
  const page = await start("c", { gedPath: ANSI_PATH, gedBytes: ansiBytes });
  const w = wizard(page);

  await page.locator("[data-origin='other']").click();
  await w.next.click();
  const guide = await page.locator("[data-guide='other'] li").allInnerTexts();
  check("c: Anleitung für andere Programme", guide.length === 2 && guide[0].includes("„GEDCOM“ (Dateiendung .ged)") && guide[1].includes("UTF-8"), `${guide.length} Schritte`);
  check("c: keine offizielle Anleitung ohne Anbieter", (await action(page, "move-guide").count()) === 0);
  await w.next.click();
  await w.pick(ANSI_PATH);
  const converted = await w.line("converted").innerText();
  check("c: Bericht nennt die Umwandlung", converted.includes("Die Zeichenkodierung ANSI (Windows-1252) wird nach UTF-8 umgewandelt"), converted);
  check("c: Programm aus dem Dateikopf", (await w.line("origin").innerText()) === "Erstellt mit: STAMMBAUM-TEST", await w.line("origin").innerText());

  await w.saveAs(NEW_PATH);
  await page.locator("[data-done]").waitFor({ timeout: 10000 });
  const saved = await w.fsGet(NEW_PATH);
  check("c: neue Datei ist UTF-8", typeof saved === "string" && saved.includes("1 CHAR UTF-8") && saved.includes("Jürgen /Müller/") && saved.includes("Straße"));
  const orig = await w.fake((p) => [...window.__fake.fs.get(p)], ANSI_PATH);
  check("c: heruntergeladene Datei unverändert (Rohbytes)", orig.length === ansiBytes.length && orig.every((b, i) => b === ansiBytes[i]));
  await page.locator("[data-next='places']").click();
  await w.dialog.waitFor({ state: "detached" });
  check("c: geöffnet, ohne offene Umwandlung", /Müller\.ged · 1 Person/.test(await page.locator(".filename").innerText()) && (await page.locator(".dirty").count()) === 0 && (await page.locator(".banner.report").count()) === 0);
  await page.waitForTimeout(200);
  const tab = await page.locator("main [role=tab][aria-selected=true]").innerText();
  check("c: „Orte bereinigen“ führt zum gleichnamigen Reiter der Karte", tab.includes("Orte bereinigen"), tab);
  await page.close();

  // Gramps-XML
  const gpage = await start("c-gramps", { gedPath: GRAMPS_PATH, gedText: grampsText });
  const g = wizard(gpage);
  await gpage.locator("[data-origin='gramps']").click();
  await g.next.click();
  const gguide = await gpage.locator("[data-guide='gramps'] li").allInnerTexts();
  check("c: Anleitung für Gramps", gguide.length === 3 && gguide[1].includes("„Sicherung erstellen…“ oder „Exportieren…“"), `${gguide.length} Schritte`);
  check("c: Gramps-Hinweis zu Medienobjekten", (await gpage.locator("[data-note]").innerText()).includes("Bei Gramps-XML werden Medienobjekte derzeit nicht übernommen."));
  await g.next.click();
  await g.pick(GRAMPS_PATH);
  check("c: Gramps-Datei gelesen", (await gpage.locator("[data-report-counts]").innerText()).startsWith("5 Personen") && (await g.line("origin").innerText()) === "Herkunft: Gramps");
  check("c: Bericht nennt die Umwandlung nach GEDCOM", (await g.line("converted").innerText()).includes("in das GEDCOM-Format umgewandelt"));
  await g.saveAs(GRAMPS_NEW);
  await gpage.locator("[data-done]").waitFor({ timeout: 10000 });
  const suggested = (await g.calls("plugin:dialog|save"))[0].args.options.defaultPath;
  const gsaved = await g.fsGet(GRAMPS_NEW);
  check("c: Gramps wird als .ged vorgeschlagen und als GEDCOM gespeichert", suggested === "gramps-beispiel.ged" && gsaved.startsWith("0 HEAD") && gsaved.includes("Brenner"), suggested);
  check("c: Gramps-Datei unverändert", (await g.fsGet(GRAMPS_PATH)) === grampsText);
  await gpage.close();
}

// ---------------------------------------------------------------------------
// d) Abbrechen des Assistenten, abweichende Herkunft
// ---------------------------------------------------------------------------
{
  const page = await start("d", { gedPath: ANCESTRY_PATH, gedText: ancestryText });
  const w = wizard(page);
  await w.toFileStep("myheritage");
  check("d: vor dem Lesen sechs Schritte (MyHeritage)", (await w.subtitle()) === "Schritt 3 von 6", await w.subtitle());
  await w.pick(ANCESTRY_PATH);
  const hint = await page.locator("[data-report-line='origin-hint']").innerText();
  check("d: dezenter Hinweis bei abweichender Herkunft", hint.includes("stammt offenbar von Ancestry, nicht von MyHeritage"), hint);
  check("d: ohne Fotos im Internet entfällt der Foto-Schritt", (await w.subtitle()) === "Schritt 3 von 5", await w.subtitle());
  await w.dialog.getByRole("button", { name: "Zurück" }).click();
  await page.locator(".step[data-step='download']").waitFor();
  await w.next.click();
  check("d: Zurück und Weiter behalten den Bericht", (await w.report.count()) === 1);
  await w.dialog.getByRole("button", { name: "Abbrechen" }).click();
  await w.dialog.waitFor({ state: "detached" });
  check(
    "d: Abbrechen ändert nichts",
    (await page.getByRole("heading", { name: "Willkommen bei Stemmly" }).count()) === 1 && (await w.calls("save_gedcom")).length === 0 && (await w.fsGet(ANCESTRY_PATH)) === ancestryText,
  );
  await page.close();
}

// ---------------------------------------------------------------------------
// e) Fotos: fehlgeschlagener Download, erneut versuchen; „Später“
// ---------------------------------------------------------------------------
{
  const NEW_PATH = "/fake/stammbaum/Wegener.ged";
  const page = await start("e", { gedPath: MH_PATH, gedText: mhText });
  const w = wizard(page);
  // Ein Link ist „abgelaufen“: der Download schlägt fehl, bis der Test ihn freigibt.
  await page.evaluate(() => {
    const invoke = window.__TAURI_INTERNALS__.invoke;
    window.__expired = /heinrich/;
    window.__TAURI_INTERNALS__.invoke = (cmd, args, options) =>
      cmd === "download_media" && window.__expired?.test(args.url)
        ? Promise.reject({ kind: "http", message: "Download fehlgeschlagen: HTTP 403" })
        : invoke(cmd, args, options);
  });
  await w.toFileStep("myheritage");
  await w.pick(MH_PATH);
  await w.saveAs(NEW_PATH);
  await page.locator(".step[data-step='photos']").waitFor({ timeout: 10000 });
  await action(page, "move-rescue").click();
  await page.locator("[data-failed]").waitFor({ timeout: 10000 });
  const failedText = await page.locator("[data-failed]").innerText();
  check("e: 2 gesichert, 1 fehlgeschlagen", /2 Fotos gesichert/.test(await page.locator("[data-rescued]").innerText()) && failedText.includes("1 Foto ließ sich nicht herunterladen"), failedText.split("\n")[0]);
  check("e: Liste nennt Adresse und Grund", failedText.includes("wegener-heinrich-1894.png") && failedText.includes("HTTP 403"));
  check("e: Hinweis auf frischen Export", failedText.includes("hilft nur ein frischer Export"));
  let saved = await w.fsGet(NEW_PATH);
  check("e: Teilergebnis ist gespeichert", (saved.match(/FILE https?:/g) ?? []).length === 1 && saved.includes(`FILE medien/${REMOTE[0]}`) && (await page.locator(".dirty").count()) === 0);

  await page.evaluate(() => (window.__expired = null));
  await action(page, "move-retry").click();
  await page.waitForFunction(() => document.querySelector("[data-rescued]")?.getAttribute("data-rescued") === "3", null, { timeout: 10000 });
  saved = await w.fsGet(NEW_PATH);
  check("e: „Erneut versuchen“ holt den Rest", (await page.locator("[data-failed]").count()) === 0 && !/FILE https?:/.test(saved) && (await page.locator(".dirty").count()) === 0);
  await page.close();

  // „Später“: Fotos bleiben im Internet, die Kopfzeile bietet das Sichern weiter an
  const later = await start("e-später", { gedPath: MH_PATH, gedText: mhText });
  const l = wizard(later);
  await l.toFileStep("myheritage");
  await l.pick(MH_PATH);
  await l.saveAs(NEW_PATH);
  await later.locator(".step[data-step='photos']").waitFor({ timeout: 10000 });
  await action(later, "move-later").click();
  await later.locator("[data-done]").waitFor();
  check("e: „Später“ überspringt, Abschluss erinnert an die Fotos", (await later.locator("[data-note='photos-open']").innerText()).includes("3 Fotos liegen noch im Internet") && (await l.calls("download_media")).length === 0);
  await later.locator("[data-next='tree']").click();
  await l.dialog.waitFor({ state: "detached" });
  check("e: Kopfzeile bietet „Fotos sichern“ weiter an", (await later.getByRole("button", { name: /3 Fotos sichern/ }).count()) === 1);
  await later.close();
}

// ---------------------------------------------------------------------------
// f) Englische Oberfläche: englische Menünamen
// ---------------------------------------------------------------------------
{
  const page = await start("f", { gedPath: ANCESTRY_PATH, gedText: ancestryText, locale: "en-US" });
  const w = wizard(page);
  check("f: englischer Dialog", (await page.getByRole("dialog", { name: "Move to Stemmly" }).count()) === 1);
  await page.locator("[data-origin='myheritage']").click();
  await w.next.click();
  const mh = (await page.locator("[data-guide='myheritage'] li").allInnerTexts()).join(" ");
  check("f: MyHeritage mit englischen Menünamen", ["“Family tree”", "“Manage Trees”", "“Export to GEDCOM”"].every((s) => mh.includes(s)), mh.slice(0, 90));
  check("f: Stand der Anleitung", (await w.dialog.innerText()).includes("As of December 2026; the labels there may differ slightly."));
  await w.dialog.getByRole("button", { name: "Back" }).click();
  await page.locator("[data-origin='ancestry']").click();
  await w.next.click();
  const anc = (await page.locator("[data-guide='ancestry'] li").allInnerTexts()).join(" ");
  check(
    "f: Ancestry mit englischen Menünamen",
    ["“Trees”", "“Tree Settings”", "“Manage your tree”", "“Export tree”", "“Download your GEDCOM file”"].every((s) => anc.includes(s)),
    anc.slice(0, 90),
  );
  await w.next.click();
  await w.pick(ANCESTRY_PATH);
  const report = await w.report.innerText();
  check(
    "f: englischer Umzugsbericht",
    report.includes("6 people, 2 families, 2 sources") && report.includes("This file contains no photos (2 photo entries without a file).") && report.includes("Stemmly cannot read 1 date"),
    report.replace(/\s+/g, " ").slice(0, 120),
  );
  const german = /[äöüÄÖÜß„]|\b(und|oder|nicht|der|das|ein|eine|mit|für|ist|wird|bei|nach)\b/;
  check("f: kein deutscher Text im Dialog", !german.test(await w.dialog.innerText()), (await w.dialog.innerText()).match(german)?.[0] ?? "");
  await page.close();
}

check("Keine Konsolen-/Seitenfehler", allErrors.length === 0, allErrors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
