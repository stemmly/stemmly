/**
 * Ersatz für `desktop.ts` im Web-Build (siehe vite.config.ts): hält Tauri aus
 * dem Web-Bundle heraus. Wird nie aufgerufen, weil alle Aufrufer `IS_DESKTOP`
 * prüfen; falls doch, gibt es einen klaren Fehler.
 */
import type { desktop as DesktopApi } from "./desktop";

export { errorCause, errorText, isCmdError, isNotFound, type CmdError, type LocalFile } from "./types";
export { archiveNow, backupDate, type ArchiveRequest, type BackupEntry, type SaveResult } from "./types";

export const desktop = new Proxy({} as typeof DesktopApi, {
  get(_target, prop) {
    throw new Error(`desktop.${String(prop)} ist nur in der Desktop-App verfügbar.`);
  },
});
