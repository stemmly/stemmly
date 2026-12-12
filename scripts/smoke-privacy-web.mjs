// E2E-Smoke Datenschutz-Sicht (Plan 2.3) über den echten Server + Vite:
// Eigentümer teilt einen Baum mit einem Leser; der Leser sieht Lebende
// anonymisiert (Banner), nach „sieht Lebende“ vollständig. Zwei getrennte
// Browser-Kontexte (eigene Sessions).
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:5180";
const GED = new URL("../testdata/sonderfaelle.ged", import.meta.url).pathname;
const SHOTS = process.env.SHOTS;

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = [];
const benign = (t) => /Failed to load resource.*401/.test(t) || /\/api\/auth\/me/.test(t);

async function user(prefix) {
  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 1440, height: 900 } });
  const email = `${prefix}+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const res = await ctx.request.post(`${BASE}/api/auth/register`, { data: { email, password: "supersecret123" } });
  if (!res.ok()) throw new Error(`Registrierung fehlgeschlagen: ${res.status()}`);
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && !benign(m.text()) && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  return { ctx, page, email };
}

const owner = await user("owner");
const viewer = await user("viewer");

// Baum per API hochladen und mit dem Leser teilen
const created = await owner.ctx.request.post(`${BASE}/api/trees`, {
  data: { name: "Sonderfälle", gedcomText: readFileSync(GED, "utf8") },
});
const treeId = (await created.json()).tree.id;
await owner.ctx.request.post(`${BASE}/api/trees/${treeId}/members`, { data: { email: viewer.email, role: "viewer" } });

// Eigentümer: Freigabe-Dialog zeigt Schalter und Datenschutz-Voreinstellung
await owner.page.goto(BASE);
await owner.page.getByRole("button", { name: "Teilen" }).first().click();
const share = owner.page.locator('[role="dialog"][aria-label="Baum teilen"]');
await share.getByText("sieht Lebende", { exact: true }).waitFor({ timeout: 10000 });
check("Schalter „sieht Lebende“ beim Leser", !(await share.getByLabel("sieht Lebende").isChecked()));
const modeSelect = share.locator(".privacy select");
await modeSelect.waitFor();
check("Voreinstellung: Nachname bleibt", (await modeSelect.inputValue()) === "surname");
const saved = owner.page.waitForResponse((r) => r.url().includes("/settings") && r.request().method() === "PATCH");
await modeSelect.selectOption("replace");
await saved;
if (SHOTS) await owner.page.screenshot({ path: `${SHOTS}/freigabe-datenschutz.png` });

// Leser: anonymisiert mit Hinweis
const openTree = async () => {
  await viewer.page.goto(BASE);
  await viewer.page.locator("ul li button.open").first().click();
  await viewer.page.locator(".filename").waitFor({ timeout: 15000 });
};
await openTree();
const banner = viewer.page.locator(".banner.privacy");
check("Leser: Datenschutz-Hinweis", /2 lebende Personen sind/.test(await banner.innerText()), await banner.innerText().catch(() => ""));
check("Leser: kein Importbericht der bereinigten Fassung", (await viewer.page.locator(".banner.report").count()) === 0);
await viewer.page.locator("header nav").getByRole("button", { name: "Personen", exact: true }).click();
const list = await viewer.page.locator("table").innerText();
check("Leser: „Lebende Person“ statt Namen", /Lebende Person/.test(list) && !/Sophie/.test(list) && !/14\. Mai 1985/.test(list));
if (SHOTS) await viewer.page.screenshot({ path: `${SHOTS}/leser-datenschutz.png` });

// Eigentümer erteilt die Freigabe
const patched = owner.page.waitForResponse((r) => r.url().includes("/members/") && r.request().method() === "PATCH");
await share.getByLabel("sieht Lebende").check();
await patched;
await openTree();
check("Leser mit Freigabe: kein Hinweis", (await viewer.page.locator(".banner.privacy").count()) === 0);
await viewer.page.locator("header nav").getByRole("button", { name: "Personen", exact: true }).click();
check("Leser mit Freigabe: Namen sichtbar", /Sophie Brenner/.test(await viewer.page.locator("table").innerText()));

await owner.ctx.request.delete(`${BASE}/api/trees/${treeId}`);
check("Keine Konsolen-/Seitenfehler", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures === 0 ? "\nDatenschutz-E2E bestanden." : `\n${failures} Check(s) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
