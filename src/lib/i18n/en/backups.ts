import type { backupsTexts as German } from "../de/backups";
import { n } from "../plural";

export const backupsTexts: typeof German = {
  backupsDialog: {
    open: "Backups…",
    title: (file: string) => `Backups of ${file}`,
    intro:
      "Before changes, Stemmly keeps copies of your file in the “Stemmly-Backups” folder next to it: once a day before the first change, " +
      "before risky actions and when another program has changed the file. Older copies are thinned out " +
      "(the last 7 days, then one per week and one per month, about a year back); protected copies are always kept.",
    off: "Automatic backups are turned off. Copies are only made when you overwrite changes made by another program.",
    turnOn: "Turn on",
    none: "No backups yet",
    noneText: "The first copy is made the next time you save the file.",
    colSaved: "Saved",
    colSize: "Size",
    keep: "protected",
    keepTitle: "Protected copy: never deleted automatically (made before restoring or by the guard against data loss).",
    choose: "Choose a backup on the left to compare it with the current state.",
    persons: (count: number) => n(count, "person", "people"),
    since: "Changed since then (up to the state in the app):",
    reading: "Reading…",
    openCopy: "Open as copy",
    openCopyTitle: "Opens this state without changing the file; “Save” then creates a new file.",
    restore: "Restore",
    restoreTitle: "Replaces the file with this state; the current state is backed up as a protected copy first.",
    showFolder: "Show folder",
    deleteAll: "Delete all…",
    restoreAsk: (when: string, dirty: boolean) =>
      `Restore the state of ${when}?\n\nThe current state of the file is backed up as a protected copy first.` +
      (dirty ? "\n\nUnsaved changes in the app will be lost." : ""),
    restored: (when: string) => `State of ${when} restored. The previous state is kept as a protected copy among the backups.`,
    copyOpened: (when: string) =>
      `Copy of ${when} opened – the file itself is unchanged. “Save” creates a new file.`,
    deleteAsk: (count: number) =>
      `Delete ${count === 1 ? "the backup" : `all ${count} backups`} of this file, including protected ones?\n\nThis cannot be undone.`,
    deleted: (count: number) => `${n(count, "backup", "backups")} deleted.`,
    privacy:
      "The copies contain everything, including details of living people. If you delete details at someone’s request, delete the backups too. " +
      "If the family tree is in a cloud folder, the copies are uploaded as well.",
    notLocal: "Backups only exist for files you opened in the desktop app.",
  },
  backupSettings: {
    title: "Backups",
    auto: "Automatically make backup copies before changes",
    hint:
      "Copies in the “Stemmly-Backups” folder next to the file – against slips, bugs in Stemmly and changes made by AI programs. " +
      "They are on the same drive and do not replace a backup on another drive.",
    offAsk:
      "Really turn off automatic backups?\n\n" +
      "You will then no longer be able to go back to an earlier state after a slip, a bug in Stemmly or a change made by an AI program. " +
      "Stemmly will only make a copy when you overwrite changes made by another program.\n\n" +
      "Existing copies are kept.",
    manage: "Manage backups…",
  },
  backupMessages: {
    shrinkNouns: {
      INDI: "People",
      FAM: "Families",
      SOUR: "Sources",
      NOTE: "Notes",
      OBJE: "Media objects",
      REPO: "Repositories",
    },
    shrinkLine: (noun: string, before: number, after: number) => `– ${noun}: ${before} → ${after}`,
    shrinkAsk: (lines: string, backup: boolean) =>
      `Compared with the last saved state, many entries are missing:\n\n${lines}\n\nIs this intended? Then save.` +
      (backup
        ? "\n\nStemmly makes a protected backup of the previous state first."
        : "\n\nAutomatic backups are turned off – no copy of the previous state will be made."),
    backupFailedAsk: (cause: string) =>
      `The backup copy could not be made: ${cause}.\n\nSave without a backup anyway?`,
  },
};
