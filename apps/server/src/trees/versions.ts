/**
 * Versionsverlauf (Plan 1.4): Jeder gespeicherte Stand eines Baums landet in
 * `tree_versions` (auch der aktuelle). Ältere Stände werden ausgedünnt:
 * die letzten `VERSIONS_KEEP_LAST` (Standard 50) bleiben, dazu je Kalendertag
 * der letzte Stand für `VERSIONS_KEEP_DAYS` Tage (Standard 90).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { diffRecords, summarizeDiff } from "@stemmly/gedcom-core";
import { db } from "../db/index";
import { treeVersions, users } from "../db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Db = typeof db | Tx;

function envNumber(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

export const KEEP_LAST = envNumber("VERSIONS_KEEP_LAST", 50);
export const KEEP_DAYS = envNumber("VERSIONS_KEEP_DAYS", 90);

/** Änderungen gegenüber dem Vorgänger als Kurztext (null, falls nicht vergleichbar). */
export function summaryFor(oldText: string, newText: string): string | null {
  try {
    return summarizeDiff(diffRecords(oldText, newText));
  } catch {
    return null;
  }
}

/**
 * Welche Versionen behalten werden (rein, testbar): die neuesten `keepLast`
 * und je Kalendertag (UTC) der letzte Stand innerhalb von `keepDays` Tagen.
 */
export function versionsToKeep(
  rows: { version: number; createdAt: Date }[],
  now: Date,
  keepLast = KEEP_LAST,
  keepDays = KEEP_DAYS,
): Set<number> {
  const sorted = [...rows].sort((a, b) => b.version - a.version);
  const keep = new Set(sorted.slice(0, keepLast).map((r) => r.version));
  const cutoff = now.getTime() - keepDays * 24 * 3600 * 1000;
  const days = new Set<string>();
  for (const r of sorted) {
    if (r.createdAt.getTime() < cutoff) continue;
    const day = r.createdAt.toISOString().slice(0, 10);
    if (!days.has(day)) {
      days.add(day);
      keep.add(r.version);
    }
  }
  return keep;
}

export async function recordVersion(
  tx: Db,
  v: { treeId: string; version: number; gedcomText: string; createdBy: string | null; summary: string | null; createdAt?: Date },
): Promise<void> {
  await tx
    .insert(treeVersions)
    .values({
      treeId: v.treeId,
      version: v.version,
      gedcomText: v.gedcomText,
      size: Buffer.byteLength(v.gedcomText, "utf8"),
      summary: v.summary,
      createdBy: v.createdBy,
      ...(v.createdAt ? { createdAt: v.createdAt } : {}),
    })
    .onConflictDoNothing();
}

export async function hasVersion(tx: Db, treeId: string, version: number): Promise<boolean> {
  const [row] = await tx
    .select({ id: treeVersions.id })
    .from(treeVersions)
    .where(and(eq(treeVersions.treeId, treeId), eq(treeVersions.version, version)));
  return row !== undefined;
}

/** Dünnt den Verlauf eines Baums nach der Aufbewahrungsregel aus. */
export async function pruneVersions(tx: Db, treeId: string, now = new Date()): Promise<number> {
  const rows = await tx
    .select({ version: treeVersions.version, createdAt: treeVersions.createdAt })
    .from(treeVersions)
    .where(eq(treeVersions.treeId, treeId));
  const keep = versionsToKeep(rows, now);
  const drop = rows.map((r) => r.version).filter((v) => !keep.has(v));
  if (drop.length === 0) return 0;
  await tx.delete(treeVersions).where(and(eq(treeVersions.treeId, treeId), inArray(treeVersions.version, drop)));
  return drop.length;
}

export interface VersionInfo {
  version: number;
  size: number;
  summary: string | null;
  createdAt: Date;
  createdByEmail: string | null;
}

/** Verlauf eines Baums ohne GEDCOM-Text, neueste zuerst. */
export async function listVersions(treeId: string): Promise<VersionInfo[]> {
  return db
    .select({
      version: treeVersions.version,
      size: treeVersions.size,
      summary: treeVersions.summary,
      createdAt: treeVersions.createdAt,
      createdByEmail: users.email,
    })
    .from(treeVersions)
    .leftJoin(users, eq(treeVersions.createdBy, users.id))
    .where(eq(treeVersions.treeId, treeId))
    .orderBy(desc(treeVersions.version));
}

export async function getVersionText(treeId: string, version: number): Promise<string | undefined> {
  const [row] = await db
    .select({ gedcomText: treeVersions.gedcomText })
    .from(treeVersions)
    .where(and(eq(treeVersions.treeId, treeId), eq(treeVersions.version, version)));
  return row?.gedcomText;
}
