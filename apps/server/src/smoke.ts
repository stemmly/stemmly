/**
 * Smoke-Test des Auth-Flows über Fastifys inject() (kein echter Netzwerk-Port).
 * Setzt eine erreichbare Datenbank voraus (siehe docker-compose.yml).
 */
import "./env";
import { buildApp } from "./app";
import { pool } from "./db/index";

const app = await buildApp();
const email = `smoke+${Date.now()}@example.com`;
const password = "supersecret123";

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

function sidFrom(res: Awaited<ReturnType<typeof app.inject>>): string {
  const c = res.cookies.find((c) => c.name === "sid");
  return c ? `sid=${c.value}` : "";
}

const reg = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email, password } });
check("register → 201", reg.statusCode === 201, `status ${reg.statusCode}`);
const sid = sidFrom(reg);
check("register setzt sid-Cookie", sid !== "");

const dup = await app.inject({ method: "POST", url: "/api/auth/register", payload: { email, password } });
check("doppelte Registrierung → 409", dup.statusCode === 409, `status ${dup.statusCode}`);

const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie: sid } });
check("me mit Session → 200", me.statusCode === 200, `status ${me.statusCode}`);
check("me liefert richtige E-Mail", me.json().user?.email === email);

const meNoAuth = await app.inject({ method: "GET", url: "/api/auth/me" });
check("me ohne Session → 401", meNoAuth.statusCode === 401, `status ${meNoAuth.statusCode}`);

const badLogin = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "wrongpassword" } });
check("Login mit falschem Passwort → 401", badLogin.statusCode === 401, `status ${badLogin.statusCode}`);

const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password } });
check("Login → 200", login.statusCode === 200, `status ${login.statusCode}`);

const logout = await app.inject({ method: "POST", url: "/api/auth/logout", headers: { cookie: sid } });
check("Logout → 200", logout.statusCode === 200, `status ${logout.statusCode}`);

const meAfter = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie: sid } });
check("me nach Logout → 401", meAfter.statusCode === 401, `status ${meAfter.statusCode}`);

await app.close();
await pool.end();
console.log(failures === 0 ? "\nAlle Smoke-Checks bestanden." : `\n${failures} Check(s) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
