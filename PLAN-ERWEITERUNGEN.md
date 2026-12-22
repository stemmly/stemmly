# Umsetzungsplan: Erweiterungen nach 1.0

Grundlage: die Liste „Was Stemmly (noch) nicht kann“ auf der Homepage
(`apps/website/src/i18n/de.ts`, `features.notYet`) und die Ideensammlungen vom
15.12.2026 (1–7, erledigt) und vom 17.12.2026 (8–16), dazu Wünsche vom
18.12.2026 (17) und vom 20.12.2026 (18) sowie die Auswertung einer
agentisch gepflegten GEDCOM-Datei vom 22.12.2026 (19–24). Eine Aufgabe
beginnt erst, wenn die vorige erledigt oder bewusst zurückgestellt ist.

**Reihenfolge ab 18.12.2026** (Version 1.1 vor der Startwoche am
12.–14.01.2027): 8 → 17 → 12 → 13, danach 9 und die übrigen in der
Nummernfolge.

**Version 1.2.0 (beschlossen 20.12.2026, fertig bis etwa 08.01.2027, vor der
Startwoche):** Thema Datensicherheit und Datenqualität —
18 → 16a (nicht verbundene Gruppen) → 16b (Hauptperson) → 14. Foto-Übersicht
(15) nur, wenn alles andere früh fertig ist. Dazu ohne Programmieraufwand:
das Update von 1.1.0 auf 1.2.0 in installierten Apps praktisch prüfen und
den offenen Test mit Claude Desktop (aus 6) nachholen. Danach 9 und die
übrigen in der Nummernfolge.

**Nach 1.2.0 (beschlossen 22.12.2026):** 19 → 20 → 21 → 22 → 9 → 10 (mit
Eingangsordner) → 23 → 24, danach die übrigen in der Nummernfolge. 19 ist ein
Fehler und kommt in die nächste Fehlerversion. Diese Reihenfolge ersetzt das
„danach 9“ in den beiden Absätzen darüber.

**Version 1.3.0 (beschlossen 22.12.2026):** Thema Belege und Medien-Ordnung —
20 → 21 → 22, dazu der Fix aus 19. Nicht enthalten: der Belegstand als Punkt
in der Ahnentafel (aus 22) und das Sortieren bei Server-Bäumen (21). Danach
zuerst eine lokal gebaute Vorabversion 1.3.0-beta.1 für Linux zum Testen an
einer Kopie. Veröffentlicht wird vor der Startwoche nur, wenn der Test bis
etwa 08.01.2027 abgeschlossen ist, sonst danach. 9 und 10 folgen mit 1.4.0.

Legende: ☐ offen · ◐ in Arbeit · ✅ erledigt — Aufwand: S (≤ 1 Tag),
M (2–4 Tage), L (1–2 Wochen).

---

## Leitlinien (gelten für jede Aufgabe)

- **Ohne Internet bleibt der Normalfall.** Keine Funktion schickt von sich aus
  Daten nach außen. Was das Internet braucht, startet nur auf einen
  ausdrücklichen Klick und sagt vorher, was übertragen wird.
- **GEDCOM 5.5.1 bleibt das Speicherformat.** Unveränderte Datensätze bleiben
  byte-identisch; neue Angaben werden so abgelegt, dass andere Programme sie
  übergehen oder verstehen können.
- **Logik in `packages/gedcom-core`**, mit Unit-Tests (vitest); Oberfläche
  gemeinsam für Web und Desktop, Texte auf Deutsch und Englisch.
- **Definition of Done je Aufgabe:** `npm test` und `npm run check` grün,
  betroffene Smoke-Tests grün, Round-Trip der Testdateien byte-identisch,
  CHANGELOG (DE/EN), Hilfe und Funktionsseite der Homepage aktualisiert.

## Übersicht

| # | Erweiterung | Aufwand | Streicht/entschärft auf der Homepage |
|---|---|---|---|
| 1 | Suchlinks zu den Archiven | S–M | „Kein automatischer Abgleich mit Online-Archiven“ (entschärft) |
| 2 | GEDCOM 7 und GEDZIP | L | „GEDCOM 7 wird noch nicht gelesen oder geschrieben“ (gestrichen) |
| 3 | Zeitleiste | M | – (neue Funktion) |
| 4 | Personen auf Gruppenfotos markieren | M–L | – (neue Funktion) |
| 5 | Familienchronik als Buch | L | – (neue Funktion) |
| 6 | KI-Unterstützung (drei Wege A, B, C) | L+ | – (neue Funktion) |
| 7 | Experten-Einstellungen | M–L | – (neue Funktion) |
| 8 | Hinweis auf ein mögliches Duplikat beim Anlegen | S | – (neue Funktion) |
| 9 | Stammbaum einer Verwandten abgleichen (GEDCOM-Datei) | M–L | – (erweitert den Austausch) |
| 10 | Urkunde erfassen | L | – (neue Funktion) |
| 11 | Weitere Umzugshilfen (zuerst Ahnenblatt) | M je Programm | – (erweitert die Umzugshilfe) |
| 12 | Datumsrechner | S | – (neue Funktion) |
| 13 | Geburtstags- und Gedenkkalender | S–M | – (neue Funktion) |
| 14 | Schreibweisen vereinheitlichen, Suchen und Ersetzen | M | – (neue Funktion) |
| 15 | Fotos prüfen und Foto-Übersicht | M | – (neue Funktion) |
| 16 | Kleinere Ergänzungen | je S–M | – |
| 17 | Ausschnitt weitergeben (mit Fotos) | M | – (erweitert Export und Austausch) |
| 18 | Sicherungsarchiv für GED-Dateien (Desktop) | M | – (ersetzt die `.bak`-Rotation) |
| 19 | Bildpfade in Geschichten beim Umbiegen mitführen | S | – (Fehler aus 15) |
| 20 | Belegbilder am Zitat und PDF-Dokumente | M–L | – (neue Funktion) |
| 21 | Ordnung im Medien-Ordner (Regeln, Sortieren) | L | – (neue Funktion) |
| 22 | Belegstand je Ereignis | M | – (erweitert Prüfen und Berichte) |
| 23 | Recherche-Logbuch | M | – (neue Funktion) |
| 24 | KI-Vorschläge mit Belegbild und neuen Personen | M–L | – (erweitert 6B) |

Abhängigkeiten: 4 → 5 (Porträtausschnitte im Buch) · 3 → 5 (Zeitleiste als
Kapitel im Buch, optional) · 2 und 4 teilen sich die Frage, wie Bildausschnitte
gespeichert werden (GEDCOM 7 `CROP`) · 6 baut auf dem Familien-Austausch
(Änderungspakete, `exchange-*.ts`) und dem Datenschutz-Filter (`privacy.ts`) auf ·
8 nutzt die Duplikatsuche (`duplicates.ts`) · 9 und 10 nutzen Zuordnung und
Vorschau des Austauschs (`exchange-match.ts`, `exchange-import.ts`) · 10 baut
auf der KI-Transkription aus 6 auf, funktioniert aber auch ohne KI · 17 nutzt
Teilbaum-Export (`subsetGedcom` in `filters.ts`), Personenfilter und Paketbau
des Austauschs (`exchange-create.ts`) · 19 → 21 (Pfade in Geschichten) · 20 → 21
(Regeln gelten gleich für alle Dateiarten) · 20 → 22 („mit Belegbild“) · 20 und
21 → 10 (Beleg am Zitat, Ablage) · 21, 22 und 23 → 24.

---

## 1. Suchlinks zu den Archiven · S–M — ✅ erledigt (Homepage im Quelltext, online mit dem Release)

Ziel: Bei einer Person mit einem Klick in passenden Online-Archiven und
Datenbanken suchen. Stemmly baut nur die Adresse zusammen und öffnet sie im
Browser (`openExternal` in `src/lib/links.ts`); es gibt keinen Abruf aus der
App heraus.

- [x] Liste der Ziele festlegen und URL-Formate prüfen (15.12.2026, Formulare
      und Ergebnisseiten): FamilySearch, Ancestry, Find a Grave, GEDBAS,
      Online-OFB (Metasuche genealogy.net, `partner3`), Grabsteine (Latin-1!),
      Verlustlisten 1. Weltkrieg, Matricula, Archion, GOV
- [x] Adressen-Bausteine in `gedcom-core` (`web-search.ts`: `personSearchQuery`,
      `SEARCH_TARGETS`, `orderedSearchTargets`), Tests in `web-search.test.ts`
- [x] Globus-Menü „Im Internet suchen“ in der Personenansicht; Ziele ohne
      passende Angaben ausgegraut (z. B. kein Nachname, kein Ort, Verlustlisten
      nur bei möglichen Kriegsteilnehmern)
- [x] Datenschutz: bei vermutlich lebenden Personen kein Menü (Grenze aus den
      Baum-Einstellungen, `analysis.living`)
- [x] Einstellung: Ziele ein- und ausblenden (`prefs.hiddenSearchTargets`),
      Reihenfolge nach Sprache (deutsche Archive zuerst bei DE)
- [x] Desktop: Rechner in `capabilities/default.json` freigegeben, Test
      `src/lib/web-search-hosts.test.ts` hält beides gleich
- [x] Smoke-Test in `smoke:extras`, CHANGELOG (DE/EN)
- [x] Homepage-Punkt „Kein automatischer Abgleich …“ umformuliert („… wohl
      aber fertige Suchen bei Archiven mit einem Klick“), Funktion „Im Internet
      suchen“ in der Gruppe „Prüfen und aufräumen“, Hilfeseite
      `search-online.md` (DE/EN) – 16.12.2026, online mit dem nächsten Release
- [ ] Optional später: Suchlink an einer Forschungsaufgabe und in der
      Ortsliste (Ort → Matricula/Archion/GOV)

Nicht aufgenommen: Volksbund-Gräbersuche (verlangt vor jedem Ergebnis Name,
Anschrift und E-Mail). Offen zu beobachten: Das Ancestry-Format ließ sich nicht
direkt prüfen (Seite sperrt automatische Abrufe); im Browser einmal von Hand
ausprobieren.

## 2. GEDCOM 7 und GEDZIP · L — ✅ erledigt (Homepage im Quelltext, online mit dem Release)

Ziel: GEDCOM-7-Dateien öffnen und Stammbäume als GEDCOM 7 oder als GEDZIP
(Stammbaum und Fotos in einer Datei) weitergeben. Gespeichert wird weiter in
5.5.1; GEDCOM 7 ist ein Import- und Exportformat.

- [x] Erkennung beim Öffnen (`HEAD/GEDC/VERS 7.x`, `isGedcom7`) im Browser,
      beim Hochladen und auf dem Desktop; `.gdz` siehe GEDZIP lesen
- [x] Umwandlung 7 → 5.5.1 in `gedcom-core` (`gedcom7.ts`, 15.12.2026):
      `@`-Schreibweise, `SNOTE` → `NOTE`, HTML-Notizen → Text, Kalender und
      `BCE`, `PHRASE` an Daten (`(…)` bzw. `INT … (…)`), Wochen im Alter,
      Aufzählungswerte klein, `OTHER` + `PHRASE` → Text, `ROLE` → `RELA`,
      Datei-URIs → Pfade, MIME → Endung, `MEDI` → `TYPE`, `LANG` im Kopf als
      Sprachname, `RESN`-Liste → ein Wert, Datensätze ohne Kennung.
      Ohne Gegenstück → `_TAG` mit unverändertem Inhalt (`_UID`, `_EXID`,
      `_CREA`, `_SDATE`, `_NO`, `_SCHMA`, `_CROP`, `_TRAN`, `_LANG`, `_MIME`,
      `_PHRASE`, `_INIL`); `@VOID@` ohne Angaben entfällt, mit Angaben →
      `_TAG`, Quelle `@VOID@` → beschriebene Quelle. Gespeichert wird immer
      als neue Datei (`…-stemmly.ged`), wie bei Gramps
- [x] Nebenbei behoben: Fotos als Verweis auf einen Medien-Datensatz
      (`1 OBJE @O1@`, GEDCOM 7 und viele 5.5.1-Programme) zeigt Stemmly jetzt
      an (`mediaOf(node, model)`); `_CREA`/`_NO` gelten nicht als Ereignis
- [x] Umwandlung 5.5.1 → 7 für den Export (`gedcom7-export.ts`, 16.12.2026)
      nach https://gedcom.io/migrate: `CONC` angefügt, `@` nur am Anfang
      verdoppelt, `NOTE`-Datensätze/-Verweise → `SNOTE`, Kalender ohne
      Escape, `B.C.` → `BCE`, Doppeljahr → späteres Jahr + `PHRASE`,
      `INT …(…)`/`(…)` → Datum + `PHRASE`, ungültige Daten nur als `PHRASE`,
      `CHILD`/`INFANT`/`STILLBORN` → `< 8y`/`< 1y`/`0y` + `PHRASE`,
      Aufzählungen groß bzw. `OTHER` + `PHRASE`, `RELA` → `ROLE`, eigene
      Rollen wie `PRIN` → `_PRIN`, `RIN`/`AFN`/`RFN` → `EXID` mit Typ-URI,
      eingebettete Fotos und Quellen → Datensätze (gleiche nur einmal),
      Pfade → URI, Endung → MIME, `TYPE` → `MEDI`, `ROMN`/`FONE` → `TRAN`,
      Alias-Text → `NAME` mit `TYPE AKA`, Kennungen nach `@[A-Z0-9_]+@`,
      Verweise ins Leere → `@VOID@`; entfällt: `SUBN`, `BLOB`, `CHAR`,
      `HEAD.FILE`. Was der Import als `_UID`, `_EXID`, `_CROP` … aufbewahrt
      hat, wird wieder Standard. `SCHMA`: Stemmly hat keine eigenen,
      dokumentierten Tags; undokumentierte Erweiterungen (`_PRIM`,
      `_RUFNAME` …) sind in GEDCOM 7 erlaubt und bleiben ohne `SCHMA`.
      Der Import ist dafür ergänzt (`EXID` → `RIN`/`AFN`/`RFN`, Altersworte,
      Doppeljahre, `_PRIN` → `PRIN`, `REPO @VOID@`, `TRAN` → `ROMN`/`FONE`)
- [x] Bericht nach Import/Export: Import im Importbericht und im
      Umzugsbericht; Export: Hinweis nennt, was GEDCOM 7 nicht kennt
      (`Gedcom7Export.lost`), und bei GEDZIP fehlende Fotos. Die Zählung je
      Art (`changes`) steht für einen ausführlicheren Bericht bereit
- [x] GEDZIP lesen (15.12.2026, `gedzip.ts`, `src/lib/gedzip.ts`): `gedcom.ged`
      in der Wurzel (7 oder 5.5.1, jede Kodierung), Grenzen wie bei den
      Änderungspaketen, nur Bilder mit passendem Inhalt; Ton, Video, PDF und
      fehlende Dateien bleiben als Verweis stehen und werden gezählt. Desktop:
      Speichern-Dialog für die neue `.ged`, Fotos nach `medien/`
      (`import_media_bytes`), `read_package` liest auch `.gdz`, `.gdz` als
      Startdatei/„Öffnen mit“/Drag&Drop. Server: Baum anlegen, Fotos
      hochladen, Pfade per `PUT` eintragen (Schritt in `smoke:web`, gegen den
      echten Server geprüft). Dateizuordnung `.gdz` (16.12.2026) in
      `tauri.conf.json`, `packaging/linux/stemmly-mime.xml` und Metainfo,
      MIME-Typ `application/vnd.familysearch.gedcom+zip` (IANA)
- [x] GEDZIP schreiben (16.12.2026, `buildGedzip`): „Kopie zum Weitergeben“
      hat die Formate GEDCOM 5.5.1, GEDCOM 7 und GEDZIP, mit denselben
      Filtern. Fotos über dieselbe Lesefunktion wie die Änderungspakete
      (Desktop, Server, Demo); relative Pfade bleiben, sonst
      `media/0001-name`; Grenzen wie bei den Paketen, damit Stemmly die
      eigene Datei wieder liest; fehlende Fotos bleiben als Verweis
- [x] Testdaten: Die offiziellen Beispieldateien (gedcom.io/tools,
      Repository `FamilySearch/GEDCOM.io`) haben **keine Lizenz** und kommen
      nicht ins Repository; sie wurden lokal geprüft (alle 20 Dateien
      umgewandelt, `validate` ohne Befund). Eigene Testdatei:
      `testdata/gedcom7-beispiel.ged`, Tests in `gedcom7.test.ts`, Smoke-Test
      in `smoke:extras`
- [x] Round-Trip-Test 5.5.1 → 7 → 5.5.1 ohne Verlust bei der Musterfamilie
      (`gedcom7-export.test.ts`: alle Angaben je Datensatz, Fotos, Namen,
      Beziehungen). Gegenrichtung 7 → 5.5.1 → 7 mit der eigenen Beispieldatei;
      lokal auch mit den 20 offiziellen Dateien: Unterschiede nur, wo 5.5.1
      nichts fassen kann (Wochen, Sprach-Regionen, `RESN`-Listen, HTML,
      leere `@VOID@`, explizites `GREGORIAN`). Smoke-Test in `smoke:extras`
- [x] Homepage und Hilfe: GEDCOM-7-Punkt aus „noch nicht“ gestrichen,
      „Alte und neue Dateien“ und „Kopie zum Weitergeben“ ergänzt, Hilfe „Eine
      Kopie weitergeben“ (Format) und „Erste Schritte“ (Öffnen) – 16.12.2026

## 3. Zeitleiste · M — ✅ erledigt (Homepage im Quelltext, online mit dem Release)

Ziel: Das Leben einer Person (oder Familie) als Zeitstrahl zeigen, mit den
Ereignissen der Angehörigen und auf Wunsch mit allgemeinen geschichtlichen
Ereignissen derselben Zeit.

- [x] Ereignisse sammeln: eigene, Eltern, Geschwister, Partner, Kinder
      (Geburt, Heirat, Tod), ungenaue Daten richtig einordnen (Sortierung aus 1.2
      von `PLAN-VERBESSERUNGEN.md` nutzen)
- [x] Alter der Person bei jedem Ereignis anzeigen
- [x] Eigene Liste geschichtlicher Ereignisse (DE/EN), selbst geschrieben und
      unter Apache 2.0; Schwerpunkt Mitteleuropa, mit Region, damit nur
      Passendes erscheint (z. B. Auswanderungswellen, Kriege, Epidemien,
      Gebietsänderungen)
- [x] ~~Ansicht als eigener Reiter in der Personenansicht~~ → eigene Ansicht
      „Zeitleiste“ (Seitenleiste, „Weitere Aktionen“ im Personenpanel), weil
      das Panel für Zeitstrahl, Weltgeschehen und Ausgabe zu schmal ist;
      Umschalter „Angehörige“ und „Weltgeschehen“ (gemerkt je Gerät)
- [x] Export als PDF/SVG (vorhandene Export-Wege)
- [x] Datenschutz-Sicht beachten (Lebende in Freigaben anonymisiert) — die
      Zeitleiste zeigt nur das geladene Modell; bei Freigaben bereinigt der
      Server lebende Personen vorher (`privacy-view.ts`), eigene Logik ist
      nicht nötig
- [x] Homepage: Funktion „Zeitleiste“ in der Funktionsseite (DE/EN),
      „Diagramme“ um die Zeitleiste ergänzt, Hilfe „Schaubilder drucken“ – 16.12.2026

Umgesetzt (16.12.2026): `timeline.ts` und `history-events.ts` in
`gedcom-core` (17 Unit-Tests), Ansicht `TimelineView.svelte`, Smoke-Test
`npm run smoke:timeline`. Einzelheiten:

- Ersatzdaten wie in `lifedates.ts`: Taufe statt Geburt, Bestattung statt Tod.
  Angehörige nur innerhalb der Lebenszeit; ohne Tod höchstens 100 Jahre bzw.
  bis heute. Ereignisse ohne Datum stehen am Ende unter „Ohne Datum“.
- Alter in vollendeten Jahren, „ca.“, wenn ungenaue Daten das Ergebnis um ein
  Jahr verschieben können; bei der eigenen Geburt kein Alter.
- Weltgeschehen nach Wohnland zur jeweiligen Zeit (Länder aus `parsePlace`;
  Bundesland allein = Deutschland): letzter bekannter Ort davor plus Orte im
  Zeitraum, nach einer Auswanderung (`EMIG`, Ort = Abfahrtshafen) der nächste
  Ort. Ohne Länderangaben die häufigsten Länder des Baums. Rund 90 Einträge
  von 1517 bis 2022, Kategorien Krieg, Politik, Gesellschaft, Not und Seuchen,
  „Wichtig für die Forschung“ (Kirchenbuchpflicht 1563, Kalender 1582/1700/1752,
  Standesämter 1792/1798/1876).
- Offen für später: Zeitleiste einer ganzen Familie, eigene Einträge im
  Weltgeschehen, Region feiner als Land (z. B. Bundesland).

## 4. Personen auf Gruppenfotos markieren · M–L — ✅ erledigt (Gesichtserkennung optional später)

Ziel: Auf einem Foto Bereiche ziehen und jeweils einer Person zuordnen. Der
Ausschnitt dient als Porträt der Person; auf dem Foto lassen sich die Namen
einblenden.

- [x] Speicherform festlegen: Ausschnitt am `OBJE` der Person, in 5.5.1 als
      Hersteller-Tag, das GEDCOM 7 `CROP` (TOP/LEFT/HEIGHT/WIDTH) nachbildet
      (der GEDCOM-7-Import schreibt bereits `_CROP` mit diesen Unterangaben),
      damit Aufgabe 2 es verlustfrei umwandeln kann; prüfen, welche Tags andere
      Programme (MyHeritage, Gramps) dafür schreiben
- [x] Gleiches Foto bei mehreren Personen erkennen (gleiche Datei im
      `medien`-Ordner) und gemeinsam anzeigen
- [x] Editor: Rahmen ziehen, verschieben, Person wählen (`PersonPicker`),
      Tastaturbedienung
- [x] Porträt aus dem Ausschnitt in Stammbaum, Ahnentafel, Personenliste und
      ~~Familien-Webseite~~ verwenden — als Schalter „Fotos“ (Entscheidung
      16.12.2026); Familien-Webseite vorerst ohne Fotos (Dateigröße der
      einzelnen HTML-Datei)
- [x] Änderungspakete: Markierungen werden mitgeschickt und einzeln angenommen
- [ ] Optional später: Gesichter vorschlagen (nur lokal, ohne Online-Dienst)

Umgesetzt (16.12.2026):

- **Speicherform:** `_CROP` mit `TOP`, `LEFT`, `HEIGHT`, `WIDTH` in Pixeln des
  Originals am `OBJE` der Person (`crop.ts`). Gelesen werden auch `CROP` und
  MyHeritages `_POSITION x1 y1 x2 y2` am Originalfoto (`_PARENTPHOTO`; der
  dazugehörige Ausschnitt liegt bei MyHeritage zusätzlich als eigene Bilddatei
  mit `_CUTOUT`/`_PERSONALPHOTO` vor). Beim Setzen ersetzt `_CROP` ein
  vorhandenes `_POSITION`. Der GEDCOM-7-Export lässt `_CROP` am Verweis stehen
  und macht `CROP` daraus, der Import den Rückweg (Test). Gramps speichert
  Bereiche nur im eigenen XML (`<region>` in Prozent), nicht in GEDCOM.
- **Gleiche Fotos** (`photo-tags.ts`): Schlüssel ist der normalisierte
  Dateipfad, so fallen eingebettete `OBJE` und Medien-Datensätze zusammen.
  Familienfotos (z. B. Hochzeitsbild am `FAM`) gehören dazu; Partner und
  Kinder der Familie werden zum Markieren vorgeschlagen. Markieren hängt das
  Foto an die Person (Verweis auf vorhandenen Medien-Datensatz bzw. eingebettet
  mit Titel und Dateityp); wer noch kein Foto hat, bekommt es als Porträt.
- **Editor** (`PhotoTagger.svelte`), Einstieg über jedes Foto im
  Personenpanel inkl. Familienfotos: Rahmen ziehen → „Wer ist das?“ (auch neue
  Person anlegen), verschieben, Ecken ziehen, Pfeiltasten (Alt = Größe,
  Umschalt = große Schritte, Entf = Markierung entfernen), „Neue Markierung“
  ohne Maus, Namen ein-/ausblenden, „Als Porträt verwenden“, „Vom Foto
  nehmen“. Kleine Fotos werden zum Markieren vergrößert.
- **Porträt:** `CroppedImg.svelte` zeigt den Ausschnitt, auf das Seitenverhältnis
  des Rahmens erweitert (`fitCrop`), im Personenpanel und in der Liste des Editors.
- **Austausch:** neues Foto samt Markierung wie bisher; gibt es das Foto beim
  Empfänger schon, wird die Markierung ein eigener Vorschlag („Markierung auf
  dem Foto“), bei anderer eigener Markierung als Abweichung (Vorbelegung: eigene
  behalten). Abweichungen bis 2 Pixel gelten als gleich.
- Tests: `photo-tags.test.ts` (18), drei Austausch-Tests, `npm run smoke:photo-tags`.

- **Porträts in Diagrammen** (Entscheidung 16.12.2026: als Option): Schalter
  „Fotos“ in Stammbaum, Ahnentafel und Personenliste, gemeinsame Einstellung je
  Gerät (`chartPortraits`, Standard aus). Rundes Porträt links auf der Karte,
  ohne Foto die Initialen; Kartengröße bleibt gleich. `portraits.svelte.ts`
  lädt jedes Foto einmal, schneidet den Ausschnitt quadratisch zu (128 px) und
  hält ihn als Daten-URL vor – flüssig bei großen Bäumen, und SVG/PDF enthalten
  die Bilder (Smoke-Test prüft das PDF). Fächer ohne Porträts (kein Platz),
  Familien-Webseite vorerst ohne Fotos.

## 5. Familienchronik als Buch · L — ✅ erledigt

Ziel: Ein zusammenhängendes, druckfertiges PDF über eine Familie oder einen
Stamm, z. B. als Geschenk oder für ein Familientreffen.

- [x] Aufbau wählen: Titelseite, Inhaltsverzeichnis, Kapitel je Generation
      oder je Familie, Personen mit Porträt, Lebensdaten, Geschichten und
      Fotos, Ahnentafel/Fächer als Bildseite, Quellenverzeichnis,
      Namens- und Ortsregister mit Seitenzahlen
- [x] Auf `report-pdf.ts` und den vorhandenen Berichten aufbauen
- [x] Dialog: Ausgangsperson, Umfang (Vorfahren/Nachkommen, Generationen),
      Kapitel an- und abwählen, Seitenformat (A4, A5), Vorschau
- [x] Datenschutz: Lebende weglassen oder anonymisieren wie beim Weitergeben
- [x] Porträts aus Aufgabe 4, optional Zeitleiste aus Aufgabe 3 als Kapitel
- [x] Schriften einbetten, Druckränder für Bindung, Seitenzahlen

Umgesetzt (16.12.2026):

- **Inhalt** (`chronicle.ts`, 10 Unit-Tests): Kapitel je Generation – Vorfahren
  nach Kekulé (mit Ahnenschwund-Verweis), Nachkommen nach d'Aboville (nach
  Generation sortiert). Je Person: Porträt (Hauptfoto, Ausschnitt), Lebens-
  ereignisse mit Quellenverweisen, Beruf, Eltern und Familien mit Kindern (mit
  Nummer, wenn sie im Buch stehen), Geschichten der Person und der Familie,
  Notizen, Fotos und Familienfotos. Dazu Quellenverzeichnis, Namens- und
  Ortsregister, Ahnentafel (4 Generationen) und Zeitleiste der Ausgangsperson
  mit Weltgeschehen. Baut auf `ancestorEntries`/`descendantEntries` aus
  `reports.ts` auf; Kapitel „je Familie“ statt „je Generation“ nicht umgesetzt
  (Generationen passen zu beiden Nummerierungen).
- **Lebende:** anonymisieren (Standard), weglassen oder mit allen Angaben (nur
  für die Familie, Hinweis im Impressum); über `privatize` wie beim
  Weitergeben. Lebende Ausgangsperson mit „weglassen“ → Hinweis statt Buch.
- **Satz** (`chronicle-pdf.ts`, jsPDF): Titelseite mit Porträt, Impressum mit
  Hinweisen zu Nummerierung und Datenschutz, Inhaltsverzeichnis mit Seitenzahlen
  und Links, Ahnentafel als Bildseite (gezeichnet, Vektor), Kapitelseiten,
  Fotos im Raster mit Bildunterschrift, Zeitleiste als Tabelle, Register
  zweispaltig. A4 oder A5; doppelseitig: Innenrand breiter, Seitenzahl außen,
  Kolumnentitel (links Buchtitel, rechts Kapitel), Kapitel beginnen rechts.
- **Schrift:** Noto Serif (OFL-1.1, Paket `@expo-google-fonts/noto-serif`,
  nur Regular/Bold/Italic, beim Erzeugen nachgeladen) eingebettet; deckt
  Sonderzeichen ab, die Helvetica in jsPDF nicht kann (ą, ł, ő …). Kein ∞ in der
  Schrift → im Buch steht „Heirat“. Lizenzprüfung um OFL-1.1 ergänzt,
  Lizenztext unter `public/licenses/NotoSerif-OFL.txt`.
- **Fotos:** `image-data.ts` lädt jedes Foto einmal, schneidet Porträts
  quadratisch zu und verkleinert Fotos (gemeinsam mit den Porträts aus Aufgabe 4).
- **Vorschau:** Im Dialog Titel, Umfang (Personen, Kapitel, Fotos, Quellen),
  Hinweis zu Lebenden und Inhaltsverzeichnis mit den ersten Personen je
  Kapitel. Keine Seitenvorschau (die Desktop-App kann PDFs nicht einbetten).
- Smoke-Test `npm run smoke:chronicle` (17 Prüfungen, PDF A4 und A5).
- Offen für später: Fächer als Bildseite, eigene Einleitungstexte je Kapitel,
  Kapitel je Familie.

## 6. KI-Unterstützung · L+ — ✅ umgesetzt (vorgezogen in 1.0.0-beta.3)

Ziel: Auch wer nicht mit einer Kommandozeile arbeitet, bekommt KI-Hilfe bei
Recherche und Auswertung – Lesen alter Handschriften, Recherche-Hinweise,
Erklären von Unstimmigkeiten, Entwürfe für Geschichten. Beschlossen am
16.12.2026: **alle drei Wege A, B und C umsetzen**, nach dem Release.

Grundsätze (gelten für A, B und C):

- **Die KI schreibt nie direkt in den Stammbaum.** Ergebnisse kommen als
  Änderungspaket und laufen durch dieselbe Vorschau wie ein Paket von
  Verwandten (je Angabe annehmen/ablehnen, eine Strg+Z-Änderung).
  Übernommene Angaben erhalten die Quelle „KI-Vorschlag (ungeprüft)“ mit
  Datum, Anbieter/Modell und Verweis auf den Beleg (Bild, Transkription).
- **Keine Angabe ohne Beleg.** Keine Funktion legt Personen oder Daten an,
  die nicht aus einem vom Nutzer gelieferten Dokument oder einer genannten
  Quelle stammen; Recherche-Hinweise nur mit Quellenangabe.
- **Ausdrückliches Einschalten.** KI ist aus, bis der Nutzer sie einschaltet.
  Vor dem ersten Senden: was übertragen wird, an wen, dass es das Gerät
  verlässt. **Lebende Personen gehen standardmäßig nicht mit** (Filter aus
  `privacy.ts`, wie beim Weitergeben).
- **Kein eigener Dienst von Stemmly.** Kein Proxy, keine Abrechnung über das
  Projekt; Nutzer verwenden ihr eigenes KI-Konto (siehe Leitlinien und
  Produktausrichtung: kein gehosteter Dienst).
- Nach jeder Übernahme laufen die vorhandenen Prüfungen (Integrität,
  Plausibilität, Dubletten).

### 6A. „Für KI kopieren“ · S–M

Für Nutzer ohne API-Zugang, mit jedem Chatbot (auch Gratis-Konten).

- [ ] Knopf in der Personenansicht (und für gespeicherte Filter): kopiert
      Person, nahe Verwandte, Ereignisse, Quellen und Lücken als Markdown in
      die Zwischenablage, Lebende ausgefiltert bzw. als Platzhalter
- [ ] Vorgefertigte Aufgaben zur Auswahl (DE/EN): „Recherche-Plan“,
      „Unstimmigkeiten erklären“, „Lebensgeschichte entwerfen“,
      „Dokument transkribieren“ (Hinweis: Bild selbst im Chat anhängen)
- [ ] Prompt bittet um eine Antwort in einem festen, einfügbaren Format
      (JSON-Block); „KI-Antwort einfügen“ prüft das Format und macht daraus
      ein Änderungspaket für die Vorschau
- [ ] Hinweistext: was kopiert wird, dass es beim Einfügen in einen Chatbot
      an dessen Anbieter geht

### 6B. Stemmly als MCP-Server / Desktop-Erweiterung · M–L

Für Nutzer von Claude Desktop oder anderen MCP-fähigen Programmen: Arbeit
wie im CLI-Ablauf, mit dem eigenen Abo, ohne Schlüssel in Stemmly.

- [ ] Lokaler MCP-Server in der Desktop-App (nur lokal erreichbar, nur
      solange Stemmly läuft und der Nutzer ihn eingeschaltet hat)
- [ ] Lese-Werkzeuge: `person_lesen`, `personen_suchen`, `familie_lesen`,
      `quellen_lesen`, `luecken_auflisten` (Ahnenliste mit Belegstand),
      `pruefung_ausfuehren`; Lebende nach Datenschutz-Einstellung
- [ ] Schreib-Werkzeug nur als Vorschlag: `aenderungspaket_vorschlagen` –
      legt ein Paket an, das in Stemmly zur Prüfung erscheint (keine
      direkten Änderungen über MCP)
- [ ] Medien: Bild aus dem `medien`-Ordner an die KI geben
      (`medium_lesen`) für Transkription
- [ ] Ein-Klick-Einrichtung als Desktop-Erweiterung (Paket für Claude
      Desktop) plus Anleitung für andere Clients; Protokoll, welche Daten
      abgefragt wurden
- [ ] Hilfe-Seite: Einrichten, was die KI sehen kann, wie man es abschaltet

### 6C. Eingebauter KI-Assistent mit eigenem Schlüssel · L

Für Nutzer, die alles in Stemmly erledigen wollen.

- [ ] Einstellungen: Anbieter wählen, eigenen API-Schlüssel hinterlegen
      (Schlüsselbund des Betriebssystems über Tauri-Plugin, nie in Datei oder
      GEDCOM); Anbieter-Abstraktion, zuerst Claude, optional später lokale
      Modelle (Ollama) für Datenschutzbewusste
- [ ] **Transkriptionshilfe** (zuerst umsetzen): Bild einer Urkunde oder
      eines Kirchenbucheintrags → Abschrift, Übersetzung (Latein, Kurrent,
      Sütterlin), vorgeschlagene Ereignisse mit Quellenzitat; Bild und Text
      nebeneinander, unsichere Stellen markiert; Abschrift als Notiz/Quelle
      speicherbar
- [ ] **Recherche-Hinweise je Person:** Lücken, zuständige Pfarrei/Archiv,
      Suchvorschläge (Suchlinks aus Aufgabe 1 nutzen); Websuche nur mit
      Quellenangaben
- [ ] **Unstimmigkeiten erklären:** Befunde aus `integrity.ts`/
      `plausibility.ts`/`duplicates.ts` erläutern und nächste Schritte
      vorschlagen
- [ ] **Entwurf für „Geschichten“** aus belegten Fakten, als Entwurf
      gekennzeichnet
- [ ] Kostenanzeige vor dem Senden (geschätzt) und Verlauf der Anfragen;
      Fehler wie fehlendes Guthaben verständlich erklären
- [ ] Ergebnisse immer als Änderungspaket (siehe Grundsätze)

Reihenfolge innerhalb von 6: A → B → C. A braucht nur das Paketformat, B
die Werkzeuge über `gedcom-core`, C kann auf beiden aufbauen (gleiche
Prompts und Antwortformate wie A, gleiche Werkzeuge wie B).

**Umgesetzt (16.12.2026, auf Wunsch vor 1.0 vorgezogen; Reihenfolge A → C → B):**

- **6A** (`ai.ts`, `AiDialog.svelte`): Auszug mit GEDCOM-Daten, Quellen,
  Familie, Lücken, Prüfhinweisen; Lebende anonymisiert, lebende Hauptperson
  ausgeschlossen; vier Aufgaben; JSON-Block als Antwortformat
  (`{"stemmly": 1, "person", "proposals"}`, erlaubte Ereignisse in
  `AI_EVENT_TAGS`); Antwort wird zum Änderungspaket (`aiPackage`), Vorschau
  „Vorschläge der KI“, Quelle „KI-Vorschlag (ungeprüft)“ mit Modell und Datum
  am Zitat. Kein eigener „KI-Antwort einfügen“-Knopf je Filter – der Dialog gilt
  der geöffneten Person.
- **6C** (`ai-assistant.ts`, Rust `ai.rs`): Schlüssel im Schlüsselbund
  (keyring 3, zbus), `ai_fetch` nur an `https://api.anthropic.com/v1/`,
  offizielles TypeScript-SDK mit eigener `fetch`-Funktion; Claude Opus 5.5,
  `fallbacks: "default"`, Effort high (Geschichte medium), Websuche beim
  Rechercheplan, Kostenschätzung über `count_tokens`. Noch nicht: andere
  Anbieter, lokale Modelle (Ollama), Verlauf der Anfragen.
- **6B** (`mcp.ts`, `mcp-bundle.ts`, Rust `mcp.rs`): HTTP-Endpunkt nur auf
  127.0.0.1, zufälliges Token, `Origin`/`Host` geprüft; Werkzeuge
  `search_people`, `read_person`, `list_research_gaps`, `check_tree`,
  `read_photo`, `propose_changes`; Erweiterung `.mcpb` (Manifest 0.3) mit
  Node-Brücke, die ohne laufendes Stemmly `initialize`/`tools/list` selbst
  beantwortet; Protokoll der Abrufe in den Einstellungen.
- Datenschutzerklärung und Aussagen in App und Homepage ergänzt (Internetsuche,
  KI-Unterstützung). Tests: `ai.test.ts`, `mcp.test.ts`, `mcp-bundle.test.ts`
  (Brücke mit echtem Node), Rust-Tests für Adresse und Zugang, `smoke:ai`.
- **Noch offen:** echter Test mit Claude Desktop und mit einem echten
  API-Schlüssel (nur von Hand möglich).
- **Nachtrag (17.12.2026):** „KI direkt fragen“ für alle Anbieter – Anthropic
  (Claude, weiter Vorgabe und Beispiel), OpenAI, Google (Gemini), Mistral AI
  und eigene Dienste mit OpenAI-kompatibler Schnittstelle (Ollama, LM Studio,
  OpenRouter). Je Anbieter ein Schlüssel im Schlüsselbund; der Rust-Teil
  schickt ihn nur an die Adresse des Anbieters, die Adresse eines eigenen
  Dienstes bestätigt der Nutzer im Systemdialog. MCP: „Andere
  MCP-Programme einrichten“ legt die Brücke ab und zeigt den Eintrag.

---

## 7. Experten-Einstellungen · M–L — ✅ umgesetzt (17.12.2026)

**Ziel:** Wer tiefer einsteigt, passt Recherche und KI an die eigene Forschung
an – ohne dass Einsteiger mehr Optionen sehen.

- Einstellungen in Bereiche gegliedert (Allgemein · Recherche · KI ·
  Erweitert); „Erweitert“ erscheint erst mit „Erweiterte Einstellungen
  anzeigen“. Ausgeschaltet wirken die Werte nicht, bleiben aber erhalten.
  Geänderte Werte sind markiert und einzeln zurücksetzbar.
- **Recherche:** Forschungsländer (`countries` je Suchziel; Menü zeigt
  passende und weltweite Ziele, eigene Wahl geht vor); eigene Suchziele mit
  Adressvorlage und Platzhaltern (`{surname}`, `{birthYear}` …), Prüfung (nur
  HTTPS, kein Platzhalter im Rechnernamen) und Beispiel. Geöffnet über den
  Rust-Befehl `open_custom_url`, der einen neuen Rechner einmal bestätigen
  lässt (`allowed-hosts.json`).
- **KI:** eigene Hinweise (bei allen drei Wegen; bei der API als echter
  Systemprompt, bei MCP in den Server-Anweisungen), eigene Aufgabentexte und
  eigene Aufgaben (Verhalten wie eine eingebaute). Antwortformat und
  Anonymisierung bleiben fest.
- **Feineinstellungen für Claude:** Denkaufwand, Zahl der Internetsuchen,
  Beschränkung auf die Seiten der Suchziele (`allowed_domains`),
  Kostenwarnung. **MCP:** einzelne Werkzeuge abschaltbar (nur Lesen).
- Export/Import als JSON (ohne Schlüssel), alles zurücksetzen.
- Tests: `expert-settings.test.ts` (Kern und App), `smoke:advanced`;
  Hilfeseite „Erweiterte Einstellungen“.
- **Noch offen:** weitere eingebaute Suchziele je Land (z. B. Geneanet,
  OpenArchieven, Geneteka, WikiTree). Ihre Adressformate ließen sich
  automatisch nicht prüfen (Seiten sperren automatische Abrufe); erst nach
  Prüfung im Browser aufnehmen.

---

## 8. Hinweis auf ein mögliches Duplikat beim Anlegen · S — ✅ erledigt (18.12.2026)

**Ziel:** Wer eine Person anlegt, die es vermutlich schon gibt, erfährt es
sofort – nicht erst später im Reiter „Duplikate“.

- [x] Beim Anlegen (Editor: Elternteil, Partner, Kind, neue Person) die neue
      Person gegen den Bestand prüfen; Bewertung wie in `duplicates.ts`
      (Kölner Phonetik, Lebensdaten, Orte), Schwelle bewusst hoch —
      `existingMatches()`: Name wie in der Duplikatsuche, dazu ob das Alter
      zur Beziehung passt (Unpassendes fällt heraus), Schwelle 55; gilt in
      jedem Personen-Dialog mit „neue Person anlegen“
- [x] Hinweis statt Sperre: „Gibt es diese Person schon?“ mit Lebensdaten,
      Eltern und Partnern (statt **Ansehen**, das den Dialog verlassen würde),
      **Diese Person verwenden** und **Trotzdem neu anlegen**; wer schon in
      dieser Beziehung eingetragen ist, wird genannt, aber nicht angeboten
- [x] Mit wenigen Angaben (nur Vorname) kein Hinweis; „nur der erste von
      mehreren Vornamen gleich“ reicht nicht. (Als „kein Duplikat“ markierte
      Paare betreffen den Hinweis nicht: Die neue Person hat noch keine
      Kennung.)
- [x] Tests im Kern, Smoke-Test im Editor (`smoke-duplicates.mjs`),
      CHANGELOG, Hilfe „Erste Schritte“

---

## 9. Stammbaum einer Verwandten abgleichen · M–L — ☐

**Ziel:** Der Austausch in der Familie funktioniert auch, wenn die Verwandten
ein anderes Programm nutzen: Eine gewöhnliche GEDCOM-Datei lässt sich wie ein
Änderungspaket öffnen. Gleiche Personen werden erkannt; Neues und Abweichendes
nimmt man einzeln an.

- [ ] Im Bereich „Familie“: **Stammbaum-Datei abgleichen…** (`.ged`, GEDCOM 7,
      `.gdz`, Gramps) neben „Paket öffnen“
- [ ] Zuordnung ohne gemeinsame Kennungen: `exchange-match.ts` auf Dateien ohne
      `_UID` erweitern (Name, Lebensdaten, Eltern, Partner); unsichere Treffer
      zeigt die Vorschau als Frage („Dieselbe Person?“)
- [ ] Umfang wählen, bevor die Vorschau rechnet: alles, nur Verwandte einer
      Person, nur Personen, die es schon gibt (Ergänzungen)
- [ ] Vorschau und Übernahme wie beim Paket (je Angabe, ein rückgängig
      machbarer Schritt, Quelle „Mitteilung von …“); Fotos nur, wenn sie neben
      der Datei liegen bzw. im GEDZIP stecken
- [ ] Große Dateien: Vorschau seitenweise, Fortschritt, Abbruch
- [ ] Lebende Personen der fremden Datei werden übernommen wie geliefert –
      Hinweis in der Vorschau, dass man sie nicht ungefragt weitergibt
- [ ] Tests mit zwei Fassungen der Musterfamilie, Smoke-Test, CHANGELOG, Hilfe
      „Funde mit der Familie teilen“, `docs/austausch.md`

Nicht Teil davon: zwei Dateien ohne Rückfrage zu einer zusammenkippen.

---

## 10. Urkunde erfassen · L — ☐

**Ziel:** Aus einem Scan oder Foto einer Urkunde (Geburt/Taufe, Heirat,
Tod/Bestattung) entstehen in einem geführten Ablauf alle Einträge: die
beteiligten Personen, das Ereignis, die Quelle mit Fundstelle und
Transkription und das Bild.

- [ ] Ablauf in vier Schritten: Bild wählen und Ausschnitt festlegen ·
      Art der Urkunde, Datum, Ort, Fundstelle (Archiv, Buch, Seite, Nummer) ·
      Beteiligte mit Rolle (Kind, Eltern, Brautleute, Verstorbene, Paten,
      Zeugen) · Vorschau
- [ ] Jede beteiligte Person einer vorhandenen zuordnen oder neu anlegen;
      Vorschläge aus der Duplikatsuche (wie in 8)
- [ ] Ergebnis als Änderungspaket in der bekannten Vorschau: Ereignis mit
      Quellenzitat, Paten und Zeugen als `ASSO`, Bild als Foto an Quelle und
      Ereignis, alles in einem rückgängig machbaren Schritt
- [ ] Wahlweise: Transkription und Vorbelegung der Felder durch die KI (aus 6),
      klar als Vorschlag gekennzeichnet; ohne KI füllt man das Formular selbst
- [ ] Mehrere Urkunden derselben Quelle nacheinander erfassen, ohne die
      Fundstelle jedes Mal neu einzugeben
- [ ] Eingangsordner (Desktop, je Stammbaum wählbar): neue Scans als Liste,
      von dort „Urkunde erfassen“ oder „Einer Person zuordnen…“; abgelegt wird
      nach den Regeln aus 21, das Original bleibt liegen und gilt als erledigt
- [ ] Tests im Kern (Paket aus Formular), Smoke-Test, CHANGELOG, Hilfeseite
      „Urkunde erfassen“, Funktionsseite der Homepage

---

## 11. Weitere Umzugshilfen · M je Programm — ☐

**Ziel:** Die Umzugshilfe führt auch von anderen verbreiteten Programmen zu
Stemmly, zuerst von Ahnenblatt.

- [ ] Je Programm: echte Beispieldatei beschaffen (erfundene Daten), Export
      beschreiben, Besonderheiten der Datei behandeln (eigene Tags,
      Zeichensatz, Fotopfade), Eintrag in der Umzugshilfe, Hilfeseite (DE/EN)
- [ ] Reihenfolge: Ahnenblatt · Family Tree Maker · Legacy und RootsMagic ·
      Heredis und Geneanet
- [ ] Menünamen an der echten Oberfläche prüfen (lassen), bevor die Anleitung
      erscheint
- [ ] Jede Anleitung bekommt einen Beitrag im Bereich „Wissen“ der Homepage

---

## 12. Datumsrechner · S — ✅ erledigt (18.12.2026)

**Ziel:** Aus einer Altersangabe wird ein Datum: „gestorben am 3.3.1850 im
Alter von 67 Jahren“ ergibt „errechnet 1783“.

- [x] Im Datumsfeld der Geburt: **Aus Alter berechnen…** – Ereignis mit Datum
      und Alter (Jahre, wahlweise Monate und Tage) eingeben, Ergebnis als
      `CAL` („errechnet“) bzw. als Zeitraum, wenn nur Jahre bekannt sind
- [x] Das Alter am Ereignis selbst festhalten (`AGE`), damit die Rechnung
      nachvollziehbar bleibt — bei Familienereignissen unter `HUSB`/`WIFE`;
      ein vorhandenes `AGE` belegt den Rechner vor
- [x] Kalender beachten (julianisch, französisch, jüdisch aus `calendar.ts`);
      „vor/nach/zwischen/um“ am Ereignis ergeben `BEF`/`AFT`/`BET`/`ABT`
- [x] Tests (eigenes Modul `age-calc.ts` mit `age-calc.test.ts` statt
      `date-input.test.ts`), Smoke-Test in `smoke-dates.mjs`, CHANGELOG,
      Hilfe „Erste Schritte“

---

## 13. Geburtstags- und Gedenkkalender · S–M — ✅ erledigt (18.12.2026)

**Ziel:** Die Jahrestage der Familie zum Aufhängen und fürs Telefon.

- [x] Kalender als PDF (ein Monat je Seite, A4 quer): Geburtstage Lebender,
      wahlweise Geburts-, Hochzeits- und Todestage Verstorbener mit Jahreszahl
      — immerwährend (ohne Wochentage), Einträge je Tag fortlaufend, Überlauf
      als „… und N weitere“; geschiedene Ehen erscheinen nicht
- [x] Kalenderdatei (`.ics`) mit jährlich wiederkehrenden Terminen (ab dem
      laufenden Jahr, 29. Februar am letzten Februartag, feste UIDs)
- [x] Auswahl: ganze Datei, Verwandte einer Person (samt Ehepartnern) oder ein
      Personenfilter
- [x] Datenschutz: Lebende nur auf ausdrücklichen Wunsch, Hinweis vor der
      Ausgabe („nur für die Familie“)
- [x] Tests (`family-calendar.test.ts`), Smoke-Test (`smoke-calendar.mjs`),
      CHANGELOG, Hilfe „Eine Kopie weitergeben und drucken“

---

## 14. Schreibweisen vereinheitlichen, Suchen und Ersetzen · M — ✅ umgesetzt (20.12.2026, für 1.2.0)

**Ziel:** Was für Orte schon geht, geht auch für Berufe, Titel und andere
wiederkehrende Angaben.

- [x] Unter „Prüfen“ ein Reiter „Schreibweisen“: Werte je Art (Beruf, Titel,
      Konfession, Todesursache) mit Häufigkeit; ähnliche zusammenfassen
      („Ackerer“, „Ackersmann“), mehrere auf einmal umbenennen
- [x] Suchen und Ersetzen im ganzen Baum: Vorschau aller Fundstellen, Auswahl
      je Treffer, ein rückgängig machbarer Schritt
- [x] Nur der Wert ändert sich, der übrige Datensatz bleibt Zeichen für Zeichen
      gleich (Round-Trip-Test)
- [x] Tests, Smoke-Test, CHANGELOG, Hilfe

Umgesetzt: `spelling.ts` (zusätzlich Ausbildung und Herkunft; Vorschläge über
Vergleichsschlüssel und Tippabstand, weibliche Formen ausgenommen, „gehört
nicht zusammen“ wird gemerkt) und `replace.ts` (Bereiche Namen, Orte, Angaben,
Notizen, Quellen; ganze Wörter, Groß-/Kleinschreibung; Text über CONC-Grenzen
hinweg). Aufruf über „Weitere Aktionen“, Befehlssuche und Strg+H. Wörter mit
ganz anderer Form („Ackerer“/„Ackersmann“) schlägt Stemmly nicht vor; sie
lassen sich über die Auswahl gemeinsam umbenennen.

---

## 15. Fotos prüfen und Foto-Übersicht · M — ✅ (20.12.2026, für 1.2.0)

**Ziel:** Alle Fotos auf einen Blick – und sehen, was fehlt oder übrig ist.

- [x] Bereich „Fotos“: alle Bilder des Stammbaums als Übersicht, gefiltert
      nach Person, Familie, Ereignis (dazu Quelle und Medien-Datensatz ohne
      Verweis), Suche nach Name, Titel oder Datei; Klick öffnet das Foto zum
      Markieren, Klick auf den Namen die Person
- [x] Liste „Datei fehlt“ (Verweis ohne Datei) mit **Datei suchen…** und
      zusätzlich **Ordner durchsuchen…** (gleichnamige Bilder in Unterordnern,
      ohne Groß-/Kleinschreibung) und **In „medien“ kopieren** für Dateien
      außerhalb des Stammbaum-Ordners; „nicht verwendet“ (Bild im Ordner
      `medien`, kein Verweis) mit **Einer Person zuordnen…**
- [x] Verweise auf Adressen im Internet kenntlich machen; **Jetzt sichern**
      lädt sie in den Ordner `medien` (wie in der Umzugshilfe)
- [x] Nichts wird ohne Rückfrage gelöscht: Dateien gar nicht, Verweise auf
      fehlende Dateien mit **Verweis entfernen…** nach Rückfrage (rückgängig
      machbar, Datei wird vorher gesichert)
- [x] Tests, Smoke-Test, CHANGELOG, Hilfe

Umgesetzt: Kern `media-overview.ts` (`mediaOverview`, `relinkMedia`,
`removeMediaReferences`), Rust `media_scan.rs` mit den Befehlen `scan_media`
und `find_media_files`, Ansicht `PhotosView.svelte` (Seitenleiste, Befehls-
suche), Smoke-Test `smoke:photos`, Hilfe „Personen auf Fotos markieren“.
Suchen lassen sich nur Bilder; fehlende PDFs und andere Dokumente lassen sich
nur als Verweis entfernen. Am 20.12.2026 im gebauten Linux-Paket geprüft:
Zählung der Reiter, Ordner durchsuchen über den nativen Dialog (Fund im
Unterordner mit anderer Groß-/Kleinschreibung), In „medien“ kopieren,
Verweis entfernen mit Rückfrage, Zuordnen, Speichern mit Sicherung; die Datei
ändert sich nur an den Verweisen (CRLF und BOM bleiben). Offen: „Jetzt
sichern“ mit echten Internetadressen, Windows und macOS.

---

## 16. Kleinere Ergänzungen · je S–M — ◐ (16a und 16b erledigt, 16c offen)

- [x] **Nicht verbundene Gruppen (16a, ✅ 20.12.2026, für 1.2.0):** unter
      „Datenfehler“ Personen und Familien zeigen, die keine Verbindung zum
      größten Teil des Baums haben – typisch nach einem Import. Umgesetzt:
      `groups.ts` (Paten/Zeugen über ASSO zählen als verbunden; Hauptteil =
      Gruppe der Bezugsperson, ab 16b der Hauptperson), Abschnitt in der
      Ansicht „Prüfen“ mit „bewusst getrennt“, Zahl im Importbericht
- [x] **Hauptperson festlegen (16b, ✅ 20.12.2026, für 1.2.0):** eine Person
      als Ausgangspunkt des Stammbaums (Start der Ansichten, Vorgabe in
      Berichten); ihre Ahnennummern nach Kekulé erscheinen im Detailpanel und
      wahlweise in den Diagrammen. Umgesetzt: `home.ts`, gespeichert als
      `1 _ROOT @I…@` im Dateikopf (wie Family Historian, aus Gramps
      übernommen), sonst erste Person; „Als Hauptperson festlegen“ unter
      „Weitere Aktionen“; Ahnennummern im Personenpanel (mehrere bei
      Ahnenschwund), Schalter „Ahnennummern“ in der Ahnentafel; Berichte und
      Chronik mit Knopf „Hauptperson“; Hauptteil der nicht verbundenen
      Gruppen = Gruppe der festgelegten Hauptperson, sonst die größte
- [ ] **Übersetzen ohne Programmierkenntnisse:** ein Weg, auf dem Freiwillige
      weitere Sprachen beisteuern können (Format der Kataloge, Anleitung,
      Prüfung auf Vollständigkeit)

Bewusst nicht vorgesehen: ein Abgleich mit den Stammbäumen anderer Nutzer über
das Internet (widerspricht der ersten Leitlinie; 9 löst den Wunsch mit einer
Datei), ein Editor für rohe GEDCOM-Zeilen und Erweiterungen durch
Zusatzprogramme.

---

## 17. Ausschnitt weitergeben · M — ✅ erledigt (18.12.2026)

**Ziel:** Einem Verwandten nur den Teil des Stammbaums schicken, der ihn
betrifft – mit Fotos und in einem Format, das sein Programm öffnet.

Ausgangslage: Das geht heute schon über den Export-Dialog (gespeicherter
Filter + GEDZIP) oder „Funde senden“, ist aber schwer zu finden, braucht
vorher einen Filter, lässt eingeheiratete Partner weg („Nachkomme von“ liefert
nur Blutsverwandte) und schreibt Fotos nur als GEDZIP (GEDCOM 7), das ältere
Programme nicht lesen.

- [x] Aufruf **Ausschnitt weitergeben…** im Personenpanel („Weitere Aktionen“)
      und im Bereich „Familie“ (dritte Karte), dazu in der Befehlspalette;
      die gewählte Person ist vorbelegt
- [x] Umfang wählbar, auch kombiniert: **Vorfahren** (Generationen) und/oder
      **Nachkommen** (Generationen, eine ganze Linie); Häkchen **mit
      Ehepartnern** (vorgewählt) und **mit Geschwistern der Vorfahren**;
      wahlweise ein gespeicherter Filter
- [x] Kern: `selectExcerpt(model, { root, ancestors, descendants, spouses,
      siblings })` liefert die Personenmenge; Tests mit der Musterfamilie
      (Linie mit Partnern, Ahnen, beides, Schleifen, Mehrfachehen)
- [x] Vorschau vor dem Speichern: Personen, Familien, Fotos, ungefähre Größe;
      fehlende Fotodateien werden genannt (Fotos werden dafür im Hintergrund
      gelesen; die Zählung berücksichtigt die Wahl für Lebende)
- [x] Ausgabe zuerst als **GEDCOM 5.5.1**: `.zip` mit der `.ged`-Datei und dem
      Ordner `medien` (Fotopfade relativ umgeschrieben, auch Bilder in
      Geschichten), oder nur die `.ged` ohne Fotos; daneben GEDZIP im selben
      Dialog und ein Verweis auf „Funde senden“, wenn der Empfänger Stemmly
      nutzt (`buildExcerptZip`)
- [x] Lebende Personen wie im Datenschutz-Export (Platzhalter, weglassen,
      vollständig) mit Hinweis „nur für die Familie“; Notizen, Quellen und
      Aufgaben wahlweise weglassen
- [x] Round-Trip: Die exportierte `.ged` öffnet sich in Stemmly ohne
      Datenfehler, Fotos werden gefunden
- [x] Smoke-Test (`smoke-excerpt.mjs`), CHANGELOG (DE/EN), Hilfe „Funde mit
      der Familie teilen“, Funktionsseite der Homepage
- [x] Nebenbei behoben: Der GEDZIP-Export hielt `HEAD.FILE` (den Dateinamen
      des Stammbaums) für ein Foto

---

## 18. Sicherungsarchiv für GED-Dateien (Desktop) · M — ✅ umgesetzt (20.12.2026, für 1.2.0; Test in der echten Desktop-App offen)

**Ziel:** Fehler des Nutzers, von KI-Agenten oder Bugs in Stemmly haben keine
große Auswirkung mehr. Vor Änderungen an einer `.ged`-Datei liegt eine Kopie
im Unterordner `Stemmly-Backups/` neben der Datei; der Nutzer findet sie, kann
sie mit jedem Programm öffnen und in Stemmly wiederherstellen. Ersetzt die
rotierenden `.bak`-Dateien (fest fünf Sitzungen), die bei mehreren
Sitzungen am Tag schnell durchrotierten.

- [x] Kopie vor der ersten Änderung eines Tages:
      `Stemmly-Backups/<name>.ged__JJJJ-MM-TT_HHMM.ged`; ob heute schon
      gesichert wurde, steht im Ordner (übersteht Neustarts)
- [x] Ausdünnen pro Datei statt „die 10 neuesten“: 7 Tage mit Änderungen
      (je Tag die erste und bis zu vier spätere Kopien), dann je eine Kopie
      für 4 Wochen und 12 Monate; geschützte Kopien (`__keep`) nie automatisch
- [x] Zusätzliche Kopie, wenn die Datei seit dem letzten Speichern durch
      Stemmly von einem anderen Programm oder Agenten geändert wurde; keine
      Kopie, wenn der Inhalt der neuesten Kopie gleicht
- [x] Kopie vor riskanten Aktionen (Zusammenführen, Austausch/Import,
      Reparatur, Massenänderungen, KI-Vorschläge, Umwandlung): die nächste
      Speicherung sichert in jedem Fall
- [x] Wächter: Fehlen beim Speichern gegenüber dem letzten Stand viele
      Datensätze (≥ 20 einer Art, oder ≥ 5 und mehr als 5 %), fragt Stemmly
      nach und legt eine geschützte Kopie an (`shrinkCheck` im Kern)
- [x] Einstellung „Automatische Sicherungen“ (an); beim Ausschalten ein
      Sicherheitshinweis (gleicher Datenträger, ersetzt keine Datensicherung);
      das Sichern beim Überschreiben fremder Änderungen bleibt immer an
- [x] Dialog „Sicherungen…“: Datum, Größe, Personen, Änderungen gegenüber dem
      aktuellen Stand; als Kopie öffnen, wiederherstellen (vorher geschützte
      Kopie des aktuellen Stands), Ordner zeigen, alle löschen
- [x] Schlägt die Sicherung fehl: Rückfrage „Ohne Sicherung speichern?“
- [x] `.bak` wird nicht mehr angelegt; vorhandene bleiben liegen
- [x] Unit-Tests (Rust: Ausdünnen, Tageswechsel, gleiche Inhalte, Schutz;
      Kern: `shrinkCheck`), Smoke-Test, CHANGELOG (DE/EN), Hilfe „Sicherungen
      und Wiederherstellung“ (mit Datenschutz und Cloud-Ordnern),
      Funktionsseite der Homepage

Umgesetzt: Rust `archive.rs` (Namen, Ausdünnen, Regel „sichern?“, Zustand
„zuletzt geschrieben“ in `backups-written.json` im Datenordner der App) und
die Befehle `save_gedcom` (mit `archive`), `list_backups`, `read_backup`,
`restore_backup`, `delete_backups`, `backup_dir`; Kern `shrink.ts`;
`BackupsDialog.svelte`, Einstellung `autoBackup`, `commit(…, risky)` an den
riskanten Stellen; Smoke-Test `smoke:backups`. Am 20.12.2026 im gebauten
Linux-Paket (deb) geprüft: Kopie vor der ersten Änderung des Tages (Ordner
mit Leerzeichen und Umlauten), keine zweite am selben Tag, Kopie beim
Überschreiben fremder Änderungen, schreibgeschützter Archivordner (Rückfrage,
Nein/Ja), Vergleich und Wiederherstellen mit geschützter Kopie, Abschalten mit
Sicherheitshinweis und Erhalt nach Neustart. Noch offen: Windows und macOS
sowie „Ordner zeigen“.

Nicht Teil davon: Fotos im Ordner `medien` (nur Hinweis in der Hilfe),
Sicherung auf ein anderes Laufwerk, Server-Bäume (haben den
Versionsverlauf).

---

## 19. Bildpfade in Geschichten beim Umbiegen mitführen · S — ✅ erledigt (22.12.2026, für die nächste Fehlerversion)

**Ziel:** Wird ein Foto unter „Fotos“ auf eine andere Datei umgebogen, zeigt
auch die Geschichte, in der es vorkommt, auf die neue Datei.

Fehler aus 15: `relinkMedia` änderte nur die FILE-Zeilen. Bilder im Text einer
Geschichte (`![…](medien/…)`) behielten den alten Pfad – bei „Datei suchen…“,
„Ordner durchsuchen…“, „In ‚medien‘ kopieren“ und „Jetzt sichern“.

- [x] `relinkMedia` und `rescueRemoteMedia` führen Bildpfade in allen Notizen
      mit (`replaceImagesInNotes` in `stories.ts`, auch gemeinsame
      NOTE-Datensätze); nur die betroffenen Zeilen ändern sich
- [x] Bilder in Geschichten zählen in `mediaOverview` als Verwendung („story“,
      eigener Filter „Geschichten“); „Verweis entfernen…“ nimmt sie nach
      Hinweis samt Bildunterschrift aus dem Text
- [x] Unit-Tests, `smoke:photos` ergänzt, CHANGELOG, Hilfe

Voraussetzung für 21.

---

## 20. Belegbilder am Zitat und PDF-Dokumente · M–L — ✅ (22.12.2026, für 1.3.0)

**Ziel:** Der Scan einer Urkunde hängt dort, wo er etwas belegt: am Zitat des
Ereignisses. Man sieht ihn bei der Angabe, ohne ihn zusätzlich als Foto der
Person zu verknüpfen. Dokumente dürfen auch PDF sein.

Heute liest `citationsOf` kein `OBJE`; Belegbilder am Zitat stehen nur in der
Ansicht „Fotos“. `import_media`, `scan_media` und der Server-Upload nehmen nur
Bilder an, die Galerie im Personenpanel zeigt auch ein PDF als Bild an.

- [x] Kern: `CitationInfo.media` (eingebettet und als Verweis auf einen
      Medien-Datensatz), Hinzufügen und Entfernen an einem Zitat; Medien an der
      Quelle selbst getrennt davon
- [x] Personenpanel: Vorschaubild am Zitat und am Ereignis, Klick öffnet es
      groß (Zoom, Verschieben) neben der Transkription
- [x] Zitat-Editor: **Beleg hinzufügen…** (neue Datei oder schon vorhandenes
      Medium, damit eine Seite mit mehreren Einträgen nur einmal abliegt)
- [x] Doppelt verknüpfte Belege (am Zitat und an der Person) im Panel nur
      einmal zeigen: Fotos und Belege in getrennten Abschnitten; an der Datei
      ändert sich dadurch nichts
- [x] Ein Beleg wird nie von selbst zum Porträt (`primaryPhotoOf` nimmt sonst
      das erste Bild der Person): Bilder, die auch an einem Zitat hängen, nur
      mit ausdrücklichem `_PRIM Y`
- [x] PDF: importieren, mit Symbol und Titel zeigen, über einen Klick im
      Standardprogramm öffnen (nur Dateien im Ordner des Stammbaums);
      „Datei suchen…“ und „nicht verwendet“ auch für PDF
- [x] Belege in Ausschnitt, Austausch, GEDZIP, Datenschutz-Export und Server
      (Upload, Leser-Sicht) prüfen, auch als PDF; Prüfung nach Inhalt, nicht
      nur nach Endung
- [x] Tests, Smoke-Test, CHANGELOG, Hilfe, Funktionsseite


Dabei aufgefallen und behoben: Der Austausch ließ das Bild einer neu
übernommenen Quellenangabe weg, und das Zusammenführen doppelter Quellen
verlor deren Bilder. Pakete mit PDF tragen Formatversion 2, damit 1.2 zur
Aktualisierung auffordert statt „beschädigt“ zu melden. Offen: PDF öffnen in
der gebauten App prüfen (Linux mit der Vorabversion, Windows und macOS später).

---

## 21. Ordnung im Medien-Ordner · L — ✅

**Ziel:** Man legt je Stammbaum fest, in welche Ordner und unter welchen Namen
Dateien kommen. Neue Dateien landen gleich richtig, vorhandene lassen sich
nachträglich sortieren – mit Vorschau und Rückweg.

Heute kopiert Stemmly alles flach nach `medien/`; Umlaute und Leerzeichen im
Namen werden zu `_`.

Grundlage ist ein gepflegter Stammbaum mit gut 1.000 Medien, die nach festem
Schema abgelegt sind. Bei 924 von 960 Belegen zu Geburt/Taufe, Heirat und Tod
passen Datum und Nachname im Dateinamen zum verknüpften Ereignis, und alle 109
Quellen mit Kirchenbuchbildern führen zu genau einem Ordner. Das Schema lässt
sich also überwiegend aus dem Stammbaum ableiten. Vornamen und Ort im
Dateinamen sind nicht geprüft; Fotos, Dokumente und Karten brauchen eigene
Regeln oder eine Rückfrage.

### 21A. Regeln und Vorschlag beim Hinzufügen

- [x] Einstellung je Stammbaum (`TreeSettings.media`, also in
      `<datei>.ged.stemmly.json`); ohne Regel bleibt alles wie bisher
- [x] Vorlagen zum Auswählen: **flach** · **nach Art** (`fotos`,
      `kirchenbuch`, `standesamt`, `dokumente`, `karten`) · **nach Art und
      Quelle** (`kirchenbuch/<ordner der Quelle>`); Ordnernamen änderbar,
      höchstens zwei Ebenen unter `medien/`
- [x] Namensmuster aus Bausteinen (Datum, Nachname, Vornamen, Art, Ort,
      Kurzname der Quelle, Zusatz) mit Beispiel aus dem eigenen Stammbaum;
      fehlende Bausteine entfallen, ohne Datum `oJ`, geschätzt `um1940`
- [x] Ordner und Kurzname einmal an der Quelle hinterlegen; Vorschlag aus den
      Dateien, die schon an ihr hängen, sonst aus dem Titel
- [x] Hauptperson der Datei nach fester Regel: Ereignis vor Person, Kind bei
      Geburt/Taufe, beide bei Heirat, Verstorbene beim Tod. Mehrere gleich gute
      Möglichkeiten gelten als unklar und werden nicht geraten
- [x] Beim Hinzufügen (Person, Zitat, Geschichte) Ordner und Namen als
      änderbaren Vorschlag zeigen, bei mehreren Dateien als Liste
- [x] Namen, die überall gehen: Umlaute wahlweise umschreiben (ä → ae),
      reservierte Namen und Zeichen von Windows, Punkt am Ende, Länge des
      Pfads, Namen, die sich nur in Groß-/Kleinschreibung unterscheiden
- [x] Rust: `import_media` nimmt einen Zielpfad an und prüft ihn (nur unter
      `medien/`, kein `..`, keine Verknüpfung nach außen)

### 21B. Vorhandene Dateien sortieren

- [x] **Medien sortieren…** in der Ansicht „Fotos“: Liste alt → neu, gruppiert
      in „wird verschoben“, „schon richtig“, „unklar“; je Zeile abwählbar und
      änderbar. Fehlende, nicht verwendete und außerhalb liegende Dateien
      bleiben, wo sie sind
- [x] Nur bei gespeichertem Stammbaum. Reihenfolge, bei der ein Abbruch nie
      Verweise ins Leere hinterlässt: Kopie am neuen Ort anlegen und
      vergleichen → geschützte Sicherung und `.ged` mit neuen Pfaden speichern
      → erst danach die alten Dateien entfernen
- [x] Alle Stellen mitführen: FILE an Person, Familie, Ereignis, Zitat, Quelle
      und Medien-Datensatz sowie Bilder in Geschichten (19)
- [x] Protokoll `medien/umbenennungen.csv` (Zeitpunkt, alt, neu); daraus
      **Letzte Sortierung rückgängig machen**. Strg+Z holt verschobene Dateien
      nicht zurück, daher beginnt der Undo-Verlauf nach dem Sortieren neu – mit
      Hinweis vorher
- [x] Ältere Sicherungen zeigen auf alte Pfade: Beim Wiederherstellen und
      Öffnen fehlende Verweise über das Protokoll auflösen (auch über mehrere
      Umbenennungen) und anbieten, sie anzupassen
- [x] Hinweis, wenn im selben Ordner weitere `.ged`-Dateien liegen, die
      dieselben Medien verwenden könnten; Hinweis, dass Verweise in fremden
      Dateien (Notizen, Tabellen) nicht mitgeändert werden

### Beides

- [x] Datenschutz: Mit dem Schema stehen Namen im Dateinamen. Ausschnitt,
      Austausch und Exporte vergeben neutrale Namen, wenn darin eine vermutlich
      lebende Person vorkommt
- [x] Tests im Kern (Muster, Hauptperson, unklare Fälle, Kollisionen) und in
      Rust (Abbruch in jedem Schritt, Rückweg), Smoke-Test, Test in der
      gebauten App, CHANGELOG, Hilfeseite „Ordnung im Medien-Ordner“,
      Funktionsseite

Ergebnis an einer Kopie: Von 1.126 Dateien gelten 1.114 als schon richtig, 12
als unklar, keine würde verschoben. Mit verfremdeten Namen und ohne Ordner
wurden 1.012 zugeordnet, die Art stimmte bei 1.009; 114 blieben unklar. Diese
1.012 wurden verschoben und wieder zurückgeholt, alle Verweise stimmten.

Nicht Teil davon: Server-Bäume (dort hängen `relPath` und Versionsverlauf
zusammen, eigene Aufgabe), Bilder umwandeln oder verkleinern, Dateien löschen.
Fertig ist 21, wenn das Sortieren des oben genannten Stammbaums (an einer
Kopie) die richtig abgelegten Dateien unverändert lässt oder als „unklar“
meldet, statt sie falsch zu verschieben.

---

## 22. Belegstand je Ereignis · M — ✅

**Ziel:** Sehen, welche Angabe womit belegt ist, und daraus die nächste
Recherche ableiten.

„Ohne Quelle“ greift heute nur, wenn eine Person gar keine Quelle hat. Im
Stammbaum aus 21 ist bei 679 von 1.696 datierten Lebensdaten (Geburt/Taufe und
Tod/Bestattung je zusammengefasst) kein Ereignis zitiert; 370 Personen haben
eine solche Lücke, ohne in der Liste zu stehen, 340 davon mit Quelle an der
Person statt am Ereignis.

- [x] Kern: Stand für Geburt/Taufe, Heirat und Tod/Bestattung – primär,
      sekundär, fraglich, ohne Bewertung, nur Quelle an der Person, ohne
      Quelle, Angabe fehlt; dazu „mit Belegbild“ (aus 20)
- [x] `QUAY` außerhalb von 0–3 (MyHeritage schreibt 4) als „ohne Bewertung“
      behandeln; der Filter „Quellen schlechter als …“ zählt 4 heute als
      besser als primär
- [x] Fremde Online-Stammbäume als eigene Stufe „nur fremder Stammbaum“, nicht
      nach `QUAY`: In der MyHeritage-Datei aus 21 tragen 483 solcher Zitate den
      Wert 3 und erscheinen in Stemmly als „primär“. Erkennen am `_TYPE` der
      Quelle (`Smart Matching`, `Discovery`); `Collection` umfasst sowohl
      Register-Indizes als auch Stammbäume (FamilySearch, Geni). Anzeige am
      Zitat und Quellenfilter ebenso; die Datei selbst bleibt unverändert
- [x] Neue Liste „Ereignis ohne Quelle“ unter „Prüfen“ und als Personenfilter;
      „Ohne Quelle“ bleibt
- [x] Ahnenliste wahlweise mit Belegstand je Ereignis und Übersicht je
      Generation (bekannt / möglich, davon primär belegt)
- [x] Tests, Smoke-Test, CHANGELOG, Hilfe

Nicht in 1.3.0: Belegstand als Punkt in der Ahnentafel (nicht nur über die
Farbe unterscheidbar). In der Datei aus 21 stehen fremde Stammbäume nur an der
Person; ohne Quelle am Ereignis heißt der Stand dann „nur fremder Stammbaum“.

---

## 23. Recherche-Logbuch · M — ☐

**Ziel:** Festhalten, was schon durchgesehen wurde – auch ohne Treffer, damit
niemand dasselbe Buch zweimal liest.

- [ ] Eintrag: Datum, Frage, Bestand (vorhandene Quelle oder Freitext),
      Zeitraum oder Bilder, gesuchte Namen, Ergebnis (gefunden / nicht
      gefunden / unklar), Notiz, betroffene Personen
- [ ] Ablageform klären, bevor es losgeht: als Notiz mit Präfix wie bei den
      Aufgaben (`tasks.ts`, reist mit der Datei, in anderen Programmen lesbar)
      oder in den Baum-Einstellungen. Offen ist vor allem der Eintrag ohne
      Person
- [ ] Ansicht mit Suche und Filter; an Person und Quelle „schon durchgesehen“;
      Aufgabe → Eintrag im Logbuch mit einem Klick
- [ ] Ausgabe als CSV; Einträge zu vermutlich lebenden Personen fallen bei
      Weitergaben weg
- [ ] Rechercheplan der KI (6) bekommt die Einträge mit, damit er nichts
      vorschlägt, was schon erledigt ist
- [ ] Tests, Smoke-Test, CHANGELOG, Hilfe

---

## 24. KI-Vorschläge mit Belegbild und neuen Personen · M–L — ☐

**Ziel:** Ein KI-Programm kann über den MCP-Zugang (6B) einen ganzen Fund
vorschlagen – Ereignis, Quelle mit Fundstelle, Belegbild und neue Angehörige –
statt nur Ergänzungen zu einer Person. Es bleibt beim Vorschlag: Übernommen
wird einzeln in der Vorschau.

- [ ] `propose_changes`: Bewertung des Zitats, Verweis auf eine vorhandene
      Quelle, Belegbild; neue Personen als Eltern, Partner oder Kind sowie
      Paten und Zeugen (`ASSO`)
- [ ] Belegbild nur als Datei im Ordner des Stammbaums (`resolve_inside`),
      nichts wird aus dem Internet geladen; Ablage nach 21
- [ ] Neue Personen vor der Übernahme gegen vorhandene prüfen (`duplicates.ts`)
- [ ] Lese-Werkzeuge: vorhandene Quellen auflisten, Belegstand (22), Logbuch
      (23); vermutlich lebende Personen bleiben außen vor
- [ ] Quelle „KI-Vorschlag (ungeprüft)“ bleibt; eine vom KI-Programm genannte
      Bewertung gilt erst nach Prüfung durch den Nutzer
- [ ] Tests (`mcp.ts`, `ai.ts`), Smoke-Test, CHANGELOG, Hilfe

---

## Gesamt-Checkliste (Kurzfassung)

- [x] 1 Suchlinks zu den Archiven
- [x] 2 GEDCOM 7 und GEDZIP
- [x] 3 Zeitleiste
- [x] 4 Personen auf Gruppenfotos markieren (Gesichtserkennung optional später)
- [x] 5 Familienchronik als Buch
- [x] 6 KI-Unterstützung (vorgezogen in 1.0.0-beta.3; echter Test mit Claude Desktop und eigenem Schlüssel offen)
- [x] 7 Experten-Einstellungen (weitere eingebaute Suchziele je Land offen)
- [x] 8 Hinweis auf ein mögliches Duplikat beim Anlegen
- [ ] 9 Stammbaum einer Verwandten abgleichen
- [ ] 10 Urkunde erfassen
- [ ] 11 Weitere Umzugshilfen (zuerst Ahnenblatt)
- [x] 12 Datumsrechner
- [x] 13 Geburtstags- und Gedenkkalender
- [x] 14 Schreibweisen vereinheitlichen, Suchen und Ersetzen (für 1.2.0)
- [x] 15 Fotos prüfen und Foto-Übersicht (für 1.2.0)
- [ ] 16 Kleinere Ergänzungen (16a und 16b erledigt)
- [x] 17 Ausschnitt weitergeben (mit Fotos)
- [x] 18 Sicherungsarchiv für GED-Dateien (für 1.2.0; unter Linux in der gebauten App geprüft, Windows/macOS offen)
- [x] 19 Bildpfade in Geschichten beim Umbiegen mitführen (Fehler)
- [x] 20 Belegbilder am Zitat und PDF-Dokumente
- [x] 21 Ordnung im Medien-Ordner (Regeln, Sortieren)
- [x] 22 Belegstand je Ereignis
- [ ] 23 Recherche-Logbuch
- [ ] 24 KI-Vorschläge mit Belegbild und neuen Personen
