/**
 * Neueste veröffentlichte Version für die Download-Seite. Sie wird beim Bauen
 * der Seite ermittelt (nicht im Browser der Besucher): im Build für die
 * Veröffentlichung über die GitHub-API, sonst gar nicht — lokale Builds
 * brauchen kein Netz. Für Tests: `STEMMLY_RELEASE_FILE=<Antwort der API als Datei>`.
 */
import { readFileSync } from "node:fs";
// @ts-expect-error – gemeinsames JavaScript-Modul des Release-Werkzeugs, ohne Typen
import { kindOf } from "../../../../scripts/lib/release.mjs";
import { site, STRICT } from "../config/site";

export type InstallerKind = "nsis" | "dmg" | "appimage" | "deb" | "rpm";
export type Os = "windows" | "macos" | "linux";

export interface ReleaseAsset {
  kind: InstallerKind;
  os: Os;
  name: string;
  url: string;
  /** Größe in Bytes. */
  size: number;
}

export interface Release {
  version: string;
  /** Tag der Veröffentlichung (ISO). */
  date: string;
  /** Seite des Releases mit den Neuerungen. */
  url: string;
  assets: ReleaseAsset[];
  checksumsUrl: string | null;
}

/** Reihenfolge auf der Download-Seite. */
const ORDER: InstallerKind[] = ["nsis", "dmg", "appimage", "deb", "rpm"];

interface ApiAsset {
  name: string;
  browser_download_url: string;
  size: number;
}
interface ApiRelease {
  tag_name: string;
  html_url: string;
  published_at: string | null;
  draft: boolean;
  prerelease: boolean;
  assets: ApiAsset[];
}

/** Wandelt die Antwort der GitHub-API um; null, wenn das Release nicht für alle gedacht ist. */
export function parseRelease(data: ApiRelease): Release | null {
  if (data.draft || data.prerelease || !data.published_at) return null;
  const assets: ReleaseAsset[] = [];
  for (const a of data.assets) {
    const kind = kindOf(a.name)?.kind as string | undefined;
    // das macOS-Update-Paket (.app.tar.gz) ist nichts zum Herunterladen von Hand
    if (!kind || !ORDER.includes(kind as InstallerKind)) continue;
    const os: Os = kind === "nsis" ? "windows" : kind === "dmg" ? "macos" : "linux";
    assets.push({ kind: kind as InstallerKind, os, name: a.name, url: a.browser_download_url, size: a.size });
  }
  if (assets.length === 0) return null;
  assets.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  return {
    version: data.tag_name.replace(/^v/, ""),
    date: data.published_at,
    url: data.html_url,
    assets,
    checksumsUrl: data.assets.find((a) => a.name === "SHA256SUMS")?.browser_download_url ?? null,
  };
}

async function load(): Promise<Release | null> {
  const file = process.env.STEMMLY_RELEASE_FILE;
  if (file) return parseRelease(JSON.parse(readFileSync(file, "utf8")) as ApiRelease);
  if (!STRICT && process.env.STEMMLY_RELEASE_FETCH !== "1") return null;

  const repo = new URL(site.repo).pathname.replace(/^\/|\/$/g, "");
  const token = process.env.GITHUB_TOKEN;
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "stemmly-website-build",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  // 404: Es gibt noch kein veröffentlichtes Release.
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Neueste Version nicht abrufbar: GitHub antwortet mit ${res.status}`);
  return parseRelease((await res.json()) as ApiRelease);
}

let cached: Promise<Release | null> | undefined;
/** Neueste Version (einmal je Build ermittelt); null = noch keine veröffentlicht. */
export const latestRelease = (): Promise<Release | null> => (cached ??= load());
