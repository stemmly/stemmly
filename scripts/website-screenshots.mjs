// Bildschirmfotos der App für die Homepage, je Sprache und in hellem und
// dunklem Design, mit der erfundenen Beispiel-Familie:
// apps/website/src/assets/screenshots/<de|en>/<name>.png bzw. <name>-dark.png
// und das Vorschaubild apps/website/public/og.png.
//
// Voraussetzung: `npm run dev:desktop-ui -- --port 1420` läuft.
//   npm run website:screenshots
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { action, gotoView } from "./lib/ui.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/Familie/musterfamilie.ged";
const OUT = new URL("../apps/website/src/assets/screenshots/", import.meta.url).pathname;
const OG = new URL("../apps/website/public/og.png", import.meta.url).pathname;
const LOGO = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");

/** Erfundene Geschichte zur erfundenen Elisabeth Diehl — nur für das Bild, nicht Teil der Beispiel-Datei. */
const STORY = {
  de: [
    "Geschichte: Der Apfelbaum hinter dem Haus",
    "Als Elisabeth 1951 nach Lich zog, brachte sie aus dem Garten ihrer Eltern in Laubach einen jungen Apfelbaum mit. Karl grub das Loch, sie hielt den Stamm.",
    "",
    "![Elisabeth, um 1950](medien/musterfamilie/diehl-elisabeth-1928.png)",
    "",
    "## Jeden Herbst",
    "",
    "Wenn die Äpfel reif waren, kam die ganze Familie zum Pflücken. Es gab **Apfelkuchen vom Blech**, und die Kinder durften auf die Leiter.",
    "",
    "Der Baum steht noch. Thomas hat ihn 1998 zum letzten Mal geschnitten.",
  ],
  en: [
    "Story: The apple tree behind the house",
    "When Elisabeth moved to Lich in 1951, she brought a young apple tree from her parents’ garden in Laubach. Karl dug the hole, she held the trunk.",
    "",
    "![Elisabeth, about 1950](medien/musterfamilie/diehl-elisabeth-1928.png)",
    "",
    "## Every autumn",
    "",
    "When the apples were ripe, the whole family came to pick them. There was **apple cake straight from the tray**, and the children were allowed up the ladder.",
    "",
    "The tree is still there. Thomas pruned it for the last time in 1998.",
  ],
};
const HIDE = { de: "Ausblenden", en: "Hide" };
const ALL_PLACES = { de: "Alle Orte", en: "All places" };
const TAGLINE = { de: "Dein Familienstammbaum – in einer Datei, die dir gehört.", en: "Your family tree – in a file that belongs to you." };

/** Beispiel-Datei mit der Geschichte bei Elisabeth Diehl (@I500005@). */
function gedWithStory(locale) {
  const [first, ...rest] = STORY[locale];
  // die Beispiel-Datei hat Windows-Zeilenenden
  const note = [`1 NOTE ${first}`, ...rest.map((line) => (line ? `2 CONT ${line}` : "2 CONT"))].join("\r\n");
  const anchor = "1 NAME Elisabeth /Diehl/\r\n";
  const text = readFileSync(GED, "utf8");
  if (!text.includes(anchor)) throw new Error("Elisabeth Diehl nicht in der Beispiel-Datei gefunden");
  return text.replace(anchor, `${note}\r\n${anchor}`);
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = [];

async function open(locale, startupPath, colorScheme) {
  // die App folgt dem Farbschema des Systems (Einstellung „Wie das System“)
  const context = await browser.newContext({ locale: locale === "de" ? "de-DE" : "en-GB", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await serveMedia(page, GED);
  await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText: gedWithStory(locale), startupPath });
  await page.goto(BASE);
  return page;
}

for (const [locale, scheme] of ["de", "en"].flatMap((l) => [[l, "light"], [l, "dark"]])) {
  const dir = `${OUT}${locale}/`;
  mkdirSync(dir, { recursive: true });
  const suffix = scheme === "dark" ? "-dark" : "";
  /** Bild der ganzen Seite oder – bei Dialogen – nur des Dialogs (ohne den abgedunkelten Hintergrund). */
  const shot = async (page, name, target = page) => {
    await page.waitForTimeout(500);
    await target.screenshot({ path: `${dir}${name}${suffix}.png` });
    console.log(`  ${locale}/${name}${suffix}.png`);
  };

  const page = await open(locale, GED_PATH, scheme);
  await page.locator(".filename").waitFor({ timeout: 15000 });
  // Importbericht ausblenden: Er lenkt auf dem Bild nur ab
  await page.locator(".banner.report").getByRole("button", { name: HIDE[locale], exact: true }).click();

  await shot(page, "tree");
  await gotoView(page, "fan");
  await shot(page, "fan");
  await gotoView(page, "map");
  await page.locator("main svg path").first().waitFor({ timeout: 20000 });
  // ganze Karte statt des Hauptgebiets: mit Ländergrenzen wirkt sie als Karte
  await page.getByRole("button", { name: ALL_PLACES[locale], exact: true }).click();
  await page.waitForTimeout(1200);
  await shot(page, "map");

  await gotoView(page, "list");
  await page.locator("tr", { hasText: "Elisabeth" }).filter({ hasText: "Diehl" }).first().click();
  await page.waitForFunction(() => [...document.querySelectorAll("aside img")].some((i) => i.complete && i.naturalWidth > 0));
  await shot(page, "person");

  // Familienchronik: Vorfahren von Karl Wegener, Dialog mit Vorschau des Inhalts
  await page.locator("tr", { hasText: "Karl" }).filter({ hasText: "Wegener" }).first().click();
  await action(page, "reports").click();
  await page.getByRole("dialog").locator("[data-action='chronicle']").click();
  await page.locator("section.preview h2").waitFor();
  await shot(page, "chronicle", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });

  // Recherche: Lücken im ganzen Stammbaum
  await gotoView(page, "research");
  await page.locator("[role='tab'][data-tab='gaps']").click();
  await page.waitForTimeout(300);
  await shot(page, "research");

  await gotoView(page, "stories");
  await page.locator("[data-story]").first().click();
  await page.locator("[data-story-reading] img").first().waitFor({ timeout: 10000 });
  await page.waitForFunction(() => [...document.querySelectorAll("[data-story-reading] img")].every((i) => i.complete && i.naturalWidth > 0));
  await shot(page, "story");

  await gotoView(page, "family");
  await page.locator("[data-action='exchange-send']").first().click();
  await page.getByRole("dialog").waitFor();
  await shot(page, "exchange", page.getByRole("dialog"));
  await page.context().close();

  // Umzugshilfe: vom Startbildschirm aus
  const start = await open(locale, null, scheme);
  await start.locator("[data-action='move']").click();
  await start.getByRole("dialog").waitFor();
  await shot(start, "move", start.getByRole("dialog"));
  await start.context().close();
}

// Vorschaubild für geteilte Links (1200 × 630), ohne Text aus dem Netz
{
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const logo = `data:image/svg+xml;base64,${Buffer.from(LOGO).toString("base64")}`;
  await page.setContent(`<!doctype html><html><body style="margin:0;width:1200px;height:630px;display:flex;flex-direction:column;justify-content:center;gap:36px;padding:0 96px;box-sizing:border-box;background:#f6f4ef;color:#2b2a26;font-family:system-ui,'Segoe UI',Roboto,'Noto Sans',sans-serif">
    <div style="display:flex;align-items:center;gap:28px"><img src="${logo}" width="120" height="120"><span style="font-size:104px;font-weight:750;letter-spacing:-3px">Stemmly</span></div>
    <div style="font-size:46px;line-height:1.25;max-width:980px;font-weight:500">${TAGLINE.en}</div>
    <div style="font-size:30px;color:#2a6447;font-weight:600">stemmly.app</div>
  </body></html>`);
  await page.screenshot({ path: OG });
  console.log("  public/og.png");
  await context.close();
}

await browser.close();
if (errors.length) {
  console.error(`Fehler in der App:\n  ${errors.slice(0, 5).join("\n  ")}`);
  process.exit(1);
}
console.log("Fertig.");
