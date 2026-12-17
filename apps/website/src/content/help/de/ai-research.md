---
title: "Mit KI recherchieren"
summary: "Rechercheplan, Lesehilfe für Urkunden und Lebensgeschichten – mit einem KI-Chat, einem eigenen API-Schlüssel (z. B. für Claude) oder aus KI-Programmen wie Claude Desktop."
order: 12
---

Eine KI kann dir helfen, alte Handschrift zu lesen, die nächsten Rechercheschritte zu planen oder eine Lebensgeschichte zu entwerfen. Stemmly gibt ihr dafür einen Auszug zur Person – und nimmt ihre Vorschläge so entgegen wie ein Änderungspaket aus der Familie: Du prüfst jeden einzeln.

## Einschalten

1. Öffne unten in der Seitenleiste **Einstellungen**.
2. Wechsle zum Bereich **KI** und setz das Häkchen bei **KI-Unterstützung anzeigen**.

Danach findest du bei jeder Person unter **Weitere Aktionen** den Eintrag **Mit KI recherchieren…**.

## Weg 1: über einen KI-Chat deiner Wahl

1. Öffne eine Person, zum Beispiel Karl Wegener, und wähle **Mit KI recherchieren…**.
2. Wähle, was die KI tun soll: **Rechercheplan**, **Unstimmigkeiten erklären**, **Lebensgeschichte entwerfen** oder **Dokument transkribieren**.
3. Klick auf **In die Zwischenablage kopieren** und füge den Text in einen KI-Chat ein, zum Beispiel Claude oder ChatGPT. Beim Transkribieren hängst du dort das Foto der Urkunde an.
4. Kopiere die ganze Antwort der KI und füge sie unter **Antwort der KI hier einfügen** ein.
5. Klick auf **Vorschläge prüfen**. Die Vorschläge erscheinen wie ein Paket aus der Familie; du nimmst an, was stimmt.

## Weg 2: KI direkt fragen (eigener Schlüssel)

Mit einem eigenen API-Schlüssel fragt Stemmly die KI direkt, ohne Umweg über einen Chat. Zur Wahl stehen **Anthropic (Claude)**, **OpenAI**, **Google (Gemini)**, **Mistral AI** und **Anderer Dienst (OpenAI-kompatibel)** – etwa OpenRouter oder eine KI, die auf deinem eigenen Rechner läuft (Ollama, LM Studio).

1. Wähle unter **Einstellungen → KI** den **Anbieter**, zum Beispiel Anthropic (Claude).
2. Lege dort einen API-Schlüssel an (der Link steht in den Einstellungen), füge ihn ein und klick auf **Schlüssel speichern**. Er liegt dann im Schlüsselbund deines Rechners.
3. Wähle das **Modell**. Bei Claude ist Claude Opus 5.5 vorgewählt; bei anderen Anbietern zeigt **Modelle laden**, welche dein Schlüssel nutzen darf.
4. Im Dialog **Mit KI recherchieren** steht jetzt zum Beispiel **Claude fragen**. Vor dem Senden zeigt Stemmly, was übertragen wird – bei Claude auch, was die Anfrage ungefähr kostet.

Beim Rechercheplan darf Claude im Internet suchen und nennt seine Quellen. Andere Anbieter erstellen den Plan aus dem Wissen des Modells.

**Eine KI auf dem eigenen Rechner:** Wähle **Anderer Dienst (OpenAI-kompatibel)** und gib die Adresse ein, bei Ollama zum Beispiel `http://localhost:11434/v1`. Ein Schlüssel ist dafür meist nicht nötig. Stemmly fragt einmal nach, ob Anfragen an diese Adresse gehen dürfen. Die Angaben verlassen deinen Rechner dann nicht.

## Weg 3: aus KI-Programmen wie Claude Desktop

KI-Programme, die das offene Model Context Protocol (MCP) beherrschen, können den geöffneten Stammbaum lesen und Änderungen vorschlagen.

1. Setz unter **Einstellungen → KI** das Häkchen bei **Zugriff für KI-Programme erlauben**.
2. Für Claude Desktop: Klick auf **Erweiterung für Claude Desktop speichern…** und öffne die gespeicherte Datei mit einem Doppelklick – Claude Desktop installiert sie.
3. Für andere MCP-Programme: Klick auf **Andere MCP-Programme einrichten** und kopiere den angezeigten Eintrag in die MCP-Einstellungen des Programms. Dafür muss Node.js installiert sein.
4. Solange Stemmly läuft, kann das Programm den geöffneten Stammbaum lesen und Änderungen vorschlagen. Die Vorschläge erscheinen in Stemmly zur Prüfung.

Unter **Zuletzt abgerufen** siehst du, was abgefragt wurde.

Eigene Hinweise an die KI, angepasste Aufgabentexte, eigene Aufgaben und Feineinstellungen wie die Zahl der Internetsuchen findest du in den [erweiterten Einstellungen](/help/advanced-settings).

## Was die KI erfährt – und was nicht

- Lebende Personen sind in jedem Auszug anonymisiert. Für eine Person, die vermutlich noch lebt, gibt Stemmly gar keinen Auszug heraus.
- Nichts kommt ungeprüft in deinen Stammbaum. Was du übernimmst, erhält die Quelle **KI-Vorschlag (ungeprüft)** – prüfe es am Original.
- KIs irren sich, gerade bei alter Handschrift. Behandle ihre Antworten als Lesehilfe und Hinweis, nicht als Beleg.

Wie geht es weiter? Gefundene Quellen trägst du am besten gleich mit Fundstelle ein, und neue Erkenntnisse kannst du als [Geschichte](/help/stories) festhalten.
