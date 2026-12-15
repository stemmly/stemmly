import { afterEach, describe, expect, it } from "vitest";
import { parseGedcom } from "./parser";
import { serializeGedcom } from "./serializer";
import { GedcomModel, customEventsOf, eventsOf } from "./model";
import { setLocale } from "./i18n";

const TEXT = [
  "0 HEAD",
  "1 CHAR UTF-8",
  "0 @I1@ INDI",
  "1 NAME Wilhelm /Kuhn/",
  "1 _UID 0123456789ABCDEF",
  "1 _MILT Infanterie-Regiment 83",
  "2 DATE BET 1914 AND 1918",
  "1 _DCAUSE",
  "2 DATE 1960",
  "2 PLAC Kassel",
  "1 _PRIM Y",
  "1 _CREA",
  "2 DATE 1 JAN 2026",
  "1 _NO MARR",
  "2 DATE BEF 1920",
  "1 BIRT",
  "2 DATE 12 MAR 1890",
  "0 TRLR",
  "",
].join("\n");

describe("customEventsOf", () => {
  afterEach(() => setLocale("de"));

  it("zeigt eigene Ereignisse anderer Programme, nicht aber sonstige Kennzeichen (auch nicht _CREA, _NO aus GEDCOM 7)", () => {
    const indi = new GedcomModel(parseGedcom(TEXT)).individual("@I1@")!;
    const events = customEventsOf(indi);
    expect(events.map((e) => e.label)).toEqual(["Militärdienst", "_DCAUSE"]);
    expect(events[0].detail).toBe("Infanterie-Regiment 83");
    expect(events[1].place).toBe("Kassel");
    // die üblichen Ereignisse bleiben davon unberührt
    expect(eventsOf(indi).map((e) => e.tag)).toEqual(["BIRT"]);
  });

  it("übersetzt bekannte Bezeichnungen", () => {
    setLocale("en");
    const indi = new GedcomModel(parseGedcom(TEXT)).individual("@I1@")!;
    expect(customEventsOf(indi)[0].label).toBe("Military service");
  });

  it("lässt die Datei beim Speichern unverändert", () => {
    expect(serializeGedcom(parseGedcom(TEXT))).toBe(TEXT);
  });
});
