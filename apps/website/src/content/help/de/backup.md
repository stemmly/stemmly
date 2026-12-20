---
title: "Daten sichern"
summary: "Wo dein Stammbaum und deine Fotos liegen – und wie du mit einer einfachen Kopie alles sicherst."
order: 7
---

Dein Stammbaum liegt bei dir auf dem Rechner, nicht bei uns. Hier erfährst du, aus welchen Dateien er besteht und wie du ihn sicherst.

## Woraus dein Stammbaum besteht

Den Speicherort hast du beim Anlegen selbst gewählt. Den vollständigen Pfad zeigt dir der Startbildschirm unter **Zuletzt geöffnet**. In diesem Ordner liegen:

- **Die Datei mit der Endung `.ged`** – dein Stammbaum: alle Personen, Familien, Ereignisse, Notizen, Geschichten und Quellen. Den Namen hast du selbst vergeben, zum Beispiel `wegener.ged`.
- **Der Ordner `medien`** – deine Fotos. Stemmly legt ihn neben der Datei an, sobald du das erste Foto hinzufügst.
- **Die Begleitdatei `<name>.ged.stemmly.json`** (im Beispiel `wegener.ged.stemmly.json`) – Einstellungen zu diesem Stammbaum, zum Beispiel deine „geprüft“-Markierungen und mit wem du dich schon ausgetauscht hast.
- **Der Ordner `Stemmly-Backups`** – automatische Sicherungen, dazu gleich mehr.

## Automatische Sicherungen

Ein Versehen, ein Fehler im Programm oder ein KI-Programm, das die Datei falsch bearbeitet – und viel Arbeit wäre weg. Deshalb legt Stemmly vor Änderungen Kopien deiner Datei im Ordner `Stemmly-Backups` neben dem Stammbaum an:

- **einmal am Tag**, bevor du zum ersten Mal speicherst – also mit dem Stand vor den Änderungen dieses Tages,
- **vor riskanten Aktionen** wie dem Zusammenführen von Personen, dem Übernehmen eines Änderungspakets oder Vorschlägen einer KI, einer Reparatur unter „Prüfen“ oder dem Zusammenfassen von Orten,
- **wenn ein anderes Programm die Datei geändert hat**, seit Stemmly sie zuletzt gespeichert hat – auch wenn du solche Änderungen überschreibst.

Die Kopien heißen wie deine Datei, ergänzt um Tag und Uhrzeit, zum Beispiel `wegener.ged__2026-12-20_0912.ged`. Es sind gewöhnliche GEDCOM-Dateien, die jedes Stammbaum-Programm öffnet.

Damit der Ordner nicht endlos wächst, dünnt Stemmly ältere Kopien aus: Die Kopien der letzten sieben Tage mit Änderungen bleiben, davor je eine pro Woche für vier Wochen und je eine pro Monat für ein Jahr.

### Der Wächter gegen Datenverlust

Fehlen beim Speichern auf einmal viele Einträge – etwa ein Großteil der Personen –, fragt Stemmly vorher nach. Speicherst du trotzdem, entsteht eine **geschützte Kopie** des bisherigen Stands. Geschützte Kopien (im Namen `__keep`) löscht Stemmly nie von selbst.

### Einen früheren Stand zurückholen

Unter **Weitere Aktionen (⋯) → Sicherungen…** siehst du alle Kopien deiner Datei mit Zeitpunkt und Größe. Wählst du eine aus, zeigt Stemmly, wie viele Personen sie enthält und was sich seitdem geändert hat. Dann kannst du:

- **Als Kopie öffnen** – den früheren Stand ansehen, ohne deine Datei zu ändern. „Speichern“ legt dann eine neue Datei an.
- **Wiederherstellen** – deine Datei durch diesen Stand ersetzen. Der aktuelle Stand wird vorher als geschützte Kopie gesichert, du kannst also jederzeit zurück.

Über **Ordner zeigen** öffnest du den Ordner `Stemmly-Backups` im Dateimanager, über **Alle löschen…** entfernst du alle Kopien dieser Datei.

### Abschalten

In den **Einstellungen** unter **Sicherungen** lassen sich die automatischen Kopien ausschalten. Das empfehlen wir nicht: Danach sichert Stemmly nur noch, wenn du Änderungen eines anderen Programms überschreibst.

> Die Kopien liegen auf demselben Datenträger wie dein Stammbaum. Sie helfen bei einem Versehen – aber nicht, wenn der Rechner kaputtgeht oder verloren geht. Dafür brauchst du zusätzlich eine Sicherung wie im nächsten Abschnitt.

> **Datenschutz:** Die Kopien enthalten alle Angaben, auch zu lebenden Personen. Löschst du Angaben auf Wunsch einer Person, lösch auch die Sicherungen. Liegt dein Stammbaum in einem Cloud-Ordner (zum Beispiel Dropbox oder OneDrive), werden die Kopien mit hochgeladen.

Fotos im Ordner `medien` sind in diesen Kopien nicht enthalten – sie sichert die vollständige Sicherung unten.

Ältere Fassungen von Stemmly haben Sicherungen mit der Endung `.bak` neben der Datei angelegt (`.bak`, `.bak.1` …). Neue entstehen nicht mehr; die vorhandenen kannst du löschen, sobald du sie nicht mehr brauchst.

## Eine vollständige Sicherung anlegen

Kopiere den ganzen Ordner mit deinem Stammbaum – also die `.ged`-Datei, den Ordner `medien`, die Begleitdatei und den Ordner `Stemmly-Backups`. Das ist schon die komplette Sicherung.

1. Speichere in Stemmly (Strg+S) und schließ die Datei.
2. Kopiere den Ordner auf einen USB-Stick oder eine externe Festplatte.
3. Wiederhole das regelmäßig, zum Beispiel nach jedem größeren Arbeitstag am Stammbaum.

> Tipp: Leg deinen Stammbaum in einen eigenen Ordner, zum Beispiel „Stammbaum“ in deinen Dokumenten. Dann ist alles beisammen, und du kopierst nichts Überflüssiges mit.

Zum Wiederherstellen kopierst du den Ordner zurück und öffnest die `.ged`-Datei mit **Datei öffnen**.

## Auf einen neuen Rechner umziehen

Genauso einfach: Installiere Stemmly auf dem neuen Rechner, kopiere den Ordner hinüber und öffne die `.ged`-Datei.

## Du bist nicht an Stemmly gebunden

Die `.ged`-Datei ist eine GEDCOM-Datei. GEDCOM ist ein offener Standard, den praktisch jedes Stammbaum-Programm lesen kann. Stemmly arbeitet direkt mit dieser Datei und speichert verlustfrei: Angaben aus anderen Programmen, die Stemmly nicht kennt, bleiben erhalten. Möchtest du eines Tages wechseln, nimmst du deine Datei einfach mit.

Es gibt kein Benutzerkonto, und Stemmly überträgt deinen Stammbaum nirgendwohin. Mehr dazu steht unter [Datenschutz](/privacy).

Wie geht es weiter? Gib eine [Kopie mit Schutz lebender Personen](/help/share-a-copy) weiter oder tausch Funde [mit der Familie](/help/share-with-family) aus.
