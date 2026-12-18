/** Homepage texts in English. Same shape as the German master (`de.ts`). */
import type { Messages } from "./de";

export const en: Messages = {
  meta: {
    siteName: "Stemmly",
    /** Suffix in the page title of the home page. */
    homeTitle: "Stemmly – free family tree software for Windows, Mac and Linux",
    description:
      "Free family tree program for Windows, macOS and Linux. No account and no cloud: your data stays on your computer. Open source, in German and English.",
  },
  nav: {
    label: "Main navigation",
    features: "Features",
    download: "Download",
    demo: "Online demo",
    help: "Help",
    learn: "Know-how",
    project: "Project",
    support: "Support",
    menu: "Menu",
    skip: "Skip to content",
    language: "Language",
    otherLanguage: "Deutsch",
    /** Hint for visitors whose browser is set to the other language. */
    languageHint: "Diese Seite gibt es auch auf Deutsch.",
    languageHintAction: "Zu Deutsch wechseln",
    home: "Stemmly – go to the home page",
  },
  footer: {
    tagline: "Your family tree – in a file that belongs to you.",
    product: "Program",
    projectHeading: "Project",
    legal: "Legal",
    sourceCode: "Source code on GitHub",
    changelog: "Changes",
    issues: "Report a problem",
    codeSigning: "Code signing policy",
    imprint: "Legal notice",
    privacy: "Privacy",
    noTracking: "This site works without cookies, without tracking and without fonts or scripts from other servers.",
    license: "Stemmly is free software under the Apache License 2.0.",
  },
  common: {
    download: "Download",
    tryDemo: "Try it online",
    learnMore: "Learn more",
    allFeatures: "All features",
    external: "(opens another website)",
    screenshotOf: (what: string) => `Screenshot: ${what}`,
  },
  home: {
    heroTitle: "Your family tree – in a file that belongs to you.",
    heroLead:
      "Stemmly is a free family tree program for Windows, macOS and Linux. No account, no cloud, no subscription: your data stays on your computer.",
    heroNote: "Free and open source · German and English",
    heroShot: "the family tree of the fictional sample family Wegener",
    principlesTitle: "Three things you can rely on",
    principles: [
      {
        title: "Your data stays with you",
        text: "Your family tree is a file on your computer. There is no user account, and Stemmly does not send it to us – and to others only when you explicitly ask it to.",
      },
      {
        title: "An open format",
        text: "Stemmly works directly with GEDCOM, the standard that virtually every family tree program can read. You can switch at any time.",
      },
      {
        title: "Free and open",
        text: "Stemmly is free and will stay free – without ads and without tracking. The source code is public, so anyone can see what the program does.",
      },
    ],
    highlightsTitle: "What you can do with Stemmly",
    highlights: [
      {
        id: "tree",
        title: "See who belongs to whom",
        text: "Family tree, pedigree and fan chart show your family at a glance. The map shows where your ancestors lived.",
        shot: "fan chart of the invented sample family",
      },
      {
        id: "edit",
        title: "Easy to fill in",
        text: "Start with yourself, then add your parents and grandparents. Dates such as “about 1880” can simply be typed in. Everything can be undone.",
        shot: "a person with photo, events and family",
      },
      {
        id: "research",
        title: "Get further with your research",
        text: "Stemmly shows where details are still missing, collects your research tasks and opens ready-filled searches on archives such as Matricula or FamilySearch with one click. If you like, an AI can help – living people stay protected.",
        shot: "the gaps in the sample family's tree, grouped by kind",
      },
      {
        id: "family",
        title: "Together with your family",
        text: "Send your findings to relatives as a package, for example by email. They decide item by item what to add to their family tree. Living people can be protected when you do.",
        shot: "the dialog for sending findings to relatives",
      },
      {
        id: "stories",
        title: "Stories, not just dates",
        text: "Write down what would otherwise be lost: memories, anecdotes, letters. With pictures, about one person or the whole family.",
        shot: "a story with a picture",
      },
      {
        id: "chronicle",
        title: "A chronicle to give as a gift",
        text: "Your family tree becomes a print-ready book about ancestors or descendants – with pedigree chart, portraits, stories, photos and indexes.",
        shot: "the “Family chronicle as a book” dialog with a preview of the contents",
      },
      {
        id: "move",
        title: "Move, step by step",
        text: "The moving assistant takes you from MyHeritage, Ancestry or another program to Stemmly. It saves photos from MyHeritage before their links expire.",
        shot: "the moving assistant with the choice of your current provider",
      },
    ],
    audienceTitle: "For getting started – and for everyone who likes to be thorough",
    audience: [
      {
        title: "If you are just starting out",
        items: [
          "“New family tree” wizard in four steps",
          "Sample family to try things out",
          "Large text and dark appearance if you like",
          "Notices in plain language instead of technical terms",
          "Moving help from MyHeritage, Ancestry and other programs",
        ],
      },
      {
        title: "If you have been researching for a long time",
        items: [
          "Sources with repository, call number and citation",
          "Gaps and research tasks for the whole family tree",
          "Check: data errors, possible duplicates, inconsistent place names",
          "Ancestor list (Ahnentafel numbering), descendant list and family group sheet as PDF",
          "GEDCOM 7 and GEDZIP – and lossless saving: details from other programs are kept",
          "Advanced settings: research countries, your own search sites, your own instructions for the AI",
        ],
      },
    ],
    learnTitle: "Good to know",
    learnLead: "Short answers to common questions about family trees, file formats and privacy.",
    closingTitle: "Try it out",
    closingText: "In the online demo you can look around a fictional family – without installing anything.",
  },
  features: {
    title: "Features",
    lead: "Everything Stemmly can do today – and what it cannot do yet.",
    groups: [
      {
        title: "Viewing",
        items: [
          { title: "Family tree", text: "Ancestors above, descendants below. One click puts a different person in the middle." },
          { title: "Pedigree and fan chart", text: "The pedigree shows up to eight generations, the fan chart up to seven – also as PDF or SVG for printing." },
          { title: "Map", text: "Places of birth, marriage and death on a map, filtered by period and type of event." },
          { title: "Relationship", text: "“How is Karl related to Mia?” – Stemmly names the relationship and shows the path." },
          { title: "Timeline", text: "A person's life as a timeline with their age at every event – if you like, with parents, siblings and children and with the world events of the time." },
          { title: "Statistics and anniversaries", text: "Life expectancy, common names and places, “on this day … years ago” and the birthdays of the coming days." },
          { title: "List of people with filters", text: "Everyone in a table. Saved filters choose whom you want to see – by name, period, generation or your own tags such as “mother's line”." },
        ],
      },
      {
        title: "Entering and editing",
        items: [
          { title: "People, events, families", text: "Birth, baptism, marriage, occupation, residence and much more – with place, date and source." },
          { title: "Dates the way you write them", text: "“3 April 1984”, “about 1880”, “between 1850 and 1860”: Stemmly understands them and stores them in the standard form. If the source only gives an age, Stemmly works out the date of birth." },
          { title: "Photos", text: "Pictures are kept in a folder next to your file. Stemmly copies them there and shows them with the person." },
          { title: "Tag people in photos", text: "Draw a frame around a face and choose the person. Names can be shown on the photo, and the cut-out becomes the portrait – in the family tree too, if you like." },
          { title: "Stories", text: "Longer texts with headings and pictures, about people and families." },
          { title: "Undo and backups", text: "Every step can be undone. Before the first save of a session, Stemmly makes a backup copy and keeps the last five." },
        ],
      },
      {
        title: "Sharing with your family",
        items: [
          { title: "Change packages", text: "A file with your findings and photos. The recipient sees every suggestion and accepts or declines it." },
          { title: "Protecting living people", text: "When you share, living people can be anonymized or removed completely if you wish." },
          { title: "Share part of the tree", text: "Just the part of your tree that concerns a relative – ancestors, a whole line or both, with spouses and photos. As a ZIP file that any family tree program can open." },
          { title: "Copy for sharing", text: "An export as a GEDCOM file – also in the new GEDCOM 7 or as GEDZIP with all photos; if you like, only part of the family and without notes, photos or sources." },
          { title: "Family website", text: "A single HTML file with a name index and search, with deceased people only." },
        ],
      },
      {
        title: "Researching",
        items: [
          { title: "Find gaps", text: "Who is still missing a birth, whose parents are unknown? Stemmly lists the gaps in the whole family tree, grouped by kind." },
          { title: "Research tasks", text: "Note with a person what still needs doing. Stemmly collects all open tasks in one place." },
          { title: "Sources", text: "Archives, church records and certificates with call number, citation and reliability." },
          { title: "Search online", text: "One click opens a ready-filled search on FamilySearch, Find a Grave, Matricula, Archion, GEDBAS and other sites – in your browser. You can choose research countries and add your own search sites. Stemmly itself sends nothing, and there are no search links for living people." },
          { title: "Research with AI (optional)", text: "Research plan, reading help for old records, draft of a life story. Through a chat of your choice, with your own API key (for Claude, say) or from AI programs such as Claude Desktop. Living people stay protected, and you review every suggestion." },
        ],
      },
      {
        title: "Checking and tidying up",
        items: [
          { title: "Finding inconsistencies", text: "A child born before the parents? Stemmly points it out and remembers what you have reviewed. Checking rules and limits can be adjusted." },
          { title: "Fixing data errors", text: "Unreadable dates and broken links between people and families – repaired with one click, and every repair can be undone." },
          { title: "Possible duplicates", text: "Similar-sounding names with matching dates are suggested and can be merged. Stemmly already points it out while you add someone who is probably in your tree." },
          { title: "Clean up places", text: "Spot different spellings of the same place and make them consistent in one step." },
          { title: "Tracking changes", text: "Which people, families and sources changed recently – since yesterday, in the last few days or in the last year." },
        ],
      },
      {
        title: "Reports and printouts",
        items: [
          { title: "Ancestor list, descendant list, family group sheet", text: "As PDF, with stories and sources if you like." },
          { title: "Family chronicle as a book", text: "A print-ready book about ancestors or descendants – with table of contents, pedigree chart, portraits, stories, photos and indexes, in A4 or A5." },
          { title: "Charts", text: "Family tree, pedigree, fan chart and timeline as vector PDF from A4 to A0." },
        ],
      },
      {
        title: "Getting started and moving",
        items: [
          { title: "New family tree in four steps", text: "A wizard asks about you, your parents and grandparents – and your tree has its beginning." },
          { title: "Sample family", text: "A fictional family to try things out before you enter your own." },
          { title: "Moving help", text: "From MyHeritage, Ancestry, Gramps or another program: instructions for downloading, a moving report on people, photos and special cases, and photos from MyHeritage are saved before their links expire." },
        ],
      },
      {
        title: "Technology and privacy",
        items: [
          { title: "Lossless saving", text: "Unchanged entries stay the same, character for character. Details that Stemmly does not know are kept." },
          { title: "Old and new files", text: "Files in older character encodings (ANSEL, ANSI, UTF-16), Gramps files and the new GEDCOM 7 including GEDZIP can be opened as well." },
          { title: "No internet needed", text: "Stemmly does not need a connection. On its own, the program only asks GitHub about updates – and that can be turned off." },
          { title: "Updates", text: "Stemmly tells you about new versions and installs them itself if you want. Every update is signed." },
          { title: "Advanced settings", text: "For those who want to go further: research countries, your own search sites, your own instructions and tasks for the AI – shareable as a file with family or a society." },
          { title: "Easy to use", text: "With mouse or keyboard – Ctrl+K (⌘K on a Mac) opens the search for people and commands. Large text and dark appearance if you like." },
        ],
      },
    ],
    notYetTitle: "What Stemmly cannot do (yet)",
    notYetLead: "So that you know where you stand:",
    notYet: [
      "No app for phones or tablets.",
      "No automatic matching with online archives or other people’s family trees – but ready-made archive searches with one click.",
      "No simultaneous editing over the internet in the desktop app. Instead, there is sharing by change package – and, for experienced users, a server you can run yourself.",
    ],
  },
  download: {
    title: "Download Stemmly",
    lead: "Free, no sign-up. For Windows, macOS and Linux.",
    version: (version: string, date: string) => `Version ${version}, ${date}`,
    forYou: "For your computer",
    primary: {
      windows: "Download for Windows",
      macos: "Download for macOS",
      linux: "Download for Linux (AppImage)",
    },
    mobile: "Stemmly is available for Windows, macOS and Linux. On a phone or tablet you can look around in the online demo.",
    allTitle: "All downloads",
    columns: { system: "System", file: "File", size: "Size", note: "Note" },
    systems: {
      windows: "Windows 10 and 11",
      macos: "macOS 13.3 or later",
      linux: "Linux",
      linuxDeb: "Linux (Debian, Ubuntu, Mint)",
      linuxRpm: "Linux (Fedora, openSUSE)",
    },
    notes: {
      windows: "Installs without administrator rights.",
      macos: "For Intel and Apple processors.",
      appimage: "Make it executable and run it. Updates itself.",
      deb: "Install it with your system’s package manager.",
      rpm: "Install it with your system’s package manager.",
    },
    megabytes: (mb: string) => `${mb} MB`,
    checksums: "Checksums (SHA256SUMS)",
    releaseNotes: "What is new in this version?",
    olderVersions: "All versions on GitHub",
    pendingTitle: "The first version is in preparation",
    pendingText:
      "Stemmly is close to its first public version. Until then you can look around in the online demo – with a fictional family and without installing anything.",
    warningTitle: "Warning on first start",
    warningLead:
      "The installers are not yet registered with Microsoft and Apple. That is why both systems show a warning the first time you open them. Here is how to continue:",
    warningWindows: "Windows shows “Windows protected your PC”. Click “More info” and then “Run anyway”.",
    warningMac:
      "macOS reports an unverified developer. Open System Settings, go to “Privacy & Security” and click “Open Anyway”.",
    warningVerify:
      "You can check whether a file has reached you unchanged with the checksum file SHA256SUMS from the release.",
    installGuide: "Detailed installation guide",
    updatesTitle: "Updates",
    updatesText:
      "Stemmly tells you about new versions. The Windows installer, the macOS app and the AppImage download the update themselves at the click of a button; with .deb and .rpm you install the new package by hand. The check on startup can be turned off in the settings.",
    signingTitle: "Code signing policy",
    signingText:
      "All packages are built automatically from the public source code. How they are built, checked and signed is described in the code signing policy.",
    signingLink: "Go to the code signing policy",
    sourceTitle: "Build it yourself",
    sourceText: "The source code is on GitHub. You will find build instructions there in the folder apps/desktop.",
  },
  help: {
    title: "Help and guides",
    lead: "Explained step by step – from the first start to sharing with your family.",
    guides: "Guides",
    back: "All guides",
    moreTitle: "Did not find what you were looking for?",
    moreText: "You can post questions, problems and wishes on GitHub. Please do not include any real personal data.",
    moreLink: "Ask a question or report a problem",
    onThisPage: "More guides",
    learnHint: "For background on file formats, programs and privacy, see",
  },
  learn: {
    title: "Family tree know-how",
    lead: "Short answers to common questions: file formats, programs, moving and privacy.",
    articles: "Articles",
    back: "All articles",
    more: "More articles",
    ctaTitle: "Try Stemmly",
    ctaText: "Free, with no account and no cloud – for Windows, macOS and Linux.",
    helpHint: "For step-by-step guides to the program, see the",
  },
  project: {
    title: "The project",
    lead: "Who is behind Stemmly, how it is made and how you can take part.",
    whyTitle: "Why Stemmly?",
    why: [
      "Many family trees are kept with online services today: convenient, but with a subscription, with advertising and with the question of what happens to your own family’s data – including that of the living.",
      "Stemmly goes the other way. Your family tree is a file that belongs to you. The program is a tool, not a service: it runs on your computer and needs no account.",
      "And because family history research is rarely done alone, findings can still be shared – as a package that you send however you like, and that the recipient decides about for themselves.",
    ],
    openTitle: "Open and verifiable",
    open: [
      "Stemmly is free software under the Apache License 2.0. All of the source code is on GitHub.",
      "The installers are built by a public, automated process directly from this source code.",
      "Tests and examples use only a fictional family. Real personal data never belongs in the project.",
    ],
    contributeTitle: "Taking part",
    contributeLead: "Stemmly depends on people trying it out and saying what is missing.",
    contribute: [
      { title: "Report problems and suggest ideas", text: "Through the issues on GitHub – in German or English." },
      { title: "Translate", text: "Stemmly is available in German and English. More languages are welcome." },
      { title: "Help with development", text: "The guide for contributions is in CONTRIBUTING.md in the repository." },
      { title: "Spread the word", text: "In your family history society, on a forum, in your family: that helps more than anything else." },
    ],
    contributeLink: "Stemmly on GitHub",
    serverTitle: "For experienced users: your own server",
    serverText:
      "If you would like to edit a family tree together online, you can run the Stemmly server yourself (Docker). It is part of the same project, but it is not a service that we offer.",
    securityTitle: "Security",
    securityText:
      "Please do not report security vulnerabilities publicly, but confidentially through “Report a vulnerability” on GitHub. We confirm receipt within seven days.",
    securityLink: "Report a vulnerability confidentially",
    signingTitle: "Code signing policy",
    signingLead: "How the installers are made and how you can tell that they are genuine.",
    signing: [
      "All packages are built automatically from the public source code (GitHub Actions, “Release” workflow). Nobody uploads files built by hand.",
      "Every release is checked and approved by a person before it is published.",
      "Update packages carry a signature of their own. The app only installs what matches the key built into it.",
      "Every release includes the file SHA256SUMS with the checksums of all files.",
      "For every file in a release, GitHub confirms with a provenance attestation (artifact attestation) that it was built from this source code by the “Release” workflow. You can check this with the command “gh attestation verify <file> -R stemmly/stemmly”.",
    ],
    signingStatusUnsigned:
      "The packages for Windows and macOS do not yet carry a signature that these systems recognize. That is why a warning appears on first start.",
    /** Statement required by the SignPath Foundation; only shown once signing has been set up. */
    signingStatusSignpath: "Free code signing provided by SignPath.io, certificate by SignPath Foundation.",
    rolesTitle: "Roles",
    roles: [
      { role: "Author and committer", who: "Nico Hilgert" },
      { role: "Reviewer", who: "Nico Hilgert" },
      { role: "Approver", who: "Nico Hilgert" },
    ],
    signingPrivacy:
      "Privacy: Stemmly does not send your family tree to us, and to others only when you explicitly ask it to (online search, AI assistance). On its own, the app only connects to check for updates: it asks GitHub for the latest version, and that can be turned off.",
    signingPrivacyLink: "Privacy policy",
    creditsTitle: "Thanks",
    creditsText:
      "Stemmly builds on the work of others: Tauri and Svelte for the program, GeoNames (CC BY 4.0) for the place data, Natural Earth for the base map, Lucide for the icons – and on the GEDCOM standard, which has made it possible to exchange family trees for decades.",
    licensesLink: "Licenses of the software used",
    madeBy: "Stemmly is developed by Nico Hilgert.",
  },
  support: {
    title: "Support Stemmly",
    lead: "Stemmly is free and will stay free. If the program helps you, you can support its further development.",
    whatTitle: "What your support does",
    what: "Your support helps keep Stemmly maintained and developed for the long term – independent, without ads and without a subscription. And it shows that the program is needed.",
    waysTitle: "How you can support Stemmly",
    platforms: {
      githubSponsors: { name: "GitHub Sponsors", text: "One-off or monthly, directly through GitHub." },
      liberapay: { name: "Liberapay", text: "Regular small amounts, through a non-profit provider." },
      kofi: { name: "Ko-fi", text: "A one-off amount, without signing up." },
    },
    pendingTitle: "Not available yet",
    pendingText:
      "We will open the ways to support Stemmly as soon as the first version is ready to download. Try it first, then support it – that is the right way round.",
    noteTitle: "Good to know",
    note: "Your support is voluntary and is not a donation for tax purposes: we cannot issue a donation receipt. You receive nothing in return – Stemmly stays the same for everyone.",
    otherTitle: "Supporting without money",
    other: [
      "Tell others about Stemmly – in your family history society, on a forum, in your family.",
      "Report problems and say what you are missing.",
      "Help translate Stemmly into more languages.",
    ],
    thanks: "Thank you for using Stemmly.",
  },
  notFound: {
    title: "Page not found",
    text: "This page does not exist (any more).",
    home: "Go to the home page",
  },
  legal: {
    imprintTitle: "Legal notice",
    privacyTitle: "Privacy policy",
    /** Only visible in drafts; the build for publication aborts instead. */
    incomplete: "Draft: some details are still missing here (file src/config/site.ts). The page must not be published like this.",
    updated: (date: string) => `Last updated: ${date}`,
  },
};
