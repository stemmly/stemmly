import type { chronicleTexts as De } from "../de/chronicle";

export const chronicleTexts: typeof De = {
  chronicleDialog: {
    title: "Family chronicle as a book",
    open: "Family chronicle as a book…",
    openTitle: "A print-ready book about ancestors or descendants as PDF",
    person: "Starting person",
    pickPerson: "Choose starting person",
    scope: "Scope",
    ancestors: "Ancestors",
    descendants: "Descendants",
    generations: "Generations",
    bookTitle: "Title",
    contents: "Contents",
    pedigree: "Pedigree chart page",
    stories: "Stories",
    photos: "Portraits and photos",
    notes: "Notes",
    sources: "List of sources",
    timeline: "Timeline of the starting person",
    nameIndex: "Index of names",
    placeIndex: "Index of places",
    living: "Living people",
    livingAnonymize: "anonymize",
    livingRemove: "leave out",
    livingKeep: "with all details (family only)",
    format: "Page size",
    binding: "For double-sided printing with binding (chapters start on the right, wider inner margin)",
    preview: "Preview of the contents",
    stats: (persons, chapters, photos, sources) =>
      `${persons} ${persons === 1 ? "person" : "people"} in ${chapters} ${chapters === 1 ? "chapter" : "chapters"} · ${photos} ${photos === 1 ? "photo" : "photos"} · ${sources} ${sources === 1 ? "source" : "sources"}`,
    livingNote: (count, mode) =>
      count === 0
        ? ""
        : mode === "keep"
          ? `${count} living ${count === 1 ? "person appears" : "people appear"} with all details – share the book only within the family.`
          : mode === "remove"
            ? `${count} living ${count === 1 ? "person is" : "people are"} left out.`
            : `${count} living ${count === 1 ? "person is" : "people are"} anonymized.`,
    rootLiving: "The starting person is probably alive and would be left out. Please choose “anonymize” or another person.",
    morePersons: (n) => `… and ${n} more`,
    create: "Save book as PDF",
    creating: (step) => `Creating the book… ${step}`,
    loadingImages: (done, total) => `photos ${done}/${total}`,
    layout: "layout",
    failed: (message) => `The book could not be created: ${message}`,
    fileName: (title) => title,
  },
  chronicleBook: {
    imprint: (date, persons) => `Compiled on ${date} with Stemmly. This book contains ${persons} ${persons === 1 ? "person" : "people"}.`,
    imprintLiving: (mode) =>
      mode === "anonymize"
        ? "To protect living people, their names and details are left out."
        : mode === "remove"
          ? "Living people are not included, for their protection."
          : "This book contains details of living people and is meant for the family only.",
    imprintNumbering: (ancestors) =>
      ancestors
        ? "Numbers follow the Ahnentafel system: the father of person n is 2n, the mother 2n+1."
        : "Numbers follow d'Aboville: 1.2.3 is the third child of the second child of the founders.",
    imprintSources: "Numbers in square brackets refer to the list of sources.",
    contents: "Contents",
    pedigree: "Pedigree chart",
    timeline: (name) => `Timeline: ${name}`,
    sources: "Sources",
    nameIndex: "Index of names",
    placeIndex: "Index of places",
    number: (n) => `No. ${n}`,
    see: (n) => `see no. ${n} (pedigree collapse)`,
    parents: "Parents",
    father: "Father",
    mother: "Mother",
    and: " and ",
    occupation: "Occupation",
    marriage: "Marriage",
    partner: "Partner",
    with: (name) => `to ${name}`,
    children: "Children",
    stories: "Stories",
    notes: "Notes",
    photos: "Photos",
    anonymized: "Details of living people are protected.",
    colDate: "Date",
    colEvent: "Event",
    colAge: "Age",
    page: (n) => String(n),
  },
};
