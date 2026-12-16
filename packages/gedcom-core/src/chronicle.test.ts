import { describe, expect, it } from "vitest";
import { loadSample } from "./test-files";
import { chronicleOf, type ChronicleEntry } from "./chronicle";
import { setLocale } from "./i18n";

const KARL = "@I500004@"; // Karl Wegener 1925–1998, ∞ Elisabeth Diehl
const JONAS = "@I500001@"; // lebt
const base = { generations: 4, living: "anonymize", nowYear: 2026, stories: true, photos: true, sources: true } as const;
const entries = (c: { chapters: { entries: ChronicleEntry[] }[] }) => c.chapters.flatMap((ch) => ch.entries);

describe("chronicleOf – Vorfahren", () => {
  const { model } = loadSample();
  const book = chronicleOf(model, { ...base, root: KARL, scope: "ancestors", pedigreeGenerations: 4, timeline: true })!;

  it("Titel, Kapitel je Generation, Ausgangsperson zuerst", () => {
    expect(book.title).toBe("Die Vorfahren der Familie Wegener");
    expect(book.subtitle).toBe("Vorfahren von Karl Wegener über 4 Generationen");
    expect(book.chapters.map((c) => c.title)).toEqual([
      "1. Generation: Proband",
      "2. Generation: Eltern",
      "3. Generation: Großeltern",
      "4. Generation: Urgroßeltern",
    ]);
    expect(book.chapters[1].subtitle).toBe("2 von 2 Vorfahren bekannt");
    const karl = book.chapters[0].entries[0];
    expect(karl).toMatchObject({ id: KARL, number: "1", name: "Karl Wegener", lifespan: "1925–1998", anonymized: false });
  });

  it("Eintrag: Ereignisse mit Quellen, Eltern mit Verweis, Familie, Porträt und Familienfoto", () => {
    const karl = book.chapters[0].entries[0];
    expect(karl.events.map((e) => e.label)).toContain("Geburt");
    expect(karl.events.find((e) => e.label === "Geburt")?.refs.length).toBeGreaterThan(0);
    expect(karl.father).toMatchObject({ number: "2", id: expect.any(String) });
    expect(karl.families[0].spouse?.name).toBe("Elisabeth Diehl");
    expect(karl.families[0].marriage).toMatch(/1955/);
    expect(karl.portrait?.url).toBe("medien/musterfamilie/wegener-karl-1925.png");
    expect(karl.families[0].photos.map((p) => p.url)).toEqual(["medien/musterfamilie/hochzeit-wegener-diehl.png"]);
    expect(book.sources.length).toBeGreaterThan(0);
  });

  it("Lebende Kinder erscheinen anonymisiert und nicht im Register", () => {
    const karl = book.chapters[0].entries[0];
    const kids = karl.families[0].children.map((c) => c.name);
    expect(kids.some((n) => n.startsWith("Lebende Person"))).toBe(true);
    const allNames = book.names.flatMap((g) => g.entries.map((e) => e.label));
    expect(allNames.some((n) => n.startsWith("Lebende"))).toBe(false);
    expect(allNames).toContain("Wegener, Karl (1925–1998)");
  });

  it("Register: Namen und Orte alphabetisch mit Verweisen auf Einträge", () => {
    expect(book.names.map((g) => g.letter)).toEqual([...book.names.map((g) => g.letter)].sort((a, b) => a.localeCompare(b, "de")));
    const lich = book.places.flatMap((g) => g.entries).find((e) => e.label === "Lich, Gießen, Hessen, Deutschland");
    expect(lich?.ids).toContain(KARL);
  });

  it("Ahnentafel und Zeitleiste", () => {
    expect(book.pedigree[0]).toMatchObject({ number: 1, name: "Karl Wegener", id: KARL });
    expect(book.pedigree.every((b) => b.number < 16)).toBe(true);
    expect(book.timeline?.rows.some((r) => r.kind === "history")).toBe(true);
    expect(book.timeline?.rows.some((r) => r.text.startsWith("Geburt"))).toBe(true);
  });

  it("Englisch", () => {
    setLocale("en");
    try {
      const en = chronicleOf(model, { ...base, root: KARL, scope: "ancestors" })!;
      expect(en.title).toBe("The Ancestors of the Wegener Family");
      expect(en.chapters[1].title).toBe("Generation 2: Parents");
    } finally {
      setLocale("de");
    }
  });
});

describe("chronicleOf – Nachkommen und Lebende", () => {
  const { model } = loadSample();

  it("Nachkommen nach d'Aboville, Partner mit Lebensdaten in der Familie", () => {
    const book = chronicleOf(model, { ...base, root: KARL, scope: "descendants", generations: 3 })!;
    expect(book.chapters[0].title).toBe("1. Generation: Stammeltern");
    const karl = book.chapters[0].entries[0];
    expect(karl.number).toBe("1");
    expect(karl.families[0].children.every((c) => c.number?.startsWith("1."))).toBe(true);
    expect(entries(book).every((e) => /^1(\.\d+)*$/.test(e.number))).toBe(true);
    // jede Generation genau ein Kapitel, Nummern passen zur Generation
    expect(book.chapters.map((c) => c.id)).toEqual(["gen-1", "gen-2", "gen-3"]);
    book.chapters.forEach((c, i) => expect(c.entries.every((e) => e.number.split(".").length === i + 1)).toBe(true));
    const anonymized = entries(book).filter((e) => e.anonymized);
    expect(anonymized.length).toBeGreaterThan(0);
    expect(anonymized.every((e) => e.events.length === 0 && !e.portrait)).toBe(true);
  });

  it("Lebende weglassen; lebende Ausgangsperson ergibt kein Buch", () => {
    const book = chronicleOf(model, { ...base, root: KARL, scope: "descendants", generations: 3, living: "remove" })!;
    expect(entries(book).some((e) => e.anonymized || e.name.startsWith("Lebende"))).toBe(false);
    expect(book.living).toBeGreaterThan(0);
    expect(chronicleOf(model, { ...base, root: JONAS, scope: "ancestors", living: "remove" })).toBeNull();
  });

  it("mit allen Angaben: Lebende mit Namen und Daten", () => {
    const book = chronicleOf(model, { ...base, root: JONAS, scope: "ancestors", generations: 2, living: "keep" })!;
    expect(book.chapters[0].entries[0]).toMatchObject({ name: "Jonas Wegener", anonymized: false });
    expect(book.chapters[0].entries[0].events.length).toBeGreaterThan(0);
  });

  it("ohne Fotos, Geschichten und Quellen", () => {
    const book = chronicleOf(model, { ...base, root: KARL, scope: "ancestors", photos: false, stories: false, sources: false })!;
    expect(book.photos).toBe(0);
    expect(book.sources).toEqual([]);
    expect(entries(book).every((e) => e.stories.length === 0 && !e.portrait)).toBe(true);
  });
});
