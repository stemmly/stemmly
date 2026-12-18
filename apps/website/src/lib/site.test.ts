// Bausteine der Homepage, die sich ohne Browser prüfen lassen: neueste
// Version für die Download-Seite, Pflichtangaben, Adressen und der Gleichlauf
// der Anleitungen in beiden Sprachen.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legalProblems, site } from "../config/site";
import { demoHref, formatDate, href, LOCALES, PAGES } from "../i18n";
import { parseRelease } from "./release";
import { jsonLd, softwareApplication } from "./structured";

const fixture = () => JSON.parse(readFileSync(new URL("../../../../testdata/release/github-latest.json", import.meta.url), "utf8"));

describe("Neueste Version (Download-Seite)", () => {
  it("nennt die fünf Installationspakete in der Reihenfolge der Seite", () => {
    const release = parseRelease(fixture());
    expect(release?.version).toBe("1.2.3");
    expect(release?.date).toBe("2027-01-31T10:00:00Z");
    expect(release?.assets.map((a) => `${a.os}:${a.kind}`)).toEqual(["windows:nsis", "macos:dmg", "linux:appimage", "linux:deb", "linux:rpm"]);
    // Update-Paket, Signaturen und Listen sind nichts zum Herunterladen von Hand
    expect(release?.assets.map((a) => a.name).join(" ")).not.toMatch(/\.sig|\.tar\.gz|latest\.json|SHA256SUMS/);
    expect(release?.checksumsUrl).toMatch(/\/v1\.2\.3\/SHA256SUMS$/);
    for (const asset of release?.assets ?? []) expect(asset.url).toMatch(/^https:\/\/github\.com\/stemmly\/stemmly\/releases\/download\/v1\.2\.3\//);
  });

  it("bietet Entwürfe und Vorabversionen nicht an", () => {
    expect(parseRelease({ ...fixture(), draft: true })).toBeNull();
    expect(parseRelease({ ...fixture(), prerelease: true })).toBeNull();
    expect(parseRelease({ ...fixture(), published_at: null })).toBeNull();
    expect(parseRelease({ ...fixture(), assets: [] })).toBeNull();
  });
});

describe("Strukturierte Angaben für Suchmaschinen", () => {
  it("beschreiben Stemmly als kostenloses Programm in der Sprache der Seite", () => {
    const de = softwareApplication("de", null);
    const en = softwareApplication("en", null);
    expect(de).toMatchObject({ "@type": "SoftwareApplication", name: "Stemmly", url: "https://stemmly.app/", downloadUrl: "https://stemmly.app/download/", offers: { price: "0", priceCurrency: "EUR" } });
    expect(en).toMatchObject({ url: "https://stemmly.app/en/", downloadUrl: "https://stemmly.app/en/download/", applicationSubCategory: "Genealogy" });
    expect(String(de.description)).toMatch(/Stammbaum-Programm/);
    expect(String(en.description)).toMatch(/family tree/i);
  });

  it("nennen die Version nur, wenn sie bekannt ist, und nie Bewertungen", () => {
    expect(softwareApplication("de", null)).not.toHaveProperty("softwareVersion");
    const withRelease = softwareApplication("de", parseRelease(fixture()));
    expect(withRelease).toMatchObject({ softwareVersion: "1.2.3" });
    expect(String(withRelease.releaseNotes)).toMatch(/\/v1\.2\.3$/);
    for (const key of ["aggregateRating", "review", "interactionStatistic"]) expect(withRelease).not.toHaveProperty(key);
  });

  it("lassen sich gefahrlos in die Seite schreiben", () => {
    const text = jsonLd({ name: "</script><script>alert(1)</script>" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("Betreiberangaben", () => {
  const complete = { street: "Musterweg 1", postalCode: "12345", city: "Musterstadt", email: "kontakt@example.org" };

  it("erkennt ein vollständiges Impressum", () => {
    expect(legalProblems(complete)).toEqual([]);
  });

  it("nennt jede fehlende Angabe", () => {
    expect(legalProblems({ street: "", postalCode: " ", city: "", email: "" })).toHaveLength(4);
    expect(legalProblems({ ...complete, email: "keine-adresse" })).toEqual(["legal.email (E-Mail-Adresse)"]);
  });

  it("im Repository stehen keine erfundenen Angaben und keine Wege zum Unterstützen, die es nicht gibt", () => {
    // Wer hier etwas einträgt, passt diesen Test bewusst an.
    for (const url of Object.values(site.support)) expect(url === "" || url.startsWith("https://")).toBe(true);
    expect(site.url).toBe("https://stemmly.app");
  });
});

describe("Beiträge im Bereich „Wissen“: Beschreibung für Suchmaschinen", () => {
  it("ist höchstens 160 Zeichen lang und nennt, worum es geht", () => {
    for (const locale of LOCALES) {
      const dir = new URL(`../content/learn/${locale}/`, import.meta.url);
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
        const summary = /^summary: "(.+)"$/m.exec(readFileSync(new URL(file, dir), "utf8"))?.[1] ?? "";
        expect(summary.length, `${locale}/${file}`).toBeGreaterThan(60);
        expect(summary.length, `${locale}/${file}`).toBeLessThanOrEqual(160);
      }
    }
  });
});

describe("Adressen", () => {
  it("Deutsch unter /, Englisch unter /en/, immer mit Schrägstrich", () => {
    expect(href("de")).toBe("/");
    expect(href("en")).toBe("/en/");
    expect(href("de", "download")).toBe("/download/");
    expect(href("en", "help/install")).toBe("/en/help/install/");
    expect(href("de", "/features/")).toBe("/features/");
    expect(href("en", "project#code-signing")).toBe("/en/project/#code-signing");
    expect(demoHref("en")).toBe("/demo/?lang=en");
    expect(PAGES).toContain("support");
    expect(href("en", "learn/open-gedcom-file")).toBe("/en/learn/open-gedcom-file/");
  });

  it("schreibt das Datum in der Sprache der Seite", () => {
    expect(formatDate("de", "2027-01-31T10:00:00Z")).toBe("31. Januar 2027");
    expect(formatDate("en", "2027-01-31T10:00:00Z")).toBe("31 January 2027");
  });
});

describe.each([
  { name: "Anleitungen", folder: "help", atLeast: 8 },
  { name: "Beiträge im Bereich „Wissen“", folder: "learn", atLeast: 1 },
])("$name", ({ folder, atLeast }) => {
  const dir = (locale: string) => new URL(`../content/${folder}/${locale}/`, import.meta.url);
  const guides = (locale: string) =>
    readdirSync(dir(locale))
      .filter((f) => f.endsWith(".md"))
      .sort()
      .map((file) => {
        const text = readFileSync(new URL(file, dir(locale)), "utf8");
        const front = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
        return { file, text, order: Number(/^order: (\d+)$/m.exec(front)?.[1]), title: /^title: "(.+)"$/m.exec(front)?.[1] };
      });

  it("gibt es in beiden Sprachen unter denselben Namen und in derselben Reihenfolge", () => {
    const [de, en] = LOCALES.map(guides);
    expect(de.length).toBeGreaterThanOrEqual(atLeast);
    expect(en.map((g) => g.file)).toEqual(de.map((g) => g.file));
    expect(en.map((g) => g.order)).toEqual(de.map((g) => g.order));
    for (const g of [...de, ...en]) expect(g.title, g.file).toBeTruthy();
    expect(new Set(de.map((g) => g.order)).size).toBe(de.length);
  });

  it("verweisen innerhalb ihrer Sprache", () => {
    for (const g of guides("de")) expect(g.text, g.file).not.toMatch(/\]\(\/en\//);
    for (const g of guides("en")) {
      const links = [...g.text.matchAll(/\]\((\/[^)]*)\)/g)].map((m) => m[1]);
      for (const link of links) expect(link.startsWith("/en/") || link.startsWith("/demo/"), `${g.file}: ${link}`).toBe(true);
    }
  });

  it("enthalten kein HTML und keine fremden Adressen", () => {
    for (const locale of LOCALES) {
      for (const g of guides(locale)) {
        const body = g.text.replace(/`[^`]*`/g, "");
        expect(body, g.file).not.toMatch(/<[a-z][^>]*>/i);
        expect(body, g.file).not.toMatch(/https?:\/\//);
      }
    }
  });
});
