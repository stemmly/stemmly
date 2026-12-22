/**
 * Übergreifende Aktionen (Speichern, Datei schließen, Abmelden …), die
 * Kopfzeile, Tastaturkürzel und Befehlspalette gemeinsam nutzen.
 */
import { app } from "./state.svelte";
import { auth } from "./auth.svelte";
import { i18n } from "./i18n.svelte";
import { prefs } from "./prefs.svelte";
import { ask, message, IS_DESKTOP } from "./platform";
import { rescueRemoteMedia } from "./local-file";
import { offerMovedMedia } from "./media-order.svelte";

export async function save(): Promise<void> {
  const error = await app.save();
  if (error) await message(error);
}

/** Schließt den offenen Baum (mit Rückfrage bei ungespeicherten Änderungen). */
export async function closeTree(): Promise<boolean> {
  const question = IS_DESKTOP ? i18n.t.app.closeUnsavedDesktop : i18n.t.app.closeUnsavedWeb;
  if (app.dirty && !(await ask(question))) return false;
  app.closeTree();
  return true;
}

export async function reloadFile(): Promise<void> {
  if (app.dirty && !(await ask(i18n.t.app.reloadUnsaved))) return;
  const error = await app.reloadLocal();
  if (error) await message(error);
  else await offerMovedMedia();
}

export async function logout(): Promise<void> {
  if (app.dirty && !(await ask(i18n.t.app.logoutUnsaved))) return;
  app.closeTree();
  await auth.logout();
}

/** Fortschritt von „Fotos sichern“ (null = läuft nicht). */
export const rescue = $state<{ progress: string | null }>({ progress: null });

/** Lädt entfernte Fotos in den Ordner `medien/` neben der Datei. */
export async function rescuePhotos(count: number): Promise<void> {
  if (rescue.progress !== null) return;
  if (!(await ask(i18n.t.app.rescueAsk(count)))) return;
  rescue.progress = "0 %";
  try {
    const { ok, failed } = await rescueRemoteMedia((done, total) => {
      rescue.progress = `${Math.round((done / total) * 100)} %`;
    });
    let text = i18n.t.app.rescueDone(ok);
    if (ok > 0) text += i18n.t.app.rescueSaveHint;
    if (failed.length > 0) text += i18n.t.app.rescueFailed(failed.length, failed.slice(0, 8).join("\n"));
    await message(text);
  } finally {
    rescue.progress = null;
  }
}

/** Wechselt zwischen heller und dunkler Darstellung. */
export function toggleTheme(): void {
  prefs.set("theme", prefs.dark ? "light" : "dark");
}

/** Schaltet auf die jeweils andere Sprache um. */
export function toggleLanguage(): void {
  i18n.set(i18n.locale === "de" ? "en" : "de");
}
