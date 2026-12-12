/**
 * Texte der Oberfläche auf Deutsch (Ausgangssprache). Der englische Katalog
 * (`en.ts`) hat denselben Typ — fehlt dort ein Text, meldet die Typprüfung
 * einen Fehler. Texte mit Zahlen oder Namen sind Funktionen.
 *
 * Bezeichnungen aus dem Kernmodul (Ereignisse, Verwandtschaft, Datum …)
 * stehen nicht hier, sondern in `@stemmly/gedcom-core`.
 */
const n = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;

export const de = {
  language: {
    label: "Sprache",
    de: "Deutsch",
    en: "English",
  },
  common: {
    loading: "Lädt…",
    ok: "OK",
    cancel: "Abbrechen",
    close: "Schließen",
    save: "Speichern",
    hide: "Ausblenden",
    show: "Ansehen",
    ignore: "Ignorieren",
    persons: (count: number) => n(count, "Person", "Personen"),
    families: (count: number) => n(count, "Familie", "Familien"),
    sources: (count: number) => n(count, "Quelle", "Quellen"),
    unknownError: "Unbekannter Fehler.",
  },
  views: {
    tree: "Stammbaum",
    list: "Personen",
    pedigree: "Ahnentafel",
    fan: "Fächer",
    relation: "Verwandtschaft",
    map: "Karte",
    sources: "Quellen",
    research: "Prüfen",
    stats: "Statistik",
  },
  app: {
    backDesktop: "← Start",
    backDesktopTitle: "Datei schließen",
    backWeb: "← Bäume",
    backWebTitle: "Zurück zur Übersicht",
    undo: "Rückgängig (Strg+Z)",
    redo: "Wiederholen (Strg+Y)",
    saveTitle: "Speichern (Strg+S)",
    readOnly: "👁 Nur lesen",
    readOnlyTitle: "Nur-Lese-Zugriff (Leserolle)",
    rescuePhotos: (count: number) => `⤓ ${count} Fotos sichern`,
    rescuingPhotos: (progress: string) => `Fotos sichern… ${progress}`,
    rescuePhotosTitle: "Entfernte Foto-URLs lokal sichern",
    rescueAsk: (count: number) =>
      `${count} Foto-Verweis(e) zeigen auf entfernte URLs (z. B. MyHeritage, Links laufen ab).\n\n` +
      "Fotos jetzt in den Ordner medien/ neben der Datei herunterladen und Verweise umstellen?",
    rescueDone: (ok: number) => `${ok} Foto(s) gesichert.`,
    rescueSaveHint: " Bitte speichern, um die geänderten Verweise zu übernehmen.",
    rescueFailed: (count: number, list: string) =>
      `\n\n${count} Download(s) fehlgeschlagen:\n${list}\n\nBei HTTP 403 ist der Link abgelaufen — hilft nur ein frischer Export.`,
    versions: "Versionen…",
    versionsTitle: "Gespeicherte Stände ansehen und wiederherstellen",
    reports: "Berichte…",
    reportsTitle: "Ahnenliste, Nachkommenliste, Familienblatt als PDF",
    export: "Exportieren…",
    exportTitle: "Kopie zum Weitergeben, mit Schutz lebender Personen",
    fileInfo: (file: string, persons: number) => `${file} · ${n(persons, "Person", "Personen")}`,
    logout: "Abmelden",
    dropOnlyGedcom: "Bitte eine GEDCOM-Datei (.ged) oder Gramps-Datei (.gramps) ablegen.",
    quitUnsaved: "Es gibt ungespeicherte Änderungen. Trotzdem beenden?",
    reloadUnsaved: "Ungespeicherte Änderungen verwerfen und die Datei neu laden?",
    logoutUnsaved: "Es gibt ungespeicherte Änderungen. Wirklich abmelden?",
    closeUnsavedDesktop: "Es gibt ungespeicherte Änderungen. Datei schließen?",
    closeUnsavedWeb: "Es gibt ungespeicherte Änderungen. Wirklich zur Übersicht zurück?",
    untitledTree: "Unbenannter Baum",
    uploadFailed: "Hochladen fehlgeschlagen.",
    importReport: "Importbericht:",
    importFrom: (system: string) => ` aus „${system}“`,
    invalidDates: (count: number) => `· ${count} ungültige${count === 1 ? "r" : ""} Datumswert${count === 1 ? "" : "e"}`,
    linkErrors: (count: number) => `· ${count} Verknüpfungsfehler`,
    hints: (count: number) => `· ${n(count, "Hinweis", "Hinweise")}`,
    vendorTagsKept: (list: string) => `Herstellerangaben bleiben erhalten: ${list}`,
    convertedGramps: (from: string) => `· Aus ${from} nach GEDCOM umgewandelt (ohne Medienobjekte)`,
    convertedEncoding: (from: string) => `· Zeichenkodierung ${from} wurde nach UTF-8 umgewandelt`,
    convertedSavedAsNew: " (beim Speichern als neue Datei, das Original bleibt erhalten)",
    privacyBanner: (count: number) =>
      `🔒 Datenschutz: ${count === 1 ? "Eine lebende Person ist" : `${count} lebende Personen sind`} für dich anonymisiert ` +
      "oder ausgeblendet. Die Eigentümerin bzw. der Eigentümer kann dir die Freigabe erteilen.",
    externalChange: "Die Datei wurde außerhalb der App geändert.",
    reload: "Neu laden",
    dropDesktop: "GEDCOM-Datei hier ablegen zum Öffnen",
    dropWeb: "GEDCOM-Datei hier ablegen (neuer Baum)",
  },
  start: {
    title: "Stammbaum öffnen",
    open: "GEDCOM-Datei öffnen…",
    mediaHint: "Fotos werden relativ zur Datei im Unterordner {medien} gesucht und abgelegt. Dateien lassen sich auch per Drag & Drop öffnen.",
    recent: "Zuletzt geöffnet",
    removeRecent: "Aus der Liste entfernen",
  },
};

export type Messages = typeof de;
