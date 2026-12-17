/** Internetadressen von Stemmly und das Öffnen im Browser des Systems. */
import { IS_DESKTOP } from "./platform";
import { desktop } from "./platform/desktop";
import { i18n } from "./i18n.svelte";
import type { SearchTarget } from "@stemmly/gedcom-core";

/** Homepage: Deutsch unter `/`, Englisch unter `/en/` (apps/website). */
const WEBSITE = "https://stemmly.app/";
/** Adresse einer Seite der Homepage in der Sprache der Oberfläche ("" = Startseite). */
export const websiteUrl = (page = ""): string => `${WEBSITE}${i18n.locale === "de" ? "" : "en/"}${page ? `${page}/` : ""}`;
/** Seite „Unterstützen“ der Homepage. */
export const supportUrl = (): string => websiteUrl("support");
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
/**
 * Öffnet eine Suche. Eigene Suchziele gehen in der Desktop-App über den
 * Rust-Teil, der einen neuen Rechner erst nach Bestätigung öffnet; die
 * eingebauten Ziele sind fest freigegeben.
 */
export async function openSearchTarget(target: SearchTarget, url: string): Promise<boolean> {
  if (!target.custom || !IS_DESKTOP) return openExternal(url);
  try {
    await desktop.openCustomUrl(url, i18n.t.advanced.openHostConfirm);
    return true;
  } catch {
    return false;
  }
}

export async function openExternal(url: string): Promise<boolean> {
  try {
    if (IS_DESKTOP) await desktop.openUrl(url);
    else window.open(url, "_blank", "noopener");
    return true;
  } catch {
    return false;
  }
}
