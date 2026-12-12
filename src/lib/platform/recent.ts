import { storageKey } from "../storage";
/** „Zuletzt geöffnet"-Liste der Desktop-App (im WebView-localStorage). */

const KEY = storageKey("recentFiles");
const MAX = 10;

export interface RecentFile {
  path: string;
  name: string;
  openedAt: string;
}

export function recentFiles(): RecentFile[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function addRecent(path: string, name: string): void {
  const list = recentFiles().filter((r) => r.path !== path);
  list.unshift({ path, name, openedAt: new Date().toISOString() });
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
}

export function removeRecent(path: string): void {
  localStorage.setItem(KEY, JSON.stringify(recentFiles().filter((r) => r.path !== path)));
}
