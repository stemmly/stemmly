// Homepage (apps/website): baut die Seite und prüft sie im Browser —
// alle Seiten in beiden Sprachen, Verweise, Barrierefreiheit, Download mit
// Erkennung des Betriebssystems, Unterstützen, Impressum, Online-Demo und vor
// allem das Versprechen der Datenschutzerklärung: keine Cookies, keine
// Anfragen an fremde Server.
//
// Voraussetzung: `npm run build:demo` (die Online-Demo gehört zur Seite).
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { serveStatic } from "./lib/static-server.mjs";
import { findA11yProblems } from "./lib/a11y.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const SITE = join(ROOT, "apps/website");
const RELEASE_FIXTURE = join(ROOT, "testdata/release/github-latest.json");
const SHOTS = process.env.SHOTS;
const ENV = { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" };
const ASSET = "https://github.com/stemmly/stemmly/releases/download/v1.2.3/";

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

if (!existsSync(join(ROOT, "dist-demo/index.html"))) {
  console.error("dist-demo fehlt. Erst bauen: npm run build:demo");
  process.exit(1);
}

/** Baut die Seite in einen eigenen Ordner; liefert { status, output }. */
function build(outDir, env = {}) {
  const run = spawnSync("npx", ["astro", "build", "--outDir", outDir], { cwd: SITE, env: { ...ENV, ...env }, encoding: "utf8" });
  return { status: run.status, output: `${run.stdout}\n${run.stderr}` };
}

const tmp = mkdtempSync(join(tmpdir(), "stemmly-site-"));
const DRAFT = join(tmp, "draft");
const LIVE = join(tmp, "live");
const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });

try {
  // ---------------------------------------------------------------- Bauen
  // Entwurf und Abbruch mit leeren Betreiberangaben, egal was in site.ts steht.
  const NO_LEGAL = { STEMMLY_SITE_TEST_CONFIG: JSON.stringify({ legal: { street: "", postalCode: "", city: "", email: "" } }) };
  const draft = build(DRAFT, NO_LEGAL);
  check("Seite baut (Entwurf: ohne Release, ohne Betreiberangaben)", draft.status === 0, draft.output.split("\n").filter((l) => /error/i.test(l)).slice(0, 3).join(" | "));

  const strict = build(join(tmp, "strict"), { ...NO_LEGAL, STEMMLY_SITE_STRICT: "1" });
  check(
    "Veröffentlichung ohne vollständiges Impressum bricht ab",
    strict.status !== 0 && /legal\.street/.test(strict.output) && /legal\.email/.test(strict.output),
    strict.status === 0 ? "Build lief durch" : "",
  );

  const live = build(LIVE, {
    STEMMLY_SITE_STRICT: "1",
    STEMMLY_RELEASE_FILE: RELEASE_FIXTURE,
    STEMMLY_SITE_TEST_CONFIG: JSON.stringify({
      legal: { street: "Musterweg 1", postalCode: "12345", city: "Musterstadt", email: "kontakt@example.org" },
      support: { githubSponsors: "https://github.com/sponsors/stemmly", kofi: "https://ko-fi.com/stemmly" },
    }),
  });
  check("Veröffentlichung mit vollständigen Angaben und Release baut", live.status === 0, live.output.split("\n").filter((l) => /error/i.test(l)).slice(0, 3).join(" | "));
  if (draft.status !== 0 || live.status !== 0) throw new Error("Build fehlgeschlagen");

  // ---------------------------------------------------------------- Entwurf: alle Seiten
  const server = await serveStatic([{ prefix: "/", dir: DRAFT }]);
  const sitemap = readFileSync(join(DRAFT, "sitemap-0.xml"), "utf8");
  const paths = [...sitemap.matchAll(/<loc>https:\/\/stemmly\.app([^<]*)<\/loc>/g)].map((m) => m[1]).sort();
  const dePaths = paths.filter((p) => !p.startsWith("/en/"));
  const enPaths = paths.filter((p) => p.startsWith("/en/"));
  check("Sitemap nennt alle Seiten", paths.length === 58, `${paths.length} Seiten`);
  check("Jede Seite gibt es auf Deutsch und Englisch", JSON.stringify(dePaths.map((p) => `/en${p}`)) === JSON.stringify(enPaths));
  check("Sitemap enthält weder Demo noch Fehlerseite noch Impressum", !paths.some((p) => /demo|404|imprint/.test(p)));

  const context = await browser.newContext({ locale: "de-DE", viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const foreign = [];
  const failed = [];
  const errors = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (!["data:", "blob:"].includes(url.protocol) && url.origin !== server.url) foreign.push(r.url());
  });
  page.on("response", (r) => r.status() >= 400 && failed.push(`${r.status()} ${new URL(r.url()).pathname}`));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));

  const problems = { head: [], h1: [], a11y: [], alt: [], overflow: [], lang: [], structured: [] };
  const titles = new Map();
  const links = new Set();
  for (const path of paths) {
    await page.goto(server.url + path);
    const locale = path.startsWith("/en/") ? "en" : "de";
    const info = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      title: document.title,
      description: document.querySelector("meta[name=description]")?.content ?? "",
      canonical: document.querySelector("link[rel=canonical]")?.href ?? "",
      alternates: Object.fromEntries([...document.querySelectorAll("link[rel=alternate][hreflang]")].map((l) => [l.hreflang, l.href])),
      h1: document.querySelectorAll("h1").length,
      noAlt: [...document.querySelectorAll("img")].filter((i) => !i.alt.trim()).length,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
      current: document.querySelector("nav.menu a[aria-current=page]")?.textContent?.trim() ?? "",
      structured: [...document.querySelectorAll("script[type='application/ld+json']")].map((s) => s.textContent),
    }));
    if (info.lang !== locale) problems.lang.push(path);
    if (!info.title || !info.description || info.canonical !== `https://stemmly.app${path}`) problems.head.push(path);
    const other = locale === "de" ? `https://stemmly.app/en${path}` : `https://stemmly.app${path.replace(/^\/en/, "")}`;
    if (info.alternates[locale] !== `https://stemmly.app${path}` || info.alternates[locale === "de" ? "en" : "de"] !== other) problems.head.push(`${path} (hreflang)`);
    if (info.h1 !== 1) problems.h1.push(`${path}: ${info.h1}`);
    if (info.noAlt) problems.alt.push(path);
    if (info.overflow) problems.overflow.push(path);
    if (titles.has(info.title)) problems.head.push(`${path}: Titel doppelt mit ${titles.get(info.title)}`);
    titles.set(info.title, path);
    for (const href of info.links) links.add(href);
    // Strukturierte Angaben: nur auf Start- und Download-Seite, kostenlos, ohne Bewertungen
    if (/^\/(en\/)?(download\/)?$/.test(path)) {
      let data = null;
      try {
        data = info.structured.length === 1 ? JSON.parse(info.structured[0]) : null;
      } catch {}
      const ok =
        data?.["@type"] === "SoftwareApplication" &&
        data.name === "Stemmly" &&
        data.offers?.price === "0" &&
        data.url === `https://stemmly.app${locale === "en" ? "/en/" : "/"}` &&
        data.downloadUrl === `https://stemmly.app${locale === "en" ? "/en" : ""}/download/` &&
        (path.includes("download") || data.description === info.description) &&
        !("aggregateRating" in data) &&
        !("review" in data) &&
        !("softwareVersion" in data);
      if (!ok) problems.structured.push(path);
    } else if (info.structured.length) problems.structured.push(`${path}: unerwartet`);
    const a11y = await findA11yProblems(page);
    if (a11y.length) problems.a11y.push(`${path}: ${a11y[0]}`);
  }
  check("Sprache der Seite stimmt (lang)", problems.lang.length === 0, problems.lang.join(", "));
  check("Titel, Beschreibung, Adresse und Sprachfassungen im Kopf", problems.head.length === 0, problems.head.slice(0, 4).join(" | "));
  check("Strukturierte Angaben nur auf Start- und Download-Seite, ohne Bewertungen", problems.structured.length === 0, problems.structured.join(", "));
  check("Genau eine Hauptüberschrift je Seite", problems.h1.length === 0, problems.h1.join(", "));
  check("Alle Bilder haben einen Alternativtext", problems.alt.length === 0, problems.alt.join(", "));
  check("Knöpfe und Felder benannt, per Tastatur bedienbar", problems.a11y.length === 0, problems.a11y.slice(0, 3).join(" | "));
  check("Nichts ragt seitlich über den Bildschirm (1280 px)", problems.overflow.length === 0, problems.overflow.join(", "));

  // Verweise
  const internal = [...links].filter((h) => h.startsWith("/"));
  const broken = [];
  for (const href of internal) {
    const [pathPart, hash] = href.split("#");
    const res = await page.request.get(server.url + pathPart);
    if (res.status() !== 200) broken.push(`${href} → ${res.status()}`);
    else if (hash && !new RegExp(`id="${hash}"`).test(await res.text())) broken.push(`${href} → Anker fehlt`);
  }
  check(`Alle ${internal.length} internen Verweise führen ans Ziel`, broken.length === 0, broken.slice(0, 5).join(" | "));
  const external = [...links].filter((h) => !h.startsWith("/") && !h.startsWith("#") && !h.startsWith("mailto:"));
  const allowed = external.every((h) => /^https:\/\/(github\.com\/stemmly\/stemmly|docs\.github\.com)(\/|$)/.test(h));
  check("Externe Verweise nur zu GitHub, alle per HTTPS", allowed, external.filter((h) => !/^https:\/\/(github\.com\/stemmly\/stemmly|docs\.github\.com)/.test(h)).join(", "));

  // Datenschutz: Was die Erklärung zusagt, muss stimmen
  check("Keine Anfrage an fremde Server", foreign.length === 0, foreign.slice(0, 3).join(", "));
  check("Keine Cookies", (await context.cookies()).length === 0);
  check("Nichts im lokalen Speicher des Browsers", (await page.evaluate(() => localStorage.length + sessionStorage.length)) === 0);
  check("Keine fehlenden Dateien, keine Skriptfehler", failed.length === 0 && errors.length === 0, [...failed, ...errors].slice(0, 3).join(" | "));
  const privacy = await (await page.request.get(`${server.url}/privacy/`)).text();
  check("Datenschutzerklärung nennt Hosting, Speicherdauer, Demo ohne Speicher und Update-Suche", /netcup GmbH/.test(privacy) && /nach 7 Tagen/.test(privacy) && /14 weitere Tage/.test(privacy) && !/GitHub Pages/.test(privacy) && /speichert nichts auf deinem Gerät/.test(privacy) && /neue Version/.test(privacy));
  check("… mit hervorgehobenem Widerspruchsrecht, Aufsichtsbehörde und Mail-Verarbeitung", /data-legal="objection"[^>]*>\s*<strong>Widerspruchsrecht/.test(privacy) && /LfD Niedersachsen/.test(privacy) && /Mailservern der netcup GmbH/.test(privacy) && /conduct@stemmly\.app/.test(privacy));
  check("… und nennt Search Console und Bing Webmaster Tools, ohne etwas einzubinden", /data-legal="search-console"[^>]*>[^<]*Google Search Console[^<]*Bing\s+Webmaster Tools[^<]*nichts eingebunden/.test(privacy));

  // Navigation und Sprache
  await page.goto(`${server.url}/features/`);
  check("Navigation markiert die aktuelle Seite", (await page.locator("nav.menu a[aria-current=page]").innerText()) === "Funktionen");
  await page.keyboard.press("Tab");
  check("Erster Tab-Schritt: „Zum Inhalt springen“", (await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Zum Inhalt springen");
  check("Sprachwechsel führt zur selben Seite", (await page.locator("[data-language-switch]").getAttribute("href")) === "/en/features/");
  check("Kein Sprachhinweis, wenn die Sprache passt", await page.locator("[data-lang-hint]").isHidden());
  check("Online-Demo in der Sprache der Seite", (await page.locator("nav.menu a", { hasText: "Online-Demo" }).getAttribute("href")) === "/demo/?lang=de");
  {
    // Bildschirmfotos folgen dem Design des Systems
    const shotSrc = async (colorScheme) => {
      const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 1280, height: 900 }, colorScheme });
      const p = await ctx.newPage();
      await p.goto(`${server.url}/`);
      const img = p.locator(".shot img").first();
      await img.evaluate((el) => (el.complete ? null : new Promise((r) => el.addEventListener("load", r, { once: true }))));
      const src = await img.evaluate((el) => el.currentSrc);
      await ctx.close();
      return src;
    };
    const light = await shotSrc("light");
    const dark = await shotSrc("dark");
    check("Bildschirmfotos hell und dunkel passend zum System", /\/tree\./.test(light) && /\/tree-dark\./.test(dark), `${light.split("/").pop()} / ${dark.split("/").pop()}`);
  }
  {
    const english = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 800 } });
    const p = await english.newPage();
    await p.goto(`${server.url}/help/install/`);
    const hint = p.locator("[data-lang-hint]");
    check("Englischer Browser auf deutscher Seite: Hinweis statt Umleitung", (await hint.isVisible()) && new URL(p.url()).pathname === "/help/install/", await hint.innerText());
    check("… mit Verweis auf dieselbe Seite", (await hint.locator("a").getAttribute("href")) === "/en/help/install/");
    check("Schmaler Bildschirm (390 px): nichts ragt über", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/site-mobil-anleitung.png`, fullPage: true });
    for (const path of ["/", "/download/", "/features/", "/project/"]) {
      await p.goto(server.url + path);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (wide) check(`Schmaler Bildschirm: ${path} ragt über`, false);
    }
    await english.close();
  }

  // Entwurf: Download, Unterstützen, Impressum
  await page.goto(`${server.url}/download/`);
  check("Ohne Release: Hinweis statt toter Download-Knöpfe", (await page.locator("[data-download='pending']").count()) === 1 && (await page.locator("[data-download='primary']").count()) === 0);
  check("Download-Seite nennt die „Code signing policy“", (await page.locator("#code-signing a").getAttribute("href")) === "/project/#code-signing");
  await page.goto(`${server.url}/support/`);
  check("Unterstützen ist ohne Release nicht freigeschaltet", (await page.locator("[data-support]").getAttribute("data-support")) === "pending" && (await page.locator("[data-platform]").count()) === 0);
  check("… und sagt, dass es keine Spendenbescheinigung gibt", /keine Spende im steuerlichen Sinn/.test(await page.locator("main").innerText()));
  await page.goto(`${server.url}/imprint/`);
  check("Entwurf: Impressum zeigt deutlich, dass Angaben fehlen", (await page.locator("[data-legal='incomplete']").count()) === 1);
  check("Impressum nicht für Suchmaschinen", (await page.locator("meta[name='robots'][content='noindex']").count()) === 1);
  await page.goto(`${server.url}/project/`);
  check("Projektseite: Signatur ehrlich als „noch nicht“ beschrieben", (await page.locator("[data-signing-status]").getAttribute("data-signing-status")) === "unsigned" && !/SignPath/.test(await page.locator("main").innerText()));

  // Fehlerseite
  const missing = await page.goto(`${server.url}/gibt-es-nicht/`);
  const notFound = await page.locator("main").innerText();
  check("Unbekannte Adresse: Fehlerseite in beiden Sprachen", missing.status() === 404 && /Seite nicht gefunden/.test(notFound) && /Page not found/i.test(notFound));

  // Online-Demo als Teil der Seite
  await page.goto(`${server.url}/demo/?lang=de`);
  await page.locator(".filename").waitFor({ timeout: 20000 });
  check("Online-Demo läuft unter /demo/", /264 Personen/.test(await page.locator(".filename").innerText()));
  await page.locator("[data-action='demo-download']").click();
  await page.waitForURL("**/download/");
  check("Aus der Demo zurück zur Download-Seite", new URL(page.url()).pathname === "/download/");
  // Die Datenschutzerklärung sagt zu: Die Demo speichert nichts auf dem Gerät.
  // ?lang=en weicht von der Browsersprache ab und würde sonst gespeichert.
  await page.goto(`${server.url}/demo/?lang=en`);
  await page.locator(".filename").waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  const stored = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  check("Online-Demo speichert nichts im Browser", stored[0] === 0 && stored[1] === 0 && stored[2] === "", JSON.stringify(stored));

  // Sonstige Dateien
  const robots = readFileSync(join(DRAFT, "robots.txt"), "utf8");
  const htaccess = readFileSync(join(DRAFT, ".htaccess"), "utf8");
  check("robots.txt, .htaccess, Vorschaubild und Symbol liegen bei", /Sitemap: https:\/\/stemmly\.app\/sitemap-index\.xml/.test(robots) && /ErrorDocument 404 \/404\.html/.test(htaccess) && /Strict-Transport-Security/.test(htaccess) && !existsSync(join(DRAFT, "CNAME")) && existsSync(join(DRAFT, "og.png")) && existsSync(join(DRAFT, "favicon.svg")));
  if (SHOTS) {
    for (const [name, path] of [["start", "/"], ["funktionen", "/features/"], ["projekt", "/project/"], ["anleitung", "/help/first-steps/"], ["datenschutz", "/privacy/"]]) {
      await page.goto(server.url + path);
      await page.screenshot({ path: `${SHOTS}/site-${name}.png`, fullPage: true });
    }
  }
  await context.close();
  await server.close();

  // ---------------------------------------------------------------- Veröffentlichung: mit Release
  const liveServer = await serveStatic([{ prefix: "/", dir: LIVE }]);
  const agents = {
    windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
    macos: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    linux: "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
  };
  const expected = { windows: "Stemmly_1.2.3_x64-setup.exe", macos: "Stemmly_1.2.3_universal.dmg", linux: "Stemmly_1.2.3_amd64.AppImage" };
  for (const [os, userAgent] of Object.entries(agents)) {
    const ctx = await browser.newContext({ locale: "de-DE", userAgent });
    const p = await ctx.newPage();
    // navigator.platform folgt in Chromium nicht dem User-Agent: wie auf dem echten System setzen
    await p.addInitScript((value) => Object.defineProperty(navigator, "platform", { get: () => value }), os === "windows" ? "Win32" : os === "macos" ? "MacIntel" : "Linux x86_64");
    await p.goto(`${liveServer.url}/download/`);
    const visible = await p.locator("[data-download='primary'] .for-os:visible a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    check(`Download erkennt ${os}: genau das passende Paket`, visible.length === 1 && visible[0] === ASSET + expected[os], visible.join(", "));
    if (SHOTS && os === "windows") await p.screenshot({ path: `${SHOTS}/site-download.png`, fullPage: true });
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ locale: "de-DE", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", viewport: { width: 390, height: 800 } });
    const p = await ctx.newPage();
    await p.goto(`${liveServer.url}/download/`);
    check("Telefon: Hinweis auf die Online-Demo statt eines Pakets", (await p.locator(".for-os[data-for='mobile']").isVisible()) && (await p.locator("[data-download='primary'] .for-os:visible a.button").count()) === 0);
    check("… die Tabelle aller Pakete passt trotzdem auf den Bildschirm", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ locale: "en-GB", javaScriptEnabled: false });
    const p = await ctx.newPage();
    await p.goto(`${liveServer.url}/en/download/`);
    check("Ohne JavaScript: alle drei Pakete zur Wahl", (await p.locator("[data-download='primary'] .for-os:visible a.button").count()) === 3);
    const rows = await p.locator("tbody tr").evaluateAll((trs) => trs.map((tr) => `${tr.dataset.kind}:${tr.querySelector("a").getAttribute("href").split("/").pop()}`));
    check(
      "Tabelle: fünf Pakete, ohne Update-Paket und Signaturen",
      JSON.stringify(rows) === JSON.stringify(["nsis:Stemmly_1.2.3_x64-setup.exe", "dmg:Stemmly_1.2.3_universal.dmg", "appimage:Stemmly_1.2.3_amd64.AppImage", "deb:Stemmly_1.2.3_amd64.deb", "rpm:Stemmly-1.2.3-1.x86_64.rpm"]),
      rows.join(", "),
    );
    const text = await p.locator("main").innerText();
    check("Englisch: Version, Datum und Größe", /Version 1\.2\.3, 31 January 2027/.test(text) && /84 MB/.test(text), text.match(/Version[^\n]*/)?.[0] ?? "");
    check("Prüfsummen verlinkt", (await p.getByRole("link", { name: /SHA256SUMS/ }).getAttribute("href")) === `${ASSET}SHA256SUMS`);
    const hrefs = await p.locator("main a[href^='https://github.com/stemmly/stemmly/releases/download/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    check("Alle Downloads zeigen auf das Release v1.2.3", hrefs.length >= 9 && hrefs.every((h) => h.startsWith(ASSET)));

    const ld = JSON.parse(await p.locator("script[type='application/ld+json']").textContent());
    check("Strukturierte Angaben nennen die Version des Releases", ld.softwareVersion === "1.2.3" && ld.releaseNotes?.endsWith("/v1.2.3"), `${ld.softwareVersion} ${ld.releaseNotes}`);

    await p.goto(`${liveServer.url}/en/support/`);
    const platforms = await p.locator("[data-platform]").evaluateAll((as) => as.map((a) => `${a.dataset.platform}=${a.getAttribute("href")}`));
    check("Unterstützen: nur eingerichtete Wege, erst mit Release", JSON.stringify(platforms) === JSON.stringify(["githubSponsors=https://github.com/sponsors/stemmly", "kofi=https://ko-fi.com/stemmly"]), platforms.join(", "));
    const livePrivacy = await (await p.request.get(`${liveServer.url}/privacy/`)).text();
    check("Datenschutzerklärung nennt nur die eingerichteten Wege", /data-legal="support"[^>]*>GitHub Sponsors und Ko-fi</.test(livePrivacy) && !/Liberapay/.test(livePrivacy));
    await p.goto(`${liveServer.url}/imprint/`);
    const address = await p.locator("[data-legal='address']").innerText();
    check("Impressum vollständig: Name und Anschrift, kein Entwurfshinweis", /Nico Hilgert/.test(address) && /Musterweg 1/.test(address) && /12345\s+Musterstadt/.test(address) && (await p.locator("[data-legal='incomplete']").count()) === 0, address.replace(/\n/g, ", "));
    check("… mit E-Mail-Adresse", (await p.locator("a[href^='mailto:']").getAttribute("href")) === "mailto:kontakt@example.org");
    await ctx.close();
  }
  await liveServer.close();
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failures === 0 ? "\nAlle Prüfungen bestanden." : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
