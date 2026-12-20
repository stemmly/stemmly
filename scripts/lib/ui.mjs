// Bedienhilfen für die Smoke-Tests: Navigation über die Seitenleiste und
// Aktionen der Kopfzeile, unabhängig von Beschriftung und Sprache.

const VIEW_IDS = {
  Stammbaum: "tree",
  Personen: "list",
  Ahnentafel: "pedigree",
  Fächer: "fan",
  Verwandtschaft: "relation",
  Karte: "map",
  Quellen: "sources",
  Prüfen: "research",
  Statistik: "stats",
  Zeitleiste: "timeline",
  Geschichten: "stories",
  Fotos: "photos",
};

/** Wechselt die Ansicht; `view` ist die deutsche Bezeichnung oder die Kennung (`tree`, `list` …). */
export async function gotoView(page, view) {
  const id = VIEW_IDS[view] ?? view;
  // Ahnentafel und Fächer liegen im Umschalter der Stammbaum-Ansicht
  if (id === "pedigree" || id === "fan") await page.locator("nav.main-nav [data-view='tree']").click();
  await page.locator(`[data-view='${id}']`).first().click();
}

/** Knopf der Kopfzeile bzw. Seitenleiste: home, save, export, reports, settings, about, search. */
export const action = (page, name) => page.locator(`[data-action='${name}']`).first();

/** Wählt einen Eintrag im Menü „Weitere Aktionen“ der Kopfzeile. */
export async function menuItem(page, name) {
  await page.locator("header.topbar .menu > button").click();
  await page.getByRole("menuitem", { name }).click();
}
