/**
 * Erweiterung für Claude Desktop (MCP Bundle, `.mcpb`, Manifest 0.3): eine
 * ZIP-Datei mit `manifest.json` und einer kleinen Brücke in Node.js
 * (`server/index.js`). Claude Desktop startet die Brücke; sie reicht die
 * Nachrichten über stdio an den lokalen Endpunkt der laufenden Stemmly-App
 * weiter (Port und Token aus `<App-Daten>/mcp.json`). Ist Stemmly nicht
 * geöffnet, beantwortet sie `initialize` und `tools/list` selbst und meldet
 * bei Werkzeugaufrufen, dass Stemmly gestartet werden muss.
 *
 * Andere MCP-Programme können dieselbe Brücke nutzen: `node server/index.js`.
 */

import { zipSync, strToU8 } from "fflate";
import { MCP_PROTOCOL_VERSION, MCP_TOOLS } from "./mcp";

/** Kennung der App (Ordner der App-Daten, siehe `tauri.conf.json`). */
export const APP_IDENTIFIER = "app.stemmly.Stemmly";

/** Quelltext der Brücke (nur eingebaute Node-Module, keine Abhängigkeiten). */
export function mcpBridgeScript(appVersion: string): string {
  const tools = JSON.stringify(MCP_TOOLS);
  return `#!/usr/bin/env node
// Stemmly ${appVersion} – Brücke zwischen einem MCP-Programm (stdio) und der laufenden Stemmly-App.
// Stemmly ist freie Software (Apache 2.0): https://stemmly.app
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const readline = require("readline");

const ID = ${JSON.stringify(APP_IDENTIFIER)};
const VERSION = ${JSON.stringify(appVersion)};
const PROTOCOL = ${JSON.stringify(MCP_PROTOCOL_VERSION)};
const TOOLS = ${tools};
const NOT_RUNNING =
  "Stemmly ist nicht geöffnet, oder der Zugriff für KI-Programme ist ausgeschaltet (Stemmly → Einstellungen → KI-Unterstützung). " +
  "/ Stemmly is not open, or access for AI programs is switched off (Stemmly → Settings → AI assistance).";

/** Mögliche Orte der Zugangsdatei; unter Linux auch der Datenordner des Flatpaks. */
function configCandidates() {
  if (process.env.STEMMLY_MCP_CONFIG) return [process.env.STEMMLY_MCP_CONFIG];
  const home = process.env.STEMMLY_HOME || os.homedir();
  if (process.platform === "win32") return [path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), ID, "mcp.json")];
  if (process.platform === "darwin") return [path.join(home, "Library", "Application Support", ID, "mcp.json")];
  return [
    path.join(process.env.XDG_DATA_HOME || path.join(home, ".local", "share"), ID, "mcp.json"),
    path.join(home, ".var", "app", ID, "data", ID, "mcp.json"),
  ];
}

/** Die zuletzt geschriebene Zugangsdatei (die laufende App). */
function configPath() {
  let best = null;
  let bestTime = -1;
  for (const p of configCandidates()) {
    try {
      const t = fs.statSync(p).mtimeMs;
      if (t > bestTime) {
        best = p;
        bestTime = t;
      }
    } catch {}
  }
  return best || configCandidates()[0];
}

function send(obj) {
  process.stdout.write((typeof obj === "string" ? obj : JSON.stringify(obj)) + "\\n");
}

function post(cfg, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: cfg.port,
        path: "/mcp",
        method: "POST",
        headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), authorization: "Bearer " + cfg.token },
      },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      },
    );
    req.on("error", reject);
    req.setTimeout(160000, () => req.destroy(new Error("timeout")));
    req.end(body);
  });
}

/** Antwort, wenn Stemmly nicht erreichbar ist. */
function offline(msg) {
  if (msg.id === undefined || msg.id === null) return null;
  if (msg.method === "initialize") {
    const requested = msg.params && msg.params.protocolVersion;
    return {
      jsonrpc: "2.0",
      id: msg.id,
      result: { protocolVersion: requested || PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: "stemmly", title: "Stemmly", version: VERSION } },
    };
  }
  if (msg.method === "tools/list") return { jsonrpc: "2.0", id: msg.id, result: { tools: TOOLS } };
  if (msg.method === "ping") return { jsonrpc: "2.0", id: msg.id, result: {} };
  if (msg.method === "tools/call") return { jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: NOT_RUNNING }], isError: true } };
  return { jsonrpc: "2.0", id: msg.id, error: { code: -32000, message: NOT_RUNNING } };
}

async function handle(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  }
  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(configPath(), "utf8"));
  } catch {
    const r = offline(msg);
    return r && send(r);
  }
  try {
    const res = await post(cfg, line);
    if (res.status === 200 && res.body) return send(res.body);
    if (res.status === 202) return;
    const r = offline(msg);
    return r && send(r);
  } catch {
    const r = offline(msg);
    return r && send(r);
  }
}

let queue = Promise.resolve();
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  queue = queue.then(() => handle(line));
});
`;
}

/** Manifest der Erweiterung (MCP Bundle 0.3). */
export function mcpManifest(appVersion: string): Record<string, unknown> {
  return {
    manifest_version: "0.3",
    name: "stemmly",
    display_name: "Stemmly",
    version: appVersion,
    description: "Read the family tree open in Stemmly and suggest additions – every suggestion is reviewed in Stemmly.",
    long_description:
      "Gives Claude access to the family tree currently open in the Stemmly desktop app: search people, read a person with sources and family, list research gaps and warnings, read photos of documents, and propose additions. Living people are anonymized. Nothing is written directly – proposals open in Stemmly's review and get the source “AI suggestion (unverified)” when accepted. Requires Stemmly to be running with access for AI programs switched on.",
    author: { name: "Stemmly", url: "https://stemmly.app" },
    homepage: "https://stemmly.app",
    repository: { type: "git", url: "https://github.com/stemmly/stemmly" },
    license: "Apache-2.0",
    server: {
      type: "node",
      entry_point: "server/index.js",
      mcp_config: { command: "node", args: ["${__dirname}/server/index.js"], env: {} },
    },
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    compatibility: { platforms: ["darwin", "win32", "linux"], runtimes: { node: ">=18.0.0" } },
  };
}

/** Die Erweiterung als `.mcpb`-Datei (ZIP). */
export function mcpBundle(appVersion: string): Uint8Array {
  return zipSync(
    {
      "manifest.json": strToU8(JSON.stringify(mcpManifest(appVersion), null, 2) + "\n"),
      "server/index.js": strToU8(mcpBridgeScript(appVersion)),
      "package.json": strToU8(JSON.stringify({ name: "stemmly-mcp", version: appVersion, private: true, license: "Apache-2.0", main: "server/index.js" }, null, 2) + "\n"),
    },
    { level: 9 },
  );
}
