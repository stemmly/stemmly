import { n } from "../plural";
import type { exchangeReceive as German } from "../de/exchange-receive";

export const exchangeReceive: typeof German = {
  exchangeReceive: {
    title: (sender: string) => (sender ? `Package from ${sender}` : "Package from an unknown sender"),
    unknownSender: "unknown",
    created: (date: string) => `created on ${date}`,
    messageLabel: "Message with the package",
    summaryLabel: "Contents of the package",
    statNew: (count: number) => n(count, "new person", "new people"),
    statAdditions: (count: number) => n(count, "addition", "additions"),
    statConflicts: (count: number) => n(count, "difference", "differences"),
    statUnchanged: (count: number) => n(count, "person with nothing new", "people with nothing new"),
    placeholders: (count: number) =>
      count === 1 ? "1 living person was only sent as a placeholder." : `${count} living people were only sent as placeholders.`,
    alreadyReceived: "You have already added this package once before.",
    refresh: "Recalculate preview",

    step: (current: number) => `Step ${current} of 2`,
    matchTitle: "Who is who?",
    matchIntro:
      "Stemmly is not sure whether these people are already in your family tree. " +
      "With “Yes”, new details are assigned to that person; with “No”, the person from the package counts as a new person. " +
      "After that you will see what is new in the package.",
    questionProgress: (current: number, total: number) => `Question ${current} of ${total}`,
    questionTitle: "Is this the same person?",
    inPackage: "In the package",
    inYourTree: "In your family tree",
    born: "Born",
    died: "Died",
    partner: "Partner",
    noValue: "no information",
    candidates: "Several people are possible. Which one could it be?",
    reasons: "What suggests a match:",
    yes: "Yes, the same person",
    no: "No, someone else",
    moreQuestions: (count: number) => (count === 1 ? "1 more question follows after these." : `${count} more questions follow after these.`),
    showInTree: "Show in my family tree",

    previewTitle: "What would you like to add?",
    previewIntro:
      "Checked details are added to your family tree; everything else stays as it is. " +
      "Where the two differ, your own entry stays unless you choose otherwise.",
    sectionNew: "New people",
    sectionNewHint: "These people are not in your family tree yet.",
    sectionAdditions: "Additions",
    sectionAdditionsHint: "New details about people you already have.",
    sectionConflicts: "Differences",
    sectionConflictsHint: "Here your family tree says something different from the package. Decide which one should apply.",
    acceptAll: "Accept all additions",
    rejectAll: "Deselect all",
    filterLabel: "Filter by name",
    filterPlaceholder: "Filter by name …",
    noMatches: "No one with this name",
    noMatchesText: "Nobody in the package matches the filter.",
    clearFilter: "Clear filter",
    filterScope: (count: number) => `${count} found – the buttons apply to these only.`,
    familyTag: "Family",
    newPersonLabel: (name: string) => `Add ${name} as a new person`,
    groupSelected: (selected: number, total: number) => `${selected} of ${total} selected`,
    expandAll: "Expand all",
    collapseAll: "Collapse all",
    previously: (mine: string) => `currently: ${mine}`,
    conflictTag: "Difference",
    yours: "Yours",
    theirs: "In the package",
    keepMine: "Keep mine",
    takeTheirs: "Use the one from the package",
    keepBoth: "Keep both",
    photoAlt: (what: string) => `Photo: ${what}`,
    morePhotos: (count: number) => n(count, "more photo", "more photos"),
    showMore: (count: number, rest: number) => (rest > count ? `Show ${count} more (of ${rest})` : `Show ${count} more`),
    emptyTitle: "The package contains nothing new for your family tree.",
    emptyText: "You already have everything that is in it.",

    provenance: (sender: string) => `Note where it came from (source “Information from ${sender}”)`,
    aiTitle: "Suggestions from the AI",
    aiProvenance: "Accepted details get the source “AI suggestion (unverified)”. Please check them against the original.",
    selected: (selected: number, total: number) => `${selected} of ${total} selected`,
    apply: (count: number) => (count === 1 ? "Add 1 detail" : `Add ${count} details`),
    applyIdle: "Add details",
    applying: "Adding …",
    confirmClose: "Close the package without adding anything? Your selection will be lost.",
    answerFirst: "Please answer the questions above first.",
    refreshFirst: "Please recalculate the preview first.",
    done: (accepted: number, sender: string, newPersons: number) =>
      `${n(accepted, "detail", "details")}${sender ? ` from ${sender}` : ""} added` +
      `${newPersons > 0 ? `, ${n(newPersons, "new person", "new people")}` : ""}. ` +
      "You can undo this with Ctrl+Z; remember to save.",
    failedMedia: (count: number) => (count === 1 ? "1 photo could not be saved." : `${count} photos could not be saved.`),
  },
};
