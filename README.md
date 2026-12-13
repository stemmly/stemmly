# Stemmly

**Deine Familiengeschichte. Bei dir.**

[Deutsch](README.md) · [English](README.en.md)

Stemmly ist ein freies Stammbaum-Programm für Windows, macOS und Linux. Es
öffnet GEDCOM-Dateien aus MyHeritage, Ancestry, Gramps und anderen
Programmen, zeigt Stammbaum, Ahnentafel, Fächer und Karte und hilft beim
Forschen — ohne Konto und ohne Cloud. Deine Daten bleiben auf deinem Rechner.

> **Status:** in Entwicklung, noch keine veröffentlichte Version.
> Fahrplan bis 1.0: [`PLAN-RELEASE.md`](PLAN-RELEASE.md).

## Was Stemmly kann

- **Einsteigen:** neuen Stammbaum beginnen („Fang bei dir an“), eine
  GEDCOM- oder Gramps-Datei öffnen oder die Beispiel-Familie ausprobieren;
  helle und dunkle Darstellung, Schriftgröße einstellbar, Bedienung auch
  per Tastatur (Befehlspalette mit Strg+K)
- **Ansehen:** interaktiver Stammbaum (Vorfahren und Nachkommen),
  Ahnentafel, Fächerdiagramm, Personenliste, Familienorte auf der Karte,
  Statistik und Jahrestage
- **Erzählen:** Geschichten und Erinnerungen zu Personen und Familien
  festhalten, mit Fotos — sie stehen in Berichten und gehen beim Austausch
  mit
- **Umziehen:** eine Umzugshilfe führt von MyHeritage, Ancestry oder Gramps
  herüber und sichert die Fotos, solange die Links noch gelten
- **Bearbeiten:** Personen, Namen, Ereignisse, Beziehungen, Fotos, Notizen
  und Quellen; Datumseingabe auf Deutsch („um 1880“, „12.3.1890“), Rückgängig
  und Wiederholen
- **Forschen:** Unstimmigkeiten in Lebensdaten und Forschungslücken finden,
  Duplikate zusammenführen, Orte bereinigen und mit einem Offline-
  Ortsverzeichnis verorten, Verwandtschaft berechnen („Cousine 2. Grades“),
  Filter, Aufgaben und Markierungen
- **Ausgeben:** PDF und Poster, Ahnenliste nach Kekulé, Nachkommenliste,
  Familienblatt, Website-Export
- **Weitergeben:** Funde als Datei an Verwandte schicken — sie sehen jede
  Angabe einzeln und entscheiden, was sie übernehmen
  ([so funktioniert der Austausch](docs/austausch.md)); Export mit
  anonymisierten Lebenden
- **Verlustfrei:** Stemmly ändert nur, was du änderst. Unbekannte Angaben
  anderer Programme bleiben erhalten; Sicherungen vor jedem Überschreiben

Alle Funktionen im Detail: [`docs/funktionen.md`](docs/funktionen.md).

## Deine Daten

- Keine Anmeldung, keine Cloud, keine Werbung, kein Tracking.
- Stemmly arbeitet direkt mit deiner GEDCOM-Datei — dem offenen Standard,
  den praktisch jedes Stammbaum-Programm lesen kann. Du bist nicht an
  Stemmly gebunden.
- Wer einen Baum gemeinsam online bearbeiten möchte, kann den
  Stemmly-Server selbst betreiben ([`apps/server`](apps/server/README.md)).

## Installation

Die Installationspakete liegen unter
[Releases](https://github.com/stemmly/stemmly/releases) (die erste Version
folgt; bis dahin lässt sich die App selbst bauen:
[`apps/desktop/README.md`](apps/desktop/README.md)).

| System | Datei | Hinweis |
|---|---|---|
| Windows 10/11 | `Stemmly_…_x64-setup.exe` | Installiert ohne Administratorrechte. |
| macOS ab 13.3 | `Stemmly_…_universal.dmg` | Für Intel- und Apple-Prozessoren. |
| Linux | `Stemmly_…_amd64.AppImage` | Ausführbar machen und starten; aktualisiert sich selbst. |
| Linux (Debian, Ubuntu, Mint) | `Stemmly_…_amd64.deb` | |
| Linux (Fedora, openSUSE) | `Stemmly-…x86_64.rpm` | |

**Warnung beim ersten Start:** Die Pakete sind noch nicht bei Microsoft und
Apple registriert. Windows zeigt „Der Computer wurde durch Windows
geschützt“ – weiter mit *Weitere Informationen → Trotzdem ausführen*. macOS
meldet einen nicht verifizierten Entwickler – weiter über
*Systemeinstellungen → Datenschutz & Sicherheit → Dennoch öffnen*. Ob eine
Datei unverändert ist, lässt sich mit `SHA256SUMS` aus dem Release prüfen.

**Updates:** Stemmly meldet neue Versionen und spielt sie auf Wunsch selbst
ein (Windows, macOS, AppImage). Dafür fragt die App beim Start bei GitHub
nach der neuesten Version – abschaltbar in den Einstellungen. Was sich
geändert hat, steht in [`CHANGELOG.md`](CHANGELOG.md).

## Mitmachen

Fehlerberichte, Ideen, Übersetzungen und Code sind willkommen — siehe
[`CONTRIBUTING.md`](CONTRIBUTING.md). Für Entwickler:
[`docs/entwicklung.md`](docs/entwicklung.md).

```bash
npm install
npm run desktop:dev      # Desktop-App starten (braucht Rust, siehe apps/desktop)
npm test                 # Unit-Tests
```

Zum Ausprobieren und Testen gibt es eine erfundene **Musterfamilie**
(`testdata/musterfamilie.ged`) — echte Personendaten gehören nie ins
Repository.

## Lizenz

Apache License 2.0 — siehe [`LICENSE`](LICENSE) und [`NOTICE`](NOTICE).
Ortsdaten: [GeoNames](https://www.geonames.org/) (CC BY 4.0), Ländergrenzen:
[Natural Earth](https://www.naturalearthdata.com/) (gemeinfrei).
Lizenzen der Abhängigkeiten: [`THIRD-PARTY-LICENSES.md`](THIRD-PARTY-LICENSES.md).
