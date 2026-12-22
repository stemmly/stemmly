# Austausch in der Familie

Verwandte tauschen Funde über eine Datei aus — ohne Konto, ohne Server. Die
eine Seite wählt aus, was sie schickt; die andere sieht jede Angabe einzeln
und entscheidet, was sie in den eigenen Stammbaum übernimmt.

## Ablauf

1. **Funde senden** (Bereich „Familie“): Empfänger und eigenen Namen
   eintragen, Umfang wählen (Geändertes seit dem letzten Austausch, eine
   Person mit Vor- und Nachfahren, ein gespeicherter Filter, alles),
   festlegen, wie lebende Personen mitgehen (als Platzhalter, gar nicht, mit
   allen Angaben), Nachricht schreiben. Stemmly erzeugt eine Datei
   `Stemmly <Name> <Datum>.stemmly`.
2. Die Datei geht per E-Mail, Messenger oder USB-Stick an die Verwandten.
   „Per E-Mail senden“ speichert die Datei, öffnet eine vorbereitete
   Nachricht im Mailprogramm und zeigt die Datei im Dateimanager — anhängen
   muss man sie selbst.
3. **Paket öffnen** (Doppelklick, ins Fenster ziehen oder im Bereich
   „Familie“): Stemmly vergleicht das Paket mit dem offenen Stammbaum.
   - **Zuordnung:** Personen werden über ihre Kennung wiedererkannt, sonst
     über Namen und Lebensdaten. Unsichere Fälle fragt Stemmly nach („Ist das
     dieselbe Person?“). Ein „Nein“ merkt sich Stemmly.
   - **Vorschau:** neue Personen, Ergänzungen und Abweichungen, je Angabe mit
     Häkchen. Bei Abweichungen: meine behalten, die aus dem Paket übernehmen
     oder (bei Ereignissen) beide behalten.
   - **Übernehmen:** eine einzige, mit Strg+Z rückgängig machbare Änderung.
     Gespeichert wird wie immer erst durch den Nutzer (mit Sicherungskopie).
4. Übernommene Angaben erhalten auf Wunsch die Quelle
   „Mitteilung von <Absender>“ mit dem Datum des Pakets.

Geschichten (siehe `funktionen.md`) gehen als Notizen mit; ihre Fotos liegen
dem Paket bei, und die Bildverweise im Text werden beim Übernehmen auf die
gespeicherten Dateien umgestellt. Aufgaben („Aufgabe: …“) bleiben beim
Absender.

Grundsätze: Es wird nur übernommen, was in der Vorschau steht und angenommen
wurde. Nichts Eigenes geht verloren. Dass im Paket etwas fehlt, ist kein
Vorschlag zum Löschen.

## Wiedererkennen von Personen

- Jeder Datensatz bekommt beim ersten Senden eine Kennung (`_UID`, 32
  Hex-Zeichen). Vorhandene Kennungen (MyHeritage, Legacy, RootsMagic …)
  bleiben unverändert.
- Wird eine Person ohne gemeinsame Kennung zugeordnet (über Namen und Daten
  oder durch die Antwort des Nutzers), merkt sich der eigene Datensatz die
  fremde Kennung als weitere `_UID`-Zeile. Beim nächsten Austausch — in
  beide Richtungen — ist die Zuordnung dann sicher.
- Ohne Kennung zählt dieselbe Bewertung wie bei der Duplikatsuche; ein
  Treffer gilt als sicher ab 85 Punkten mit 10 Punkten Vorsprung, oder wenn
  ein bereits zugeordneter Elternteil, Partner oder ein Kind ihn bestätigt.
- Entscheidungen „nicht dieselbe Person“, Kontakte und die Kennungen bereits
  übernommener Pakete stehen in der Begleitdatei (`<datei>.ged.stemmly.json`,
  Schlüssel `exchange`).

## Paketformat `.stemmly` (Version 1)

Eine ZIP-Datei, angelehnt an GEDZIP:

```
manifest.json     Absender, Datum, Nachricht, Verzeichnis der Medien
tree.ged          die mitgeschickten Datensätze als GEDCOM 5.5.1 (UTF-8)
media/0001-….jpg  Fotos, je mit SHA-256 im Manifest
```

`manifest.json`:

```json
{
  "format": "stemmly-exchange",
  "version": 1,
  "id": "9F0C…",
  "created": "2026-12-13T09:00:00.000Z",
  "app": "Stemmly 0.1.0",
  "sender": { "name": "Anna Wegener", "id": "…Kennung ihres Stammbaums…" },
  "recipient": "Jonas",
  "message": "Schau mal, was ich über Opa Karl gefunden habe.",
  "tree": { "persons": 19, "families": 8 },
  "living": "anonymize",
  "placeholders": ["8F1B18FC…"],
  "media": [{ "path": "medien/karl-1925.jpg", "file": "media/0001-karl-1925.jpg", "sha256": "…", "size": 48211 }]
}
```

- `tree.ged` ist ein vollständiges, gültiges GEDCOM und lässt sich auch mit
  anderen Programmen lesen. Der Kopf der Datei des Absenders (Dateipfad,
  Einsender, Herkunftsprogramm) und seine Aufgaben („Aufgabe: …“) werden
  nicht mitgeschickt.
- `media[].path` ist der `FILE`-Wert in `tree.ged`, `media[].file` der Name
  im Paket.
- `living` sagt, wie lebende Personen behandelt wurden; `placeholders` nennt
  die Kennungen der Personen, die nur als Platzhalter („Lebende Person“)
  enthalten sind. Platzhalter bringen keine Angaben mit; sie verbinden nur
  die übrigen Personen und werden ausschließlich über die Kennung zugeordnet.
- Sind Lebende geschützt, heißen Dateien, die mit ihnen verknüpft sind oder
  ihren Namen tragen, `medien/datei-<prüfsumme>.<endung>`. Die Prüfsumme
  entsteht aus dem Pfad beim Absender; so erkennt der Empfänger die Datei beim
  nächsten Paket wieder. Sortiert der Absender seine Medien um, kann ein schon
  vorhandenes Foto einmal erneut vorgeschlagen werden.
- Unbekannte Felder werden ignoriert. Ein Paket mit höherer `version` wird
  mit dem Hinweis abgelehnt, Stemmly zu aktualisieren.
- `version` ist 1, mit PDF-Dokumenten 2 (ab Stemmly 1.3). Version 2
  unterscheidet sich nur darin; Pakete ohne PDF bleiben für ältere Programme
  lesbar.

## Sicherheit

Ein Paket kommt aus fremder Hand. Geprüft wird, bevor etwas ausgepackt oder
geschrieben wird (`packages/gedcom-core/src/exchange-package.ts`, Rust:
`read_package`, `import_media_bytes`):

- **Größen:** Paket höchstens 500 MB, entpackt 800 MB, `tree.ged` 64 MB, je
  Foto 40 MB, höchstens 5000 Einträge. Die Größen stehen im ZIP-Verzeichnis
  und werden vor dem Entpacken geprüft.
- **Pfade:** Medien müssen genau `media/<name>` heißen — keine Unterordner,
  kein `..`, keine Laufwerksangaben. Einträge, die das Manifest nicht nennt,
  werden nie ausgepackt. Beim Speichern zählt nur der bereinigte Dateiname;
  das Ziel ist immer der Ordner `medien/` neben dem eigenen Stammbaum, und
  vorhandene Dateien werden nicht überschrieben.
- **Dateitypen:** nur Bilder (JPEG, PNG, GIF, WebP, BMP, TIFF) und PDF; die
  Endung muss zum Dateianfang passen. Kein SVG, kein HTML, keine Programme.
- **Keine fremden Server:** Fotos kommen nur als Dateien aus dem Paket.
  Verweise auf Internetadressen (in Foto-Einträgen oder in Geschichten)
  werden nicht übernommen bzw. nicht geladen — sonst erführe ein fremder
  Server, wann jemand den Stammbaum ansieht.
- **Prüfsummen:** jedes Foto wird gegen sein SHA-256 aus dem Manifest
  geprüft.
- **Inhalt:** Das Manifest wird feldweise gelesen (Längen begrenzt,
  Steuerzeichen entfernt). `tree.ged` muss gültiges UTF-8 sein und wird wie
  jede GEDCOM-Datei eingelesen; nach dem Übernehmen läuft `validate()` —
  schlägt es an, bleibt der eigene Stammbaum unverändert.
- Texte aus dem Paket (Namen, Nachricht) werden in der Oberfläche nur als
  Text angezeigt, nie als HTML.

## Code

| Teil | Ort |
|---|---|
| Kennungen | `packages/gedcom-core/src/uid.ts` |
| Paketformat, Prüfungen | `packages/gedcom-core/src/exchange-package.ts` |
| Auswahl, Erstellen | `packages/gedcom-core/src/exchange-create.ts` |
| Zuordnung | `packages/gedcom-core/src/exchange-match.ts` |
| Vorschau, Übernehmen | `packages/gedcom-core/src/exchange-import.ts` |
| Dienstschicht der Oberfläche | `src/lib/exchange.svelte.ts` |
| Oberfläche | `ExchangeView`, `ExchangeSendDialog`, `ExchangeReview` |
| Tests | `exchange.test.ts` (Kern), `npm run smoke:exchange` (Ablauf) |
