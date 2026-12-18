---
title: "Stemmly installieren"
summary: "Installation unter Windows, macOS und Linux – und was die Warnung beim ersten Start bedeutet."
order: 2
---

Nach dieser Anleitung läuft Stemmly auf deinem Rechner. Du weißt dann auch, warum Windows und macOS beim ersten Start warnen und wie Updates zu dir kommen.

## Was du brauchst

- Windows 10 oder 11
- macOS 13.3 oder neuer (Intel- und Apple-Prozessoren)
- Linux (x64)

Die passende Datei findest du auf der [Download-Seite](/download).

## Windows

1. Lade die Installationsdatei herunter und öffne sie.
2. Windows meldet „Der Computer wurde durch Windows geschützt“. Klick auf **Weitere Informationen** und dann auf **Trotzdem ausführen**.
3. Folge der Installation. Administratorrechte brauchst du nicht.

## macOS

1. Öffne die heruntergeladene `.dmg`-Datei und zieh Stemmly in den Ordner „Programme“.
2. Starte Stemmly. macOS meldet einen nicht verifizierten Entwickler.
3. Öffne **Systemeinstellungen → Datenschutz & Sicherheit** und klick dort auf **Dennoch öffnen**.

Mehr dazu, auch zu den Voraussetzungen, steht im Beitrag [Stammbaum-Programm für Mac](/learn/family-tree-software-mac/).

## Warum diese Warnungen?

Die Installationspakete sind noch nicht bei Microsoft und Apple registriert. Deshalb warnen beide Systeme beim ersten Start. Wenn du die Datei von unserer Download-Seite hast, kannst du wie oben beschrieben fortfahren.

## Linux

- **AppImage** – Mach die Datei ausführbar (in den meisten Dateimanagern über Rechtsklick und die Eigenschaften der Datei) und starte sie. Eine Installation ist nicht nötig.
- **.deb** – für Debian, Ubuntu und Mint. Installiere das Paket mit der Paketverwaltung deines Systems.
- **.rpm** – für Fedora und openSUSE. Auch hier installierst du mit der Paketverwaltung.

Welches Paket zu deinem System passt, steht ausführlicher im Beitrag [Stammbaum-Programm für Linux](/learn/family-tree-software-linux/).

## Updates

Stemmly sucht beim Start nach einer neuen Version und meldet sie mit einer Karte unten rechts.

- **Windows, macOS und AppImage:** Klick auf **Jetzt aktualisieren**. Stemmly lädt die neue Version und startet nach einem Klick auf **Neu starten** damit.
- **.deb und .rpm:** Die Karte zeigt einen Hinweis und den Knopf **Zur Download-Seite**. Dort lädst du das neue Paket und installierst es wie beim ersten Mal.

Dein Stammbaum bleibt bei jedem Update unverändert.

Für die Suche fragt Stemmly bei GitHub nach der neuesten Version. Über dich oder deinen Stammbaum wird dabei nichts übertragen. Wenn du das nicht möchtest, schalte unter **Einstellungen** im Abschnitt **Updates** die Option **Beim Start nach einer neuen Version suchen** aus. Von Hand suchst du unter **Über Stemmly** mit **Nach Updates suchen**.

## Den Download prüfen

Zu jeder Version gehört die Datei `SHA256SUMS`. Sie enthält die Prüfsummen aller Installationsdateien. Wenn du sichergehen willst, lass dein System die SHA-256-Prüfsumme deiner heruntergeladenen Datei berechnen und vergleiche sie mit der Zeile in `SHA256SUMS`. Stimmen beide überein, ist die Datei unverändert.

Wie geht es weiter? Mach die [ersten Schritte](/help/first-steps) – oder hol deinen Stammbaum von [MyHeritage](/help/move-from-myheritage) oder [Ancestry](/help/move-from-ancestry) herüber.
