/** Austausch in der Familie: Texte der Dienstschicht (Fehler, E-Mail) und der Navigation. */
export const exchangeCommon = {
  exchangeCommon: {
    needTree: "Öffne zuerst deinen Stammbaum – das Paket wird dann mit ihm verglichen.",
    stale: "Dein Stammbaum wurde inzwischen geändert. Bitte berechne die Vorschau neu.",
    readOnly: "Du hast für diesen Stammbaum nur Leserechte und kannst nichts übernehmen.",
    mailSubject: (sender: string) => (sender ? `Stammbaum: Neues von ${sender}` : "Stammbaum: Neues für dich"),
    mailBody: (fileName: string) =>
      `Hallo,\n\nim Anhang schicke ich dir, was ich für unseren Stammbaum gefunden habe (Datei „${fileName}“).\n\n` +
      "So geht es weiter: Öffne die Datei mit Stemmly. Du siehst dann jede Angabe einzeln und entscheidest selbst, was du in deinen Stammbaum übernimmst.\n\n" +
      "Stemmly ist kostenlos: https://stemmly.app/\n\nViele Grüße",
    pendingPackage: "Ein Paket wartet: Öffne deinen Stammbaum, dann zeigt Stemmly dir, was es enthält.",
    pendingNoTree: "Noch keinen eigenen Stammbaum?",
    startFromPackage: "Mit diesem Paket anfangen",
    startFromPackageTitle: "Legt einen neuen, leeren Stammbaum an und zeigt dir, was das Paket enthält",
    newTreeFileName: "Stammbaum",
    errors: {
      notZip: "Diese Datei ist kein Stemmly-Paket.",
      tooLarge: "Das Paket ist zu groß.",
      tooManyEntries: "Das Paket enthält zu viele Dateien.",
      manifestMissing: "Diese Datei ist kein Stemmly-Paket (das Inhaltsverzeichnis fehlt).",
      manifestInvalid: "Das Paket ist beschädigt (das Inhaltsverzeichnis ist nicht lesbar).",
      unknownFormat: "Diese Datei ist kein Stemmly-Paket.",
      newerVersion: "Das Paket wurde mit einer neueren Version von Stemmly erstellt. Bitte aktualisiere Stemmly.",
      treeMissing: "Das Paket ist beschädigt (die Stammbaum-Daten fehlen).",
      treeNotUtf8: "Das Paket ist beschädigt (die Stammbaum-Daten sind nicht lesbar).",
      mediaPath: "Das Paket enthält eine Datei mit unzulässigem Namen und wurde nicht geöffnet.",
      mediaType: "Das Paket enthält eine Datei, die kein Bild ist, und wurde nicht geöffnet.",
      mediaMissing: "Das Paket ist unvollständig (ein Foto fehlt).",
      mediaChecksum: "Das Paket ist beschädigt (ein Foto wurde verändert).",
      empty: "Das Paket enthält keine Personen.",
    },
  },
};
