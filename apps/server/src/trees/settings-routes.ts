/**
 * Baum-Einstellungen unter `/api/trees/:id/settings` (Plan 0.2). Schema und
 * Normalisierung: `@stemmly/gedcom-core` (`normalizeTreeSettings`).
 *
 * - `GET   /:id/settings` — Einstellungen (ab `viewer`; ohne Eintrag: Standard).
 * - `PATCH /:id/settings` — oberste Schlüssel ersetzen (ab `editor`).
 */
import type { FastifyPluginAsync } from "fastify";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { normalizeTreeSettings } from "@stemmly/gedcom-core";
import { db } from "../db/index";
import { treeSettings } from "../db/schema";
import { getRole, roleAtLeast } from "./service";

const MAX_SETTINGS = 512 * 1024; // 512 KB JSON
const idParam = z.object({ id: z.string().uuid() });
const patchBody = z.record(z.string().max(100), z.unknown());

export async function getTreeSettings(treeId: string) {
  const [row] = await db.select().from(treeSettings).where(eq(treeSettings.treeId, treeId));
  return { data: normalizeTreeSettings(row?.data), updatedAt: row?.updatedAt ?? null };
}

export const settingsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/:id/settings", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    return { settings: await getTreeSettings(params.data.id) };
  });

  app.patch("/:id/settings", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const body = patchBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: "Ungültige Eingabe." });
    if (JSON.stringify(body.data).length > MAX_SETTINGS) {
      return reply.code(413).send({ error: "Einstellungen sind zu groß." });
    }
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (!roleAtLeast(role, "editor")) {
      return reply.code(403).send({ error: "Keine Schreibrechte (nur Leserolle)." });
    }
    // Nur bekannte Schlüssel normalisieren; Zusammenführen atomar in der DB.
    const patch = Object.fromEntries(
      Object.entries(normalizeTreeSettings(body.data)).filter(([k]) => k in body.data),
    );
    await db
      .insert(treeSettings)
      .values({ treeId: params.data.id, data: normalizeTreeSettings(patch), updatedBy: request.user!.id })
      .onConflictDoUpdate({
        target: treeSettings.treeId,
        set: {
          data: sql`${treeSettings.data} || ${JSON.stringify(patch)}::jsonb`,
          updatedAt: new Date(),
          updatedBy: request.user!.id,
        },
      });
    return { settings: await getTreeSettings(params.data.id) };
  });
};
