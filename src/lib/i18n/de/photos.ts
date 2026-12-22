import { n } from "../plural";

export const photosTexts = {
  photosView: {
    hint: "Alle Fotos und Dokumente des Stammbaums. Ein Klick auf ein Foto öffnet es, dort lassen sich Personen darauf markieren. PDF-Dokumente öffnet das Standardprogramm.",
    tabsLabel: "Fotos",
    tabs: {
      all: "Alle",
      missing: "Datei fehlt",
      unused: "Nicht verwendet",
      remote: "Aus dem Internet",
    },
    kindsLabel: "Fotos zeigen von",
    kinds: {
      all: "Alle",
      person: "Personen",
      family: "Familien",
      event: "Ereignissen",
      evidence: "Belege",
      source: "Quellen",
      story: "Geschichten",
      unlinked: "ohne Verweis",
    },
    searchPlaceholder: "Name, Titel oder Datei…",
    files: (count: number) => n(count, "Datei", "Dateien"),
    empty: "Im Stammbaum sind noch keine Fotos.",
    emptyFilter: "Keine Fotos passen zur Auswahl.",
    emptyMissing: "Alle Dateien sind da.",
    emptyUnused: "Alle Dateien im Ordner „medien“ hängen an einer Person, Familie oder Quelle oder kommen in einer Geschichte vor.",
    emptyRemote: "Kein Foto steht nur als Internetadresse im Stammbaum.",
    scanning: "Prüfe die Dateien…",
    scanFailed: (message: string) => `Die Dateien ließen sich nicht prüfen: ${message}`,
    desktopOnly: "Ob Dateien fehlen oder übrig sind, prüft die Desktop-App.",
    openPhoto: (name: string) => `Foto öffnen: ${name}`,
    more: (count: number) => `+ ${count} weitere`,
    use: {
      person: "Person",
      family: "Familie",
      event: (label: string) => label,
      evidence: (label: string) => (label ? `Beleg · ${label}` : "Beleg"),
      source: "Quelle",
      story: "Geschichte",
      other: "sonstige Angabe",
      unlinked: "Medien-Datensatz ohne Verweis",
    },
    familyOf: (names: string) => `Familie ${names}`,

    missingHint:
      "Diese Dateien stehen im Stammbaum, liegen aber nicht im Ordner der Datei – häufig nach einem Umzug von einem anderen " +
      "Rechner oder Programm. Such die Datei oder einen Ordner, in dem die Fotos liegen. Stemmly kopiert sie in den Ordner „medien“ " +
      "und passt die Verweise an.",
    searchFolder: "Ordner durchsuchen…",
    searchFolderTitle: "Sucht im gewählten Ordner und seinen Unterordnern nach Bildern und PDF-Dateien mit denselben Dateinamen",
    pickFolder: "Ordner mit den fehlenden Fotos wählen",
    folderResult: (found: number, total: number) =>
      found > 0
        ? `${found} von ${n(total, "fehlenden Datei", "fehlenden Dateien")} gefunden und in den Ordner „medien“ kopiert.`
        : total === 1
          ? "Im gewählten Ordner liegt die fehlende Datei nicht."
          : `Im gewählten Ordner liegt keine der ${total} fehlenden Dateien.`,
    copyFailed: (count: number, details: string) => `\n\n${n(count, "Datei ließ", "Dateien ließen")} sich nicht kopieren:\n${details}`,
    saveHint: "\n\nSpeichere den Stammbaum, damit die neuen Verweise erhalten bleiben.",
    outside: "liegt außerhalb des Stammbaum-Ordners und kann nicht angezeigt werden",
    copyIn: "In „medien“ kopieren",
    copyInTitle: "Kopiert die Datei in den Ordner „medien“ neben dem Stammbaum und passt den Verweis an",
    locate: "Datei suchen…",
    locateTitle: "Die Datei auswählen; Stemmly kopiert sie in den Ordner „medien“ und passt den Verweis an",
    removeRefs: "Verweis entfernen…",
    removeAsk: (name: string, count: number, inStory: boolean) =>
      `Verweis auf „${name}“ entfernen (${n(count, "Stelle", "Stellen")})?\n\nDie Angaben an Personen und Ereignissen bleiben, ` +
      "nur die Datei ist nicht mehr verknüpft. " +
      (inStory ? "In Geschichten entfällt das Bild mit seiner Bildunterschrift. " : "") +
      "Rückgängig mit Strg+Z.",
    relinked: (name: string) => `„${name}“ ist wieder verknüpft.`,
    removed: (name: string) => `Verweis auf „${name}“ entfernt. Rückgängig mit Strg+Z.`,
    actionFailed: (message: string) => `Das hat nicht geklappt: ${message}`,

    unusedHint:
      "Diese Dateien liegen im Ordner „medien“, hängen aber an keiner Person, Familie oder Quelle und kommen in keiner Geschichte vor. Ordne sie zu oder lass sie liegen – " +
      "Stemmly löscht keine Dateien.",
    assign: "Einer Person zuordnen…",
    assignTitle: "Wem gehört dieses Foto?",
    assigned: (name: string) => `Das Foto hängt jetzt an ${name}.`,
    reveal: "Im Ordner zeigen",

    remoteHint:
      "Diese Fotos stehen nur als Internetadresse im Stammbaum. Solche Adressen laufen oft ab (etwa bei MyHeritage). " +
      "„Jetzt sichern“ lädt sie in den Ordner „medien“ neben der Datei.",
    rescue: "Jetzt sichern",
    remoteDesktopOnly: "Sichern geht in der Desktop-App.",
  },
};
