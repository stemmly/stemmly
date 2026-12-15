import { describe, expect, it } from "vitest";
import { child, parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, notesOf } from "./model";
import { validate } from "./edit";
import { setLocale } from "./i18n";
import { addTask, tasksOf } from "./tasks";
import { loadSample } from "./test-files";
import { ancestorReport, familyGroupReport } from "./reports";
import { exportWebsite } from "./website";
import { ensureUids } from "./uid";
import { buildExchange, draftExchange } from "./exchange-create";
import { matchPersons } from "./exchange-match";
import { applyImport, planImport, requiredMedia } from "./exchange-import";
import {
  addStory,
  allStories,
  isStoryText,
  parseStoryBody,
  parseStoryInline,
  parseStoryText,
  removeStory,
  replaceStoryImages,
  setStory,
  storiesAround,
  storiesOf,
  storyImageLine,
  storyImages,
  storyOwnerName,
  storyPlainText,
  storyText,
} from "./stories";

const JONAS = "@I500001@";
const BODY = [
  "Als Anna 1868 in **Bremerhaven** an Bord ging, hatte sie *nur einen Koffer* dabei.",
  "Der Brief an die Mutter ist erhalten.",
  "",
  "## Die Überfahrt",
  "",
  "- 17 Tage auf See",
  "- Ankunft in New York",
  "",
  "> Es war kalt, und das Brot wurde knapp.",
  "",
  "![Anna um 1870](medien/anna 1870 (2).jpg)".replace("anna 1870 (2).jpg", "anna%201870%20%282%29.jpg"),
].join("\n");

describe("Geschichten: Speicherung", () => {
  it("ist eine gewöhnliche Notiz mit Titelzeile und übersteht den Round-Trip", () => {
    const { model } = loadSample();
    const jonas = model.individual(JONAS)!;
    const notesBefore = notesOf(jonas, model);
    addStory(jonas, "  Die Überfahrt   nach Amerika ", BODY);
    const text = serializeGedcom(model.file);
    expect(text).toContain("1 NOTE Geschichte: Die Überfahrt nach Amerika\r\n2 CONT \r\n2 CONT Als Anna 1868 in **Bremerhaven**");
    const again = new GedcomModel(parseGedcom(text));
    expect(serializeGedcom(again.file)).toBe(text);
    expect(validate(again)).toEqual([]);
    const stories = storiesOf(again.individual(JONAS)!);
    expect(stories).toHaveLength(1);
    expect(stories[0]).toMatchObject({ title: "Die Überfahrt nach Amerika", body: BODY });
    // gewöhnliche Notizen und Aufgaben bleiben, was sie sind
    expect(notesOf(again.individual(JONAS)!, again)).toEqual(notesBefore);
    expect(tasksOf(again.individual(JONAS)!)).toEqual([]);
  });

  it("ändern und löschen", () => {
    const { model } = loadSample();
    const jonas = model.individual(JONAS)!;
    addStory(jonas, "Erste", "Text");
    addStory(jonas, "Zweite", "");
    const [first, second] = storiesOf(jonas);
    expect(second).toMatchObject({ title: "Zweite", body: "" });
    setStory(first, "Erste, neu", "Zeile 1\nZeile 2");
    expect(storiesOf(jonas).map((s) => [s.title, s.body])).toEqual([
      ["Erste, neu", "Zeile 1\nZeile 2"],
      ["Zweite", ""],
    ]);
    removeStory(storiesOf(jonas)[0]);
    expect(storiesOf(jonas).map((s) => s.title)).toEqual(["Zweite"]);
    expect(validate(model)).toEqual([]);
  });

  it("gehört zu Personen oder Familien", () => {
    const { model } = loadSample();
    const jonas = model.individual(JONAS)!;
    const fam = model.familiesAsSpouse(jonas)[0];
    addStory(jonas, "Lehrjahre", "…");
    addStory(fam, "Unsere Hochzeit", "…");
    addTask(jonas, "Taufbuch prüfen");
    expect(storiesAround(model, jonas).map((s) => s.title)).toEqual(["Lehrjahre", "Unsere Hochzeit"]);
    const all = allStories(model);
    expect(all.map((s) => [storyOwnerName(model, s.owner), s.title])).toEqual([
      ["Jonas Wegener", "Lehrjahre"],
      ["Jonas Wegener und Sarah Hofmann", "Unsere Hochzeit"],
    ]);
    // die Notizen der Familie bleiben ohne die Geschichte
    expect(notesOf(fam, model).some((n) => n.includes("Hochzeit"))).toBe(false);
  });

  it("liest deutsche und englische Titelzeilen, schreibt in der aktuellen Sprache", () => {
    expect(parseStoryText("Story: Crossing the ocean\n\nText")).toEqual({ title: "Crossing the ocean", body: "Text" });
    expect(parseStoryText("geschichte:Ohne Abstand")).toEqual({ title: "Ohne Abstand", body: "" });
    expect(parseStoryText("Eine gewöhnliche Notiz über die Geschichte: …")).toBeUndefined();
    expect(isStoryText("Aufgabe: etwas")).toBe(false);
    expect(storyText("Titel", "")).toBe("Geschichte: Titel");
    setLocale("en");
    try {
      expect(storyText("Title", "Text")).toBe("Story: Title\n\nText");
    } finally {
      setLocale("de");
    }
  });

  it("maskiert @ wie jede Notiz", () => {
    const { model } = loadSample();
    const jonas = model.individual(JONAS)!;
    addStory(jonas, "Post", "Schreib an oma@example.org");
    expect(child(jonas, "NOTE") && serializeGedcom(model.file)).toContain("oma@@example.org");
    expect(storiesOf(jonas)[0].body).toBe("Schreib an oma@example.org");
  });
});

describe("Geschichten: Formatierung", () => {
  it("zerlegt in Absätze, Überschriften, Listen, Zitate und Bilder", () => {
    expect(parseStoryBody(BODY)).toEqual([
      {
        type: "paragraph",
        lines: [
          [
            { type: "text", text: "Als Anna 1868 in " },
            { type: "bold", text: "Bremerhaven" },
            { type: "text", text: " an Bord ging, hatte sie " },
            { type: "italic", text: "nur einen Koffer" },
            { type: "text", text: " dabei." },
          ],
          [{ type: "text", text: "Der Brief an die Mutter ist erhalten." }],
        ],
      },
      { type: "heading", inlines: [{ type: "text", text: "Die Überfahrt" }] },
      { type: "list", items: [[{ type: "text", text: "17 Tage auf See" }], [{ type: "text", text: "Ankunft in New York" }]] },
      { type: "quote", lines: [[{ type: "text", text: "Es war kalt, und das Brot wurde knapp." }]] },
      { type: "image", caption: "Anna um 1870", path: "medien/anna 1870 (2).jpg" },
    ]);
  });

  it("lässt Sternchen und Unterstriche in normalem Text in Ruhe", () => {
    expect(parseStoryInline("geb. * 1880, gest. † 1950")).toEqual([{ type: "text", text: "geb. * 1880, gest. † 1950" }]);
    expect(parseStoryInline("datei_name_mit_unterstrich")).toEqual([{ type: "text", text: "datei_name_mit_unterstrich" }]);
    expect(parseStoryInline("_kursiv_ und **fett**")).toEqual([
      { type: "italic", text: "kursiv" },
      { type: "text", text: " und " },
      { type: "bold", text: "fett" },
    ]);
  });

  it("kennt fett und kursiv zugleich", () => {
    expect(parseStoryInline("ganz ***wichtig*** und **fett**")).toEqual([
      { type: "text", text: "ganz " },
      { type: "boldItalic", text: "wichtig" },
      { type: "text", text: " und " },
      { type: "bold", text: "fett" },
    ]);
    expect(storyPlainText("ganz ***wichtig***")).toBe("ganz wichtig");
  });

  it("enthält kein HTML: spitze Klammern bleiben Text", () => {
    const blocks = parseStoryBody("<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>");
    expect(blocks).toEqual([
      { type: "paragraph", lines: [[{ type: "text", text: "<script>alert(1)</script>" }]] },
      { type: "paragraph", lines: [[{ type: "text", text: "<img src=x onerror=alert(1)>" }]] },
    ]);
  });

  it("gibt reinen Text für Berichte", () => {
    expect(storyPlainText(BODY)).toBe(
      [
        "Als Anna 1868 in Bremerhaven an Bord ging, hatte sie nur einen Koffer dabei.\nDer Brief an die Mutter ist erhalten.",
        "Die Überfahrt",
        "– 17 Tage auf See\n– Ankunft in New York",
        "„Es war kalt, und das Brot wurde knapp.“",
        "[Anna um 1870]",
      ].join("\n\n"),
    );
  });

  it("findet und ersetzt Bildpfade, auch mit Leerzeichen und Klammern", () => {
    expect(storyImages(BODY)).toEqual(["medien/anna 1870 (2).jpg"]);
    const line = storyImageLine("medien/anna 1870 (2).jpg", "Anna [um] 1870\n");
    expect(line).toBe("![Anna um 1870](medien/anna%201870%20%282%29.jpg)");
    expect(parseStoryBody(line)).toEqual([{ type: "image", caption: "Anna um 1870", path: "medien/anna 1870 (2).jpg" }]);
    const replaced = replaceStoryImages(BODY, (p) => (p === "medien/anna 1870 (2).jpg" ? "medien/anna-1.jpg" : undefined));
    expect(storyImages(replaced)).toEqual(["medien/anna-1.jpg"]);
    expect(replaceStoryImages(BODY, () => undefined)).toBe(BODY);
  });
});

describe("Geschichten in Berichten, Website und Austausch", () => {
  const KARL = "@I500004@";

  it("stehen in Ahnenliste und Familienblatt, wenn gewünscht", () => {
    const { model } = loadSample();
    const karl = model.individual(KARL)!;
    addStory(karl, "Lehrjahre in Lich", "Karl lernte **Schreiner**.\n\n- 1939 Gesellenprüfung");
    const fam = model.familiesAsSpouse(karl)[0];
    addStory(fam, "Die Hochzeit", "Es regnete den ganzen Tag.");

    const withStories = ancestorReport(model, JONAS, { generations: 3, stories: true });
    const entry = withStories.blocks.find((b) => b.type === "entry" && b.title.includes("Karl Wegener"));
    expect(entry).toMatchObject({ stories: [{ title: "Lehrjahre in Lich", text: "Karl lernte Schreiner.\n\n– 1939 Gesellenprüfung" }] });
    const without = ancestorReport(model, JONAS, { generations: 3 });
    expect(without.blocks.some((b) => b.type === "entry" && b.stories)).toBe(false);

    const sheet = familyGroupReport(model, fam.xref!, { stories: true });
    const texts = sheet.blocks.map((b) => ("text" in b ? b.text : ""));
    expect(texts).toContain("Die Hochzeit");
    expect(texts).toContain("Es regnete den ganzen Tag.");
  });

  it("erscheinen in der Website ohne fremdes HTML", () => {
    const { model } = loadSample();
    addStory(model.individual(KARL)!, "Lehrjahre <b>", "Karl lernte **Schreiner**.\n\n<script>alert(1)</script>\n\n![Werkstatt](medien/werkstatt.jpg)");
    const { html } = exportWebsite(model, { notes: true, livingSet: new Set() });
    expect(html).toContain('<article class="story"><h4>Lehrjahre &lt;b&gt;</h4><p>Karl lernte <b>Schreiner</b>.</p>');
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain('<p class="cap">Werkstatt</p>');
    expect(exportWebsite(model, { notes: false, livingSet: new Set() }).html).not.toContain("Lehrjahre");
  });

  it("gehen im Austausch mit: Vorschlag mit Titel, Fotos und umgestellten Bildpfaden", async () => {
    const { model: sender } = loadSample();
    ensureUids(sender);
    const receiver = new GedcomModel(parseGedcom(serializeGedcom(sender.file)));
    addStory(sender.individual(KARL)!, "Lehrjahre", `Karl in der Werkstatt:\n\n${storyImageLine("medien/werkstatt 1940.png", "Werkstatt 1940")}`);
    addTask(sender.individual(KARL)!, "Gesellenbrief suchen");
    const draft = draftExchange(sender, { persons: new Set([KARL]), living: "keep", includeNotes: true, includeSources: true, includeMedia: true });
    expect(draft.mediaPaths).toContain("medien/werkstatt 1940.png");
    expect(draft.gedcom).not.toContain("Gesellenbrief");
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
    const { pkg } = await buildExchange(draft, { sender: { name: "Anna", id: "T" }, app: "Test", living: "keep" }, async () => png);
    const file = pkg.manifest.media.find((m) => m.path === "medien/werkstatt 1940.png")!.file;

    const incoming = new GedcomModel(parseGedcom(pkg.gedcom));
    const matches = matchPersons(receiver, incoming);
    const plan = planImport(receiver, incoming, matches, pkg.manifest);
    const items = plan.groups.flatMap((g) => g.items);
    expect(items.map((i) => [i.label, i.theirs, i.mediaFiles])).toEqual([["Geschichte", "Lehrjahre — Karl in der Werkstatt:\n\n[Werkstatt 1940]", [file]]]);
    expect(requiredMedia(plan)).toEqual([file]);

    const work = new GedcomModel(parseGedcom(serializeGedcom(receiver.file)));
    const result = applyImport(work, incoming, matches, plan, { mediaPaths: { [file]: "medien/werkstatt_1940-1.png" }, provenance: null });
    const stories = storiesOf(result.model.individual(KARL)!);
    expect(stories).toHaveLength(1);
    expect(storyImages(stories[0].body)).toEqual(["medien/werkstatt_1940-1.png"]);
    expect(validate(result.model)).toEqual([]);
    // ein zweites Mal: nichts Neues
    const again = new GedcomModel(parseGedcom(pkg.gedcom));
    expect(planImport(result.model, again, matchPersons(result.model, again), pkg.manifest).groups).toEqual([]);
  });
});
