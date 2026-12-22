// Smoke-Test Belege und Belegstand (PLAN-ERWEITERUNGEN 20 und 22, Desktop-Frontend mit
// nachgebildeter Tauri-IPC): Belege am Ereignis ansehen (Zoom, Verschieben,
// Text aus der Quelle), PDF im Standardprogramm öffnen, Beleg am Zitat
// hinzufügen (neue und vorhandene Datei) und entfernen, Porträt, Quellen,
// Ansicht „Fotos“, Speichern.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
// Optional: SHOTS=<ordner> für Bildschirmfotos, CHROMIUM_PATH=… eigener Browser.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const DIR = "/fake/ordner/";
const GED_PATH = `${DIR}musterfamilie.ged`;
const SHOTS = process.env.SHOTS;
const SAMPLE = fileURLToPath(new URL("../testdata/musterfamilie.ged", import.meta.url));
// Als „Scan“ dient ein vorhandenes Bild der Musterfamilie, das sonst an Thomas hängt
const SCAN = "medien/musterfamilie/wegener-thomas-1955.png";
const crlf = (s) => s.replaceAll("\n", "\r\n");

// Karls Geburt: Scan und PDF am Zitat. Der Scan hängt zusätzlich als erstes
// Bild an Karl, sein Porträt ist nicht mehr ausdrücklich gekennzeichnet.
const GED = readFileSync(SAMPLE, "utf8")
  .replace(
    crlf("3 PAGE Nr. 119/1925\n3 QUAY 3\n"),
    crlf(
      "3 PAGE Nr. 119/1925\n3 QUAY 3\n3 DATA\n4 TEXT Karl, ehelicher Sohn des Schreiners\n" +
        `3 OBJE\n4 FILE ${SCAN}\n4 TITL Geburtsurkunde Karl\n3 OBJE\n4 FILE medien/geburt-karl.pdf\n4 FORM pdf\n`,
    ),
  )
  .replace(
    crlf("1 OBJE\n2 FORM png\n2 FILE medien/musterfamilie/wegener-karl-1925.png\n2 TITL Karl Wegener, um 1945\n2 _PRIM Y\n"),
    crlf(
      `1 OBJE\n2 FILE ${SCAN}\n1 OBJE\n2 FORM png\n2 FILE medien/musterfamilie/wegener-karl-1925.png\n2 TITL Karl Wegener, um 1945\n` +
        "1 OBJE\n2 FILE medien/brief-1948.pdf\n2 TITL Brief aus der Gefangenschaft\n",
    ),
  )
  // Tod aus einem fremden Online-Stammbaum, von MyHeritage trotzdem mit 3 bewertet
  .replace(crlf("1 DEAT\n2 DATE 19 JUN 1998\n"), crlf("1 DEAT\n2 DATE 19 JUN 1998\n2 SOUR @S599999@\n3 QUAY 3\n"))
  .replace(crlf("0 TRLR\n"), crlf("0 @S599999@ SOUR\n1 TITL Web Site Beispiel\n1 _TYPE Smart Matching\n0 TRLR\n"));
if (!GED.includes("@S599999@ SOUR") || !GED.includes("2 SOUR @S599999@")) throw new Error("Testdaten nicht eingefügt");
if (!GED.includes("geburt-karl.pdf") || !GED.includes("brief-1948.pdf")) throw new Error("Testdaten nicht eingefügt");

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
await serveMedia(page, SAMPLE);
const shot = async (name) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${name}.png` }));
const calls = (cmd) => page.evaluate((c) => window.__fake.calls.filter((x) => x.cmd === c).map((x) => x.args), cmd);
const openPerson = async (name) => {
  await page.keyboard.press("Control+k");
  await page.keyboard.type(name);
  await page.locator("[role='option']").filter({ hasText: name }).first().click();
  await page.locator("aside h2").filter({ hasText: name }).waitFor();
};
const saved = async () => {
  const before = (await calls("save_gedcom")).length;
  await page.locator("[data-action='save']").first().click();
  await page.waitForFunction((n) => window.__fake.calls.filter((c) => c.cmd === "save_gedcom").length > n, before);
  return (await calls("save_gedcom")).at(-1).text.replaceAll("\r\n", "\n");
};

await page.goto(BASE);
await page.locator(".filename").waitFor({ timeout: 15000 });
await openPerson("Karl Wegener");
const panel = page.locator("aside").filter({ has: page.locator("h2") });

// --- Personenpanel ---
check("Porträt ist das Foto, nicht der Beleg", /wegener-karl-1925/.test((await panel.locator(".photo-btn").getAttribute("title")) ?? "") || /Karl Wegener, um 1945/.test((await panel.locator(".photo-btn").getAttribute("title")) ?? ""));
const birth = panel.locator(".events li").filter({ hasText: "Geburt" }).first();
check("Geburt zeigt zwei Belege", (await birth.locator("[data-evidence-row] button").count()) === 2);
const docs = panel.locator(".documents li");
check("Brief unter „Dokumente und Belege“, Scan nicht doppelt", (await docs.count()) === 1 && /Brief aus der Gefangenschaft/.test(await docs.innerText()));
check("Keine Galerie mit nur einem Foto", (await panel.locator(".gallery").count()) === 0);
await shot("belege-panel");

// --- Große Ansicht ---
await birth.locator("[data-evidence-row] button").first().click();
const dialog = page.getByRole("dialog");
const stage = dialog.locator("[data-scale]");
await dialog.locator("img").waitFor();
await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-scale] img")).visibility === "visible");
check("Titel, Fundstelle und Text neben dem Bild", /Geburtsurkunde Karl/.test(await dialog.innerText()) && /119\/1925/.test(await dialog.innerText()) && /ehelicher Sohn des Schreiners/.test(await dialog.innerText()));
const scale = async () => Number(await stage.getAttribute("data-scale"));
const s0 = await scale();
await dialog.getByRole("button", { name: "Vergrößern" }).click();
check("Vergrößern", (await scale()) > s0);
await stage.focus();
await page.keyboard.press("0");
check("0 passt wieder ein", Math.abs((await scale()) - s0) < 0.002);
const box = await stage.boundingBox();
await page.mouse.move(box.x + 100, box.y + 100);
await page.mouse.wheel(0, -300);
check("Mausrad vergrößert", (await scale()) > s0);
const transform = () => dialog.locator("[data-scale] img").evaluate((el) => el.style.transform);
const t0 = await transform();
await page.mouse.down();
await page.mouse.move(box.x + 160, box.y + 140, { steps: 4 });
await page.mouse.up();
check("Ziehen verschiebt", (await transform()) !== t0);
await shot("belege-ansicht");
let a11y = await findA11yProblems(page);
check("Ansicht ist bedienbar beschriftet", a11y.length === 0, JSON.stringify(a11y.slice(0, 3)));
await dialog.getByRole("button", { name: "Nächster Beleg" }).click();
check("PDF statt Bild: Hinweis und Knopf", (await dialog.locator("[data-scale]").count()) === 0 && (await dialog.getByRole("button", { name: "Im Standardprogramm öffnen" }).count()) === 1);
await dialog.getByRole("button", { name: "Im Standardprogramm öffnen" }).click();
check("PDF im Standardprogramm geöffnet", (await page.evaluate(() => window.__fake.openedMedia ?? [])).join() === "medien/geburt-karl.pdf");
await shot("belege-pdf");
await page.keyboard.press("Escape");
await dialog.waitFor({ state: "detached" });

// --- Beleg hinzufügen: neue Datei ---
await panel.getByRole("button", { name: "Bearbeiten", exact: true }).click();
const editor = page.locator("aside, .edit").filter({ has: page.locator("[data-evidence], .citations") }).first();
await editor.locator(".citations .toggle").first().click();
const evidence = editor.locator("[data-evidence]").first();
check("Zitat listet beide Belege", (await evidence.locator("li").count()) === 2);
await page.evaluate(() => {
  window.__fake.fs.set("/home/ida/Scans/nachtrag.pdf", "%PDF-1.4");
  window.__fake.dialogQueue.push(["/home/ida/Scans/nachtrag.pdf"]);
});
await evidence.getByRole("button", { name: "Beleg hinzufügen…" }).click();
await page.getByRole("menuitem", { name: "Neue Datei…" }).click();
await evidence.locator("li").nth(2).waitFor();
const filter = (await calls("plugin:dialog|open")).at(-1).options?.filters?.[0]?.extensions ?? [];
check("Auswahl bietet auch PDF an", filter.includes("pdf"), filter.join());
check("Neues PDF hängt am Zitat", /nachtrag\.pdf/.test(await evidence.innerText()));

// --- Beleg hinzufügen: vorhandene Datei ---
await evidence.getByRole("button", { name: "Beleg hinzufügen…" }).click();
await page.getByRole("menuitem", { name: "Schon vorhandene Datei…" }).click();
const picker = page.getByRole("dialog");
check("Schon angehängte Dateien fehlen in der Auswahl", (await picker.locator(`[data-media='${SCAN}']`).count()) === 0);
await picker.getByRole("searchbox").fill("gefangenschaft");
await picker.locator("[data-media]").first().click();
await evidence.locator("li").nth(3).waitFor();
await shot("belege-editor");

// --- Beleg entfernen ---
await evidence.getByRole("button", { name: /Beleg-Verweis entfernen: nachtrag/ }).click();
check("Beleg entfernt", (await evidence.locator("li").count()) === 3 && !/nachtrag/.test(await evidence.innerText()));

const text = await saved();
check("Gespeichert am Zitat, eine Datei nur einmal abgelegt", (text.match(/4 FILE medien\/brief-1948\.pdf/g) ?? []).length === 1 && !/nachtrag/.test(text) && (await calls("import_media")).length === 1);

// --- Quelle selbst ---
await gotoView(page, "Quellen");
await page.locator(".sources .items li").first().click();
const src = page.locator(".sources .detail [data-evidence]");
await src.getByRole("button", { name: "Beleg hinzufügen…" }).click();
await page.getByRole("menuitem", { name: "Schon vorhandene Datei…" }).click();
await page.getByRole("dialog").locator("[data-media]").first().click();
await src.locator("li").first().waitFor();
check("Datei an der Quelle", (await src.locator("li").count()) === 1);

// --- Ansicht „Fotos“ ---
await gotoView(page, "Fotos");
await page.locator("[data-kind='evidence']").click();
const cards = page.locator("[data-photo]");
check("Filter „Belege“", (await cards.count()) === 3, String(await cards.count()));
check("Beleg nennt das Ereignis", /Beleg · Geburt/.test(await cards.first().innerText()));
await page.locator("[data-photo='medien/geburt-karl.pdf'] button.thumb").click();
await page.getByRole("dialog").getByRole("button", { name: "Im Standardprogramm öffnen" }).waitFor();
check("PDF aus der Übersicht öffnen", true);
a11y = await findA11yProblems(page);
check("PDF-Ansicht ist bedienbar beschriftet", a11y.length === 0, JSON.stringify(a11y.slice(0, 3)));

// --- Belegstand (22) ---
await page.keyboard.press("Escape");
const done = page.locator("aside").getByRole("button", { name: "Fertig" });
if (await done.count()) await done.click();
await openPerson("Karl Wegener");
await panel.locator("details summary").filter({ hasText: "Quellen" }).click();
const chips = await panel.locator(".citations .quay").allInnerTexts();
check("Fremder Stammbaum statt „primär“ am Zitat", chips.includes("fremder Stammbaum") && chips.includes("primär"), chips.join(", "));
await gotoView(page, "Prüfen");
await page.getByRole("tab", { name: /Lücken/ }).click();
await page.getByRole("button", { name: /^Ereignis ohne Quelle/ }).click();
const gap = page.locator(".research tbody tr");
check("Liste „Ereignis ohne Quelle“ nennt Ereignis und Stand", /(Geburt\/Taufe|Heirat|Tod\/Bestattung): .+ · (ohne Quelle|nur )/.test(await gap.first().innerText()), (await gap.first().innerText()).replace(/\s+/g, " "));
await shot("ereignis-ohne-quelle");
await openPerson("Jonas Wegener");
await action(page, "reports").click();
const report = page.getByRole("dialog");
check("Ahnenliste ohne Belegstand", !/Belegstand:/.test(await report.locator(".preview").innerText()));
await report.locator("[data-option='evidence']").check();
const reportText = await report.locator(".preview").innerText();
check("Ahnenliste mit Belegstand", /Belegstand: Geburt\/Taufe primär, mit Belegbild; Heirat [^;]+; Tod\/Bestattung nur fremder Stammbaum/.test(reportText));
check("Übersicht je Generation", /Generation\s+bekannt\s+Geburt\/Taufe\s+Heirat\s+Tod\/Bestattung/.test(reportText) && /\d+ von \d+/.test(reportText));
await report.locator(".preview table").last().scrollIntoViewIfNeeded();
await shot("belegstand-ahnenliste");
a11y = await findA11yProblems(page);
check("Bericht ist bedienbar beschriftet", a11y.length === 0, JSON.stringify(a11y.slice(0, 3)));
await page.evaluate(() => window.__fake.dialogQueue.push("/home/ida/ahnenliste.pdf"));
await report.getByRole("button", { name: /PDF/ }).last().click();
await page.waitForFunction(() => window.__fake.fs.has("/home/ida/ahnenliste.pdf"));
check("PDF mit Belegstand", true);

check("Keine Fehler in der Konsole", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlles in Ordnung." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
