// UI-Audit: Bildschirmfotos aller Ansichten, Reiter und Dialoge mit der
// Musterfamilie (vorher/nachher-Vergleich bei Änderungen an der Oberfläche).
//
//   npm run dev:desktop-ui -- --port 1420
//   npm run ui:screenshots -- vorher        → ui-audit/vorher/*.png
//
// Optional: LOCALE=en, THEME=dark, WIDTH=1100 HEIGHT=700
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { chromium } from "playwright";
// @ts-expect-error – JavaScript-Hilfsmodul ohne Typen
import { installFakeTauri, serveMedia } from "./lib/fake-tauri.mjs";
import { de } from "../src/lib/i18n/de";
import { en } from "../src/lib/i18n/en";

const BASE = process.env.BASE_URL ?? "http://localhost:1420";
const GED = new URL("../testdata/musterfamilie.ged", import.meta.url).pathname;
const GED_PATH = "/fake/ordner/musterfamilie.ged";
const label = process.argv[2] ?? "aktuell";
const locale = process.env.LOCALE === "en" ? "en" : "de";
const t = locale === "en" ? en : de;
const theme = process.env.THEME === "dark" ? "dark" : "light";
const width = Number(process.env.WIDTH ?? 1440);
const height = Number(process.env.HEIGHT ?? 900);
const OUT = new URL(`../ui-audit/${label}/`, import.meta.url).pathname;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const context = await browser.newContext({
  locale: locale === "en" ? "en-US" : "de-DE",
  viewport: { width, height },
  colorScheme: theme,
});
const page = await context.newPage();
const errors: string[] = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await serveMedia(page, GED);
const gedText = readFileSync(GED, "utf8");

let counter = 0;
const failed: string[] = [];
async function shot(name: string) {
  await page.waitForTimeout(350);
  const file = `${String(++counter).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: OUT + file });
  console.log(`  ${file}`);
}
/** Ein Schritt darf scheitern (die Oberfläche ändert sich); er wird dann gemeldet statt abzubrechen. */
async function step(name: string, run: () => Promise<void>) {
  try {
    await run();
    await shot(name);
  } catch (e) {
    failed.push(`${name}: ${String(e).split("\n")[0]}`);
  }
}

const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
const openFile = async () => {
  await page.goto(BASE);
  await page.locator("[data-file-open], .filename").first().waitFor({ timeout: 15000 });
};
const view = async (id: keyof typeof de.views) => {
  // Ahnentafel und Fächer liegen im Umschalter der Stammbaum-Ansicht
  if (id === "pedigree" || id === "fan") await page.locator("nav [data-view='tree']").click();
  await page.locator(`[data-view='${id}']`).first().click();
  await page.waitForTimeout(400);
};
const person = async (name: string) => {
  await view("list");
  await page.locator("tr", { hasText: name }).first().click();
  await page.locator("aside").first().waitFor();
};

// --- Startbildschirm (ohne Startdatei) ---
await page.addInitScript(installFakeTauri, { gedPath: GED_PATH, gedText, startupPath: null });
await page.goto(BASE);
await page.waitForTimeout(800);
await shot("start-leer");

// --- mit geöffneter Musterfamilie ---
await context.clearCookies();
const page2 = page;
await page2.addInitScript(() => {
  // zweites Init-Skript: Startdatei setzen (das erste hat das Fake-Tauri bereits eingerichtet)
  const inner = window.__TAURI_INTERNALS__.invoke;
  let first = true;
  window.__TAURI_INTERNALS__.invoke = (cmd: string, ...rest: unknown[]) => {
    if (cmd === "startup_file" && first) {
      first = false;
      return Promise.resolve("/fake/ordner/musterfamilie.ged");
    }
    return inner(cmd, ...rest);
  };
});
await openFile();

for (const id of Object.keys(de.views) as (keyof typeof de.views)[]) {
  await step(`ansicht-${id}`, () => view(id));
}

await step("person-detail", () => person("Jonas Wegener"));
await step("person-bearbeiten", async () => {
  await page.locator("aside").getByRole("button", { name: t.personDetail.edit }).click();
});
await step("person-bearbeiten-unten", async () => {
  await page.locator("aside").evaluate((el) => {
    const scroller = [el, ...el.querySelectorAll("*")].find((n) => n.scrollHeight > n.clientHeight + 50 && getComputedStyle(n).overflowY !== "visible");
    scroller?.scrollTo(0, scroller.scrollHeight);
  });
});
await step("person-neues-ereignis", async () => {
  await page.locator("aside").getByRole("button", { name: t.personEdit.addEvent }).click();
});

await openFile();
await step("baum-mit-detail", async () => {
  await view("tree");
  await page.locator("svg g.card").filter({ hasText: "Jonas" }).first().click();
});

await openFile();
await view("research");
for (const tab of ["tabIssues", "tabGaps", "tabIntegrity", "tabDuplicates", "tabChanges", "tabTasks"] as const) {
  await step(`pruefen-${tab.slice(3).toLowerCase()}`, async () => {
    await page.locator("main button", { hasText: t.researchView[tab] }).first().click();
  });
}
await step("pruefen-regeln", async () => {
  await page.locator("main button", { hasText: t.researchView.tabIssues }).first().click();
  await button(t.researchView.rules).click();
});
await openFile();
await step("duplikate-vergleichen", async () => {
  await view("research");
  await page.locator("main button", { hasText: t.researchView.tabDuplicates }).first().click();
  await page.locator("button", { hasText: t.researchView.compare }).first().click();
});

await openFile();
await step("quelle-offen", async () => {
  await view("sources");
  await page.locator("main li, main tr").filter({ hasText: /Kirchenbuch|Standesamt|Register/ }).first().click();
});
await step("karte-orte", async () => {
  await view("map");
  await page.locator("button", { hasText: t.geoView.tabPlaces }).first().click();
});
await step("statistik-jahrestage", async () => {
  await view("stats");
  await page.locator("button", { hasText: t.statsView.tabDays }).first().click();
});

for (const [name, action] of [
  ["dialog-berichte", "reports"],
  ["dialog-export", "export"],
  ["dialog-einstellungen", "settings"],
  ["dialog-ueber", "about"],
  ["dialog-funde-senden", "exchange-send"],
] as const) {
  await openFile();
  await step(name, async () => {
    await page.locator(`[data-action='${action}']`).first().click();
  });
}
await openFile();
await step("dialog-drucken", async () => {
  await view("tree");
  await page.locator(".view-toolbar .menu > button").click();
  await page.getByRole("menuitem", { name: t.common.printPdf }).click();
});
await openFile();
await step("dialog-filter", async () => {
  await view("list");
  await page.locator("button", { hasText: t.filterSelect.edit }).first().click();
});
await openFile();
await step("verwandtschaft", async () => {
  await person("Jonas Wegener");
  await page.locator("aside .head-actions .menu > button").click();
  await page.getByRole("menuitem", { name: t.personDetail.relation }).click();
});
await openFile();
await step("befehlspalette", async () => {
  await page.keyboard.press("Control+k");
});
await step("befehlspalette-suche", async () => {
  await page.keyboard.type("weg");
});

// Assistent „Neuer Stammbaum“ (vom Startbildschirm aus)
await page.keyboard.press("Escape");
await page.locator("[data-action='home']").click();
await step("start-mit-zuletzt", async () => {
  await page.locator("[data-action='new-tree']").waitFor();
});
await step("assistent-du", async () => {
  await page.locator("[data-action='new-tree']").click();
  const dlg = page.getByRole("dialog");
  await dlg.locator("input[type='text']").nth(0).fill("Jonas");
  await dlg.locator("input[type='text']").nth(1).fill("Wegener");
  await dlg.locator("input[type='text']").nth(2).fill("2.4.1984");
});
await step("assistent-eltern", async () => {
  await page.locator("[data-action='wizard-next']").click();
  await page.getByRole("dialog").locator("input[type='text']").nth(0).fill("Thomas");
});
await step("assistent-grosseltern", async () => {
  await page.locator("[data-action='wizard-next']").click();
});
await step("assistent-speichern", async () => {
  await page.locator("[data-action='wizard-next']").click();
});

await browser.close();
console.log(`\n${counter} Bildschirmfotos in ${OUT}`);
if (failed.length) console.log(`Nicht erreicht:\n  ${failed.join("\n  ")}`);
if (errors.length) console.log(`Konsolenfehler:\n  ${[...new Set(errors)].slice(0, 10).join("\n  ")}`);
