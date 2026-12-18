/** Geburtstags- und Gedenkkalender (PLAN-ERWEITERUNGEN 13): Texte des Dialogs und des PDFs. */
import { n } from "../plural";

export const calendarTexts = {
  calendarDialog: {
    open: "Geburtstags- und Gedenkkalender…",
    openShort: "Kalender…",
    title: "Geburtstags- und Gedenkkalender",
    intro: "Die Jahrestage deiner Familie – als Kalender zum Aufhängen (PDF, ein Monat je Seite) oder als Kalenderdatei fürs Telefon (.ics).",
    people: "Personen",
    all: "Alle im Stammbaum",
    relatives: "Verwandte von",
    relativesHint: "Blutsverwandte mit ihren Ehepartnern",
    byFilter: "Gespeicherter Filter",
    chooseFilter: "– Filter wählen –",
    otherPerson: "Andere Person…",
    pickPerson: "Person wählen",
    content: "Inhalt",
    living: "Geburts- und Hochzeitstage lebender Personen",
    familyOnly: "Nur für die Familie: Geburtstage Lebender gehören nicht ins Internet. Gib den Kalender nur an Verwandte weiter.",
    memorial: "Gedenktage Verstorbener",
    births: "Geburtstage",
    marriages: "Hochzeitstage",
    deaths: "Todestage",
    calendarTitle: "Titel",
    defaultTitle: (name: string) => `Familienkalender ${name}`.trim(),
    preview: "Vorschau",
    count: (total: number, living: number) =>
      `${n(total, "Termin", "Termine")}${living > 0 ? `, davon ${living} von Lebenden` : ""}`,
    next: "Die nächsten Termine:",
    none: "Keine Termine – es zählen nur Ereignisse mit genauem Tag.",
    savePdf: "PDF speichern…",
    saveIcs: "Kalenderdatei (.ics)…",
    filterIcs: "Kalenderdatei",
    donePdf: "Kalender gespeichert.",
    doneIcs: (count: number) => `Kalenderdatei mit ${n(count, "Termin", "Terminen")} gespeichert. Öffne sie mit deinem Kalender, um die Termine zu übernehmen.`,
    failed: (msg: string) => `Der Kalender konnte nicht gespeichert werden: ${msg}`,
    // PDF
    and: " und ",
    more: (count: number) => `… und ${count} weitere`,
    legend: "Schwarz: Geburtstag   ·   * Geburtstag (verstorben)   ·   oo Hochzeitstag   ·   † Todestag",
    familyOnlyFooter: "Nur für die Familie",
  },
};
