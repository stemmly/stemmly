/**
 * Bildschirmfotos der App mit der erfundenen Beispiel-Familie, je Sprache.
 * Erzeugt mit `npm run website:screenshots` (scripts/website-screenshots.mjs).
 */
import type { ImageMetadata } from "astro";
import { STRICT } from "../config/site";
import type { Locale } from "../i18n";

const files = import.meta.glob<{ default: ImageMetadata }>("../assets/screenshots/*/*.png", { eager: true });

export type ShotName = "tree" | "fan" | "person" | "exchange" | "story" | "move" | "map";

/** Bild für eine Sprache; undefined, wenn es (noch) nicht erzeugt wurde. */
export function screenshot(locale: Locale, name: ShotName): ImageMetadata | undefined {
  const found = files[`../assets/screenshots/${locale}/${name}.png`]?.default;
  if (!found && STRICT) throw new Error(`Bildschirmfoto fehlt: ${locale}/${name}.png (npm run website:screenshots)`);
  return found;
}
