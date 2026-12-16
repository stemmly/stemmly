/** Familienchronik als Buch: Dialog und Texte im erzeugten PDF. */
export const chronicleTexts = {
  chronicleDialog: {
    title: "Familienchronik als Buch",
    open: "Familienchronik als Buch…",
    openTitle: "Ein druckfertiges Buch über Vorfahren oder Nachkommen als PDF",
    person: "Ausgangsperson",
    pickPerson: "Ausgangsperson wählen",
    scope: "Umfang",
    ancestors: "Vorfahren",
    descendants: "Nachkommen",
    generations: "Generationen",
    bookTitle: "Titel",
    contents: "Inhalt",
    pedigree: "Ahnentafel als Bildseite",
    stories: "Geschichten",
    photos: "Porträts und Fotos",
    notes: "Notizen",
    sources: "Quellenverzeichnis",
    timeline: "Zeitleiste der Ausgangsperson",
    nameIndex: "Namensregister",
    placeIndex: "Ortsregister",
    living: "Lebende Personen",
    livingAnonymize: "anonymisieren",
    livingRemove: "weglassen",
    livingKeep: "mit allen Angaben (nur für die Familie)",
    format: "Seitenformat",
    binding: "Für doppelseitigen Druck mit Bindung (Kapitel beginnen rechts, breiterer Innenrand)",
    preview: "Vorschau des Inhalts",
    stats: (persons: number, chapters: number, photos: number, sources: number) =>
      `${persons} ${persons === 1 ? "Person" : "Personen"} in ${chapters} ${chapters === 1 ? "Kapitel" : "Kapiteln"} · ${photos} ${photos === 1 ? "Foto" : "Fotos"} · ${sources} ${sources === 1 ? "Quelle" : "Quellen"}`,
    livingNote: (count: number, mode: "anonymize" | "remove" | "keep"): string =>
      count === 0
        ? ""
        : mode === "keep"
          ? `${count} lebende ${count === 1 ? "Person erscheint" : "Personen erscheinen"} mit allen Angaben – das Buch nur in der Familie weitergeben.`
          : mode === "remove"
            ? `${count} lebende ${count === 1 ? "Person ist" : "Personen sind"} weggelassen.`
            : `${count} lebende ${count === 1 ? "Person ist" : "Personen sind"} anonymisiert.`,
    rootLiving: "Die Ausgangsperson lebt vermutlich noch und würde weggelassen. Bitte „anonymisieren“ wählen oder eine andere Person.",
    morePersons: (n: number) => `… und ${n} weitere`,
    create: "Buch als PDF speichern",
    creating: (step: string) => `Buch wird erstellt… ${step}`,
    loadingImages: (done: number, total: number) => `Fotos ${done}/${total}`,
    layout: "Satz",
    failed: (message: string) => `Das Buch konnte nicht erstellt werden: ${message}`,
    fileName: (title: string) => title,
  },
  chronicleBook: {
    imprint: (date: string, persons: number) =>
      `Zusammengestellt am ${date} mit Stemmly. Dieses Buch enthält ${persons} ${persons === 1 ? "Person" : "Personen"}.`,
    imprintLiving: (mode: "anonymize" | "remove" | "keep"): string =>
      mode === "anonymize"
        ? "Zum Schutz lebender Personen sind ihre Namen und Daten weggelassen."
        : mode === "remove"
          ? "Lebende Personen sind zu ihrem Schutz nicht enthalten."
          : "Dieses Buch enthält Angaben zu lebenden Personen und ist nur für die Familie bestimmt.",
    imprintNumbering: (ancestors: boolean): string =>
      ancestors
        ? "Die Nummern folgen der Ahnentafel nach Kekulé: Der Vater einer Person mit der Nummer n hat die Nummer 2n, die Mutter 2n+1."
        : "Die Nummern folgen d'Aboville: 1.2.3 ist das dritte Kind des zweiten Kindes der Stammeltern.",
    imprintSources: "Hochgestellte Zahlen in eckigen Klammern verweisen auf das Quellenverzeichnis.",
    contents: "Inhalt",
    pedigree: "Ahnentafel",
    timeline: (name: string) => `Zeitleiste: ${name}`,
    sources: "Quellen",
    nameIndex: "Namensregister",
    placeIndex: "Ortsregister",
    number: (n: string) => `Nr. ${n}`,
    see: (n: string) => `siehe Nr. ${n} (Ahnenschwund)`,
    parents: "Eltern",
    father: "Vater",
    mother: "Mutter",
    and: " und ",
    occupation: "Beruf",
    marriage: "Heirat",
    partner: "Partner",
    with: (name: string) => `mit ${name}`,
    children: "Kinder",
    stories: "Geschichten",
    notes: "Notizen",
    photos: "Fotos",
    anonymized: "Angaben zu lebenden Personen sind geschützt.",
    colDate: "Datum",
    colEvent: "Ereignis",
    colAge: "Alter",
    page: (n: number) => String(n),
  },
};
