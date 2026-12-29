/**
 * Texte der Oberfläche auf Deutsch (Ausgangssprache). Der englische Katalog
 * (`en.ts`) hat denselben Typ — fehlt dort ein Text, meldet die Typprüfung
 * einen Fehler. Texte mit Zahlen oder Namen sind Funktionen.
 *
 * Bezeichnungen aus dem Kernmodul (Ereignisse, Verwandtschaft, Datum …)
 * stehen nicht hier, sondern in `@stemmly/gedcom-core`.
 */
import { n } from "./plural";
import { editing } from "./de/editing";
import { viewing } from "./de/viewing";
import { research } from "./de/research";
import { dialogs } from "./de/dialogs";
import { shell } from "./de/shell";
import { exchangeCommon } from "./de/exchange-common";
import { exchangeSend } from "./de/exchange-send";
import { exchangeReceive } from "./de/exchange-receive";
import { storiesTexts } from "./de/stories";
import { migrationTexts } from "./de/migration";
import { updateTexts } from "./de/update";
import { demoTexts } from "./de/demo";
import { chronicleTexts } from "./de/chronicle";
import { aiTexts } from "./de/ai";
import { advancedTexts } from "./de/advanced";
import { excerptTexts } from "./de/excerpt";
import { calendarTexts } from "./de/calendar";
import { backupsTexts } from "./de/backups";
import { spellingTexts } from "./de/spelling";
import { photosTexts } from "./de/photos";
import { mediaTexts } from "./de/media";
import { mediaOrderTexts } from "./de/media-order";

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
    yes: "Ja",
    no: "Nein",
    delete: "Löschen",
    remove: "Entfernen",
    add: "Hinzufügen",
    edit: "Bearbeiten",
    apply: "Übernehmen",
    back: "Zurück",
    change: "ändern…",
    filterPlaceholder: "Filtern…",
    name: "Name",
    givenNames: "Vorname(n)",
    surname: "Nachname",
    date: "Datum",
    place: "Ort",
    notes: "Notizen",
    stories: "Geschichten",
    photos: "Fotos",
    events: "Ereignisse",
    parents: "Eltern",
    children: "Kinder",
    generations: "Generationen",
    unknown: "unbekannt",
    exportSvg: "SVG exportieren",
    printPdf: "Drucken / PDF…",
    error: (message: string) => `Fehler: ${message}`,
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
    family: "Familie",
    stories: "Geschichten",
    timeline: "Zeitleiste",
    photos: "Fotos",
  },
  app: {
    backDesktopTitle: "Datei schließen",
    backWeb: "Bäume",
    backWebTitle: "Zurück zur Übersicht",
    undo: "Rückgängig (Strg+Z)",
    redo: "Wiederholen (Strg+Y)",
    saveTitle: "Speichern (Strg+S)",
    readOnlyTitle: "Nur-Lese-Zugriff (Leserolle)",
    rescuePhotos: (count: number) => `${n(count, "Foto", "Fotos")} sichern`,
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
    dropOnlyGedcom: "Bitte eine GEDCOM-Datei (.ged), GEDZIP-Datei (.gdz) oder Gramps-Datei (.gramps) ablegen.",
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
    unconnected: (count: number) => `· ${n(count, "Person", "Personen")} ohne Verbindung zum Hauptteil`,
    vendorTagsKept: (list: string) => `Herstellerangaben bleiben erhalten: ${list}`,
    convertedGramps: (from: string) => `· Aus ${from} nach GEDCOM umgewandelt (ohne Medienobjekte)`,
    convertedEncoding: (from: string) => `· Zeichenkodierung ${from} wurde nach UTF-8 umgewandelt`,
    repairedCharacters: "· Beschädigte Umlaute und Sonderzeichen wurden so weit wie möglich repariert",
    convertedGedcom7: (from: string) =>
      `· Aus ${from} nach GEDCOM 5.5.1 umgewandelt; Angaben ohne Gegenstück bleiben als Herstellerangaben erhalten`,
    convertedSavedAsNew: " (beim Speichern als neue Datei, das Original bleibt erhalten)",
    privacyBanner: (count: number) =>
      `Datenschutz: ${count === 1 ? "Eine lebende Person ist" : `${count} lebende Personen sind`} für dich anonymisiert ` +
      "oder ausgeblendet. Die Eigentümerin bzw. der Eigentümer kann dir die Freigabe erteilen.",
    externalChange: "Die Datei wurde außerhalb der App geändert.",
    reload: "Neu laden",
    dropDesktop: "GEDCOM-Datei hier ablegen zum Öffnen",
    dropWeb: "GEDCOM-Datei hier ablegen (neuer Baum)",
  },
  cmdErrors: {
    // Fehler des Desktop-Teils (Rust), nach Code; `{detail}` = Ursache
    io: (context: string, cause: string) => `${context}: ${cause}`,
    notFound: "Datei nicht gefunden",
    permissionDenied: "keine Berechtigung",
    dirUnreadable: "Ordner der Datei nicht lesbar",
    readFailed: "Datei konnte nicht gelesen werden",
    checkFailed: "Datei konnte nicht geprüft werden",
    backupFailed: "Sicherungskopie fehlgeschlagen",
    backupListFailed: "Sicherungen konnten nicht gelesen werden",
    backupDeleteFailed: "Sicherungen konnten nicht gelöscht werden",
    backupUnknown: "Unbekannte Sicherung",
    invalidTimestamp: "Zeitstempel ungültig",
    saveFailed: "Speichern fehlgeschlagen",
    mediaDirFailed: "Ordner medien/ konnte nicht angelegt werden",
    imageCopyFailed: "Datei konnte nicht kopiert werden",
    imageSaveFailed: "Datei konnte nicht gespeichert werden",
    mediaTargetInvalid: (path: string) => `Dieser Ort ist nicht möglich: ${path}`,
    mediaTargetExists: (path: string) => `Dort liegt schon eine Datei: ${path}`,
    mediaMissing: (path: string) => `Datei nicht gefunden: ${path}`,
    mediaCopyDiffers: (path: string) => `Die Kopie stimmt nicht mit dem Original überein: ${path}`,
    mediaMoveFailed: (cause: string) => cause,
    notPdf: "Die Datei ist kein PDF, obwohl ihr Name auf „.pdf“ endet.",
    openFailed: (cause: string) => cause,
    writeFailed: "Datei konnte nicht geschrieben werden",
    settingsReadFailed: "Einstellungen konnten nicht gelesen werden",
    settingsSaveFailed: "Einstellungen konnten nicht gespeichert werden",
    notUtf8: "Die Datei ist nicht UTF-8-kodiert. Bitte als UTF-8 exportieren (GEDCOM „1 CHAR UTF-8“).",
    changedOutside: "Die Datei wurde außerhalb der App geändert.",
    unsupportedFileType: (ext: string) => `Dateityp .${ext} wird nicht unterstützt.`,
    invalidUrl: "Ungültige URL",
    onlyHttp: "Nur http(s)-URLs werden unterstützt.",
    downloadFailed: (cause: string) => cause,
    httpStatus: (status: string) => `HTTP ${status}`,
    binaryExpected: "Binärdaten erwartet",
    targetMissing: "Zielpfad fehlt",
    settingsOnlyGed: "Einstellungen gibt es nur zu .ged-Dateien.",
    settingsTooLarge: "Einstellungen sind zu groß.",
    packageTooLarge: "Das Paket ist zu groß.",
    sampleMissing: "Die Beispiel-Familie wurde in der Installation nicht gefunden.",
    sampleCopyFailed: "Die Beispiel-Familie konnte nicht angelegt werden",
    aiKeyInvalid: "Das sieht nicht wie ein API-Schlüssel dieses Anbieters aus (bei Anthropic beginnt er mit „sk-ant-“, bei OpenAI mit „sk-“).",
    aiKeyMissing: "Es ist kein API-Schlüssel hinterlegt.",
    aiUrlBlocked: "Diese Adresse gehört nicht zum gewählten KI-Anbieter.",
    aiUrlInvalid: "Die Adresse muss mit https:// beginnen (http:// nur für Dienste auf diesem Rechner).",
    aiUrlDeclined: "Die Adresse wurde nicht bestätigt.",
    aiProviderUnknown: "Unbekannter KI-Anbieter.",
    aiNetwork: "Keine Verbindung zum KI-Anbieter. Bitte die Internetverbindung prüfen.",
    keyringFailed: "Der Schlüsselbund des Systems ist nicht erreichbar.",
  },
  ...editing,
  ...viewing,
  ...research,
  ...dialogs,
  ...shell,
  ...exchangeCommon,
  ...exchangeSend,
  ...exchangeReceive,
  ...storiesTexts,
  ...migrationTexts,
  ...updateTexts,
  ...demoTexts,
  ...chronicleTexts,
  ...aiTexts,
  ...advancedTexts,
  ...excerptTexts,
  ...calendarTexts,
  ...backupsTexts,
  ...spellingTexts,
  ...photosTexts,
  ...mediaOrderTexts,
  ...mediaTexts,
};

export type Messages = typeof de;
