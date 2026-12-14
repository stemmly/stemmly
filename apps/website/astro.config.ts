import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import type { AstroIntegration } from "astro";
import sitemap from "@astrojs/sitemap";
import { legalProblems, site, STRICT } from "./src/config/site";

const demoBuild = fileURLToPath(new URL("../../dist-demo/", import.meta.url));

// Veröffentlichung nur mit vollständigem Impressum.
const missing = legalProblems();
if (STRICT && missing.length > 0) {
  throw new Error(`Die Seite darf so nicht veröffentlicht werden. In apps/website/src/config/site.ts fehlen:\n  - ${missing.join("\n  - ")}`);
}

/** Legt die Online-Demo (Web-App mit der Beispiel-Familie, `npm run build:demo`) unter /demo/ ab. */
function onlineDemo(): AstroIntegration {
  return {
    name: "stemmly-online-demo",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        if (!existsSync(`${demoBuild}index.html`)) {
          if (STRICT) throw new Error("Online-Demo fehlt (dist-demo). Erst bauen: npm run build:demo");
          logger.warn("Online-Demo fehlt (dist-demo): /demo/ bleibt leer. Bauen mit: npm run build:demo");
          return;
        }
        cpSync(demoBuild, fileURLToPath(new URL("demo/", dir)), { recursive: true });
        logger.info("Online-Demo nach /demo/ kopiert.");
      },
    },
  };
}

export default defineConfig({
  site: site.url,
  trailingSlash: "always",
  integrations: [
    sitemap({
      i18n: { defaultLocale: "de", locales: { de: "de", en: "en" } },
      // Das Impressum (Privatanschrift) bleibt verlinkt, aber nicht in Suchmaschinen
      filter: (page) => !/\/imprint\/$/.test(page),
    }),
    onlineDemo(),
  ],
  // Kein Werkzeug, das im Entwicklungsmodus Skripte in die Seite einfügt.
  devToolbar: { enabled: false },
  build: { inlineStylesheets: "auto" },
});
