import { describe, expect, it } from "vitest";
import { decodeAnsel, decodeCp437, decodeGedcomBytes, setCharsetUtf8 } from "./encoding";
import { readTestBytes } from "./test-files";
import { parseGedcom } from "./parser";
import { GedcomModel, nameOf, notesOf, eventOf } from "./model";

const enc = (s: string) => new TextEncoder().encode(s);
const latin = (s: string) => Uint8Array.from([...s].map((c) => c.charCodeAt(0)));

describe("Kodierungen", () => {
  it("UTF-8 bleibt unverändert, BOM bleibt erhalten", () => {
    const text = "﻿0 HEAD\r\n1 CHAR UTF-8\r\n0 @I1@ INDI\r\n1 NAME Jürgen /Müller/\r\n0 TRLR\r\n";
    const r = decodeGedcomBytes(enc(text));
    expect(r).toMatchObject({ text, encoding: "UTF-8", declared: "UTF-8", converted: false });
  });

  it("ANSI-Datei (Windows-1252) mit Umlauten, ß und Anführungszeichen", () => {
    const r = decodeGedcomBytes(readTestBytes("ansi.ged"));
    expect(r.encoding).toBe("WINDOWS-1252");
    expect(r.declared).toBe("ANSI");
    expect(r.converted).toBe(true);
    expect(r.text).toContain("1 CHAR UTF-8");
    const model = new GedcomModel(parseGedcom(r.text));
    const indi = model.individuals.get("@I1@")!;
    expect(nameOf(indi).full).toBe("Jürgen Müller");
    expect(eventOf(indi, "BIRT")?.place).toBe("Görlitz, Sachsen, Deutschland");
    expect(notesOf(indi)[0]).toBe("Straße „Am Weißen Tor“ – Bäckermeister");
  });

  it("ANSEL-Datei: kombinierende Zeichen vor dem Grundbuchstaben → NFC", () => {
    const r = decodeGedcomBytes(readTestBytes("ansel.ged"));
    expect(r.encoding).toBe("ANSEL");
    expect(r.converted).toBe(true);
    const model = new GedcomModel(parseGedcom(r.text));
    const indi = model.individuals.get("@I1@")!;
    expect(nameOf(indi).full).toBe("Jürgen Müller");
    expect(eventOf(indi, "BIRT")?.place).toBe("Görlitz, Sachsen, Deutschland");
    expect(notesOf(indi)[0]).toBe("Straße Am Weißen Tor, Bäckermeister, René");
    expect(r.text).toBe(r.text.normalize("NFC"));
  });

  it("ANSEL: Sonderzeichen und mehrere Akzente", () => {
    expect(decodeAnsel(latin("\xa1\xe2od\xe2z"))).toBe("Łódź");
    expect(decodeAnsel(latin("Fran\xf0cois"))).toBe("François");
    expect(decodeAnsel(latin("\xe9Cesk\xe2y"))).toBe("Český");
    expect(decodeAnsel(latin("\xe8a\xe8o\xe8u\xcf"))).toBe("äöüß");
    expect(decodeAnsel(latin("x\xe2"))).toBe("x́"); // Akzent am Dateiende bleibt erhalten
  });

  it("IBM-PC (Codepage 437)", () => {
    expect(decodeCp437(latin("M\x81ller \x84\x94\xe1"))).toBe("Müller äöß");
    const bytes = latin("0 HEAD\r\n1 CHAR IBMPC\r\n0 @I1@ INDI\r\n1 NAME J\x81rgen /M\x81ller/\r\n0 TRLR\r\n");
    const r = decodeGedcomBytes(bytes);
    expect(r.encoding).toBe("CP437");
    expect(r.text).toContain("Jürgen /Müller/");
    expect(r.text).toContain("1 CHAR UTF-8");
  });

  it("UTF-16 LE mit BOM und BE ohne BOM", () => {
    const text = "0 HEAD\r\n1 CHAR UNICODE\r\n0 @I1@ INDI\r\n1 NAME Jürgen /Müller/\r\n0 TRLR\r\n";
    const le = new Uint8Array(2 + text.length * 2);
    le[0] = 0xff;
    le[1] = 0xfe;
    const be = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      le[2 + i * 2] = c & 0xff;
      le[3 + i * 2] = c >> 8;
      be[i * 2] = c >> 8;
      be[i * 2 + 1] = c & 0xff;
    }
    for (const [bytes, e] of [[le, "UTF-16LE"], [be, "UTF-16BE"]] as const) {
      const r = decodeGedcomBytes(bytes);
      expect(r.encoding).toBe(e);
      expect(r.declared).toBe("UNICODE");
      expect(r.text).toBe(text.replace("UNICODE", "UTF-8"));
    }
  });

  it("Datei ohne CHAR, aber mit Nicht-UTF-8-Bytes → Windows-1252", () => {
    const r = decodeGedcomBytes(latin("0 HEAD\r\n0 @I1@ INDI\r\n1 NAME J\xfcrgen\r\n0 TRLR\r\n"));
    expect(r.encoding).toBe("WINDOWS-1252");
    expect(r.declared).toBeUndefined();
    expect(r.text).toContain("Jürgen");
  });

  it("CHAR ANSI, aber gültiges UTF-8 → als UTF-8 lesen (häufiger Exportfehler)", () => {
    const r = decodeGedcomBytes(enc("0 HEAD\n1 CHAR ANSI\n0 @I1@ INDI\n1 NAME Jürgen\n0 TRLR\n"));
    expect(r.encoding).toBe("UTF-8");
    expect(r.converted).toBe(false);
  });

  it("setCharsetUtf8 ändert nur die Kopfzeile", () => {
    expect(setCharsetUtf8("0 HEAD\n1 CHAR ANSEL\n2 VERS 1\n0 TRLR\n")).toBe("0 HEAD\n1 CHAR UTF-8\n2 VERS 1\n0 TRLR\n");
  });
});
