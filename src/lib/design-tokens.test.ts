// Kontrast der Design-Tokens (WCAG 2.1 AA) in heller und dunkler Darstellung.
// Liest die Farben direkt aus `src/app.css`, damit eine Änderung dort nicht
// unbemerkt die Lesbarkeit verschlechtert.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app.css", import.meta.url), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Block ${selector} fehlt in app.css`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

const light = block(":root");
const dark = { ...light, ...block(':root[data-theme="dark"]') };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Schrift auf Fläche: normaler Text braucht 4,5 : 1. */
const TEXT_PAIRS: [string, string][] = [
  ["--text", "--bg"],
  ["--text", "--panel"],
  ["--text", "--panel-2"],
  ["--text", "--hover"],
  ["--muted", "--bg"],
  ["--muted", "--panel"],
  ["--muted", "--panel-2"],
  ["--muted", "--hover"],
  ["--accent-text", "--panel"],
  ["--accent-text", "--bg"],
  ["--accent-text", "--accent-soft"],
  ["--text", "--accent-soft"],
  ["--on-accent", "--accent"],
  ["--on-accent", "--accent-hover"],
  ["--danger-text", "--panel"],
  ["--danger-text", "--danger-soft"],
  ["--on-accent", "--danger"],
  ["--warn-text", "--warn-soft"],
  ["--text", "--warn-soft"],
  ["--info-text", "--info-soft"],
  ["--text", "--info-soft"],
  ["--text", "--male"],
  ["--text", "--female"],
  ["--text", "--unknown"],
  ["--text", "--neutral"],
  ["--muted", "--male"],
  ["--muted", "--female"],
  ["--muted", "--neutral"],
];

/** Bedienelemente und Grafik (Rahmen von Feldern, Fokus, Symbole): 3 : 1. */
const UI_PAIRS: [string, string][] = [
  ["--border-strong", "--panel"],
  ["--accent-text", "--panel-2"],
  ["--faint", "--panel"],
  ["--male-border", "--male"],
  ["--female-border", "--female"],
  ["--unknown-border", "--unknown"],
  ["--ev-birth", "--map-land"],
  ["--ev-marriage", "--map-land"],
  ["--ev-death", "--map-land"],
  ["--ev-other", "--map-land"],
];

describe.each([
  ["hell", light],
  ["dunkel", dark],
])("Kontrast der Design-Tokens (%s)", (_name, tokens) => {
  it.each(TEXT_PAIRS)("%s auf %s ≥ 4,5", (fg, bg) => {
    expect(tokens[fg], fg).toBeDefined();
    expect(tokens[bg], bg).toBeDefined();
    expect(contrast(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(UI_PAIRS)("%s auf %s ≥ 3", (fg, bg) => {
    expect(tokens[fg], fg).toBeDefined();
    expect(tokens[bg], bg).toBeDefined();
    expect(contrast(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(3);
  });
});

describe("Design-Tokens", () => {
  it("die dunkle Darstellung überschreibt alle Farb-Tokens der hellen", () => {
    const darkOnly = block(':root[data-theme="dark"]');
    // gleiche Farbe in beiden Darstellungen ist nur für diese Tokens gewollt
    const shared = new Set(["--on-accent", "--faint", "--unknown-border"]);
    const missing = Object.keys(light).filter((k) => !(k in darkOnly) && !shared.has(k));
    expect(missing).toEqual([]);
  });
});
