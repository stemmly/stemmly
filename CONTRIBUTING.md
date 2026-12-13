# Mitmachen / Contributing

[Deutsch](#deutsch) · [English](#english)

## Deutsch

Danke, dass du Stemmly verbessern möchtest! Fehlerberichte, Ideen,
Übersetzungen und Code sind willkommen — auf Deutsch oder Englisch. Es gilt
der [Verhaltenskodex](CODE_OF_CONDUCT.md).

### Grundregeln

- **Keine echten Personendaten.** Nicht in Code, Tests, Issues oder
  Screenshots. Zum Testen gibt es die erfundene Musterfamilie
  (`testdata/musterfamilie.ged`).
- **GEDCOM ist die Quelle der Wahrheit.** Unveränderte Datensätze bleiben beim
  Speichern byte-identisch; unbekannte Tags anderer Programme bleiben erhalten.
- **Logik gehört nach `packages/gedcom-core`** — mit Unit-Tests. Die
  Oberfläche (`src/`) ist für Desktop und Web gemeinsam.
- **Zweisprachig:** Neue sichtbare Texte kommen in die Kataloge
  (`src/lib/i18n/`, Deutsch und Englisch) — siehe
  [`docs/entwicklung.md`](docs/entwicklung.md#zweisprachigkeit-deutschenglisch).
- **Lizenz:** Beiträge stehen unter Apache-2.0 (siehe `LICENSE`, Abschnitt 5).
  Code aus GPL-Programmen (z. B. Gramps) bitte nicht übernehmen — Ideen und
  Spezifikationen ja.

### Entwicklung

```bash
npm install
npm run desktop:dev      # Desktop-App (braucht Rust, siehe apps/desktop/README.md)
npm run check            # Typprüfung
npm test                 # Unit-Tests
```

Browser-Tests (Playwright), Server und weitere Details:
[`docs/entwicklung.md`](docs/entwicklung.md).

### Pull Requests

Kleine, abgeschlossene Änderungen lassen sich am besten prüfen. Bei größeren
Vorhaben bitte vorher ein Issue öffnen. Die Checkliste in der PR-Vorlage
hilft. Ändert sich für Anwender etwas Sichtbares, gehört ein Satz dazu in
`CHANGELOG.md` und `CHANGELOG.en.md` (Abschnitt „Unveröffentlicht“ bzw.
„Unreleased“).

## English

Thank you for helping to improve Stemmly! Bug reports, ideas, translations and
code are welcome — in English or German. Please follow our
[Code of Conduct](CODE_OF_CONDUCT.md).

### Ground rules

- **No real personal data** in code, tests, issues or screenshots. Use the
  fictional sample family (`testdata/musterfamilie.ged`).
- **GEDCOM is the source of truth.** Unchanged records stay byte-identical on
  save; unknown tags from other programs are preserved.
- **Logic belongs in `packages/gedcom-core`**, with unit tests. The UI
  (`src/`) is shared by desktop and web.
- **Bilingual:** New UI texts go into the catalogs (`src/lib/i18n/`, German
  and English); a text missing in English fails `npm run check`.
- **License:** Contributions are licensed under Apache-2.0 (see `LICENSE`,
  section 5). Please do not copy code from GPL programs (e.g. Gramps); ideas
  and specifications are fine.

### Development

```bash
npm install
npm run desktop:dev      # desktop app (needs Rust, see apps/desktop/README.md)
npm run check            # type check
npm test                 # unit tests
```

Browser tests (Playwright), server and more (German):
[`docs/entwicklung.md`](docs/entwicklung.md).

### Pull requests

Small, self-contained changes are easiest to review. For larger changes,
please open an issue first. The checklist in the PR template helps. If
something visible changes for users, add a sentence to `CHANGELOG.md` and
`CHANGELOG.en.md` (section “Unveröffentlicht” / “Unreleased”).
