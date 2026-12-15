import type { exchangeCommon as German } from "../de/exchange-common";

export const exchangeCommon: typeof German = {
  exchangeCommon: {
    needTree: "Open your family tree first – the package will then be compared with it.",
    stale: "Your family tree has changed in the meantime. Please recalculate the preview.",
    readOnly: "You only have read access to this family tree and cannot import anything.",
    mailSubject: (sender: string) => (sender ? `Family tree: news from ${sender}` : "Family tree: news for you"),
    mailBody: (fileName: string) =>
      `Hello,\n\nattached is what I have found for our family tree (file “${fileName}”).\n\n` +
      "What to do next: open the file with Stemmly. You will see every piece of information on its own and decide for yourself what to add to your family tree.\n\n" +
      "Stemmly is free: https://stemmly.app/\n\nBest regards",
    pendingPackage: "A package is waiting: open your family tree and Stemmly will show you what it contains.",
    pendingNoTree: "No family tree of your own yet?",
    startFromPackage: "Start with this package",
    startFromPackageTitle: "Creates a new, empty family tree and shows you what the package contains",
    newTreeFileName: "Family tree",
    errors: {
      notZip: "This file is not a Stemmly package.",
      tooLarge: "The package is too large.",
      tooManyEntries: "The package contains too many files.",
      manifestMissing: "This file is not a Stemmly package (the table of contents is missing).",
      manifestInvalid: "The package is damaged (the table of contents cannot be read).",
      unknownFormat: "This file is not a Stemmly package.",
      newerVersion: "The package was created with a newer version of Stemmly. Please update Stemmly.",
      treeMissing: "The package is damaged (the family tree data is missing).",
      treeNotUtf8: "The package is damaged (the family tree data cannot be read).",
      mediaPath: "The package contains a file with a name that is not allowed and was not opened.",
      mediaType: "The package contains a file that is not an image and was not opened.",
      mediaMissing: "The package is incomplete (a photo is missing).",
      mediaChecksum: "The package is damaged (a photo was altered).",
      empty: "The package does not contain any people.",
    },
  },
};
