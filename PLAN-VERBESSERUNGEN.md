# Umsetzungsplan: Verbesserungen aus dem Vergleich mit Gramps

Grundlage: Code-Vergleich mit Gramps 6.1.0-beta2 (Stand Dezember 2026) und
Tests gegen einen echten MyHeritage-Export (798 Personen; seit Phase 0 von
`PLAN-RELEASE.md` ersetzt durch die erfundene Musterfamilie). Ziel: die fachlichen Stärken von Gramps
(Datumslogik, Quellen, Duplikate, Prüfwerkzeuge, Berichte, Datenmodell)
übernehmen, **ohne** die eigenen Stärken (verlustfreier GEDCOM-Round-Trip,
Web + Desktop, Freigaben, einfache Bedienung) aufzugeben.

Legende: ☐ offen · ◐ in Arbeit · ✅ erledigt — Aufwand: S (≤ 1 Tag),
M (2–4 Tage), L (1–2 Wochen).

---

## Leitlinien (gelten für jede Aufgabe)

- **GEDCOM bleibt Quelle der Wahrheit.** Neue Konzepte werden als typisierte
  Sicht über dem Zeilenbaum umgesetzt, nicht als eigenes Datenmodell.
  Unveränderte Datensätze bleiben byte-identisch.
- **Logik in `packages/gedcom-core`**, mit Unit-Tests (vitest); Oberfläche
  gemeinsam für Web und Desktop.
- **Standard vor Eigenbau:** GEDCOM-5.5.1-Strukturen bevorzugen. Wo nötig,
  dieselben Hersteller-Tags wie Gramps verwenden (z. B. `_RUFNAME`), damit
  Dateien zwischen beiden Programmen austauschbar bleiben.
- **Lizenz:** Gramps steht unter der GPL v2. Nur Konzepte, Regeln und
  Spezifikationen übernehmen, **keinen Code kopieren** (außer die App wird
  selbst GPL-lizenziert).
- **Definition of Done je Aufgabe:** Unit-Tests grün (`npm test`),
  Typprüfung grün (`npm run check`), betroffene Smoke-Tests grün
  (`smoke:features`, `smoke:web`, ggf. Server-Smokes), Round-Trip-Test mit
  der echten Datei byte-identisch, README/PLAN aktualisiert.

## Übersicht

| Phase | Inhalt | Priorität | Aufwand |
|---|---|---|---|
| 0 | Vorbereitung: Testdaten, Baum-Einstellungen | Pflicht | M |
| 1 | Schnelle Verbesserungen: Datum, Versionsverlauf, Integrität, Plausibilität | hoch | L |
| 2 | Quellen, Duplikate, Datenschutz-Sicht, Berichte | hoch/mittel | 2× L |
| 3 | Datenmodell: Elternfamilien, Namen, Rollen, Kalender, Import | mittel | 2× L |
| 4 | Erweiterungen: Filter, Ortshierarchie, Konflikt-Zusammenführung u. a. | niedrig | nach Bedarf |

Abhängigkeiten: 0.2 → 1.6, 2.2, 2.3 · 1.1 → 1.2, 3.5 · 1.3 → 4.3 ·
2.1 → 2.4 (Quellenangaben in Berichten) · 3.1 → 2.4, 4.1.

---

## Phase 0 — Vorbereitung

### 0.1 Testdaten mit Sonderfällen · S — ✅ erledigt

Die echte Datei enthält keine Adoptionen, Mehrfachnamen, julianischen Daten
oder ANSI-Kodierung. Für die späteren Phasen braucht es eigene, synthetische
Testdateien (keine echten Personen).

- [x] `testdata/sonderfaelle.ged` anlegen: mehrere `FAMC` mit `PEDI`
      (adopted, foster), mehrere `NAME` mit `TYPE`, `_RUFNAME`, `SEX U`,
      `ASSO`/`RELA` (Pate), `@#DJULIAN@`-Daten, Doppeldatierung `1700/01`,
      `INT`-Datum mit Text, Datumstext in Klammern, `REPO`-Datensätze,
      Zitate mit `QUAY`, eine Ahnenschleife (Person ist eigener Vorfahr),
      Duplikat-Paare
- [x] `testdata/ansi.ged` (Windows-1252) und `testdata/ansel.ged` (ANSEL mit
      Umlauten) für Phase 3.6
- [x] Gemeinsamer Test-Helfer in `gedcom-core` zum Laden der Testdateien
- [x] Round-Trip-Test für alle Testdateien (unverändert byte-identisch)

Umgesetzt: `testdata/sonderfaelle.ged` (16 Personen), `testdata/integritaet.ged`
(absichtliche Fehler und ungültige Daten, eigene Datei, damit die Sonderfälle
strukturell sauber bleiben), `testdata/ansi.ged`, `testdata/ansel.ged`;
Helfer `packages/gedcom-core/src/test-files.ts`, Tests `testdata.test.ts`.

### 0.2 Baum-Einstellungen als gemeinsame Ablage · M — ✅ erledigt

Mehrere Funktionen brauchen Daten pro Baum, die **nicht** ins GEDCOM gehören:
„geprüft“-Markierungen, Prüfgrenzen, ignorierte Duplikat-Paare,
Datenschutz-Voreinstellungen, gespeicherte Filter. Heute liegen die
„geprüft“-Markierungen im `localStorage` (`src/lib/analysis.svelte.ts`) und
sind damit an Gerät und Browser gebunden.

- [x] Typ `TreeSettings` in `gedcom-core` (versioniertes JSON-Schema mit
      Standardwerten, Migration bei Schemaänderung)
- [x] Server: Tabelle `tree_settings` (`tree_id` PK, `data jsonb`,
      `updated_at`, `updated_by`)
- [x] API `GET /api/trees/:id/settings` (ab `viewer`),
      `PATCH /api/trees/:id/settings` (ab `editor`; Teiländerung statt `PUT`,
      damit gleichzeitige Änderungen verschiedener Schlüssel sich nicht überschreiben)
- [x] Desktop: Begleitdatei `<datei>.ged.stammbaum.json` neben der `.ged`
      (Rust-Befehle lesen/schreiben, atomar wie bei `save_gedcom`)
- [x] Frontend: `src/lib/settings.svelte.ts` mit einheitlicher Schnittstelle
      für Web und Desktop; lokale Datei ohne Desktop → `localStorage` als
      Notlösung
- [x] Bestehende `localStorage`-Markierungen beim ersten Laden übernehmen
      und danach löschen
- [x] Smoke-Test: Markierung setzen → nach Neuladen vom Server da
      (`smoke:web`, `smoke:versions`); Desktop-Begleitdatei (`smoke:features`)

Umgesetzt: `packages/gedcom-core/src/settings.ts`, Tabelle `tree_settings`,
`apps/server/src/trees/settings-routes.ts`, Rust `read_settings`/`write_settings`,
`src/lib/settings.svelte.ts`. Leser eines Server-Baums dürfen nicht schreiben;
ihre eigenen Markierungen bleiben lokal im Browser. Alte `localStorage`-
Markierungen werden beim ersten Öffnen übernommen (`smoke:integrity`).

---

## Phase 1 — Schnelle Verbesserungen

### 1.1 Datumseingabe reparieren (Fehler) · M — ✅ erledigt

**Befund:** `dateInputToGedcom` (`packages/gedcom-core/src/edit.ts:272`)
wandelt deutsche Eingaben in Großbuchstaben um und erzeugt ungültiges GEDCOM:
`um 1880` → `UM 1880`, `vor 1900` → `VOR 1900`, `Mai 1890` → `MAI 1890`,
`zwischen 1900 und 1910` → `ZWISCHEN 1900 UND 1910`. Solche Daten werden weder
sortiert noch geprüft. **Vorbild:** `gramps/gen/datehandler/_date_de.py`.

- [x] Parser für deutsche Eingaben in `dates.ts` (neue Funktion
      `parseDateInputDe`), Groß-/Kleinschreibung egal:
  - [x] Zahlenformen: `10.07.1979`, `7.1979`, `07/1979`, `1979`
  - [x] Monatsnamen deutsch und abgekürzt (`Mai`, `Okt.`, `März`/`Maerz`),
        ebenso englische GEDCOM-Monate
  - [x] Modifikatoren: `um`/`ca.`/`circa`/`etwa` → `ABT`, `vor` → `BEF`,
        `nach` → `AFT`, `errechnet`/`err.` → `CAL`, `geschätzt`/`geschä.` → `EST`
  - [x] Spannen: `zwischen … und …` → `BET … AND …`, `von … bis …` → `FROM … TO …`,
        `ab …` → `FROM …`, `bis …` → `TO …`
  - [x] Bereits gültiges GEDCOM unverändert übernehmen
  - [x] Unverständlicher Text → `(Text)` als Datumstext, **Originalschreibung
        bleibt erhalten**; mit erkennbarem Datum → `INT <Datum> (Text)`
- [x] Validierung: Tag/Monat plausibel (kein 31.02.)
- [x] Editor (`PersonEdit.svelte`): Live-Vorschau unter dem Datumsfeld
      („wird gespeichert als: um 1880“), Warnhinweis bei Datumstext;
      Platzhaltertext auf deutsche Beispiele umstellen
- [x] `parseGedcomDate`/`formatDateDe`: `INT` und `(Text)` verstehen und
      anzeigen; `TO …` allein unterstützen
- [x] Unit-Tests: Tabelle mit ≥ 40 Eingaben → erwartetes GEDCOM → erwartete
      Anzeige (Hin- und Rückweg)

Umgesetzt in `packages/gedcom-core/src/date-input.ts` (`parseDateInput`,
`dateToInput`, `dateInputToGedcom`) und `src/lib/components/DateInput.svelte`;
Tests: `date-input.test.ts` (über 80 Fälle), Browser: `npm run smoke:dates`.
Das Eingabefeld zeigt gespeicherte Daten jetzt deutsch an („um 1880“), sofern
die Anzeige beim Wiedereinlesen exakt denselben GEDCOM-Wert ergibt.
Hinweis für 1.3: In der echten Datei sind 3 von 1.555 Datumswerten ungültig
(`tot geboren`, `unbekannt`, `FROM ABT 1670`).

### 1.2 Sortierung und Vergleich ungenauer Daten · S — ✅ erledigt

**Befund:** `dateSortKey` liefert für `BEF 1900`, `AFT 1900` und
`BET 1900 AND 1910` denselben Schlüssel.

- [x] `dateSortKey`: `BEF`/`TO` knapp vor dem Datum, `AFT` nach dem Ende des
      Zeitraums, `ABT`/`CAL`/`EST` knapp danach; Spannen (`BET`/`FROM`) wie in
      Gramps nach ihrem Anfang (statt Mitte — vorhersehbarer in Listen)
- [x] Spielraum für `ABT/CAL/EST` (kommt mit 1.6, braucht 0.2) (heute fest 2 Jahre in `lifedates.ts`)
      über `TreeSettings` einstellbar machen
- [x] Tests für die Reihenfolge `BEF 1900 < 1900 < ABT 1900 < AFT 1900`

### 1.3 Datums-Assistent für bestehende Daten · S — ✅ erledigt

Bereits gespeicherte Bäume können durch den Fehler aus 1.1 ungültige Daten
enthalten.

- [x] `findInvalidDates(model)` in `gedcom-core`: alle `DATE`-Werte, die
      nicht nach GEDCOM 5.5.1 parsebar sind, mit Fundstelle
- [x] ~~Neue Lücken-Kategorie~~ → gemeinsamer Reiter „Integrität“ mit 1.5
      (Lücken-Listen haben keine Reparatur-Knöpfe)
- [x] Sammelkorrektur: Vorschlag über `parseDateInputDe` (z. B.
      `UM 1880` → `ABT 1880`), einzeln oder alle übernehmen, rückgängig machbar
- [x] Test mit absichtlich kaputten Daten

Umgesetzt in `packages/gedcom-core/src/integrity.ts` (`findInvalidDates`,
`setDateValue`) und `ResearchView.svelte`. Eindeutig erkannte Daten werden
korrigiert, alles andere wird als Datumstext `(…)` gekennzeichnet (Inhalt
bleibt erhalten). Browser-Test: `npm run smoke:integrity`.

### 1.4 Versionsverlauf auf dem Server · M — ✅ erledigt

**Befund:** `updateTree` (`apps/server/src/trees/service.ts`) überschreibt
`gedcom_text` ohne Verlauf. Fehlerhaftes Speichern eines Bearbeiters lässt
sich nicht rückgängig machen. **Vorbild:** Undo-Verlauf und
Änderungszeitpunkte in Gramps (`gen/db/undoredo.py`).

- [x] Tabelle `tree_versions` (`id`, `tree_id`, `version`, `gedcom_text`,
      `created_by`, `created_at`, `size`, `summary`), Index
      (`tree_id`, `version`)
- [x] `trees.updated_by` ergänzen
- [x] `updateTree`: neuen Stand **in derselben Transaktion** in
      `tree_versions` schreiben (der Verlauf enthält alle Stände inkl. des
      aktuellen; Altbäume bekommen ihren Ausgangsstand nachgetragen);
      `media/rescue.ts` speichert jetzt ebenfalls über `updateTree`
- [x] Aufbewahrung: letzte 50 Stände + je einer pro Tag für 90 Tage
      (konfigurierbar über Umgebungsvariablen); Aufräumen beim Speichern
- [x] `diffRecords(oldText, newText)` in `gedcom-core`: geänderte, neue und
      gelöschte Datensätze nach Xref → `summary` („3 Personen geändert,
      1 neu“)
- [x] API: `GET /api/trees/:id/versions` (ab `viewer`),
      `GET /api/trees/:id/versions/:v` (Download als `.ged`),
      `POST /api/trees/:id/versions/:v/restore` (ab `editor`, legt **neue**
      Version an, nichts wird gelöscht)
- [x] Dialog „Versionen…“: Liste mit Zeitpunkt, Autor und Zusammenfassung;
      herunterladen; wiederherstellen mit Rückfrage
- [x] Desktop: rotierende Sicherungen `.bak`, `.bak.1` … `.bak.4` (fest
      fünf Sitzungen, keine Einstellung — bei Bedarf nachrüsten)
- [x] DSGVO: Beim Löschen eines Baums auch die Versionen löschen (Cascade);
      in der README dokumentieren
- [x] Server-Smoke `smoke:versions`: speichern, auflisten, wiederherstellen,
      Rechte prüfen (`viewer` darf nicht wiederherstellen)

Umgesetzt: `packages/gedcom-core/src/diff.ts`, Tabelle `tree_versions`,
`apps/server/src/trees/versions.ts` und `version-routes.ts`,
`src/lib/components/VersionsDialog.svelte` (Knopf „Versionen…“ bei
Server-Bäumen), Rust `files::rotate_backups` (+ Unit-Test).

### 1.5 Integritätsprüfung und Reparatur · M — ✅ erledigt

**Befund:** `validate()` (`edit.ts:284`) prüft nur verwaiste Verweise.
**Vorbild:** `gramps/plugins/tool/check.py`, `findloop.py`.

- [x] `checkIntegrity(model)` in `gedcom-core` mit Befunden und
      Reparaturvorschlag:
  - [x] Ahnenschleifen (Person ist eigener Vorfahr) — Tiefensuche mit
        Pfadangabe
  - [x] Einseitige Verweise (`FAMC` ohne passendes `CHIL` und umgekehrt,
        `FAMS` ohne `HUSB`/`WIFE` und umgekehrt)
  - [x] Leere Familien (keine Partner, keine Kinder)
  - [x] Doppelte Verweise (zweimal dasselbe `CHIL`)
  - [x] Verweise auf fehlende `SOUR`/`NOTE`/`OBJE`/`REPO`-Datensätze
  - [x] Unbenutzte Quellen/Notizen (nur Hinweis)
  - [x] Kind in eigener Partnerfamilie (Personen ohne Namen meldet bereits
        die Lücken-Liste „Name unvollständig“)
- [x] Reparaturfunktionen in `edit.ts` (Gegenverweis ergänzen, leere Familie
      löschen, Duplikat-Verweis entfernen) — jede einzeln rückgängig machbar
- [x] Absicherung der Ansichten: Baum-Layout, Ahnentafel, Fächer,
      Verwandtschaft und Datenschutz-Erkennung brechen bei Schleifen ab
      (besuchte Knoten merken) statt endlos zu laufen
- [x] Ansicht „Prüfen“: neuer Reiter „Integrität“
- [x] Beim Hochladen/Öffnen: kurzer **Importbericht** (Anzahl Personen,
      Familien, Quellen; ungültige Daten; Integritätsbefunde; unbekannte
      Tags als Info) — Vorbild: Import-Protokoll von Gramps
- [x] Tests mit `testdata/sonderfaelle.ged`

Umgesetzt in `packages/gedcom-core/src/integrity.ts` (`checkIntegrity`,
`findAncestorLoops`, `repairIntegrity`, `importReport`), Reiter „Integrität“
in `ResearchView.svelte`, Importbanner in `App.svelte`. Reparaturen sind
idempotent und einzeln rückgängig machbar. Tests: `integrity.test.ts`; die
Ansichten-Logik (Plausibilität, Lücken, Datenschutz, Verwandtschaft) und
Baum/Ahnentafel/Fächer laufen mit Schleifen durch (`smoke:integrity`).
Echte Datei: strukturell fehlerfrei, 3 ungültige Datumswerte.

### 1.6 Plausibilitätsprüfung erweitern · M — ✅ erledigt

Heute ca. 14 Regeln mit festen Grenzen (`LIMITS` in `plausibility.ts`).
**Vorbild:** `gramps/plugins/tool/verify.py` (ca. 30 Regeln, Grenzen
einstellbar). Voraussetzung: 0.2.

- [x] Grenzen aus `LIMITS` in `TreeSettings` verschieben; Dialog
      „Prüfregeln…“ mit Standardwerten und „Zurücksetzen“
- [x] Regeln einzeln ein-/ausschaltbar
- [x] Neue Regeln:
  - [x] Tod vor Taufe; Bestattung vor Taufe; Bestattung vor Geburt
  - [x] Bestattung lange nach Tod (> n Tage, Hinweis)
  - [x] Oft verheiratet (> n Ehen)
  - [x] Großer Altersunterschied der Partner (> n Jahre)
  - [x] Späte Heirat (> n Jahre)
  - [x] Partner mit gleichem Geburtsnamen (Hinweis)
  - [x] Zu viele Kinder (> n)
  - [x] Ehefrau männlich / Ehemann weiblich
  - [x] ~~Unbekanntes Geschlecht~~ — deckt die Lücken-Liste „Geschlecht fehlt“ ab
  - [x] ~~Alt und unverheiratet ohne Tod~~ — deckt die Lücken-Liste „Tod fehlt“ ab
  - [x] Kind vor der Heirat der Eltern geboren (nur Hinweis, abschaltbar)
  - [x] Ereignis in der Zukunft
- [x] „Geprüft“-Markierungen über `TreeSettings` (statt `localStorage`)
- [x] Unit-Test je Regel (positiv und negativ, auch mit ungenauen Daten)

Umgesetzt in `packages/gedcom-core/src/plausibility.ts` (`PLAUSIBILITY_RULES`,
`DEFAULT_LIMITS`, `LIMIT_LABELS_DE`, Optionen `limits`/`enabled`/`now`),
`TreeSettings.plausibility` und `src/lib/components/RulesDialog.svelte`
(Knopf „Prüfregeln…“). Standardmäßig aus: „gleicher Nachname“ (9 Treffer in
der echten Datei, meist Ehename statt Geburtsname) und „Geburt vor der
Heirat“ (19 Treffer, oft korrekt). Bestattungsverzug Standard 90 Tage (bei
60 Tagen fielen zwei plausible Fälle auf). Echte Datei: 25 statt 23 Befunde.

---

## Phase 2 — Fachliche Kernfunktionen

### 2.1 Quellen und Zitate bearbeiten · L — ✅ erledigt

**Befund:** Quellen werden nur angezeigt; im Editor lassen sich weder Quellen
anlegen noch Zitate setzen. Die echte Datei hat 78 Quellen und 647 Zitate.
**Vorbild:** Gramps-Modell Quelle → Zitat → Archiv mit Vertrauensstufe.

Modell (`gedcom-core`):
- [x] `SourceInfo` (`TITL`, `AUTH`, `PUBL`, `ABBR`, `TEXT`, `NOTE`,
      Archivverweise) und `RepositoryInfo` (`NAME`, `ADDR`, `CALN` am Verweis)
- [x] `GedcomModel`: Index `repositories`; Rückverweise „wo wird Quelle X
      zitiert“
- [x] `citationsOf` um `DATE` unter `DATA` und `EVEN`/`ROLE` erweitern
      (MyHeritage-Struktur bleibt erhalten)

Bearbeiten (`edit.ts`):
- [x] `createSource`, `setSourceFields`, `deleteSource` (mit Prüfung auf
      Verwendung), `createRepository`, `linkRepository`
- [x] `addCitation(node, sourceXref, fields)`, `setCitationFields`
      (`PAGE`, `QUAY` 0–3, `DATA/DATE`, `DATA/TEXT`, `NOTE`),
      `removeCitation`
- [x] `mergeSources(keep, drop)`: alle Zitate umhängen
- [x] Konsistenz in `validate()`/`checkIntegrity()`

Oberfläche:
- [x] Neue Ansicht „Quellen“: Liste mit Suche, Anzahl Zitate, Archiv;
      Detail/Bearbeiten; „zitiert bei …“ mit Sprung zur Person
- [x] Editor: Zitat-Bereich je Person **und Ereignis** (Familien-Ereignisse
      wie die Heirat seit 3.4 ebenfalls) mit
      Quellenauswahl (Suche, „neue Quelle…“), Seite, Vertrauensstufe
      (deutsche Bezeichnungen: unzuverlässig / fraglich / sekundär / primär),
      Transkription
- [x] Detailpanel: Vertrauensstufe als Symbol, Zitattext aufklappbar
- [x] Lücken-Liste „ohne Quelle“ verlinkt direkt in den Zitat-Editor
- [x] Werkzeug „Doppelte Quellen zusammenführen“ (gleicher Titel/Autor)

Tests:
- [x] Unit-Tests für alle Mutationen, inkl. Round-Trip unbeteiligter Datensätze
- [x] Smoke: Quelle anlegen, an Geburt zitieren, speichern, neu laden

Umgesetzt: `packages/gedcom-core/src/sources.ts` (+ `sources.test.ts`),
`GedcomModel.repositories`, `src/lib/components/SourcesView.svelte` (Ansicht
„Quellen“), `CitationEditor.svelte` (im Editor), Vertrauensstufe und
Eintragsdatum im Detailpanel. Nebenbei behoben: neu eingefügte Zeilen
übernehmen das Zeilenende der Datei (vorher bekamen LF-Dateien stellenweise
CRLF). Echte Datei: 78 Quellen, 646 Zitate; MyHeritage-`EVEN`/`ROLE` bleiben
beim Bearbeiten erhalten. Browser-Test: `npm run smoke:sources`.

### 2.2 Duplikate finden und zusammenführen · L — ✅ erledigt

**Vorbild:** `gramps/plugins/tool/finddupes.py`, `gramps/gen/merge/`.
Voraussetzung: 0.2 (ignorierte Paare), 1.5 (Integrität danach).

Duplikate finden (`gedcom-core/duplicates.ts`):
- [x] **Kölner Phonetik** für Vor- und Nachnamen (passt besser zu deutschen
      Namen als Soundex); zusätzlich Normalisierung (Umlaute, ß, Doppelkonsonanten)
- [x] Bewertung aus Namensähnlichkeit, Geburts-/Sterbejahr (mit
      Datumsspannen), Orten, Elternnamen, Partnernamen; Schwelle einstellbar
- [x] Vorfilter über Phonetik-Schlüssel (kein Vergleich aller Paare, Ziel:
      < 1 s bei 10.000 Personen)
- [x] Liste ignorierter Paare in `TreeSettings`

Zusammenführen (`gedcom-core/merge.ts`):
- [x] `mergeIndividuals(model, keepXref, dropXref, choices)`:
  - [x] Name: gewählter Name bleibt Hauptname, der andere wird zusätzlicher
        `NAME` (Anzeige mehrerer Namen folgt mit 3.2)
  - [x] Ereignisse: je Tag Auswahl (behalten/übernehmen/beide), übrige
        Ereignisse und Attribute zusammenführen
  - [x] `FAMC`/`FAMS` zusammenführen; Familien mit denselben Partnern
        ebenfalls zusammenführen (`mergeFamilies`)
  - [x] Zitate, Notizen, Fotos, unbekannte Tags vereinigen (nichts verwerfen)
  - [x] Alle Verweise in anderen Datensätzen (`CHIL`, `HUSB`, `WIFE`, `ASSO`,
        `ALIA`) umschreiben, dann den doppelten Datensatz löschen
- [x] `mergeFamilies(model, keep, drop)` separat nutzbar

Oberfläche:
- [x] Werkzeug „Duplikate suchen“ in „Prüfen“: Trefferliste mit Punktzahl
- [x] Vergleichsdialog nebeneinander mit Auswahl je Feld, Vorschau des
      Ergebnisses, „Kein Duplikat“ (→ ignorieren)
- [x] Zusammenführen auch manuell aus dem Detailpanel („Mit Person
      zusammenführen…“ + Personenauswahl)
- [x] Ein Undo-Schritt pro Zusammenführung

Tests:
- [x] Phonetik-Tests (Meyer/Maier/Mayer, Schmidt/Schmitt, Wegener/Wegner)
- [x] Merge-Tests: Familien, Kinder, Zitate, keine verwaisten Verweise,
      `checkIntegrity` leer

Umgesetzt: `packages/gedcom-core/src/duplicates.ts` (Kölner Phonetik,
Vorgruppierung nach Nachnamen-Code, Bewertung mit Begründungen),
`merge.ts` (`mergeIndividuals`, `mergeFamilies`, `conflictingEvents`;
Kennungen wie `_UID`/`RIN` des Duplikats werden nicht übernommen),
Reiter „Duplikate“ unter „Prüfen“, `MergeDialog.svelte`, „Zusammenführen
mit…“ im Detailpanel; ignorierte Paare und Schwelle in `TreeSettings.duplicates`.
Echte Datei: 20 Kandidaten in < 1 s, die meisten offensichtliche
MyHeritage-Doppel (dieselbe Person mit gleichen Lebensdaten zweimal). Fehltreffer
durch Geschwister mit gleichem ersten Vornamen („Johann Albert“/„Johann
Everhard“) werden ausgeschlossen. Tests: `duplicates.test.ts`,
`npm run smoke:duplicates`.

### 2.3 Datenschutz-Sicht für Leser · M — ✅ erledigt

**Vorbild:** `gramps/gen/proxy/living.py` (Filterschicht mit Modi). Offene
Idee aus `PLAN.md`. Voraussetzung: 0.2.

- [x] `tree_members.see_living` (boolean, Standard `false`); Eigentümer und
      Bearbeiter sehen immer alles
- [x] Modi wie bei Gramps: Lebende ausschließen / nur Nachname / Name durch
      „Lebende Person“ ersetzen / vollständig — Voreinstellung pro Baum in
      `TreeSettings`
- [x] Server: `GET /api/trees/:id` wendet für Leser ohne `see_living`
      `privatize()` an, bevor der Text ausgeliefert wird
- [x] Medien: Foto-Endpunkt verweigert Dateien, die nur an lebenden Personen
      hängen (erlaubte `relPath`s aus dem privatisierten Text ableiten,
      pro Baumversion zwischenspeichern)
- [x] Ebenso für Versionen-Download (1.4) und Export
- [x] Freigabe-Dialog: Schalter „darf lebende Personen sehen“
- [x] Hinweis im Kopf der Leser-Ansicht („Lebende Personen sind ausgeblendet“)
- [x] `livingPersons`-Heuristik abgleichen mit Gramps (`gen/utils/alive.py`):
      Geschwister (± 20 Jahre) fließen jetzt in die Abschätzung ein; die
      Altersgrenze ist pro Baum einstellbar (Standard bleibt 100 statt Gramps'
      110, damit sich bestehende Exporte nicht ändern — echte Datei: weiter
      116 Lebende)
- [x] Server-Smoke: Leser sieht anonymisiert, Bearbeiter vollständig, Foto
      einer lebenden Person → 404

Umgesetzt: `privacy.ts` (`nameMode`, `mediaPaths`, Geschwister-Abschätzung),
`TreeSettings.privacy`, Spalte `tree_members.see_living`,
`apps/server/src/trees/privacy-view.ts` (bereinigte Fassung mit
Zwischenspeicher je Baum/Version/Einstellung) für `GET /api/trees/:id`,
`GET …/versions/:v` und den Foto-Endpunkt; Freigabe-Dialog mit Schalter
„sieht Lebende“ und Voreinstellung; Hinweisbanner für Leser. Der Export in
der Leser-Ansicht arbeitet automatisch auf der bereinigten Fassung.
Tests: `npm run smoke:privacy -w @stemmly/server`, `npm run smoke:privacy-web`.

### 2.4 Berichte: Ahnenliste, Nachkommenliste, Familienblatt · L — ✅ erledigt

**Vorbild:** `ancestorreport.py`, `detdescendantreport.py`, `familygroup.py`,
`numberofancestorsreport.py` in `gramps/plugins/textreport/`.

- [x] Berichtsdaten in `gedcom-core/reports.ts` (strukturierte Daten, keine
      Formatierung)
- [x] **Ahnenliste nach Kekulé**: Nummerierung (Vater 2n, Mutter 2n+1), nach
      Generationen gegliedert, Lebensdaten, Orte, Berufe
  - [x] **Ahnenschwund (Implex)** erkennen und vermerken („siehe Nr. 12“)
  - [x] Statistik: Anzahl bekannter Ahnen je Generation und Vollständigkeit
        in %
- [x] **Nachkommenliste** mit Nummerierung nach d'Aboville (1.2.3), Partner
      und deren Eltern (Henry-Nummerierung nicht umgesetzt)
- [x] **Familienblatt**: Partner, Eltern der Partner, Kinder mit Lebensdaten,
      Quellen
- [x] Optionen: Generationen, Notizen/Quellen ja/nein, Datenschutz für
      Lebende (`privatize`), Quellenangaben als Fußnoten (nach 2.1)
- [x] Ausgabe: HTML-Vorschau mit Druck-CSS (Drucken nur in der Web-App);
      PDF mit echtem Text (jsPDF, lazy geladen); Desktop speichert über
      `write_binary_file`
- [x] Menü „Berichte…“ neben „Exportieren…“
- [x] Unit-Tests der Nummerierung und Implex-Erkennung; Smoke: PDF wird erzeugt

Umgesetzt: `packages/gedcom-core/src/reports.ts` (Berichtsdaten und neutrales
Dokument `ReportDoc`), `src/lib/report-pdf.ts` (Text-PDF; Zeichen außerhalb
Windows-1252 werden ersetzt, z. B. ∞ → oo), `ReportDialog.svelte` (Knopf
„Berichte…“). Nebenbei behoben: Verweise auf gemeinsame Notiz-Datensätze
(`1 NOTE @N1@`) erschienen als „@N1@“ statt als Text (`notesOf(node, model)`;
im Editor bleibt so eine Notiz vorerst als Verweis stehen). Tests:
`reports.test.ts`, `npm run smoke:reports`.

---

## Phase 3 — Datenmodell erweitern

### 3.1 Mehrere Elternfamilien, Adoption, Pflegekinder · L — ✅ erledigt

**Befund:** `parentsOf`/`siblingsOf` (`model.ts:103/135`) nutzen nur die erste
`FAMC`. **Vorbild:** `ChildRefType` in Gramps (leiblich, adoptiert,
Stiefkind, Pflegekind …).

- [x] Modell: `parentFamiliesOf(indi)` → `{ fam, pedi, primary }[]`
      (`PEDI`: birth, adopted, foster, sealing; Gramps-Tag `_PRIMARY`
      beachten)
- [x] `parentsOf` bleibt: liefert leibliche bzw. bevorzugte Eltern
- [x] Alle 15 Aufrufstellen von `parentsOf`/`familiesAsSpouse` prüfen und
      entscheiden, ob „leiblich“ oder „alle“ gemeint ist:
  - [x] Plausibilität & Lebend-Erkennung: nur leibliche Eltern
  - [x] Verwandtschaftsrechner: Blutsverwandtschaft nur leiblich;
        Adoptivverhältnis als eigene Bezeichnung („Adoptivvater“)
  - [x] Baum, Ahnentafel, Fächer: bevorzugte Eltern, Umschalter für weitere
  - [x] Detailpanel: alle Elternfamilien mit Art
- [x] Editor: „Eltern hinzufügen“ mit Art; Art einer bestehenden Verbindung
      ändern; bevorzugte Elternfamilie wählen
- [x] `linkChild` um `pedi` erweitern; Konsistenz in `checkIntegrity`
- [x] Neues Ereignis `ADOP` (mit `FAMC`/`ADOP`-Unterstruktur)
- [x] Tests mit `sonderfaelle.ged`

Umgesetzt: `GedcomModel.parentFamiliesOf`, `parentFamily(indi, kind, choose)`,
`parentsOf(indi, "preferred" | "birth")`, `pedigreeIn`, `childrenOfPerson(…, "birth")`
in `model.ts`; `linkChild(fam, child, pedi)` behält weitere FAMC, `unlinkChild` löst
den passenden FAMC; neu `setPedigree`, `setPreferredParentFamily`, `setAdoptionFamily`.
Aufrufstellen: Plausibilität (Elternalter, Heirat, Geburtsabstand), Lebend-Erkennung
und Ahnenliste nach Kekulé rechnen nur mit leiblichen Eltern; Blutsverwandtschaft nur
leiblich, danach neue Stufe „social“ („Adoptivvater“, „Pflegetochter“,
„Großmutter (durch Adoption)“); kürzester Weg über alle Familien; Baum, Ahnentafel
und Fächer zeigen die bevorzugte Familie (`_PRIMARY`, sonst leiblich) mit Umschalter
„⇄“ an der Karte bzw. „im Baum zeigen“ im Detailpanel (Auswahl gilt bis zum
Schließen der Datei, ändert die Daten nicht). Editor: Elternfamilien mit Art,
„bevorzugt“, „+ Weitere Eltern“ (Adoptiv-/Pflege-/leibliche Eltern); ADOP-Ereignis
mit Adoptivfamilie und „von beiden/Vater/Mutter“. `checkIntegrity` meldet mehrere
leibliche bzw. bevorzugte Elternfamilien, unbekannte PEDI-Werte und Adoptionen ohne
passende Familie (zwei davon reparierbar). Tests: `parent-families.test.ts`,
Browser `npm run smoke:datamodel`. Echte Datei: niemand mit mehreren Elternfamilien.

### 3.2 Mehrere Namen, Rufname, Spitzname · M — ✅ erledigt

**Vorbild:** Gramps-Namenstypen (Geburtsname, Ehename, auch bekannt als) und
Rufname (Export als `2 _RUFNAME`).

- [x] Modell: `namesOf(indi)` → alle `NAME` mit `TYPE` (birth, married, aka,
      immigrant, maiden), `NPFX`, `NSFX`, `SPFX` (von, van, de), `NICK`,
      `_RUFNAME`, `_MARNM`
- [x] Anzeige: Hauptname; Rufname optional unterstrichen/hervorgehoben
      (Einstellung)
- [x] Sortierung nach Nachname ohne Präfix („von Goethe“ unter G, einstellbar)
- [x] Suche (`SearchBox`) und Duplikatsuche über alle Namen
- [x] Editor: Namensliste mit Typ, hinzufügen/entfernen, Hauptname wählen,
      Felder für Rufname, Präfix, Titel, Spitzname
- [x] Tests (inkl. MyHeritage `_MARNM` bleibt unverändert)

Umgesetzt in `packages/gedcom-core/src/names.ts` (`namesOf`, `parseNameNode`,
`surnameSortKey`, `givenWithCallName`, `allNameTexts`) und `edit.ts`
(`setNameFields`, `addName`, `removeName`, `makePrimaryName`; neue Unterfelder in
fester Reihenfolge). `nameOf` zeigt jetzt Titel und Namenszusatz („Dr. Friedrich von
Brenner“). Die beiden Anzeige-Einstellungen (Rufname unterstreichen, „von“ beim
Sortieren übergehen) sind **persönlich** (`src/lib/prefs.svelte.ts`, im Browser
gespeichert) statt Baum-Einstellung, damit auch Leser sie ändern können; Schalter
über der Personenliste. Suche, Personenauswahl und Duplikatsuche nutzen alle Namen
inkl. `_MARNM`. Tests: `names.test.ts`.

### 3.3 Geschlecht „unbekannt“ · S — ✅ erledigt

- [x] `sexOf` → `"M" | "F" | "U" | undefined`; Editor-Auswahl erweitern
- [x] Farben/Symbole in Baum, Ahnentafel und Fächer für „unbekannt“
- [x] Verwandtschaftsbezeichnungen geschlechtsneutral („Elternteil“,
      „Geschwister“, „Kind“) wenn unbekannt
- [x] Plausibilitätsregeln (1.6) berücksichtigen `U`

Umgesetzt: `sexOf` → `Sex` (`M`/`F`/`U`), `SEX_LABELS_DE`; Editor und
Personenauswahl bieten „unbekannt“. Baum, Ahnentafel und Verwandtschaftsansicht
zeichnen `U` neutral mit gestricheltem Rand, das Detailpanel zeigt „?“. Der Fächer
färbt nach Vater-/Mutterseite und braucht keine eigene Farbe. `U` ist keine Lücke
„Geschlecht fehlt“, löst keine Partner-Geschlechtsregel aus und schließt bei der
Duplikatsuche weder männlich noch weiblich aus. Bezeichnungen waren bereits neutral
(„Elternteil“, „Geschwister“, „Kind“). Tests: `sex.test.ts`.

### 3.4 Weitere Ereignistypen und Rollen (Paten, Zeugen) · M — ✅ erledigt

**Vorbild:** 52 Ereignistypen und Ereignisrollen in Gramps
(`eventtype.py`, `eventroletype.py`); Export als `ASSO`/`RELA`.

- [x] `EVENT_LABELS_DE` ergänzen: `ADOP`, `CONF` (Konfirmation/Firmung),
      `FCOM` (Erstkommunion), `ORDN`, `GRAD`, `EDUC`, `NATU`, `CREM`,
      `PROB`, `WILL`, `ENGA`, `MARS`, `MARC`, `MARB`, `DIVF`, `ANUL`,
      `TITL`, `NATI`, `PROP`, `NCHI`, `NMR`, `SSN` (nur Anzeige)
- [x] Ereignisse mit Familienbezug (`MARR`, `ENGA`, `DIV` …) im
      Familien-Editor
- [x] Beziehungen zwischen Personen über `ASSO @I@` + `RELA` (z. B.
      „Taufpate“, „Trauzeuge“) — Modell, Anzeige in beiden Richtungen
      („ist Pate von …“), Editor mit Personenauswahl und Rollenliste
- [x] Verwandtschaftsrechner ignoriert `ASSO`; Zusammenführen (2.2) schreibt
      `ASSO` um
- [x] Tests

Umgesetzt: `EVENT_LABELS_DE` mit 47 Typen, dazu `FAMILY_EVENT_TAGS`,
`INDIVIDUAL_EVENT_TAGS`, `EVENTS_WITHOUT_DETAIL`. `MARL` heißt jetzt korrekt
„Heiratserlaubnis“, „Aufgebot“ ist `MARB`. Die Beschreibung von `EVEN` steht in
`TYPE`. Neue Komponente `EventEditor.svelte` für Personen- und Familienereignisse
(inkl. Zitate). `associations.ts`: `associationsOf` (auch ASSO an Ereignissen),
`associationsTo` (Gegenrichtung „Taufpate von …“), `addAssociation`,
`setAssociationRela`, `removeAssociation`; Rollenvorschläge als Auswahlliste,
freie Eingabe möglich. `deleteIndividual` entfernt ASSO-Verweise auf die gelöschte
Person (betrifft auch den Datenschutz-Modus „entfernen“). Tests:
`associations.test.ts`.

### 3.5 Julianischer Kalender und Doppeldatierung · M — ✅ erledigt

**Vorbild:** `gramps/gen/lib/date.py` (7 Kalender), `gcalendar.py`.
Voraussetzung: 1.1.

- [x] `parseGedcomDate`: Kalender-Präfixe `@#DGREGORIAN@`, `@#DJULIAN@`,
      `@#DHEBREW@`, `@#DFRENCH R@` erkennen
- [x] Umrechnung über Julianisches Tagesdatum (Gregorianisch ↔ Julianisch;
      Hebräisch/Französisch nur Anzeige im Original)
- [x] `dateRange`/`dateSortKey` rechnen julianische Daten in gregorianische um
- [x] Doppeldatierung `1700/01` (vor Jahresbeginn-Umstellung) parsen,
      anzeigen und vergleichen
- [x] Anzeige: „3. März 1690 (jul.)“, optional mit gregorianischer Entsprechung
- [x] Eingabe: Zusatz „jul.“ bzw. Kalenderauswahl im Editor
- [x] Tests mit bekannten Umrechnungen (z. B. Umstellung 1582 bzw. 1700 in
      protestantischen Gebieten)

Umgesetzt in `packages/gedcom-core/src/calendar.ts` (Julianische Tageszahl;
gregorianisch, julianisch, jüdisch, französischer Revolutionskalender — auch jüdisch
und französisch werden für Sortierung/Zeiträume umgerechnet, angezeigt im Original
mit römischen Jahren bzw. deutschen Monatsnamen) und `dates.ts` (`calendar` an
`SimpleDate`, `effectiveYear`, `gregorianStart/End`, `gregorianEquivalentDe`;
Kalender-Escape auch vor dem Qualifizierer). Prüfung nach dem jeweiligen Kalender
(29. Februar 1700 julianisch gültig); unbekannte Kalender gelten weiter als gültig.
Eingabe mit Zusatz „jul.“, „julianisch“ oder „a. St.“; die Vorschau zeigt die
gregorianische Entsprechung, das Detailpanel als Tooltip. Tests: `calendar.test.ts`
(u. a. 1582, 1700, 1918, Washingtons Geburtstag 1731/32).

### 3.6 Import anderer Zeichenkodierungen · M — ✅ erledigt

**Befund:** Nur UTF-8 wird angenommen. **Vorbild:** ANSEL-, ANSI- und
UTF-16-Leser in `gramps/plugins/lib/libgedcom.py`. ANSEL-Tabelle nach der
Spezifikation (ANSI/NISO Z39.47) selbst umsetzen, nicht aus Gramps kopieren.

- [x] Kodierung erkennen: BOM (UTF-8/UTF-16), `1 CHAR` im Kopf
      (`ANSEL`, `ANSI`, `IBMPC`, `ASCII`, `UTF-8`, `UNICODE`)
- [x] Dekodierer: Windows-1252 (`TextDecoder`), UTF-16 LE/BE, ANSEL mit
      kombinierenden Zeichen (→ Unicode NFC)
- [x] Beim Öffnen: Hinweisdialog „Datei liegt in ANSI vor und wird als
      UTF-8 gespeichert“; `CHAR` auf `UTF-8` setzen
- [x] Desktop: nach Umwandlung „Speichern unter…“ statt Überschreiben
      vorschlagen (Original bleibt erhalten)
- [x] Server-Upload: Umwandlung im Frontend vor dem Hochladen
- [x] Rust-Seite (`commands.rs`): Rohbytes liefern statt UTF-8 erzwingen
- [x] Tests mit `ansi.ged`/`ansel.ged` (Umlaute, ß)

Umgesetzt in `packages/gedcom-core/src/encoding.ts` (`decodeGedcomBytes`,
ANSEL-Tabelle selbst nach Z39.47 inkl. GEDCOM-Ergänzungen, Codepage 437 für IBMPC).
Gültiges UTF-8 wird immer als UTF-8 gelesen, auch wenn der Kopf etwas anderes
behauptet (häufiger Exportfehler). Desktop: Rust-Befehl `read_gedcom_raw` liefert die
Rohbytes, wenn `open_gedcom` „kein UTF-8“ meldet; das erste Speichern fragt „als neue
Datei speichern?“ und schlägt `<name>-utf8.ged` vor (Einstellungen ziehen mit um),
„Nein“ überschreibt mit `.bak`. Der Hinweis beim Öffnen steht im Importbericht
(Banner) statt in einem eigenen Dialog. Web: Umwandlung beim
Hochladen bzw. Drag&Drop. Tests: `encoding.test.ts`, `npm run smoke:encoding`,
ANSEL-Upload in `smoke:web`.

---

## Phase 4 — Erweiterungen (nach Bedarf)

### 4.1 Filter-Baukasten · L — ✅ erledigt

**Vorbild:** 84 kombinierbare Personenregeln (`gramps/gen/filters/rules/person`).

- [x] Regeln in `gedcom-core/filters.ts`: Name (auch phonetisch), Geschlecht,
      Lebensdaten in Zeitraum, Ort, Ereignis vorhanden/fehlt, Vorfahre/
      Nachkomme von X (n Generationen), verwandt mit X, ohne Quelle,
      Vertrauensstufe < n, lebend, geändert seit (siehe 4.4), Prüfbefund
      vorhanden
- [x] Verknüpfung UND/ODER/NICHT, Filter speichern in `TreeSettings`
- [x] Anwendung in Personenliste, Karte, Berichten und Export (Teilbaum als
      GEDCOM exportieren)

Umgesetzt in `packages/gedcom-core/src/filters.ts` (15 Regeln inkl. phonetischer
Namenssuche über alle Namen, Vorfahren/Nachkommen mit Generationsgrenze,
Blutsverwandte, Vertrauensstufe, Lebende, Prüfbefund, geändert seit; `applyFilter`
mit UND/ODER und NICHT je Regel; `subsetGedcom` für den Teilbaum-Export). Filter
liegen in `TreeSettings.filters` (Leser: zusätzlich lokal). Frontend:
`filters.svelte.ts`, `FilterDialog.svelte` (Trefferzahl live), `FilterSelect.svelte`
in Personenliste, Karte, Export (Teilbaum; Lebende werden aus dem ganzen Baum
bestimmt) und Berichten (neuer Bericht „Personenliste (Filter)“, alphabetisch).
Tests: `filters.test.ts`, Browser `npm run smoke:filters`.

### 4.2 Orte: Hierarchie und historische Namen · M — ✅ erledigt

- [x] `PLAC`-Werte als Hierarchie lesen (Komma-Teile, `HEAD/PLAC/FORM`)
- [x] Ortsliste als Baum (Land → Region → Kreis → Ort)
- [x] Historische Namensvarianten im Ortsverzeichnis (Breslau ↔ Wrocław,
      Königsberg ↔ Kaliningrad) für Bereinigung und Geokodierung
- [x] Gebietsreformen: Hinweis, wenn Kreis/Gemeinde im Ortsverzeichnis anders
      heißt

Umgesetzt in `packages/gedcom-core/src/place-names.ts` (`placeHierarchy` mit
Ebenen aus `HEAD/PLAC/FORM`, einteilige Angaben unter „Nur Ortsname“; eigene Tabelle
mit ca. 90 historischen Namen, mehrdeutige wie Grünberg/Königsberg nur mit passender
Region in der Angabe; `historicNamesIn`, `historicDuplicates`). Geokodierung probiert
den heutigen Namen mit (Liegnitz → Legnica) und liefert `note` bei historischem Namen
bzw. wenn ein größerer Bestandteil (Kreis, Gemeinde) nicht zum Ortsverzeichnis passt
(„… – Gebietsreform oder Tippfehler?“; Landschaften wie „Sauerland“, Straßen und
Ortsteile werden übergangen — in der echten Datei 3 Hinweise bei 264 Orten). „Orte
bereinigen“: Umschalter Liste/Hierarchie, Hinweis „heute Wrocław (Polen)“,
Vorschlag „historischer Name“ beim Vereinheitlichen. Tests: `place-names.test.ts`,
`smoke:features`.

### 4.3 Konflikte beim Speichern zusammenführen · M — ✅ erledigt

Voraussetzung: 1.4 (Basisversion verfügbar).

- [x] Bei 409: Basisversion, eigene und fremde Fassung nach Datensätzen
      (Xref) vergleichen (`diffRecords`)
- [x] Ändern beide verschiedene Datensätze → automatisch zusammenführen
- [x] Gleicher Datensatz geändert → Dialog mit Auswahl je Datensatz
- [x] Smoke: zwei Bearbeiter parallel

Umgesetzt in `packages/gedcom-core/src/merge3.ts` (`mergeThreeWay`: Ausgangsstand,
eigene und fremde Fassung nach Datensatz; Reihenfolge der fremden Fassung, eigene neue
Datensätze vor `TRLR`). `state.svelte.ts` merkt sich den Stand beim Laden/Speichern
und führt bei 409 zusammen; Konflikte entscheidet `ConflictDialog.svelte` je
Datensatz (Unterschiede ohne CHAN-Zeilen, „überall meine/fremde Fassung“), danach
Hinweis-Banner. Nach dem Zusammenführen wird der Undo-Verlauf geleert (sonst nähme
Rückgängig fremde Änderungen zurück). Tests: `merge3.test.ts`, Browser mit zwei
Bearbeitern `npm run smoke:conflict-web`.

### 4.4 Änderungsdatum pflegen (`CHAN`) · S — ✅ erledigt

- [x] Beim Bearbeiten `1 CHAN / 2 DATE / 3 TIME` am geänderten Datensatz
      setzen (GEDCOM-Standard; MyHeritage-`_UPD` unverändert lassen)
- [x] Einstellung zum Abschalten (für byte-genaue Vergleiche)
- [x] Liste „Zuletzt geändert“ und Filterregel „geändert seit“

Umgesetzt in `packages/gedcom-core/src/changes.ts` (`recordSnapshot`,
`stampChanges`, `changeDateOf` mit Rückfall auf MyHeritage `_UPD` inkl. Zeitzone,
`recentlyChanged`). Gestempelt wird in `app.commit` nur, was sich wirklich geändert
hat; abschaltbar über `TreeSettings.changeDates` (Reiter „Änderungen“ unter „Prüfen“
mit Zeitraum-Auswahl). Filterregel „geändert seit“ in 4.1. Tests: `changes.test.ts`,
`smoke:filters`.

### 4.5 Weitere Ideen — ✅ erledigt bis auf den macOS-/Windows-Build

- [x] Statistik-Ansicht (Lebenserwartung, häufigste Namen/Orte, Altersverteilung)
      — Vorbild: `statsgramplet.py`, `agestats.py`, `recordsreport.py`
- [x] „Heute vor … Jahren“ / Geburtstagsliste — Vorbild: `onthisday.py`,
      `birthdayreport.py`
- [x] Aufgaben/To-do-Notizen an Personen (`NOTE` mit Kennzeichnung) —
      Vorbild: `todogramplet.py`
- [x] Markierungen/Tags für Personen (z. B. „Forschung offen“) in
      `TreeSettings`
- [x] Statische Website exportieren (nur Verstorbene) — Vorbild: Narrated Web
      Site in `gramps/plugins/webreport/`
- [x] Import von Gramps XML (`.gramps`) für Umsteiger
- [ ] Desktop: macOS-/Windows-Build abschließen (offen aus `PLAN.md`,
      Desktop-Phase 5) — **nicht umgesetzt:** braucht macOS- bzw.
      Windows-Rechner (Signieren, Notarisierung, Installer testen); auf dem
      Linux-Entwicklungsrechner nicht bau- und prüfbar

Umgesetzt:
- **Statistik** (`statistics.ts`, Ansicht „Statistik“): Kennzahlen, Lebenserwartung
  je Geburtsjahrhundert (nur auf zwei Jahre genaue Daten), Sterbealter in
  Zehnjahresgruppen, häufigste Vor-/Nachnamen und Geburtsorte, Heiratsalter,
  Kinder je Familie, Rekorde. Reiter „Jahrestage“: heute bzw. nächste 7/30/365
  Tage, wahlweise nur Geburts- und Hochzeitstage Lebender; nur genaue Daten,
  julianische umgerechnet, 29. Februar am 28. gefeiert.
- **Aufgaben** (`tasks.ts`): GEDCOM-Notizen „Aufgabe: …“ / „Erledigt: …“ (in
  anderen Programmen lesbar), im Detailpanel abhakbar, Reiter „Aufgaben“ unter
  „Prüfen“; normale Notizen (`notesOf`, Editor-Notizfeld) blenden sie aus.
- **Markierungen** (`TreeSettings.tags`, `tags.svelte.ts`, `PersonTags.svelte`):
  farbige Markierungen im Detailpanel, Punkte in der Personenliste, Filterregel
  „Hat Markierung“.
- **Website** (`website.ts`, „Exportieren… → Als Website (HTML)…“): eine
  eigenständige HTML-Datei mit Namensindex, Suchfeld, Abschnitt je Person,
  verlinkten Eltern/Partnern/Kindern, optional Notizen und Quellen; Lebende immer
  entfernt; respektiert den gewählten Filter (Teilbaum).
- **Gramps-Import** (`xml.ts` eigener XML-Leser ohne DOM, `gramps.ts`): `.gramps`
  komprimiert oder unkomprimiert, beim Öffnen (Desktop) bzw. Hochladen (Web).
  Übernommen: Personen mit allen Namen (Titel, Zusatz, Rufname, Spitzname,
  Typ), Ereignisse mit Datum (auch Spannen, Text, julianisch), Ort samt
  Hierarchie und Koordinaten, Zitate mit Fundstelle und Vertrauensstufe,
  Familien mit Art der Elternschaft, Quellen, Archive, Notizen, Beziehungen
  (`personref` und Rollen wie Taufpate → `ASSO`). Nicht übernommen (im
  Importbericht genannt): Medienobjekte, Gramps-Tags. Gespeichert wird immer
  als neue `.ged`-Datei.
- Tests: `statistics.test.ts`, `tasks.test.ts`, `website.test.ts`,
  `gramps.test.ts` (mit `testdata/gramps-beispiel.gramps.xml`), Browser
  `npm run smoke:extras`.
---

## Gesamt-Checkliste (Kurzfassung)

**Phase 0 — Vorbereitung**
- [x] 0.1 Testdaten mit Sonderfällen
- [x] 0.2 Baum-Einstellungen (Server-Tabelle, Desktop-Begleitdatei)

**Phase 1 — Schnelle Verbesserungen**
- [x] 1.1 Datumseingabe reparieren
- [x] 1.2 Sortierung ungenauer Daten
- [x] 1.3 Datums-Assistent für bestehende Daten
- [x] 1.4 Versionsverlauf auf dem Server
- [x] 1.5 Integritätsprüfung, Schleifen, Importbericht
- [x] 1.6 Plausibilitätsprüfung erweitern, Grenzen einstellbar

**Phase 2 — Fachliche Kernfunktionen**
- [x] 2.1 Quellen und Zitate bearbeiten
- [x] 2.2 Duplikate finden und zusammenführen
- [x] 2.3 Datenschutz-Sicht für Leser
- [x] 2.4 Berichte: Ahnenliste (Kekulé), Nachkommenliste, Familienblatt

**Phase 3 — Datenmodell**
- [x] 3.1 Mehrere Elternfamilien, Adoption
- [x] 3.2 Mehrere Namen, Rufname
- [x] 3.3 Geschlecht „unbekannt“
- [x] 3.4 Weitere Ereignistypen, Paten und Zeugen
- [x] 3.5 Julianischer Kalender, Doppeldatierung
- [x] 3.6 Import ANSI/ANSEL/UTF-16

**Phase 4 — Erweiterungen**
- [x] 4.1 Filter-Baukasten
- [x] 4.2 Ortshierarchie, historische Namen
- [x] 4.3 Konflikte beim Speichern zusammenführen
- [x] 4.4 Änderungsdatum `CHAN`
- [x] 4.5 Weitere Ideen (offen: macOS-/Windows-Build, nur auf diesen Systemen machbar)
