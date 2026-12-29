import type { migrationTexts as German } from "../de/migration";
import { n } from "../plural";

export const migrationTexts: typeof German = {
  moveWizard: {
    title: "Move to Stemmly",
    stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
    steps: { origin: "Origin", download: "Download", file: "File", save: "Location", photos: "Photos", done: "Done" },
    next: "Next",
    back: "Back",

    // Step 1: origin
    originTitle: "Where are you coming from?",
    originText: "Choose where your family tree lives today. Stemmly then takes you here step by step.",
    originGroup: "Current provider or program",
    origins: { myheritage: "MyHeritage", ancestry: "Ancestry", gramps: "Gramps", other: "Another program" },
    originHints: {
      myheritage: "myheritage.com",
      ancestry: "ancestry.com",
      gramps: "Gramps XML or GEDCOM",
      other: "GEDCOM file (.ged)",
    },
    originSafe: "Your family tree stays unchanged with your current provider – Stemmly works with a copy.",

    // Step 2: download
    downloadTitle: "Download your family tree",
    downloadText: {
      myheritage: "This is how you get your family tree out of MyHeritage as a file:",
      ancestry: "This is how you get your family tree out of Ancestry as a file:",
      gramps: "This is how you get your family tree out of Gramps as a file:",
      other: "This is how you get your family tree out of your current program as a file:",
    },
    guide: {
      myheritage: [
        "Sign in at myheritage.com.",
        "Open the “Family tree” menu and choose “Manage Trees”.",
        "Next to the tree you want, choose “Export to GEDCOM”.",
        "Leave the option to include photos turned on.",
        "Click “Begin the export”. As soon as the file is ready, MyHeritage offers it for download (you may get an email with the link).",
      ],
      ancestry: [
        "Sign in at ancestry.com.",
        "Open “Trees” and choose your tree.",
        "Open “Tree Settings”.",
        "On the right, under “Manage your tree”, click “Export tree”.",
        "Wait until the file has been created, then click “Download your GEDCOM file”.",
      ],
      gramps: [
        "In Gramps, open the “Family Trees” menu.",
        "Choose “Make Backup…” or “Export…”.",
        "Save as Gramps XML (.gramps) or as GEDCOM – Stemmly reads both.",
      ],
      other: [
        "In your current program, look for “Export” and choose “GEDCOM” (file extension .ged).",
        "If you are asked for a character encoding, choose UTF-8.",
      ],
    },
    asOf: "As of December 2026; the labels there may differ slightly.",
    openGuide: "Open the official guide",
    openGuideFailed: (url: string) => `The browser could not be opened. You can find the guide at ${url}`,
    noteLabel: "Important:",
    myheritageNote:
      "The file contains the photos as web addresses that expire after a while. " +
      "So finish the move soon – Stemmly downloads the photos in the “Photos” step.",
    ancestryOwner: "Only the owner of the tree can export it.",
    ancestryNote:
      "The file contains no photos or documents. You have to download those from Ancestry one by one; " +
      "later you can add them to the people in Stemmly.",
    grampsNote: "With Gramps XML, media objects are currently not carried over.",

    // Step 3: open the file
    fileTitle: "Open the file",
    fileText: "Choose the file you downloaded. Stemmly only reads it – the file itself is not changed.",
    pick: "Choose the downloaded file…",
    pickOther: "Choose another file…",
    reading: "Reading the file…",
    reportTitle: "Move report",
    reportCounts: (persons: number, families: number, sources: number) =>
      `${n(persons, "person", "people")}, ${n(families, "family", "families")}, ${n(sources, "source", "sources")}`,
    reportEmpty: "The file contains no people. Maybe it is not the right one?",
    reportOrigin: (name: string) => `Origin: ${name}`,
    reportCreatedWith: (program: string) => `Created with: ${program}`,
    originMismatch: (detected: string, chosen: string) =>
      `The file seems to come from ${detected}, not from ${chosen}. That is fine – Stemmly reads it just the same.`,
    originNotRecognized: (chosen: string) =>
      `Stemmly finds no markers of ${chosen} in the file. That is fine as long as it is the right file.`,
    converted: (encoding: string) => `The character encoding ${encoding} is converted to UTF-8 so that accented letters and special characters are correct.`,
    repaired: "Some accented letters or special characters in the file were damaged. Stemmly repairs them as far as possible.",
    convertedGramps: "The Gramps file is converted to the GEDCOM format. Media objects are currently not carried over.",
    convertedGedcom7: (version: string) =>
      `The file uses the newer format ${version} and is converted to GEDCOM 5.5.1, which Stemmly saves. Details without a counterpart are kept as vendor-specific data.`,
    remotePhotos: (count: number) =>
      count === 1
        ? "1 photo is still on the internet and will be saved in a moment."
        : `${count} photos are still on the internet and will be saved in a moment.`,
    noPhotos: (entries: number) => `This file contains no photos (${n(entries, "photo entry", "photo entries")} without a file).`,
    noPhotosAncestry: "With Ancestry, you download the photos one by one and add them in Stemmly later.",
    entriesWithoutFile: (entries: number) => `${n(entries, "photo entry has", "photo entries have")} no file.`,
    localPhotos: (count: number) =>
      `${n(count, "photo points", "photos point")} to files on your computer. ` +
      "Stemmly shows them if they are in the folder of your family tree or below it.",
    invalidDates: (count: number) =>
      count === 1
        ? "Stemmly cannot read 1 date – it is kept and will be listed under “Check\u00a0→\u00a0Data errors” later."
        : `Stemmly cannot read ${count} dates – they are kept and will be listed under “Check\u00a0→\u00a0Data errors” later.`,
    linkProblems: (count: number) =>
      `${n(count, "link", "links")} between people and families ${count === 1 ? "looks" : "look"} unusual – ` +
      "you will find that under “Check\u00a0→\u00a0Data errors” later, too.",
    living: (count: number) =>
      `${n(count, "person is", "people are")} probably still living. Their data stays on your computer; when you share, you can protect it.`,
    vendorKept: (example: string) => `Details that Stemmly does not know${example} are kept in the file.`,
    vendorExampleFrom: (origin: string, tag: string) => ` (e.g. from ${origin}: ${tag})`,
    vendorExample: (tag: string) => ` (e.g. ${tag})`,
    notGedcom:
      "This is not a family tree file that Stemmly can read. Choose the downloaded file with the extension .ged (for Gramps also .gramps).",
    readFailed: (message: string) => `The file could not be read: ${message}`,

    // Step 4: location
    saveTitle: "Where should your family tree live?",
    saveText: "Your family tree is saved as a single file on your computer. You decide where.",
    saveFacts: {
      media: "Stemmly puts photos in the “medien” folder next to it.",
      backup: "When you save, Stemmly keeps a backup copy.",
      original: (name: string) => `The downloaded file “${name}” stays unchanged where it is.`,
    },
    saveAction: "Choose location…",
    saving: "Creating your family tree…",
    saveSamePath: "Please choose a different name or folder – the downloaded file should stay unchanged.",
    saveFailed: (message: string) => `The family tree could not be created: ${message}`,

    // Step 5: save photos
    photosTitle: "Save photos",
    photosText: (count: number) =>
      (count === 1 ? "1 photo is still on the internet. " : `${count} photos are still on the internet. `) +
      "Stemmly downloads them to the “medien” folder next to your family tree, so you keep them when the links expire.",
    photosStart: "Save photos now",
    photosLater: "Later",
    photosLaterHint: "You can also do this later: the top bar keeps offering “Save photos”.",
    photosProgress: (done: number, total: number) => `${done} of ${total}`,
    photosProgressLabel: "Progress of saving the photos",
    photosRunning: "Downloading photos…",
    photosDone: (count: number) => `${n(count, "photo", "photos")} saved`,
    photosSaved: "Your family tree has been saved with the new references.",
    photosFailed: (count: number) => `${n(count, "photo", "photos")} could not be downloaded:`,
    photosFailedHint:
      "If the links have expired, only a fresh export helps: download your family tree from your current provider again and restart the move.",
    photosRetry: "Try again",
    photosSaveFailed: (message: string) => `The photos have been downloaded, but the family tree has not been saved yet: ${message}`,
    photosError: (message: string) => `The photos could not be saved: ${message}`,

    // Step 6: done
    doneTitle: "All done!",
    doneText: (persons: number, fileName: string) =>
      `Your family tree with ${n(persons, "person", "people")} now lives on your computer as “${fileName}”.`,
    donePhotos: (count: number) => `${n(count, "photo is", "photos are")} saved in the “medien” folder.`,
    donePhotosOpen: (count: number) =>
      `${n(count, "photo is", "photos are")} still on the internet. Catch up soon with “Save photos” in the top bar, before the links expire.`,
    doneAncestryPhotos: "To add photos from Ancestry: open a person, choose “Edit”, then “Add photo or document…”.",
    nextTitle: "Worth doing next",
    nextTree: "View the family tree",
    nextCheck: "Check data errors and duplicates",
    nextCheckText: "Tidy up unreadable details and people entered twice.",
    nextPlaces: "Clean up places",
    nextPlacesText: "Make the spellings of places consistent.",
  },
};
