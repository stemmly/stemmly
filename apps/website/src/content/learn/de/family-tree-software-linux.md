---
title: "Stammbaum-Programm für Linux"
summary: "Stemmly ist ein kostenloses, quelloffenes Stammbaum-Programm für Linux: als AppImage, .deb oder .rpm, ohne Konto und ohne Cloud."
order: 6
shot: "map"
shotAlt: "die Orte der erfundenen Beispiel-Familie auf der Karte"
---

Stemmly läuft unter Linux als eigenes Programm, nicht im Browser und nicht über Wine. Es ist kostenlos, der Quellcode ist öffentlich, und dein Stammbaum bleibt als Datei auf deinem Rechner.

## Welche Pakete es gibt

- **AppImage** – eine einzelne Datei, die ohne Installation läuft. Sie aktualisiert sich auf Wunsch selbst.
- **.deb** – für Debian, Ubuntu und Linux Mint.
- **.rpm** – für Fedora und openSUSE.

Alle drei gibt es für Rechner mit x64-Prozessor (Intel oder AMD). Du findest sie auf der [Download-Seite](/download/).

## Installieren

- **AppImage:** Mach die Datei ausführbar, in den meisten Dateimanagern über einen Rechtsklick und die Eigenschaften der Datei. Dann starte sie.
- **.deb und .rpm:** Installiere das Paket mit der Paketverwaltung deines Systems.

Mehr dazu, auch zum Prüfen des Downloads mit Prüfsummen, steht in der [Installationsanleitung](/help/install/).

## Was Stemmly kann

- **Ansehen:** Stammbaum, Ahnentafel, Fächer, Personenliste, Karte, Zeitleiste und Statistik
- **Bearbeiten:** Personen, Ereignisse, Quellen, Fotos und Geschichten, mit Rückgängig und Wiederholen
- **Prüfen:** Unstimmigkeiten in den Lebensdaten, mögliche Duplikate, Lücken
- **Ausgeben:** PDF und Poster, Ahnenliste, Nachkommenliste, Familienblatt, Familienchronik als Buch
- **Weitergeben:** Funde als Datei an Verwandte schicken, Kopien mit geschützten lebenden Personen

Die Karte nutzt ein Ortsverzeichnis, das im Programm steckt. Ortsnamen gehen dafür nicht ins Internet. Alle Funktionen stehen auf der Seite [Funktionen](/features/).

## Offene Formate, offener Quellcode

Stemmly speichert deinen Stammbaum als GEDCOM-Datei, im gemeinsamen Format der Stammbaum-Programme. Die Datei liegt dort, wo du sie ablegst, und lässt sich mit jedem anderen Programm öffnen, das GEDCOM liest.

Stemmly ist freie Software unter der Apache-Lizenz 2.0. Wo der Quellcode liegt und wie du mitmachen kannst, steht auf der Seite [Das Projekt](/project/).

## Updates

Stemmly meldet neue Versionen beim Start. Das AppImage lädt das Update auf Knopfdruck selbst. Bei `.deb` und `.rpm` lädst du das neue Paket von der Download-Seite und installierst es wie beim ersten Mal. Die Suche nach Updates lässt sich in den Einstellungen abschalten.

## Was es nicht gibt

- Stemmly ist bisher nicht auf Flathub und nicht als Snap zu haben.
- Es gibt keine eigene Paketquelle. Die Pakete `.deb` und `.rpm` aktualisierst du von Hand.
- Es gibt keine Fassung für ARM-Prozessoren.

## Häufige Fragen

### Kann ich meinen bisherigen Stammbaum mitnehmen?

Ja. Stemmly öffnet GEDCOM-Dateien, auch ältere mit anderen Zeichensätzen, außerdem GEDCOM 7, GEDZIP und Gramps-Dateien. Die Umzugshilfe auf dem Startbildschirm führt dich durch die Schritte. Mehr dazu unter [GEDCOM-Datei öffnen](/learn/open-gedcom-file/).

### Braucht Stemmly eine Internetverbindung?

Nein. Von sich aus fragt das Programm nur nach Updates, und das lässt sich abschalten. Die Suche in Archiven im Internet und die KI-Unterstützung starten nur, wenn du sie aufrufst.

### Kann ich es erst ausprobieren?

Ja. Die [Online-Demo](/demo/) zeigt Stemmly im Browser mit einer erfundenen Familie. Das AppImage lässt sich außerdem starten, ohne etwas zu installieren.

### Kann ich einen Stammbaum mit der Familie gemeinsam im Netz bearbeiten?

Nicht mit der Desktop-App. Wer sich damit auskennt, kann den Stemmly-Server selbst betreiben. Näheres steht auf der Seite [Das Projekt](/project/). Einfacher ist der Austausch per Datei: [Funde mit der Familie teilen](/help/share-with-family/).
