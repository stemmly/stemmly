/**
 * Plattform-Schicht: alles, was sich zwischen Web-App (Browser + Node-Backend)
 * und Desktop-App (Tauri) unterscheidet. Die Svelte-Komponenten nutzen nur
 * diese Funktionen statt `confirm`/`alert`/Downloads direkt.
 */
import { IS_DESKTOP } from "./env";
import { desktop } from "./desktop";

export { IS_DEMO, IS_DESKTOP } from "./env";

/** Ja/Nein-Rückfrage (Web: `confirm`, Desktop: nativer Dialog). */
export async function ask(text: string): Promise<boolean> {
  return IS_DESKTOP ? desktop.ask(text) : confirm(text);
}

/** Hinweis anzeigen (Web: `alert`, Desktop: nativer Dialog). */
export async function message(text: string): Promise<void> {
  if (IS_DESKTOP) await desktop.message(text);
  else alert(text);
}

/** Textdatei ausgeben (Web: Download, Desktop: Speichern-Dialog); false = abgebrochen. */
export async function saveTextFile(name: string, text: string, mime = "text/plain"): Promise<boolean> {
  if (IS_DESKTOP) return desktop.saveTextFile(name, text);
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

/** Binärdatei ausgeben, z. B. PDF (Web: Download, Desktop: Speichern-Dialog); false = abgebrochen. */
export async function saveBinaryFile(name: string, bytes: Uint8Array, mime: string, filterName: string): Promise<boolean> {
  if (IS_DESKTOP) return desktop.saveBinaryFile(name, bytes, filterName);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
