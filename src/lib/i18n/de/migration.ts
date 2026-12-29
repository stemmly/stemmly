/** Texte der Oberfläche: Umzugshilfe (von MyHeritage, Ancestry, Gramps oder einem anderen Programm). */
import { n } from "../plural";

export const migrationTexts = {
  moveWizard: {
    title: "Umzug zu Stemmly",
    stepOf: (step: number, total: number) => `Schritt ${step} von ${total}`,
    steps: { origin: "Herkunft", download: "Herunterladen", file: "Datei", save: "Speicherort", photos: "Fotos", done: "Fertig" },
    next: "Weiter",
    back: "Zurück",

    // Schritt 1: Herkunft
    originTitle: "Woher kommst du?",
    originText: "Wähle, wo dein Stammbaum bisher liegt. Stemmly führt dich dann Schritt für Schritt hierher.",
    originGroup: "Bisheriger Anbieter oder bisheriges Programm",
    origins: { myheritage: "MyHeritage", ancestry: "Ancestry", gramps: "Gramps", other: "Anderes Programm" },
    originHints: {
      myheritage: "myheritage.de",
      ancestry: "ancestry.de",
      gramps: "Gramps-XML oder GEDCOM",
      other: "GEDCOM-Datei (.ged)",
    },
    originSafe: "Dein Stammbaum bleibt beim bisherigen Anbieter unverändert – Stemmly arbeitet mit einer Kopie.",

    // Schritt 2: Herunterladen
    downloadTitle: "Stammbaum herunterladen",
    downloadText: {
      myheritage: "So bekommst du deinen Stammbaum als Datei aus MyHeritage:",
      ancestry: "So bekommst du deinen Stammbaum als Datei aus Ancestry:",
      gramps: "So bekommst du deinen Stammbaum als Datei aus Gramps:",
      other: "So bekommst du deinen Stammbaum als Datei aus deinem bisherigen Programm:",
    },
    guide: {
      myheritage: [
        "Melde dich auf myheritage.de an.",
        "Öffne das Menü „Stammbaum“ und wähle „Stammbäume verwalten“.",
        "Wähle beim gewünschten Stammbaum „In GEDCOM exportieren“.",
        "Lass die Option, Fotos einzuschließen, eingeschaltet.",
        "Starte den Export. Sobald die Datei fertig ist, bietet MyHeritage sie zum Herunterladen an (gegebenenfalls bekommst du dazu eine E-Mail mit dem Link).",
      ],
      ancestry: [
        "Melde dich auf ancestry.de an.",
        "Öffne „Stammbäume“ und wähle deinen Stammbaum.",
        "Öffne die „Stammbaum-Einstellungen“.",
        "Klicke rechts unter „Stammbaum verwalten“ auf „Stammbaum exportieren“.",
        "Warte, bis die Datei erzeugt ist, und klicke dann auf „GEDCOM-Datei herunterladen“.",
      ],
      gramps: [
        "Öffne in Gramps das Menü „Stammbäume“.",
        "Wähle „Sicherung erstellen…“ oder „Exportieren…“.",
        "Speichere als Gramps-XML (.gramps) oder als GEDCOM – Stemmly liest beide.",
      ],
      other: [
        "Suche in deinem bisherigen Programm nach „Exportieren“ und wähle „GEDCOM“ (Dateiendung .ged).",
        "Wenn nach einer Zeichenkodierung gefragt wird, wähle UTF-8.",
      ],
    },
    asOf: "Stand Dezember 2026; die Bezeichnungen können dort leicht abweichen.",
    openGuide: "Offizielle Anleitung öffnen",
    openGuideFailed: (url: string) => `Der Browser ließ sich nicht öffnen. Die Anleitung findest du unter ${url}`,
    noteLabel: "Wichtig:",
    myheritageNote:
      "Die Datei enthält die Fotos als Internetadressen, die nach einiger Zeit ablaufen. " +
      "Schließe den Umzug deshalb zügig ab – Stemmly lädt die Fotos im Schritt „Fotos“ herunter.",
    ancestryOwner: "Nur der Eigentümer des Stammbaums kann exportieren.",
    ancestryNote:
      "Die Datei enthält keine Fotos und Dokumente. Die musst du bei Ancestry einzeln herunterladen; " +
      "später kannst du sie in Stemmly bei den Personen hinzufügen.",
    grampsNote: "Bei Gramps-XML werden Medienobjekte derzeit nicht übernommen.",

    // Schritt 3: Datei öffnen
    fileTitle: "Datei öffnen",
    fileText: "Wähle die Datei, die du heruntergeladen hast. Stemmly liest sie nur – an der Datei selbst ändert sich nichts.",
    pick: "Heruntergeladene Datei wählen…",
    pickOther: "Andere Datei wählen…",
    reading: "Datei wird gelesen…",
    reportTitle: "Umzugsbericht",
    reportCounts: (persons: number, families: number, sources: number) =>
      `${n(persons, "Person", "Personen")}, ${n(families, "Familie", "Familien")}, ${n(sources, "Quelle", "Quellen")}`,
    reportEmpty: "Die Datei enthält keine Personen. Vielleicht ist es nicht die richtige?",
    reportOrigin: (name: string) => `Herkunft: ${name}`,
    reportCreatedWith: (program: string) => `Erstellt mit: ${program}`,
    originMismatch: (detected: string, chosen: string) =>
      `Die Datei stammt offenbar von ${detected}, nicht von ${chosen}. Das macht nichts – Stemmly liest sie genauso.`,
    originNotRecognized: (chosen: string) =>
      `Stemmly findet in der Datei keine Kennzeichen von ${chosen}. Das macht nichts, solange es die richtige Datei ist.`,
    converted: (encoding: string) => `Die Zeichenkodierung ${encoding} wird nach UTF-8 umgewandelt, damit Umlaute und Sonderzeichen stimmen.`,
    repaired: "In der Datei waren Umlaute oder Sonderzeichen beschädigt. Stemmly repariert sie so weit wie möglich.",
    convertedGramps: "Die Gramps-Datei wird in das GEDCOM-Format umgewandelt. Medienobjekte werden dabei derzeit nicht übernommen.",
    convertedGedcom7: (version: string) =>
      `Die Datei liegt im neueren Format ${version} vor und wird in GEDCOM 5.5.1 umgewandelt, das Stemmly speichert. Angaben ohne Gegenstück bleiben als Herstellerangaben erhalten.`,
    remotePhotos: (count: number) =>
      count === 1
        ? "1 Foto liegt noch im Internet und wird gleich gesichert."
        : `${count} Fotos liegen noch im Internet und werden gleich gesichert.`,
    noPhotos: (entries: number) => `Diese Datei enthält keine Fotos (${n(entries, "Foto-Eintrag", "Foto-Einträge")} ohne Datei).`,
    noPhotosAncestry: "Bei Ancestry lädst du die Fotos einzeln herunter und fügst sie später in Stemmly hinzu.",
    entriesWithoutFile: (entries: number) =>
      entries === 1 ? "Bei 1 Foto-Eintrag fehlt die Datei." : `Bei ${entries} Foto-Einträgen fehlt die Datei.`,
    localPhotos: (count: number) =>
      `${n(count, "Foto verweist", "Fotos verweisen")} auf Dateien auf deinem Rechner. ` +
      "Stemmly zeigt sie an, wenn sie im Ordner deines Stammbaums oder darunter liegen.",
    invalidDates: (count: number) =>
      count === 1
        ? "1 Datumsangabe kann Stemmly nicht lesen – sie bleibt erhalten und steht später unter „Prüfen\u00a0→\u00a0Datenfehler“."
        : `${count} Datumsangaben kann Stemmly nicht lesen – sie bleiben erhalten und stehen später unter „Prüfen\u00a0→\u00a0Datenfehler“.`,
    linkProblems: (count: number) =>
      `${n(count, "Verknüpfung", "Verknüpfungen")} zwischen Personen und Familien ${count === 1 ? "ist" : "sind"} auffällig – ` +
      "auch das findest du später unter „Prüfen\u00a0→\u00a0Datenfehler“.",
    living: (count: number) =>
      `${n(count, "Person lebt", "Personen leben")} vermutlich noch. Ihre Daten bleiben auf deinem Rechner; beim Weitergeben kannst du sie schützen.`,
    vendorKept: (example: string) => `Angaben, die Stemmly nicht kennt${example}, bleiben in der Datei erhalten.`,
    vendorExampleFrom: (origin: string, tag: string) => ` (z. B. von ${origin}: ${tag})`,
    vendorExample: (tag: string) => ` (z. B. ${tag})`,
    notGedcom:
      "Das ist keine Stammbaum-Datei, die Stemmly lesen kann. Wähle die heruntergeladene Datei mit der Endung .ged (bei Gramps auch .gramps).",
    readFailed: (message: string) => `Die Datei konnte nicht gelesen werden: ${message}`,

    // Schritt 4: Speicherort
    saveTitle: "Wo soll dein Stammbaum liegen?",
    saveText: "Dein Stammbaum wird als eine Datei auf deinem Rechner gespeichert. Du entscheidest, wo.",
    saveFacts: {
      media: "Fotos legt Stemmly im Ordner „medien“ daneben ab.",
      backup: "Beim Speichern legt Stemmly eine Sicherungskopie an.",
      original: (name: string) => `Die heruntergeladene Datei „${name}“ bleibt unverändert, wo sie ist.`,
    },
    saveAction: "Speicherort wählen…",
    saving: "Stammbaum wird angelegt…",
    saveSamePath: "Bitte wähle einen anderen Namen oder Ordner – die heruntergeladene Datei soll unverändert bleiben.",
    saveFailed: (message: string) => `Der Stammbaum konnte nicht angelegt werden: ${message}`,

    // Schritt 5: Fotos sichern
    photosTitle: "Fotos sichern",
    photosText: (count: number) =>
      (count === 1 ? "1 Foto liegt noch im Internet. " : `${count} Fotos liegen noch im Internet. `) +
      "Stemmly lädt sie in den Ordner „medien“ neben deinem Stammbaum, damit sie dir bleiben, wenn die Links ablaufen.",
    photosStart: "Fotos jetzt sichern",
    photosLater: "Später",
    photosLaterHint: "Du kannst das auch später erledigen: Die Kopfzeile bietet „Fotos sichern“ weiter an.",
    photosProgress: (done: number, total: number) => `${done} von ${total}`,
    photosProgressLabel: "Fortschritt beim Sichern der Fotos",
    photosRunning: "Fotos werden heruntergeladen…",
    photosDone: (count: number) => `${n(count, "Foto", "Fotos")} gesichert`,
    photosSaved: "Dein Stammbaum ist mit den neuen Verweisen gespeichert.",
    photosFailed: (count: number) => `${n(count, "Foto ließ", "Fotos ließen")} sich nicht herunterladen:`,
    photosFailedHint:
      "Sind die Links abgelaufen, hilft nur ein frischer Export: Lade deinen Stammbaum beim bisherigen Anbieter noch einmal herunter und starte den Umzug erneut.",
    photosRetry: "Erneut versuchen",
    photosSaveFailed: (message: string) => `Die Fotos sind heruntergeladen, aber der Stammbaum ist noch nicht gespeichert: ${message}`,
    photosError: (message: string) => `Die Fotos konnten nicht gesichert werden: ${message}`,

    // Schritt 6: Geschafft
    doneTitle: "Geschafft!",
    doneText: (persons: number, fileName: string) =>
      `Dein Stammbaum mit ${n(persons, "Person", "Personen")} liegt jetzt als „${fileName}“ auf deinem Rechner.`,
    donePhotos: (count: number) => `${n(count, "Foto ist", "Fotos sind")} im Ordner „medien“ gesichert.`,
    donePhotosOpen: (count: number) =>
      `${n(count, "Foto liegt", "Fotos liegen")} noch im Internet. Hol das bald über „Fotos sichern“ in der Kopfzeile nach, bevor die Links ablaufen.`,
    doneAncestryPhotos: "Fotos von Ancestry fügst du so hinzu: Person öffnen, „Bearbeiten“ wählen, dann „Foto oder Dokument hinzufügen…“.",
    nextTitle: "Das lohnt sich als Nächstes",
    nextTree: "Stammbaum ansehen",
    nextCheck: "Datenfehler und Duplikate prüfen",
    nextCheckText: "Unlesbare Angaben und doppelte Personen aufräumen.",
    nextPlaces: "Orte bereinigen",
    nextPlacesText: "Schreibweisen von Orten vereinheitlichen.",
  },
};
