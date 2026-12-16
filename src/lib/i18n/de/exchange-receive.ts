/** Austausch in der Familie: Texte der Oberfläche (receive) — Durchsicht eines geöffneten Pakets. */
import { n } from "../plural";

export const exchangeReceive = {
  exchangeReceive: {
    // Kopf
    title: (sender: string) => (sender ? `Paket von ${sender}` : "Paket von unbekannt"),
    unknownSender: "unbekannt",
    created: (date: string) => `vom ${date}`,
    messageLabel: "Nachricht zum Paket",
    summaryLabel: "Inhalt des Pakets",
    statNew: (count: number) => n(count, "neue Person", "neue Personen"),
    statAdditions: (count: number) => n(count, "Ergänzung", "Ergänzungen"),
    statConflicts: (count: number) => n(count, "Abweichung", "Abweichungen"),
    statUnchanged: (count: number) => n(count, "Person ohne Neuigkeiten", "Personen ohne Neuigkeiten"),
    placeholders: (count: number) =>
      count === 1
        ? "1 lebende Person wurde nur als Platzhalter mitgeschickt."
        : `${count} lebende Personen wurden nur als Platzhalter mitgeschickt.`,
    alreadyReceived: "Dieses Paket hast du schon einmal übernommen.",
    refresh: "Vorschau neu berechnen",

    // Schritt 1: Zuordnung
    step: (current: number) => `Schritt ${current} von 2`,
    matchTitle: "Wer ist wer?",
    matchIntro:
      "Bei diesen Personen ist Stemmly nicht sicher, ob sie schon in deinem Stammbaum stehen. " +
      "Bei „Ja“ werden neue Angaben dieser Person zugeordnet, bei „Nein“ gilt die Person aus dem Paket als neue Person. " +
      "Danach siehst du, was das Paket Neues enthält.",
    questionProgress: (current: number, total: number) => `Frage ${current} von ${total}`,
    questionTitle: "Ist das dieselbe Person?",
    inPackage: "Im Paket",
    inYourTree: "In deinem Stammbaum",
    born: "Geboren",
    died: "Gestorben",
    partner: "Partner",
    noValue: "keine Angabe",
    candidates: "Mehrere Personen kommen in Frage. Welche könnte es sein?",
    reasons: "Das spricht dafür:",
    yes: "Ja, dieselbe Person",
    no: "Nein, jemand anderes",
    moreQuestions: (count: number) => (count === 1 ? "Danach folgt noch 1 weitere Frage." : `Danach folgen noch ${count} weitere Fragen.`),
    showInTree: "In meinem Stammbaum zeigen",

    // Schritt 2: Vorschau
    previewTitle: "Was möchtest du übernehmen?",
    previewIntro:
      "Angehakte Angaben kommen in deinen Stammbaum, alles andere bleibt, wie es ist. " +
      "Bei Abweichungen bleibt deine Angabe stehen, solange du nichts anderes wählst.",
    sectionNew: "Neue Personen",
    sectionNewHint: "Diese Personen gibt es in deinem Stammbaum noch nicht.",
    sectionAdditions: "Ergänzungen",
    sectionAdditionsHint: "Neue Angaben zu Personen, die du schon hast.",
    sectionConflicts: "Abweichungen",
    sectionConflictsHint: "Hier steht bei dir etwas anderes als im Paket. Entscheide, was gelten soll.",
    acceptAll: "Alle Ergänzungen annehmen",
    rejectAll: "Alles abwählen",
    filterLabel: "Nach Namen filtern",
    filterPlaceholder: "Nach Namen filtern …",
    noMatches: "Keine Person mit diesem Namen",
    noMatchesText: "Im Paket passt niemand zum Filter.",
    clearFilter: "Filter zurücksetzen",
    filterScope: (count: number) => `${count} gefunden – die Knöpfe gelten nur für diese.`,
    familyTag: "Familie",
    newPersonLabel: (name: string) => `${name} als neue Person übernehmen`,
    groupSelected: (selected: number, total: number) => `${selected} von ${total} ausgewählt`,
    expandAll: "Alle aufklappen",
    collapseAll: "Alle einklappen",
    previously: (mine: string) => `bisher: ${mine}`,
    conflictTag: "Abweichung",
    yours: "Bei dir",
    theirs: "Im Paket",
    keepMine: "Meine behalten",
    takeTheirs: "Die aus dem Paket übernehmen",
    keepBoth: "Beide behalten",
    photoAlt: (what: string) => `Foto: ${what}`,
    morePhotos: (count: number) => n(count, "weiteres Foto", "weitere Fotos"),
    showMore: (count: number, rest: number) => (rest > count ? `${count} weitere anzeigen (von ${rest})` : `${count} weitere anzeigen`),
    emptyTitle: "Das Paket enthält nichts Neues für deinen Stammbaum.",
    emptyText: "Alles, was darin steht, hast du schon.",

    // Fußleiste
    provenance: (sender: string) => `Herkunft vermerken (Quelle „Mitteilung von ${sender}“)`,
    aiTitle: "Vorschläge der KI",
    aiProvenance: "Übernommene Angaben erhalten die Quelle „KI-Vorschlag (ungeprüft)“. Bitte prüfe sie am Original.",
    selected: (selected: number, total: number) => `${selected} von ${total} ausgewählt`,
    apply: (count: number) => n(count, "Angabe übernehmen", "Angaben übernehmen"),
    applyIdle: "Angaben übernehmen",
    applying: "Wird übernommen …",
    confirmClose: "Paket schließen, ohne etwas zu übernehmen? Deine Auswahl geht dabei verloren.",
    answerFirst: "Beantworte zuerst die Fragen oben.",
    refreshFirst: "Berechne zuerst die Vorschau neu.",
    done: (accepted: number, sender: string, newPersons: number) =>
      `${n(accepted, "Angabe", "Angaben")}${sender ? ` von ${sender}` : ""} übernommen` +
      `${newPersons > 0 ? `, ${n(newPersons, "neue Person", "neue Personen")}` : ""}. ` +
      "Mit Strg+Z kannst du das rückgängig machen; vergiss nicht zu speichern.",
    failedMedia: (count: number) => (count === 1 ? "1 Foto konnte nicht gespeichert werden." : `${count} Fotos konnten nicht gespeichert werden.`),
  },
};
