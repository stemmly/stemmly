/**
 * Zugang für KI-Programme wie Claude Desktop (Plan 6B, nur Desktop): startet
 * den lokalen Endpunkt des Rust-Teils, beantwortet seine Nachrichten mit den
 * Werkzeugen aus `@stemmly/gedcom-core` (`handleMcpMessage`) auf dem gerade
 * geöffneten Stammbaum und führt ein Protokoll der Abrufe.
 */
import { handleMcpMessage, nameOf, type McpContext } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { exchange } from "./exchange.svelte";
import { i18n } from "./i18n.svelte";
import { APP_VERSION } from "./links";
import { desktop, errorText } from "./platform/desktop";
import { readMediaBytes } from "./media";
import { imageFileForAi } from "./image-data";
import { prefs } from "./prefs.svelte";
import { expertValues } from "./expert-settings";

export interface McpLogEntry {
  time: Date;
  tool: string;
  detail: string;
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

class McpServer {
  port = $state<number | null>(null);
  error = $state<string | null>(null);
  log = $state<McpLogEntry[]>([]);
  /** Name des Programms, das sich zuletzt verbunden hat (aus `initialize`). */
  client = $state<string | null>(null);
  private unlisten: (() => void) | null = null;
  private starting: Promise<void> | null = null;

  get running(): boolean {
    return this.port !== null;
  }

  async start(): Promise<void> {
    if (this.running || this.starting) return this.starting ?? undefined;
    this.starting = (async () => {
      try {
        this.unlisten ??= await desktop.onMcpRequest((req) => void this.answer(req.id, req.body));
        this.port = await desktop.mcpStart(randomToken());
        this.error = null;
      } catch (e) {
        this.error = errorText(e);
      } finally {
        this.starting = null;
      }
    })();
    return this.starting;
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    try {
      await desktop.mcpStop();
    } finally {
      this.port = null;
    }
  }

  private context(): McpContext {
    const expert = expertValues(prefs.value);
    return {
      model: app.model,
      appVersion: APP_VERSION,
      instructions: expert.aiInstructions,
      disabledTools: expert.mcpDisabledTools,
      openProposals: (pkg) => {
        if (exchange.incoming) return i18n.t.mcp.reviewOpen;
        const person = app.model?.individual([...pkg.gedcom.matchAll(/^0 (@[^@]+@) INDI/gm)][0]?.[1]);
        return exchange.openPackage(pkg, i18n.t.aiDialog.title(person ? nameOf(person).full : ""), { modelName: this.client ?? "MCP" });
      },
      readPhoto: async (url) => {
        const bytes = await readMediaBytes(url);
        const img = bytes ? await imageFileForAi(new Blob([bytes as BlobPart]), 1600) : null;
        return img ? { data: img.data, mimeType: img.mediaType } : null;
      },
      log: (tool, detail) => {
        this.log = [{ time: new Date(), tool, detail }, ...this.log].slice(0, 50);
      },
    };
  }

  private async answer(id: number, body: string): Promise<void> {
    let out = "";
    try {
      const message = JSON.parse(body) as { method?: string; params?: { clientInfo?: { name?: string; title?: string } } };
      if (message.method === "initialize") this.client = message.params?.clientInfo?.title ?? message.params?.clientInfo?.name ?? null;
      const res = await handleMcpMessage(message, this.context());
      out = res ? JSON.stringify(res) : "";
    } catch {
      out = JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
    await desktop.mcpRespond(id, out);
  }
}

export const mcp = new McpServer();
