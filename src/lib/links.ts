/** Internetadressen von Stemmly und das Öffnen im Browser des Systems. */
import { IS_DESKTOP } from "./platform";
import { desktop } from "./platform/desktop";

export const WEBSITE_URL = "https://stemmly.app/";
export const SUPPORT_URL = "https://stemmly.app/support";
export const REPO_URL = "https://github.com/stemmly/stemmly";
/** Offizielle Anleitungen zum Herunterladen des Stammbaums (Umzugshilfe). */
export const MYHERITAGE_EXPORT_HELP_URL =
  "https://www.myheritage.com/help/en/articles/12851866-how-do-i-download-export-a-gedcom-file-of-my-family-tree-from-my-family-site";
export const ANCESTRY_EXPORT_HELP_URL = "https://help-redir.ancestry.com/hc/en-ca/articles/53933352542867-Uploading-and-Downloading-Trees";
/** Seite eines Releases mit Neuerungen und Installationspaketen. */
export const releaseUrl = (version: string): string => `${REPO_URL}/releases/tag/v${version}`;
export const LICENSES_URL = "https://github.com/stemmly/stemmly/blob/main/THIRD-PARTY-LICENSES.md";

/** Programmversion (aus `apps/desktop/src-tauri/tauri.conf.json`, siehe vite.config.ts und `npm run version:check`). */
export const APP_VERSION: string = __APP_VERSION__;

/** Öffnet eine Adresse außerhalb der App. Liefert false, wenn das nicht möglich war. */
export async function openExternal(url: string): Promise<boolean> {
  try {
    if (IS_DESKTOP) await desktop.openUrl(url);
    else window.open(url, "_blank", "noopener");
    return true;
  } catch {
    return false;
  }
}
