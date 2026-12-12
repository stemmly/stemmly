/**
 * Auth-Endpunkte: Registrierung, Login, Logout, aktueller Nutzer.
 */
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  createSession,
  createUser,
  deleteSession,
  findUserByEmail,
  verifyPassword,
} from "./service";
import { SESSION_COOKIE, requireAuth } from "../plugins/auth";
import type { User } from "../db/schema";

const credentials = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(200),
});

const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 Tage (Sekunden)

function publicUser(user: User) {
  return { id: user.id, email: user.email, createdAt: user.createdAt };
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  // Getrennt gehostetes Frontend (CORS_ORIGIN gesetzt) → das Session-Cookie
  // muss SameSite=None; Secure sein, sonst sendet der Browser es nicht mit.
  const crossOrigin = !!process.env.CORS_ORIGIN;
  const cookieOptions = {
    httpOnly: true,
    sameSite: (crossOrigin ? "none" : "lax") as "none" | "lax",
    path: "/",
    secure: crossOrigin || process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
  };

  app.post("/register", async (request, reply) => {
    const parsed = credentials.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Ungültige Eingabe.", details: parsed.error.flatten() });
    }
    const email = parsed.data.email.toLowerCase();
    if (await findUserByEmail(email)) {
      return reply.code(409).send({ error: "E-Mail ist bereits registriert." });
    }
    const user = await createUser(email, parsed.data.password);
    const session = await createSession(user.id);
    reply.setCookie(SESSION_COOKIE, session.id, cookieOptions);
    return reply.code(201).send({ user: publicUser(user) });
  });

  app.post("/login", async (request, reply) => {
    const parsed = credentials.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Ungültige Eingabe." });
    }
    const email = parsed.data.email.toLowerCase();
    const user = await findUserByEmail(email);
    // Auch bei unbekanntem Nutzer verifizieren, um Timing-Unterschiede zu mindern.
    const ok = user
      ? await verifyPassword(user.passwordHash, parsed.data.password)
      : await verifyPassword("$argon2id$v=19$m=19456,t=2,p=1$invalid$invalid", parsed.data.password);
    if (!user || !ok) {
      return reply.code(401).send({ error: "E-Mail oder Passwort falsch." });
    }
    const session = await createSession(user.id);
    reply.setCookie(SESSION_COOKIE, session.id, cookieOptions);
    return reply.send({ user: publicUser(user) });
  });

  app.post("/logout", async (request, reply) => {
    const sid = request.cookies[SESSION_COOKIE];
    if (sid) await deleteSession(sid);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.send({ ok: true });
  });

  app.get("/me", { preHandler: requireAuth }, async (request) => {
    return { user: publicUser(request.user!) };
  });
};
