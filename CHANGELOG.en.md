# Changelog

What changes in Stemmly from version to version – described so that you can
follow it without technical knowledge. Deutsch: [CHANGELOG.md](CHANGELOG.md).

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
the version numbers follow [Semantic Versioning](https://semver.org/): the
first number goes up for major reworks, the second for new features, the third
for bug fixes. Your family tree file stays as it is with every update.

## [Unreleased]

## [1.3.0] – 2026-12-30

### New

- **Evidence at the event:** The scan of a certificate, the photo of a church
  register page or a PDF is now attached right to the citation it supports.
  The panel shows it next to the event; one click opens it in full size next
  to the transcribed text, with zoom and panning. “Add evidence…” takes a new
  file or one that is already in the family tree – so a page with several
  entries is stored only once.
- **PDF documents:** Besides pictures you can now add PDFs. They open in your
  usual PDF program and travel along when you share. Recipients of a change
  package with a PDF need Stemmly 1.3 or later.
- **Order in the media folder:** Under “Photos”, decide which folders new
  files go to and what they are called – by type and church register, say,
  with date, name and event in the file name. When you add a file you see the
  suggestion and can change it. “Sort media…” tidies up existing files: with
  a preview, without guessing when something is unclear, and with a way back.
  Without a rule everything stays as it was.
- **Evidence status:** “Check” → “Gaps” now also lists events without a
  source – birth/baptism, marriage and death/burial separately, even if the
  person already has a source. You can filter the list of people by it, too.
  If you like, the ancestor list states for each person what backs up their
  dates, and counts per generation how much rests on primary sources.
- **Delete a family:** When you edit a person, each family under “Partners and
  children” now has a bin icon. It dissolves the family; everyone in it is
  kept. Before that you see what would be lost, such as the marriage. “Check”
  → “Data errors” also finds families with only one person left and deletes
  them with one click.

### Changed

- Certificates and register pages attached to a citation no longer count as
  photos of the person: they are listed under “Documents and evidence”, no
  longer become the portrait by themselves and are left out of the photos in
  the family chronicle. The star still makes such a picture the primary photo.
- **Sharing without names in file names:** Exports, partial trees and change
  packages that protect living people give their files neutral names such as
  “datei-1a2b3c4d.jpg”.
- **Other people’s trees:** Facts that MyHeritage copied from someone else’s
  online tree are now labelled “someone else’s tree” instead of “primary”.
  Your file does not change.

### Fixed

- **Opening files from MyHeritage:** Some could not be opened and gave the
  message “Invalid GEDCOM line at the start of the file”. In long texts,
  MyHeritage occasionally splits an accented letter at the end of a line.
  Stemmly now puts it back together and suggests a new file when you save for
  the first time; the original is kept.
- **Filter “Best reliability below”:** Sources that MyHeritage writes without
  a valid rating counted as better than “primary”. They now count as not
  rated.
- **Sharing within the family:** When a change package brought a new
  citation, its picture was missing afterwards. It is now carried over.
- **Merging duplicate sources:** Pictures attached to the duplicate source are
  kept.
- **Photos in stories:** When you find a missing file under “Photos”, copy it
  into the “medien” folder or save photos from the internet, the story now
  shows the picture again, too. Until now the old link stayed there. Pictures
  that only appear in a story are listed in the overview and no longer count
  as “not used”.

## [1.2.0] – 2026-12-22

### New

- **Backup archive:** Before changes, the desktop app keeps copies of your
  family tree in the “Stemmly-Backups” folder next to the file – once a day
  before the first change, before risky actions (merging people, accepting
  change packages and AI suggestions, repairs, merging places) and when
  another program has changed the file. Older copies are thinned out: the
  last seven days, then one per week and one per month, about a year back.
  Under “More actions → Backups…” you see each copy with its number of people
  and the changes since, and can open it as a copy or restore it (the current
  state is backed up first). It can be turned off in the settings, with a
  safety notice.
- **Unconnected groups:** Under “Check → Data errors”, Stemmly shows people
  and families with no connection to the main part of the family tree –
  typical after an import or when a link got lost. The largest group comes
  first, with its size and names; a click opens the person. If you record a
  second family on purpose, mark it as “intentionally separate”. Godparents
  and witnesses count as connected. The import report also gives the number
  of such people.
- **Home person:** In the person panel, under “More actions”, you choose who
  is the starting point of your family tree. Stemmly starts there when you
  open the file, uses this person as the default for reports and the
  chronicle, and shows their ancestors’ Ahnentafel numbers (father 2, mother
  3, paternal grandfather 4 …). In the pedigree chart, the “Numbers” switch
  shows them on the cards. The home person is saved in the file, the same
  way Family Historian does it, and is taken over from Gramps. Without a
  choice, the first person in the file counts, as before.
- **Consistent spellings:** Under “Check”, the new “Spellings” tab shows all
  occupations, titles, religions, causes of death, education and origin
  entries with how often they occur. Stemmly suggests merging similar
  spellings such as “Tagelöhner” and “Taglöhner”; female forms such as
  “Lehrerin” are not treated as typos. Several values can be renamed at
  once, and a click on the count shows the people.
- **Find and replace:** From “More actions”, the command search or Ctrl+H you
  change a text across the whole family tree – in all entries or only in
  names, places, notes or sources, optionally whole words only or matching
  case. The preview shows every match before and after, and you untick what
  should stay. Dates, links between records and file paths are left alone.
  Both are a single step that can be undone, and the file is backed up first.
- **Check photos:** The new “Photos” area in the sidebar shows all photos and
  documents in your family tree at a glance, filtered by people, families,
  events or sources; clicking opens the photo for tagging, clicking a name
  opens the person. The desktop app also finds photos whose file is missing –
  after moving from another computer, for example. **Search a folder…** looks
  for them in a folder of your choice, including subfolders, and copies them
  into the “medien” folder; **Find file…** does it one at a time. Pictures in
  the “medien” folder that belong to nobody can be assigned with **Assign to a
  person…**, and photos stored only as an internet address are kept with
  **Save now**. Stemmly does not delete any files; it removes links to missing
  files only after asking.
- **Guard against data loss:** If many entries are suddenly missing when you
  save, a large part of the people for example, Stemmly asks first and makes
  a protected copy that is never deleted automatically.

### Changed

- The previous backups `.bak` to `.bak.4` (five sessions) are no longer
  made; existing ones stay where they are.
- If a backup copy cannot be made, Stemmly asks whether to save without a
  backup instead of cancelling the save.

### Fixed

- When saving internet photos, two different photos with the same file name
  (such as `image?id=1` and `image?id=2`) now get their own files. Before,
  the second one showed the picture of the first.
- The button for saving internet photos says “Save 1 photo” for a single
  photo instead of “Save 1 photos”.

## [1.1.0] – 2026-12-18

### New

- **Possible duplicates pointed out while adding people:** When you add a
  parent, partner or child who is probably already in your tree, Stemmly asks
  “Does this person already exist?” and shows the existing person’s dates,
  parents and partners. **Use this person** links them instead of creating a
  copy; **Create anyway** works as before. Stemmly looks at the given name
  and surname (also similar-sounding ones) and whether the age fits the
  relationship; a given name alone never triggers the hint.
- **Share part of the tree:** Send a relative just the part of your tree that
  concerns them – a person’s ancestors, a whole line (all descendants) or
  both, with spouses and siblings if you like, or based on a saved filter.
  The result is a ZIP file with the GEDCOM file and the photos in a “medien”
  folder that any family tree program can open, or a plain `.ged` file. A
  preview shows beforehand how many people and photos are included. You find
  it under a person’s “More actions” and in the “Family” area.
- **Calculate birth from age:** If a record only gives the age (“died on
  3 March 1850 aged 67”), Stemmly works out the date of birth – “between
  4 March 1782 and 3 March 1783”, or to the day (“calculated”) with months
  and days. The link “Calculate from age…” is below the date of birth; it
  can start from one of the person’s events, a marriage or any date, also
  in the Julian, Hebrew or French calendar. The age is noted at the event,
  so it stays clear where the date comes from.
- **Birthday and memorial calendar:** Your family’s anniversaries as a
  perpetual wall calendar (PDF, one month per page, A4 landscape) or as a
  calendar file (`.ics`) with dates that repeat every year, for your phone.
  You can choose everyone, the relatives of one person or a saved filter;
  birthdays, wedding anniversaries and anniversaries of death of deceased
  people are preselected, those of living people are only included if you
  want them. You find it under “Reports” → “Calendar…” and in Statistics
  under “Anniversaries”.

### Fixed

- **GEDZIP export:** The tree’s file name in the file header was treated like
  a photo – depending on where files were stored, the tree file ended up in
  the archive as well or was reported as a “missing photo”.

## [1.0.0] – 2026-12-17

The first stable version of Stemmly: your family tree, people and photos in a
GEDCOM file that belongs to you – no account, no cloud. It includes everything
from the three pre-releases; for an overview of all features, see
https://stemmly.app/en/features/. If you already use a pre-release, you will
be offered this version as an update (please reinstall the `.deb` and `.rpm`
packages by hand).

New since 1.0.0-beta.3:

### New

- **Ask an AI directly – with the provider of your choice:** besides Claude by
  Anthropic, you can now choose OpenAI, Google (Gemini), Mistral AI or any
  service with an OpenAI-compatible API, such as OpenRouter or an AI on your
  own computer (Ollama, LM Studio) – then the data does not leave your
  computer. You choose the model in the settings; each provider has its own
  key in the keychain.
- **AI programs other than Claude Desktop:** “Set up other MCP programs” shows
  the entry that lets any program with MCP support access the open family
  tree.
- **Advanced settings:** if you want to go further, switch them on under
  “Settings → General”. You can then choose research countries (the globe
  menu only shows matching archives) and add your own search sites with a
  search address. For the AI there are your own notes, adapted task texts and
  your own tasks – for all three ways. For Claude you can set the thinking
  effort, the number of web searches, a restriction to the search sites and a
  cost warning; for AI programs you can switch off individual tools (read
  only, say). Everything can be shared as a file, without API keys.

### Improved

- Settings are grouped into sections: General, Research, AI and – when
  switched on – Advanced.
- In a person's details, the globe button “Search online” fits fully into its
  row again; the button next to it is now simply called “In tree”.

## [1.0.0-beta.3] – 2026-12-16

### New

- **Research with AI (optional):** once switched on under “Settings → AI
  assistance”, an AI helps with a person: with a research plan, explaining
  inconsistencies, drafting a life story or reading an old record. Three
  routes: copy the excerpt into an AI chat of your choice and paste the answer
  back; ask Claude directly with your own Anthropic key (with a cost estimate
  first, the key is kept in the keychain); or let Claude Desktop access the
  open family tree through an extension. Living people are always anonymized.
  Suggestions never go straight into your family tree: you review them one by
  one like a package from your family, and accepted details get the source
  “AI suggestion (unverified)”.

### Fixed

- **Portraits in the family tree:** with the “Photos” switch, the family
  tree, pedigree and person list in the desktop app showed only initials
  instead of portraits. For the same reason, photos were missing from the
  family chronicle, change packages and GEDZIP files. Stemmly now reads
  photos in a way that every system allows.

### Good to know

- **Third preview version for trying out.** If you installed an earlier
  preview, please download this version from the release page and install
  it over the old one.
- **AI assistance** is switched off until you turn it on under “Settings”.
  On Linux, your own API key needs a system keychain (for example GNOME
  Keyring or KWallet).

## [1.0.0-beta.2] – 2026-12-16

### New

- **Family chronicle as a book:** the ancestors or descendants of a person
  become a print-ready book as PDF – with title page, table of contents,
  pedigree chart, one chapter per generation with portraits, life events,
  families, stories and photos, plus timeline, list of sources and indexes of
  names and places with page numbers. You choose what goes in, whether living
  people are protected, A4 or A5, and whether the book is bound double-sided.
  Find it under “Reports”.
- **Tag people in photos:** click a photo in the person panel – also a family
  photo such as the wedding picture – and draw a frame around a face, then
  choose the person. Stemmly suggests the partners and children of the
  family right away. Names can be shown on the photo, and the cut-out serves
  as the person's portrait. Frames can be moved and resized with the mouse
  or the arrow keys. Tags travel with the family exchange; you decide one by
  one whether to accept them. Cut-outs from MyHeritage are recognised.
- **Portraits in the family tree, pedigree and person list:** with the new
  “Photos” switch, every person shows their portrait – for tagged group
  photos the matching cut-out, without a photo their initials. Portraits are
  included when printing and in PDF and SVG exports.
- **Timeline:** a person's life as a timeline, with their age at every
  event. If you like, it also shows the births, marriages and deaths of
  parents, siblings, partners and children, and world events of the time –
  matching the countries the person lived in. For emigrants, the events
  before and after emigration differ. You find the timeline in the sidebar
  and for every person under “More actions”; it can be printed, saved as PDF
  or exported as SVG.
- **Search online:** the globe button next to a person starts a ready-filled
  search on FamilySearch, Find a Grave, GEDBAS, Matricula, Archion and other
  sites. The search opens in your browser; Stemmly itself sends nothing.
  People who are probably still alive get no search links. You choose which
  sites appear under “Settings”.
- **Open GEDCOM 7 files:** family trees in the newer GEDCOM 7 format (for
  example from newer versions of other programs) can now be opened. Stemmly
  converts them to its storage format GEDCOM 5.5.1 when opening and saves
  them as a new file; the original stays unchanged. Details that GEDCOM 5.5.1
  has no place for are kept in the file.
- **Photos from other programs:** photos stored as a separate media entry (as
  GEDCOM 7 and many programs do) now also appear with the person. Before,
  Stemmly only showed photos entered directly on the person.
- **Import GEDZIP files:** opening a GEDZIP file (`.gdz`, family tree and
  photos in one file) turns it into a new family tree: you choose where the
  new file goes, and the photos are placed in the “medien” folder next to it.
  Only images are imported; the notice afterwards names other files such as
  sound recordings. The GEDZIP file itself stays unchanged. Double-clicking a
  `.gdz` file opens it in Stemmly directly.
- **Share as GEDCOM 7 or GEDZIP:** “Copy for sharing” now lets you pick the
  format: GEDCOM 5.5.1 as before, GEDCOM 7, or GEDZIP (GEDCOM 7 with all
  photos in one file). Protection of living people and the other settings
  apply to every format. The notice afterwards names anything GEDCOM 7 no
  longer supports; missing photos stay in the file as references.
- **Pedigree chart and fan chart** can now be zoomed with the mouse wheel or
  two fingers and moved with the mouse, just like the family tree; “Center”
  brings everything back into view.
- **Start with a package:** if you do not have a family tree of your own yet,
  you can start a new one straight from a package sent by your family.
- **Stories:** text can now be bold and italic at the same time.
- **Events from Ancestry** such as military service now appear in the person
  view (before, they were only kept in the file).

### Improved

- **Map:** larger towns now appear in grey for orientation. If all places lie
  close together, the map no longer zooms in so far that only an empty area
  is visible.
- **Map:** in a narrow window or with the person panel open, the filter bar
  stays tidy, and the note at the top left no longer covers the “Main area |
  All places” buttons.

### Good to know

- **Second preview version for trying out.** Stemmly does not offer preview
  versions as updates: if you installed 1.0.0-beta.1, please download this
  version from the release page and install it over the old one. Please keep
  working with a copy of your file and report anything you notice.
- Windows and macOS still warn when you first open the app, because the
  packages are not yet registered with Microsoft and Apple; the
  [installation guide](https://stemmly.app/en/help/install/) shows how to
  continue.
- **Search online** sends name, years and places to a site only when you
  click it – nothing leaves your computer before that.

## [1.0.0-beta.1] – 2026-12-14

### New

- **View your family tree:** tree, pedigree and fan chart, a map of the places
  people lived, list of people, relationship calculator and statistics.
- **Edit:** people, events, sources and photos; dates such as “about 1880” can
  simply be typed in. Everything can be undone.
- **New family tree in four steps:** start with yourself, add your parents and
  grandparents, save.
- **Sample family** with 264 invented people to try things out.
- **Moving assistant** for family trees from MyHeritage, Ancestry, Gramps and
  other programs, including saving the photos.
- **Sharing within the family:** send your findings to relatives as a change
  package; the recipient decides item by item what to accept. Living people
  can be protected.
- **Stories** about people and families, with pictures.
- **Check:** find and fix data errors, possible duplicates and inconsistent
  place names.
- **Reports and export:** ancestor list, descendant list and family sheet as
  PDF, charts as PDF or SVG, a copy for sharing that protects living people.
- **German and English**, light and dark appearance, four font sizes.
- **Updates:** Stemmly tells you about new versions and installs them itself
  if you want (Windows, macOS, AppImage). You can turn the check off in the
  settings.

### Good to know

- **Pre-release for trying things out.** Please work with a copy of your file
  and report anything you notice. Windows and macOS show a warning the first
  time you open the app, because the packages are not yet registered with
  Microsoft and Apple; the
  [installation guide](https://stemmly.app/en/help/install/) explains how to
  continue.
- Your family tree is a GEDCOM file on your own computer. There is no user
  account, and Stemmly does not send it anywhere.
- Stemmly saves without loss: information the program does not know stays in
  the file.
