import type { photosTexts as De } from "../de/photos";
import { n } from "../plural";

export const photosTexts: typeof De = {
  photosView: {
    hint: "All photos and documents in the family tree. Click a photo to open it; there you can tag the people on it. PDF documents open in your default app.",
    tabsLabel: "Photos",
    tabs: {
      all: "All",
      missing: "File missing",
      unused: "Not used",
      remote: "From the internet",
    },
    kindsLabel: "Show photos of",
    kinds: {
      all: "All",
      person: "People",
      family: "Families",
      event: "Events",
      evidence: "Evidence",
      source: "Sources",
      story: "Stories",
      unlinked: "unlinked",
    },
    searchPlaceholder: "Name, title or file…",
    files: (count: number) => n(count, "file", "files"),
    empty: "There are no photos in the family tree yet.",
    emptyFilter: "No photos match the selection.",
    emptyMissing: "All files are there.",
    emptyUnused: "Every file in the “medien” folder belongs to a person, family or source, or appears in a story.",
    emptyRemote: "No photo is stored only as an internet address.",
    scanning: "Checking the files…",
    scanFailed: (message: string) => `The files could not be checked: ${message}`,
    desktopOnly: "The desktop app checks whether files are missing or left over.",
    openPhoto: (name: string) => `Open photo: ${name}`,
    more: (count: number) => `+ ${count} more`,
    use: {
      person: "Person",
      family: "Family",
      event: (label: string) => label,
      evidence: (label: string) => (label ? `Evidence · ${label}` : "Evidence"),
      source: "Source",
      story: "Story",
      other: "other entry",
      unlinked: "media record without a link",
    },
    familyOf: (names: string) => `Family ${names}`,

    missingHint:
      "These files are listed in the family tree but are not in the file's folder – often after moving from another computer " +
      "or program. Find the file, or a folder that contains the photos. Stemmly copies them into the “medien” folder and " +
      "updates the links.",
    searchFolder: "Search a folder…",
    searchFolderTitle: "Looks in the chosen folder and its subfolders for pictures and PDF files with the same file names",
    pickFolder: "Choose the folder with the missing photos",
    folderResult: (found: number, total: number) =>
      found > 0
        ? `Found ${found} of ${n(total, "missing file", "missing files")} and copied them into the “medien” folder.`
        : total === 1
          ? "The missing file is not in the chosen folder."
          : `None of the ${total} missing files is in the chosen folder.`,
    copyFailed: (count: number, details: string) => `\n\n${n(count, "file", "files")} could not be copied:\n${details}`,
    saveHint: "\n\nSave the family tree to keep the new links.",
    outside: "is outside the family tree's folder and cannot be shown",
    copyIn: "Copy into “medien”",
    copyInTitle: "Copies the file into the “medien” folder next to the family tree and updates the link",
    locate: "Find file…",
    locateTitle: "Choose the file; Stemmly copies it into the “medien” folder and updates the link",
    removeRefs: "Remove link…",
    removeAsk: (name: string, count: number, inStory: boolean) =>
      `Remove the link to “${name}” (${n(count, "place", "places")})?\n\nThe entries on people and events stay; ` +
      "only the file is no longer linked. " +
      (inStory ? "In stories, the picture is removed together with its caption. " : "") +
      "Undo with Ctrl+Z.",
    relinked: (name: string) => `“${name}” is linked again.`,
    removed: (name: string) => `Removed the link to “${name}”. Undo with Ctrl+Z.`,
    actionFailed: (message: string) => `That did not work: ${message}`,

    unusedHint:
      "These pictures are in the “medien” folder but do not belong to any person, family or source and do not appear in a story. Assign them or leave " +
      "them – Stemmly does not delete files.",
    assign: "Assign to a person…",
    assignTitle: "Whose photo is this?",
    assigned: (name: string) => `The photo now belongs to ${name}.`,
    reveal: "Show in folder",

    remoteHint:
      "These photos are stored only as an internet address. Such addresses often expire (for example on MyHeritage). " +
      "“Save now” downloads them into the “medien” folder next to the file.",
    rescue: "Save now",
    remoteDesktopOnly: "Saving works in the desktop app.",
  },
};
