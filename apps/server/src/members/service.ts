/**
 * Mitglieder/Rollen eines Baums (Phase 6). Verwaltet die `tree_members`-Tabelle
 * (zusätzliche `editor`/`viewer`-Freigaben); der Eigentümer steht in
 * `trees.ownerId` und wird hier nur mit aufgelistet. Zugriffsprüfung
 * (nur der Eigentümer darf verwalten) liegt beim Aufrufer (Routen).
 */
import { and, eq } from "drizzle-orm";
import { db } from "../db/index";
import { trees, treeMembers, users, type TreeRole } from "../db/schema";
import { findUserByEmail } from "../auth/service";

export interface MemberInfo {
  userId: string;
  email: string;
  role: TreeRole;
  /** true für den Eigentümer (Eintrag stammt aus `trees.ownerId`, nicht aus `tree_members`). */
  isOwner: boolean;
  /** Sieht lebende Personen ungefiltert (nur für Leser relevant). */
  seeLiving: boolean;
}

/** Eigentümer + freigegebene Mitglieder eines Baums, Eigentümer zuerst. */
export async function listMembers(treeId: string): Promise<MemberInfo[]> {
  const [owner] = await db
    .select({ userId: users.id, email: users.email })
    .from(trees)
    .innerJoin(users, eq(trees.ownerId, users.id))
    .where(eq(trees.id, treeId));

  const members = await db
    .select({ userId: users.id, email: users.email, role: treeMembers.role, seeLiving: treeMembers.seeLiving })
    .from(treeMembers)
    .innerJoin(users, eq(treeMembers.userId, users.id))
    .where(eq(treeMembers.treeId, treeId));

  const result: MemberInfo[] = [];
  if (owner) result.push({ ...owner, role: "owner", isOwner: true, seeLiving: true });
  for (const m of members) {
    result.push({ userId: m.userId, email: m.email, role: m.role as TreeRole, isOwner: false, seeLiving: m.seeLiving });
  }
  return result;
}

export type AddMemberResult =
  | { status: "ok"; member: MemberInfo }
  | { status: "nouser" }
  | { status: "isowner" };

/**
 * Lädt einen registrierten Nutzer per E-Mail als `editor`/`viewer` ein
 * (idempotent: bestehende Mitgliedschaft wird auf die neue Rolle gesetzt).
 */
export async function addMember(
  treeId: string,
  email: string,
  role: Exclude<TreeRole, "owner">,
  seeLiving = false,
): Promise<AddMemberResult> {
  const user = await findUserByEmail(email.toLowerCase());
  if (!user) return { status: "nouser" };

  const [tree] = await db.select({ ownerId: trees.ownerId }).from(trees).where(eq(trees.id, treeId));
  if (tree && tree.ownerId === user.id) return { status: "isowner" };

  await db
    .insert(treeMembers)
    .values({ treeId, userId: user.id, role, seeLiving })
    .onConflictDoUpdate({
      target: [treeMembers.treeId, treeMembers.userId],
      set: { role, seeLiving },
    });

  return { status: "ok", member: { userId: user.id, email: user.email, role, isOwner: false, seeLiving } };
}

/** Ändert Rolle und/oder Datenschutz-Freigabe eines Mitglieds; `false`, wenn es keins ist. */
export async function updateMember(
  treeId: string,
  userId: string,
  changes: { role?: Exclude<TreeRole, "owner">; seeLiving?: boolean },
): Promise<boolean> {
  const updated = await db
    .update(treeMembers)
    .set(changes)
    .where(and(eq(treeMembers.treeId, treeId), eq(treeMembers.userId, userId)))
    .returning({ userId: treeMembers.userId });
  return updated.length > 0;
}

/** Entfernt eine Freigabe; `false`, wenn keine bestand. */
export async function removeMember(treeId: string, userId: string): Promise<boolean> {
  const removed = await db
    .delete(treeMembers)
    .where(and(eq(treeMembers.treeId, treeId), eq(treeMembers.userId, userId)))
    .returning({ userId: treeMembers.userId });
  return removed.length > 0;
}
