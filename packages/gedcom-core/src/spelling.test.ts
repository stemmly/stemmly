import { describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel } from "./model";
import { collectValues, editDistance, renameValues, spellingKey, spellingSuggestions } from "./spelling";

const TEXT =
  "0 HEAD\r\n1 CHAR UTF-8\r\n" +
  "0 @I1@ INDI\r\n1 NAME Karl /Probe/\r\n1 OCCU Tagelöhner\r\n1 TITL Dr.\r\n1 DEAT\r\n2 CAUS Schwindsucht\r\n" +
  "0 @I2@ INDI\r\n1 NAME Hans /Probe/\r\n1 OCCU Taglöhner\r\n1 RELI ev.\r\n" +
  "0 @I3@ INDI\r\n1 NAME Otto /Probe/\r\n1 OCCU Tagelöhner\r\n2 DATE 1880\r\n1 OCCU landwirt.\r\n" +
  "0 @I4@ INDI\r\n1 NAME Emil /Probe/\r\n1 OCCU Landwirt\r\n1 BAPM\r\n2 RELI ev.\r\n" +
  "0 @I5@ INDI\r\n1 NAME Ida /Probe/\r\n1 OCCU Schneiderin\r\n1 DEAT\r\n2 CAUS Schwindsucht\r\n" +
  "0 @I6@ INDI\r\n1 NAME Paul /Probe/\r\n1 OCCU Schneider\r\n" +
  "0 @S1@ SOUR\r\n1 TITL Kirchenbuch Hungen\r\n" +
  "0 TRLR\r\n";

const model = () => new GedcomModel(parseGedcom(TEXT));

describe("Schreibweisen", () => {
  it("sammelt Werte je Art mit Häufigkeit", () => {
    const occu = collectValues(model(), "OCCU");
    expect([...occu.keys()].sort()).toEqual(["Landwirt", "Schneider", "Schneiderin", "Tagelöhner", "Taglöhner", "landwirt."]);
    expect(occu.get("Tagelöhner")!.uses.map((u) => u.record.xref)).toEqual(["@I1@", "@I3@"]);
    // Religion auch unter Ereignissen, Titel nur an Personen (nicht der Quellentitel)
    expect(collectValues(model(), "RELI").get("ev.")!.uses).toHaveLength(2);
    expect([...collectValues(model(), "TITL").keys()]).toEqual(["Dr."]);
    expect(collectValues(model(), "CAUS").get("Schwindsucht")!.uses).toHaveLength(2);
  });

  it("schlägt ähnliche Schreibweisen vor, aber keine weiblichen Formen", () => {
    const s = spellingSuggestions(collectValues(model(), "OCCU"), "OCCU");
    expect(s.map((x) => [x.target, x.variants, x.changes])).toEqual([
      ["Landwirt", ["landwirt."], 1],
      ["Tagelöhner", ["Taglöhner"], 1],
    ]);
    expect(s[1].key).toBe("spelling|OCCU|tagelohner|taglohner");
  });

  it("wählt bei Gleichstand die saubere, ausgeschriebene Form", () => {
    const m = new GedcomModel(
      parseGedcom(
        "0 HEAD\n0 @I1@ INDI\n1 OCCU Taglöhner\n0 @I2@ INDI\n1 OCCU Tagelöhner\n" +
          "0 @I3@ INDI\n1 OCCU Schreiner.\n0 @I4@ INDI\n1 OCCU Schreiner\n0 TRLR\n",
      ),
    );
    const s = spellingSuggestions(collectValues(m, "OCCU"), "OCCU");
    expect(s.map((x) => x.target).sort()).toEqual(["Schreiner", "Tagelöhner"]);
  });

  it("vergleicht ohne Groß-/Kleinschreibung, Umlaute und Satzzeichen am Rand", () => {
    expect(spellingKey("  Landwirt. ")).toBe("landwirt");
    expect(spellingKey("Bäcker")).toBe(spellingKey("Baecker"));
    expect(editDistance("tagelohner", "taglohner")).toBe(1);
    expect(editDistance("ackerer", "ackersmann", 2)).toBe(3);
  });

  it("benennt um und lässt alles andere Zeichen für Zeichen gleich", () => {
    const m = model();
    expect(renameValues(m, "OCCU", new Map([["Taglöhner", "Tagelöhner"], ["landwirt.", "Landwirt"]]))).toBe(2);
    const out = serializeGedcom(m.file);
    const before = TEXT.split("\r\n");
    const after = out.split("\r\n");
    expect(after).toHaveLength(before.length);
    const changed = before.map((l, i) => (l === after[i] ? null : `${l} → ${after[i]}`)).filter(Boolean);
    expect(changed).toEqual(["1 OCCU Taglöhner → 1 OCCU Tagelöhner", "1 OCCU landwirt. → 1 OCCU Landwirt"]);
  });
});
