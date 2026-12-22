# Entwicklung

Überblick und Einstieg: [README](../README.md) · Mitmachen: [CONTRIBUTING](../CONTRIBUTING.md)

## Desktop-App (Linux, macOS, Windows)

Dasselbe Frontend läuft als **Tauri-2-Desktop-App** rein lokal: `.ged`-Datei
öffnen/speichern (atomar, Sicherungsarchiv `Stemmly-Backups/` in
`archive.rs`, Erkennung externer Änderungen), Fotos im
Ordner `medien/` neben der Datei, „Fotos sichern" für MyHeritage-URLs — ohne
Login und ohne Server. Einrichtung, Aufbau und Builds:
`apps/desktop/README.md`.

```bash
npm run desktop:dev      # braucht Rust + Systembibliotheken (siehe dort)
npm run desktop:build
```

Versionsnummer, CHANGELOG, Installationspakete, Signaturen und Updates:
[`release.md`](release.md). Homepage und Online-Demo:
[`homepage.md`](homepage.md). Sichtbare Änderungen gehören mit dem Pull
Request in `CHANGELOG.md` **und** `CHANGELOG.en.md` (Abschnitt
„Unveröffentlicht“ bzw. „Unreleased“).

## Einrichten, Web-App und Tests

```bash
npm install

# Backend (einmalig einrichten, siehe apps/server/README.md):
cp apps/server/.env.example apps/server/.env
docker compose -f apps/server/docker-compose.yml up -d   # Postgres :5544
npm run db:push -w @stemmly/server                     # Schema anlegen

# Zwei Dev-Server parallel:
npm run dev:server   # Node-Backend auf :3001
npm run dev          # Frontend (Vite) auf :5173 — /api wird zum Backend geproxyt

npm test             # Unit-Tests (vitest) mit den erfundenen Testdaten in testdata/
npm run check        # Typprüfung (svelte-check + tsc, inkl. gedcom-core)
npm run build        # Statischer Build nach dist/
npm run licenses     # THIRD-PARTY-LICENSES.md neu erzeugen (--check: nur prüfen)
```

Browser-Smoke-Test (Server müssen laufen, Port ggf. via `BASE_URL`):

```bash
npm run smoke:web                    # Web-Flow: Login, Upload, Speichern, Logout
```

## Testdaten

Alle Tests laufen mit **erfundenen** Daten in `testdata/` — echte
Stammbaumdaten gehören nie ins Repository. Hauptdatei ist die
**Musterfamilie** (`testdata/musterfamilie.ged`, 264 Personen, deutscher Stamm
in Oberhessen und ein ausgewanderter Zweig in Pennsylvania, mit Fotos,
Quellen und gezielten Prüffällen). Sie wird deterministisch erzeugt:

```bash
npm run sample:build
```

Die eigene Datei lässt sich lokal zusätzlich prüfen (Round-Trip, Laufzeit):

```bash
STEMMLY_REAL_GED=/pfad/zur/datei.ged npm test
```

Vor dem Veröffentlichen prüfen, dass keine Namen aus der eigenen Datei im
Repository stehen:

```bash
STEMMLY_REAL_GED=/pfad/zur/datei.ged npm run check:private
```

Desktop-Smoke-Tests (`npm run smoke:features` usw.) brauchen
`npm run dev:desktop-ui` (Port 1420) und Playwright-Chromium (alternativ
`CHROMIUM_PATH=…`). Sie bedienen die Oberfläche über die Hilfen in
`scripts/lib/ui.mjs` (`gotoView`, `action`, `menuItem`), damit sie nicht an
Beschriftungen hängen.

## Oberfläche

Aufbau, Design-Tokens, Bausteine und Regeln für neue Ansichten stehen in
[design-system.md](design-system.md).

```bash
npm run smoke:shell                  # Gerüst: Start, Assistent, Befehlspalette, Einstellungen, Tastatur
npm run smoke:a11y                   # alle Ansichten: Namen, Beschriftungen, Tastaturbedienung
npm run smoke:exchange               # Austausch: Paket erstellen, öffnen, durchsehen, übernehmen
npm run smoke:excerpt                # Ausschnitt weitergeben: Linie, Vorschau, ZIP mit Fotos, .ged
npm run smoke:stories                # Geschichten schreiben, lesen, ändern, löschen
npm run smoke:timeline               # Zeitleiste: Angehörige, Weltgeschehen, Personenwahl, Ausgabe
npm run smoke:photo-tags             # Fotos: Personen markieren, Porträts in Diagrammen, Liste und PDF
npm run smoke:evidence               # Belege am Zitat: ansehen, PDF öffnen, hinzufügen, Porträt; Belegstand
npm run smoke:media-order            # Medien-Ordner: Ablage, Vorschlag, Sortieren, Fehlerfälle, Rückweg, alte Sicherung
npm run smoke:chronicle              # Familienchronik: Dialog, Vorschau, Lebende, PDF A4/A5 (PDF_OUT=… speichert sie)
npm run smoke:calendar               # Geburtstags- und Gedenkkalender: Auswahl, Lebende, .ics, PDF
npm run smoke:ai                     # KI-Unterstützung: kopieren/einfügen, Claude direkt (nachgebildet), MCP, Vorschau
npm run smoke:move                   # Umzugshilfe: MyHeritage, Ancestry, andere Kodierung
npm run smoke:update                 # Updates: Hinweis, Laden, Neustart nach dem Speichern, Fehlerfälle
npm run smoke:demo                   # Online-Demo der Homepage (vorher: npm run build:demo)
npm run smoke:website                # Homepage: alle Seiten, Verweise, Datenschutz-Zusagen
npm run ui:screenshots -- nachher    # Bilder aller Ansichten nach ui-audit/nachher/ (THEME=dark, LOCALE=en)
npm run icons:build                  # App-Icons aus public/favicon.svg neu erzeugen
```

## Zweisprachigkeit (Deutsch/Englisch)

- **Oberfläche:** Texte stehen in `src/lib/i18n/de.ts` und den Bereichsdateien
  unter `src/lib/i18n/de/`; die englischen Gegenstücke (`en.ts`, `en/`) haben
  den Typ der deutschen — ein fehlender Text ist ein Fehler in
  `npm run check`. Zugriff in Komponenten: `i18n.t.personEdit.addEvent`,
  Datums-/Zahlenformat über `i18n.intl`. Texte mit Zahlen oder Namen sind
  Funktionen (ein ganzer Satz je Funktion, keine zusammengeklebten Bausteine).
- **Kernmodul:** Tabellen je Sprache neben der Logik (`…_DE`/`…_EN`) und
  Zugriff über Getter wie `eventLabels()`; Meldungen entstehen in der mit
  `setLocale` gesetzten Sprache.
- **Daten bleiben, wie sie sind:** Namen, Orte, Notizen und Quellentitel der
  Datei werden nie übersetzt.
- **Prüfen:** `npm run smoke:i18n` (Umschalten ohne Datenverlust) und
  `npm run smoke:english` — geht englisch alle Ansichten, Reiter, Dialoge und
  Berichte durch und meldet übrig gebliebenen deutschen Programmtext.

## Selbst hosten (Server)

In Produktion liefert das Backend das gebaute Frontend aus demselben Origin aus
(kein CORS). Container-Stack (Postgres + App) in der Monorepo-Wurzel:

```bash
export POSTGRES_PASSWORD=… COOKIE_SECRET=…
docker compose -f docker-compose.prod.yml run --rm migrate   # Schema anlegen (einmalig)
docker compose -f docker-compose.prod.yml up -d --build       # App auf :3001
```

HTTPS übernimmt ein vorgelagerter Reverse-Proxy (dann `TRUST_PROXY=true`).
Details und Umgebungsvariablen: `apps/server/README.md` und
`apps/server/.env.example`.

## Fotos aus MyHeritage retten

MyHeritage-Exporte verweisen auf CDN-URLs mit **ablaufenden Tokens** (ca. eine
Woche gültig). Direkt nach einem frischen Export ausführen:

```bash
npx tsx scripts/rescue-media.ts pfad/zur/export.ged
```

Lädt alle erreichbaren Fotos nach `medien/` neben die .ged-Datei und schreibt
die `FILE`-Einträge auf relative Pfade um (mit Backup der Originaldatei).
Bereits abgelaufene URLs (HTTP 403) bleiben unverändert.

Für bereits hochgeladene **Server-Bäume** gibt es die serverseitige Variante
(rettet in den Medien-Storage, aktualisiert den Baum in der DB):

```bash
npm run rescue:media -w @stemmly/server -- <tree-id>
```

## Ortsverzeichnis (Karte)

`public/geo/gazetteer.json` (≈ 7,7 MB, gzip ≈ 2,3 MB, lädt erst bei „Koordinaten
vorschlagen“) wird aus GeoNames-Dumps gebaut — alle bewohnten Orte und
Ortsteile in Deutschland mit Kreis/Gemeinde, dazu Orte ab 500 Einwohnern in
Nachbarländern, ehem. Ostgebieten und den USA:

```bash
# DE.zip, cities500.zip, admin1CodesASCII.txt von
# https://download.geonames.org/export/dump/ laden und entpacken, dann:
npm run geo:build -- <ordner>
```

Lizenzen: GeoNames CC BY 4.0 (Hinweis in der App), Ländergrenzen Natural Earth
(gemeinfrei, über `world-atlas`).

## Architektur

- `packages/gedcom-core/` — Kernmodul ohne UI-Abhängigkeiten (eigenes
  npm-Workspace-Package `@stemmly/gedcom-core`, gemeinsam für Desktop, Web
  und Server):
  - `parser.ts` / `serializer.ts`: verlustfreier Zeilenbaum (erhält BOM,
    gemischte Zeilenenden und eingebettete Umbrüche in Werten)
  - `model.ts`: typisierte Sichten + Indizes über dem Baum
  - `edit.ts`: Mutationen mit FAMC/FAMS/CHIL/HUSB/WIFE-Konsistenz, Validierung
  - `dates.ts` / `notes.ts`: GEDCOM-Datum (deutsch formatiert), CONC/CONT
  - `lifedates.ts` / `plausibility.ts` / `research.ts`: Datumsintervalle,
    Plausibilitätsprüfung, Forschungslücken
  - `relationship.ts`: Verwandtschaftsrechner
  - `privacy.ts`: Erkennung lebender Personen, Datenschutz-Export
  - `places.ts` / `geocode.ts`: Orte, Koordinaten, Schreibvarianten,
    Offline-Geokodierung
  - `starter.ts`: neuer Stammbaum aus wenigen Angaben (du, Eltern, Großeltern)
  - `stories.ts`: Geschichten — Speicherung als Notiz „Geschichte: Titel“,
    Formatierung (kleine Markdown-Auswahl, nie HTML), Bilder
  - `uid.ts`, `exchange-*.ts`: Austausch in der Familie — Kennungen,
    Paketformat `.stemmly`, Zuordnung, Vorschau, Übernehmen
    (siehe [austausch.md](austausch.md))
- `src/lib/state.svelte.ts` — globaler Zustand, Undo/Redo (Snapshots), Speichern
- `src/lib/ui.svelte.ts` / `actions.svelte.ts` — offene Dialoge, Befehlspalette
  und die Aktionen, die Kopfzeile, Tastaturkürzel und Palette teilen
- `src/lib/exchange.svelte.ts` — Dienstschicht des Austauschs in der Familie
- `src/lib/migration.ts` — Auswertung einer mitgebrachten Datei für die Umzugshilfe
- `src/lib/prefs.svelte.ts` — Einstellungen des Geräts (Darstellung,
  Schriftgröße, Namensanzeige)
- `src/app.css` — Design-Tokens und Grundgestaltung
- `src/lib/components/` — Svelte-5-Komponenten der Ansichten; gemeinsame
  Bausteine (Dialog, Menü, leerer Zustand) unter `components/ui/`
- `src/lib/tree-layout.ts` — Layout-Berechnung für die Stammbaum-Ansicht
- `src/lib/platform/` — Plattform-Schicht: Desktop (Tauri) bzw. Web (Server-API)
- `apps/desktop/` — Tauri-2-Desktop-App (Rust: Datei-I/O, Medien, Dialoge)
- `apps/server/` — Node.js-Server zum Selbst-Hosten (Konten, Freigaben, Versionen)

