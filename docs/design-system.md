# Design-System

Wie die Oberfläche von Stemmly aufgebaut ist und welche Regeln für neue
Ansichten gelten. Ziel: ein ruhiges, einheitliches Programm, das normale
Anwender ohne Anleitung bedienen können — in heller und dunkler Darstellung,
mit Tastatur und mit ausreichendem Kontrast (WCAG 2.1 AA).

## Aufbau der Oberfläche

```
┌───────────┬──────────────────────────────────────────────┐
│ Stemmly   │ Start · Datei · Suche (Strg+K)   ↶ ↷ Speichern │  Kopfzeile (Topbar)
│           ├──────────────────────────────────────────────┤
│ Stammbaum │ Hinweise (Importbericht, externe Änderung …)  │
│ Personen  ├───────────────────────────────┬──────────────┤
│ Karte     │                               │              │
│ WERKZEUGE │           Ansicht             │  Person      │
│ Prüfen    │                               │  (Details /  │
│ Quellen   │                               │  Bearbeiten) │
│ …         │                               │              │
│ Einstell. │                               │              │
└───────────┴───────────────────────────────┴──────────────┘
```

- **Seitenleiste** (`Sidebar.svelte`): drei Hauptbereiche (Stammbaum,
  Personen, Karte), darunter die Werkzeuge (Prüfen, Quellen, Verwandtschaft,
  Statistik, Berichte), unten Einstellungen und „Über Stemmly“. Ahnentafel
  und Fächer sind Darstellungen des Stammbaums und liegen im Umschalter der
  Ansicht (`ChartSwitch.svelte`). Die Leiste lässt sich auf Symbole
  verkleinern; unter 1050 px Fensterbreite geschieht das von selbst.
- **Kopfzeile** (`Topbar.svelte`): Start, Dateiname, Suche, Rückgängig/
  Wiederholen, Speichern (hervorgehoben, solange es Ungespeichertes gibt),
  Exportieren; Seltenes im Menü „Weitere Aktionen“.
- **Befehlspalette** (`CommandPalette.svelte`, Strg+K): findet Personen und
  Befehle in einem Feld. Jede neue übergreifende Aktion gehört auch hierhin.
- **Startbildschirm** (`DesktopStart.svelte`): Neuen Stammbaum beginnen ·
  Datei öffnen · Beispiel-Familie ansehen, darunter „Zuletzt geöffnet“.
- Übergreifende Dialoge öffnet `ui.open(…)` (`src/lib/ui.svelte.ts`);
  gemeinsame Aktionen (Speichern, Schließen …) stehen in
  `src/lib/actions.svelte.ts`.

## Tokens

Alle Farben, Schriftgrößen, Abstände, Radien und Schatten stehen als
CSS-Variablen in `src/app.css`. **Komponenten enthalten keine festen
Farbwerte.** Die dunkle Darstellung überschreibt dieselben Variablen
(`:root[data-theme="dark"]`); gewählt wird sie in den Einstellungen (wie das
System, hell, dunkel — `src/lib/prefs.svelte.ts`).

| Zweck | Token |
|---|---|
| Flächen | `--bg` (Hintergrund), `--panel` (Karten, Leisten), `--panel-2`, `--hover` |
| Linien | `--border`, `--border-strong` (auch Rahmen von Eingabefeldern) |
| Text | `--text`, `--muted` (Nebentext), `--faint` (Platzhalter) |
| Akzent | `--accent` + `--on-accent` (Füllung mit Schrift darauf), `--accent-text` (Schrift, Linien, Fokus), `--accent-soft` (Auswahl) |
| Zustände | `--danger`, `--danger-text`, `--danger-soft` · `--warn-text`, `--warn-soft`, `--warn-border` · `--info-text`, `--info-soft`, `--info-border` |
| Personen | `--male`, `--female`, `--unknown`, `--neutral` (jeweils mit `-border`), `--line` |
| Karte | `--ev-birth`, `--ev-marriage`, `--ev-death`, `--ev-other`, `--map-land`, `--map-border` |
| Schrift | `--fs-xs` 12 · `--fs-sm` 13 · `--fs-md` 14 (Standard) · `--fs-lg` 16 · `--fs-xl` 20 · `--fs-2xl` |
| Abstände | `--sp-1` … `--sp-6` (0,25 · 0,5 · 0,75 · 1 · 1,5 · 2 rem) |
| Form | `--r-sm`, `--r-md`, `--r-lg` · `--shadow-1` (Karten), `--shadow-2` (Dialoge, Menüs) |

`--accent` ist eine **Füllfarbe**. Für grüne Schrift oder Linien immer
`--accent-text` nehmen — in der dunklen Darstellung unterscheiden sich beide.

Die Schriftgröße der Oberfläche (Einstellungen: klein bis sehr groß) skaliert
über `--font-scale` die Grundgröße; deshalb Größen in `rem` angeben, nicht in
`px`.

Der Test `src/lib/design-tokens.test.ts` rechnet für beide Darstellungen den
Kontrast der üblichen Paare nach (Text 4,5 : 1, Bedienelemente 3 : 1). Wer
ein Token ändert oder ein neues Paar verwendet, ergänzt es dort.

## Bausteine

| Baustein | Datei | Verwendung |
|---|---|---|
| Knöpfe | `app.css` | `button` (Standard), `.primary` (eine Hauptaktion je Ansicht/Dialog), `.ghost` (Werkzeugleisten), `.danger` (Löschen), `.icon` (nur Symbol, mit `title` und `aria-label`), `.link` |
| Dialog | `ui/Dialog.svelte` | Titel, Schließen-Knopf, Inhalt, Fußzeile; hält den Tastaturfokus, schließt mit Escape und gibt den Fokus zurück |
| Menü | `ui/Menu.svelte` | seltene Aktionen an einem Knopf; Pfeiltasten, Eingabe, Escape |
| Leerer Zustand | `ui/EmptyState.svelte` | sagt, was hier erscheinen wird, und bietet den nächsten Schritt an |
| Bildmarke | `ui/Logo.svelte` | Quelle: `public/favicon.svg`; App-Icons mit `npm run icons:build` |
| Symbole | `@lucide/svelte` | je Symbol ein Import: `import Pencil from "@lucide/svelte/icons/pencil"` |

## Regeln

1. **Eine Hauptaktion.** Je Ansicht und Dialog ist genau ein Knopf `primary`.
   Im Dialog steht er rechts unten, „Abbrechen“ links daneben, Löschen ganz
   links.
2. **Schrittweise Offenlegung.** Das Häufige ist sofort sichtbar, das Seltene
   liegt hinter „Weitere …“. Ein eingeklappter Abschnitt ist von selbst
   offen, wenn er schon Daten enthält.
3. **Leere Zustände** sind nie einfach leer: Titel, ein Satz, nächster
   Schritt. Wo „leer“ gut ist (keine Unstimmigkeiten), steht das auch so da.
4. **Symbole statt Sonderzeichen.** Keine Pfeile, Häkchen oder Emojis als
   Bedienelemente — Lucide-Symbole, mit Text oder `aria-label`. Genealogische
   Zeichen in Daten (`*`, `†`, `⚭`) bleiben.
5. **Tastatur.** Alles Klickbare ist mit Tab erreichbar und mit Eingabe oder
   Leertaste auslösbar. Der Fokusring kommt aus `app.css`; lokale
   `outline`-Regeln sind nicht nötig.
6. **Nicht nur Farbe.** Zustände (Fehler, Hinweis, Auswahl) tragen
   zusätzlich ein Wort oder Symbol.
7. **Beschriftungen.** Jedes Eingabefeld hat ein `<label>` oder ein
   `aria-label`; Platzhalter ersetzen keine Beschriftung.
8. **Zwei Sprachen.** Jeder Text steht in beiden Katalogen
   (siehe „Zweisprachigkeit“ in `entwicklung.md`).
9. **Ausgaben sind hell.** SVG, PDF und Druck verwenden immer die helle
   Darstellung (`src/lib/svg-export.ts` stellt dafür kurz um).

## Prüfen

```bash
npm run dev:desktop-ui -- --port 1420     # Oberfläche mit nachgebildeter Desktop-Schicht
npm run smoke:shell                       # Gerüst: Start, Assistent, Palette, Einstellungen, Tastatur
npm run smoke:a11y                        # alle Ansichten: Namen, Beschriftungen, Tastaturbedienung
npm run ui:screenshots -- nachher         # Bilder aller Ansichten nach ui-audit/nachher/
THEME=dark npm run ui:screenshots -- dunkel
LOCALE=en npm run ui:screenshots -- englisch
npm test                                  # enthält den Kontrasttest der Tokens
```

Der Ordner `ui-audit/` wird nicht eingecheckt. Für einen Vorher/Nachher-
Vergleich die Bilder vor der Änderung unter einem eigenen Namen aufnehmen.
