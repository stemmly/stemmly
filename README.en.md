# Stemmly

**Your family history. On your device.**

[Deutsch](README.md) · [English](README.en.md)

Stemmly is a free family tree program for Windows, macOS and Linux. It opens
GEDCOM files from MyHeritage, Ancestry, Gramps and other programs, shows
family tree, pedigree, fan chart and map, and helps with your research — no
account, no cloud. Your data stays on your computer.

> **Status:** in development, no release yet.
> Roadmap to 1.0 (German): [`PLAN-RELEASE.md`](PLAN-RELEASE.md).
> The app is available in German and English; the language follows your
> system and can be switched in the settings.

## What Stemmly does

- **Get started:** start a new family tree (“begin with yourself”), open a
  GEDCOM or Gramps file, or explore the sample family; light and dark
  appearance, adjustable text size, full keyboard use (command palette
  with Ctrl+K)
- **View:** interactive family tree (ancestors and descendants), pedigree
  chart, fan chart, person list, family places on a map, statistics and
  anniversaries
- **Tell:** write down stories and memories about people and families, with
  photos — they appear in reports and travel with the family exchange
- **Move:** a migration assistant brings you over from MyHeritage, Ancestry
  or Gramps and saves your photos while the links still work
- **Edit:** people, names, events, relationships, photos, notes and sources;
  undo and redo
- **Research:** find inconsistent dates and research gaps, merge duplicates,
  clean up places and locate them with an offline gazetteer, calculate
  relationships, filters, tasks and tags
- **Output:** PDF and posters, ancestor list (Ahnentafel numbering),
  descendant list, family group sheet, website export
- **Share:** send your findings to relatives as a file — they see every
  piece of information on its own and decide what to add
  ([how the exchange works, in German](docs/austausch.md)); export with
  living people anonymized
- **Lossless:** Stemmly only changes what you change. Unknown data from other
  programs is preserved; backups before every overwrite

## Your data

- No sign-up, no cloud, no ads, no tracking.
- Stemmly works directly with your GEDCOM file — the open standard that
  virtually every genealogy program can read. You are never locked in.
- To edit a tree together online, you can host the Stemmly server yourself
  ([`apps/server`](apps/server/README.md)).

## Installation

Downloads will be available under
[Releases](https://github.com/stemmly/stemmly/releases) with the first
version. Until then you can build the app yourself:
[`apps/desktop/README.md`](apps/desktop/README.md).

## Contributing

Bug reports, ideas, translations and code are welcome — see
[`CONTRIBUTING.md`](CONTRIBUTING.md). Developer documentation (German):
[`docs/entwicklung.md`](docs/entwicklung.md).

```bash
npm install
npm run desktop:dev      # start the desktop app (needs Rust, see apps/desktop)
npm test                 # unit tests
```

A fictional **sample family** (`testdata/musterfamilie.ged`) is included for
trying things out and for tests — real personal data never belongs in the
repository.

## License

Apache License 2.0 — see [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
Place data: [GeoNames](https://www.geonames.org/) (CC BY 4.0), country
borders: [Natural Earth](https://www.naturalearthdata.com/) (public domain).
Dependency licenses: [`THIRD-PARTY-LICENSES.md`](THIRD-PARTY-LICENSES.md).
