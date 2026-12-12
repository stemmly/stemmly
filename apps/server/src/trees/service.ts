/**
 * Baum-Persistenz: CRUD auf der `trees`-Tabelle, rollenbasiert (Phase 6).
 * Zugriff regelt sich über `ownerId` (Rolle `owner`) und `tree_members`
 * (`editor`/`viewer`). Speichern nutzt optimistisches Sperren über `version`
 * (Last-Write-Wins vermeiden).
 */
import { and, eq } from "drizzle-orm";
import { db } from "../db/index";
import { trees, treeMembers, users, type Tree, type TreeRole } from "../db/schema";
import { hasVersion, pruneVersions, recordVersion, summaryFor } from "./versions";

/** Metadaten ohne den (großen) GEDCOM-Text. */
export type TreeMeta = Pick<Tree, "id" | "name" | "version" | "createdAt" | "updatedAt">;

/** Baum-Metadaten mit der Rolle des anfragenden Nutzers und dem Eigentümer. */
export interface TreeMetaWithRole extends TreeMeta {
  role: TreeRole;
  ownerEmail: string;
}

const META = {
  id: trees.id,
  name: trees.name,
  version: trees.version,
  createdAt: trees.createdAt,
  updatedAt: trees.updatedAt,
} as const;

const ROLE_RANK: Record<TreeRole, number> = { viewer: 1, editor: 2, owner: 3 };

/** Ob `role` mindestens `min` entspricht (owner ≥ editor ≥ viewer). */
export function roleAtLeast(role: TreeRole | null, min: TreeRole): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK[min];
}

/** Rolle des Nutzers an einem Baum oder `null` ohne Zugriff. */
export async function getRole(userId: string, treeId: string): Promise<TreeRole | null> {
  const [tree] = await db.select({ ownerId: trees.ownerId }).from(trees).where(eq(trees.id, treeId));
  if (!tree) return null;
  if (tree.ownerId === userId) return "owner";
  const [member] = await db
    .select({ role: treeMembers.role })
    .from(treeMembers)
    .where(and(eq(treeMembers.treeId, treeId), eq(treeMembers.userId, userId)));
  return (member?.role as TreeRole | undefined) ?? null;
}

export interface TreeAccess {
  role: TreeRole;
  /** Sieht lebende Personen ungefiltert (Eigentümer/Bearbeiter immer). */
  seeLiving: boolean;
}

/** Rolle plus Datenschutz-Freigabe; `null` ohne Zugriff. */
export async function getAccess(userId: string, treeId: string): Promise<TreeAccess | null> {
  const [tree] = await db.select({ ownerId: trees.ownerId }).from(trees).where(eq(trees.id, treeId));
  if (!tree) return null;
  if (tree.ownerId === userId) return { role: "owner", seeLiving: true };
  const [member] = await db
    .select({ role: treeMembers.role, seeLiving: treeMembers.seeLiving })
    .from(treeMembers)
    .where(and(eq(treeMembers.treeId, treeId), eq(treeMembers.userId, userId)));
  if (!member) return null;
  const role = member.role as TreeRole;
  return { role, seeLiving: role !== "viewer" || member.seeLiving };
}

/** Eigene und geteilte Bäume, je mit Rolle und Eigentümer-E-Mail, neueste zuerst. */
export async function listTrees(userId: string): Promise<TreeMetaWithRole[]> {
  const owned = await db
    .select({ ...META, ownerEmail: users.email })
    .from(trees)
    .innerJoin(users, eq(trees.ownerId, users.id))
    .where(eq(trees.ownerId, userId));

  const shared = await db
    .select({ ...META, role: treeMembers.role, ownerEmail: users.email })
    .from(treeMembers)
    .innerJoin(trees, eq(treeMembers.treeId, trees.id))
    .innerJoin(users, eq(trees.ownerId, users.id))
    .where(eq(treeMembers.userId, userId));

  const all: TreeMetaWithRole[] = [
    ...owned.map((t) => ({ ...t, role: "owner" as TreeRole })),
    ...shared.map((t) => ({ ...t, role: t.role as TreeRole })),
  ];
  return all.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export async function createTree(ownerId: string, name: string, gedcomText: string): Promise<TreeMeta> {
  return db.transaction(async (tx) => {
    const [tree] = await tx
      .insert(trees)
      .values({ ownerId, name, gedcomText, updatedBy: ownerId })
      .returning(META);
    await recordVersion(tx, {
      treeId: tree.id,
      version: tree.version,
      gedcomText,
      createdBy: ownerId,
      summary: "Hochgeladen",
      createdAt: tree.updatedAt,
    });
    return tree;
  });
}

/** Voller Baum inkl. GEDCOM-Text (ohne Zugriffsprüfung — Aufrufer prüft Rolle). */
export async function getTreeById(id: string): Promise<Tree | undefined> {
  const [tree] = await db.select().from(trees).where(eq(trees.id, id));
  return tree;
}

export async function getTreeMetaById(id: string): Promise<TreeMeta | undefined> {
  const [tree] = await db.select(META).from(trees).where(eq(trees.id, id));
  return tree;
}

export type UpdateResult =
  | { status: "ok"; tree: TreeMeta }
  | { status: "notfound" }
  | { status: "conflict"; current: TreeMeta };

/**
 * Speichert neuen GEDCOM-Text, wenn `expectedVersion` der aktuellen Version
 * entspricht; sonst Konflikt. Optional wird der Name aktualisiert. Die
 * Schreibberechtigung (owner/editor) prüft der Aufrufer.
 *
 * In derselben Transaktion landet der neue Stand im Versionsverlauf (Bäume
 * aus der Zeit vor dem Verlauf bekommen dabei ihren Ausgangsstand nachgetragen),
 * danach wird der Verlauf ausgedünnt.
 */
export async function updateTree(
  id: string,
  gedcomText: string,
  expectedVersion: number,
  opts: { name?: string; userId?: string; summary?: string } = {},
): Promise<UpdateResult> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ ...META, gedcomText: trees.gedcomText, ownerId: trees.ownerId, updatedBy: trees.updatedBy })
      .from(trees)
      .where(eq(trees.id, id))
      .for("update");
    if (!current) return { status: "notfound" } as const;
    const currentMeta: TreeMeta = {
      id: current.id,
      name: current.name,
      version: current.version,
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
    };
    if (current.version !== expectedVersion) return { status: "conflict", current: currentMeta } as const;

    if (!(await hasVersion(tx, id, current.version))) {
      await recordVersion(tx, {
        treeId: id,
        version: current.version,
        gedcomText: current.gedcomText,
        createdBy: current.updatedBy ?? current.ownerId,
        summary: null,
        createdAt: current.updatedAt,
      });
    }

    const now = new Date();
    const [tree] = await tx
      .update(trees)
      .set({
        gedcomText,
        version: expectedVersion + 1,
        updatedAt: now,
        updatedBy: opts.userId ?? null,
        ...(opts.name !== undefined ? { name: opts.name } : {}),
      })
      .where(and(eq(trees.id, id), eq(trees.version, expectedVersion)))
      .returning(META);
    // Sollte ein paralleler Schreibvorgang die Version zwischenzeitlich erhöht
    // haben, greift die version-Bedingung und `tree` ist leer → Konflikt.
    if (!tree) return { status: "conflict", current: currentMeta } as const;

    await recordVersion(tx, {
      treeId: id,
      version: tree.version,
      gedcomText,
      createdBy: opts.userId ?? null,
      summary: opts.summary ?? summaryFor(current.gedcomText, gedcomText),
      createdAt: now,
    });
    await pruneVersions(tx, id, now);
    return { status: "ok", tree } as const;
  });
}

export async function deleteTree(id: string): Promise<boolean> {
  const deleted = await db
    .delete(trees)
    .where(eq(trees.id, id))
    .returning({ id: trees.id });
  return deleted.length > 0;
}
