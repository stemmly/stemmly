# Stemmly

**Deine Familiengeschichte. Bei dir.**

[Deutsch](README.md) · [English](README.en.md)

Stemmly ist ein freies Stammbaum-Programm für Windows, macOS und Linux. Es
öffnet GEDCOM-Dateien aus MyHeritage, Ancestry, Gramps und anderen
Programmen, zeigt Stammbaum, Ahnentafel, Fächer und Karte und hilft beim
Forschen — ohne Konto und ohne Cloud. Deine Daten bleiben auf deinem Rechner.

**[Herunterladen](https://stemmly.app/download/)** ·
[Im Browser ausprobieren](https://stemmly.app/demo/?lang=de) ·
[Homepage](https://stemmly.app) ·
[Hilfe](https://stemmly.app/help/)

![Der Stammbaum der Beispiel-Familie in Stemmly: Vorfahren und Nachkommen von Jonas Wegener](apps/website/src/assets/screenshots/de/tree.png)

<p>
  <img src="apps/website/src/assets/screenshots/de/person.png" width="49%" alt="Die Personenliste mit der Detailansicht einer Person: Ereignisse, Eltern und Familie">
  <img src="apps/website/src/assets/screenshots/de/map.png" width="49%" alt="Die Orte der Familie auf der Karte">
</p>

> **Version 1.0 ist da** – für Windows, macOS und Linux, auf Deutsch und
> Englisch (die Sprache folgt dem System und lässt sich in den Einstellungen
> umstellen). Was sich von Version zu Version ändert, steht im
> [`CHANGELOG.md`](CHANGELOG.md); was als Nächstes kommt, in
> [`PLAN-ERWEITERUNGEN.md`](PLAN-ERWEITERUNGEN.md).

## Was Stemmly kann

- **Einsteigen:** neuen Stammbaum beginnen („Fang bei dir an“), eine
  GEDCOM- oder Gramps-Datei öffnen oder die Beispiel-Familie ausprobieren;
  helle und dunkle Darstellung, Schriftgröße einstellbar, Bedienung auch
  per Tastatur (Befehlspalette mit Strg+K)
- **Ansehen:** interaktiver Stammbaum (Vorfahren und Nachkommen),
  Ahnentafel, Fächerdiagramm, Personenliste, Familienorte auf der Karte,
  Zeitleiste, Statistik und Jahrestage
- **Erzählen:** Geschichten und Erinnerungen zu Personen und Familien
  festhalten, mit Fotos — sie stehen in Berichten und gehen beim Austausch
  mit; Personen auf Gruppenfotos markieren
- **Umziehen:** eine Umzugshilfe führt von MyHeritage, Ancestry oder Gramps
  herüber und sichert die Fotos, solange die Links noch gelten
- **Bearbeiten:** Personen, Namen, Ereignisse, Beziehungen, Fotos, Notizen
  und Quellen; Datumseingabe auf Deutsch („um 1880“, „12.3.1890“), Rückgängig
  und Wiederholen
- **Forschen:** Unstimmigkeiten in Lebensdaten und Forschungslücken finden,
  Duplikate zusammenführen, Orte bereinigen und mit einem Offline-
  Ortsverzeichnis verorten, Verwandtschaft berechnen („Cousine 2. Grades“),
  Filter, Aufgaben und Markierungen; mit einem Klick in Archiven und
  Datenbanken im Internet suchen; wahlweise Hilfe von einer KI deiner Wahl
  (auch auf dem eigenen Rechner) — Lebende bleiben geschützt, jeden Vorschlag
  prüfst du selbst
- **Ausgeben:** PDF und Poster, Familienchronik als druckfertiges Buch,
  Ahnenliste nach Kekulé, Nachkommenliste, Familienblatt, Website-Export
- **Weitergeben:** Funde als Datei an Verwandte schicken — sie sehen jede
  Angabe einzeln und entscheiden, was sie übernehmen
  ([so funktioniert der Austausch](docs/austausch.md)); Export mit
  anonymisierten Lebenden
- **Verlustfrei:** Stemmly ändert nur, was du änderst. Unbekannte Angaben
  anderer Programme bleiben erhalten; Sicherungen vor jedem Überschreiben.
  Öffnet auch GEDCOM 7 und GEDZIP und gibt Kopien in diesen Formaten weiter

Alle Funktionen im Detail: [`docs/funktionen.md`](docs/funktionen.md).

## Deine Daten

- Keine Anmeldung, keine Cloud, keine Werbung, kein Tracking.
- Stemmly arbeitet direkt mit deiner GEDCOM-Datei — dem offenen Standard,
  den praktisch jedes Stammbaum-Programm lesen kann. Du bist nicht an
  Stemmly gebunden.
- Wer einen Baum gemeinsam online bearbeiten möchte, kann den
  Stemmly-Server selbst betreiben ([`apps/server`](apps/server/README.md)).

## Installation

Am einfachsten über die [Download-Seite](https://stemmly.app/download/) – sie
erkennt dein System. Alle Pakete liegen auch unter
[Releases](https://github.com/stemmly/stemmly/releases); eine Anleitung
Schritt für Schritt gibt es in der
[Hilfe](https://stemmly.app/help/install/).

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

## Wie Stemmly entsteht

Stemmly ist ein **Vibe-Coding-Projekt**: Programmcode, Tests, Dokumentation und
die Texte der Homepage schreibt [Claude Code](https://claude.com/product/claude-code),
ein KI-Assistent von Anthropic. Ich, Nico Hilgert, lege fest, was Stemmly können
soll, entscheide über jede Änderung, bevor sie veröffentlicht wird, und nutze
das Programm selbst für meine Familienforschung.

Damit verlässlich bleibt, was dabei herauskommt, laufen bei jeder Änderung
automatisch mehrere hundert Tests, etwa zum Lesen und Schreiben von
GEDCOM-Dateien; vor einer Veröffentlichung kommen Browser-Tests der Oberfläche
dazu. Findest du trotzdem einen Fehler, melde ihn bitte. Beiträge sind
willkommen, mit oder ohne KI.

Das ist etwas anderes als die KI-Funktion *in* Stemmly: Die ist ausgeschaltet,
bis du sie selbst einschaltest, und läuft nur mit einem Anbieter deiner Wahl.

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
