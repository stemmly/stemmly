/**
 * Anleitungen der Hilfe und Seiten des Bereichs „Wissen“: Markdown je Sprache,
 * gleiche Dateinamen in `de/` und `en/`.
 */
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const help = defineCollection({
  loader: glob({ pattern: "{de,en}/*.md", base: "./src/content/help" }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    order: z.number(),
  }),
});

/** „Wissen“: Seiten, die eine Frage beantworten, mit der Menschen nach einem Stammbaum-Programm suchen. */
const learn = defineCollection({
  loader: glob({ pattern: "{de,en}/*.md", base: "./src/content/learn" }),
  schema: z.object({
    title: z.string(),
    /** Beschreibung für Suchmaschinen und die Übersicht, höchstens rund 160 Zeichen. */
    summary: z.string().max(170),
    order: z.number(),
    /** Bildschirmfoto unter der Einleitung (Name aus src/lib/screenshots.ts) und was darauf zu sehen ist. */
    shot: z.enum(["tree", "fan", "person", "research", "exchange", "story", "chronicle", "move", "map"]).optional(),
    shotAlt: z.string().optional(),
  }),
});

export const collections = { help, learn };
