// Kennzahlen: Downloads je Paketart, Issues von außen, Tabellenzeile.
import { describe, expect, it } from "vitest";
import { COLUMNS, downloadTotals, issueTotals, tableHeader, tableRow } from "./stats.mjs";

const asset = (name, download_count) => ({ name, download_count });

const RELEASES = [
  {
    tag_name: "v1.0.0",
    prerelease: false,
    draft: false,
    published_at: "2026-12-17T11:02:47Z",
    assets: [
      asset("latest.json", 30),
      asset("SHA256SUMS", 2),
      asset("Stemmly_1.0.0_x64-setup.exe", 10),
      asset("Stemmly_1.0.0_x64-setup.exe.sig", 4),
      asset("Stemmly_1.0.0_universal.dmg", 5),
      asset("Stemmly_1.0.0_universal.app.tar.gz", 3),
      asset("Stemmly_1.0.0_amd64.AppImage", 4),
      asset("Stemmly_1.0.0_amd64.deb", 2),
      asset("Stemmly-1.0.0-1.x86_64.rpm", 1),
    ],
  },
  {
    tag_name: "v1.0.0-beta.3",
    prerelease: true,
    draft: false,
    published_at: "2026-12-17T05:34:49Z",
    assets: [asset("latest.json", 7), asset("Stemmly_1.0.0-beta.3_x64-setup.exe", 3), asset("Stemmly_1.0.0-beta.3_universal.dmg", 1)],
  },
  {
    tag_name: "v1.1.0",
    prerelease: false,
    draft: true,
    published_at: null,
    assets: [asset("Stemmly_1.1.0_x64-setup.exe", 99)],
  },
];

describe("downloadTotals", () => {
  const totals = downloadTotals(RELEASES);

  it("zählt nur Pakete, die Menschen installieren", () => {
    // 1.0.0: 10 + 5 + 4 + 2 + 1 = 22; beta.3: 3 + 1 = 4; Entwurf zählt nicht
    expect(totals.installers).toBe(26);
  });

  it("trennt nach System", () => {
    expect(totals.windows).toBe(13);
    expect(totals.macos).toBe(6);
    expect(totals.linux).toBe(7);
    expect(totals.windows + totals.macos + totals.linux).toBe(totals.installers);
  });

  it("weist die neueste Version aus, Vorabversionen und Entwürfe nicht", () => {
    expect(totals.latestVersion).toBe("1.0.0");
    expect(totals.latest).toBe(22);
  });

  it("zählt die Update-Abfragen getrennt", () => {
    expect(totals.updateChecks).toBe(37);
  });

  it("kommt mit einer leeren Liste zurecht", () => {
    expect(downloadTotals([])).toEqual({ installers: 0, latest: 0, latestVersion: null, windows: 0, macos: 0, linux: 0, updateChecks: 0 });
  });
});

describe("issueTotals", () => {
  it("zählt Issues ohne Pull Requests und die von außen getrennt", () => {
    const items = [
      { author_association: "MEMBER" },
      { author_association: "OWNER" },
      { author_association: "NONE" },
      { author_association: "CONTRIBUTOR" },
      { author_association: "NONE", pull_request: {} },
    ];
    expect(issueTotals(items)).toEqual({ issues: 4, issuesOutside: 2 });
  });
});

describe("Tabelle", () => {
  it("hat im Kopf so viele Spalten wie in jeder Zeile", () => {
    const [head, rule] = tableHeader().split("\n");
    const row = tableRow({ date: "2026-12-17", stars: 1, note: "Start | Show HN\nzweite Zeile" });
    const columns = (line) => line.split("|").length - 2;
    expect(columns(head)).toBe(COLUMNS.length);
    expect(columns(rule)).toBe(COLUMNS.length);
    expect(columns(row)).toBe(COLUMNS.length);
    expect(row).toContain("Start / Show HN zweite Zeile");
  });

  it("zeigt nicht abgefragte Werte als Gedankenstrich, eine Null als Null", () => {
    const row = tableRow({ date: "2026-12-17", stars: 0, discussions: null });
    expect(row.startsWith("| 2026-12-17 | 0 | – |")).toBe(true);
  });
});
