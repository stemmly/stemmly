/**
 * Texte der Homepage auf Deutsch (Ausgangssprache). Der englische Katalog
 * (`en.ts`) hat denselben Typ — fehlt dort ein Text, schlägt der Build fehl.
 *
 * Grundsätze: Du-Form, kurze Sätze, keine Versprechen, die die App nicht hält.
 * Rechtstexte (Impressum, Datenschutz) stehen in `src/views/legal/`.
 */
export const de = {
  meta: {
    siteName: "Stemmly",
    /** Zusatz im Seitentitel der Startseite. */
    homeTitle: "Stemmly – kostenloses Stammbaum-Programm für Windows, Mac und Linux",
    description:
      "Kostenloses Stammbaum-Programm für Windows, macOS und Linux. Ohne Konto und ohne Cloud: Deine Daten bleiben auf deinem Rechner. Open Source, auf Deutsch und Englisch.",
  },
  nav: {
    label: "Hauptnavigation",
    features: "Funktionen",
    download: "Download",
    demo: "Online-Demo",
    help: "Hilfe",
    learn: "Wissen",
    project: "Projekt",
    support: "Unterstützen",
    menu: "Menü",
    skip: "Zum Inhalt springen",
    language: "Sprache",
    otherLanguage: "English",
    /** Hinweis für Besucher, deren Browser auf die andere Sprache eingestellt ist. */
    languageHint: "This page is also available in English.",
    languageHintAction: "Switch to English",
    home: "Stemmly – zur Startseite",
  },
  footer: {
    tagline: "Dein Familienstammbaum – in einer Datei, die dir gehört.",
    product: "Programm",
    projectHeading: "Projekt",
    legal: "Rechtliches",
    sourceCode: "Quellcode auf GitHub",
    changelog: "Änderungen",
    issues: "Fehler melden",
    codeSigning: "Code signing policy",
    imprint: "Impressum",
    privacy: "Datenschutz",
    noTracking: "Diese Seite kommt ohne Cookies, ohne Tracking und ohne Schriften oder Skripte von fremden Servern aus.",
    license: "Stemmly ist freie Software unter der Apache-Lizenz 2.0.",
  },
  common: {
    download: "Herunterladen",
    tryDemo: "Online ausprobieren",
    learnMore: "Mehr erfahren",
    allFeatures: "Alle Funktionen",
    external: "(öffnet eine andere Webseite)",
    screenshotOf: (what: string) => `Bildschirmfoto: ${what}`,
  },
  home: {
    heroTitle: "Dein Familienstammbaum – in einer Datei, die dir gehört.",
    heroLead:
      "Stemmly ist ein kostenloses Stammbaum-Programm für Windows, macOS und Linux. Ohne Konto, ohne Cloud, ohne Abo: Deine Daten bleiben auf deinem Rechner.",
    heroNote: "Kostenlos und Open Source · Deutsch und Englisch",
    heroShot: "der Stammbaum der erfundenen Beispiel-Familie Wegener",
    principlesTitle: "Drei Dinge, auf die du dich verlassen kannst",
    principles: [
      {
        title: "Deine Daten bleiben bei dir",
        text: "Dein Stammbaum ist eine Datei auf deinem Rechner. Es gibt kein Benutzerkonto, und Stemmly überträgt ihn nicht an uns – an andere nur, wenn du es ausdrücklich veranlasst.",
      },
      {
        title: "Ein offenes Format",
        text: "Stemmly arbeitet direkt mit GEDCOM, dem Standard, den praktisch jedes Stammbaum-Programm lesen kann. Du kannst jederzeit wechseln.",
      },
      {
        title: "Frei und offen",
        text: "Stemmly ist kostenlos und bleibt es – ohne Werbung und ohne Tracking. Der Quellcode ist öffentlich, jede und jeder kann nachsehen, was das Programm tut.",
      },
    ],
    highlightsTitle: "Was du mit Stemmly machen kannst",
    highlights: [
      {
        id: "tree",
        title: "Sehen, wer zu wem gehört",
        text: "Stammbaum, Ahnentafel und Fächerdiagramm zeigen deine Familie auf einen Blick. Die Karte zeigt, wo deine Vorfahren gelebt haben.",
        shot: "Fächerdiagramm der erfundenen Beispiel-Familie",
      },
      {
        id: "edit",
        title: "Einfach eintragen",
        text: "Fang bei dir an, ergänze Eltern und Großeltern. Datumsangaben wie „um 1880“ tippst du einfach ein. Alles lässt sich rückgängig machen.",
        shot: "eine Person mit Foto, Ereignissen und Familie",
      },
      {
        id: "research",
        title: "Weiterkommen bei der Forschung",
        text: "Stemmly zeigt, wo noch Angaben fehlen, sammelt deine Forschungsaufgaben und öffnet mit einem Klick fertig ausgefüllte Suchen bei Archiven wie Matricula oder FamilySearch. Wer mag, holt sich Hilfe von einer KI – Lebende bleiben dabei geschützt.",
        shot: "die Lücken im Stammbaum der Beispiel-Familie, nach Art geordnet",
      },
      {
        id: "family",
        title: "Gemeinsam mit der Familie",
        text: "Schick deine Funde als Paket an Verwandte, zum Beispiel per E-Mail. Sie entscheiden Punkt für Punkt, was sie in ihren Stammbaum übernehmen. Lebende Personen lassen sich dabei schützen.",
        shot: "der Dialog zum Senden von Funden an Verwandte",
      },
      {
        id: "stories",
        title: "Geschichten, nicht nur Daten",
        text: "Halte fest, was sonst verloren geht: Erinnerungen, Anekdoten, Briefe. Mit Bildern, zu einer Person oder zur ganzen Familie.",
        shot: "eine Geschichte mit Bild",
      },
      {
        id: "chronicle",
        title: "Eine Chronik zum Verschenken",
        text: "Aus deinem Stammbaum wird ein druckfertiges Buch über Vorfahren oder Nachkommen – mit Ahnentafel, Porträts, Geschichten, Fotos und Registern.",
        shot: "der Dialog „Familienchronik als Buch“ mit der Vorschau des Inhalts",
      },
      {
        id: "move",
        title: "Umziehen, Schritt für Schritt",
        text: "Die Umzugshilfe führt dich von MyHeritage, Ancestry oder einem anderen Programm zu Stemmly. Fotos von MyHeritage sichert sie, bevor deren Links ablaufen.",
        shot: "die Umzugshilfe mit der Auswahl des bisherigen Anbieters",
      },
    ],
    audienceTitle: "Für den Einstieg – und für alle, die es genau nehmen",
    audience: [
      {
        title: "Wenn du gerade anfängst",
        items: [
          "Assistent „Neuer Stammbaum“ in vier Schritten",
          "Beispiel-Familie zum Ausprobieren",
          "Große Schrift und dunkle Darstellung auf Wunsch",
          "Verständliche Hinweise statt Fachbegriffe",
          "Umzugshilfe von MyHeritage, Ancestry und anderen Programmen",
        ],
      },
      {
        title: "Wenn du schon lange forschst",
        items: [
          "Quellen mit Archiv, Signatur und Fundstelle",
          "Lücken und Forschungsaufgaben für den ganzen Stammbaum",
          "Prüfen: Datenfehler, mögliche Doppelte, uneinheitliche Ortsnamen",
          "Ahnenliste nach Kekulé, Nachkommenliste und Familienblatt als PDF",
          "GEDCOM 7 und GEDZIP – und verlustfreies Speichern: Angaben anderer Programme bleiben erhalten",
          "Erweiterte Einstellungen: Forschungsländer, eigene Suchziele, eigene Anweisungen für die KI",
        ],
      },
    ],
    learnTitle: "Gut zu wissen",
    learnLead: "Kurze Antworten auf häufige Fragen rund um Stammbaum, Dateiformate und Datenschutz.",
    closingTitle: "Probier es aus",
    closingText: "In der Online-Demo kannst du dich in einer erfundenen Familie umsehen – ohne etwas zu installieren.",
  },
  features: {
    title: "Funktionen",
    lead: "Alles, was Stemmly heute kann – und was noch nicht.",
    groups: [
      {
        title: "Ansehen",
        items: [
          { title: "Stammbaum", text: "Vorfahren nach oben, Nachkommen nach unten. Mit einem Klick stellst du eine andere Person in die Mitte." },
          { title: "Ahnentafel und Fächerdiagramm", text: "Die Ahnentafel zeigt bis zu acht Generationen, der Fächer bis zu sieben – auch als PDF oder SVG zum Drucken." },
          { title: "Karte", text: "Geburts-, Heirats- und Sterbeorte auf einer Karte, gefiltert nach Zeitraum und Art des Ereignisses." },
          { title: "Verwandtschaft", text: "„Wie ist Karl mit Mia verwandt?“ – Stemmly nennt die Bezeichnung und zeigt den Weg." },
          { title: "Zeitleiste", text: "Das Leben einer Person als Zeitstrahl mit ihrem Alter bei jedem Ereignis – auf Wunsch mit Eltern, Geschwistern und Kindern und mit dem Weltgeschehen der Zeit." },
          { title: "Statistik und Jahrestage", text: "Lebenserwartung, häufige Namen und Orte, „heute vor … Jahren“ und die Geburtstage der nächsten Tage." },
          { title: "Personenliste mit Filtern", text: "Alle Personen als Tabelle. Gespeicherte Filter wählen aus, wen du sehen willst – nach Name, Zeitraum, Generation oder eigenen Markierungen wie „Linie Mutter“." },
        ],
      },
      {
        title: "Eintragen und bearbeiten",
        items: [
          { title: "Personen, Ereignisse, Familien", text: "Geburt, Taufe, Heirat, Beruf, Wohnort und vieles mehr – mit Ort, Datum und Quelle." },
          { title: "Datum, wie du es schreibst", text: "„3. April 1984“, „um 1880“, „zwischen 1850 und 1860“: Stemmly versteht es und speichert es normgerecht. Steht nur das Alter in der Quelle, rechnet Stemmly das Geburtsdatum aus." },
          { title: "Fotos", text: "Bilder liegen in einem Ordner neben deiner Datei. Stemmly kopiert sie dorthin, zeigt alle auf einen Blick und findet Fotos wieder, deren Datei nach einem Umzug fehlt." },
          { title: "Personen auf Fotos markieren", text: "Einen Rahmen um ein Gesicht ziehen und die Person wählen. Die Namen lassen sich einblenden, und der Ausschnitt wird zum Porträt – auf Wunsch auch im Stammbaum." },
          { title: "Geschichten", text: "Längere Texte mit Überschriften und Bildern, zu Personen und Familien." },
          { title: "Rückgängig und Sicherungen", text: "Jeder Schritt lässt sich zurücknehmen. Vor Änderungen legt Stemmly Kopien im Ordner „Stemmly-Backups“ an – einmal am Tag und vor riskanten Aktionen, rund ein Jahr zurück. Ein Wächter warnt, wenn beim Speichern viele Einträge fehlen, und jeder frühere Stand lässt sich mit einem Klick wiederherstellen." },
        ],
      },
      {
        title: "Mit der Familie teilen",
        items: [
          { title: "Änderungspakete", text: "Eine Datei mit deinen Funden und Fotos. Die Empfängerin oder der Empfänger sieht jeden Vorschlag und nimmt an oder lehnt ab." },
          { title: "Schutz lebender Personen", text: "Beim Weitergeben werden lebende Personen auf Wunsch anonymisiert oder ganz entfernt." },
          { title: "Ausschnitt weitergeben", text: "Nur den Teil des Stammbaums, der einen Verwandten betrifft – Ahnen, eine ganze Linie oder beides, mit Ehepartnern und Fotos. Als ZIP-Datei, die jedes Stammbaum-Programm öffnet." },
          { title: "Kopie zum Weitergeben", text: "Ein Export als GEDCOM-Datei – auch im neuen GEDCOM 7 oder als GEDZIP mit allen Fotos, auf Wunsch nur ein Teil der Familie und ohne Notizen, Fotos oder Quellen." },
          { title: "Familien-Webseite", text: "Eine einzige HTML-Datei mit Namensregister und Suche, nur mit Verstorbenen." },
        ],
      },
      {
        title: "Recherchieren",
        items: [
          { title: "Lücken finden", text: "Wem fehlt noch die Geburt, wessen Eltern sind unbekannt? Welche Taufe ist noch ohne Quelle? Stemmly listet die Lücken im ganzen Stammbaum, nach Art geordnet." },
          { title: "Forschungsaufgaben", text: "Notiere bei einer Person, was noch zu tun ist. Stemmly sammelt alle offenen Aufgaben an einem Ort." },
          { title: "Quellen", text: "Archive, Kirchenbücher und Urkunden mit Signatur, Fundstelle und Vertrauensstufe." },
          { title: "Belege", text: "Scan, Foto oder PDF hängen direkt an der Angabe, die sie belegen. Ein Klick zeigt das Original groß neben der Abschrift." },
          { title: "Ordnung im Medien-Ordner", text: "Lege fest, in welche Ordner Fotos und Urkunden kommen und wie sie heißen. Vorhandene Dateien sortiert Stemmly nach – mit Vorschau und Rückweg." },
          { title: "Im Internet suchen", text: "Mit einem Klick eine fertig ausgefüllte Suche bei FamilySearch, Matricula, Archion, GEDBAS und weiteren Archiven – im Browser. Forschungsländer und eigene Suchziele stellst du selbst ein. Stemmly selbst schickt nichts ab, und für lebende Personen gibt es keine Suchlinks." },
          { title: "Mit KI recherchieren (wahlweise)", text: "Rechercheplan, Lesehilfe für alte Urkunden, Entwurf einer Lebensgeschichte. Über einen Chat deiner Wahl, mit eigenem API-Schlüssel (z. B. für Claude) oder aus KI-Programmen wie Claude Desktop. Lebende bleiben geschützt, jeder Vorschlag wird von dir geprüft." },
        ],
      },
      {
        title: "Prüfen und aufräumen",
        items: [
          { title: "Unstimmigkeiten finden", text: "Ein Kind, das vor den Eltern geboren ist? Stemmly weist darauf hin und merkt sich, was du geprüft hast. Prüfregeln und Grenzwerte lassen sich anpassen." },
          { title: "Datenfehler beheben", text: "Unlesbare Datumsangaben und fehlerhafte Verbindungen zwischen Personen und Familien – mit einem Klick repariert, und jede Reparatur lässt sich zurücknehmen. Dazu Personen ohne Verbindung zum übrigen Stammbaum, etwa nach einem Import." },
          { title: "Mögliche Doppelte", text: "Ähnlich klingende Namen mit passenden Daten werden vorgeschlagen und lassen sich zusammenführen. Schon beim Anlegen weist Stemmly darauf hin, wenn es die Person vermutlich schon gibt." },
          { title: "Orte bereinigen", text: "Verschiedene Schreibweisen desselben Ortes erkennen und in einem Schritt angleichen." },
          { title: "Schreibweisen vereinheitlichen", text: "Berufe, Titel, Religion und Todesursachen mit ihrer Häufigkeit; ähnliche Schreibweisen wie „Tagelöhner“ und „Taglöhner“ zusammenfassen. Dazu Suchen und Ersetzen im ganzen Stammbaum – mit Vorschau jeder Fundstelle." },
          { title: "Änderungen nachvollziehen", text: "Welche Personen, Familien und Quellen sich zuletzt geändert haben – seit gestern, in den letzten Tagen oder im letzten Jahr." },
        ],
      },
      {
        title: "Berichte und Ausdrucke",
        items: [
          { title: "Ahnenliste, Nachkommenliste, Familienblatt", text: "Als PDF, auf Wunsch mit Geschichten und Quellen." },
          { title: "Geburtstags- und Gedenkkalender", text: "Die Jahrestage der Familie als immerwährender Kalender zum Aufhängen (ein Monat je Seite) oder als Kalenderdatei fürs Telefon. Geburtstage Lebender nur, wenn du es willst." },
          { title: "Familienchronik als Buch", text: "Ein druckfertiges Buch über Vorfahren oder Nachkommen – mit Inhaltsverzeichnis, Ahnentafel, Porträts, Geschichten, Fotos und Registern, in A4 oder A5." },
          { title: "Diagramme", text: "Stammbaum, Ahnentafel, Fächer und Zeitleiste als Vektor-PDF von A4 bis A0." },
        ],
      },
      {
        title: "Einstieg und Umzug",
        items: [
          { title: "Neuer Stammbaum in vier Schritten", text: "Ein Assistent fragt nach dir, deinen Eltern und Großeltern – danach steht der Anfang." },
          { title: "Beispiel-Familie", text: "Eine erfundene Familie zum Ausprobieren, bevor du deine eigene einträgst." },
          { title: "Umzugshilfe", text: "Von MyHeritage, Ancestry, Gramps oder einem anderen Programm: Anleitung zum Herunterladen, ein Umzugsbericht über Personen, Fotos und Besonderheiten, und Fotos von MyHeritage werden gesichert, bevor deren Links ablaufen." },
        ],
      },
      {
        title: "Technik und Datenschutz",
        items: [
          { title: "Verlustfreies Speichern", text: "Unveränderte Einträge bleiben Zeichen für Zeichen gleich. Angaben, die Stemmly nicht kennt, bleiben erhalten." },
          { title: "Alte und neue Dateien", text: "Auch Dateien in älteren Zeichenkodierungen (ANSEL, ANSI, UTF-16), Gramps-Dateien und das neue GEDCOM 7 samt GEDZIP lassen sich öffnen." },
          { title: "Ohne Internet", text: "Stemmly braucht keine Verbindung. Von sich aus fragt das Programm nur bei GitHub nach Updates – und das lässt sich abschalten." },
          { title: "Updates", text: "Stemmly meldet neue Versionen und spielt sie auf Wunsch selbst ein. Jedes Update ist signiert." },
          { title: "Erweiterte Einstellungen", text: "Für alle, die tiefer einsteigen: Forschungsländer, eigene Suchziele, eigene Anweisungen und Aufgaben für die KI – als Datei mit Familie oder Verein teilbar." },
          { title: "Bequem zu bedienen", text: "Mit Maus oder Tastatur – die Suche nach Personen und Befehlen öffnet Strg+K (am Mac ⌘K). Große Schrift und dunkle Darstellung auf Wunsch." },
        ],
      },
    ],
    notYetTitle: "Was Stemmly (noch) nicht kann",
    notYetLead: "Damit du weißt, woran du bist:",
    notYet: [
      "Keine App für Telefon oder Tablet.",
      "Kein automatischer Abgleich mit Online-Archiven oder fremden Stammbäumen – wohl aber fertige Suchen bei Archiven mit einem Klick.",
      "Kein gleichzeitiges Bearbeiten über das Internet in der Desktop-App. Dafür gibt es den Austausch per Änderungspaket – und für Geübte einen Server zum Selbstbetreiben.",
    ],
  },
  download: {
    title: "Stemmly herunterladen",
    lead: "Kostenlos, ohne Anmeldung. Für Windows, macOS und Linux.",
    version: (version: string, date: string) => `Version ${version} vom ${date}`,
    forYou: "Für deinen Rechner",
    primary: {
      windows: "Für Windows herunterladen",
      macos: "Für macOS herunterladen",
      linux: "Für Linux herunterladen (AppImage)",
    },
    mobile: "Stemmly gibt es für Windows, macOS und Linux. Auf Telefon und Tablet kannst du dich in der Online-Demo umsehen.",
    allTitle: "Alle Downloads",
    columns: { system: "System", file: "Datei", size: "Größe", note: "Hinweis" },
    systems: {
      windows: "Windows 10 und 11",
      macos: "macOS ab 13.3",
      linux: "Linux",
      linuxDeb: "Linux (Debian, Ubuntu, Mint)",
      linuxRpm: "Linux (Fedora, openSUSE)",
    },
    notes: {
      windows: "Installiert ohne Administratorrechte.",
      macos: "Für Intel- und Apple-Prozessoren.",
      appimage: "Ausführbar machen und starten. Aktualisiert sich selbst.",
      deb: "Mit der Paketverwaltung deines Systems installieren.",
      rpm: "Mit der Paketverwaltung deines Systems installieren.",
    },
    megabytes: (mb: string) => `${mb} MB`,
    checksums: "Prüfsummen (SHA256SUMS)",
    releaseNotes: "Was ist neu in dieser Version?",
    olderVersions: "Alle Versionen auf GitHub",
    pendingTitle: "Die erste Version ist in Vorbereitung",
    pendingText:
      "Stemmly steht kurz vor der ersten öffentlichen Version. Bis dahin kannst du dich in der Online-Demo umsehen – mit einer erfundenen Familie und ohne etwas zu installieren.",
    warningTitle: "Warnung beim ersten Start",
    warningLead:
      "Die Installationspakete sind noch nicht bei Microsoft und Apple registriert. Deshalb warnen beide Systeme beim ersten Öffnen. So geht es weiter:",
    warningWindows: "Windows zeigt „Der Computer wurde durch Windows geschützt“. Klick auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“.",
    warningMac:
      "macOS meldet einen nicht verifizierten Entwickler. Öffne die Systemeinstellungen, geh zu „Datenschutz & Sicherheit“ und klick auf „Dennoch öffnen“.",
    warningVerify:
      "Ob eine Datei unverändert bei dir angekommen ist, kannst du mit der Prüfsummen-Datei SHA256SUMS aus dem Release kontrollieren.",
    installGuide: "Ausführliche Anleitung zur Installation",
    updatesTitle: "Updates",
    updatesText:
      "Stemmly meldet neue Versionen. Der Windows-Installer, die macOS-App und das AppImage laden das Update auf Knopfdruck selbst; bei .deb und .rpm installierst du das neue Paket von Hand. Die Suche beim Start lässt sich in den Einstellungen abschalten.",
    signingTitle: "Code signing policy",
    signingText:
      "Alle Pakete entstehen automatisch aus dem öffentlichen Quellcode. Wie sie gebaut, geprüft und signiert werden, steht in der Code signing policy.",
    signingLink: "Zur Code signing policy",
    sourceTitle: "Selbst bauen",
    sourceText: "Der Quellcode liegt auf GitHub. Eine Anleitung zum Bauen findest du dort im Ordner apps/desktop.",
  },
  help: {
    title: "Hilfe und Anleitungen",
    lead: "Schritt für Schritt erklärt – vom ersten Start bis zum Austausch mit der Familie.",
    guides: "Anleitungen",
    back: "Alle Anleitungen",
    moreTitle: "Nichts Passendes gefunden?",
    moreText: "Fragen, Fehler und Wünsche kannst du auf GitHub melden. Bitte schick dabei keine echten Personendaten mit.",
    moreLink: "Frage stellen oder Fehler melden",
    onThisPage: "Weitere Anleitungen",
    learnHint: "Hintergrund zu Dateiformaten, Programmen und Datenschutz findest du im Bereich",
  },
  learn: {
    title: "Wissen rund um den Stammbaum",
    lead: "Kurze Antworten auf häufige Fragen: Dateiformate, Programme, Umzug und Datenschutz.",
    articles: "Beiträge",
    back: "Alle Beiträge",
    more: "Weitere Beiträge",
    ctaTitle: "Stemmly ausprobieren",
    ctaText: "Kostenlos, ohne Konto und ohne Cloud – für Windows, macOS und Linux.",
    helpHint: "Schritt-für-Schritt-Anleitungen zum Programm findest du in der",
  },
  project: {
    title: "Das Projekt",
    lead: "Wer hinter Stemmly steht, wie es entsteht und wie du mitmachen kannst.",
    whyTitle: "Warum Stemmly?",
    why: [
      "Viele Stammbäume liegen heute bei Online-Diensten: bequem, aber mit Abo, mit Werbung und mit der Frage, was mit den Daten der eigenen Familie geschieht – auch mit denen der Lebenden.",
      "Stemmly geht den anderen Weg. Dein Stammbaum ist eine Datei, die dir gehört. Das Programm ist ein Werkzeug, kein Dienst: Es läuft auf deinem Rechner und braucht kein Konto.",
      "Und weil Familienforschung selten allein geschieht, lassen sich Funde trotzdem teilen – als Paket, das du verschickst, wie du willst, und über das die Empfängerin oder der Empfänger selbst entscheidet.",
    ],
    openTitle: "Offen und überprüfbar",
    open: [
      "Stemmly ist freie Software unter der Apache-Lizenz 2.0. Der gesamte Quellcode liegt auf GitHub.",
      "Die Installationspakete baut ein öffentlicher, automatischer Ablauf direkt aus diesem Quellcode.",
      "Tests und Beispiele nutzen ausschließlich eine erfundene Familie. Echte Personendaten gehören nie ins Projekt.",
    ],
    contributeTitle: "Mitmachen",
    contributeLead: "Stemmly lebt davon, dass Menschen es ausprobieren und sagen, was fehlt.",
    contribute: [
      { title: "Fehler melden und Ideen einbringen", text: "Über die Issues auf GitHub – auf Deutsch oder Englisch." },
      { title: "Übersetzen", text: "Stemmly gibt es auf Deutsch und Englisch. Weitere Sprachen sind willkommen." },
      { title: "Mitentwickeln", text: "Die Anleitung für Beiträge steht in CONTRIBUTING.md im Repository." },
      { title: "Weitersagen", text: "Im Verein, im Forum, in der Familie: Das hilft mehr als alles andere." },
    ],
    contributeLink: "Stemmly auf GitHub",
    serverTitle: "Für Geübte: der eigene Server",
    serverText:
      "Wer einen Stammbaum gemeinsam online bearbeiten möchte, kann den Stemmly-Server selbst betreiben (Docker). Er gehört zum selben Projekt, ist aber kein Dienst, den wir anbieten.",
    securityTitle: "Sicherheit",
    securityText:
      "Sicherheitslücken bitte nicht öffentlich melden, sondern vertraulich über „Report a vulnerability“ auf GitHub. Wir bestätigen den Eingang innerhalb von sieben Tagen.",
    securityLink: "Sicherheitslücke vertraulich melden",
    signingTitle: "Code signing policy",
    signingLead: "Wie die Installationspakete entstehen und woran du erkennst, dass sie echt sind.",
    signing: [
      "Alle Pakete werden automatisch aus dem öffentlichen Quellcode gebaut (GitHub Actions, Ablauf „Release“). Niemand lädt von Hand gebaute Dateien hoch.",
      "Jedes Release wird vor der Veröffentlichung von einem Menschen geprüft und freigegeben.",
      "Update-Pakete tragen eine eigene Signatur. Die App spielt nur ein, was zu dem Schlüssel passt, der in ihr steckt.",
      "Zu jedem Release gehört die Datei SHA256SUMS mit den Prüfsummen aller Dateien.",
      "Für jede Datei eines Releases bestätigt GitHub mit einem Herkunftsnachweis (Artifact Attestation), dass sie im Ablauf „Release“ aus diesem Quellcode entstanden ist. Prüfen lässt sich das mit dem Befehl „gh attestation verify <Datei> -R stemmly/stemmly“.",
    ],
    signingStatusUnsigned:
      "Die Pakete für Windows und macOS tragen derzeit noch keine Signatur, die diese Systeme anerkennen. Deshalb erscheint beim ersten Start eine Warnung.",
    /** Pflichtangabe der SignPath Foundation; wird erst gezeigt, wenn die Signatur eingerichtet ist. */
    signingStatusSignpath: "Free code signing provided by SignPath.io, certificate by SignPath Foundation.",
    rolesTitle: "Rollen",
    roles: [
      { role: "Autor und Committer", who: "Nico Hilgert" },
      { role: "Prüfer (Reviewer)", who: "Nico Hilgert" },
      { role: "Freigabe (Approver)", who: "Nico Hilgert" },
    ],
    signingPrivacy:
      "Datenschutz: Stemmly überträgt deinen Stammbaum nicht an uns, an andere nur auf deinen ausdrücklichen Wunsch (Internetsuche, KI-Unterstützung). Von sich aus nimmt die App nur für die Suche nach Updates Verbindung auf: Sie fragt bei GitHub nach der neuesten Version, und das lässt sich abschalten.",
    signingPrivacyLink: "Datenschutzerklärung",
    creditsTitle: "Dank",
    creditsText:
      "Stemmly baut auf der Arbeit anderer auf: Tauri und Svelte für das Programm, GeoNames (CC BY 4.0) für die Ortsdaten, Natural Earth für die Kartengrundlage, Lucide für die Symbole – und auf dem GEDCOM-Standard, der Stammbäume seit Jahrzehnten austauschbar macht.",
    licensesLink: "Lizenzen der verwendeten Software",
    madeBy: "Stemmly wird von Nico Hilgert entwickelt.",
  },
  support: {
    title: "Stemmly unterstützen",
    lead: "Stemmly ist kostenlos und bleibt es. Wenn dir das Programm hilft, kannst du die Weiterentwicklung unterstützen.",
    whatTitle: "Was deine Unterstützung bewirkt",
    what: "Mit deiner Unterstützung kann Stemmly langfristig gepflegt und weiterentwickelt werden – unabhängig, ohne Werbung und ohne Abo. Und sie zeigt, dass das Programm gebraucht wird.",
    waysTitle: "So kannst du unterstützen",
    platforms: {
      githubSponsors: { name: "GitHub Sponsors", text: "Einmalig oder monatlich, direkt über GitHub." },
      liberapay: { name: "Liberapay", text: "Regelmäßige kleine Beträge, über einen gemeinnützigen Anbieter." },
      kofi: { name: "Ko-fi", text: "Ein einmaliger Betrag, ohne Anmeldung." },
    },
    pendingTitle: "Noch nicht freigeschaltet",
    pendingText:
      "Die Möglichkeiten zum Unterstützen schalten wir frei, sobald die erste Version zum Herunterladen bereitsteht. Erst ausprobieren, dann unterstützen – so herum soll es sein.",
    noteTitle: "Gut zu wissen",
    note: "Deine Unterstützung ist freiwillig und keine Spende im steuerlichen Sinn: Eine Spendenbescheinigung können wir nicht ausstellen. Du erhältst dafür keine Gegenleistung – Stemmly bleibt für alle gleich.",
    otherTitle: "Unterstützen ohne Geld",
    other: [
      "Erzähl anderen von Stemmly – im Verein, im Forum, in der Familie.",
      "Melde Fehler und sag, was dir fehlt.",
      "Hilf beim Übersetzen in weitere Sprachen.",
    ],
    thanks: "Danke, dass du Stemmly nutzt.",
  },
  notFound: {
    title: "Seite nicht gefunden",
    text: "Diese Seite gibt es nicht (mehr).",
    home: "Zur Startseite",
  },
  legal: {
    imprintTitle: "Impressum",
    privacyTitle: "Datenschutzerklärung",
    /** Nur in Entwürfen sichtbar; der Build für die Veröffentlichung bricht stattdessen ab. */
    incomplete: "Entwurf: Hier fehlen noch Angaben (Datei src/config/site.ts). So darf die Seite nicht veröffentlicht werden.",
    updated: (date: string) => `Stand: ${date}`,
  },
};

export type Messages = typeof de;
