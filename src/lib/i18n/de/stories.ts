/** Texte der Oberfläche: Geschichten (Ansicht, Lese- und Schreibdialog, Abschnitt im Seitenpanel). */
import { n } from "../plural";

export const storiesTexts = {
  storiesView: {
    write: "Geschichte schreiben",
    /** Tooltip: für wen die neue Geschichte geschrieben wird. */
    writeFor: (name: string) => `Geschichte zu ${name} schreiben`,
    writeNoPerson: "Wähle zuerst eine Person aus.",
    filterLabel: "Geschichten durchsuchen",
    filterPlaceholder: "Suchen …",
    listLabel: "Alle Geschichten",
    summary: (count: number) => n(count, "Geschichte", "Geschichten"),
    summaryFiltered: (shown: number, count: number) => `${shown} von ${n(count, "Geschichte", "Geschichten")}`,
    noMatches: "Keine Treffer",
    noMatchesText: "Keine Geschichte passt zu dieser Suche.",
    clearFilter: "Suche leeren",
    emptyTitle: "Noch keine Geschichten",
    emptyText:
      "Halte fest, was in keiner Urkunde steht: Erinnerungen, Anekdoten und Erzählungen – mit Fotos, zu einer Person oder einer Familie.",
    emptyReadOnly: "Sobald jemand Geschichten aufschreibt, erscheinen sie hier.",
    ideasTitle: "Womit anfangen?",
    ideas: [
      "Wie haben sich die Großeltern kennengelernt?",
      "Was wurde bei Familienfesten immer wieder erzählt?",
      "Woher stammt ein Erbstück – und wer hat es weitergegeben?",
    ],
    /** Die neue Geschichte gehört zur gerade gewählten Person. */
    writeTarget: (name: string) => `Die Geschichte wird bei ${name} abgelegt.`,
  },
  storyDialog: {
    /** Knopf im Seitenpanel und Befehl der Palette. */
    write: "Geschichte schreiben",
    writeCommand: "Geschichte schreiben …",
    /** Einladung im Seitenpanel, solange es keine Geschichte gibt. */
    panelInvite: "Halte Erinnerungen und Erzählungen zu dieser Person fest.",
    familyBadge: "Familie",
    newTitle: "Neue Geschichte",
    editTitle: "Geschichte bearbeiten",
    /** „zu Jonas Wegener“ bzw. „zur Familie Jonas Wegener und Sarah Hofmann“. */
    aboutPerson: "zu",
    aboutFamily: "zur Familie",
    and: "und",
    owner: "Gehört zu",
    ownerFamily: (names: string) => `Familie ${names}`,
    fieldTitle: "Titel",
    titlePlaceholder: "z. B. Die Überfahrt nach Amerika",
    titleMissing: "Bitte gib der Geschichte einen Titel.",
    fieldBody: "Text der Geschichte",
    bodyPlaceholder: "Erzähle, wie es war …",
    toolbar: "Formatierung",
    bold: "Fett",
    italic: "Kursiv",
    heading: "Zwischenüberschrift",
    list: "Aufzählung",
    quote: "Zitat",
    photo: "Foto einfügen",
    /** Platzhalter, wenn ohne Auswahl formatiert wird. */
    boldSample: "fetter Text",
    italicSample: "kursiver Text",
    mode: "Schreiben oder Vorschau",
    modeWrite: "Schreiben",
    modePreview: "Vorschau",
    preview: "Vorschau",
    previewEmpty: "Hier siehst du, wie deine Geschichte aussehen wird.",
    hint:
      "Formatieren geht auch beim Tippen: **fett**, *kursiv*, „## “ vor einer Zwischenüberschrift, „- “ vor einem Listenpunkt, „> “ vor einem Zitat; eine Leerzeile beginnt einen neuen Absatz.",
    photosTitle: "Foto auswählen",
    photosEmpty: "Hier hängen noch keine Fotos.",
    photoHint: "Der Text in den eckigen Klammern ist die Bildunterschrift.",
    addPhoto: "Neues Foto hinzufügen …",
    insertPhotoNamed: (name: string) => `Foto „${name}“ einfügen`,
    photoMissing: "Foto nicht gefunden",
    noText: "Diese Geschichte hat noch keinen Text.",
    askDiscard: "Der Text ist noch nicht gespeichert. Änderungen verwerfen?",
    askDelete: (title: string) => `Geschichte „${title}“ wirklich löschen?`,
  },
};
