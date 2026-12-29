/**
 * Bereich „dialogs“: Berichte, Teilen, Export, Druck, Versionen, Konflikte,
 * Baumübersicht, Anmeldung sowie Meldungen aus den Bibliotheksdateien
 * (Öffnen/Speichern, Dateidialoge, PDF-Ausgabe).
 */
import { n } from "../plural";

export const dialogs = {
  /** Gemeinsame Texte dieses Bereichs. */
  dialogsCommon: {
    roles: {
      owner: "Eigentümer",
      editor: "Bearbeiter",
      viewer: "Leser",
    },
    loadFailed: "Laden fehlgeschlagen.",
    pdfFailed: (message: string) => `PDF konnte nicht erstellt werden: ${message}`,
    creatingPdf: "Erstelle PDF…",
    /** Knopf neben „Ändern“: die Hauptperson wählen (Plan 16b). */
    useHome: "Hauptperson",
    useHomeTitle: (name: string) => `${name} wählen (Hauptperson)`,
    savePdf: "PDF speichern",
    sources: "Quellen",
    livingPeople: "Lebende Personen",
    /** Dateiname (ohne Endung), wenn die Datei noch keinen Namen hat. */
    defaultFileBase: "stammbaum",
  },

  reportDialog: {
    title: "Berichte",
    kindLabel: "Bericht",
    kinds: {
      ancestors: "Ahnenliste (Kekulé)",
      descendants: "Nachkommenliste (d'Aboville)",
      family: "Familienblatt",
      list: "Personenliste (Filter)",
    },
    withSpouse: (name: string | undefined) => `mit ${name ?? "unbekannt"}`,
    parentsOption: (heading: string, parents: string[], xref: string | undefined) =>
      `${heading}: ${parents.join(" und ") || xref}`,
    listTitle: (filterName: string | undefined) =>
      filterName !== undefined ? `Personenliste: ${filterName}` : "Personenliste",
    /** Dateiname, falls der Bericht keinen Titel hat. */
    fileFallback: "Bericht",
    pdfFooter: (title: string, date: string) => `${title} · erstellt ${date}`,
    people: "Personen:",
    person: "Person:",
    family: "Familie",
    noFamily: "keine Familie erfasst",
    sourcesAsFootnotes: "Quellen als Fußnoten",
    evidence: "Belegstand",
    evidenceTitle: "Zeigt je Person, womit Geburt, Heirat und Tod belegt sind, und am Ende eine Übersicht je Generation",
    anonymizeTitle: "Wie beim Datenschutz-Export: Namen ohne Daten, Orte, Notizen",
    anonymize: "Lebende anonymisieren",
    choosePerson: (withFamily: boolean) => `Bitte eine Person${withFamily ? " mit Familie" : ""} wählen.`,
    entries: (count: number) => n(count, "Eintrag", "Einträge"),
    print: "Drucken",
    pickerTitle: "Person für den Bericht",
    emptyTitle: "Noch kein Bericht",
    pickPerson: "Person wählen…",
  },

  shareDialog: {
    heading: (name: string) => `„${name}“ teilen`,
    userNotFound: "Kein Nutzer mit dieser E-Mail registriert.",
    alreadyOwner: "Diese Person ist bereits Eigentümer.",
    inviteFailed: "Einladen fehlgeschlagen.",
    changeFailed: "Ändern fehlgeschlagen.",
    saveFailed: "Speichern fehlgeschlagen.",
    revokeAsk: (email: string) => `Zugriff von ${email} entfernen?`,
    removeFailed: "Entfernen fehlgeschlagen.",
    emailPlaceholder: "E-Mail des Nutzers",
    roleLabel: "Rolle",
    roleOf: (email: string) => `Rolle von ${email}`,
    membersHeading: "Personen mit Zugriff",
    noMembers: "Noch mit niemandem geteilt",
    noMembersText: "Lade oben jemanden per E-Mail ein — nur zum Lesen oder zum Mitbearbeiten.",
    invite: "Einladen",
    inviteHint: "Die Person muss bereits ein Konto haben. Leser sehen den Baum, Bearbeiter dürfen speichern.",
    seesLivingTitle: "Ohne Haken sieht diese Person lebende Angehörige nur anonymisiert",
    seesLiving: "sieht Lebende",
    revoke: "Zugriff entfernen",
    privacyHeading: "Datenschutz für Leser",
    privacyHint:
      "Leser ohne „sieht Lebende“ erhalten den Baum, ältere Versionen und Fotos nur bereinigt. Bearbeiter sehen immer alles.",
    modeSurname: "anonymisieren, Nachname bleibt",
    modeReplace: "anonymisieren als „Lebende Person“",
    modeFull: "nur Name, ohne Daten und Orte",
    modeRemove: "ganz ausblenden",
    /** Vor bzw. nach dem Zahlenfeld für das Alter. */
    livingIfYounger: "gilt als lebend, wenn jünger als",
    yearsNoDeath: "Jahre (ohne Sterbedaten)",
  },

  exportDialog: {
    title: "GEDCOM exportieren",
    intro:
      "Erstellt eine Kopie zum Weitergeben (z. B. an Verwandte oder andere Programme). Die geöffnete Datei bleibt unverändert.",
    websiteTitle: (base: string) => `Stammbaum ${base}`,
    failed: (message: string) => `Export fehlgeschlagen: ${message}`,
    /** Anhängsel am Dateinamen der exportierten Kopie. */
    suffixSubset: "-teilbaum",
    suffixCopy: "-kopie",
    suffixShare: "-weitergabe",
    people: "Personen",
    allPeople: "Alle Personen",
    subsetInfo: (size: number, total: number) =>
      `Teilbaum mit ${size} von ${total} Personen; Familien, Quellen und Notizen ohne Bezug zu diesen Personen entfallen.`,
    detected: (count: number) => `${count} erkannt`,
    livingRule: (year: number) =>
      `Als lebend gilt, wer keinen Tod/kein Begräbnis hat und nach ${year} geboren ist bzw. sein könnte (abgeschätzt über Eltern, Kinder, Partner und Heirat).`,
    livingAnonymize: "Anonymisieren (empfohlen)",
    livingAnonymizeHint: "Name „Lebende Person“ + Nachname, keine Daten; die Beziehungen bleiben erhalten.",
    livingRemove: "Ganz entfernen",
    livingKeep: "Unverändert lassen",
    more: "Weitere Optionen",
    alsoRemove: "Zusätzlich entfernen",
    photoLinks: "Foto-Verweise",
    format: "Format",
    formatGedcom551: "GEDCOM 5.5.1 (.ged)",
    formatGedcom551Hint: "Lesen fast alle Programme",
    formatGedcom7: "GEDCOM 7 (.ged)",
    formatGedcom7Hint: "Der neue Standard; noch nicht jedes Programm liest ihn",
    formatGedzip: "GEDZIP (.gdz)",
    formatGedzipHint: "GEDCOM 7 und die Fotos zusammen in einer Datei",
    /** Anhängsel am Dateinamen einer Kopie in GEDCOM 7 (die Endung bleibt .ged). */
    suffixGedcom7: "-gedcom7",
    /** Hinweis nach dem Export nach GEDCOM 7 bzw. GEDZIP. */
    gedcom7Done: (lost: string[]) =>
      "Die Kopie wurde in GEDCOM 7 gespeichert." + (lost.length ? ` Nicht übernommen, weil GEDCOM 7 es nicht kennt: ${lost.join(", ")}.` : ""),
    gedzipDone: (photos: number, missing: number, lost: string[]) =>
      `Die GEDZIP-Datei wurde gespeichert, ${photos === 0 ? "ohne Fotos" : `mit ${n(photos, "Foto", "Fotos")}`}.` +
      (missing === 0 ? "" : ` ${n(missing, "Datei fehlte oder war zu groß", "Dateien fehlten oder waren zu groß")} und ${missing === 1 ? "steht" : "stehen"} nur als Verweis darin.`) +
      (lost.length ? ` Nicht übernommen, weil GEDCOM 7 es nicht kennt: ${lost.join(", ")}.` : ""),
    /** Was beim Export nach GEDCOM 7 entfällt (`Gedcom7ExportLoss`). */
    lost: {
      submissions: (count: number) => n(count, "Einsendung (SUBN)", "Einsendungen (SUBN)"),
      embeddedMedia: (count: number) => n(count, "in die Datei eingebettetes Bild", "in die Datei eingebettete Bilder"),
      sex: (count: number) => `${n(count, "Geschlechtsangabe", "Geschlechtsangaben")} außer M, F, X, U`,
    },
    websiteHeading: "Als Website weitergeben",
    websiteHint: "Eine HTML-Datei mit Namensindex und Suche zum Weitergeben oder Hochladen — immer ohne lebende Personen",
    website: "Als Website (HTML)…",
    export: "Exportieren…",
  },

  printDialog: {
    title: "Drucken / PDF",
    footer: (date: string, fileName: string) => `Stand ${date} · ${fileName} · erstellt mit Stemmly`,
    titleField: "Titel",
    paper: "Papierformat",
    orientation: "Ausrichtung",
    auto: "automatisch",
    portrait: "Hochformat",
    landscape: "Querformat",
    tile: "Als Poster auf A4-Seiten aufteilen (mit Schnittmarken zum Zusammenkleben)",
    withFooter: "Fußzeile mit Datum und Dateiname",
    posterInfo: (pages: number, cols: number, rows: number, paper: string) =>
      `${pages} A4-Seiten (${cols} × ${rows}) ergeben ein ${paper}-Poster.`,
    sheetInfo: (paper: string, landscape: boolean) => `Ein Blatt ${paper}${landscape ? " quer" : ""}.`,
    nameSize: (points: string, small: boolean) =>
      `Namen erscheinen etwa ${points} pt groß${small ? " — eher klein, größeres Format wählen" : ""}.`,
  },

  versionsDialog: {
    heading: (name: string) => `Versionen von „${name}“`,
    downloadFailed: "Herunterladen fehlgeschlagen.",
    restoreAsk: (version: number, date: string, unsaved: boolean) =>
      `Stand von Version ${version} (${date}) wiederherstellen?\n\n` +
      "Er wird als neue Version gespeichert; der aktuelle Stand bleibt im Verlauf erhalten." +
      (unsaved ? "\n\nUngespeicherte Änderungen in der App gehen dabei verloren." : ""),
    savedByOther:
      "Der Baum wurde zwischenzeitlich von jemand anderem gespeichert. Bitte den Baum neu laden und es erneut versuchen.",
    restoreFailed: "Wiederherstellen fehlgeschlagen.",
    hint:
      "Jeder gespeicherte Stand wird aufbewahrt (die letzten 50 und je Tag einer für 90 Tage). Wiederherstellen legt eine neue Version an — nichts geht verloren.",
    none: "Noch keine Versionen gespeichert",
    noneText: "Sobald du den Baum speicherst, erscheint hier jeder Stand.",
    colVersion: "Version",
    colSaved: "Gespeichert",
    colChanges: "Änderungen",
    colActions: "Aktionen",
    current: "aktuell",
    initial: "Ausgangsstand",
    downloadTitle: "Diesen Stand als .ged herunterladen",
    restore: "Wiederherstellen",
  },

  conflictDialog: {
    title: "Gleichzeitig geändert",
    /** Datensatzart je GEDCOM-Tag. */
    kinds: {
      INDI: "Person",
      FAM: "Familie",
      SOUR: "Quelle",
      REPO: "Archiv",
      NOTE: "Notiz",
      OBJE: "Medium",
      HEAD: "Dateikopf",
    } as Record<string, string>,
    changes: {
      unchanged: "unverändert",
      changed: "geändert",
      added: "neu angelegt",
      deleted: "gelöscht",
    },
    intro: "Seit du den Baum geöffnet hast, hat jemand anderes gespeichert.",
    autoMerged: (theirs: number, mine: number) =>
      `${n(theirs, "fremde Änderung", "fremde Änderungen")} und ${mine} eigene an anderen Datensätzen werden automatisch zusammengeführt.`,
    choose: (count: number) =>
      `Bei ${count === 1 ? "einem Datensatz" : `${count} Datensätzen`} habt ihr beide etwas geändert — bitte wähle jeweils eine Fassung.`,
    allMine: "Überall meine Fassung",
    allTheirs: "Überall die fremde Fassung",
    mine: "Meine Fassung",
    theirs: "Fremde Fassung",
    hint:
      "Hängen Änderungen zusammen (z. B. ein neues Kind und seine Familie), wähle für beide dieselbe Seite. Fehler in der Verknüpfung zeigt danach „Prüfen → Datenfehler“.",
    mergeAndSave: "Zusammenführen und speichern",
  },

  treesView: {
    title: "Meine Stammbäume",
    lead: "Eigene und mit dir geteilte Bäume.",
    newTree: "Neuen Stammbaum beginnen",
    upload: "GEDCOM hochladen",
    openFailed: "Öffnen fehlgeschlagen.",
    invalidGedcom: "Die Datei ist keine gültige GEDCOM-Datei.",
    deleteAsk: (name: string) => `Baum „${name}“ wirklich löschen? Das kann nicht rückgängig gemacht werden.`,
    deleteLabel: (name: string) => `„${name}“ löschen`,
    deleteFailed: "Löschen fehlgeschlagen.",
    leaveAsk: (name: string) => `Zugriff auf „${name}“ verlassen?`,
    leaveFailed: "Verlassen fehlgeschlagen.",
    none: "Noch kein Stammbaum",
    noneText: "Fang bei dir selbst an oder lade eine GEDCOM-Datei (.ged) hoch, zum Beispiel einen Export aus einem anderen Programm.",
    dropHint: "Du kannst eine GEDCOM-Datei auch einfach in dieses Fenster ziehen.",
    meta: (version: number, date: string) => `Version ${version} · zuletzt ${date}`,
    sharedBy: (email: string) => `· von ${email}`,
    share: "Teilen",
    leaveTitle: "Zugriff verlassen",
    leave: "Verlassen",
  },

  loginView: {
    title: "Stemmly",
    wrongCredentials: "E-Mail oder Passwort falsch.",
    emailTaken: "Diese E-Mail ist bereits registriert.",
    invalidInput: "Bitte gültige E-Mail und Passwort (min. 8 Zeichen) eingeben.",
    serverUnreachable: "Server nicht erreichbar.",
    loginIntro: "Melde dich an, um deine Stammbäume zu verwalten.",
    registerIntro: "Erstelle ein neues Konto.",
    email: "E-Mail",
    password: "Passwort",
    passwordHint: "Mindestens 8 Zeichen.",
    login: "Anmelden",
    register: "Registrieren",
    noAccount: "Noch kein Konto?",
    hasAccount: "Schon ein Konto?",
  },

  /** Meldungen und Rückfragen beim Öffnen und Speichern (`state.svelte.ts`). */
  stateMessages: {
    problemsAsk: (count: number, list: string) =>
      `Die Datei enthält ${count} Problem(e):\n\n${list}\n\nTrotzdem speichern?`,
    serverProblemsAsk: (list: string) => `Die Datei enthält Probleme:\n\n${list}\n\nTrotzdem speichern?`,
    saveCancelled: "Speichern abgebrochen.",
    saveCancelledConflict: "Speichern abgebrochen — deine Änderungen sind noch nicht gespeichert.",
    saveFailed: (message: string) => `Speichern fehlgeschlagen: ${message}`,
    saveFailedNetwork: "Speichern fehlgeschlagen (Netzwerkfehler).",
    repairedAsk:
      "Beschädigte Umlaute und Sonderzeichen in der Datei wurden beim Öffnen repariert.\n\n" +
      "Als neue Datei speichern? Das Original bleibt dann unverändert erhalten.\n" +
      "(„Nein“ überschreibt das Original; vorher wird es im Ordner „Stemmly-Backups“ gesichert.)",
    convertedAsk: (encoding: string) =>
      `Die Datei lag in ${encoding} vor und wird jetzt als UTF-8 gespeichert.\n\n` +
      "Als neue Datei speichern? Das Original bleibt dann unverändert erhalten.\n" +
      "(„Nein“ überschreibt das Original; vorher wird es im Ordner „Stemmly-Backups“ gesichert.)",
    stale:
      "Konflikt: Der Baum wurde zwischenzeitlich geändert. Bitte neu laden — ungespeicherte Änderungen gehen dabei verloren.",
    merged: (theirs: number, conflicts: number) =>
      "Der Baum wurde zwischenzeitlich von jemand anderem geändert. Zusammengeführt und gespeichert: " +
      `${theirs === 1 ? "eine fremde Änderung" : `${theirs} fremde Änderungen`} übernommen` +
      (conflicts ? `, ${conflicts} Konflikt${conflicts === 1 ? "" : "e"} nach deiner Auswahl entschieden.` : "."),
    externalChangeAsk:
      "Die Datei wurde außerhalb der App geändert, seit sie geöffnet wurde.\n\n" +
      "Trotzdem mit dem Stand in der App überschreiben? " +
      "(Die Version auf der Festplatte wird vorher im Ordner „Stemmly-Backups“ gesichert.)",
    reloadFailed: (message: string) => `Neu laden fehlgeschlagen: ${message}`,
    signedOut: "Nicht mehr angemeldet. Bitte erneut einloggen.",
  },

  localFile: {
    discardAsk: "Es gibt ungespeicherte Änderungen. Verwerfen und andere Datei öffnen?",
    /** Nach dem Übernehmen einer GEDZIP-Datei (`gedzip.ts`). */
    gedzipDone: (tree: string, photos: number, skipped: number, from?: string) =>
      `Die GEDZIP-Datei wurde als neuer Stammbaum „${tree}“ übernommen${from ? ` (aus ${from} umgewandelt)` : ""}. ` +
      (photos === 0 ? "Fotos waren keine dabei." : `${n(photos, "Foto wurde", "Fotos wurden")} übernommen.`) +
      (skipped === 0 ? "" : ` ${n(skipped, "Datei wurde", "Dateien wurden")} nicht übernommen (kein Bild oder PDF, zu groß oder nicht im Archiv).`) +
      " Die GEDZIP-Datei selbst bleibt unverändert.",
    gedzipErrors: {
      notZip: "Diese Datei ist keine GEDZIP-Datei.",
      tooLarge: "Die GEDZIP-Datei ist zu groß.",
      tooManyEntries: "Die GEDZIP-Datei enthält zu viele Dateien.",
      treeMissing: "Die GEDZIP-Datei enthält keinen Stammbaum (gedcom.ged fehlt).",
    },
  },

  /** Titel und Filternamen der nativen Dateidialoge (`platform/desktop.ts`). */
  desktopDialogs: {
    openGedcom: "GEDCOM-Datei öffnen",
    filterGedcomOrGramps: "GEDCOM-, GEDZIP- oder Gramps-Datei",
    filterGedcom: "GEDCOM-Datei",
    filterGedzip: "GEDZIP (Stammbaum mit Fotos)",
    pickImages: "Fotos auswählen",
    pickMedia: "Fotos oder Dokumente auswählen",
    filterMedia: "Bilder und PDF",
    filterImages: "Bilder",
    saveAsUtf8: "Als UTF-8-Datei speichern unter",
    saveAs: "Speichern unter",
    saveNewTree: "Neuen Stammbaum speichern unter",
    openPackage: "Paket öffnen",
    savePackage: "Paket speichern unter",
    filterPackage: "Stemmly-Paket",
  },

  /** Fehlertexte der Baum-Einstellungen (`settings.svelte.ts`). */
  settingsState: {
    loadFailed: (message: string) => `Einstellungen konnten nicht geladen werden: ${message}`,
    saveFailed: (message: string) => `Einstellungen konnten nicht gespeichert werden: ${message}`,
    corrupt: "Die Einstellungsdatei ist beschädigt und wird beim nächsten Speichern ersetzt.",
  },

  /** Texte im erzeugten Diagramm-PDF (`pdf-export.ts`). */
  pdfExport: {
    defaultTitle: "Stammbaum",
    tile: (label: string, row: number, rows: number, col: number, cols: number) =>
      `Teil ${label} (Zeile ${row}/${rows}, Spalte ${col}/${cols})`,
  },

  /** Texte im erzeugten Berichts-PDF (`report-pdf.ts`). */
  reportPdf: {
    page: (page: number, pages: number) => `Seite ${page} von ${pages}`,
  },

  geo: {
    attribution: "Kartengrundlage: Natural Earth · Ortsdaten: GeoNames (CC BY 4.0)",
    gazetteerNotFound: (status: number) => `Ortsverzeichnis nicht gefunden (HTTP ${status})`,
  },
};
