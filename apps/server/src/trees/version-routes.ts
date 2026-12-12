/**
 * Versionsverlauf unter `/api/trees/:id/versions` (Plan 1.4).
 *
 * - `GET  /:id/versions`              — Verlauf ohne Text (ab `viewer`).
 * - `GET  /:id/versions/:v`           — GEDCOM eines Stands (ab `viewer`).
 * - `POST /:id/versions/:v/restore`   — Stand als **neue** Version
 *   wiederherstellen (ab `editor`); Body `{ version }` = aktuelle Version
 *   (optimistisches Sperren wie beim Speichern).
 */
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { getAccess, getRole, roleAtLeast, updateTree } from "./service";
import { filteredTree } from "./privacy-view";
import { getVersionText, listVersions } from "./versions";

const idParam = z.object({ id: z.string().uuid() });
const versionParam = z.object({ id: z.string().uuid(), v: z.coerce.number().int().positive() });
const restoreBody = z.object({ version: z.number().int().nonnegative() });

export const versionRoutes: FastifyPluginAsync = async (app) => {
  app.get("/:id/versions", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    return { versions: await listVersions(params.data.id) };
  });

  app.get("/:id/versions/:v", async (request, reply) => {
    const params = versionParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige Angabe." });
    const access = await getAccess(request.user!.id, params.data.id);
    if (!access) return reply.code(404).send({ error: "Baum nicht gefunden." });
    const text = await getVersionText(params.data.id, params.data.v);
    if (text === undefined) return reply.code(404).send({ error: "Version nicht gefunden." });
    if (!access.seeLiving) {
      const filtered = await filteredTree(params.data.id, params.data.v, text);
      return { version: params.data.v, gedcomText: filtered.text };
    }
    return { version: params.data.v, gedcomText: text };
  });

  app.post("/:id/versions/:v/restore", async (request, reply) => {
    const params = versionParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige Angabe." });
    const body = restoreBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: "Ungültige Eingabe." });
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (!roleAtLeast(role, "editor")) {
      return reply.code(403).send({ error: "Keine Schreibrechte (nur Leserolle)." });
    }
    const text = await getVersionText(params.data.id, params.data.v);
    if (text === undefined) return reply.code(404).send({ error: "Version nicht gefunden." });
    const result = await updateTree(params.data.id, text, body.data.version, {
      userId: request.user!.id,
      summary: `Wiederhergestellt aus Version ${params.data.v}`,
    });
    if (result.status === "notfound") return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (result.status === "conflict") {
      return reply.code(409).send({
        error: "Baum wurde zwischenzeitlich geändert.",
        currentVersion: result.current.version,
      });
    }
    return { tree: result.tree };
  });
};
