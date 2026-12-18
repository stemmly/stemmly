# Stemmly

**Your family history. On your device.**

[Deutsch](README.md) · [English](README.en.md)

Stemmly is a free family tree program for Windows, macOS and Linux. It opens
GEDCOM files from MyHeritage, Ancestry, Gramps and other programs, shows
family tree, pedigree, fan chart and map, and helps with your research — no
account, no cloud. Your data stays on your computer.

**[Download](https://stemmly.app/en/download/)** ·
[Try it in your browser](https://stemmly.app/demo/?lang=en) ·
[Website](https://stemmly.app/en/) ·
[Help](https://stemmly.app/en/help/)

![The sample family's tree in Stemmly: ancestors and descendants of Jonas Wegener](apps/website/src/assets/screenshots/en/tree.png)

<p>
  <img src="apps/website/src/assets/screenshots/en/person.png" width="49%" alt="The person list with one person's details: events, parents and family">
  <img src="apps/website/src/assets/screenshots/en/map.png" width="49%" alt="The family's places on the map">
</p>

> **Version 1.0 is here** – for Windows, macOS and Linux, in German and
> English (the language follows your system and can be switched in the
> settings). What changes from version to version is listed in
> [`CHANGELOG.en.md`](CHANGELOG.en.md); what comes next (in German) in
> [`PLAN-ERWEITERUNGEN.md`](PLAN-ERWEITERUNGEN.md).

## What Stemmly does

- **Get started:** start a new family tree (“begin with yourself”), open a
  GEDCOM or Gramps file, or explore the sample family; light and dark
  appearance, adjustable text size, full keyboard use (command palette
  with Ctrl+K)
- **View:** interactive family tree (ancestors and descendants), pedigree
  chart, fan chart, person list, family places on a map, timeline,
  statistics and anniversaries
- **Tell:** write down stories and memories about people and families, with
  photos — they appear in reports and travel with the family exchange; tag
  people in group photos
- **Move:** a moving assistant brings you over from MyHeritage, Ancestry
  or Gramps and saves your photos while the links still work
- **Edit:** people, names, events, relationships, photos, notes and sources;
  undo and redo
- **Research:** find inconsistent dates and research gaps, merge duplicates,
  clean up places and locate them with an offline gazetteer, calculate
  relationships, filters, tasks and tags; search archives and databases
  online with one click; optional help from an AI of your choice (including
  one running on your own computer) — living people stay protected, and you
  review every suggestion yourself
- **Output:** PDF and posters, a family chronicle as a print-ready book,
  ancestor list (Ahnentafel numbering), descendant list, family group sheet,
  website export
- **Share:** send your findings to relatives as a file — they see every
  piece of information on its own and decide what to add
  ([how the exchange works, in German](docs/austausch.md)); export with
  living people anonymized
- **Lossless:** Stemmly only changes what you change. Unknown data from other
  programs is preserved; backups before every overwrite. Also opens
  GEDCOM 7 and GEDZIP files and exports copies in these formats

## Your data

- No sign-up, no cloud, no ads, no tracking.
- Stemmly works directly with your GEDCOM file — the open standard that
  virtually every genealogy program can read. You are never locked in.
- To edit a tree together online, you can host the Stemmly server yourself
  ([`apps/server`](apps/server/README.md)).

## Installation

The easiest way is the [download page](https://stemmly.app/en/download/) – it
detects your system. All installers are also available under
[Releases](https://github.com/stemmly/stemmly/releases); a step-by-step guide
is in the [help](https://stemmly.app/en/help/install/).

| System | File | Note |
|---|---|---|
| Windows 10/11 | `Stemmly_…_x64-setup.exe` | Installs without administrator rights. |
| macOS 13.3 or later | `Stemmly_…_universal.dmg` | For Intel and Apple processors. |
| Linux | `Stemmly_…_amd64.AppImage` | Make it executable and run it; updates itself. |
| Linux (Debian, Ubuntu, Mint) | `Stemmly_…_amd64.deb` | |
| Linux (Fedora, openSUSE) | `Stemmly-…x86_64.rpm` | |

**Warning on first start:** the installers are not yet registered with
Microsoft and Apple. Windows shows “Windows protected your PC” – continue
with *More info → Run anyway*. macOS reports an unverified developer –
continue via *System Settings → Privacy & Security → Open Anyway*. You can
check that a file is unchanged with `SHA256SUMS` from the release.

**Updates:** Stemmly tells you about new versions and installs them itself if
you want (Windows, macOS, AppImage). To do this, the app asks GitHub for the
latest version on startup – you can turn this off in the settings. What has
changed is listed in [`CHANGELOG.en.md`](CHANGELOG.en.md).

## How Stemmly is made

Stemmly is a **vibe-coding project**: the program code, tests, documentation and
website texts are written by [Claude Code](https://claude.com/product/claude-code),
an AI assistant from Anthropic. I, Nico Hilgert, decide what Stemmly should do,
approve every change before it is published, and use the program myself for my
family history research.

To keep the result reliable, several hundred tests run automatically on every
change, for example for reading and writing GEDCOM files; before a release,
browser tests of the user interface are added. If you still find a bug, please
report it. Contributions are welcome, with or without AI.

This is separate from the AI feature *in* Stemmly: it stays switched off until
you turn it on yourself, and it only works with a provider of your choice.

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
