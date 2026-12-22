import { resolve } from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import { authPlugin, requireAuth } from "./plugins/auth";
import { authRoutes } from "./auth/routes";
import { treeRoutes } from "./trees/routes";
import { mediaRoutes } from "./media/routes";
import { memberRoutes } from "./members/routes";
import { versionRoutes } from "./trees/version-routes";
import { settingsRoutes } from "./trees/settings-routes";

/** Baut die Fastify-Instanz auf (ohne zu lauschen) — wiederverwendbar für Tests. */
export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    // Hinter einem TLS-terminierenden Reverse-Proxy korrekte Protokoll-/IP-Infos
    // (nötig, damit Secure-Cookies und Logging stimmen).
    trustProxy: process.env.TRUST_PROXY === "true",
    // GEDCOM-Dateien können mehrere MB groß sein.
    bodyLimit: 32 * 1024 * 1024,
  });

  // CORS nur, wenn das Frontend getrennt gehostet wird (CORS_ORIGIN gesetzt).
  // Bei gleichem Origin (Backend liefert das Frontend aus) bleibt es deaktiviert.
  const corsOrigin = process.env.CORS_ORIGIN;
  if (corsOrigin) {
    await app.register(cors, {
      origin: corsOrigin.split(",").map((o) => o.trim()),
      credentials: true,
    });
  }

  // Rohe Bild-Uploads (Body = Bytes, Content-Type = Bildtyp) als Buffer
  // einlesen — siehe media/routes.ts. Greift nur für diese Content-Types.
  const asBuffer = (_req: unknown, body: Buffer, done: (err: Error | null, body?: Buffer) => void) =>
    done(null, body);
  app.addContentTypeParser(/^image\//, { parseAs: "buffer" }, asBuffer);
  app.addContentTypeParser("application/pdf", { parseAs: "buffer" }, asBuffer);
  app.addContentTypeParser("application/octet-stream", { parseAs: "buffer" }, asBuffer);

  await app.register(cookie, { secret: process.env.COOKIE_SECRET });
  await app.register(authPlugin);

  app.get("/api/health", async () => ({ ok: true }));
  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(
    async (trees) => {
      // Anmeldepflicht gilt für alle Baum- und Medien-Routen.
      trees.addHook("preHandler", requireAuth);
      await trees.register(treeRoutes);
      await trees.register(mediaRoutes);
      await trees.register(memberRoutes);
      await trees.register(versionRoutes);
      await trees.register(settingsRoutes);
    },
    { prefix: "/api/trees" },
  );

  // Produktion: das gebaute Frontend (Vite-`dist/`) aus demselben Origin
  // ausliefern — so bleiben Session-Cookies gleiche Herkunft, kein CORS nötig.
  // Unbekannte Pfade (kein `/api/...`) liefern `index.html` (SPA-Fallback).
  const staticDir = process.env.STATIC_DIR;
  if (staticDir) {
    await app.register(fastifyStatic, { root: resolve(staticDir), wildcard: false });
    app.setNotFoundHandler((request, reply) => {
      if (request.raw.url?.startsWith("/api/")) {
        return reply.code(404).send({ error: "Nicht gefunden." });
      }
      return reply.sendFile("index.html");
    });
  }

  return app;
}
