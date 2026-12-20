// Englische Oberfläche: geht alle Ansichten, Reiter und Dialoge durch und
// sucht nach übrig gebliebenem deutschem Programmtext. Daten der
// Musterfamilie (Namen, Orte, Notizen, Quellentitel) sind ausgenommen.
//
// Voraussetzung: `npm run dev:desktop-ui` läuft (Port 1420).
import { readFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
// @ts-expect-error – JavaScript-Hilfsmodul ohne Typen
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
// @ts-expect-error – JavaScript-Hilfsmodul ohne Typen
import { action, gotoView } from "./lib/ui.mjs";
import { de } from "../src/lib/i18n/de";
import { en } from "../src/lib/i18n/en";
import * as core from "../packages/gedcom-core/src/index";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = process.env.GED ?? new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/ordner/musterfamilie.ged";

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

// --- Deutsche Programmtexte sammeln (nur solche, die englisch anders lauten) ---
const german = new Set<string>();
const english = new Set<string>();
/** Wörter der deutschen bzw. englischen Texte (auch aus Textfunktionen, mit Probewerten aufgerufen). */
const deWords = new Set<string>();
const enWords = new Set<string>();
const wordsOf = (t: string) => t.split(/[^\p{L}]+/u).filter((w) => w.length >= 4);
const SAMPLE_ARGS: unknown[][] = [
  [2, 2, 2, 2, 2],
  [1, 1, 1, 1, 1],
  ["X", "X", "X", "X", "X"],
  ["X", 2, "X", 2, "X"],
  [2, "X", 2, "X", 2],
  [["X", "X"], "X", "X"],
  [true, true],
  [false, false],
];
function collect(a: unknown, b: unknown) {
  if (typeof a === "string" && typeof b === "string") {
    english.add(b.trim());
    if (a !== b && a.trim().length >= 3) german.add(a.trim());
    wordsOf(a).forEach((w) => deWords.add(w));
    wordsOf(b).forEach((w) => enWords.add(w));
  } else if (typeof a === "function" && typeof b === "function") {
    for (const [fn, into] of [[a, deWords], [b, enWords]] as const) {
      for (const args of SAMPLE_ARGS) {
        try {
          const r = (fn as (...x: unknown[]) => unknown)(...args);
          if (typeof r === "string") wordsOf(r).forEach((w) => into.add(w));
        } catch {
          // Probewerte passen nicht zu dieser Funktion
        }
      }
    }
  } else if (Array.isArray(a) && Array.isArray(b)) {
    a.forEach((x, i) => collect(x, b[i]));
  } else if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of Object.keys(a)) collect((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]);
  }
}
collect(de, en);
collect(core.EVENT_LABELS_DE, core.EVENT_LABELS_EN);
collect(core.PEDIGREE_LABELS_DE, core.PEDIGREE_LABELS_EN);
collect(core.PARENTS_HEADING_DE, core.PARENTS_HEADING_EN);
collect(core.SEX_LABELS_DE, core.SEX_LABELS_EN);
collect(core.GAP_LABELS_DE, core.GAP_LABELS_EN);
collect(core.INTEGRITY_LABELS_DE, core.INTEGRITY_LABELS_EN);
collect(core.LIMIT_LABELS_DE, core.LIMIT_LABELS_EN);
collect(core.FILTER_RULE_LABELS_DE, core.FILTER_RULE_LABELS_EN);
collect(core.QUALITY_LABELS_DE, core.QUALITY_LABELS_EN);
collect(core.NAME_TYPE_LABELS_DE, core.NAME_TYPE_LABELS_EN);
collect(core.MONTH_NAMES_DE, core.MONTH_NAMES_EN);
collect(
  Object.fromEntries(Object.entries(core.PLAUSIBILITY_RULES).map(([k, r]) => [k, r.label])),
  core.RULE_LABELS_EN,
);
for (const e of english) german.delete(e);
// Wörter aus Meldungen und Berichten des Kernmoduls, die nicht in den öffentlichen Tabellen stehen
for (const w of wordsOf(
  "Tochter Sohn Kind Kinder Beruf siehe Ahnenschwund Vollständigkeit möglich bekannt verschiedene Nummerierung " +
    "Proband Großeltern Urgroßeltern Ehemann Ehefrau Vater Mutter Heirat liegt geboren gestorben mindestens höchstens " +
    "Jahre Monate Tage Elternteil Geschwister verweist Verweis Datensatz gleicher ähnlicher Nachname Vorname passt " +
    "heute früher historischer Gemeinde Bezugsperson Aufgabe Erledigt Lebende",
)) {
  deWords.add(w);
}
const enLower = new Set([...enWords].map((w) => w.toLowerCase()));
for (const w of [...deWords]) if (enLower.has(w.toLowerCase())) deWords.delete(w);
for (const w of ["Deutsch", "Generation", "Kind"]) deWords.delete(w);

// --- Daten der Datei: was in der GEDCOM-Datei steht, ist kein Programmtext ---
const gedText = readFileSync(GED, "utf8");
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
/** Zeilenwerte der Datei (Namen ohne Schrägstriche), längste zuerst. */
const gedValues = [
  ...new Set(
    gedText
      .split(/\r?\n/)
      // Zeilen ohne Ebene sind Fortsetzungen eines Werts mit eingebettetem Zeilenumbruch
      .map((line) => (/^\d+ /.test(line) ? /^\d+ (?:@[^@]+@ )?\S+ (.+)$/.exec(line)?.[1] ?? "" : line))
      // ganze Werte, Ortsteile, Aufgabentexte ohne Präfix („Aufgabe: …“) und Dateinamen ohne Ordner
      .flatMap((v) => [
        squash(v.replace(/\//g, "")),
        ...v.split(",").map(squash),
        squash(v.replace(core.TASK_RE, "")),
        squash(v.split(/[\\/]/).pop() ?? ""),
      ])
      .filter((v) => v.length >= 3),
  ),
].sort((x, y) => y.length - x.length);
const gedValueSet = new Set(gedValues);
const gedWords = new Set(gedText.split(/[^\p{L}]+/u));
/** Text ohne die darin enthaltenen Daten der Datei. */
function withoutData(t: string): string {
  let rest = t;
  for (const v of gedValues) if (rest.includes(v)) rest = rest.split(v).join(" ");
  // gekürzte Namen in Diagrammen („Wilhelm Kräm…“)
  return rest
    .split(/([^\p{L}…]+)/u)
    .filter((w) => !(w.endsWith("…") && [...gedWords].some((g) => g.startsWith(w.slice(0, -1)))))
    .join("");
}

const GERMAN_WORDS =
  /(^|[^\p{L}])(und|oder|nicht|der|das|dem|ein|eine|mit|für|ist|sind|wird|werden|bei|nach|zum|zur|keine|kein|alle|auch|noch|nur|aus|wie|bitte|von der|vom)([^\p{L}]|$)|[äöüÄÖÜß]/u;
/** Englische Texte, die absichtlich deutsche Wörter enthalten. */
const ALLOWED = [/^Deutsch$/, /_RUFNAME/, /“von Goethe”/, /“von”, “van”/, /e\.g\. von\b/, /Kekulé/];

/** Deutscher Programmtext? Exakter Katalogtext oder deutsche Wörter außerhalb der Daten. */
function isGerman(t: string): boolean {
  if (ALLOWED.some((re) => re.test(t)) || english.has(t)) return false;
  if (german.has(t)) return !gedValueSet.has(t);
  const rest = withoutData(t);
  return GERMAN_WORDS.test(rest) || wordsOf(rest).some((w) => deWords.has(w));
}

async function texts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const p = n.parentElement;
      if (!p || p.tagName === "SCRIPT" || p.tagName === "STYLE") continue;
      // Ortsnamen aus dem Ortsverzeichnis (z. B. „Limburg an der Lahn“) sind Eigennamen
      if (p.closest("[data-place-names]")) continue;
      for (const line of (n.textContent ?? "").split("\n")) {
        const t = line.replace(/\s+/g, " ").trim();
        if (t) out.add(t);
      }
    }
    for (const el of document.querySelectorAll("[title],[placeholder],[aria-label],[alt]")) {
      for (const a of ["title", "placeholder", "aria-label", "alt"]) {
        for (const line of (el.getAttribute(a) ?? "").split("\n")) {
          const t = line.replace(/\s+/g, " ").trim();
          if (t) out.add(t);
        }
      }
    }
    return [...out];
  });
}

const seen = new Map<string, string>();
let scanned = 0;
async function scan(page: Page, where: string) {
  await page.waitForTimeout(250);
  // eingeklappte Bereiche mitprüfen
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await page.waitForTimeout(100);
  const found: string[] = [];
  for (const t of await texts(page)) {
    scanned++;
    if (!isGerman(t)) continue;
    if (!seen.has(t)) {
      seen.set(t, where);
      found.push(t);
    }
  }
  check(`Englisch: ${where}`, found.length === 0, found.slice(0, 6).map((t) => JSON.stringify(t.slice(0, 90))).join(", "));
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 } })).newPage();
const errors: string[] = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await serveMedia(page, GED);
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText, startupPath: GED_PATH });

const open = async () => {
  await page.goto(BASE);
  await page.locator(".filename").waitFor({ timeout: 15000 });
};
const view = async (id: keyof typeof en.views) => {
  await gotoView(page, id);
  await page.waitForTimeout(400);
};
const button = (name: string) => page.locator("button", { hasText: name }).first();

await open();
check("Systemsprache Englisch", (await page.locator("nav.main-nav button").first().innerText()) === en.views.tree);

// Alle Ansichten
for (const id of Object.keys(en.views) as (keyof typeof en.views)[]) {
  await view(id);
  await scan(page, `Ansicht ${id}`);
}

// Person: Detail und Bearbeiten
await view("list");
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
await scan(page, "Personendetail (Jonas Wegener)");
await page.locator("aside").getByRole("button", { name: en.personDetail.edit }).click();
await scan(page, "Person bearbeiten");
await page.locator("aside").getByRole("button", { name: en.personEdit.addEvent }).click().catch(() => {});
await scan(page, "Person bearbeiten: neues Ereignis");
await page.locator("aside input").first().focus();

// Personen mit Besonderheiten: Adoption, Auswanderer, Befunde
for (const [name, what] of [
  ["Lea Kraft", "adoptiert"],
  ["Johann Georg Weber", "Auswanderer"],
  ["Otto Busch", "Prüfhinweis"],
] as const) {
  await open();
  await view("list");
  await page.locator("tr", { hasText: name }).first().click();
  await scan(page, `Personendetail (${name}, ${what})`);
}

// Prüfen: alle Reiter und die Regeln
await open();
await view("research");
for (const tab of ["tabIssues", "tabGaps", "tabIntegrity", "tabDuplicates", "tabChanges", "tabTasks"] as const) {
  await page.locator(".tabs button, nav button, button", { hasText: en.researchView[tab] }).first().click();
  await scan(page, `Prüfen: ${en.researchView[tab]}`);
}
await page.locator("button", { hasText: en.researchView.tabIssues }).first().click();
await button(en.researchView.rules).click();
await scan(page, "Prüfregeln");
await open();
await view("research");
await page.locator("button", { hasText: en.researchView.tabDuplicates }).first().click();
await button(en.researchView.compare).click();
await scan(page, "Duplikate vergleichen");

// Quellen, Orte, Statistik
await open();
await view("sources");
await page.locator("li, tr").filter({ hasText: /Kirchenbuch|Standesamt|Register/ }).first().click().catch(() => {});
await scan(page, "Quelle geöffnet");
await view("map");
await button(en.geoView.tabPlaces).click();
await scan(page, "Orte bereinigen");
await page.getByText(en.placesPanel.modeTree, { exact: true }).first().click().catch(() => {});
await scan(page, "Orte: Hierarchie");
await view("stats");
await button(en.statsView.tabDays).click();
await scan(page, "Statistik: Jahrestage");

// Dialoge
for (const [name, where] of [
  ["reports", "Berichte"],
  ["export", "Exportieren"],
  ["settings", "Einstellungen"],
  ["about", "Über Stemmly"],
] as const) {
  await open();
  await action(page, name).click();
  await scan(page, `Dialog ${where}`);
}
// Verweise auf die Homepage führen zur englischen Fassung
await page.getByRole("dialog").locator("[data-action='support']").click();
const opened = await page.evaluate(() => (window as unknown as { __fake: { opened: string[] } }).__fake.opened.at(-1));
check("„Support“ öffnet die englische Seite der Homepage", opened === "https://stemmly.app/en/support/", opened);
// Befehlspalette und Menü der Kopfzeile
await open();
await page.keyboard.press("Control+k");
await scan(page, "Befehlspalette");
await page.keyboard.type("weg");
await scan(page, "Befehlspalette: Personensuche");
await page.keyboard.press("Escape");
await page.locator("header.topbar .menu > button").click();
await scan(page, "Menü Weitere Aktionen");
await open();
await action(page, "reports").click();
const kinds = page.getByRole("dialog").locator("input[name='report-kind']");
for (const value of await kinds.evaluateAll((os) => os.map((o) => (o as HTMLInputElement).value))) {
  await page.getByRole("dialog").locator(`input[name='report-kind'][value='${value}']`).check();
  await scan(page, `Bericht ${value}`);
}
await open();
await view("tree");
await page.locator(".view-toolbar .menu > button").click();
await scan(page, "Menü Drucken & Export");
await page.getByRole("menuitem", { name: en.common.printPdf }).click();
await scan(page, "Dialog Drucken");
await open();
await view("list");
await button(en.filterSelect.edit).click();
await scan(page, "Dialog Filter");
const ruleType = page.getByRole("dialog").locator("select").nth(1);
for (const value of await ruleType.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))) {
  await ruleType.selectOption(value).catch(() => {});
  await scan(page, `Filterregel ${value}`);
}

// Verwandtschaft berechnen
await open();
await view("list");
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
await page.locator("aside .head-actions .menu > button").click();
await scan(page, "Personendetail: Menü Weitere Aktionen");
await page.getByRole("menuitem", { name: en.personDetail.relation }).click();
await scan(page, "Verwandtschaft (A gewählt)");

// Geschichten: schreiben (mit Vorschau), lesen, Ansicht
await open();
await view("list");
await page.locator("tr", { hasText: "Jonas Wegener" }).first().click();
await page.locator("aside [data-action='story-new']").click();
await scan(page, "Geschichte schreiben");
await page.locator("[data-field='story-title']").fill("Crossing");
await page.locator("[data-field='story-body']").fill("A **bold** start.\n\n- one\n- two");
await action(page, "story-photo").click();
await scan(page, "Geschichte: Foto einfügen");
await page.keyboard.press("Escape");
await page.locator("[data-mode='preview']").click().catch(() => {});
await scan(page, "Geschichte: Vorschau");
await action(page, "story-save").click();
await scan(page, "Geschichte lesen");
await action(page, "story-close").click();
await scan(page, "Personendetail mit Geschichte");
await view("stories");
await scan(page, "Ansicht Geschichten mit Eintrag");

// Startbildschirm, Umzugshilfe und Assistent „Neuer Stammbaum“
await action(page, "home").click();
await scan(page, "Startbildschirm");
for (const origin of ["myheritage", "ancestry", "gramps", "other"]) {
  await action(page, "move").click();
  await scan(page, "Umzugshilfe: Woher");
  await page.locator(`[data-origin='${origin}']`).click();
  await action(page, "move-next").click();
  await scan(page, `Umzugshilfe: Anleitung ${origin}`);
  await action(page, "move-next").click();
  await scan(page, `Umzugshilfe: Datei öffnen (${origin})`);
  await page.getByRole("dialog").getByRole("button", { name: en.common.close }).click();
}
// mit Datei: Bericht, Speicherort, Abschluss
await action(page, "move").click();
await page.locator("[data-origin='other']").click();
await action(page, "move-next").click();
await action(page, "move-next").click();
await page.evaluate((p) => void window.__fake.dialogQueue.push(p), GED_PATH);
await action(page, "move-pick").click();
await page.locator("[data-report]").waitFor({ timeout: 20000 });
await scan(page, "Umzugshilfe: Umzugsbericht");
await action(page, "move-next").click();
await scan(page, "Umzugshilfe: Speicherort");
await page.evaluate(() => void window.__fake.dialogQueue.push("/fake/ordner/umzug/familie.ged"));
await action(page, "move-save").click();
await page.locator("[data-next='tree']").waitFor({ timeout: 20000 });
await scan(page, "Umzugshilfe: Geschafft");
await page.locator("[data-next='tree']").click();
await action(page, "home").click();
await scan(page, "Startbildschirm nach dem Umzug");
await action(page, "new-tree").click();
await scan(page, "Assistent: du");
await page.getByRole("dialog").locator("input[type='text']").first().fill("Jonas");
for (const stepName of ["Eltern", "Großeltern", "Speichern"]) {
  await action(page, "wizard-next").click();
  await scan(page, `Assistent: ${stepName}`);
}

// Austausch in der Familie: Übersicht, „Funde senden“, Durchsicht eines Pakets
{
  const sender = new core.GedcomModel(core.parseGedcom(gedText));
  core.ensureUids(sender);
  const jonas = sender.individual("@I500001@")!;
  // Abweichung (anderes Geburtsdatum), Ergänzung (Ereignis) und eine neue Person (Kind)
  core.child(core.child(jonas, "BIRT")!, "DATE")!.value = "3 APR 1984";
  core.setEventFields(core.addEvent(jonas, "EMIG"), { date: "2010", place: "Lancaster, Pennsylvania, USA" });
  const baby = core.createIndividual(sender, { given: "Lina", surname: "Wegener", sex: "F" });
  core.setEventFields(core.addEvent(baby, "BIRT"), { date: "1 MAY 2020" });
  core.linkChild(sender.family(core.childValue(jonas, "FAMS"))!, baby);
  const model = new core.GedcomModel(sender.file);
  const draft = core.draftExchange(model, { persons: core.withCloseRelatives(model, ["@I500001@"]), living: "keep", includeNotes: true, includeSources: true, includeMedia: false });
  const { pkg } = await core.buildExchange(draft, { sender: { name: "Anna Wegener", id: "T1" }, app: "Stemmly", living: "keep", message: "Hello" }, async () => null);
  const bytes = [...core.packExchange(pkg)];

  await open();
  await view("family");
  await scan(page, "Familie: Übersicht");
  await action(page, "exchange-send").click();
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await scan(page, "Familie: Funde senden");
  for (const scope of ["all", "branch"]) {
    await page.locator(`[data-scope='${scope}']`).check();
    await scan(page, `Familie: Funde senden (${scope})`);
  }
  await page.locator("[data-field='sender']").fill("Anna Wegener");
  await page.evaluate(() => void window.__fake.dialogQueue.push("/fake/ordner/english.stemmly"));
  await action(page, "exchange-save").click();
  await page.locator("[data-done]").waitFor({ timeout: 20000 });
  await scan(page, "Familie: Paket gespeichert");
  await page.keyboard.press("Escape");

  await page.evaluate((data) => void window.__fake.fs.set("/fake/ordner/fund.stemmly", Uint8Array.from(data)), bytes);
  await page.evaluate(() => void window.__fake.dialogQueue.push("/fake/ordner/fund.stemmly"));
  await action(page, "exchange-open").click();
  await page.locator("[data-review] [data-item]").first().waitFor({ timeout: 20000 });
  await scan(page, "Familie: Durchsicht eines Pakets");
  check("Durchsicht zeigt Abweichung, Ergänzung und neue Person", (await page.locator("[data-decision='accept']").count()) >= 1 && (await page.locator("[data-group]").count()) >= 2);
  await action(page, "exchange-apply").click();
  await page.locator("[data-review]").waitFor({ state: "detached", timeout: 15000 });
  await scan(page, "Familie: nach dem Übernehmen");

  // Zuordnungsfrage: ein Paket, dessen Person nur dem Namen nach passt
  const other = new core.GedcomModel(core.parseGedcom(core.createStarterTree({ self: { given: "Karl", surname: "Wegener", birthDate: "1925" } })));
  core.ensureUids(other);
  const question = await core.buildExchange(
    core.draftExchange(other, { persons: null, living: "keep", includeNotes: true, includeSources: true, includeMedia: false }),
    { sender: { name: "", id: "T2" }, app: "Stemmly", living: "keep" },
    async () => null,
  );
  await page.evaluate((data) => void window.__fake.fs.set("/fake/ordner/frage.stemmly", Uint8Array.from(data)), [...core.packExchange(question.pkg)]);
  await view("family");
  await page.evaluate(() => void window.__fake.dialogQueue.push("/fake/ordner/frage.stemmly"));
  await action(page, "exchange-open").click();
  await page.locator("[data-question]").first().waitFor({ timeout: 20000 });
  await scan(page, "Familie: Zuordnungsfrage");
  await page.locator("[data-answer='no']").first().click();
  await scan(page, "Familie: Vorschau nach der Antwort");
}

check("Texte geprüft", scanned > 3000, `${scanned} Texte gegen ${german.size} deutsche Texte und ${deWords.size} deutsche Wörter`);
// Gegenprobe: die Prüfung erkennt deutsche Texte, auch neben Daten der Datei
for (const t of ["3 Personen", "Eltern", "Tochter von Karl Wegener", "Geburt 2 April 1984 · Gießen, Hessen, Deutschland", "Nur lesen"]) {
  check(`Gegenprobe erkennt „${t}“`, isGerman(t));
}
for (const t of ["3 people", "Marriage 13 December 2012 · Gießen, Hessen, Deutschland", "Jonas Wegener", "Wilhelm Kräm…"]) {
  check(`Gegenprobe lässt „${t}“ zu`, !isGerman(t));
}
check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
