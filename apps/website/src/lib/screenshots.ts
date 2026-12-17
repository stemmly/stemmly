/**
 * Bildschirmfotos der App mit der erfundenen Beispiel-Familie, je Sprache.
 * Erzeugt mit `npm run website:screenshots` (scripts/website-screenshots.mjs).
 */
import type { ImageMetadata } from "astro";
import { STRICT } from "../config/site";
import type { Locale } from "../i18n";

const files = import.meta.glob<{ default: ImageMetadata }>("../assets/screenshots/*/*.png", { eager: true });

export type ShotName = "tree" | "fan" | "person" | "research" | "exchange" | "story" | "chronicle" | "move" | "map";

/** Bild für eine Sprache und ein Design; undefined, wenn es (noch) nicht erzeugt wurde. */
export function screenshot(locale: Locale, name: ShotName, scheme: "light" | "dark" = "light"): ImageMetadata | undefined {
  const file = `${locale}/${name}${scheme === "dark" ? "-dark" : ""}.png`;
  const found = files[`../assets/screenshots/${file}`]?.default;
  if (!found && STRICT) throw new Error(`Bildschirmfoto fehlt: ${file} (npm run website:screenshots)`);
  return found;
}
