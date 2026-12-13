/** Texte der Oberfläche: Updates der Desktop-App. */

export const updateTexts = {
  update: {
    // Hinweis-Karte
    label: "Update",
    available: (version: string) => `Stemmly ${version} ist da`,
    availableText: "Die neue Version wird geladen und nach einem Neustart verwendet. Dein Stammbaum bleibt unverändert.",
    manualText:
      "Lade die neue Version herunter und installiere sie wie beim ersten Mal. Dein Stammbaum bleibt unverändert.",
    install: "Jetzt aktualisieren",
    openDownload: "Zur Download-Seite",
    whatsNew: "Was ist neu?",
    later: "Später",
    downloading: "Update wird geladen …",
    downloadingPercent: (percent: number) => `Update wird geladen … ${percent} %`,
    ready: (version: string) => `Stemmly ${version} ist bereit`,
    readyText: "Zum Abschluss startet Stemmly einmal neu.",
    restart: "Neu starten",
    installing: "Update wird eingespielt …",
    failed: "Das Update hat nicht geklappt",
    failedText:
      "Prüfe die Internetverbindung und versuch es noch einmal. Du kannst die neue Version auch von Hand herunterladen.",
    retry: "Erneut versuchen",
    saveFirst: "Es gibt ungespeicherte Änderungen. Jetzt speichern und Stemmly neu starten?",

    // „Über Stemmly“
    check: "Nach Updates suchen",
    checking: "Suche nach Updates …",
    current: "Stemmly ist aktuell.",
    checkFailed: "Die Suche hat nicht geklappt. Besteht eine Internetverbindung?",
    availableShort: (version: string) => `Version ${version} ist verfügbar.`,
    show: "Anzeigen",
    privacy:
      "Für die Suche nach Updates fragt Stemmly bei GitHub nach der neuesten Version. Das lässt sich in den Einstellungen abschalten.",

    // Einstellungen
    settingsTitle: "Updates",
    autoCheck: "Beim Start nach einer neuen Version suchen",
    autoCheckHint:
      "Stemmly fragt dafür bei GitHub nach der neuesten Version. Über dich oder deinen Stammbaum wird dabei nichts übertragen. Installiert wird erst, wenn du zustimmst.",
  },
};
