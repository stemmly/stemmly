---
title: "GEDCOM 7 und GEDZIP einfach erklärt"
summary: "Was GEDCOM 7 und GEDZIP sind, was sich gegenüber GEDCOM 5.5.1 ändert und welches Format du zum Weitergeben deines Stammbaums nehmen solltest."
order: 5
---

Beim Exportieren eines Stammbaums stehen inzwischen oft drei Formate zur Wahl: GEDCOM 5.5.1, GEDCOM 7 und GEDZIP. Hier steht, worin sie sich unterscheiden und welches du nehmen solltest.

## Kurz gesagt

- **GEDCOM 5.5.1** ist seit über zwanzig Jahren das übliche Format. Fast jedes Stammbaum-Programm liest es.
- **GEDCOM 7** ist die neue Fassung des Standards, veröffentlicht 2021. Noch nicht jedes Programm kann sie lesen.
- **GEDZIP** ist eine GEDCOM-7-Datei zusammen mit den Fotos in einer einzigen Datei. Die Endung ist `.gdz`.

Was eine GEDCOM-Datei überhaupt ist, steht unter [GEDCOM-Datei öffnen](/learn/open-gedcom-file/).

## Was ist neu in GEDCOM 7?

Für dich als Nutzer ändert sich wenig: Personen, Familien, Ereignisse, Orte und Quellen bleiben dieselben. Die Neuerungen betreffen vor allem, wie Programme die Angaben ablegen.

- **Ein Zeichensatz für alle.** GEDCOM 7 verwendet immer UTF-8. Falsch dargestellte Umlaute und Sonderzeichen, wie sie bei älteren Dateien vorkommen, gibt es damit nicht mehr.
- **Genauere Regeln.** Der Standard lässt Programmen weniger Spielraum, dieselbe Angabe verschieden abzulegen. Das macht den Austausch zwischen Programmen zuverlässiger.
- **Bildausschnitte.** Zu einem Foto lässt sich festhalten, welcher Ausschnitt eine Person zeigt, zum Beispiel für das Porträt.
- **Fotos in derselben Datei.** Mit GEDZIP reisen die Bilder mit dem Stammbaum mit.

## Woran erkenne ich die Version?

An der Endung nicht: GEDCOM 5.5.1 und GEDCOM 7 enden beide auf `.ged`. Die Version steht am Anfang der Datei. Öffne sie in einem Texteditor und such in den ersten Zeilen nach `2 VERS`. Dort steht `5.5.1` oder `7.0`.

## Welches Format soll ich nehmen?

- **Du weißt nicht, welches Programm der Empfänger nutzt:** GEDCOM 5.5.1. Das liest fast jedes Programm.
- **Der Empfänger kann GEDCOM 7 lesen, und die Fotos sollen mit:** GEDZIP.
- **Der Empfänger nutzt selbst Stemmly:** Schick lieber ein Änderungspaket. Dann übernimmt er genau das, was er möchte. [So funktioniert der Austausch](/help/share-with-family/).

## Wie Stemmly damit umgeht

**Öffnen:** Stemmly öffnet GEDCOM 5.5.1, GEDCOM 7 und GEDZIP. Eine GEDCOM-7-Datei wandelt es beim Öffnen in GEDCOM 5.5.1 um und speichert sie als neue Datei. Das Original bleibt unverändert. Angaben, für die es in GEDCOM 5.5.1 keinen Platz gibt, bleiben in der Datei erhalten. Bei einer GEDZIP-Datei kommen die Bilder in den Ordner `medien` neben deinem Stammbaum.

**Weitergeben:** Unter **Exportieren…** wählst du das Format: GEDCOM 5.5.1, GEDCOM 7 oder GEDZIP. Der Schutz lebender Personen gilt für alle drei. Nach dem Export nennt dir Stemmly, was GEDCOM 7 nicht mehr kennt. Die Schritte stehen unter [Eine Kopie weitergeben und drucken](/help/share-a-copy/).

## Häufige Fragen

### Muss ich auf GEDCOM 7 umsteigen?

Nein. Dateien in GEDCOM 5.5.1 bleiben lesbar, und die meisten Programme arbeiten weiter damit.

### Warum speichert Stemmly nicht gleich in GEDCOM 7?

Weil fast jedes Programm GEDCOM 5.5.1 liest, GEDCOM 7 aber noch nicht jedes. Dein Stammbaum soll sich überall öffnen lassen. Wenn du GEDCOM 7 brauchst, exportierst du eine Kopie in diesem Format.

### Kann ich eine GEDZIP-Datei ohne passendes Programm öffnen?

Ja. Eine GEDZIP-Datei ist ein ZIP-Archiv. Mit einem Packprogramm kommst du an die Fotos und an die GEDCOM-Datei darin.

### Gehen beim Wechsel zwischen den Formaten Daten verloren?

Die üblichen Angaben bleiben erhalten. Einzelne Dinge gibt es nur in einem der beiden Formate. Stemmly sagt dir nach einem Export nach GEDCOM 7, was das betrifft. Dein eigener Stammbaum bleibt dabei unverändert: Exportiert wird immer eine Kopie.
