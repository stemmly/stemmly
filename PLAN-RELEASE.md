# Umsetzungsplan: Stemmly 1.0 – Veröffentlichung als Open Source

Stand: 13.12.2026. Ziel: Aus der Stammbaum-App wird **Stemmly**, eine
zweisprachige (Deutsch/Englisch) Desktop-App für normale und ambitionierte
Familienforscher, veröffentlicht unter **Apache 2.0** auf GitHub, mit eigener
Homepage (DE/EN) und Unterstützen-Link.

Legende: ☐ offen · ◐ in Arbeit · ✅ erledigt — Aufwand: S (≤ 1 Tag),
M (2–4 Tage), L (1–2 Wochen).

---

## Getroffene Entscheidungen

| Thema | Entscheidung |
|---|---|
| **Produkt** | Die **Desktop-App (Tauri)** ist das Produkt: lokal, ohne Konto („Deine Daten bleiben bei dir“). |
| **Server** | Bleibt als **Self-Hosting-Angebot** (Docker) für Familien und Fortgeschrittene. Kein zentral betriebener Dienst. |
| **Name** | **Stemmly** (Kunstwort aus *stemma* = Stammbaum). Genorama und Stemma wurden wegen Markenkonflikten verworfen. |
| **Sprachen** | **Deutsch und Englisch** für App, Hilfe und Homepage. Deutsch bleibt Ausgangssprache. |
| **Lizenz** | Apache 2.0. Gramps-Konzepte (GPL) nur als Idee übernehmen, keinen Code. |
| **Austausch** | Zuerst **dateibasiert** (Änderungspaket per E-Mail o. Ä.), unabhängig von einem Server. |

## Leitlinien

- Alle bisherigen Leitlinien aus `PLAN-VERBESSERUNGEN.md` gelten weiter
  (GEDCOM als Quelle der Wahrheit, verlustfreier Round-Trip, Logik in
  `gedcom-core` mit Tests).
- **Keine echten Personendaten im Repository.** Tests, Demo und Screenshots
  nutzen ausschließlich die erfundene Musterfamilie.
- **Jeder neue sichtbare Text ist übersetzbar** (ab Phase 1 Pflicht).
- **Einfach zuerst:** Fortgeschrittenes wird schrittweise sichtbar, nicht
  über einen Experten-Schalter.
- **Definition of Done:** `npm test`, `npm run check`, betroffene Smokes grün,
  beide Sprachen vollständig, README/Plan aktualisiert.

## Übersicht

| Phase | Inhalt | Aufwand |
|---|---|---|
| 0 | Veröffentlichung vorbereiten: Musterfamilie, Bereinigung, Umbenennung, Lizenz, Repo | L |
| 1 | Zweisprachigkeit (i18n) | L |
| 2 | Professionelle, einfache Oberfläche | 2× L |
| 3 | Austausch in der Familie (Änderungspakete) | 2× L |
| 4 | Geschichten & Umzugshilfe (MyHeritage/Ancestry) | M + M |
| 5 | Releases: macOS/Windows, Signierung, Auto-Update | M |
| 6 | Homepage (DE/EN) mit Unterstützen-Link | M |
| — | **Release 1.0** | |
| 7 | Nach 1.0: GEDCOM 7/GEDZIP vollständig, Fotos, Austausch über Server | je M–L |

---

## Phase 0 — Veröffentlichung vorbereiten

### 0.1 Musterfamilie als Testdaten und Demo · M — ✅ erledigt

Eine **erfundene**, deterministisch erzeugte Familie
(`scripts/build-sample-family.ts` → `testdata/musterfamilie.ged`), die die
echte Datei in allen Tests ersetzt und zugleich Beispiel-Familie für
Einstieg, Online-Demo und Screenshots ist.

- ca. 200 Personen über 7 Generationen (ca. 1750–heute), deutscher Stamm und
  ein **nach Pennsylvania ausgewanderter Zweig** (englische Namen und Orte,
  für die englische Demo)
- MyHeritage-Eigenheiten: BOM, CRLF mit eingestreuten LF/CR, `_UID`, `_UPD`,
  `RIN`, `_MARNM`, `_PRIM`, Hersteller-Kopf
- Lebende und verstorbene Personen, Cousins verschiedener Grade,
  Halbgeschwister, angeheiratete Verwandte
- Quellen, Archive, Zitate mit Fundstelle; Orte mit Koordinaten
- gezielte Prüffälle: genau 3 ungültige Datumswerte, ein Duplikat-Paar,
  Plausibilitätsfehler, Linienenden
- lizenzfreie, selbst erzeugte Platzhalter-Fotos
- [x] Generator + Datei: 264 Personen (79 lebend), 81 Familien, 29 Quellen,
  10 Archive, 16 Fotos, Geburtsjahre 1779–2024; Proband Jonas Wegener
  (`@I500001@`)
- [x] Round-Trip byte-identisch, keine Integritätsfehler; Prüfungen finden
  genau die eingebauten Fälle (3 ungültige Daten, Taufe vor Geburt, Kind nach
  Tod der Mutter, Altersunterschied, Nachzügler mit 47, ein Duplikat,
  Ahnenschwund ab Nr. 26/27, Adoption, Halbgeschwister)
- [ ] Platzhalter-Fotos (Silhouetten) für Demo/Screenshots durch schönere,
  lizenzfreie Illustrationen ersetzen (vor den Screenshots für die Homepage, Phase 6)

### 0.2 Tests auf die Musterfamilie umstellen · M — ✅ erledigt

- [x] 10 Unit-Tests mit `REAL_FILE` → Musterfamilie mit festen Erwartungen
  (312 grün; mit `STEMMLY_REAL_GED` 317 grün)
- [x] Desktop-Smokes (`features`, `dates`, `filters`, `reports`,
  `desktop-ui`) → Musterfamilie, alle grün; Medien werden aus `testdata/`
  ausgeliefert (`serveMedia` in `scripts/lib/fake-tauri.mjs`)
- [x] Web-Smokes (`smoke:web`, `privacy-web`, `conflict-web`) gegen Server +
  Postgres: grün
- [x] veraltete Skripte `scripts/smoke.mjs`, `smoke-edit.mjs`,
  `smoke-media.mjs` gelöscht (feste private Pfade, liefen nicht mehr)
- [x] eigene Datei weiterhin optional prüfbar über Umgebungsvariable
  `STEMMLY_REAL_GED` (nur lokal, nie im Repo)
- [x] `testdata/` darf ins Repo; `.gitignore` ignoriert weiterhin `*.ged`
- [x] echte Namen aus `PLAN-VERBESSERUNGEN.md`, README und
  `scripts/rescue-media.ts` entfernt (Skript außerdem repariert)

### 0.3 Umbenennung in Stemmly · S — ◐ fast erledigt

- [x] Paketnamen `@stammbaum/*` → `@stemmly/*`, Wurzelpaket `stemmly`
- [x] Tauri: `productName` „Stemmly“, `identifier` `app.stemmly.Stemmly`
  (in Phase 5 von `app.stemmly.desktop` umgestellt, weil Flathub Kennungen
  auf `.desktop` ablehnt; nach dem ersten Release nicht mehr ändern), Crate
  `stemmly-desktop`; Test prüft, dass
  Code und Konfiguration dieselbe Kennung nutzen
- [x] App-Daten der alten Kennung (`local.stammbaum.desktop`: „Zuletzt
  geöffnet“, Einstellungen) werden beim ersten Start kopiert, der alte Ordner
  bleibt (Linux, Windows, macOS)
- [x] Fenstertitel, `<title>`, Dialogtitel, PDF-Metadaten, Fußzeile
- [x] localStorage-Schlüssel `stemmly.*` (alte `stammbaum.*` werden beim
  ersten Zugriff übernommen) und Begleitdatei `.ged.stemmly.json` (alte
  `.ged.stammbaum.json` wird weiter gelesen, nie überschrieben)
- [x] Docker/DB-Namen: Compose-Projekte `stemmly` (Produktion) und
  `stemmly-dev` (Entwicklung, Container `stemmly-db`, eigenes Volume); alter
  Container `stammbaum-db` samt Daten unangetastet; Hinweis für bestehende
  Installationen in `apps/server/README.md`
- [x] App-Icon und Favicon für Stemmly (Bildmarke `public/favicon.svg`,
  `npm run icons:build`)

### 0.4 Lizenz · S — ✅ erledigt

- [x] `LICENSE` (Apache 2.0, Originaltext von apache.org), `NOTICE`
  (GeoNames CC BY 4.0, Natural Earth, Hinweis auf erfundene Musterfamilie)
- [x] `license`-Felder in allen `package.json` und `Cargo.toml`
- [x] Lizenzprüfung: `npm run licenses` erzeugt `THIRD-PARTY-LICENSES.md`
  (157 npm-, 444 Cargo-Pakete, alle mit Apache-2.0 verträglich; 5 Crates
  MPL-2.0 unverändert genutzt); `--check` läuft in der CI
- [x] Rechteinhaber in `NOTICE`: Nico Hilgert

### 0.5 Repository · M — ✅ erledigt

- [x] README Deutsch + `README.en.md` (Projektseite für Anwender), Details
  nach `docs/funktionen.md` und `docs/entwicklung.md` ausgelagert
- [x] `CONTRIBUTING.md`, `SECURITY.md` (zweisprachig), Issue-/PR-Vorlagen
  (zweisprachig, mit Hinweis „keine echten Personendaten“)
- [x] `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1, Deutsch + Englisch,
  Originaltexte) mit Kontakt `conduct@stemmly.app` — **Adresse muss vor der
  Veröffentlichung eingerichtet sein**
- [x] CI (`.github/workflows/ci.yml`): Typprüfung, Unit-Tests, Rust-Tests,
  Lizenzprüfung, Musterfamilie aktuell, gitleaks
- [x] `.gitattributes`: GEDCOM-Testdateien byte-genau (keine
  Zeilenende-Umwandlung unter Windows)
- [x] Secret-Scan (gitleaks: keine Funde) und Namenssuche
  (`npm run check:private`: keine vollständigen Namen) über alle
  veröffentlichbaren Dateien
- [x] Frische Historie: Das lokale Repository (7 Commits, `master`) enthält in
  alten Testdateien echte Namen → Veröffentlichung von einem neuen Branch
  `main` ohne Vorgeschichte; `master` bleibt lokal (vorgemerkter Zwischenstand
  zusätzlich gesichert als `backup/master-index`). Commits mit Name
  „Nico Hilgert“ und GitHub-noreply-Adresse
- [x] Veröffentlichung auf GitHub (öffentlich seit 14.12.2026; vorher jeden
  Commit gegen die Namen der echten GED-Datei und mit gitleaks geprüft)

**Manuell (Nico):** ✅ stemmly.app registriert (stemmly.de bewusst nicht),
✅ GitHub-Organisation `stemmly` angelegt, ✅ noreply-Adresse für Commits.
✅ `conduct@stemmly.app` und `info@stemmly.app` als Weiterleitung angelegt
(DNS-Zone am 14.12.2026 auf die Webhosting-Vorlage umgestellt: MX, SPF,
DKIM; Zustellung am 14.12.2026 geprüft). Offen: TMview-Suche `stemm*` (Klassen 9/42).

---

### Beim Umstellen gefundene Schwächen — ✅ behoben (mit Phase 2)

- ✅ Orte bereinigen: „Lich“ und „Lich, Hessen“ werden als verkürzte Form von
  „Lich, Gießen, Hessen, Deutschland“ vorgeschlagen (`completeForms`)
- ✅ Ortshierarchie: „Lich, Hessen“ steht beim vollständigen Ort; „Hessen“
  ist kein eigenes Land mehr
- ✅ Ortsverzeichnis findet „New York, New York, USA“ (GeoNames:
  „New York City“)
- Playwright 1.60 erwartet einen anderen Chromium-Build als installiert →
  `npx playwright install` bzw. `CHROMIUM_PATH`

## Phase 1 — Zweisprachigkeit (i18n)

**Entscheidung:** eigene, typisierte Kataloge statt Paraglide — funktionieren
ohne Build-Schritt in Oberfläche, Kernmodul, Server und Tests; der englische
Katalog hat den Typ des deutschen, fehlende Texte sind Typfehler (damit ist
„keine fehlenden Übersetzungen“ Teil von `npm run check`).

- ✅ Kernmodul: `setLocale`/`getLocale` (`i18n.ts`), Tabellen `*_DE`/`*_EN`
  mit Zugriff über `eventLabels()`, `sexLabels()`, `pedigreeLabels()`,
  `parentsHeadings()`
- ✅ Datumsausgabe zweisprachig (`formatDate`, „about 1880“, „3 March 1690
  (Julian)“); `formatDateDe` bleibt für ausdrücklich Deutsches
- ✅ **Verwandtschaft auf Englisch** (*great-grandfather*, *4th great-uncle*,
  *first cousin once removed*, *half-sister*, *brother-in-law*,
  *adoptive father*, *(by adoption)*) mit Tests
- ✅ Oberfläche: Kataloge `src/lib/i18n/de.ts`/`en.ts`, Zustand
  `i18n.svelte.ts` (Systemsprache, gespeicherte Wahl, `<html lang>`),
  Umschalter in der Kopfzeile; Umschalten baut die Ansichten neu auf, offene
  Datei und ungespeicherte Änderungen bleiben
- ✅ Umgestellt: Kopfzeile, Banner, Startbildschirm; Smoke `smoke:i18n`
- ✅ Alle Komponenten und Bibliotheksdateien umgestellt (ca. 590 Texte).
  Kataloge je Bereich unter `src/lib/i18n/de/` und `en/` (`editing`,
  `viewing`, `research`, `dialogs`), zusammengeführt in `de.ts`/`en.ts`
- ✅ Kernmodul-Texte zweisprachig: Prüfhinweise (`plausibility`, `integrity`,
  `research`), Filter, Berichte, Quellen, Namen, Duplikatgründe,
  Änderungsübersicht, Gramps-Rollen, Orte/Geokodierung, Datenschutz-Platzhalter
  („Lebende Person“/„Living person“). Zugriff über Getter (`gapLabels()`,
  `integrityLabels()`, `limitLabels()`, `ruleLabel()`, `filterRuleLabels()`,
  `qualityLabels()`, `nameTypeLabels()`, `associationRoles()`)
- ✅ **Datumseingabe auf Englisch**: „3 March 1690“, „March 3, 1690“,
  „about 1880“, „between 1900 and 1910“, „3 March 1690 O.S.“. Beide Sprachen
  werden immer verstanden; Vorschau und Fehlermeldungen folgen der Sprache.
  Reine Zahlendaten mit Schrägstrich („3/4/1890“) werden nur angenommen, wenn
  sie eindeutig sind (Tag > 12) — sonst Hinweis, den Monat auszuschreiben
  (Tag/Monat vs. Monat/Tag lässt sich nicht erraten)
- ✅ Phonetik: **Soundex** zusätzlich zur Kölner Phonetik (Filter „ähnlich
  klingend“ und Vorauswahl der Duplikatsuche; findet Weber/Weaver)
- ✅ PDF-Berichte und Website-Export in beiden Sprachen (englisch mit
  „b./bap./d./bur./m.“ statt „* ~ † ∞“)
- ✅ Feste `"de-DE"`-Formate durch `i18n.intl` ersetzt
- ✅ Native Dialoge der Desktop-App („Ja“/„Nein“, Dateidialoge) und
  Fehlermeldungen des Rust-Teils (Code + Übersetzung im Katalog `cmdErrors`)
- ✅ Aufgaben-Notizen: gelesen werden „Aufgabe:“/„Erledigt:“ und
  „Task:“/„Done:“, geschrieben wird in der aktuellen Sprache
- ✅ Prüfung `smoke:english`: geht englisch alle Ansichten, Reiter, Dialoge
  und Berichte durch und meldet übrig gebliebenen deutschen Programmtext
- ☐ Daitch-Mokotoff-Phonetik (osteuropäische/jüdische Namen) — zurückgestellt
- ☐ Server (Selbst-Hosting): Fehlermeldungen und die gespeicherte
  Änderungsübersicht der Versionen sind noch deutsch
- ☐ Englische Texte von einer Muttersprachlerin/einem Muttersprachler
  gegenlesen lassen (vor 1.0)

## Phase 2 — Professionelle, einfache Oberfläche

Beschreibung des Ergebnisses und Regeln für neue Ansichten:
[`docs/design-system.md`](docs/design-system.md).

- ✅ **UI-Audit** mit Bildern aller Ansichten: `npm run ui:screenshots -- <name>`
  (hell/dunkel, Deutsch/Englisch, beliebige Fenstergröße; Ordner `ui-audit/`
  bleibt lokal). Hauptbefunde vorher: 14 gleich aussehende Knöpfe in zwei
  Zeilen, leerer Startbildschirm, zehn Dialoge mit je eigenem Aufbau, feste
  Farbwerte, Sonderzeichen als Symbole
- ✅ **Design-System**: Tokens für Farben, Schrift, Abstände, Radien und
  Schatten in `src/app.css`; **Dunkelmodus** (wie das System, hell, dunkel);
  Symbole aus Lucide; gemeinsame Bausteine `Dialog`, `Menu`, `EmptyState`;
  alle Dialoge und Ansichten umgestellt (keine festen Farben mehr in den
  Komponenten). Ausgaben (SVG, PDF, Druck) bleiben hell
- ✅ **Bildmarke und App-Icon** (`public/favicon.svg`, `npm run icons:build`)
- ✅ **Startbildschirm**: Neuen Stammbaum beginnen · Datei öffnen ·
  Beispiel-Familie ansehen, darunter „Zuletzt geöffnet“. Die Beispiel-Familie
  liegt der Desktop-App bei und wird beim ersten Öffnen im Datenordner der
  App angelegt (eigene Versuche darin bleiben erhalten)
- ✅ **Neuer Stammbaum** mit Assistent „Fang bei dir an“ (du, Eltern,
  Großeltern, Speicherort); Kernfunktion `createStarterTree` mit Tests; in
  der Web-Variante legt derselbe Assistent einen Baum auf dem Server an
- ✅ **Navigation**: Seitenleiste mit Stammbaum · Personen · Karte und den
  Werkzeugen Prüfen, Quellen, Verwandtschaft, Statistik, Berichte;
  Ahnentafel und Fächer als Darstellungen des Stammbaums; einklappbar, in
  schmalen Fenstern von selbst. „Familie“ kommt mit Phase 3 dazu. Duplikate
  bleiben ein Reiter von „Prüfen“
- ✅ **Schrittweise Offenlegung**: Editor (Namenszusätze, Art der
  Elternschaft, Paten/Zeugen eingeklappt, bei vorhandenen Daten offen),
  Export („Weitere Optionen“), Änderungen, Detailpanel (seltene Aktionen im
  Menü), Diagramme („Drucken & Export“)
- ✅ **Befehlspalette** (Strg+K): Personen und Befehle in einem Feld; ersetzt
  das frühere Suchfeld
- ✅ **Leere Zustände** mit Hinweis auf den nächsten Schritt in allen Listen
  und Ansichten
- ✅ **Barrierefreiheit**: Tastaturbedienung aller Ansichten, Fokusführung in
  Dialogen, Kontrast WCAG AA für beide Darstellungen (Test
  `design-tokens.test.ts`), Schriftgröße in vier Stufen; Prüfungen
  `npm run smoke:shell` und `npm run smoke:a11y`
- ✅ **„Über Stemmly“** mit Version, Lizenz, Datenschutzhinweis und
  zurückhaltendem Unterstützen-Knopf (öffnet `https://stemmly.app/support` —
  **diese Seite muss die Homepage in Phase 6 bereitstellen**)
- ✅ Reiter „Integrität“ heißt jetzt „Datenfehler“ (verständlicher)

Offen für später:

- ☐ Mit zwei, drei Personen aus der Zielgruppe ausprobieren (Startbildschirm,
  Assistent, erste Person bearbeiten) und Stolperstellen nacharbeiten
- ☐ In der echten Desktop-App unter Windows und macOS ansehen (bisher im
  Browser mit nachgebildeter Desktop-Schicht und unter Linux geprüft):
  Beispiel-Familie aus den Ressourcen, Verweise im Browser öffnen, Icon
- ✅ Ahnentafel und Fächer zoomen und verschieben wie der Stammbaum
  (gemeinsame Hilfe `chart-zoom.svelte.ts`, „Zentrieren“ in allen drei)
- ✅ Karte: bei schmaler Karte kurze Bezeichnungen der Ereignisarten (eine
  Zeile), Hinweis oben links überdeckt „Hauptgebiet | Alle Orte“ nicht mehr
- ✅ Karte: Städte ab 20 000 Einwohnern als graue Orientierung
  (`public/geo/towns.json` aus dem Ortsverzeichnis, `npm run geo:towns`);
  Ausschnitt mindestens etwa 80 × 80 km — vorher zeigte das Hauptgebiet
  der Beispiel-Familie nur eine leere Landfläche (15.12.2026)
- ☐ Screenreader-Durchgang (NVDA/VoiceOver) mit einem Menschen

## Phase 3 — Austausch in der Familie

Ablauf, Paketformat und Sicherheitsprüfungen: [`docs/austausch.md`](docs/austausch.md).

- ✅ **Stabile Kennungen:** `_UID` für alle Datensätze (vorhandene bleiben);
  vergeben beim ersten Senden als rückgängig machbare Änderung
- ✅ **Zuordnung** beim Öffnen eines Pakets: über die Kennung, sonst über
  Namen und Lebensdaten (Duplikat-Logik); unsichere Fälle als Frage „Ist das
  dieselbe Person?“; bereits zugeordnete Eltern, Partner und Kinder
  bestätigen eine Zuordnung. Eine bestätigte Zuordnung steht als weitere
  `_UID` im eigenen Datensatz (wirkt in beide Richtungen), „nicht dieselbe
  Person“ in der Begleitdatei
- ✅ **Änderungspaket** `.stemmly` (ZIP, angelehnt an GEDZIP):
  `manifest.json` (Absender, Datum, Nachricht, Medien mit SHA-256),
  `tree.ged` (gültiges GEDCOM 5.5.1), `media/…`
- ✅ **Erstellen** („Funde senden“): seit dem letzten Austausch mit …, eine
  Person mit Vor-/Nachfahren, gespeicherter Filter oder alles; lebende
  Personen als Platzhalter, weglassen oder vollständig; Fotos, Notizen,
  Quellen abwählbar; Nachricht
- ✅ **Übernehmen:** Vorschau je Angabe (neue Personen, Ergänzungen,
  Abweichungen nebeneinander), einzeln annehmen/ablehnen, bei Abweichungen
  „meine / ihre / beide“; ein rückgängig machbarer Schritt; es kommt nur an,
  was in der Vorschau steht; ein zweites Öffnen desselben Pakets schlägt
  nichts mehr vor
- ✅ **Herkunft:** übernommene Angaben erhalten die Quelle
  „Mitteilung von …“ mit dem Datum des Pakets (abschaltbar)
- ✅ **Versand:** „Paket speichern“ und „Per E-Mail senden“ (speichert,
  öffnet eine vorbereitete Nachricht und zeigt die Datei im Dateimanager —
  anhängen muss man sie selbst, ein Mailprogramm nimmt von außen keinen
  Anhang an)
- ✅ **Sicherheit:** Größen- und Anzahlgrenzen vor dem Entpacken, nur
  `media/<name>` ohne Unterordner, nur Bilder (Endung und Dateianfang),
  Prüfsummen, keine Fotos von Internetadressen, vorsichtiges Lesen des Manifests, `validate()` nach dem
  Übernehmen; Rust speichert Paketbilder nur bereinigt nach `medien/`
- ✅ Bereich **„Familie“** in der Seitenleiste mit „Bisheriger Austausch“;
  Pakete öffnen per Doppelklick (Dateityp `.stemmly`), Ziehen ins Fenster
  oder Knopf; ohne offenen Stammbaum wartet das Paket
- ✅ Tests: 27 Kern-Tests (`exchange.test.ts`), 3 Rust-Tests,
  `npm run smoke:exchange` (Ablauf über die Oberfläche, 54 Prüfungen),
  `npm run smoke:exchange-web` (Web-Variante)

Offen für später:

- ✅ Paket ohne eigenen Stammbaum: „Mit diesem Paket anfangen“ auf dem
  Startbildschirm legt einen leeren Stammbaum an und zeigt die Durchsicht
- ☐ In der echten Desktop-App prüfen: Dateizuordnung `.stemmly`, „Im
  Dateimanager zeigen“, Mailprogramm (Windows, macOS, Linux)
- ☐ Nicht übertragen werden bisher: Paten/Zeugen (`ASSO`), Notizen und
  Fotos an Ereignissen, die es auf beiden Seiten schon gibt, Löschungen
  (bewusst: Fehlendes ist kein Löschvorschlag)
- ☐ Fotos werden über den Dateinamen als „schon vorhanden“ erkannt, nicht
  über den Inhalt
- ☐ Mit zwei echten Familien ausprobieren (Verständlichkeit der Vorschau,
  Zuordnungsfragen bei häufigen Namen)

## Phase 4 — Geschichten und Umzugshilfe

- ✅ **Geschichten:** Erinnerungen und Erzählungen zu einer Person oder
  Familie, mit einfacher Formatierung (fett, kursiv, Zwischenüberschriften,
  Aufzählungen, Zitate) und Fotos
  - gespeichert als gewöhnliche GEDCOM-Notiz mit der ersten Zeile
    „Geschichte: Titel“ (englisch „Story: …“) — in anderen Programmen als
    Notiz lesbar; kleine Markdown-Auswahl, nie HTML (`stories.ts`)
  - Bereich „Geschichten“ in der Seitenleiste (Liste, Suche, Lesen),
    Abschnitt im Personen-Panel, Schreiben mit Werkzeugleiste und Vorschau,
    Fotos der Person einfügen oder neue hinzufügen
  - in Ahnenliste, Nachkommenliste, Familienblatt (PDF) und im
    Website-Export; im Austausch in der Familie samt Fotos
- ✅ **Umzugshilfe** (Startbildschirm): MyHeritage, Ancestry, Gramps, anderes
  Programm — Anleitung zum Herunterladen, Umzugsbericht (Personen, Herkunft,
  Zeichenkodierung, unlesbare Datumsangaben, Fotos, lebende Personen), eigene
  Datei am gewählten Ort, Fotos aus dem Internet sichern, nächste Schritte.
  Die heruntergeladene Datei bleibt unverändert
  - Anleitung MyHeritage gegen die offizielle Hilfeseite geprüft
    (Dezember 2026); Ancestry aus Suchergebnissen, die offizielle Seite ließ
    sich nicht automatisch abrufen — **vor 1.0 von Hand gegenlesen**
  - nachgebildete Ancestry-Datei `testdata/ancestry-beispiel.ged` (erfunden)
- ✅ Sicherheit nachgezogen: Fotos von Internetadressen werden aus fremden
  Paketen nicht übernommen und in Geschichten nicht geladen
- ✅ Tests: `stories.test.ts` (13), `migration.test.ts` (12),
  `npm run smoke:stories` (56 Prüfungen), `npm run smoke:move` (94)

Offen für später:

- ☐ Ancestry-Anleitung an der echten Seite prüfen (deutsche und englische
  Menünamen); Gramps-Menünamen gegenlesen
- ✅ Eigene Ereignisse anderer Programme (`_MILT` u. a.) erscheinen in der
  Personenansicht (nur zur Anzeige; `_MILT` als „Militärdienst“, andere mit
  ihrem Kennzeichen — eine verlässliche Liste der Ancestry-Kennzeichen gibt
  es nicht)
- ✅ Fett und kursiv zugleich (`***so***`, auch über die Werkzeugleiste)
- ☐ Geschichten als eigenes Heft (PDF) ausgeben
- ☐ Umzug mit echten Exporten ausprobieren (MyHeritage: Ablauf der
  Foto-Links, große Bäume; Ancestry: Medienangaben seit 2022)
- ☐ Reiter „Orte bereinigen“ als Zustand (`app.geoTab`) statt Klick über
  das Markup

## Phase 5 — Releases für normale Anwender — ◐ vorbereitet, erstes Release offen

Stand 13.12.2026. Alles, was sich ohne öffentliches Repository und ohne
Entwicklerkonten erledigen lässt, ist umgesetzt. Ablauf und Hintergründe:
[`docs/release.md`](docs/release.md).

- ✅ **Eine Versionsnummer** (SemVer) für das ganze Projekt:
  `npm run release -- set <version>` setzt sie in neun Dateien und schließt
  den CHANGELOG ab; `npm run release -- check` läuft in der CI
- ✅ **CHANGELOG** auf Deutsch und Englisch (`CHANGELOG.md`,
  `CHANGELOG.en.md`), daraus entsteht der Text des GitHub-Releases
- ✅ **Release-Workflow** (`release.yml`, ersetzt `desktop.yml`): Tag `v1.2.3`
  → prüfen, auf Linux/macOS/Windows bauen, Update-Pakete signieren,
  `latest.json` und `SHA256SUMS` schreiben, Release-**Entwurf** anlegen
  (veröffentlicht wird von Hand). Von Hand gestartet: Probe-Build ohne Release
- ✅ **Auto-Update** (`tauri-plugin-updater`, GitHub Releases): Hinweis-Karte,
  Laden mit Fortschritt, Neustart erst nach dem Speichern; Suche beim Start
  abschaltbar, „Nach Updates suchen“ in „Über Stemmly“. Windows-Installer,
  macOS-App und AppImage aktualisieren sich selbst, `.deb`/`.rpm` zeigen den
  Hinweis, Flatpak/Snap fragen nicht (`update.rs`)
- ✅ **Update-Signatur:** eigener Schlüssel; die Release-Pipeline prüft jede
  Signatur gegen den Schlüssel in der App, bevor sie die Update-Liste schreibt
- ✅ **Pakete:** Windows nur noch NSIS-Installer (ohne Administratorrechte,
  Deutsch/Englisch), macOS universal ab 13.3, Linux AppImage/deb/rpm mit
  Dateityp `.stemmly`; Paket-Beschreibungen auf Englisch
- ✅ **App-Kennung** `app.stemmly.Stemmly` (vorher `app.stemmly.desktop`, das
  lehnt Flathub ab); Daten der alten Kennungen werden übernommen
- ✅ Lokal geprüft: Linux-Pakete gebaut (mit und ohne Signierschlüssel),
  Signatur des echten AppImage passt zum Schlüssel, AppImage startet

**Offen — braucht dich bzw. das öffentliche Repository:**

- ✅ Secret `TAURI_SIGNING_PRIVATE_KEY` bei GitHub hinterlegt (13.12.2026)
- ✅ Probe-Build im Workflow (13.12.2026): Linux, macOS (universal, ad hoc
  signiert) und Windows bauen; Update-Liste mit allen acht Einträgen, drei
  Signaturen passen zum Schlüssel der App, Prüfsummen stimmen
- ✅ Den Schlüssel (`~/.tauri/stemmly-updater.key`) an einem zweiten Ort gesichert (14.12.2026)
- ✅ Die macOS- und Windows-Pakete auf echten Geräten ausprobiert
  (`1.0.0-beta.2`, 16.12.2026)
- ☐ Ein echtes Update von Version zu Version durchspielen (bisher nur mit
  nachgebildeter Schnittstelle getestet); geht erst, wenn `releases/latest`
  öffentlich erreichbar ist
- ☐ macOS: Apple Developer Program (99 USD/Jahr) → Zertifikat und Secrets;
  bis dahin nur ad hoc signiert (Warnung beim ersten Öffnen)
- ☐ Windows: SignPath Foundation beantragen (setzt öffentliches Repository,
  ein veröffentlichtes Release und eine „Code signing policy“ auf der
  Homepage voraus); bis dahin SmartScreen-Warnung. Voraussetzungen erfüllt (14.12.2026); Antrag geplant um den 21.12.2026
- ⏸ Flathub: zurückgestellt (17.12.2026, Gründe unten). Vorbereitet – Manifest mit Bau aus dem
  Quelltext, Desktop-Datei, Skripte für Quellenlisten und Probebau in
  `packaging/flatpak/` (Anleitung dort), Metainfo mit Bildschirmfotos,
  Markenfarben und Versionen (validiert), KI-Brücke findet den
  Flatpak-Datenordner. ✅ Probebau (17.12.2026, GNOME 51, Rust/Node 26.08):
  baut aus dem Quelltext ohne Netz, startet; braucht beim Bau rund 12 GB
  freien Platz (erster Versuch scheiterte an voller Platte).
  ✅ Manifest auf `v1.0.0`, Bau direkt aus dem Git-Tag geprüft (17.12.2026).
  **Nicht eingereicht:** Flathub nimmt sehr junge Projekte in der Regel nicht
  auf und lässt keine Manifeste zu, die mit KI-Unterstützung entstanden sind
  (dieses ist es); KI-Anteile am Programm müssen offengelegt werden und
  können zur Ablehnung führen. Neu bewerten frühestens im Sommer 2027, dann
  mit von Hand geschriebenem Manifest und Pull Request
  (`packaging/flatpak/README.md`). Optional: winget, Homebrew
- ✅ Vorabversion `1.0.0-beta.1` veröffentlicht (14.12.2026, Pre-release):
  alle Paketformate gebaut und von Nico getestet; `.deb` trug zunächst
  `1.0.0-beta.1` und hätte als neuer als `1.0.0` gegolten → `collect` setzt
  `1.0.0~beta.1`
- ✅ Herkunftsnachweis der Pakete (GitHub Artifact Attestations): bei
  `1.0.0-beta.1` mit `gh attestation verify` geprüft (14.12.2026)
- ✅ Vorabversion `1.0.0-beta.2` veröffentlicht (16.12.2026, Pre-release):
  Suchlinks, GEDCOM 7/GEDZIP, Zeitleiste, Fotos markieren, Familienchronik.
  macOS-Job musste einmal neu gestartet werden (GitHub hatte keinen freien
  macOS-Rechner, „not acquired by Runner“ – bei Bedarf `gh run rerun <id> --failed`).
  Pakete von Nico auf echten Geräten getestet. Entscheidung: 1.0.0 folgt ohne
  Code-Signatur, SignPath wird nachgerüstet
- ✅ Vorabversion `1.0.0-beta.3` veröffentlicht (17.12.2026, Pre-release):
  Porträts/Fotos in der Desktop-App (Befehl `read_media` statt `fetch` auf
  `gedmedia:`), KI-Unterstützung 6A/6B/6C. Alle drei Systeme im ersten Anlauf
  gebaut. Gerätetest durch Nico; danach KI für alle Anbieter und
  Experten-Einstellungen ergänzt
- ✅ Version `1.0.0` veröffentlicht (17.12.2026): erste fertige Version, ohne Code-Signatur
  für macOS und Windows (SignPath folgt). Release-Notizen mit Einleitung,
  Metainfo-Eintrag (stable), `FUNDING.yml`

## Phase 6 — Homepage (stemmly.app) — ✅ online seit 14.12.2026

Stand 14.12.2026. Die Seite ist online (netcup-Webhosting, Upload per
Workflow). Aufbau und Veröffentlichung: [`docs/homepage.md`](docs/homepage.md).

- ✅ **Statische Seite** mit Astro in `apps/website`, Deutsch (`/`) und
  Englisch (`/en/`), hell und dunkel nach System; kein Tracking, keine
  Cookies, nichts von fremden Servern (per Test abgesichert)
- ✅ **Seiten:** Start, Funktionen (mit „was noch nicht geht“), Download,
  Hilfe mit acht Anleitungen je Sprache, Projekt, Unterstützen, Impressum,
  Datenschutzerklärung, Fehlerseite
- ✅ **Download** mit Erkennung des Betriebssystems (ohne JavaScript: alle
  Pakete); die neueste Version wird beim Bauen von GitHub geholt, ohne
  Release steht dort „in Vorbereitung“
- ✅ **Online-Demo** unter `/demo/`: die Web-App ohne Server und Anmeldung
  mit der Beispiel-Familie (`vite --mode demo`); alles bleibt im Browser
- ✅ **Unterstützen:** freiwillig, ausdrücklich keine Spende im steuerlichen
  Sinn; Wege erscheinen erst, wenn sie eingetragen sind und es ein Release
  gibt. Die App sagt jetzt ebenfalls „unterstützen“ statt „Spende“
- ✅ **Code signing policy** auf Projekt- und Download-Seite (Voraussetzung
  der SignPath Foundation); der SignPath-Pflichtsatz erscheint erst, wenn
  die Signatur eingerichtet ist
- ✅ **Bildschirmfotos** beider Sprachen aus der echten Oberfläche
  (`npm run website:screenshots`), Vorschaubild für geteilte Links
- ✅ **Veröffentlichung vorbereitet:** Workflow `website.yml` lädt die Seite
  per FTPS auf das Webhosting bei netcup (Entscheidung 14.12.2026 statt
  GitHub Pages: Besucherdaten bleiben in Deutschland, Seite kann vor dem
  Öffentlichmachen online gehen); bricht ohne vollständiges Impressum ab;
  baut neu, wenn ein Release erscheint; die CI baut Seite und Demo bei
  jedem Push
- ✅ App verlinkt je nach Sprache auf `/support/` bzw. `/en/support/`

**Offen — braucht dich:**

- ✅ **Impressum:** Anschrift und `info@stemmly.app` in
  `apps/website/src/config/site.ts` eingetragen (§ 5 DDG)
- ✅ Zustellung an `info@` und `conduct@stemmly.app` mit Testmail von außen
  geprüft (14.12.2026)
- ☐ Impressum und Datenschutzerklärung selbst lesen, im Zweifel prüfen
  lassen (keine Rechtsberatung)
- ✅ Unterstützen über Ko-fi (`ko-fi.com/stemmly`, 15.12.2026; Name am 17.12.2026 von `nico_h` geändert) in
  `site.ts` eingetragen; die Datenschutzerklärung nennt nur eingerichtete
  Anbieter. Sichtbar wird es von selbst mit 1.0 (erstes reguläres Release
  baut die Seite neu). GitHub Sponsors und Liberapay vorerst nicht
- ✅ Mit 1.0: `.github/FUNDING.yml` (`ko_fi: stemmly`) angelegt, damit auch
  das Repository den „Sponsor“-Knopf zeigt (17.12.2026)
- ✅ DNS für `stemmly.app` auf das Webhosting (14.12.2026)
- ✅ Webhosting eingerichtet (14.12.2026, docs/homepage.md, „Veröffentlichen“):
  Let's-Encrypt-Zertifikat, HTTPS-Umleitung, Webstatistik aus, Protokolle
  7 Tage, FTP-Konto `stemmly-deploy` + Secrets
- ✅ Vertrag zur Auftragsverarbeitung mit netcup besteht (11.12.2026; deckt
  „Besucher der Website“ und Verkehrsdaten ab)
- ✅ Rechtstexte durchgesehen (14.12.2026, mit Fable 5.2; keine
  Rechtsberatung): Widerspruchsrecht hervorgehoben, Mail über netcup,
  Aufsichtsbehörde, Sicherungskopien, GitHub/DPF; Demo speichert nichts
  mehr im Browser und lädt keine fremden Bilder; Impressum ohne
  Haftungs-Ballast, `noindex`, nicht in der Sitemap
- ✅ Postfach von Ionos zu netcup umgezogen (14.12.2026), wie in der
  Datenschutzerklärung angegeben; MX, SPF und DKIM (`key1`) zeigen auf
  netcup. Optional: DMARC-Eintrag `_dmarc.stemmly.app` fehlt noch
- ✅ Plesk → stemmly.app → Apache & nginx: „Intelligente Bearbeitung
  statischer Dateien“ aus (14.12.2026), sonst fehlen bei GET die
  Kopfzeilen der `.htaccess`
- ✅ Repository öffentlich (14.12.2026), `repoPublic: true`; Private
  vulnerability reporting, Dependabot-Warnungen, Secret scanning mit Push
  protection, Ruleset „main schützen“ (kein Löschen, kein Force-Push)
- ☐ Seite von Menschen aus der Zielgruppe lesen lassen (Verständlichkeit,
  Schriftgröße, Weg zum Download)
- ✅ Bildschirmfotos auch im dunklen Design; die Seite zeigt sie, wenn das
  System dunkel eingestellt ist
- ☐ Kurzer Film; eigene Datei in der Online-Demo öffnen

## Phase 7 — Nach 1.0

- ☐ **GEDCOM 7** lesen/schreiben, **GEDZIP** (Datei + Medien) importieren/exportieren
- ☐ **Fotos:** Personen auf Gruppenfotos markieren, Galerie je Familie,
  Fotos in PDF-Diagrammen
- ☐ Austausch über den Self-Hosting-Server: Postfach „Vorschläge“, Rolle
  „Vorschlagen“
- ☐ Optional: Ende-zu-Ende-verschlüsselter Link für Änderungspakete
- Zurückgestellt: Fragebogen „Frag Oma“, Familien-Website als Austausch
