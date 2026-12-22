/**
 * Medien-Endpunkte unter `/api/trees/:id/media`. Registriert innerhalb der
 * Baum-Routen, erbt also deren `requireAuth`-preHandler. Zugriff ist
 * rollenbasiert (Phase 6): Auslieferung ab `viewer`, Upload ab `editor`.
 *
 * - `POST /:id/media?name=<datei>` — Rohbild als Body (Content-Type = Bildtyp).
 * - `GET  /:id/media/<relpath>`    — autorisierte Auslieferung der Bilddatei.
 *
 * Es gibt bewusst keinen statischen Mount: Jeder Abruf prüft die Rolle,
 * und `relPath` wird gegen Pfad-Traversal abgesichert.
 */
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { getAccess, getRole, getTreeById, roleAtLeast } from "../trees/service";
import { filteredTree, normalizeMediaPath } from "../trees/privacy-view";
import * as storage from "./storage";
import { contentMatches, extForMime, getMedia, safeRelPath, saveMedia } from "./service";

const MAX_MEDIA = 20 * 1024 * 1024; // 20 MB pro Datei

const idParam = z.object({ id: z.string().uuid() });
const uploadQuery = z.object({ name: z.string().trim().min(1).max(255).optional() });

export const mediaRoutes: FastifyPluginAsync = async (app) => {
  app.post("/:id/media", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });

    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (!roleAtLeast(role, "editor")) {
      return reply.code(403).send({ error: "Keine Schreibrechte (nur Leserolle)." });
    }

    const mime = (request.headers["content-type"] ?? "").split(";")[0].trim();
    const ext = extForMime(mime);
    if (!ext) {
      return reply.code(415).send({ error: "Nicht unterstützter Dateityp (JPEG, PNG, GIF, WebP, PDF)." });
    }

    const body = request.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      return reply.code(400).send({ error: "Leerer oder ungültiger Upload." });
    }
    if (body.length > MAX_MEDIA) {
      return reply.code(413).send({ error: "Datei zu groß (max. 20 MB)." });
    }
    if (!contentMatches(mime, body)) {
      return reply.code(415).send({ error: "Der Inhalt der Datei passt nicht zu ihrem Typ." });
    }

    const query = uploadQuery.safeParse(request.query);
    const rawName = (query.success ? query.data.name : undefined) ?? `bild.${ext}`;
    // Nur den Dateinamen verwenden; der Server bestimmt den Ordner (`medien/`).
    const baseName = rawName.split(/[\\/]/).pop()!.replace(/[^\w.\-]/g, "_") || `bild.${ext}`;

    const record = await saveMedia(params.data.id, `medien/${baseName}`, mime, body);
    return reply.code(201).send({
      media: { relPath: record.relPath, mime: record.mime, size: record.size },
    });
  });

  app.get("/:id/media/*", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });

    const access = await getAccess(request.user!.id, params.data.id);
    if (!access) return reply.code(404).send({ error: "Baum nicht gefunden." });

    const rel = safeRelPath((request.params as Record<string, string>)["*"] ?? "");
    if (!rel) return reply.code(400).send({ error: "Ungültiger Medienpfad." });

    // Datenschutz-Sicht: nur Fotos, die nach der Bereinigung noch vorkommen
    // (Fotos lebender Personen fallen weg). 404 statt 403 verrät nichts.
    if (!access.seeLiving) {
      const tree = await getTreeById(params.data.id);
      if (!tree) return reply.code(404).send({ error: "Baum nicht gefunden." });
      const filtered = await filteredTree(tree.id, tree.version, tree.gedcomText);
      if (!filtered.media.has(normalizeMediaPath(rel))) {
        return reply.code(404).send({ error: "Medium nicht gefunden." });
      }
    }

    const record = await getMedia(params.data.id, rel);
    if (!record) return reply.code(404).send({ error: "Medium nicht gefunden." });

    const data = await storage.getObject(record.storageKey);
    reply.header("Content-Type", record.mime);
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Cache-Control", "private, max-age=3600");
    return reply.send(data);
  });
};
