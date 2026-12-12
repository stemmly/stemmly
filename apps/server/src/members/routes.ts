/**
 * Freigabe-Endpunkte unter `/api/trees/:id/members` (Phase 6). Registriert
 * innerhalb der Baum-Routen, erbt also deren `requireAuth`-preHandler.
 *
 * - `GET    /:id/members`          — Mitglieder auflisten (ab `viewer`).
 * - `POST   /:id/members`          — Nutzer per E-Mail einladen (nur Eigentümer).
 * - `PATCH  /:id/members/:userId`  — Rolle und/oder `seeLiving` ändern (nur Eigentümer).
 * - `DELETE /:id/members/:userId`  — Freigabe entziehen (Eigentümer oder selbst).
 */
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { getRole } from "../trees/service";
import { addMember, listMembers, removeMember, updateMember } from "./service";

const idParam = z.object({ id: z.string().uuid() });
const memberParam = z.object({ id: z.string().uuid(), userId: z.string().uuid() });
const shareRole = z.enum(["editor", "viewer"]);
const addBody = z.object({ email: z.string().email().max(254), role: shareRole, seeLiving: z.boolean().optional() });
const patchBody = z
  .object({ role: shareRole.optional(), seeLiving: z.boolean().optional() })
  .refine((b) => b.role !== undefined || b.seeLiving !== undefined);

export const memberRoutes: FastifyPluginAsync = async (app) => {
  app.get("/:id/members", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    return { members: await listMembers(params.data.id) };
  });

  app.post("/:id/members", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const parsed = addBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Ungültige Eingabe.", details: parsed.error.flatten() });
    }
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (role !== "owner") {
      return reply.code(403).send({ error: "Nur der Eigentümer kann freigeben." });
    }

    const result = await addMember(params.data.id, parsed.data.email, parsed.data.role, parsed.data.seeLiving ?? false);
    if (result.status === "nouser") {
      return reply.code(404).send({ error: "Kein Nutzer mit dieser E-Mail registriert." });
    }
    if (result.status === "isowner") {
      return reply.code(409).send({ error: "Diese Person ist bereits Eigentümer." });
    }
    return reply.code(201).send({ member: result.member });
  });

  app.patch("/:id/members/:userId", async (request, reply) => {
    const params = memberParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const parsed = patchBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "Ungültige Eingabe." });
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (role !== "owner") {
      return reply.code(403).send({ error: "Nur der Eigentümer kann Rollen ändern." });
    }
    const ok = await updateMember(params.data.id, params.data.userId, parsed.data);
    if (!ok) return reply.code(404).send({ error: "Mitglied nicht gefunden." });
    return reply.send({ ok: true });
  });

  app.delete("/:id/members/:userId", async (request, reply) => {
    const params = memberParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    // Eigentümer darf jede Freigabe entziehen; jedes Mitglied darf sich selbst entfernen.
    if (role !== "owner" && request.user!.id !== params.data.userId) {
      return reply.code(403).send({ error: "Keine Berechtigung." });
    }
    const ok = await removeMember(params.data.id, params.data.userId);
    if (!ok) return reply.code(404).send({ error: "Mitglied nicht gefunden." });
    return reply.code(204).send();
  });
};
