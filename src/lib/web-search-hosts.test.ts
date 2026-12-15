/**
 * Die Desktop-App öffnet nur freigegebene Adressen (`opener:allow-open-url`).
 * Jedes Suchziel aus „Im Internet suchen“ muss dort eingetragen sein.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEARCH_TARGETS } from "@stemmly/gedcom-core";

const capabilities = JSON.parse(
  readFileSync(new URL("../../apps/desktop/src-tauri/capabilities/default.json", import.meta.url), "utf8"),
) as { permissions: (string | { identifier: string; allow?: { url: string }[] })[] };

describe("Freigaben der Desktop-App für Suchlinks", () => {
  it("jeder Suchziel-Rechner ist freigegeben", () => {
    const opener = capabilities.permissions.find((p) => typeof p === "object" && p.identifier === "opener:allow-open-url");
    const allowed = new Set((typeof opener === "object" ? opener.allow ?? [] : []).map((a) => a.url));
    for (const t of SEARCH_TARGETS) expect(allowed, t.id).toContain(`https://${t.host}/*`);
  });
});
