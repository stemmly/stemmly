# Umsetzungsplan: Erweiterungen nach 1.0

Grundlage: die Liste „Was Stemmly (noch) nicht kann“ auf der Homepage
(`apps/website/src/i18n/de.ts`, `features.notYet`) und die Ideensammlung vom
15.12.2026. Die Reihenfolge unten ist festgelegt; eine Aufgabe beginnt erst,
wenn die vorige erledigt oder bewusst zurückgestellt ist.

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

Abhängigkeiten: 4 → 5 (Porträtausschnitte im Buch) · 3 → 5 (Zeitleiste als
Kapitel im Buch, optional) · 2 und 4 teilen sich die Frage, wie Bildausschnitte
gespeichert werden (GEDCOM 7 `CROP`).

---

## 1. Suchlinks zu den Archiven · S–M — ◐ umgesetzt, Homepage folgt mit dem Release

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
- [ ] **Mit dem nächsten Release:** Homepage-Punkt „Kein automatischer
      Abgleich …“ umformulieren („… aber Suchlinks zu Archiven“), Funktion in
      der Gruppe „Prüfen und aufräumen“ ergänzen, Hilfeseite „Im Internet
      suchen“ (DE/EN)
- [ ] Optional später: Suchlink an einer Forschungsaufgabe und in der
      Ortsliste (Ort → Matricula/Archion/GOV)

Nicht aufgenommen: Volksbund-Gräbersuche (verlangt vor jedem Ergebnis Name,
Anschrift und E-Mail). Offen zu beobachten: Das Ancestry-Format ließ sich nicht
direkt prüfen (Seite sperrt automatische Abrufe); im Browser einmal von Hand
ausprobieren.

## 2. GEDCOM 7 und GEDZIP · L — ◐ fast fertig (Lesen und Schreiben erledigt; Homepage/Hilfe mit dem Release)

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
- [ ] Homepage und Hilfe: GEDCOM-7-Punkt aus „noch nicht“ streichen,
      Funktion „Alte Dateien“ bzw. „Kopie zum Weitergeben“ ergänzen

## 3. Zeitleiste · M — ☐ offen

Ziel: Das Leben einer Person (oder Familie) als Zeitstrahl zeigen, mit den
Ereignissen der Angehörigen und auf Wunsch mit allgemeinen geschichtlichen
Ereignissen derselben Zeit.

- [ ] Ereignisse sammeln: eigene, Eltern, Geschwister, Partner, Kinder
      (Geburt, Heirat, Tod), ungenaue Daten richtig einordnen (Sortierung aus 1.2
      von `PLAN-VERBESSERUNGEN.md` nutzen)
- [ ] Alter der Person bei jedem Ereignis anzeigen
- [ ] Eigene Liste geschichtlicher Ereignisse (DE/EN), selbst geschrieben und
      unter Apache 2.0; Schwerpunkt Mitteleuropa, mit Region, damit nur
      Passendes erscheint (z. B. Auswanderungswellen, Kriege, Epidemien,
      Gebietsänderungen)
- [ ] Ansicht als eigener Reiter in der Personenansicht, Umschalter „mit
      Weltgeschehen“
- [ ] Export als PDF/SVG (vorhandene Export-Wege)
- [ ] Datenschutz-Sicht beachten (Lebende in Freigaben anonymisiert)

## 4. Personen auf Gruppenfotos markieren · M–L — ☐ offen

Ziel: Auf einem Foto Bereiche ziehen und jeweils einer Person zuordnen. Der
Ausschnitt dient als Porträt der Person; auf dem Foto lassen sich die Namen
einblenden.

- [ ] Speicherform festlegen: Ausschnitt am `OBJE` der Person, in 5.5.1 als
      Hersteller-Tag, das GEDCOM 7 `CROP` (TOP/LEFT/HEIGHT/WIDTH) nachbildet
      (der GEDCOM-7-Import schreibt bereits `_CROP` mit diesen Unterangaben),
      damit Aufgabe 2 es verlustfrei umwandeln kann; prüfen, welche Tags andere
      Programme (MyHeritage, Gramps) dafür schreiben
- [ ] Gleiches Foto bei mehreren Personen erkennen (gleiche Datei im
      `medien`-Ordner) und gemeinsam anzeigen
- [ ] Editor: Rahmen ziehen, verschieben, Person wählen (`PersonPicker`),
      Tastaturbedienung
- [ ] Porträt aus dem Ausschnitt in Stammbaum, Ahnentafel, Personenliste und
      Familien-Webseite verwenden
- [ ] Änderungspakete: Markierungen werden mitgeschickt und einzeln angenommen
- [ ] Optional später: Gesichter vorschlagen (nur lokal, ohne Online-Dienst)

## 5. Familienchronik als Buch · L — ☐ offen

Ziel: Ein zusammenhängendes, druckfertiges PDF über eine Familie oder einen
Stamm, z. B. als Geschenk oder für ein Familientreffen.

- [ ] Aufbau wählen: Titelseite, Inhaltsverzeichnis, Kapitel je Generation
      oder je Familie, Personen mit Porträt, Lebensdaten, Geschichten und
      Fotos, Ahnentafel/Fächer als Bildseite, Quellenverzeichnis,
      Namens- und Ortsregister mit Seitenzahlen
- [ ] Auf `report-pdf.ts` und den vorhandenen Berichten aufbauen
- [ ] Dialog: Ausgangsperson, Umfang (Vorfahren/Nachkommen, Generationen),
      Kapitel an- und abwählen, Seitenformat (A4, A5), Vorschau
- [ ] Datenschutz: Lebende weglassen oder anonymisieren wie beim Weitergeben
- [ ] Porträts aus Aufgabe 4, optional Zeitleiste aus Aufgabe 3 als Kapitel
- [ ] Schriften einbetten, Druckränder für Bindung, Seitenzahlen

---

## Gesamt-Checkliste (Kurzfassung)

- [ ] 1 Suchlinks zu den Archiven (umgesetzt; Homepage/Hilfe mit dem Release)
- [ ] 2 GEDCOM 7 und GEDZIP (Lesen und Schreiben erledigt; offen: Homepage und Hilfe mit dem Release)
- [ ] 3 Zeitleiste
- [ ] 4 Personen auf Gruppenfotos markieren
- [ ] 5 Familienchronik als Buch
