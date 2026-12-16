// Browser-Test der Auswertungs-Funktionen im Desktop-Frontend (Tauri-IPC
// nachgebildet, siehe lib/fake-tauri.mjs): Prüfen (Unstimmigkeiten/Lücken),
// Verwandtschaftsrechner, Druck/PDF, Datenschutz-Export, Orte & Karte.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> speichert Screenshots, CHROMIUM_PATH=… eigener Browser.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { gotoView, action } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;
const GED_PATH = "/fake/ordner/musterfamilie.ged";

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
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, {
  gedPath: GED_PATH,
  gedText: readFileSync(GED, "utf8"),
  startupPath: GED_PATH,
});
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const fake = (fn, arg) => page.evaluate(fn, arg);
const nav = (label) => gotoView(page, label);

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });
check("Datei per Startargument geöffnet", /264 Personen/.test(await page.locator(".filename").innerText()));

// --- 1. Prüfen -------------------------------------------------------------
await nav("Prüfen");
const issuesTab = page.getByRole("tab", { name: /Unstimmigkeiten/ });
await issuesTab.waitFor();
check("Tab Unstimmigkeiten mit Anzahl", /Unstimmigkeiten\s*3/.test(await issuesTab.innerText()), await issuesTab.innerText());
const firstIssue = page.locator(".research tbody tr").first();
check("Fehler stehen oben", (await firstIssue.locator(".badge").innerText()) === "Fehler");
await shot("prüfen-unstimmigkeiten");

// Als geprüft markieren → Zähler sinkt, bleibt nach Neuladen erhalten
await firstIssue.getByRole("button", { name: /geprüft/ }).click();
check("Als geprüft markiert → 2 offen", /Unstimmigkeiten\s*2/.test(await issuesTab.innerText()));
await page.waitForFunction((p) => window.__fake.fs.has(p + ".stemmly.json"), GED_PATH);
const sidecar = JSON.parse(await fake((p) => window.__fake.fs.get(p + ".stemmly.json"), GED_PATH));
check("Markierung in Begleitdatei gespeichert", sidecar.schema === 1 && sidecar.checkedIssues.length === 1);

// Prüfregeln: Regel abschalten und Grenzwert ändern → Zähler, Begleitdatei
await page.getByRole("button", { name: "Prüfregeln…" }).click();
const rules = page.getByRole("dialog", { name: "Prüfregeln" });
await rules.getByLabel("Großer Altersunterschied der Partner").uncheck();
check("Regel abgeschaltet → 1 offen", /Unstimmigkeiten\s*1\b/.test(await issuesTab.innerText()), await issuesTab.innerText());
await rules.getByRole("spinbutton", { name: "Mutter höchstens" }).fill("45");
await rules.getByRole("spinbutton", { name: "Mutter höchstens" }).press("Tab");
const withLimit = Number((await issuesTab.innerText()).match(/\d+/)[0]);
check("Grenzwert verschärft → mehr Befunde", withLimit > 1, String(withLimit));
await shot("prüfregeln");
await page.waitForFunction(
  (p) => JSON.parse(window.__fake.fs.get(p + ".stemmly.json") ?? "{}").plausibility?.limits?.motherMax === 45,
  GED_PATH,
);
check("Prüfregeln in Begleitdatei", true);
await rules.getByRole("button", { name: "Standard wiederherstellen" }).click();
check("Standard wiederhergestellt → 2 offen", /Unstimmigkeiten\s*2/.test(await issuesTab.innerText()), await issuesTab.innerText());
await rules.getByRole("button", { name: "Fertig" }).click();

// Klick öffnet Person mit Prüfhinweis im Detailpanel
await page.locator(".research tbody tr").first().click();
await page.locator("aside .issues").waitFor({ timeout: 5000 });
check("Detailpanel zeigt Prüfhinweise", (await page.locator("aside .issues li").count()) > 0);
await shot("prüfen-detail");

await page.getByRole("tab", { name: /Lücken/ }).click();
const chip = page.getByRole("button", { name: /Geburtsdatum fehlt/ });
check("Lücken-Kategorie mit Anzahl", /23/.test(await chip.innerText()), await chip.innerText());
await page.getByRole("button", { name: /Linienende/ }).click();
const ends = await page.locator(".research tbody tr").count();
check("Linienenden gelistet", ends === 77, String(ends));
await page.getByPlaceholder("Filtern…").fill("Wegener");
const filtered = await page.locator(".research tbody tr").count();
check("Filter wirkt", filtered > 0 && filtered < ends, String(filtered));
await shot("prüfen-lücken");

// --- 2. Verwandtschaft -----------------------------------------------------
await page.getByRole("button", { name: "Personen", exact: true }).click();
await page.locator("tr", { hasText: "Tim Seibert" }).first().click();
await page.locator("aside .head-actions .menu > button").click();
await page.getByRole("menuitem", { name: "Verwandtschaft…" }).click();
await page.locator(".relation .result").waitFor({ timeout: 5000 });
const result = await page.locator(".relation .result").innerText();
check("Ergebnis: Cousin 1. Grades", /Tim Seibert ist Cousin 1\. Grades von Jonas Wegener/.test(result), result);
const diagramCards = await page.locator(".diagram .card").count();
check("Diagramm mit gemeinsamen Vorfahren und beiden Linien", diagramCards === 6, String(diagramCards));
await shot("verwandtschaft-cousin");

// B ändern über Auswahl ohne „neue Person anlegen"
await page.locator(".pick").nth(1).getByRole("button", { name: "ändern…" }).click();
check("Auswahl ohne Anlegen-Formular", (await page.getByText("… oder neue Person anlegen").count()) === 0);
await page.getByPlaceholder("Name suchen…").fill("Daniel Krämer");
await page.locator(".dialog ul button").first().click();
const result2 = await page.locator(".relation .result").innerText();
check("Angeheiratet: Schwager", /Daniel Krämer ist Schwager von Jonas Wegener/.test(result2), result2);
check("Diagramm zeigt Partner mit ∞", (await page.locator(".diagram .couple").count()) === 1);
await shot("verwandtschaft-angeheiratet");

await page.getByRole("button", { name: "A und B tauschen" }).click();
const result3 = await page.locator(".relation .result").innerText();
check("Tauschen A ⇄ B", /Jonas Wegener ist .*von Daniel Krämer/.test(result3), result3.replace(/\s+/g, " "));

// --- 3. Druck/PDF und Datenschutz-Export -----------------------------------
/** Liest eine im Fake-Dateisystem gespeicherte PDF und prüft Kopf/Seitenzahl. */
async function readPdf(path) {
  const bytes = await fake((p) => Array.from(window.__fake.fs.get(p) ?? []), path);
  const text = Buffer.from(bytes).toString("latin1");
  if (SHOTS) writeFileSync(`${SHOTS}/${path.split("/").pop()}`, Buffer.from(bytes));
  return { size: bytes.length, isPdf: text.startsWith("%PDF-"), pages: (text.match(/\/Type \/Page\b/g) ?? []).length, text };
}
async function makePdf(view, file, setup) {
  await nav(view);
  await page.locator(".view-toolbar .menu > button").click();
  await page.getByRole("menuitem", { name: "Drucken / PDF…" }).click();
  await page.getByRole("dialog", { name: "Drucken / PDF" }).waitFor();
  await setup?.();
  await fake((p) => window.__fake.dialogQueue.push(p), file);
  await page.getByRole("button", { name: "PDF speichern" }).click();
  await page.getByRole("dialog", { name: "Drucken / PDF" }).waitFor({ state: "detached", timeout: 20000 });
  return readPdf(file);
}

// Bezugsperson in den Fokus (Ahnentafel/Fächer zeigen deren Vorfahren)
await nav("Personen");
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
await page.getByRole("button", { name: "Im Stammbaum zeigen" }).click();

const ahnen = await makePdf("Ahnentafel", "/fake/ahnentafel-A3.pdf");
check("Ahnentafel als PDF (A3, 1 Seite)", ahnen.isPdf && ahnen.pages === 1, `${ahnen.size} Bytes`);
check("PDF enthält Namen als Text (Vektor)", ahnen.text.includes("Jonas Wegener") && ahnen.text.includes("Ahnentafel von"));

const poster = await makePdf("Fächer", "/fake/faecher-poster.pdf", async () => {
  await page.getByRole("dialog", { name: "Drucken / PDF" }).locator("select").first().selectOption("A1");
  await page.getByLabel(/Als Poster auf A4-Seiten/).check();
  const info = await page.locator(".dialog .info").innerText();
  check("Dialog nennt Seitenzahl des Posters", /A4-Seiten \(\d+ × \d+\) ergeben ein A1-Poster/.test(info), info);
});
check("Fächer als A1-Poster auf mehreren A4-Seiten", poster.isPdf && poster.pages >= 8, `${poster.pages} Seiten`);

const baum = await makePdf("Stammbaum", "/fake/stammbaum.pdf");
check("Stammbaum (CSS-gestylt) als PDF mit Farben", baum.isPdf && baum.text.includes("Jonas Wegener"), `${baum.size} Bytes`);
await shot("stammbaum-druckdialog");

// Datenschutz-Export
await action(page, "export").click();
const dlg = page.getByRole("dialog", { name: "GEDCOM exportieren" });
await dlg.waitFor();
const legend = await dlg.locator("legend", { hasText: "Lebende Personen" }).innerText();
check("Export erkennt lebende Personen", /79 erkannt/.test(legend), legend);
await dlg.getByRole("button", { name: /erkannt/ }).click();
await shot("export-dialog");
await fake(() => window.__fake.dialogQueue.push("/fake/weitergabe.ged"));
await dlg.getByRole("button", { name: "Exportieren…" }).click();
await dlg.waitFor({ state: "detached", timeout: 10000 });
const exported = await fake(() => window.__fake.fs.get("/fake/weitergabe.ged"));
check(
  "Export anonymisiert Lebende",
  typeof exported === "string" && exported.includes("1 NAME Lebende Person /Wegener/") &&
    !exported.includes("Sarah /Hofmann/") &&
    !exported.includes("Jonas /Wegener/"),
);
check("Export lässt Verstorbene unverändert", exported.includes("Karl /Wegener/"));
check("Geöffnete Datei bleibt unverändert (nicht als geändert markiert)", (await page.locator(".dirty").count()) === 0);

// --- 4. Karte und Orts-Bereinigung -------------------------------------------
// Die Musterfamilie hat für einen Teil der Orte schon Koordinaten.
await nav("Karte");
await page.locator(".canvas svg circle").first().waitFor({ timeout: 10000 });
check("Karte zeigt vorhandene Koordinaten", (await page.locator(".canvas svg circle").count()) > 0);
await page.getByRole("button", { name: "Orte bereinigen…" }).click();
const placesInfo = () => page.locator(".places .bar .muted").innerText();
const [, total, before] = (await placesInfo()).match(/^(\d+) Orte · (\d+) mit Koordinaten/).map(Number);
await page.getByRole("button", { name: "Koordinaten vorschlagen" }).click();
const applyAll = page.getByRole("button", { name: /Alle \d+ sicheren übernehmen/ });
await applyAll.waitFor({ timeout: 30000 });
const sure = Number((await applyAll.innerText()).match(/\d+/)[0]);
check("Offline-Vorschläge für die meisten fehlenden Orte", sure >= (total - before) * 0.7, `${sure} sichere Vorschläge für ${total - before} Orte ohne Koordinaten`);
const lichRow = page.locator("tr", { hasText: "Lich, Hessen" }).first();
check("Vorschlag mit Kreis/Bundesland", /Vorschlag: Lich \(Landkreis Gießen, Hessen\)/.test(await lichRow.innerText()), await lichRow.innerText());
await shot("orte-vorschläge");
await applyAll.click();
check("Koordinaten übernommen", new RegExp(`${total} Orte · ${before + sure} mit Koordinaten`).test(await placesInfo()), await placesInfo());
check("Als Änderung markiert", (await page.locator(".dirty").count()) === 1);

// Ortshierarchie (Plan 4.2)
await page.locator(".places .mode").getByRole("button", { name: "Hierarchie" }).click();
const treeText = await page.locator(".places .tree").innerText();
check("Ortshierarchie: Länder und „Nur Ortsname“", /Deutschland/.test(treeText) && /Nur Ortsname/.test(treeText), treeText.slice(0, 80));
check("Ortshierarchie: Bundesland unter Deutschland", (await page.locator(".places .tree details", { hasText: "Hessen" }).count()) > 0);
await shot("orte-hierarchie");
await page.locator(".places .mode").getByRole("button", { name: "Liste" }).click();

// Schreibweisen vereinheitlichen, dann Rückgängig/Wiederholen
const mergeAll = page.getByRole("button", { name: /Alle \d+ zusammenführen/ });
const groups = Number((await mergeAll.innerText()).match(/\d+/)[0]);
await mergeAll.click();
const afterMerge = await placesInfo();
const merged = Number(afterMerge.match(/^(\d+) Orte/)[1]);
check("Schreibweisen zusammengeführt", groups >= 1 && merged < total, `${groups} Gruppen → ${afterMerge}`);
await page.locator("body").click({ position: { x: 5, y: 300 } });
await page.keyboard.press("Control+z");
check("Rückgängig stellt Orte wieder her", new RegExp(`^${total} Orte`).test(await placesInfo()), await placesInfo());
await page.keyboard.press("Control+y");
check("Wiederholen", (await placesInfo()) === afterMerge);

// Karte mit Orten, Popup, Lebensweg
await page.getByRole("tab", { name: "Karte" }).click();
await page.locator(".canvas svg circle").first().waitFor({ timeout: 10000 });
await page.waitForFunction(() => document.querySelectorAll(".canvas path.country").length > 50, null, { timeout: 15000 });
const circles = await page.locator(".canvas svg circle").count();
check("Orte als Kreise auf der Karte", circles >= 15, `${circles} Kreise`);
const box = await page.locator(".canvas").boundingBox();
const usPoint = page.locator(".canvas svg circle", { has: page.locator("title", { hasText: /Lititz/ }) }).first();
const usBox = await usPoint.boundingBox();
check("Hauptgebiet: Auswanderungsorte außerhalb des Ausschnitts", !usBox || usBox.x < box.x || usBox.x > box.x + box.width || usBox.y > box.y + box.height);
await page.getByRole("button", { name: "Alle Orte" }).click();
const usBox2 = await usPoint.boundingBox();
check("„Alle Orte“ zeigt auch die USA", !!usBox2 && usBox2.x >= box.x && usBox2.x <= box.x + box.width);
await page.getByRole("button", { name: "Hauptgebiet" }).click();
await shot("karte");
// Kreis per Titel finden (Kreise sind SVG; das <title>-Kind trägt den Ortsnamen)
const lich = page.locator(".canvas svg circle", { has: page.locator("title", { hasText: /^Lich, Gießen, Hessen, Deutschland:/ }) });
await lich.focus();
await page.keyboard.press("Enter");
await page.locator(".popup li").first().waitFor({ timeout: 5000 });
check("Klick auf Ort zeigt Ereignisse", (await page.locator(".popup li").count()) > 0, await page.locator(".popup strong").innerText());
await page.locator(".popup li button").first().click();
await page.locator("aside h2").waitFor();
await page.locator(".legend").waitFor({ timeout: 5000 });
check("Lebensweg der geöffneten Person", /Lebensweg:/.test(await page.locator(".legend").innerText()), (await page.locator(".legend").innerText()).split("\n")[0]);
await page.getByLabel("Heirat").uncheck();
await page.getByLabel("Wohnort & Sonstiges").uncheck();
const fewer = await page.locator(".canvas svg circle:not(.stop)").count();
check("Filter nach Ereignisart wirkt", fewer < circles, `${fewer} statt ${circles}`);
await shot("karte-lebensweg");

// Speichern schreibt Koordinaten als GEDCOM-Standard
await page.keyboard.press("Control+s");
await page.locator(".dirty").waitFor({ state: "detached", timeout: 10000 });
const saved = await fake((p) => window.__fake.fs.get(p), GED_PATH);
check(
  "Gespeichert als PLAC/MAP/LATI/LONG",
  /2 PLAC Lich, Gießen, Hessen, Deutschland\r?\n3 MAP\r?\n4 LATI N50\.5\d*\r?\n4 LONG E8\.8\d*/.test(saved),
);
// verkürzte Angaben („Lich“, „Lich, Hessen“) sind in der vollständigen aufgegangen
check("Verkürzte Ortsangaben zusammengeführt", !/2 PLAC Lich(, Hessen)?\r?\n/.test(saved));

// --- Abschluss -------------------------------------------------------------
check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
