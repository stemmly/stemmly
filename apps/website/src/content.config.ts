/** Anleitungen der Hilfe: Markdown je Sprache, gleiche Dateinamen in `de/` und `en/`. */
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

export const collections = { help };
