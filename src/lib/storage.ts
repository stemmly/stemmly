/**
 * Schlüssel für `localStorage` mit dem Präfix `stemmly.`. Werte, die noch
 * unter dem früheren Präfix `stammbaum.` liegen, werden beim ersten Zugriff
 * übernommen (der alte Eintrag bleibt unverändert stehen).
 */
export function storageKey(name: string): string {
  const key = `stemmly.${name}`;
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem(key) === null) {
      const legacy = localStorage.getItem(`stammbaum.${name}`);
      if (legacy !== null) localStorage.setItem(key, legacy);
    }
  } catch {
    // Speicher nicht verfügbar (z. B. privater Modus) — dann eben ohne Übernahme.
  }
  return key;
}
