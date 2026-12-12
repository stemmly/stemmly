/**
 * Datenbankschema (Drizzle, PostgreSQL). Usermanagement (`users` + `sessions`,
 * Phase 2), Bäume als Dokument (`trees`, Phase 3), Medien (`media`, Phase 5)
 * und Freigabe mit Rollen (`tree_members`, Phase 6). Siehe PLAN.md.
 */
import { pgTable, uuid, text, timestamp, integer, index, uniqueIndex, jsonb, boolean } from "drizzle-orm/pg-core";

/** Rollen eines Nutzers an einem Baum (siehe `tree_members`). */
export const TREE_ROLES = ["owner", "editor", "viewer"] as const;
export type TreeRole = (typeof TREE_ROLES)[number];

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    // Hoch-entropisches Token (zugleich Wert des Session-Cookies).
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/**
 * Bäume als Dokument: der GEDCOM-Text wird als Ganzes gehalten (Quelle der
 * Wahrheit, verlustfreier Round-Trip). `version` ermöglicht optimistisches
 * Sperren beim Speichern. `ownerId` ist der Eigentümer (Rolle `owner`,
 * implizit); zusätzliche Freigaben (`editor`/`viewer`) stehen in `tree_members`.
 */
export const trees = pgTable(
  "trees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    gedcomText: text("gedcom_text").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /** Wer zuletzt gespeichert hat (null = unbekannt / Nutzer gelöscht). */
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [index("trees_owner_idx").on(t.ownerId)],
);

/**
 * Versionsverlauf: jeder gespeicherte Stand eines Baums (auch der aktuelle).
 * `summary` beschreibt die Änderungen gegenüber dem vorherigen Stand. Alte
 * Stände werden nach einer Aufbewahrungsregel ausgedünnt (siehe
 * `trees/versions.ts`); beim Löschen des Baums verschwinden alle (Cascade).
 */
export const treeVersions = pgTable(
  "tree_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    treeId: uuid("tree_id")
      .notNull()
      .references(() => trees.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    gedcomText: text("gedcom_text").notNull(),
    size: integer("size").notNull(),
    summary: text("summary"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tree_versions_tree_version_idx").on(t.treeId, t.version)],
);

/**
 * Baum-Einstellungen (JSON, Schema in `@stemmly/gedcom-core/settings`):
 * „geprüft“-Markierungen, Prüfgrenzen u. a. — Daten, die nicht ins GEDCOM gehören.
 */
export const treeSettings = pgTable("tree_settings", {
  treeId: uuid("tree_id")
    .primaryKey()
    .references(() => trees.id, { onDelete: "cascade" }),
  data: jsonb("data").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
});

/**
 * Medien eines Baums. `relPath` ist der relative Pfad, wie er im GEDCOM als
 * FILE-Wert steht (z. B. `medien/foto.jpg`) — pro Baum eindeutig und Bindeglied
 * zwischen Dokument und gespeicherter Datei. `storageKey` ist der interne
 * Schlüssel im Dateispeicher (entkoppelt von `relPath`, später S3-fähig).
 */
export const media = pgTable(
  "media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    treeId: uuid("tree_id")
      .notNull()
      .references(() => trees.id, { onDelete: "cascade" }),
    relPath: text("rel_path").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    storageKey: text("storage_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("media_tree_relpath_idx").on(t.treeId, t.relPath)],
);

/**
 * Freigabe mit Rollen: verknüpft Nutzer mit Bäumen, an denen sie nicht
 * Eigentümer sind. `role` ist `editor` (lesen + speichern) oder `viewer`
 * (nur lesen); der Eigentümer ergibt sich aus `trees.ownerId` und steht nicht
 * hier. Pro (Baum, Nutzer) höchstens ein Eintrag.
 */
export const treeMembers = pgTable(
  "tree_members",
  {
    treeId: uuid("tree_id")
      .notNull()
      .references(() => trees.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    /** Leser darf lebende Personen sehen (sonst Datenschutz-Sicht, Plan 2.3). */
    seeLiving: boolean("see_living").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tree_members_tree_user_idx").on(t.treeId, t.userId),
    index("tree_members_user_idx").on(t.userId),
  ],
);

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Tree = typeof trees.$inferSelect;
export type Media = typeof media.$inferSelect;
export type TreeMember = typeof treeMembers.$inferSelect;
export type TreeVersion = typeof treeVersions.$inferSelect;
export type TreeSettingsRow = typeof treeSettings.$inferSelect;
