/**
 * Schlanker Client für das Node-Backend. Cookies (Session) werden über
 * `credentials: "include"` mitgesendet; im Dev-Modus leitet der Vite-Proxy
 * `/api` an den Server (Port 3001) weiter.
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: any,
  ) {
    super(body?.error ?? `HTTP ${status}`);
    this.name = "ApiError";
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export interface PublicUser {
  id: string;
  email: string;
}

export type TreeRole = "owner" | "editor" | "viewer";

/** Metadaten, wie sie Anlegen/Speichern zurückgeben (ohne Rolle). */
export interface TreeMetaBase {
  id: string;
  name: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** Listeneintrag: Metadaten plus Rolle des Nutzers und Eigentümer-E-Mail. */
export interface TreeMeta extends TreeMetaBase {
  role: TreeRole;
  ownerEmail: string;
}

export interface TreeFull extends TreeMetaBase {
  role: TreeRole;
  gedcomText: string;
  /** Gesetzt, wenn der Server lebende Personen für diesen Leser bereinigt hat (Plan 2.3). */
  privacy?: { filtered: boolean; living: number };
}

export interface Member {
  userId: string;
  email: string;
  role: TreeRole;
  isOwner: boolean;
  /** Leser sieht lebende Personen ungefiltert. */
  seeLiving: boolean;
}

export interface GedcomInfo {
  problems: string[];
  personCount: number;
  familyCount: number;
}

export interface TreeVersionInfo {
  version: number;
  size: number;
  /** Änderungen gegenüber dem Vorgänger, z. B. „2 Personen geändert“. */
  summary: string | null;
  createdAt: string;
  createdByEmail: string | null;
}

export interface TreeSettingsResponse {
  /** Roh-JSON; Normalisierung über `normalizeTreeSettings` aus gedcom-core. */
  data: unknown;
  updatedAt: string | null;
}

export interface UploadedMedia {
  /** Relativer Pfad (GEDCOM-FILE-Wert), z. B. `medien/foto.jpg`. */
  relPath: string;
  mime: string;
  size: number;
}

export const api = {
  register: (email: string, password: string) =>
    request<{ user: PublicUser }>("POST", "/api/auth/register", { email, password }),
  login: (email: string, password: string) =>
    request<{ user: PublicUser }>("POST", "/api/auth/login", { email, password }),
  logout: () => request<{ ok: true }>("POST", "/api/auth/logout"),
  me: () => request<{ user: PublicUser }>("GET", "/api/auth/me"),

  listTrees: () => request<{ trees: TreeMeta[] }>("GET", "/api/trees"),
  createTree: (name: string, gedcomText: string) =>
    request<{ tree: TreeMetaBase; info: GedcomInfo }>("POST", "/api/trees", { name, gedcomText }),
  getTree: (id: string) => request<{ tree: TreeFull }>("GET", `/api/trees/${id}`),
  putTree: (id: string, payload: { gedcomText: string; version: number; name?: string; force?: boolean }) =>
    request<{ tree: TreeMetaBase; info: GedcomInfo }>("PUT", `/api/trees/${id}`, payload),
  deleteTree: (id: string) => request<null>("DELETE", `/api/trees/${id}`),

  // --- Versionsverlauf (Plan 1.4) ---
  listVersions: (treeId: string) =>
    request<{ versions: TreeVersionInfo[] }>("GET", `/api/trees/${treeId}/versions`),
  getVersion: (treeId: string, version: number) =>
    request<{ version: number; gedcomText: string }>("GET", `/api/trees/${treeId}/versions/${version}`),
  restoreVersion: (treeId: string, version: number, currentVersion: number) =>
    request<{ tree: TreeMetaBase }>("POST", `/api/trees/${treeId}/versions/${version}/restore`, {
      version: currentVersion,
    }),

  // --- Baum-Einstellungen (Plan 0.2) ---
  getTreeSettings: (treeId: string) =>
    request<{ settings: TreeSettingsResponse }>("GET", `/api/trees/${treeId}/settings`),
  patchTreeSettings: (treeId: string, patch: object) =>
    request<{ settings: TreeSettingsResponse }>("PATCH", `/api/trees/${treeId}/settings`, patch),

  // --- Freigabe mit Rollen (Phase 6) ---
  listMembers: (treeId: string) =>
    request<{ members: Member[] }>("GET", `/api/trees/${treeId}/members`),
  addMember: (treeId: string, email: string, role: Exclude<TreeRole, "owner">, seeLiving = false) =>
    request<{ member: Member }>("POST", `/api/trees/${treeId}/members`, { email, role, seeLiving }),
  updateMember: (
    treeId: string,
    userId: string,
    changes: { role?: Exclude<TreeRole, "owner">; seeLiving?: boolean },
  ) => request<{ ok: true }>("PATCH", `/api/trees/${treeId}/members/${userId}`, changes),
  removeMember: (treeId: string, userId: string) =>
    request<null>("DELETE", `/api/trees/${treeId}/members/${userId}`),

  /** Lädt ein Bild als Rohbytes hoch; der Server vergibt einen relativen Pfad. */
  uploadMedia: async (treeId: string, file: File): Promise<UploadedMedia> => {
    const res = await fetch(
      `/api/trees/${treeId}/media?name=${encodeURIComponent(file.name)}`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      },
    );
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new ApiError(res.status, data);
    return (data as { media: UploadedMedia }).media;
  },

  /** Autorisierte Bild-URL (relativer Medienpfad gegen den Baum). */
  mediaUrl: (treeId: string, relPath: string): string => {
    const parts = relPath.split(/[\\/]/).filter((p) => p && p !== ".");
    return `/api/trees/${treeId}/media/${parts.map(encodeURIComponent).join("/")}`;
  },
};
