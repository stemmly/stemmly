import type { research as De } from "../de/research";
import { n } from "../plural";

export const research: typeof De = {
  researchView: {
    tabIssues: "Inconsistencies",
    tabGaps: "Gaps",
    tabIntegrity: "Integrity",
    tabDuplicates: "Duplicates",
    tabChanges: "Changes",
    tabTasks: "Tasks",
    showChecked: "show reviewed",
    rules: "Plausibility rules…",
    rulesTitle: "Turn rules on or off, adjust limits",
    issuesHint:
      "Contradictions in life dates (e.g. child born before the parents, mother under 12 or over 55 " +
      "at the birth). Imprecise dates only raise a finding when the contradiction is certain. " +
      "Cases that are known to be correct can be marked as “reviewed”.",
    noIssues: "No open inconsistencies. 🎉",
    severityError: "Error",
    severityWarning: "Notice",
    markOpenTitle: "Mark as open again",
    markCheckedTitle: "Mark as reviewed (hide)",
    markOpen: "↺ open",
    markChecked: "✓ reviewed",
    duplicatesHint:
      "People who were probably entered twice (similar-sounding names by Cologne phonetics, " +
      "matching life dates, places, parents and partners). Compare shows both side by side; " +
      "“Not a duplicate” hides a pair permanently.",
    minScore: "Minimum score",
    showIgnored: (count) => `Show ${n(count, "hidden pair", "hidden pairs")} again`,
    showIgnoredTitle: "Show pairs marked as “not a duplicate” again",
    noDuplicates: "No possible duplicates found. 🎉",
    scoreTitle: "Score",
    compare: "Compare…",
    notDuplicate: "Not a duplicate",
    integrityHint:
      "Invalid date values and errors in the links between records (ancestor loops, one-way links, " +
      "empty families, dangling references). Every repair can be undone (Ctrl+Z).",
    noIntegrity: "No integrity problems found. 🎉",
    invalidDates: "Invalid date values",
    fixAllDates: (count) => (count === 1 ? "Fix the 1 recognized date" : `Fix all ${count} recognized dates`),
    saveAsTitle: (suggestion) => `Save as ${suggestion}`,
    markAsTextTitle: "Mark as a date phrase (stays readable, is not evaluated as a date)",
    fixDate: "Fix",
    markAsText: "Mark as text",
    linksAndRecords: "Links and records",
    manualRepair: "fix by hand",
    noEntries: "No entries.",
  },
  placesPanel: {
    gazetteerFailed: (message) => `The gazetteer could not be loaded: ${message}`,
    coordsFormat: "Please enter as “latitude, longitude”, e.g. 51.894, 7.185 (copied from a map).",
    coordsOutOfRange: "Coordinates are outside the valid range.",
    filterPlaceholder: "Filter places…",
    onlyAll: "all places",
    onlyMissing: "without coordinates",
    onlySuggested: "with suggestion",
    modeLabel: "View",
    modeList: "List",
    modeTree: "Hierarchy",
    modeTreeTitle: "Country → region → county → place",
    summary: (places, withCoords) => `${n(places, "place", "places")} · ${withCoords} with coordinates`,
    loadingGazetteer: "Loading gazetteer…",
    suggestCoords: "Suggest coordinates",
    applyAllSure: (count) =>
      count === 1 ? "Apply the 1 confident suggestion" : `Apply all ${count} confident suggestions`,
    unify: "Unify spellings",
    unifyHint: "— same places with different spellings or incomplete details",
    mergeAll: (count) => (count === 1 ? "Merge 1 group" : `Merge all ${count}`),
    kindSpelling: "spelling",
    kindHistoric: "historical name",
    kindIncomplete: "incomplete",
    merge: "Merge",
    treePlaces: "Places",
    showInListTitle: (name) => `Show in the list: ${name}`,
    showInList: "show",
    colUsed: "Used",
    colCoords: "Coordinates",
    renameTitle: "Rename",
    removeCoordsTitle: "Remove coordinates",
    manualPlaceholder: "Latitude, longitude",
    alternativesTitle: (count) =>
      count === 1 ? "1 more place with the same name" : `${count} more places with the same name`,
    proposal: (sure, label) => `${sure ? "Suggestion" : "Guess"}: ${label}`,
    applyProposal: "apply",
    manual: "manual…",
  },
  sourcesView: {
    newSourceTitle: "New source",
    confirmDeleteCited: (title, count) =>
      count === 1
        ? `“${title}” is cited once. Delete the source and its citation?`
        : `“${title}” is cited ${count} times. Delete the source and all ${count} citations?`,
    confirmDelete: (title) => `Delete source “${title}”?`,
    filterPlaceholder: "Filter sources…",
    addSource: "+ New source",
    summary: (sources, repositories) =>
      `${n(sources, "source", "sources")} · ${n(repositories, "repository", "repositories")}`,
    possibleDuplicates: (count) => `⚠ ${n(count, "possible duplicate source", "possible duplicate sources")}`,
    duplicateEntry: (xref, citations) => `${xref} (${n(citations, "citation", "citations")})`,
    merge: "Merge",
    mergeTitle: (xref) => `Move citations to ${xref}, delete the rest`,
    citationCountTitle: "Number of citations",
    selectHint: (readOnly) => `Select a source on the left${readOnly ? "" : " or create a new one"}.`,
    fieldTitle: "Title",
    fieldAuthor: "Author / editor",
    fieldAbbreviation: "Short title",
    fieldPublication: "Publication",
    fieldText: "Text / description",
    repositories: "Repositories",
    repositoryNameTitle: "Name of the repository (applies to all sources in this repository)",
    callNumber: "Call number",
    unlinkTitle: "Remove link",
    linkExisting: "Link an existing repository…",
    newRepositoryPlaceholder: "… or new repository",
    citedBy: (count) => `Cited in (${count})`,
    notCited: "This source is not cited anywhere yet.",
  },
  tasksTab: {
    summary: (open, done) => `${open} open · ${done} done`,
    showDone: "show completed",
    hint:
      "Tasks are created in a person’s detail panel. They are stored as GEDCOM notes “Task: …” or “Done: …” " +
      "and so remain readable in other programs.",
    empty: (showDone) => `No ${showDone ? "" : "open "}tasks.`,
    doneTitle: "done",
  },
  changesTab: {
    rangeYesterday: "since yesterday",
    range7: "last 7 days",
    range30: "last 30 days",
    rangeYear: "last year",
    rangeAll: "all",
    kindPerson: "Person",
    kindFamily: "Family",
    kindSource: "Source",
    kindRepository: "Repository",
    kindNote: "Note",
    kindMedia: "Media",
    rangeTitle: "Period",
    changeDates: "Set change date (CHAN) when editing",
    changeDatesTitle:
      "Set the GEDCOM change date (CHAN) on modified records when editing. Turn off if files need to be compared byte for byte.",
    hint:
      "Recently changed people, families and sources. Based on the GEDCOM change date " +
      "({chan}); where it is missing, the MyHeritage date ({upd}) is used.",
    empty: "No changes in this period.",
  },
  rulesDialog: {
    title: "Plausibility rules",
    defaultValue: (value) => `Default ${value}`,
    reset: "Restore defaults",
    hint: (shared) =>
      `${shared ? "Changes apply to everyone who edits this tree." : "Changes apply to this tree."} ` +
      "Imprecise dates only raise a finding when the contradiction is certain.",
  },
};
