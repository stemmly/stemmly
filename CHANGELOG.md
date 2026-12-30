# Änderungen

Was sich in Stemmly von Version zu Version ändert – so beschrieben, dass man
es ohne Fachwissen versteht. English: [CHANGELOG.en.md](CHANGELOG.en.md).

Der Aufbau folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
die Versionsnummern [Semantic Versioning](https://semver.org/lang/de/):
Die erste Zahl steigt bei großen Umbauten, die zweite bei neuen Funktionen,
die dritte bei Fehlerkorrekturen. Deine Stammbaum-Datei bleibt bei jedem
Update unverändert.

## [Unveröffentlicht]

## [1.3.0] – 2026-12-30

### Neu

- **Belege am Ereignis:** Der Scan einer Urkunde, das Foto einer
  Kirchenbuchseite oder ein PDF hängt jetzt direkt an der Quellenangabe, die
  er belegt. Im Panel siehst du ihn beim Ereignis; ein Klick zeigt ihn groß
  neben dem abgeschriebenen Text, mit Zoom und Verschieben. „Beleg
  hinzufügen…“ nimmt eine neue Datei oder eine, die schon im Stammbaum ist –
  eine Seite mit mehreren Einträgen liegt so nur einmal im Ordner.
- **PDF-Dokumente:** Neben Bildern lassen sich PDFs hinzufügen. Sie öffnen
  sich im gewohnten PDF-Programm und reisen beim Weitergeben mit. Empfänger
  eines Änderungspakets mit PDF brauchen Stemmly 1.3 oder neuer.
- **Ordnung im Medien-Ordner:** Leg unter „Fotos“ fest, in welche Ordner neue
  Dateien kommen und wie sie heißen – etwa nach Art und Kirchenbuch, mit
  Datum, Name und Ereignis im Dateinamen. Beim Hinzufügen siehst du den
  Vorschlag und kannst ihn ändern. „Medien sortieren…“ räumt vorhandene
  Dateien auf: mit Vorschau, ohne zu raten, wenn etwas unklar ist, und mit
  einem Weg zurück. Ohne Regel bleibt alles wie bisher.
- **Belegstand:** „Prüfen“ → „Lücken“ zeigt jetzt auch Ereignisse ohne
  Quelle – Geburt/Taufe, Heirat und Tod/Bestattung einzeln, auch wenn an der
  Person schon eine Quelle steht. Danach filtern lässt sich auch die
  Personenliste. Die Ahnenliste nennt auf Wunsch zu jeder Person, womit ihre
  Daten belegt sind, und zählt am Ende je Generation, wie viel primär belegt
  ist.
- **Familie löschen:** Beim Bearbeiten einer Person hat jede Familie unter
  „Partner und Kinder“ jetzt einen Papierkorb. Er löst die Familie auf, alle
  Personen bleiben erhalten. Vorher siehst du, was dabei verloren ginge, etwa
  die Heirat. „Prüfen“ → „Datenfehler“ findet außerdem Familien, von denen nur
  noch eine Person übrig ist, und löscht sie mit einem Klick.

### Geändert

- Urkunden und Kirchenbuchseiten, die an einer Quellenangabe hängen, gelten
  nicht mehr als Foto der Person: Sie stehen unter „Dokumente und Belege“,
  werden nicht mehr von selbst zum Porträt und fehlen unter den Fotos der
  Familienchronik. Mit dem Stern legst du ein solches Bild weiter als
  Hauptfoto fest.
- **Weitergeben ohne Namen im Dateinamen:** Exporte, Ausschnitte und
  Änderungspakete, in denen lebende Personen geschützt sind, geben deren
  Dateien neutrale Namen wie „datei-1a2b3c4d.jpg“.
- **Fremde Stammbäume:** Angaben, die MyHeritage aus dem Online-Stammbaum
  anderer übernommen hat, heißen jetzt „fremder Stammbaum“ statt „primär“.
  Deine Datei ändert sich dadurch nicht.

### Behoben

- **Dateien von MyHeritage öffnen:** Manche ließen sich nicht öffnen, mit der
  Meldung „Ungültige GEDCOM-Zeile am Dateianfang“. MyHeritage zerteilt in
  langen Texten gelegentlich einen Umlaut am Zeilenende. Stemmly setzt ihn
  jetzt wieder zusammen und schlägt beim ersten Speichern eine neue Datei vor;
  das Original bleibt erhalten.
- **Filter „Beste Vertrauensstufe unter“:** Quellen, die MyHeritage ohne
  gültige Bewertung schreibt, zählten als besser als „primär“. Sie gelten
  jetzt als nicht bewertet.
- **Austausch in der Familie:** Brachte ein Änderungspaket eine neue
  Quellenangabe mit, fehlte danach ihr Bild. Es wird jetzt mit übernommen.
- **Doppelte Quellen zusammenführen:** Bilder, die an der doppelten Quelle
  hingen, bleiben erhalten.
- **Fotos in Geschichten:** Suchst du unter „Fotos“ eine fehlende Datei,
  kopierst sie in den Ordner „medien“ oder sicherst Fotos aus dem Internet,
  zeigt jetzt auch die Geschichte das Bild wieder. Bisher blieb dort der alte
  Verweis stehen. Bilder, die nur in einer Geschichte vorkommen, erscheinen
  in der Übersicht und gelten nicht mehr als „nicht verwendet“.

## [1.2.0] – 2026-12-22

### Neu

- **Sicherungsarchiv:** Vor Änderungen legt die Desktop-App Kopien deines
  Stammbaums im Ordner „Stemmly-Backups“ neben der Datei an – einmal am Tag
  vor der ersten Änderung, vor riskanten Aktionen (Personen zusammenführen,
  Änderungspakete und KI-Vorschläge übernehmen, Reparaturen, Orte
  zusammenfassen) und wenn ein anderes Programm die Datei geändert hat.
  Ältere Kopien werden ausgedünnt: die letzten sieben Tage, dann je eine pro
  Woche und pro Monat, rund ein Jahr zurück. Unter „Weitere Aktionen →
  Sicherungen…“ siehst du jede Kopie mit Personenzahl und den Änderungen
  seitdem und kannst sie als Kopie öffnen oder wiederherstellen (der
  aktuelle Stand wird vorher gesichert). Ausschalten lässt es sich in den
  Einstellungen, mit Sicherheitshinweis.
- **Nicht verbundene Gruppen:** Unter „Prüfen → Datenfehler“ zeigt Stemmly
  Personen und Familien, die keine Verbindung zum Hauptteil des Stammbaums
  haben – typisch nach einem Import oder wenn eine Verknüpfung verloren
  ging. Die größte Gruppe steht oben, mit Anzahl und Namen; ein Klick öffnet
  die Person. Wer eine zweite Familie absichtlich mit erfasst, markiert sie
  als „bewusst getrennt“. Paten und Zeugen zählen als verbunden. Auch der
  Importbericht nennt die Zahl solcher Personen.
- **Hauptperson:** Im Personenpanel legst du unter „Weitere Aktionen“ fest,
  wer der Ausgangspunkt deines Stammbaums ist. Stemmly beginnt dort beim
  Öffnen, nimmt sie als Vorgabe für Berichte und Chronik und zeigt bei
  ihren Vorfahren die Ahnennummer nach Kekulé (Vater 2, Mutter 3, Großvater
  väterlicherseits 4 …). In der Ahnentafel blendet der Schalter
  „Ahnennummern“ die Nummern auf den Karten ein. Gespeichert wird die
  Hauptperson in der Datei, so wie es auch Family Historian macht; aus Gramps
  wird sie übernommen. Ohne Festlegung gilt wie bisher die erste Person der
  Datei.
- **Schreibweisen vereinheitlichen:** Unter „Prüfen“ zeigt der neue Reiter
  „Schreibweisen“ alle Berufe, Titel, Religionen, Todesursachen, Ausbildungen
  und Herkunftsangaben mit ihrer Häufigkeit. Ähnliche Schreibweisen wie
  „Tagelöhner“ und „Taglöhner“ schlägt Stemmly zum Zusammenfassen vor;
  weibliche Formen wie „Lehrerin“ gelten dabei nicht als Tippfehler. Mehrere
  Werte lassen sich auf einmal umbenennen, ein Klick auf die Anzahl zeigt die
  Personen.
- **Suchen und Ersetzen:** Über „Weitere Aktionen“, die Befehlssuche oder
  Strg+H änderst du einen Text im ganzen Stammbaum – in allen Angaben oder nur
  in Namen, Orten, Notizen oder Quellen, wahlweise nur ganze Wörter oder mit
  Groß-/Kleinschreibung. Die Vorschau zeigt jede Fundstelle vorher und
  nachher, und du wählst ab, was bleiben soll. Datumsangaben, Verweise und
  Dateipfade bleiben unberührt. Beides ist ein einziger Schritt, der sich
  rückgängig machen lässt, und die Datei wird vorher gesichert.
- **Fotos prüfen:** Der neue Bereich „Fotos“ in der Seitenleiste zeigt alle
  Fotos und Dokumente deines Stammbaums auf einen Blick, gefiltert nach
  Personen, Familien, Ereignissen oder Quellen; ein Klick öffnet das Foto zum
  Markieren, ein Klick auf den Namen die Person. Die Desktop-App findet
  außerdem Fotos, deren Datei fehlt – etwa nach einem Umzug von einem anderen
  Rechner. **Ordner durchsuchen…** sucht sie in einem Ordner deiner Wahl, auch
  in Unterordnern, und kopiert sie in den Ordner „medien“; einzeln geht es mit
  **Datei suchen…**. Bilder im Ordner „medien“, die an niemandem hängen,
  ordnest du mit **Einer Person zuordnen…** zu, und Fotos, die nur als
  Internetadresse im Stammbaum stehen, sicherst du mit **Jetzt sichern**.
  Stemmly löscht dabei keine Dateien; Verweise auf fehlende Dateien entfernt
  es nur nach Rückfrage.
- **Wächter gegen Datenverlust:** Fehlen beim Speichern auf einmal viele
  Einträge, etwa ein Großteil der Personen, fragt Stemmly vorher nach und
  legt eine geschützte Kopie an, die nie automatisch gelöscht wird.

### Geändert

- Die bisherigen Sicherungen `.bak` bis `.bak.4` (fünf Sitzungen) entstehen
  nicht mehr; vorhandene bleiben liegen.
- Lässt sich eine Sicherungskopie nicht anlegen, fragt Stemmly, ob ohne
  Sicherung gespeichert werden soll, statt das Speichern abzubrechen.

### Behoben

- Beim Sichern von Internet-Fotos bekommen zwei verschiedene Fotos mit
  gleichem Dateinamen (etwa `image?id=1` und `image?id=2`) jetzt eigene
  Dateien. Bisher zeigte das zweite auf das Bild des ersten.
- Der Knopf zum Sichern von Internet-Fotos sagt bei einem einzelnen Foto
  „1 Foto sichern“ statt „1 Fotos sichern“.

## [1.1.0] – 2026-12-18

### Neu

- **Hinweis auf mögliche Duplikate beim Anlegen:** Wer beim Bearbeiten einen
  Elternteil, Partner oder ein Kind neu anlegt, den es vermutlich schon gibt,
  sieht sofort „Gibt es diese Person schon?“ – mit Lebensdaten, Eltern und
  Partnern der vorhandenen Person. **Diese Person verwenden** verknüpft sie
  statt einer Kopie; **Trotzdem neu anlegen** legt wie bisher an. Gezählt
  werden Vor- und Nachname (auch ähnlich klingend) und ob das Alter zur
  Beziehung passt; nur mit einem Vornamen gibt es keinen Hinweis.
- **Ausschnitt weitergeben:** Einem Verwandten nur den Teil des Stammbaums
  schicken, der ihn betrifft – die Ahnen einer Person, eine ganze Linie
  (alle Nachkommen) oder beides, auf Wunsch mit Ehepartnern und Geschwistern
  oder nach einem gespeicherten Filter. Heraus kommt eine ZIP-Datei mit der
  GEDCOM-Datei und den Fotos im Ordner „medien“, die jedes
  Stammbaum-Programm öffnet, oder eine reine `.ged`-Datei. Eine Vorschau zeigt
  vorher, wie viele Personen und Fotos dabei sind. Zu finden unter „Weitere
  Aktionen“ einer Person und im Bereich „Familie“.
- **Geburt aus Alter berechnen:** Steht in einer Urkunde nur das Alter
  („gestorben am 3. März 1850 im Alter von 67 Jahren“), rechnet Stemmly das
  Geburtsdatum aus – „zwischen 4. März 1782 und 3. März 1783“, mit Monaten
  und Tagen auf den Tag genau („errechnet“). Der Link „Aus Alter
  berechnen…“ steht unter dem Geburtsdatum; als Grundlage dient ein
  Ereignis der Person, eine Heirat oder ein beliebiges Datum, auch im
  julianischen, jüdischen oder französischen Kalender. Das Alter wird beim
  Ereignis vermerkt, damit nachvollziehbar bleibt, woher das Datum kommt.
- **Geburtstags- und Gedenkkalender:** Die Jahrestage der Familie als
  immerwährender Kalender zum Aufhängen (PDF, ein Monat je Seite, A4 quer)
  oder als Kalenderdatei (`.ics`) mit jährlich wiederkehrenden Terminen fürs
  Telefon. Wählbar sind alle Personen, die Verwandten einer Person oder ein
  gespeicherter Filter; Geburts-, Hochzeits- und Todestage Verstorbener sind
  vorgewählt, Geburts- und Hochzeitstage Lebender kommen nur auf Wunsch
  hinein. Zu finden unter „Berichte“ → „Kalender…“ und in der Statistik
  unter „Jahrestage“.

### Behoben

- **GEDZIP-Export:** Der Name der Stammbaum-Datei im Dateikopf wurde wie ein
  Foto behandelt – je nach Ablage landete die Stammbaum-Datei zusätzlich im
  Archiv oder wurde als „fehlendes Foto“ gemeldet.

## [1.0.0] – 2026-12-17

Die erste fertige Version von Stemmly: Stammbaum, Personen und Fotos in einer
GEDCOM-Datei, die dir gehört – ohne Konto und ohne Cloud. Sie enthält alles
aus den drei Vorabversionen; einen Überblick über alle Funktionen gibt es
unter https://stemmly.app/features/. Wer schon eine Vorabversion nutzt,
bekommt diese Version als Update angeboten (die `.deb`- und `.rpm`-Pakete
bitte von Hand neu installieren).

Gegenüber 1.0.0-beta.3 ist neu:

### Neu

- **KI direkt fragen – mit dem Anbieter deiner Wahl:** Neben Claude von
  Anthropic stehen jetzt auch OpenAI, Google (Gemini), Mistral AI und jeder
  Dienst mit OpenAI-kompatibler Schnittstelle zur Wahl, etwa OpenRouter oder
  eine KI auf deinem eigenen Rechner (Ollama, LM Studio) – dann verlassen die
  Angaben den Rechner nicht. Das Modell wählst du in den Einstellungen; für
  jeden Anbieter liegt ein eigener Schlüssel im Schlüsselbund.
- **KI-Programme außer Claude Desktop:** Unter „Andere MCP-Programme
  einrichten“ zeigt Stemmly den Eintrag, mit dem jedes Programm mit
  MCP-Unterstützung auf den geöffneten Stammbaum zugreifen kann.
- **Erweiterte Einstellungen:** Wer tiefer einsteigen will, schaltet sie unter
  „Einstellungen → Allgemein“ ein. Dann lassen sich Forschungsländer wählen
  (das Globus-Menü zeigt nur passende Archive) und eigene Suchziele mit einer
  Suchadresse anlegen. Für die KI gibt es eigene Hinweise, angepasste
  Aufgabentexte und eigene Aufgaben – für alle drei Wege. Bei Claude lassen
  sich Denkaufwand, Zahl der Internetsuchen, eine Beschränkung auf die Seiten
  der Suchziele und eine Kostenwarnung einstellen, für KI-Programme einzelne
  Werkzeuge abschalten (etwa nur Lesen). Alles lässt sich als Datei teilen,
  ohne API-Schlüssel.

### Verbessert

- Die Einstellungen sind in Bereiche gegliedert: Allgemein, Recherche, KI und
  – wenn eingeschaltet – Erweitert.
- In der Detailansicht einer Person passt der Globus-Knopf „Im Internet
  suchen“ wieder vollständig in die Zeile; der Knopf daneben heißt kurz „Im
  Stammbaum“.

## [1.0.0-beta.3] – 2026-12-16

### Neu

- **Mit KI recherchieren (wahlweise):** Nach dem Einschalten unter
  „Einstellungen → KI-Unterstützung“ hilft eine KI bei einer Person: mit einem
  Rechercheplan, beim Erklären von Unstimmigkeiten, beim Entwurf einer
  Lebensgeschichte oder beim Lesen einer alten Urkunde. Drei Wege: den Auszug
  in einen KI-Chat deiner Wahl kopieren und die Antwort wieder einfügen; mit
  eigenem Anthropic-Schlüssel Claude direkt fragen (mit Kostenschätzung
  vorab, der Schlüssel liegt im Schlüsselbund); oder Claude Desktop über eine
  Erweiterung auf den geöffneten Stammbaum zugreifen lassen. Lebende Personen
  sind immer anonymisiert. Vorschläge kommen nie direkt in den Stammbaum: Du
  prüfst sie einzeln wie ein Paket aus der Familie, übernommene Angaben
  erhalten die Quelle „KI-Vorschlag (ungeprüft)“.

### Behoben

- **Porträts im Stammbaum:** Mit dem Schalter „Fotos“ zeigten Stammbaum,
  Ahnentafel und Personenliste in der Desktop-App nur die Initialen statt der
  Porträts. Aus demselben Grund fehlten Fotos in der Familienchronik, in
  Änderungspaketen und in GEDZIP-Dateien. Stemmly liest die Fotos jetzt auf
  einem Weg, den alle Systeme erlauben.

### Gut zu wissen

- **Dritte Vorabversion zum Ausprobieren.** Wer eine frühere Vorabversion
  installiert hat, lädt diese Version bitte von der Release-Seite herunter
  und installiert sie darüber.
- Die **KI-Unterstützung** ist ausgeschaltet, bis du sie unter
  „Einstellungen“ einschaltest. Unter Linux braucht der eigene API-Schlüssel
  einen Schlüsselbund des Systems (zum Beispiel GNOME Keyring oder KWallet).

## [1.0.0-beta.2] – 2026-12-16

### Neu

- **Familienchronik als Buch:** Aus den Vorfahren oder Nachkommen einer
  Person entsteht ein druckfertiges Buch als PDF – mit Titelseite,
  Inhaltsverzeichnis, Ahnentafel, einem Kapitel je Generation mit Porträts,
  Lebensdaten, Familien, Geschichten und Fotos, dazu Zeitleiste,
  Quellenverzeichnis sowie Namens- und Ortsregister mit Seitenzahlen. Du
  wählst, was hinein soll, ob lebende Personen geschützt werden, A4 oder A5
  und ob das Buch doppelseitig gebunden wird. Zu finden unter „Berichte“.
- **Personen auf Fotos markieren:** Klick auf ein Foto im Personenpanel –
  auch auf ein Familienfoto wie das Hochzeitsbild – und einen Rahmen um ein
  Gesicht ziehen, dann die Person wählen. Partner und Kinder der Familie
  schlägt Stemmly gleich vor. Die Namen lassen sich auf dem Foto einblenden,
  und der Ausschnitt dient als Porträt der Person. Rahmen lassen sich mit der
  Maus oder den Pfeiltasten verschieben und in der Größe ändern. Markierungen
  kommen beim Austausch in der Familie mit; du entscheidest einzeln, ob du
  sie übernimmst. Ausschnitte aus MyHeritage werden erkannt.
- **Porträts in Stammbaum, Ahnentafel und Personenliste:** Mit dem neuen
  Schalter „Fotos“ erscheint bei jeder Person ihr Porträt – bei markierten
  Gruppenfotos der passende Ausschnitt, ohne Foto die Initialen. Die Porträts
  sind auch im Ausdruck, im PDF und im SVG-Export enthalten.
- **Zeitleiste:** Das Leben einer Person als Zeitstrahl, mit ihrem Alter bei
  jedem Ereignis. Auf Wunsch erscheinen auch Geburt, Heirat und Tod von
  Eltern, Geschwistern, Partnern und Kindern sowie das Weltgeschehen der
  Zeit – passend zu den Ländern, in denen die Person lebte. Bei
  Ausgewanderten sind das vor der Auswanderung andere Ereignisse als danach.
  Du findest die Zeitleiste in der Seitenleiste und bei jeder Person unter
  „Weitere Aktionen“; sie lässt sich drucken, als PDF speichern oder als SVG
  exportieren.
- **Im Internet suchen:** Über den Globus-Knopf bei einer Person startest du
  eine fertig ausgefüllte Suche bei FamilySearch, GEDBAS, den
  Online-Ortsfamilienbüchern, Matricula, Archion und weiteren Angeboten. Die
  Suche öffnet sich in deinem Browser; Stemmly selbst schickt nichts ab. Bei
  Personen, die vermutlich noch leben, gibt es keine Suchlinks. Welche
  Angebote erscheinen, stellst du unter „Einstellungen“ ein.
- **GEDCOM-7-Dateien öffnen:** Stammbäume im neueren Format GEDCOM 7 (zum
  Beispiel aus neueren Versionen anderer Programme) lassen sich jetzt öffnen.
  Stemmly wandelt sie beim Öffnen in sein Speicherformat GEDCOM 5.5.1 um und
  speichert sie als neue Datei; das Original bleibt unverändert. Angaben, für
  die es in GEDCOM 5.5.1 keinen Platz gibt, bleiben in der Datei erhalten.
- **Fotos aus anderen Programmen:** Fotos, die als eigener Medien-Eintrag
  gespeichert sind (so machen es GEDCOM 7 und viele Programme), erscheinen
  jetzt auch bei der Person. Vorher zeigte Stemmly nur Fotos, die direkt bei
  der Person eingetragen waren.
- **GEDZIP-Dateien übernehmen:** Eine GEDZIP-Datei (`.gdz`, Stammbaum und
  Fotos in einer Datei) wird beim Öffnen zu einem neuen Stammbaum: Du wählst,
  wo die neue Datei liegen soll, die Fotos kommen in den Ordner „medien“
  daneben. Übernommen werden nur Bilder; andere Dateien wie Tonaufnahmen
  nennt der Hinweis danach. Die GEDZIP-Datei selbst bleibt unverändert.
  Ein Doppelklick auf eine `.gdz`-Datei öffnet sie direkt in Stemmly.
- **Als GEDCOM 7 oder GEDZIP weitergeben:** Bei „Kopie zum Weitergeben“
  wählst du jetzt das Format: GEDCOM 5.5.1 wie bisher, GEDCOM 7 oder GEDZIP
  (GEDCOM 7 mit allen Fotos in einer Datei). Der Schutz lebender Personen und
  die übrigen Einstellungen gelten für alle Formate. Was GEDCOM 7 nicht mehr
  kennt, nennt der Hinweis danach; Fotos, die fehlen, bleiben als Verweis in
  der Datei.
- **Ahnentafel und Fächer** lassen sich jetzt wie der Stammbaum mit Mausrad
  oder zwei Fingern zoomen und mit der Maus verschieben; „Zentrieren“ holt
  alles wieder ins Bild.
- **Mit einem Paket anfangen:** Wer noch keinen eigenen Stammbaum hat, kann
  ein Änderungspaket aus der Familie direkt als neuen Stammbaum beginnen.
- **Geschichten:** Text kann jetzt zugleich fett und kursiv sein.
- **Ereignisse aus Ancestry** wie der Militärdienst erscheinen jetzt in der
  Personenansicht (vorher blieben sie nur in der Datei erhalten).

### Verbessert

- **Karte:** Größere Städte erscheinen jetzt grau zur Orientierung. Liegen
  alle Orte nah beieinander, zoomt die Karte nicht mehr so weit hinein, dass
  nur noch eine leere Fläche zu sehen ist.
- **Karte:** Bei schmalem Fenster oder offenem Personen-Panel bleibt die
  Filterleiste übersichtlich, und der Hinweis oben links verdeckt die
  Knöpfe „Hauptgebiet | Alle Orte“ nicht mehr.

### Gut zu wissen

- **Zweite Vorabversion zum Ausprobieren.** Vorabversionen bietet Stemmly
  nicht als Update an: Wer 1.0.0-beta.1 installiert hat, lädt diese Version
  bitte von der Release-Seite herunter und installiert sie darüber. Bitte
  arbeite weiter mit einer Kopie deiner Datei und melde, was dir auffällt.
- Windows und macOS warnen beim ersten Öffnen weiterhin, weil die Pakete noch
  nicht bei Microsoft und Apple registriert sind; die
  [Anleitung zur Installation](https://stemmly.app/help/install/) zeigt, wie
  es weitergeht.
- **Im Internet suchen** schickt Name, Lebensjahre und Orte erst dann an
  einen Anbieter, wenn du ihn anklickst – vorher verlässt nichts deinen
  Rechner.

## [1.0.0-beta.1] – 2026-12-14

### Neu

- **Stammbaum ansehen:** Stammbaum, Ahnentafel und Fächerdiagramm, Karte der
  Lebensorte, Personenliste, Verwandtschaftsrechner und Statistik.
- **Bearbeiten:** Personen, Ereignisse, Quellen und Fotos; Datumsangaben wie
  „um 1880“ lassen sich einfach eintippen. Alles lässt sich rückgängig machen.
- **Neuer Stammbaum in vier Schritten:** bei dir anfangen, Eltern und
  Großeltern ergänzen, speichern.
- **Beispiel-Familie** mit 264 erfundenen Personen zum Ausprobieren.
- **Umzugshilfe** für Stammbäume von MyHeritage, Ancestry, Gramps und anderen
  Programmen, samt Sichern der Fotos.
- **Austausch in der Familie:** Funde als Änderungspaket an Verwandte senden;
  die Empfängerin oder der Empfänger entscheidet Punkt für Punkt, was
  übernommen wird. Lebende Personen lassen sich dabei schützen.
- **Geschichten** zu Personen und Familien, mit Bildern.
- **Prüfen:** Datenfehler, mögliche Doppelte und uneinheitliche Ortsnamen
  finden und bereinigen.
- **Berichte und Export:** Ahnenliste, Nachkommenliste und Familienblatt als
  PDF, Diagramme als PDF oder SVG, Kopie zum Weitergeben mit Schutz lebender
  Personen.
- **Deutsch und Englisch**, helle und dunkle Darstellung, vier Schriftgrößen.
- **Updates:** Stemmly meldet neue Versionen und spielt sie auf Wunsch selbst
  ein (Windows, macOS, AppImage). Die Suche lässt sich in den Einstellungen
  abschalten.

### Gut zu wissen

- **Vorabversion zum Ausprobieren.** Bitte arbeite mit einer Kopie deiner
  Datei und melde, was dir auffällt. Windows und macOS warnen beim ersten
  Öffnen, weil die Pakete noch nicht bei Microsoft und Apple registriert sind;
  die [Anleitung zur Installation](https://stemmly.app/help/install/) zeigt,
  wie es weitergeht.
- Dein Stammbaum liegt als GEDCOM-Datei auf deinem Rechner. Es gibt kein
  Benutzerkonto, und Stemmly überträgt ihn nirgendwohin.
- Stemmly speichert verlustfrei: Angaben, die das Programm nicht kennt,
  bleiben in der Datei erhalten.
