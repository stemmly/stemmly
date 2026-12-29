import type { dialogs as De } from "../de/dialogs";
import { n } from "../plural";

export const dialogs: typeof De = {
  dialogsCommon: {
    roles: {
      owner: "Owner",
      editor: "Editor",
      viewer: "Viewer",
    },
    loadFailed: "Loading failed.",
    pdfFailed: (message: string) => `Could not create the PDF: ${message}`,
    creatingPdf: "Creating PDF…",
    useHome: "Home person",
    useHomeTitle: (name) => `Choose ${name} (home person)`,
    savePdf: "Save PDF",
    sources: "Sources",
    livingPeople: "Living people",
    defaultFileBase: "family-tree",
  },

  reportDialog: {
    title: "Reports",
    kindLabel: "Report",
    kinds: {
      ancestors: "Ancestor list (Ahnentafel)",
      descendants: "Descendant list (d'Aboville)",
      family: "Family group sheet",
      list: "List of people (filter)",
    },
    withSpouse: (name: string | undefined) => `with ${name ?? "unknown"}`,
    parentsOption: (heading: string, parents: string[], xref: string | undefined) =>
      `${heading}: ${parents.join(" and ") || xref}`,
    listTitle: (filterName: string | undefined) =>
      filterName !== undefined ? `List of people: ${filterName}` : "List of people",
    fileFallback: "Report",
    pdfFooter: (title: string, date: string) => `${title} · created ${date}`,
    people: "People:",
    person: "Person:",
    family: "Family",
    noFamily: "no family recorded",
    sourcesAsFootnotes: "Sources as footnotes",
    evidence: "Evidence status",
    evidenceTitle: "Shows for each person what backs up birth, marriage and death, plus an overview by generation at the end",
    anonymizeTitle: "As in the privacy export: names without dates, places, or notes",
    anonymize: "Anonymize living people",
    choosePerson: (withFamily: boolean) => `Please choose a person${withFamily ? " with a family" : ""}.`,
    entries: (count: number) => n(count, "entry", "entries"),
    print: "Print",
    pickerTitle: "Person for the report",
    emptyTitle: "No report yet",
    pickPerson: "Choose person…",
  },

  shareDialog: {
    heading: (name: string) => `Share “${name}”`,
    userNotFound: "No user is registered with this email.",
    alreadyOwner: "This person is already the owner.",
    inviteFailed: "Inviting failed.",
    changeFailed: "Changing failed.",
    saveFailed: "Saving failed.",
    revokeAsk: (email: string) => `Remove access for ${email}?`,
    removeFailed: "Removing failed.",
    emailPlaceholder: "User’s email",
    roleLabel: "Role",
    roleOf: (email: string) => `Role of ${email}`,
    membersHeading: "People with access",
    noMembers: "Not shared with anyone yet",
    noMembersText: "Invite someone by email above — to view only or to edit with you.",
    invite: "Invite",
    inviteHint: "The person must already have an account. Viewers can see the tree, editors can also save changes.",
    seesLivingTitle: "If unchecked, this person sees living relatives only in anonymized form",
    seesLiving: "sees living people",
    revoke: "Remove access",
    privacyHeading: "Privacy for viewers",
    privacyHint:
      "Viewers without “sees living people” only get a redacted version of the tree, older versions, and photos. Editors always see everything.",
    modeSurname: "anonymize, keep surname",
    modeReplace: "anonymize as “Living person”",
    modeFull: "name only, without dates and places",
    modeRemove: "hide completely",
    livingIfYounger: "considered living if younger than",
    yearsNoDeath: "years (and no death recorded)",
  },

  exportDialog: {
    title: "Export GEDCOM",
    intro:
      "Creates a copy for sharing (e.g. with relatives or other programs). The open file remains unchanged.",
    websiteTitle: (base: string) => `${base} family tree`,
    failed: (message: string) => `Export failed: ${message}`,
    suffixSubset: "-subtree",
    suffixCopy: "-copy",
    suffixShare: "-shared",
    people: "People",
    allPeople: "All people",
    subsetInfo: (size: number, total: number) =>
      `Subtree with ${size} of ${total} people; families, sources, and notes unrelated to these people are left out.`,
    detected: (count: number) => `${count} detected`,
    livingRule: (year: number) =>
      `A person counts as living if they have no death or burial and were, or could have been, born after ${year} (estimated from parents, children, partners, and marriage).`,
    livingAnonymize: "Anonymize (recommended)",
    livingAnonymizeHint: "Name “Living person” + surname, no dates or places; relationships are kept.",
    livingRemove: "Remove completely",
    livingKeep: "Leave unchanged",
    more: "More options",
    alsoRemove: "Also remove",
    photoLinks: "Photo references",
    format: "Format",
    formatGedcom551: "GEDCOM 5.5.1 (.ged)",
    formatGedcom551Hint: "Read by almost every program",
    formatGedcom7: "GEDCOM 7 (.ged)",
    formatGedcom7Hint: "The new standard; not every program reads it yet",
    formatGedzip: "GEDZIP (.gdz)",
    formatGedzipHint: "GEDCOM 7 and the photos together in one file",
    suffixGedcom7: "-gedcom7",
    gedcom7Done: (lost: string[]) =>
      "The copy was saved in GEDCOM 7." + (lost.length ? ` Left out because GEDCOM 7 does not support it: ${lost.join(", ")}.` : ""),
    gedzipDone: (photos: number, missing: number, lost: string[]) =>
      `The GEDZIP file was saved ${photos === 0 ? "without photos" : `with ${n(photos, "photo", "photos")}`}.` +
      (missing === 0 ? "" : ` ${n(missing, "file was missing or too large", "files were missing or too large")} and ${missing === 1 ? "is" : "are"} only referenced.`) +
      (lost.length ? ` Left out because GEDCOM 7 does not support it: ${lost.join(", ")}.` : ""),
    lost: {
      submissions: (count: number) => n(count, "submission (SUBN)", "submissions (SUBN)"),
      embeddedMedia: (count: number) => n(count, "image embedded in the file", "images embedded in the file"),
      sex: (count: number) => `${n(count, "sex value", "sex values")} other than M, F, X, U`,
    },
    websiteHeading: "Share as a website",
    websiteHint: "A single HTML file with a name index and search, for sharing or uploading — always without living people",
    website: "As website (HTML)…",
    export: "Export…",
  },

  printDialog: {
    title: "Print / PDF",
    footer: (date: string, fileName: string) => `As of ${date} · ${fileName} · created with Stemmly`,
    titleField: "Title",
    paper: "Paper size",
    orientation: "Orientation",
    auto: "Automatic",
    portrait: "Portrait",
    landscape: "Landscape",
    tile: "Split into a poster of A4 pages (with crop marks for joining them)",
    withFooter: "Footer with date and file name",
    posterInfo: (pages: number, cols: number, rows: number, paper: string) =>
      `${pages} A4 pages (${cols} × ${rows}) make up one ${paper} poster.`,
    sheetInfo: (paper: string, landscape: boolean) => `One ${paper} sheet${landscape ? ", landscape" : ""}.`,
    nameSize: (points: string, small: boolean) =>
      `Names will be about ${points} pt in size${small ? " — rather small, choose a larger format" : ""}.`,
  },

  versionsDialog: {
    heading: (name: string) => `Versions of “${name}”`,
    downloadFailed: "Download failed.",
    restoreAsk: (version: number, date: string, unsaved: boolean) =>
      `Restore version ${version} (${date})?\n\n` +
      "It will be saved as a new version; the current version stays in the history." +
      (unsaved ? "\n\nUnsaved changes in the app will be lost." : ""),
    savedByOther: "The tree has been saved by someone else in the meantime. Please reload the tree and try again.",
    restoreFailed: "Restoring failed.",
    hint:
      "Every saved version is kept (the last 50, plus one per day for 90 days). Restoring creates a new version — nothing is lost.",
    none: "No versions saved yet",
    noneText: "As soon as you save the tree, every version will appear here.",
    colVersion: "Version",
    colSaved: "Saved",
    colChanges: "Changes",
    colActions: "Actions",
    current: "current",
    initial: "Initial version",
    downloadTitle: "Download this version as .ged",
    restore: "Restore",
  },

  conflictDialog: {
    title: "Changed at the same time",
    kinds: {
      INDI: "Person",
      FAM: "Family",
      SOUR: "Source",
      REPO: "Repository",
      NOTE: "Note",
      OBJE: "Media",
      HEAD: "File header",
    },
    changes: {
      unchanged: "unchanged",
      changed: "changed",
      added: "newly added",
      deleted: "deleted",
    },
    intro: "Someone else has saved the tree since you opened it.",
    autoMerged: (theirs: number, mine: number) =>
      `${n(theirs, "change of theirs", "changes of theirs")} and ${mine} of yours, made to other records, will be merged automatically.`,
    choose: (count: number) =>
      `You have both changed ${count === 1 ? "one record" : `${count} records`} — please choose a version for each.`,
    allMine: "My version everywhere",
    allTheirs: "Their version everywhere",
    mine: "My version",
    theirs: "Their version",
    hint:
      "If changes belong together (e.g. a new child and their family), choose the same side for both. Any broken links will then show up under “Check → Data errors”.",
    mergeAndSave: "Merge and save",
  },

  treesView: {
    title: "My family trees",
    lead: "Your own trees and those shared with you.",
    newTree: "Start a new family tree",
    upload: "Upload GEDCOM",
    openFailed: "Opening failed.",
    invalidGedcom: "The file is not a valid GEDCOM file.",
    deleteAsk: (name: string) => `Really delete the tree “${name}”? This cannot be undone.`,
    deleteLabel: (name: string) => `Delete “${name}”`,
    deleteFailed: "Deleting failed.",
    leaveAsk: (name: string) => `Give up your access to “${name}”?`,
    leaveFailed: "Leaving failed.",
    none: "No family tree yet",
    noneText: "Start with yourself, or upload a GEDCOM file (.ged), for example an export from another program.",
    dropHint: "You can also simply drag a GEDCOM file into this window.",
    meta: (version: number, date: string) => `Version ${version} · last changed ${date}`,
    sharedBy: (email: string) => `· shared by ${email}`,
    share: "Share",
    leaveTitle: "Give up access",
    leave: "Leave",
  },

  loginView: {
    title: "Stemmly",
    wrongCredentials: "Incorrect email or password.",
    emailTaken: "This email is already registered.",
    invalidInput: "Please enter a valid email and a password (at least 8 characters).",
    serverUnreachable: "Cannot reach the server.",
    loginIntro: "Sign in to manage your family trees.",
    registerIntro: "Create a new account.",
    email: "Email",
    password: "Password",
    passwordHint: "At least 8 characters.",
    login: "Sign in",
    register: "Sign up",
    noAccount: "No account yet?",
    hasAccount: "Already have an account?",
  },

  stateMessages: {
    problemsAsk: (count: number, list: string) =>
      `The file contains ${n(count, "problem", "problems")}:\n\n${list}\n\nSave anyway?`,
    serverProblemsAsk: (list: string) => `The file contains problems:\n\n${list}\n\nSave anyway?`,
    saveCancelled: "Saving canceled.",
    saveCancelledConflict: "Saving canceled — your changes have not been saved yet.",
    saveFailed: (message: string) => `Saving failed: ${message}`,
    saveFailedNetwork: "Saving failed (network error).",
    repairedAsk:
      "Damaged accented letters and special characters in the file were repaired when it was opened.\n\n" +
      "Save as a new file? The original will then remain unchanged.\n" +
      "(“No” overwrites the original; it is backed up to the “Stemmly-Backups” folder first.)",
    convertedAsk: (encoding: string) =>
      `The file was encoded as ${encoding} and will now be saved as UTF-8.\n\n` +
      "Save as a new file? The original will then remain unchanged.\n" +
      "(“No” overwrites the original; it is backed up to the “Stemmly-Backups” folder first.)",
    stale: "Conflict: The tree has been changed in the meantime. Please reload — unsaved changes will be lost.",
    merged: (theirs: number, conflicts: number) =>
      "The tree was changed by someone else in the meantime. Merged and saved: " +
      `${theirs === 1 ? "one of their changes" : `${theirs} of their changes`} applied` +
      (conflicts ? `, ${n(conflicts, "conflict", "conflicts")} resolved as you chose.` : "."),
    externalChangeAsk:
      "The file has been changed outside the app since it was opened.\n\n" +
      "Overwrite it with the version in the app anyway? " +
      "(The version on disk is backed up to the “Stemmly-Backups” folder first.)",
    reloadFailed: (message: string) => `Reloading failed: ${message}`,
    signedOut: "You are no longer signed in. Please sign in again.",
  },

  localFile: {
    discardAsk: "There are unsaved changes. Discard them and open another file?",
    gedzipDone: (tree: string, photos: number, skipped: number, from?: string) =>
      `The GEDZIP file was imported as the new family tree “${tree}”${from ? ` (converted from ${from})` : ""}. ` +
      (photos === 0 ? "It contained no photos." : `${n(photos, "photo was", "photos were")} imported.`) +
      (skipped === 0 ? "" : ` ${n(skipped, "file was", "files were")} not imported (not an image or PDF, too large or missing from the archive).`) +
      " The GEDZIP file itself stays unchanged.",
    gedzipErrors: {
      notZip: "This file is not a GEDZIP file.",
      tooLarge: "The GEDZIP file is too large.",
      tooManyEntries: "The GEDZIP file contains too many files.",
      treeMissing: "The GEDZIP file contains no family tree (gedcom.ged is missing).",
    },
  },

  desktopDialogs: {
    openGedcom: "Open GEDCOM file",
    filterGedcomOrGramps: "GEDCOM, GEDZIP or Gramps file",
    filterGedcom: "GEDCOM file",
    filterGedzip: "GEDZIP (family tree with photos)",
    pickImages: "Choose photos",
    pickMedia: "Choose photos or documents",
    filterMedia: "Images and PDF",
    filterImages: "Images",
    saveAsUtf8: "Save as UTF-8 file",
    saveAs: "Save as",
    saveNewTree: "Save new family tree as",
    openPackage: "Open package",
    savePackage: "Save package as",
    filterPackage: "Stemmly package",
  },

  settingsState: {
    loadFailed: (message: string) => `Could not load the settings: ${message}`,
    saveFailed: (message: string) => `Could not save the settings: ${message}`,
    corrupt: "The settings file is damaged and will be replaced the next time it is saved.",
  },

  pdfExport: {
    defaultTitle: "Family tree",
    tile: (label: string, row: number, rows: number, col: number, cols: number) =>
      `Part ${label} (row ${row}/${rows}, column ${col}/${cols})`,
  },

  reportPdf: {
    page: (page: number, pages: number) => `Page ${page} of ${pages}`,
  },

  geo: {
    attribution: "Base map: Natural Earth · Place data: GeoNames (CC BY 4.0)",
    gazetteerNotFound: (status: number) => `Gazetteer not found (HTTP ${status})`,
  },
};
