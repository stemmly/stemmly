/**
 * Baum-Endpunkte (alle erfordern Anmeldung): Liste, Upload, Laden, Speichern
 * mit Versionierung, Löschen. Serverseitige GEDCOM-Validierung über
 * @stemmly/gedcom-core.
 */
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { inspectGedcom, GedcomFormatError } from "./gedcom";
import { filteredTree } from "./privacy-view";
import {
  createTree,
  deleteTree,
  getAccess,
  getRole,
  getTreeById,
  listTrees,
  roleAtLeast,
  updateTree,
} from "./service";

const MAX_GEDCOM = 30 * 1024 * 1024; // 30 MB

const createBody = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  gedcomText: z.string().min(1).max(MAX_GEDCOM),
});

const updateBody = z.object({
  gedcomText: z.string().min(1).max(MAX_GEDCOM),
  version: z.number().int().nonnegative(),
  name: z.string().trim().min(1).max(200).optional(),
  /** Speichern trotz struktureller Validierungsprobleme erzwingen. */
  force: z.boolean().optional(),
});

const idParam = z.object({ id: z.string().uuid() });

export const treeRoutes: FastifyPluginAsync = async (app) => {
  // Anmeldepflicht setzt der übergeordnete `/api/trees`-Wrapper (siehe app.ts).
  app.get("/", async (request) => {
    return { trees: await listTrees(request.user!.id) };
  });

  app.post("/", async (request, reply) => {
    const parsed = createBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Ungültige Eingabe.", details: parsed.error.flatten() });
    }
    let info;
    try {
      info = inspectGedcom(parsed.data.gedcomText);
    } catch (e) {
      const msg = e instanceof GedcomFormatError ? e.message : "GEDCOM konnte nicht gelesen werden.";
      return reply.code(400).send({ error: msg });
    }
    const name = parsed.data.name ?? "Unbenannter Baum";
    const tree = await createTree(request.user!.id, name, parsed.data.gedcomText);
    return reply.code(201).send({ tree, info });
  });

  app.get("/:id", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const access = await getAccess(request.user!.id, params.data.id);
    if (!access) return reply.code(404).send({ error: "Baum nicht gefunden." });
    const tree = await getTreeById(params.data.id);
    if (!tree) return reply.code(404).send({ error: "Baum nicht gefunden." });
    // Datenschutz-Sicht: Leser ohne Freigabe für Lebende bekommen eine bereinigte Fassung.
    const filtered = access.seeLiving ? null : await filteredTree(tree.id, tree.version, tree.gedcomText);
    return {
      tree: {
        id: tree.id,
        name: tree.name,
        version: tree.version,
        role: access.role,
        createdAt: tree.createdAt,
        updatedAt: tree.updatedAt,
        gedcomText: filtered ? filtered.text : tree.gedcomText,
        ...(filtered ? { privacy: { filtered: true, living: filtered.living } } : {}),
      },
    };
  });

  app.put("/:id", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const parsed = updateBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Ungültige Eingabe.", details: parsed.error.flatten() });
    }

    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (!roleAtLeast(role, "editor")) {
      return reply.code(403).send({ error: "Keine Schreibrechte (nur Leserolle)." });
    }

    let info;
    try {
      info = inspectGedcom(parsed.data.gedcomText);
    } catch (e) {
      const msg = e instanceof GedcomFormatError ? e.message : "GEDCOM konnte nicht gelesen werden.";
      return reply.code(400).send({ error: msg });
    }
    if (info.problems.length > 0 && !parsed.data.force) {
      return reply.code(422).send({ error: "GEDCOM enthält Probleme.", problems: info.problems });
    }

    const result = await updateTree(params.data.id, parsed.data.gedcomText, parsed.data.version, {
      name: parsed.data.name,
      userId: request.user!.id,
    });
    if (result.status === "notfound") return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (result.status === "conflict") {
      return reply.code(409).send({
        error: "Baum wurde zwischenzeitlich geändert.",
        currentVersion: result.current.version,
      });
    }
    return { tree: result.tree, info };
  });

  app.delete("/:id", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: "Ungültige ID." });
    const role = await getRole(request.user!.id, params.data.id);
    if (!role) return reply.code(404).send({ error: "Baum nicht gefunden." });
    if (role !== "owner") {
      return reply.code(403).send({ error: "Nur der Eigentümer kann den Baum löschen." });
    }
    await deleteTree(params.data.id);
    return reply.code(204).send();
  });
};
