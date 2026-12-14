import { IS_DEMO } from "./platform/env";

/** Die Teile von `Storage`, die die App braucht. */
export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const memory = new Map<string, string>();
const memoryStore: KeyValueStore = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => void memory.set(key, String(value)),
  removeItem: (key) => void memory.delete(key),
};

/**
 * Ablage für Einstellungen (Sprache, Darstellung, Einstellungen eines Baums).
 * Im Browser und in der Desktop-App ist das `localStorage`. Die Online-Demo
 * speichert nichts dauerhaft auf dem Gerät – das sagt die
 * Datenschutzerklärung der Homepage zu –, dort gilt alles nur, bis das
 * Fenster geschlossen oder neu geladen wird. Ohne `localStorage` (Tests,
 * gesperrter Speicher) ebenso.
 */
export function store(): KeyValueStore {
  return IS_DEMO || typeof localStorage === "undefined" ? memoryStore : localStorage;
}

/**
 * Schlüssel für `localStorage` mit dem Präfix `stemmly.`. Werte, die noch
 * unter dem früheren Präfix `stammbaum.` liegen, werden beim ersten Zugriff
 * übernommen (der alte Eintrag bleibt unverändert stehen).
 */
export function storageKey(name: string): string {
  const key = `stemmly.${name}`;
  try {
    const s = store();
    if (s.getItem(key) === null) {
      const legacy = s.getItem(`stammbaum.${name}`);
      if (legacy !== null) s.setItem(key, legacy);
    }
  } catch {
    // Speicher nicht verfügbar (z. B. privater Modus) — dann eben ohne Übernahme.
  }
  return key;
}
