// Austausch in der Familie, von Anfang bis Ende über die Oberfläche:
// Anna erstellt aus der Musterfamilie ein Paket („Funde senden“); Jonas öffnet
// es in seinem lückenhaften Stammbaum, sieht die Vorschau, entscheidet und
// übernimmt. Dazu: Zuordnungsfrage, erneutes Öffnen, Rückgängig, wartendes
// Paket, Datei-Öffnen-Ereignis und Dateien, die kein Paket sind.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { existsSync, readFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
// @ts-expect-error – JavaScript-Hilfsmodul ohne Typen
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
// @ts-expect-error – JavaScript-Hilfsmodul ohne Typen
import { action, gotoView } from "./lib/ui.mjs";
// @ts-expect-error – JavaScript-Hilfsmodul ohne Typen
import { findA11yProblems } from "./lib/a11y.mjs";
import {
  GedcomModel,
  child,
  createStarterTree,
  deleteIndividual,
  nameOf,
  parseGedcom,
  removeChild,
  serializeGedcom,
  unpackExchange,
} from "../packages/gedcom-core/src/index";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const DIR = "/fake/ordner";
const GED_PATH = `${DIR}/musterfamilie.ged`;
const PACKAGE = `${DIR}/fund.stemmly`;
const JONAS = "@I500001@";
const KARL = "@I500004@";

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const errors: string[] = [];

async function open(gedText: string, startupPath: string | null = GED_PATH): Promise<Page> {
  const context = await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => r.status() === 404 && errors.push(`404: ${r.url()}`));
  await serveMedia(page, GED);
  // übernommene Fotos liegen im nachgebildeten Dateisystem unter medien/: aus den Testdaten ausliefern
  await page.route("**/__gedmedia/medien%2Fwegener-*", (route) => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname).split("/").pop()!.replace(/(-\d{4})-\d+(\.png)$/, "$1$2");
    const file = new URL(`../testdata/medien/musterfamilie/${name}`, import.meta.url);
    return existsSync(file) ? route.fulfill({ status: 200, contentType: "image/png", body: readFileSync(file) }) : route.fulfill({ status: 404, body: "" });
  });
  await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText, startupPath });
  await page.goto(BASE);
  if (startupPath) await page.locator(".filename").waitFor({ timeout: 15000 });
  return page;
}

const putFile = (page: Page, path: string, bytes: Uint8Array) =>
  page.evaluate(([p, data]) => void window.__fake.fs.set(p as string, Uint8Array.from(data as number[])), [path, [...bytes]] as const);
const getFile = async (page: Page, path: string) => {
  const data = await page.evaluate((p) => {
    const v = window.__fake.fs.get(p);
    return v instanceof Uint8Array ? [...v] : v;
  }, path);
  return typeof data === "string" ? data : Uint8Array.from(data as number[]);
};
const queue = (page: Page, path: string | null) => page.evaluate((p) => void window.__fake.dialogQueue.push(p), path);
const review = (page: Page) => page.locator("[data-review]");
const group = (page: Page, title: string) => page.locator("[data-group]", { hasText: title }).first();
const saved = async (page: Page): Promise<string> => {
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 10000 });
  return ((await getFile(page, GED_PATH)) as string).replace(/\r\n/g, "\n");
};

const accessible = async (page: Page, where: string) => {
  const found: string[] = await findA11yProblems(page);
  check(`Barrierefrei: ${where}`, found.length === 0, found.slice(0, 4).join(" | "));
};

const sampleText = readFileSync(GED, "utf8");

// --- 1. Anna: Funde senden ---------------------------------------------------
const anna = await open(sampleText);
await gotoView(anna, "family");
check("Bereich „Familie“ in der Seitenleiste", (await anna.locator("nav.main-nav [data-view='family']").getAttribute("aria-current")) === "page");
await action(anna, "exchange-send").click();
const send = anna.getByRole("dialog");
await send.waitFor();
await send.locator("[data-field='recipient']").fill("Jonas");
await send.locator("[data-field='sender']").fill("Anna Wegener");
await send.locator("[data-scope='branch']").check();
await send.locator("[data-living='keep']").check();
await send.locator("[data-field='message']").fill("Schau mal, was ich über Opa Karl gefunden habe.");
await accessible(anna, "Dialog „Funde senden“");
const summary = await send.locator("[data-summary]").innerText();
check("Zusammenfassung nennt Personen und Fotos", /\d+ Personen/.test(summary) && /Foto/.test(summary), summary.replace(/\s+/g, " "));
const personsInSummary = Number(/(\d+) Personen/.exec(summary)?.[1]);
await send.locator("[data-living='anonymize']").check();
check("Platzhalter für Lebende werden angekündigt", /Platzhalter/.test(await send.locator("[data-summary]").innerText()));
await send.locator("[data-living='keep']").check();

// Abbruch im Speichern-Dialog: der Dialog bleibt offen
await action(anna, "exchange-save").click();
await anna.waitForTimeout(400);
check("Abbruch beim Speichern lässt den Dialog offen", (await send.locator("[data-done]").count()) === 0 && (await send.count()) === 1);
await queue(anna, PACKAGE);
await action(anna, "exchange-save").click();
await send.locator("[data-done]").waitFor({ timeout: 15000 });
check("Bestätigung nach dem Speichern", true);
const packageBytes = (await getFile(anna, PACKAGE)) as Uint8Array;
const pkg = await unpackExchange(packageBytes);
check("Paket ist gültig und nennt die Absenderin", pkg.manifest.sender.name === "Anna Wegener" && pkg.manifest.recipient === "Jonas");
check("Nachricht steht im Paket", pkg.manifest.message === "Schau mal, was ich über Opa Karl gefunden habe.");
check("Paket enthält die angekündigten Personen", pkg.manifest.tree.persons === personsInSummary, `${pkg.manifest.tree.persons} / ${personsInSummary}`);
check("Fotos liegen mit Prüfsumme bei", pkg.manifest.media.length >= 5 && pkg.media.size === pkg.manifest.media.length, `${pkg.manifest.media.length} Fotos`);
check("Kopf der eigenen Datei wird nicht mitgeschickt", !/Stemmly – Musterfamilie|SUBM|Tests und Demo/.test(pkg.gedcom));
check("Jonas ist mit vollen Angaben enthalten", pkg.gedcom.includes("1 NAME Jonas /Wegener/") && pkg.gedcom.includes("1 OCCU Kfz-Mechaniker"));
await send.getByRole("button", { name: "Fertig" }).click();
check("Kontakt erscheint unter „Bisheriger Austausch“", (await anna.locator("main").getByText("Jonas", { exact: true }).count()) >= 1);
check("Kennungen wurden ergänzt (ungespeicherte Änderung)", (await anna.locator(".dirty").count()) === 1);
const annaSaved = await saved(anna);
check("Quellen haben jetzt eine Kennung", /0 @S500001@ SOUR\n(?:.+\n)*?1 _UID [0-9A-F]{32}/.test(annaSaved));

// „Per E-Mail senden“: speichert, öffnet das Mailprogramm und zeigt die Datei
await action(anna, "exchange-send").click();
await send.locator("[data-field='recipient']").fill("Jonas");
check("Absendername ist gemerkt", (await send.locator("[data-field='sender']").inputValue()) === "Anna Wegener");
check("„Seit dem letzten Austausch mit Jonas“ wird angeboten", (await send.locator("[data-scope='changed']").count()) === 1);
await send.locator("[data-scope='all']").check();
await queue(anna, `${DIR}/alles.stemmly`);
await action(anna, "exchange-mail").click();
await send.locator("[data-done]").waitFor({ timeout: 20000 });
const mail = await anna.evaluate(() => window.__fake.opened.find((u: string) => u.startsWith("mailto:")));
check("Mailprogramm mit Betreff und Text", !!mail && /subject=/.test(mail) && decodeURIComponent(mail).includes("Stemmly"), mail?.slice(0, 80));
check("Datei wird im Dateimanager gezeigt", (await anna.evaluate(() => window.__fake.revealed.length)) === 1);
const everything = await unpackExchange((await getFile(anna, `${DIR}/alles.stemmly`)) as Uint8Array);
check("Ganzer Stammbaum: 264 Personen, Lebende als Platzhalter", everything.manifest.tree.persons === 264 && everything.manifest.placeholders.length > 50);
await anna.context().close();

// --- 2. Jonas: Paket öffnen, durchsehen, übernehmen ----------------------------
const reduced = new GedcomModel(parseGedcom(sampleText));
deleteIndividual(reduced, [...reduced.individuals.values()].find((p) => nameOf(p).full === "Mia Wegener")!);
const j = reduced.individual(JONAS)!;
for (const tag of ["OCCU", "OBJE"]) removeChild(j, child(j, tag)!);
child(child(reduced.individual(KARL)!, "BIRT")!, "DATE")!.value = "20 FEB 1925";
const jonasText = serializeGedcom(reduced.file);

const jonas = await open(jonasText);
await putFile(jonas, PACKAGE, packageBytes);
await gotoView(jonas, "family");
await queue(jonas, PACKAGE);
await action(jonas, "exchange-open").click();
await review(jonas).waitFor({ timeout: 15000 });
const head = await review(jonas).innerText();
check("Durchsicht nennt Absenderin und Nachricht", head.includes("Anna Wegener") && head.includes("Opa Karl"));
check("Keine Zuordnungsfragen bei gleichen Kennungen", (await jonas.locator("[data-question]").count()) === 0);
await accessible(jonas, "Durchsicht mit Vorschau");
const mia = group(jonas, "Mia Wegener");
check("Neue Person mit Einordnung", /Kind von Jonas Wegener und Sarah Hofmann/.test(await mia.innerText()), (await mia.innerText()).replace(/\s+/g, " ").slice(0, 120));
const jonasGroup = group(jonas, "Jonas Wegener");
check("Ergänzungen bei Jonas: Beruf und Foto", /Beruf/.test(await jonasGroup.innerText()) && /Kfz-Mechaniker/.test(await jonasGroup.innerText()) && (await jonasGroup.locator("img").count()) >= 1);
const karl = group(jonas, "Karl Wegener");
const karlText = await karl.innerText();
check("Abweichung bei Karl zeigt beide Angaben", karlText.includes("20. Februar 1925") && karlText.includes("22. Februar 1925"), karlText.replace(/\s+/g, " ").slice(0, 160));
check("Vorbelegung: eigene Angabe behalten", await karl.locator("[data-decision='reject']").isChecked());
await karl.locator("[data-decision='accept']").check();
check("Am eigenen Stammbaum ist noch nichts geändert", (await jonas.locator(".dirty").count()) === 0);
await action(jonas, "exchange-apply").click();
await review(jonas).waitFor({ state: "detached", timeout: 15000 });
check("Bestätigung mit Hinweis auf Rückgängig", /übernommen/.test(await jonas.locator(".banner.notice").innerText()), await jonas.locator(".banner.notice").innerText());
check("Als ungespeicherte Änderung markiert", (await jonas.locator(".dirty").count()) === 1);
check("Personenzahl gestiegen", /264 Personen/.test(await jonas.locator(".filename").innerText()), await jonas.locator(".filename").innerText());

const after = await saved(jonas);
check("Neue Person in der Datei", after.includes("1 NAME Mia /Wegener/"));
check("Beruf ergänzt", /1 OCCU Kfz-Mechaniker\n2 SOUR @S\d+@\n3 DATA\n4 DATE \d+ [A-Z]{3} \d{4}/.test(after), after.slice(after.indexOf("1 OCCU Kfz"), after.indexOf("1 OCCU Kfz") + 90));
check("Abweichung: Angabe aus dem Paket übernommen", after.includes("2 DATE 22 FEB 1925") && !after.includes("2 DATE 20 FEB 1925"));
check("Quelle „Mitteilung von Anna Wegener“ angelegt", after.includes("1 TITL Mitteilung von Anna Wegener"));
const photo = /1 OBJE\n2 FORM png\n2 FILE (medien\/wegener-jonas-1984[^\n]*\.png)/.exec(after)?.[1];
check("Foto verknüpft und im Ordner medien/ gespeichert", !!photo && (await jonas.evaluate((p) => window.__fake.fs.has(p), `${DIR}/${photo}`)), photo);
const model = new GedcomModel(parseGedcom(after));
const miaNode = [...model.individuals.values()].find((p) => nameOf(p).full === "Mia Wegener")!;
check("Mia hängt in der vorhandenen Familie", model.parentsOf(miaNode).map((p) => nameOf(p).full).sort().join() === "Jonas Wegener,Sarah Hofmann" && model.families.size === 81);
check("Keine doppelten Personen", model.individuals.size === 264);

// Rückgängig nimmt alles in einem Schritt zurück
await jonas.locator("body").click({ position: { x: 700, y: 500 } });
await jonas.keyboard.press("Control+z");
check("Rückgängig: wieder 263 Personen", /263 Personen/.test(await jonas.locator(".filename").innerText()));
await jonas.keyboard.press("Control+y");
check("Wiederholen: 264 Personen", /264 Personen/.test(await jonas.locator(".filename").innerText()));

// dasselbe Paket noch einmal: bekannt, nichts Neues
await gotoView(jonas, "family");
await queue(jonas, PACKAGE);
await action(jonas, "exchange-open").click();
await review(jonas).waitFor({ timeout: 15000 });
const again = await review(jonas).innerText();
check("Zweites Öffnen: Hinweis und nichts Neues", /schon einmal übernommen/.test(again) && (await jonas.locator("[data-item]").count()) === 0, again.replace(/\s+/g, " ").slice(0, 200));
await action(jonas, "exchange-close").click();
await review(jonas).waitFor({ state: "detached" });
check("Absenderin steht unter „Bisheriger Austausch“", (await jonas.locator("main").getByText("Anna Wegener").count()) >= 1);

// Datei, die kein Paket ist
await putFile(jonas, `${DIR}/kein-paket.stemmly`, new TextEncoder().encode("0 HEAD\n0 TRLR\n"));
await queue(jonas, `${DIR}/kein-paket.stemmly`);
await action(jonas, "exchange-open").click();
await jonas.getByRole("alert").filter({ hasText: "kein Stemmly-Paket" }).waitFor({ timeout: 5000 });
check("Fremde Datei wird abgelehnt", (await review(jonas).count()) === 0);

// Paket über „Öffnen mit“ bzw. Ziehen ins Fenster (Ereignis der Desktop-Schicht)
await gotoView(jonas, "list");
await jonas.evaluate((p) => window.__fake.emit("open-file", p), PACKAGE);
await review(jonas).waitFor({ timeout: 15000 });
check("„Öffnen mit“ führt in die Durchsicht", (await jonas.locator("nav.main-nav [data-view='family']").getAttribute("aria-current")) === "page");
await jonas.context().close();

// --- 3. Zuordnungsfrage -------------------------------------------------------
const tiny = createStarterTree({ self: { given: "Karl", surname: "Wegener" } }, new Date(2026, 11, 13));
const oma = await open(tiny);
await putFile(oma, PACKAGE, packageBytes);
await gotoView(oma, "family");
await queue(oma, PACKAGE);
await action(oma, "exchange-open").click();
await oma.locator("[data-question]").first().waitFor({ timeout: 15000 });
check("Frage „Ist das dieselbe Person?“", (await oma.locator("[data-question]").count()) === 1 && /Karl Wegener/.test(await oma.locator("[data-question]").innerText()));
await accessible(oma, "Zuordnungsfrage");
check("Vor der Antwort keine Vorschau und kein Übernehmen", (await oma.locator("[data-item]").count()) === 0 && (await action(oma, "exchange-apply").isDisabled()));
await oma.locator("[data-question] [data-answer='yes']").click();
await oma.locator("[data-item]").first().waitFor({ timeout: 10000 });
check("Nach „Ja“: Karl wird ergänzt statt neu angelegt", (await group(oma, "Karl Wegener").locator("[data-item]").count()) > 1);
await action(oma, "exchange-accept-all").click();
await action(oma, "exchange-apply").click();
await review(oma).waitFor({ state: "detached", timeout: 15000 });
const omaText = await saved(oma);
const omaModel = new GedcomModel(parseGedcom(omaText));
const karls = [...omaModel.individuals.values()].filter((p) => nameOf(p).full === "Karl Wegener");
check("Karl gibt es nur einmal, jetzt mit Geburtsdatum", karls.length === 1 && /2 DATE 22 FEB 1925/.test(omaText) && karls[0].xref === "@I1@");
check("Eigener Stammbaum ist auf die Personen des Pakets gewachsen", omaModel.individuals.size === pkg.manifest.tree.persons, `${omaModel.individuals.size}`);
await oma.context().close();

// --- 4. Paket wartet, bis ein Stammbaum offen ist --------------------------------
const start = await open(sampleText, null);
await start.getByRole("heading", { name: "Willkommen bei Stemmly" }).waitFor({ timeout: 15000 });
await putFile(start, PACKAGE, packageBytes);
await start.evaluate((p) => window.__fake.emit("open-file", p), PACKAGE);
await start.getByText("Ein Paket wartet").waitFor({ timeout: 5000 });
check("Ohne offenen Stammbaum: Hinweis auf dem Startbildschirm", true);
await queue(start, GED_PATH);
await action(start, "open-file").click();
await review(start).waitFor({ timeout: 15000 });
check("Nach dem Öffnen des Stammbaums erscheint das Paket", /Anna Wegener/.test(await review(start).innerText()));
check("Mit vollständigem Stammbaum gibt es nichts Neues", (await start.locator("[data-item]").count()) === 0);
await start.context().close();

// --- 5. Noch kein eigener Stammbaum: mit dem Paket anfangen ----------------------
const NEW_PATH = `${DIR}/Stammbaum.ged`;
const fresh = await open(sampleText, null);
await fresh.getByRole("heading", { name: "Willkommen bei Stemmly" }).waitFor({ timeout: 15000 });
await putFile(fresh, PACKAGE, packageBytes);
await fresh.evaluate((p) => window.__fake.emit("open-file", p), PACKAGE);
await action(fresh, "start-from-package").waitFor({ timeout: 5000 });
await accessible(fresh, "Startbildschirm mit wartendem Paket");
await queue(fresh, NEW_PATH);
await action(fresh, "start-from-package").click();
await review(fresh).waitFor({ timeout: 15000 });
check("Neuer Stammbaum angelegt und geöffnet", /Stammbaum\.ged/.test(await fresh.locator(".filename").innerText()));
check("Ohne eigene Personen keine Zuordnungsfragen", (await fresh.locator("[data-question]").count()) === 0 && (await fresh.locator("[data-item]").count()) > 0);
await action(fresh, "exchange-accept-all").click();
await action(fresh, "exchange-apply").click();
await review(fresh).waitFor({ state: "detached", timeout: 15000 });
await fresh.keyboard.press("Control+s");
await fresh.waitForFunction(() => !document.querySelector(".dirty"), null, { timeout: 10000 });
const freshText = ((await getFile(fresh, NEW_PATH)) as string).replace(/\r\n/g, "\n");
const freshModel = new GedcomModel(parseGedcom(freshText));
check("Neuer Stammbaum enthält die Personen des Pakets", freshModel.individuals.size === pkg.manifest.tree.persons, `${freshModel.individuals.size} / ${pkg.manifest.tree.persons}`);
check("… mit Empfänger als Einreicher", /0 @U1@ SUBM\n1 NAME Jonas/.test(freshText));
await fresh.context().close();

check("Keine Konsolen-/Seitenfehler", errors.length === 0, [...new Set(errors)].slice(0, 3).join(" | "));
await browser.close();
if (failures > 0) {
  console.log(`\n${failures} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log("\nAlle Prüfungen bestanden.");
