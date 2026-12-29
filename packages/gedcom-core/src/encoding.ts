/**
 * Zeichenkodierungen beim Einlesen von GEDCOM-Dateien.
 *
 * Gespeichert wird immer UTF-8. Ältere Programme schreiben aber ANSEL (der
 * GEDCOM-5.5-Standard), ANSI (Windows-1252), IBM-PC (Codepage 437) oder
 * UTF-16. Diese Dateien werden beim Öffnen nach Unicode umgewandelt und die
 * Kopfzeile `1 CHAR` auf `UTF-8` gesetzt.
 *
 * MyHeritage bricht lange Texte nach Bytes statt nach Zeichen um: Die erste
 * Hälfte eines „ü“ steht am Zeilenende, die zweite hinter dem nächsten
 * `CONC`. Solche Dateien sind kein gültiges UTF-8; die Zeichen werden vor der
 * Erkennung wieder zusammengesetzt.
 *
 * Die ANSEL-Tabelle folgt ANSI/NISO Z39.47 mit den GEDCOM-Ergänzungen
 * (z. B. 0xCF = ß); kombinierende Zeichen stehen in ANSEL *vor* dem
 * Grundbuchstaben, in Unicode dahinter — danach wird nach NFC normalisiert.
 */

export type GedcomEncoding = "UTF-8" | "UTF-16LE" | "UTF-16BE" | "ANSEL" | "WINDOWS-1252" | "CP437";

export interface DecodedGedcom {
  text: string;
  /** Tatsächlich verwendete Kodierung. */
  encoding: GedcomEncoding;
  /** Wert von `1 CHAR` im Kopf (Großbuchstaben), falls vorhanden. */
  declared?: string;
  /**
   * Text weicht von den Bytes der Datei ab: aus einer anderen Kodierung
   * umgewandelt (`CHAR` → UTF-8) oder, bei `encoding` „UTF-8“, repariert.
   */
  converted: boolean;
}

/** Deutsche Bezeichnung einer Kodierung für Hinweise. */
export const ENCODING_LABELS_DE: Record<GedcomEncoding, string> = {
  "UTF-8": "UTF-8",
  "UTF-16LE": "UTF-16",
  "UTF-16BE": "UTF-16",
  ANSEL: "ANSEL",
  "WINDOWS-1252": "ANSI (Windows-1252)",
  CP437: "IBM-PC (Codepage 437)",
};

// --- ANSEL ---------------------------------------------------------------

/** Einzelne (nicht kombinierende) Zeichen 0xA1–0xCF. */
const ANSEL_SPACING: Record<number, string> = {
  0xa1: "Ł", // Ł
  0xa2: "Ø", // Ø
  0xa3: "Đ", // Đ
  0xa4: "Þ", // Þ
  0xa5: "Æ", // Æ
  0xa6: "Œ", // Œ
  0xa7: "ʹ", // Weichheitszeichen
  0xa8: "·", // ·
  0xa9: "♭", // ♭
  0xaa: "®", // ®
  0xab: "±", // ±
  0xac: "Ơ", // Ơ
  0xad: "Ư", // Ư
  0xae: "ʼ", // Alif
  0xb0: "ʻ", // Ajin
  0xb1: "ł", // ł
  0xb2: "ø", // ø
  0xb3: "đ", // đ
  0xb4: "þ", // þ
  0xb5: "æ", // æ
  0xb6: "œ", // œ
  0xb7: "ʺ", // Härtezeichen
  0xb8: "ı", // ı
  0xb9: "£", // £
  0xba: "ð", // ð
  0xbc: "ơ", // ơ
  0xbd: "ư", // ư
  0xbe: "□", // □ (GEDCOM)
  0xbf: "■", // ■ (GEDCOM)
  0xc0: "°", // °
  0xc1: "ℓ", // ℓ
  0xc2: "℗", // ℗
  0xc3: "©", // ©
  0xc4: "♯", // ♯
  0xc5: "¿", // ¿
  0xc6: "¡", // ¡
  0xc7: "ß", // ß (MARC-21)
  0xc8: "€", // €
  0xcd: "e", // e (GEDCOM: mittiges e)
  0xce: "o", // o (GEDCOM: mittiges o)
  0xcf: "ß", // ß (GEDCOM)
};

/** Kombinierende Zeichen 0xE0–0xFE (stehen vor dem Grundbuchstaben). */
const ANSEL_COMBINING: Record<number, string> = {
  0xe0: "̉", // Haken
  0xe1: "̀", // Gravis
  0xe2: "́", // Akut
  0xe3: "̂", // Zirkumflex
  0xe4: "̃", // Tilde
  0xe5: "̄", // Makron
  0xe6: "̆", // Breve
  0xe7: "̇", // Punkt oben
  0xe8: "̈", // Trema/Umlaut
  0xe9: "̌", // Hatschek
  0xea: "̊", // Ring
  0xeb: "︠", // Ligatur links
  0xec: "︡", // Ligatur rechts
  0xed: "̕", // Komma oben rechts
  0xee: "̋", // Doppelakut
  0xef: "̐", // Candrabindu
  0xf0: "̧", // Cedille
  0xf1: "̨", // Ogonek
  0xf2: "̣", // Punkt unten
  0xf3: "̤", // Trema unten
  0xf4: "̥", // Ring unten
  0xf5: "̳", // doppelt unterstrichen
  0xf6: "̲", // unterstrichen
  0xf7: "̦", // Komma unten
  0xf8: "̜", // Halbring links unten
  0xf9: "̮", // Breve unten
  0xfa: "︢", // Doppeltilde links
  0xfb: "︣", // Doppeltilde rechts
  0xfe: "̓", // Komma oben
};

export function decodeAnsel(bytes: Uint8Array): string {
  let out = "";
  let pending = ""; // kombinierende Zeichen, die auf ihren Grundbuchstaben warten
  for (const b of bytes) {
    if (b < 0x80) {
      const ch = String.fromCharCode(b);
      // Zeilenende/Steuerzeichen: wartende Zeichen nicht über die Zeile ziehen
      if (b < 0x20) {
        out += pending + ch;
      } else {
        out += ch + pending;
      }
      pending = "";
      continue;
    }
    const comb = ANSEL_COMBINING[b];
    if (comb) {
      pending += comb;
      continue;
    }
    const sp = ANSEL_SPACING[b] ?? "�";
    out += sp + pending;
    pending = "";
  }
  return (out + pending).normalize("NFC");
}

// --- Codepage 437 --------------------------------------------------------

const CP437_HIGH =
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»" +
  "░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀" +
  "αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ";

export function decodeCp437(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b < 0x80 ? String.fromCharCode(b) : CP437_HIGH[b - 0x80];
  return out;
}

// --- Erkennung -----------------------------------------------------------

function isValidUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

const isContinuation = (b: number) => (b & 0xc0) === 0x80;

/** Länge eines UTF-8-Zeichens laut Startbyte; 0 = kein Startbyte eines Mehrbyte-Zeichens. */
function utf8Length(lead: number): number {
  if (lead >= 0xc2 && lead <= 0xdf) return 2;
  if (lead >= 0xe0 && lead <= 0xef) return 3;
  if (lead >= 0xf0 && lead <= 0xf4) return 4;
  return 0;
}

/**
 * Setzt UTF-8-Zeichen zusammen, die ein `CONC`-Umbruch zerteilt hat: Die
 * fehlenden Bytes wandern vom Anfang der Folgezeile ans Ende der vorigen.
 * Alles andere bleibt unverändert.
 */
export function joinSplitCharacters(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes); // Kopie (`slice` teilt sich bei Node-Buffern den Speicher)
  for (let eol = 1; eol < out.length; eol++) {
    if ((out[eol] !== 0x0d && out[eol] !== 0x0a) || out[eol - 1] < 0x80) continue;
    let lead = eol - 1;
    while (lead > 0 && eol - lead < 4 && isContinuation(out[lead])) lead--;
    const missing = utf8Length(out[lead]) - (eol - lead);
    if (missing <= 0) continue;
    const next = eol + (out[eol] === 0x0d && out[eol + 1] === 0x0a ? 2 : 1);
    const conc = /^\d{1,2} CONC /.exec(String.fromCharCode(...out.subarray(next, next + 8)));
    if (!conc) continue;
    const text = next + conc[0].length;
    const rest = out.slice(text, text + missing);
    if (rest.length < missing || !rest.every(isContinuation)) continue;
    out.copyWithin(eol + missing, eol, text);
    out.set(rest, eol);
    eol = text + missing - 1;
  }
  return out;
}

/** `1 CHAR …` aus dem Dateikopf (nur ASCII-Teil lesen). */
function declaredCharset(head: string): string | undefined {
  const lines = head.replace(/^﻿/, "").split(/\r\n|\r|\n/);
  for (let i = 1; i < lines.length; i++) {
    if (/^\s*0\s/.test(lines[i])) break; // Kopf zu Ende
    const m = /^\s*1\s+CHAR\s+(.*)$/.exec(lines[i]);
    if (m) return m[1].trim().toUpperCase();
  }
  return undefined;
}

function utf16Order(bytes: Uint8Array): "LE" | "BE" | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "LE";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "BE";
  // Ohne BOM: „0“ als erstes Zeichen mit Nullbyte daneben
  if (bytes[0] === 0x30 && bytes[1] === 0x00) return "LE";
  if (bytes[0] === 0x00 && bytes[1] === 0x30) return "BE";
  return undefined;
}

/** Setzt `1 CHAR` im Kopf auf UTF-8 (fügt die Zeile nicht neu ein). */
export function setCharsetUtf8(text: string): string {
  return text.replace(/((?:^|[\r\n])\s*1\s+CHAR\s+)[^\r\n]*/, "$1UTF-8");
}

/**
 * Wandelt die Bytes einer GEDCOM-Datei in Text um. Gültiges UTF-8 wird
 * unverändert übernommen (ein BOM bleibt als U+FEFF erhalten, damit der
 * Round-Trip byte-genau bleibt). An `CONC`-Umbrüchen zerteilte Zeichen werden
 * repariert; sonst entscheidet die Kopfzeile `1 CHAR`.
 */
export function decodeGedcomBytes(bytes: Uint8Array): DecodedGedcom {
  const order = utf16Order(bytes);
  if (order) {
    const text = new TextDecoder(order === "LE" ? "utf-16le" : "utf-16be").decode(bytes);
    const clean = text.replace(/^﻿/, "");
    return { text: setCharsetUtf8(clean), encoding: order === "LE" ? "UTF-16LE" : "UTF-16BE", declared: declaredCharset(clean), converted: true };
  }

  const head = String.fromCharCode(...bytes.subarray(0, 4096));
  const declared = declaredCharset(head);

  const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const decodeUtf8 = (b: Uint8Array) => {
    const text = new TextDecoder("utf-8").decode(b);
    return hasBom && !text.startsWith("﻿") ? "﻿" + text : text;
  };
  if (isValidUtf8(bytes)) return { text: decodeUtf8(bytes), encoding: "UTF-8", declared, converted: false };

  // Ein BOM gibt es nur bei UTF-8: Was sich nicht reparieren lässt, wird dort
  // einzeln zu U+FFFD, statt die ganze Datei als Windows-1252 zu lesen.
  const joined = joinSplitCharacters(bytes);
  if (hasBom || isValidUtf8(joined)) {
    return { text: setCharsetUtf8(decodeUtf8(joined)), encoding: "UTF-8", declared, converted: true };
  }

  let encoding: GedcomEncoding;
  let text: string;
  if (declared === "ANSEL") {
    encoding = "ANSEL";
    text = decodeAnsel(bytes);
  } else if (declared === "IBMPC" || declared === "IBM PC" || declared === "CP437" || declared === "IBM WINDOWS") {
    encoding = declared === "IBM WINDOWS" ? "WINDOWS-1252" : "CP437";
    text = encoding === "CP437" ? decodeCp437(bytes) : new TextDecoder("windows-1252").decode(bytes);
  } else {
    // ANSI, ASCII, fehlende Angabe oder fälschlich „UTF-8“: Windows-1252
    encoding = "WINDOWS-1252";
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return { text: setCharsetUtf8(text), encoding, declared, converted: true };
}
