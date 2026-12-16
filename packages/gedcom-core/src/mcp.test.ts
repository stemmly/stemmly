import { describe, expect, it } from "vitest";
import { loadSample } from "./test-files";
import { GedcomModel } from "./model";
import { parseGedcom } from "./parser";
import type { ExchangePackage } from "./exchange-package";
import { MCP_TOOLS, handleMcpMessage, type McpContext } from "./mcp";

const KARL = "@I500004@";
const JONAS = "@I500001@"; // lebt

function ctx(over: Partial<McpContext> = {}) {
  const opened: ExchangePackage[] = [];
  const log: string[] = [];
  const c: McpContext = {
    model: loadSample().model,
    appVersion: "1.0.0-test",
    nowYear: 2026,
    openProposals: (pkg) => {
      opened.push(pkg);
      return null;
    },
    readPhoto: async (url) => ({ data: btoa(url), mimeType: "image/png" }),
    log: (tool, detail) => log.push(`${tool} ${detail}`.trim()),
    ...over,
  };
  return { c, opened, log };
}
const call = (c: McpContext, name: string, args: Record<string, unknown>) =>
  handleMcpMessage({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } }, c) as Promise<{
    result: { content: { type: string; text?: string; data?: string }[]; isError?: boolean };
  }>;
const textOf = (r: Awaited<ReturnType<typeof call>>) => r.result.content.map((x) => x.text ?? "").join("\n");

describe("MCP: Protokoll", () => {
  it("initialize, ping, tools/list, unbekannte Methode, Benachrichtigung", async () => {
    const { c } = ctx();
    const init = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, c);
    expect(init).toMatchObject({ id: 1, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "stemmly", version: "1.0.0-test" } } });
    expect(await handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "ping" }, c)).toEqual({ jsonrpc: "2.0", id: 2, result: {} });
    const list = (await handleMcpMessage({ jsonrpc: "2.0", id: 3, method: "tools/list" }, c)) as { result: { tools: { name: string }[] } };
    expect(list.result.tools.map((t) => t.name)).toEqual(MCP_TOOLS.map((t) => t.name));
    expect(await handleMcpMessage({ jsonrpc: "2.0", id: 4, method: "resources/list" }, c)).toMatchObject({ error: { code: -32601 } });
    expect(await handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, c)).toBeNull();
  });
});

describe("MCP: Werkzeuge", () => {
  it("search_people: Treffer mit Kennung, Lebende ausgeblendet", async () => {
    const { c, log } = ctx();
    const r = await call(c, "search_people", { query: "wegener" });
    const t = textOf(r);
    expect(t).toMatch(/@I500004@ – Karl Wegener \(1925–1998\) – Lich/);
    expect(t).not.toContain("Jonas");
    expect(t).toMatch(/vermutlich lebende Personen sind ausgeblendet/);
    expect(log).toContain("search_people wegener");
  });

  it("read_person: Auszug; lebende Person geschützt", async () => {
    const { c } = ctx();
    expect(textOf(await call(c, "read_person", { person: KARL }))).toContain("# Auszug: Karl Wegener");
    const jonas = await call(c, "read_person", { person: JONAS });
    expect(jonas.result.isError).toBe(true);
    expect(textOf(jonas)).toContain("lebt vermutlich noch");
  });

  it("list_research_gaps und check_tree ohne Lebende", async () => {
    const { c } = ctx();
    const gaps = textOf(await call(c, "list_research_gaps", { limit: 500 }));
    expect(gaps.split("\n").length).toBeGreaterThan(3);
    expect(gaps).not.toContain(JONAS);
    const issues = textOf(await call(c, "check_tree", {}));
    expect(issues).not.toContain(JONAS);
  });

  it("read_photo: Bild der Person; nicht bei Lebenden", async () => {
    const { c } = ctx();
    const r = await call(c, "read_photo", { person: KARL });
    expect(r.result.content[0].text).toMatch(/^Foto 1 von \d+ zu Karl Wegener/);
    expect(r.result.content[1]).toMatchObject({ type: "image", mimeType: "image/png" });
    expect((await call(c, "read_photo", { person: JONAS })).result.isError).toBe(true);
  });

  it("propose_changes: öffnet die Vorschau, schreibt nichts direkt", async () => {
    const { c, opened } = ctx();
    const before = c.model!.individual(KARL)!.children.length;
    const r = await call(c, "propose_changes", {
      person: KARL,
      proposals: [
        { type: "task", text: "Konfirmandenbuch Lich prüfen" },
        { type: "event", tag: "BIRT", date: "irgendwann" },
      ],
    });
    expect(textOf(r)).toMatch(/^1 Vorschlag liegt in Stemmly zur Prüfung bereit/);
    expect(opened).toHaveLength(1);
    expect(new GedcomModel(parseGedcom(opened[0].gedcom)).individual(KARL)).toBeDefined();
    expect(c.model!.individual(KARL)!.children.length).toBe(before);
  });

  it("propose_changes: Fehler verständlich, Lebende geschützt, offene Vorschau gemeldet", async () => {
    const { c } = ctx();
    expect(textOf(await call(c, "propose_changes", { person: KARL, proposals: [] }))).toContain("Kein gültiger Vorschlag");
    expect((await call(c, "propose_changes", { person: JONAS, proposals: [{ type: "task", text: "x" }] })).result.isError).toBe(true);
    const busy = ctx({ openProposals: () => "Es ist bereits eine Vorschau offen." }).c;
    expect(textOf(await call(busy, "propose_changes", { person: KARL, proposals: [{ type: "task", text: "x" }] }))).toBe("Es ist bereits eine Vorschau offen.");
  });

  it("ohne geöffneten Stammbaum", async () => {
    const { c } = ctx({ model: null });
    const r = await call(c, "search_people", { query: "x" });
    expect(r.result.isError).toBe(true);
    expect(textOf(r)).toContain("kein Stammbaum geöffnet");
  });
});
