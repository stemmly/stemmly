# Funktionen im Detail

Kurzfassung und Einstieg: [README](../README.md).

- **Startbildschirm**: Neuen Stammbaum beginnen, Datei öffnen oder die
  mitgelieferte Beispiel-Familie ansehen (erfundene Daten; sie wird beim
  ersten Öffnen im Datenordner der App angelegt, eigene Versuche darin
  bleiben erhalten); darunter die zuletzt geöffneten Dateien
- **Neuer Stammbaum**: Assistent „Fang bei dir an“ — du, deine Eltern, deine
  Großeltern in drei Schritten, dann Speicherort wählen. Es entsteht eine
  gewöhnliche GEDCOM-Datei; leere Felder werden ausgelassen
- **Navigation**: Seitenleiste mit den Hauptbereichen Stammbaum, Personen,
  Karte und den Werkzeugen Prüfen, Quellen, Verwandtschaft, Zeitleiste, Statistik,
  Berichte; einklappbar auf Symbole
- **Befehlspalette** (Strg+K): Personen und Befehle in einem Feld suchen,
  mit Pfeiltasten und Eingabetaste bedienen
- **Darstellung**: hell, dunkel oder wie das System; Schriftgröße in vier
  Stufen; Sprache Deutsch/Englisch (alles unter „Einstellungen“)
- **Updates** (Desktop-App): Stemmly meldet neue Versionen mit einer Karte
  unten rechts. Windows-Installer, macOS-App und AppImage laden das Update
  auf Knopfdruck und starten neu — erst nachdem ungespeicherte Änderungen
  gespeichert sind; `.deb`/`.rpm` verweisen auf die Download-Seite. Jedes
  Update ist signiert und wird vor dem Einspielen geprüft. Die Suche beim
  Start lässt sich in den Einstellungen abschalten, „Über Stemmly“ sucht
  von Hand. Ablauf eines Releases: [`release.md`](release.md).
- **Geschichten** (Bereich „Geschichten“ und im Personen-Panel): Erinnerungen
  und Erzählungen zu einer Person oder Familie, mit einfacher Formatierung
  (fett, kursiv, Zwischenüberschriften, Aufzählungen, Zitate) und Fotos.
  Gespeichert als gewöhnliche GEDCOM-Notiz mit der ersten Zeile
  „Geschichte: Titel“ — in anderen Programmen bleibt der Text lesbar.
  Geschichten stehen auf Wunsch in Ahnenliste, Nachkommenliste und
  Familienblatt, im Website-Export und gehen beim Austausch in der Familie
  samt ihren Fotos mit
- **Umzugshilfe** (Startbildschirm): führt Schritt für Schritt von
  MyHeritage, Ancestry, Gramps oder einem anderen Programm zu Stemmly —
  Anleitung zum Herunterladen des Stammbaums, Umzugsbericht (Personen,
  Herkunft, Zeichenkodierung, unlesbare Datumsangaben, Fotos), eigene Datei
  am gewünschten Ort, Fotos aus dem Internet sichern (MyHeritage). Die
  heruntergeladene Datei bleibt unverändert
- **Austausch in der Familie** (Bereich „Familie“): Funde als Paket
  (`.stemmly`) an Verwandte senden — Umfang wählbar, lebende Personen als
  Platzhalter, mit Fotos und Nachricht. Wer das Paket öffnet, sieht neue
  Personen, Ergänzungen und Abweichungen einzeln und entscheidet je Angabe;
  übernommen wird in einem rückgängig machbaren Schritt, auf Wunsch mit
  Quelle „Mitteilung von …“. Einzelheiten, Paketformat und
  Sicherheitsprüfungen: [austausch.md](austausch.md)
- **Ausschnitt weitergeben** (Personenpanel „Weitere Aktionen“, Bereich
  „Familie“, Befehlspalette): Ahnen und/oder Nachkommen einer Person (eine
  Linie), wahlweise mit Ehepartnern und Geschwistern, oder ein gespeicherter
  Filter; Vorschau mit Personen, Familien, Fotos und Größe. Ausgabe als ZIP
  mit GEDCOM 5.5.1 und Ordner `medien` (Verweise relativ), als `.ged` ohne
  Fotos oder als GEDZIP; Lebende wie im Datenschutz-Export, Aufgaben bleiben
  zurück (`excerpt.ts`).
- **Stammbaum**: interaktive „Sanduhr"-Ansicht (Vorfahren ↑, Nachkommen ↓) mit
  Pan/Zoom, einstellbarer Tiefe und Klick-Navigation
- **Personenliste**: durchsuch- und sortierbare Tabelle aller Personen
- **Detailpanel**: Ereignisse, Familienbeziehungen, Notizen, Quellen, Fotos
- **Ahnentafel & Fächerdiagramm**: mit SVG-Export
- **Editor**: Namen, Ereignisse, Notizen und Beziehungen (Eltern/Partner/Kinder)
  bearbeiten, Personen anlegen/löschen, Familien auflösen, Undo/Redo (Strg+Z/Y), Speichern (Strg+S).
  Daten lassen sich deutsch eingeben („um 1880“, „12.3.1890“, „zwischen 1900
  und 1910“, „vor Mai 1945“); das Feld zeigt beim Tippen, was gespeichert wird,
  und lehnt ungültige Daten (31.02.) ab
- **Fotos**: bei einem Server-Baum werden Bilder über den autorisierten
  Medien-Endpunkt (`/api/trees/:id/media/…`) ausgeliefert. Im Editor lassen sich
  Fotos hochladen (Upload nach `medien/`, relative `FILE`-Pfade), entfernen und
  als Hauptfoto (★ → `_PRIM Y`) markieren. In der Desktop-App liegen Fotos im
  Ordner `medien/` neben der .ged-Datei.
- **Personen auf Fotos markieren**: Ein Klick auf ein Foto im Detailpanel
  (Porträt, weitere Fotos, Fotos einer Familie wie das Hochzeitsbild) öffnet
  den Markier-Editor: Rahmen um ein Gesicht ziehen und die Person wählen,
  Rahmen verschieben und in der Größe ändern (Maus oder Pfeiltasten, mit Alt
  die Größe), Namen auf dem Foto ein- und ausblenden. Partner und Kinder einer
  Familie mit diesem Foto werden vorgeschlagen. Dasselbe Foto bei mehreren
  Personen wird erkannt (gleiche Datei oder gleicher Medien-Datensatz). Der
  Ausschnitt dient als Porträt im Detailpanel. Gespeichert wird er als `_CROP`
  (TOP/LEFT/HEIGHT/WIDTH in Pixeln wie GEDCOM 7 `CROP`) am Foto der Person;
  beim Export nach GEDCOM 7 wird daraus `CROP`. Ausschnitte von MyHeritage
  (`_POSITION`) werden gelesen. Markierungen reisen in Änderungspaketen mit und
  lassen sich einzeln annehmen.
- **Ansicht „Fotos“** (`PhotosView.svelte`, Kern `media-overview.ts`): alle
  Medien-Dateien des Baums mit ihren Verwendungen (Person, Familie, Ereignis,
  Beleg am Zitat, Quelle, Geschichte, Medien-Datensatz ohne Verweis), Filter und Suche, Klick öffnet den
  Dialog zum Markieren. Desktop zusätzlich: „Datei fehlt“ (Rust `scan_media`:
  Verweis im Ordner der Datei, außerhalb oder fehlend) mit „Ordner
  durchsuchen…“ (`find_media_files`, gleichnamige Bilder und PDF in Unterordnern),
  „Datei suchen…“, „In ‚medien‘ kopieren“ und „Verweis entfernen…“
  (`removeMediaReferences`, mit Rückfrage, rückgängig machbar); „Nicht
  verwendet“ (Bilder und PDF in `medien/` ohne Verweis) mit „Einer Person
  zuordnen…“; „Aus dem Internet“ mit „Jetzt sichern“. Umgebogen wird mit
  `relinkMedia` (nur die FILE-Zeilen, eine FORM-Endung und Bildpfade in
  Geschichten ändern sich). Es
  werden keine Dateien gelöscht.
- **Porträts in Diagrammen und Liste**: Schalter „Fotos“ in Stammbaum,
  Ahnentafel und Personenliste (gemerkt je Gerät, Standard aus). Gezeigt wird
  das Hauptfoto rund, auf den Ausschnitt zugeschnitten; ohne Foto die
  Initialen. Die Bilder werden einmal geladen und klein zwischengespeichert
  (`portraits.svelte.ts`), daher sind sie auch in SVG-Export und PDF enthalten.
- **Freigabe mit Rollen**: Eigentümer können Bäume per E-Mail für andere
  registrierte Nutzer freigeben — `editor` (lesen + speichern) oder `viewer`
  (nur lesen). Geteilte Bäume erscheinen in „Meine Stammbäume" mit Rollenbadge;
  für Leser sind die Bearbeiten-/Speichern-Steuerungen ausgeblendet.
- **Prüfen**: Unstimmigkeiten in Lebensdaten (z. B. Kind vor den Eltern oder
  nach dem Tod der Mutter geboren, Mutter bei der Geburt unter 12/über 55,
  Taufe vor Geburt). Ungenaue Daten („um 1880“, „vor 1900“) lösen nur dann
  einen Befund aus, wenn der Widerspruch sicher ist; bewusst korrekte Fälle
  lassen sich als „geprüft“ markieren. Dazu Forschungslücken als Listen
  (Geburtsdatum fehlt, Linienende, Tod fehlt, ungenaue Daten, Ort fehlt, ohne
  Quelle …). Prüfhinweise erscheinen auch im Detailpanel.
- **Verwandtschaft**: „Wie ist B mit A verwandt?“ — deutsche Bezeichnungen
  (Großonkel, Cousine 2. Grades, 1 Generation jünger, halbbürtig), angeheiratete
  Verwandte (Schwager, Schwiegervater, „Großvater der Ehefrau“) und sonst der
  kürzeste Weg als Kette; Diagramm über den gemeinsamen Vorfahren.
- **Zeitleiste**: das Leben einer Person als Zeitstrahl mit ihrem Alter bei
  jedem Ereignis; auf Wunsch Geburt, Heirat und Tod von Eltern, Geschwistern,
  Partnern und Kindern sowie Weltgeschehen. Das Weltgeschehen ist eine eigene,
  kleine Liste (Schwerpunkt Mitteleuropa und Nordamerika, auch Wichtiges für
  die Forschung wie Kirchenbuchpflicht, Kalenderumstellung und Standesämter);
  gezeigt wird, was in die Lebenszeit fällt und zu den Ländern der Wohnorte
  passt – bei Auswanderern vor und nach der Auswanderung verschieden. Aufruf
  über die Seitenleiste oder „Weitere Aktionen“ im Personenpanel; Drucken /
  PDF und SVG-Export wie bei den Diagrammen.
- **Drucken / PDF**: Stammbaum, Ahnentafel, Fächer und Zeitleiste als Vektor-PDF in A4–A0
  oder als Poster auf A4-Seiten mit Schnittmarken; Titel und Fußzeile.
- **Datenschutz-Export**: GEDCOM-Kopie zum Weitergeben, lebende Personen
  anonymisiert oder entfernt (Erkennung auch ohne eigenes Geburtsdatum über
  Eltern, Kinder, Partner, Heirat); optional ohne Notizen/Fotos/Quellen.
- **Karte & Orte**: Familienorte auf einer Karte (Filter nach Ereignisart und
  Zeitraum, Lebensweg der gewählten Person); Orte bereinigen —
  Schreibweisen vereinheitlichen („Germany“ ↔ „Deutschland“, „NRW“), umbenennen,
  Koordinaten aus einem **Offline-Ortsverzeichnis** (GeoNames) vorschlagen.
  Koordinaten werden als GEDCOM-Standard (`PLAC/MAP/LATI/LONG`) gespeichert.
  Es werden keine Ortsnamen an Online-Dienste geschickt.
- **Datenfehler**: Reiter „Datenfehler“ unter „Prüfen“ findet ungültige
  Datumswerte (mit Korrekturvorschlag, auch als Sammelkorrektur),
  Ahnenschleifen, einseitige Verweise, leere Familien und solche mit nur einer
  Person (ohne Kinder, Ereignisse und Notizen), Verweise ins Leere und
  unbenutzte Datensätze; Reparaturen mit einem Klick, rückgängig machbar.
  Dazu nicht verbundene Gruppen (`groups.ts`: Zusammenhang über
  HUSB/WIFE/CHIL, FAMS/FAMC und ASSO; Hauptteil = Gruppe der festgelegten
  Hauptperson bzw. die größte), als „bewusst getrennt“ markierbar (`checkedIssues`,
  Schlüssel `disconnected|<kleinste Xref>`).
  Beim Öffnen fasst ein Importbericht die Datei zusammen.
- **Versionsverlauf** (Server-Bäume): „Versionen…“ zeigt alle gespeicherten
  Stände mit Autor und Änderungen; herunterladen oder als neue Version
  wiederherstellen. Desktop: Sicherungsarchiv `Stemmly-Backups/` neben der
  Datei (einmal am Tag, vor riskanten Aktionen, nach fremden Änderungen;
  ausgedünnt auf 7 Tage, 4 Wochen, 12 Monate; geschützte Kopien `__keep`),
  Dialog „Sicherungen…“ mit Vergleich und Wiederherstellen, Wächter gegen
  Datenverlust (`shrinkCheck`).
- **Baum-Einstellungen**: „geprüft“-Markierungen u. a. gelten für alle Nutzer
  eines Server-Baums bzw. liegen am Desktop in `<datei>.ged.stemmly.json`.
- **Quellen**: Ansicht „Quellen“ mit Archiven (Signatur), Fundstellen
  („zitiert bei …“), Löschen und Zusammenführen doppelter Quellen; im Editor
  Zitate je Person und Ereignis mit Fundstelle, Vertrauensstufe
  (primär/sekundär/fraglich/unzuverlässig), Datum und Transkription.
- **Belege** (Kern `media-file.ts`, `linkMedia`, `evidenceMedia`): Bilder und
  PDF hängen als `OBJE` am Zitat (oder an der Quelle). Im Detailpanel stehen
  sie als Vorschau beim Ereignis und am Zitat; `MediaViewer.svelte` zeigt sie
  mit Zoom und Verschieben neben Fundstelle und Transkription. „Beleg
  hinzufügen…“ nimmt eine neue oder schon verwendete Datei (Verweis auf den
  Medien-Datensatz, falls es einen gibt). Dateien an einem Zitat gelten nicht
  als Foto der Person: eigener Abschnitt „Dokumente und Belege“, Porträt nur
  mit `_PRIM Y`. PDF öffnet Rust (`open_media`) im Standardprogramm – nur im
  Ordner des Stammbaums und nur, wenn der Inhalt mit `%PDF-` beginnt.
- **Belegstand** (Kern `evidence-level.ts`): bester Beleg je Geburt/Taufe,
  Heirat und Tod/Bestattung – primär, sekundär, fraglich, ohne Bewertung, nur
  fremder Stammbaum, nur Quelle an der Person bzw. Familie, ohne Quelle,
  Angabe fehlt; dazu „mit Belegbild“. Daraus die Lücke und Filterregel
  „Ereignis ohne Quelle“ (`uncited`) und wahlweise in der Ahnenliste je
  Person und je Generation. `QUAY` außerhalb von 0–3 gilt als nicht bewertet;
  Quellen mit `_TYPE` `Smart Matching` oder `Discovery` (MyHeritage) heißen
  „fremder Stammbaum“ und zählen im Filter höchstens als „unzuverlässig“. Die
  Datei bleibt unverändert.
- **Ordnung im Medien-Ordner** (Desktop; Kern `media-rules.ts`,
  `media-order.ts`): Ablageregel je Stammbaum (`TreeSettings.media`) mit
  Vorlage (flach, nach Art, nach Art und Quelle), Ordnernamen und
  Namensmuster; Ordner und Kurzname je Quelle änderbar. Neue Dateien bekommen
  einen änderbaren Vorschlag (`MediaPlaceDialog.svelte`). „Medien
  sortieren…“ (`planMediaOrder`, `MediaSortDialog.svelte`) teilt die Dateien
  in „wird verschoben“, „unklar“ und „schon richtig“. Verschoben wird in drei
  Schritten (Rust `media_move.rs`): kopieren und vergleichen, geschützte
  Sicherung und `.ged` speichern, dann erst die alten Dateien entfernen – ein
  Abbruch hinterlässt höchstens doppelte Dateien. Protokoll
  `medien/umbenennungen.csv`; darüber laufen „Letzte Sortierung rückgängig
  machen“, das Anpassen alter Sicherungen und das Wiedererkennen von Fotos im
  Austausch. In Weitergaben mit geschützten Lebenden heißen deren Dateien
  `medien/datei-<prüfsumme>.<endung>` (`neutralizeMedia`).
- **Duplikate**: Reiter „Duplikate“ unter „Prüfen“ (Kölner Phonetik,
  Lebensdaten, Orte, Eltern, Partner) und „Zusammenführen mit…“ im
  Detailpanel; Vergleich nebeneinander, nichts geht verloren, rückgängig machbar.
  Schon beim Anlegen (Elternteil, Partner, Kind) weist der Personen-Dialog auf
  vorhandene Personen mit ähnlichem Namen und passendem Alter hin
  (`existingMatches` in `duplicates.ts`).
- **Schreibweisen** (`spelling.ts`): Reiter unter „Prüfen“ mit Werten je Art
  (OCCU, TITL nur an Personen, RELI, CAUS, EDUC, NATI) und Häufigkeit;
  Vorschläge über einen Vergleichsschlüssel (klein, ohne Akzente/Satzzeichen
  am Rand) und Damerau-Levenshtein (≤ 1 ab 5, ≤ 2 ab 9 Zeichen; weibliche
  Formen und Mehrzahl ausgenommen); „gehört nicht zusammen“ in
  `checkedIssues` (`spelling|<Art>|…`). **Suchen und Ersetzen** (`replace.ts`,
  Strg+H): Treffer je Feld, ohne Datum, Verweise, Kennungen, Dateipfade und
  Dateikopf; CONT/CONC als ein Feld, ersetzt wird nur in den betroffenen
  Zeilen (Round-Trip-Test). Beides als riskante Aktion (Sicherung vor dem
  Speichern).
- **Hauptperson** (`home.ts`): Ausgangspunkt des Stammbaums, gespeichert als
  `1 _ROOT @I…@` im Dateikopf (wie Family Historian; aus Gramps übernommen),
  sonst die erste Person der Datei. Start der Ansichten, Vorgabe in Berichten
  und Chronik; Ahnennummern nach Kekulé (`ancestorNumbers`, mehrere bei
  Ahnenschwund) im Personenpanel und wahlweise in der Ahnentafel. Beim
  Löschen der Person entfällt `_ROOT`, beim Zusammenführen folgt es.
- **Berichte**: Ahnenliste nach Kekulé (mit Ahnenschwund und Statistik),
  Nachkommenliste nach d'Aboville, Familienblatt — Vorschau und PDF mit
  Quellen als Fußnoten, Lebende optional anonymisiert.
- **Familienchronik als Buch** (im Dialog „Berichte“ und in der
  Befehlspalette): druckfertiges PDF über die Vorfahren oder Nachkommen einer
  Person – Titelseite mit Porträt, Impressum, Inhaltsverzeichnis mit
  Seitenzahlen und Links, Ahnentafel als Bildseite (4 Generationen, mit
  Porträts), ein Kapitel je Generation (Nummern nach Kekulé bzw. d'Aboville,
  Porträt aus dem Ausschnitt, Lebensdaten mit Quellenverweisen, Eltern,
  Familien mit Kindern, Geschichten, Notizen, Fotos und Familienfotos),
  Zeitleiste der Ausgangsperson mit Weltgeschehen, Quellenverzeichnis, Namens-
  und Ortsregister (zweispaltig, mit Seitenzahlen). Lebende anonymisieren,
  weglassen oder – nur für die Familie – mit allen Angaben. A4 oder A5; für
  doppelseitigen Druck mit Bindung breiterer Innenrand, Seitenzahlen außen,
  Kolumnentitel und Kapitelanfang rechts. Schrift Noto Serif (OFL) eingebettet;
  Vorschau des Inhalts im Dialog. Kern: `chronicle.ts`, Satz: `chronicle-pdf.ts`.
- **KI-Unterstützung** (Plan 6; aus, bis unter Einstellungen eingeschaltet):
  „Mit KI recherchieren…“ bei einer Person – Aufgaben Rechercheplan,
  Unstimmigkeiten erklären, Lebensgeschichte, Dokument transkribieren. Auszug
  (`ai.ts`) mit Lebensdaten, GEDCOM-Daten, Quellen, Familie, Lücken und
  Prüfhinweisen; Lebende anonymisiert, für lebende Personen kein Auszug.
  Festes JSON-Antwortformat; Vorschläge (Ereignis mit Quelle, Notiz,
  Geschichte, Aufgabe) öffnen sich als Änderungspaket in der Vorschau und
  erhalten beim Übernehmen die Quelle „KI-Vorschlag (ungeprüft)“, Modell und
  Datum am Zitat. Drei Wege: **6A** Text kopieren und Antwort einfügen;
  **6C** Claude direkt (Desktop, eigener Anthropic-Schlüssel im
  Schlüsselbund, Anfragen nur über den Rust-Befehl `ai_fetch` an
  api.anthropic.com, offizielles SDK, Claude Opus 5.5 mit
  `fallbacks: "default"`, Websuche beim Rechercheplan, Kostenschätzung über
  count_tokens); **6B** MCP-Zugang für Claude Desktop und andere Programme
  (lokaler Endpunkt nur auf 127.0.0.1 mit Token, Werkzeuge `search_people`,
  `read_person`, `list_research_gaps`, `check_tree`, `read_photo`,
  `propose_changes` in `mcp.ts`; Erweiterung `.mcpb` mit Node-Brücke aus
  `mcp-bundle.ts`; Protokoll der Abrufe in den Einstellungen).
- **Datenschutz für Leser** (Server-Bäume): Leser ohne Freigabe „sieht
  Lebende“ erhalten Baum, Versionen und Fotos nur bereinigt (Modus pro Baum
  im Freigabe-Dialog).
- **Erweitertes Datenmodell**: mehrere Elternfamilien (leiblich, adoptiert,
  Pflege) mit Umschalter „⇄“ in Stammbaum und Ahnentafel; mehrere Namen
  (Geburts-, Ehename …) mit Titel, Namenszusatz („von“), Rufname
  (unterstrichen) und Spitzname; Geschlecht „unbekannt“; 47 Ereignistypen inkl.
  Familienereignissen; Paten, Trauzeugen u. a. (`ASSO`) in beiden Richtungen;
  julianischer, jüdischer und französischer Kalender („3. März 1690 (jul.)“,
  Eingabe „3.3.1690 jul.“) und Doppeldatierung („1700/01“); **Datumsrechner**
  „Aus Alter berechnen…“ an der Geburt: Geburt aus dem Alter an einem
  Ereignis (auch Familienereignis) oder an einem frei eingegebenen Datum, im
  Kalender des Ereignisses, als `BET …`/`CAL …`; das Alter wird als `AGE`
  am Ereignis vermerkt (`age-calc.ts`)
- **Import alter Dateien**: ANSEL, ANSI (Windows-1252), IBM-PC und UTF-16
  werden beim Öffnen bzw. Hochladen nach UTF-8 umgewandelt; UTF-8-Zeichen, die
  MyHeritage an `CONC`-Umbrüchen zerteilt, werden wieder zusammengesetzt. Die
  Desktop-App speichert dann als neue Datei, das Original bleibt erhalten
- **Filter**: kombinierbare Personenfilter (Name auch ähnlich klingend,
  Lebensdaten, Ort, Ereignis, Vorfahren/Nachkommen von X, verwandt mit X,
  Quellen, Lebende, Markierung, geändert seit …) mit UND/ODER/NICHT; gelten für
  Personenliste und Karte, als Teilbaum-Export und als Bericht „Personenliste“
- **Orte**: Hierarchie (Land → Region → Kreis → Ort), historische Ortsnamen
  („Breslau – heute Wrocław“), Hinweis auf abweichende Kreise (Gebietsreform)
- **Gleichzeitiges Bearbeiten** (Server-Bäume): Speicherkonflikte werden nach
  Datensätzen zusammengeführt; nur bei derselben Person entscheidet man selbst
- **Änderungsdatum**: geänderte Datensätze erhalten `CHAN` (abschaltbar);
  Reiter „Änderungen“ unter „Prüfen“
- **Statistik & Jahrestage**: Lebenserwartung, häufigste Namen und Orte,
  Rekorde; „heute vor … Jahren“ und Geburtstage der nächsten Tage
- **Geburtstags- und Gedenkkalender** („Berichte“ → „Kalender…“, Statistik →
  „Jahrestage“, Befehlspalette): Jahrestage mit genauem Tag für alle, die
  Verwandten einer Person samt Ehepartnern oder einen Filter; Geburts- und
  Hochzeitstage Lebender nur mit Häkchen (Hinweis „nur für die Familie“).
  Ausgabe als immerwährender PDF-Kalender (A4 quer, ein Monat je Seite) oder
  als `.ics` mit `RRULE:FREQ=YEARLY` ab dem laufenden Jahr, 29. Februar am
  letzten Februartag (`family-calendar.ts`, `calendar-pdf.ts`)
- **Aufgaben & Markierungen**: Forschungsaufgaben je Person (als GEDCOM-Notiz),
  farbige Markierungen (z. B. „Forschung offen“)
- **Website-Export**: eine HTML-Datei mit Namensindex und Suche, nur Verstorbene
- **Gramps-Import**: `.gramps`-Dateien (Gramps XML) öffnen bzw. hochladen
- **Verlustfreies Speichern**: unbekannte Hersteller-Tags (`_UID`, `RIN`, …)
  bleiben erhalten; ohne Änderungen ist der Round-Trip byte-identisch.
  Vor dem Überschreiben sichert das Archiv den Stand auf der Platte nach
  `Stemmly-Backups/`.
