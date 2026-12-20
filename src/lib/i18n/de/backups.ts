/** Sicherungsarchiv (PLAN-ERWEITERUNGEN 18): Dialog, Einstellung und Rückfragen beim Speichern. */
import { n } from "../plural";

export const backupsTexts = {
  backupsDialog: {
    open: "Sicherungen…",
    title: (file: string) => `Sicherungen von ${file}`,
    intro:
      "Vor Änderungen legt Stemmly Kopien deiner Datei im Ordner „Stemmly-Backups“ daneben an: einmal am Tag vor der ersten Änderung, " +
      "vor riskanten Aktionen und wenn ein anderes Programm die Datei geändert hat. Ältere Kopien werden ausgedünnt " +
      "(die letzten 7 Tage, dann je eine pro Woche und pro Monat, etwa ein Jahr zurück); geschützte bleiben immer.",
    off: "Automatische Sicherungen sind ausgeschaltet. Es entstehen nur noch Kopien, wenn du Änderungen eines anderen Programms überschreibst.",
    turnOn: "Einschalten",
    none: "Noch keine Sicherungen",
    noneText: "Die erste Kopie entsteht, wenn du die Datei das nächste Mal speicherst.",
    colSaved: "Gesichert",
    colSize: "Größe",
    keep: "geschützt",
    keepTitle: "Geschützte Kopie: wird nie automatisch gelöscht (angelegt vor dem Wiederherstellen oder beim Wächter gegen Datenverlust).",
    choose: "Wähle links eine Sicherung, um sie mit dem aktuellen Stand zu vergleichen.",
    persons: (count: number) => n(count, "Person", "Personen"),
    since: "Seitdem geändert (bis zum Stand in der App):",
    reading: "Wird gelesen…",
    openCopy: "Als Kopie öffnen",
    openCopyTitle: "Öffnet den Stand ohne die Datei zu ändern; „Speichern“ legt dann eine neue Datei an.",
    restore: "Wiederherstellen",
    restoreTitle: "Ersetzt die Datei durch diesen Stand; der aktuelle Stand wird vorher geschützt gesichert.",
    showFolder: "Ordner zeigen",
    deleteAll: "Alle löschen…",
    restoreAsk: (when: string, dirty: boolean) =>
      `Den Stand vom ${when} wiederherstellen?\n\nDer aktuelle Stand der Datei wird vorher als geschützte Kopie gesichert.` +
      (dirty ? "\n\nUngespeicherte Änderungen in der App gehen dabei verloren." : ""),
    restored: (when: string) => `Stand vom ${when} wiederhergestellt. Der vorige Stand liegt als geschützte Kopie bei den Sicherungen.`,
    copyOpened: (when: string) =>
      `Kopie vom ${when} geöffnet – die Datei selbst ist unverändert. „Speichern“ legt eine neue Datei an.`,
    deleteAsk: (count: number) =>
      `${count === 1 ? "Die Sicherung" : `Alle ${count} Sicherungen`} dieser Datei löschen, auch geschützte?\n\nDas lässt sich nicht rückgängig machen.`,
    deleted: (count: number) => `${n(count, "Sicherung", "Sicherungen")} gelöscht.`,
    privacy:
      "Die Kopien enthalten alle Angaben, auch zu lebenden Personen. Löschst du Angaben auf Wunsch einer Person, lösche auch die Sicherungen. " +
      "Liegt der Stammbaum in einem Cloud-Ordner, werden die Kopien mit hochgeladen.",
    notLocal: "Sicherungen gibt es nur für Dateien, die du in der Desktop-App geöffnet hast.",
  },
  backupSettings: {
    title: "Sicherungen",
    auto: "Vor Änderungen automatisch Sicherungskopien anlegen",
    hint:
      "Kopien im Ordner „Stemmly-Backups“ neben der Datei – gegen Bedienfehler, Fehler in Stemmly und Änderungen durch KI-Programme. " +
      "Sie liegen auf demselben Datenträger und ersetzen keine Datensicherung auf einem anderen Laufwerk.",
    offAsk:
      "Automatische Sicherungen wirklich ausschalten?\n\n" +
      "Dann kannst du nach einem Bedienfehler, einem Fehler in Stemmly oder einer Änderung durch ein KI-Programm nicht mehr " +
      "auf einen früheren Stand zurückgehen. Stemmly sichert nur noch, wenn du Änderungen eines anderen Programms überschreibst.\n\n" +
      "Vorhandene Kopien bleiben erhalten.",
    manage: "Sicherungen verwalten…",
  },
  backupMessages: {
    shrinkNouns: {
      INDI: "Personen",
      FAM: "Familien",
      SOUR: "Quellen",
      NOTE: "Notizen",
      OBJE: "Medienobjekte",
      REPO: "Archive",
    },
    shrinkLine: (noun: string, before: number, after: number) => `– ${noun}: ${before} → ${after}`,
    shrinkAsk: (lines: string, backup: boolean) =>
      `Gegenüber dem zuletzt gespeicherten Stand fehlen viele Einträge:\n\n${lines}\n\nIst das gewollt? Dann speichern.` +
      (backup
        ? "\n\nVorher legt Stemmly eine geschützte Sicherung des bisherigen Stands an."
        : "\n\nAutomatische Sicherungen sind ausgeschaltet – es entsteht keine Kopie des bisherigen Stands."),
    backupFailedAsk: (cause: string) =>
      `Die Sicherungskopie konnte nicht angelegt werden: ${cause}.\n\nTrotzdem ohne Sicherung speichern?`,
  },
};
