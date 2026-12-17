---
title: "Erweiterte Einstellungen"
summary: "Forschungsländer, eigene Suchziele, eigene Anweisungen und Aufgaben für die KI, Feineinstellungen – und alles als Datei teilen."
order: 13
---

Stemmly ist so eingestellt, dass du sofort loslegen kannst. Wer tiefer einsteigen will, schaltet die erweiterten Einstellungen ein und passt die Recherche und die KI an die eigene Forschung an.

## Einschalten

1. Öffne unten in der Seitenleiste **Einstellungen**.
2. Setz im Bereich **Allgemein** das Häkchen bei **Erweiterte Einstellungen anzeigen**.

Jetzt gibt es oben den Bereich **Erweitert**. Was du dort änderst, ist mit **geändert** markiert und lässt sich mit **Zurücksetzen** zurücknehmen. Schaltest du die erweiterten Einstellungen wieder aus, verhält sich Stemmly wie vorher; deine Werte bleiben aber gespeichert.

## Forschungsländer

Unter **Forschungsländer** wählst du die Länder, in denen deine Vorfahren gelebt haben, zum Beispiel Deutschland und Polen. Das Globus-Menü **Im Internet suchen** zeigt dann nur Angebote für diese Länder und die weltweiten, die passenden zuerst. Einzelne Angebote schaltest du im Bereich **Recherche** trotzdem ein oder aus.

## Eigene Suchziele

Kennst du eine Seite, die Stemmly nicht anbietet – etwa die Datenbank eines Vereins oder ein Stadtarchiv –, legst du sie unter **Eigene Suchziele** an:

1. Klick auf **Suchziel hinzufügen** und gib einen Namen ein.
2. Such auf der Seite einmal nach einem beliebigen Namen und kopiere die Adresse der Ergebnisseite.
3. Füg sie als **Suchadresse** ein und ersetze den Namen durch `{surname}`, den Vornamen durch `{given}`, ein Jahr durch `{birthYear}`. Alle Platzhalter stehen unter **Platzhalter**.
4. Darunter zeigt Stemmly, welche Adresse sich für die Beispielperson Karl Wegener ergibt.

Das neue Ziel steht im Globus-Menü nach den eingebauten. Beim ersten Öffnen fragt Stemmly, ob Suchen an diese Seite gehen dürfen – dabei erfährt die Seite Name, Lebensjahre und Orte der Person. Für Personen, die vermutlich noch leben, gibt es wie immer keine Suche.

## Anweisungen für die KI

Diese Einstellungen gelten für alle drei Wege der [KI-Unterstützung](/help/ai-research): beim Kopieren in einen Chat, beim direkten Fragen und für KI-Programme wie Claude Desktop.

- **Eigene Hinweise** stehen in jeder Anfrage nach den festen Regeln, zum Beispiel: „Ich forsche vor allem in Oberhessen; bevorzuge die Archive in Darmstadt und Marburg.“
- **Aufgabentexte** ersetzen den eingebauten Text einer Aufgabe. `{name}` steht für die Person.
- **Eigene Aufgaben** erscheinen im Dialog **Mit KI recherchieren** neben den eingebauten, etwa „Auswanderung prüfen“. **Verhält sich wie** legt fest, ob die KI im Internet suchen darf (wie beim Rechercheplan) oder ein Bild bekommt (wie beim Transkribieren).

Das Antwortformat und der Schutz lebender Personen lassen sich nicht ändern: Stemmly anonymisiert Lebende im Auszug selbst, und Vorschläge prüfst du immer einzeln.

## Feineinstellungen für Claude

Wenn du Claude mit einem eigenen Schlüssel direkt fragst, stellst du hier ein:

- **Denkaufwand** – gering ist schnell und günstig, sehr hoch gründlicher und teurer. „Automatisch“ wählt je nach Aufgabe.
- **Internetsuchen beim Rechercheplan** – wie oft Claude höchstens sucht; 0 schaltet die Suche ab.
- **Nur auf den Seiten der Suchziele suchen** – Claude sucht dann nur auf den Seiten, die im Globus-Menü eingeschaltet sind, eigene Suchziele eingeschlossen.
- **Warnen ab geschätzten Kosten** – Stemmly weist vor dem Senden darauf hin, wenn eine Anfrage voraussichtlich teurer wird.

## Werkzeuge für KI-Programme

Unter **Werkzeuge für KI-Programme (MCP)** schaltest du einzelne Werkzeuge ab. Ohne **Änderungen vorschlagen** kann ein KI-Programm deinen Stammbaum nur lesen; ohne **Fotos lesen** sieht es keine Bilder.

## Einstellungen teilen

Mit **Exportieren …** speicherst du Forschungsländer, Suchziele, KI-Anweisungen, Anbieter, Modelle und Feineinstellungen in einer Datei. Mit **Importieren …** übernimmt jemand anderes sie, etwa in der Familie oder im Verein. API-Schlüssel sind nie in der Datei. **Alle erweiterten Einstellungen zurücksetzen** stellt die Vorgaben wieder her.
