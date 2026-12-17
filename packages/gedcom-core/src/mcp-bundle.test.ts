import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { mcpBridgeScript, mcpBundle } from "./mcp-bundle";
import { MCP_TOOLS } from "./mcp";

/** Startet die Brücke, schickt Zeilen und sammelt die Antwortzeilen. */
function runBridge(script: string, config: string | { home: string }, lines: string[], expected: number): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const env: NodeJS.ProcessEnv = { ...process.env };
    delete env.STEMMLY_MCP_CONFIG;
    delete env.XDG_DATA_HOME;
    if (typeof config === "string") env.STEMMLY_MCP_CONFIG = config;
    else env.STEMMLY_HOME = config.home;
    const child = spawn(process.execPath, [script], { env });
    const out: unknown[] = [];
    let buf = "";
    child.stdout.on("data", (d: Buffer) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        out.push(JSON.parse(buf.slice(0, i)));
        buf = buf.slice(i + 1);
        if (out.length === expected) {
          child.kill();
          resolve(out);
        }
      }
    });
    child.on("error", reject);
    setTimeout(() => (child.kill(), reject(new Error(`Zeitüberschreitung, bisher: ${JSON.stringify(out)}`))), 8000);
    for (const l of lines) child.stdin.write(l + "\n");
  });
}

describe("Erweiterung für Claude Desktop (.mcpb)", () => {
  it("ZIP mit Manifest 0.3 und Node-Server", () => {
    const files = unzipSync(mcpBundle("1.0.0-beta.3"));
    expect(Object.keys(files).sort()).toEqual(["manifest.json", "package.json", "server/index.js"]);
    const manifest = JSON.parse(strFromU8(files["manifest.json"]));
    expect(manifest).toMatchObject({
      manifest_version: "0.3",
      name: "stemmly",
      version: "1.0.0-beta.3",
      author: { name: "Stemmly" },
      server: { type: "node", entry_point: "server/index.js", mcp_config: { command: "node", args: ["${__dirname}/server/index.js"] } },
    });
    expect(manifest.tools.map((t: { name: string }) => t.name)).toEqual(MCP_TOOLS.map((t) => t.name));
  });

  describe("Brücke", () => {
    let dir: string;
    let server: Server;
    let port = 0;
    const seen: { auth?: string; body: string }[] = [];

    beforeAll(async () => {
      dir = mkdtempSync(join(tmpdir(), "stemmly-mcp-"));
      writeFileSync(join(dir, "index.js"), mcpBridgeScript("1.0.0-test"));
      server = createServer((req, res) => {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          seen.push({ auth: req.headers.authorization, body });
          const msg = JSON.parse(body);
          if (msg.id === undefined) {
            res.writeHead(202).end();
            return;
          }
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { echo: msg.method } }));
        });
      });
      await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
      port = (server.address() as { port: number }).port;
      writeFileSync(join(dir, "mcp.json"), JSON.stringify({ port, token: "a".repeat(64) }));
    });

    afterAll(() => {
      server.close();
      rmSync(dir, { recursive: true, force: true });
    });

    it("reicht Nachrichten mit Token an Stemmly weiter; Benachrichtigungen ohne Antwort", async () => {
      const out = await runBridge(
        join(dir, "index.js"),
        join(dir, "mcp.json"),
        [
          JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
          JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
          JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
        ],
        2,
      );
      expect(out).toEqual([
        { jsonrpc: "2.0", id: 1, result: { echo: "initialize" } },
        { jsonrpc: "2.0", id: 2, result: { echo: "tools/list" } },
      ]);
      expect(seen.every((s) => s.auth === `Bearer ${"a".repeat(64)}`)).toBe(true);
      expect(seen.map((s) => JSON.parse(s.body).method)).toEqual(["initialize", "notifications/initialized", "tools/list"]);
    });

    it.runIf(process.platform === "linux")("findet die Zugangsdatei auch im Datenordner des Flatpaks", async () => {
      const home = join(dir, "home");
      const flatpakDir = join(home, ".var", "app", "app.stemmly.Stemmly", "data", "app.stemmly.Stemmly");
      mkdirSync(flatpakDir, { recursive: true });
      writeFileSync(join(flatpakDir, "mcp.json"), JSON.stringify({ port, token: "a".repeat(64) }));
      const out = await runBridge(join(dir, "index.js"), { home }, [JSON.stringify({ jsonrpc: "2.0", id: 9, method: "ping" })], 1);
      expect(out).toEqual([{ jsonrpc: "2.0", id: 9, result: { echo: "ping" } }]);
    });

    it("Stemmly nicht geöffnet: initialize und tools/list selbst, Werkzeuge melden es", async () => {
      const out = (await runBridge(
        join(dir, "index.js"),
        join(dir, "fehlt.json"),
        [
          JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }),
          JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
          JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "read_person", arguments: { person: "@I1@" } } }),
        ],
        3,
      )) as { result: Record<string, unknown> }[];
      expect(out[0].result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "stemmly" } });
      expect((out[1].result.tools as unknown[]).length).toBe(MCP_TOOLS.length);
      expect(out[2].result).toMatchObject({ isError: true });
      expect(JSON.stringify(out[2])).toContain("Stemmly ist nicht geöffnet");
    });
  });
});
