/**
 * Fastify-Plugin: liest das Session-Cookie bei jeder Anfrage und hängt den
 * angemeldeten Nutzer an `request.user`. Stellt zudem `requireAuth` als
 * preHandler für geschützte Routen bereit.
 */
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { getSessionUser } from "../auth/service";
import type { User } from "../db/schema";

export const SESSION_COOKIE = "sid";

declare module "fastify" {
  interface FastifyRequest {
    user: User | null;
  }
}

// fastify-plugin: hebt die Kapselung auf, damit Decorator + Hook global gelten
// (sonst sähen die in anderen Plugins registrierten Routen `request.user` nicht).
const plugin: FastifyPluginAsync = async (app) => {
  app.decorateRequest("user", null);

  app.addHook("onRequest", async (request) => {
    const sid = request.cookies[SESSION_COOKIE];
    request.user = sid ? await getSessionUser(sid) : null;
  });
};

export const authPlugin = fp(plugin, { name: "auth", dependencies: ["@fastify/cookie"] });

/** preHandler: bricht mit 401 ab, wenn kein Nutzer angemeldet ist. */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.user) {
    await reply.code(401).send({ error: "Nicht angemeldet." });
  }
}
