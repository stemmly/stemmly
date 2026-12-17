# Releases

Wie aus dem Stand auf `main` eine Version wird, die normale Anwender
installieren können – und wie installierte Apps von ihr erfahren.

Überblick: [README](../README.md) · Entwicklung: [entwicklung.md](entwicklung.md)

## Auf einen Blick

```bash
npm run release -- set 1.2.0     # Version überall setzen, CHANGELOG abschließen
git commit -am "Stemmly 1.2.0"   # Änderungen ansehen, dann committen
git tag v1.2.0 && git push origin main v1.2.0
```

Der Tag startet den Workflow [`release.yml`](../.github/workflows/release.yml):
prüfen → auf drei Systemen bauen und signieren → Update-Liste und Prüfsummen
→ **Release-Entwurf** auf GitHub. Den Entwurf ansehen, die Pakete ausprobieren
und dann von Hand veröffentlichen. Erst ab diesem Moment bieten installierte
Apps das Update an.

## Versionsnummern

Stemmly folgt [Semantic Versioning](https://semver.org/lang/de/): `1.2.3`.

| Stelle | steigt bei | Beispiel |
|---|---|---|
| 1. | großen Umbauten, nach denen etwas anders funktioniert | 1.4.2 → 2.0.0 |
| 2. | neuen Funktionen | 1.4.2 → 1.5.0 |
| 3. | Fehlerkorrekturen | 1.4.2 → 1.4.3 |

Es gibt **eine** Versionsnummer für das ganze Projekt. Sie steht in neun
Dateien (`package.json` der Arbeitsbereiche, `package-lock.json`,
`tauri.conf.json`, `Cargo.toml`, `Cargo.lock`); `npm run release -- set`
ändert alle, `npm run release -- check` (auch in der CI) prüft, dass sie
übereinstimmen. Niemals von Hand in einer einzelnen Datei ändern.

Vorabversionen (`1.0.0-beta.1`) sind möglich: Der Workflow legt sie als
„Pre-release“ an, installierte Apps bekommen sie nicht angeboten, und die
Download-Seite der Homepage zeigt sie nicht (dort steht weiter die letzte
fertige Version bzw. „in Vorbereitung“). In den Linux-Paketen steht die
Vorabversion mit Tilde (`1.0.0~beta.1`), damit sie vor `1.0.0` einsortiert
wird: beim `.rpm` macht das Tauri, beim `.deb` packt
`npm run release -- collect` das Paket neu (braucht `dpkg-deb`).

## Neuerungen (CHANGELOG)

[`CHANGELOG.md`](../CHANGELOG.md) (Deutsch) und
[`CHANGELOG.en.md`](../CHANGELOG.en.md) (Englisch) haben denselben Aufbau.
Jede sichtbare Änderung kommt **mit dem Pull Request** in beide Dateien unter
`## [Unveröffentlicht]` bzw. `## [Unreleased]` – in Worten, die Anwender
verstehen („Fotos lassen sich jetzt drehen“, nicht „Refactoring MediaStore“).

`npm run release -- set <version>` macht daraus den Abschnitt der Version mit
Datum. Der Text beider Abschnitte wird der Text des GitHub-Releases
(`npm run release -- notes` zeigt ihn vorab). Die App selbst verlinkt aus dem
Update-Hinweis („Was ist neu?“) auf diese Release-Seite.

## Was der Workflow baut

| System | Pakete | Selbst-Update |
|---|---|---|
| Windows 10/11 (x64) | `…_x64-setup.exe` (Installer, ohne Administratorrechte) | ja |
| macOS ab 13.3 (Intel + Apple Silicon) | `…_universal.dmg`, dazu `…_universal.app.tar.gz` für Updates | ja |
| Linux (x64) | `…_amd64.AppImage` | ja |
| | `…_amd64.deb`, `…x86_64.rpm` | nein: Hinweis, Installation von Hand |

Dazu `latest.json` (Update-Liste), je Update-Paket eine `.sig`-Datei und
`SHA256SUMS` (Prüfsummen aller Dateien).

**Herkunftsnachweis:** Bei einem Release (Tag) erzeugt der Job „Update-Liste,
Prüfsummen und Herkunftsnachweis“ für jede Datei eine Artifact Attestation
(`actions/attest-build-provenance`, SLSA-Provenance, signiert über Sigstore).
Sie belegt, aus welchem Commit und in welchem Workflow-Lauf die Datei
entstand; die Nachweise stehen unter *Attestations* im Repository. Prüfen:

```bash
gh attestation verify Stemmly_1.0.0_x64-setup.exe -R stemmly/stemmly
```

Probe-Builds (von Hand gestartet) erzeugen keine Nachweise.

Probe-Build ohne Release: Workflow „Release“ auf GitHub von Hand starten
(*Run workflow*). Die Pakete liegen dann 14 Tage als Artefakt am Lauf.

Lokal bauen (nur das eigene System):

```bash
npm run desktop:build                       # ohne Update-Pakete
cd apps/desktop && TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/stemmly-updater.key)" \
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" npx tauri build --config src-tauri/tauri.release.conf.json
npm run release -- collect --out /tmp/stemmly-release
npm run release -- manifest --dir /tmp/stemmly-release --partial
```

## Updates in der App

Die App fragt beim Start (abschaltbar in den Einstellungen) nach
`https://github.com/stemmly/stemmly/releases/latest/download/latest.json`.
Steht dort eine höhere Version, erscheint ein Hinweis. Geladen wird erst auf
Knopfdruck, neu gestartet erst nach dem Speichern.

- „Latest“ ist bei GitHub das neueste **veröffentlichte** Release, das kein
  Entwurf und kein Pre-release ist. Ein Release zurückzuziehen heißt also: es
  löschen oder zum Pre-release machen.
- Wie eine Installation aktualisiert wird, entscheidet
  [`update.rs`](../apps/desktop/src-tauri/src/update.rs): Installer, macOS-App
  und AppImage ersetzen sich selbst; `.deb`/`.rpm` zeigen nur den Hinweis;
  Flatpak und Snap fragen gar nicht (dort aktualisiert der Paketmanager).
- Getestet wird der Ablauf ohne echtes Update mit `npm run smoke:update`.

### Der Signierschlüssel für Updates

Jedes Update-Paket ist mit einem eigenen Schlüssel signiert (minisign). Der
öffentliche Teil steht in `tauri.conf.json` (`plugins.updater.pubkey`) und
damit in jeder installierten App; sie spielt nur ein, was zu ihm passt. Das
schützt auch dann, wenn jemand die Dateien eines Releases austauschen könnte.

- Der **private Schlüssel** liegt nicht im Repository, sondern beim
  Maintainer (`~/.tauri/stemmly-updater.key`) und als GitHub-Secret
  `TAURI_SIGNING_PRIVATE_KEY` (Inhalt der Datei). Hat der Schlüssel ein
  Passwort: zusätzlich `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
- **Sicherung:** Geht der Schlüssel verloren, kann keine installierte App mehr
  aktualisiert werden – alle müssten die neue Version von Hand installieren.
  Deshalb an einem zweiten Ort aufbewahren (Passwortmanager, verschlüsselter
  Datenträger).
- **Vor dem ersten öffentlichen Release** lässt sich der Schlüssel noch
  gefahrlos ersetzen: `npx tauri signer generate -w ~/.tauri/stemmly-updater.key`
  (dann mit Passwort), neuen öffentlichen Schlüssel in `tauri.conf.json`
  eintragen, Secret erneuern. Danach nicht mehr.

## Code-Signierung der Betriebssysteme

Unabhängig von der Update-Signatur prüfen Windows und macOS, von wem ein
Programm stammt. Ohne Signatur warnen beide beim ersten Start.

### macOS (Apple Developer Program, 99 USD im Jahr)

Ohne Zertifikat signiert der Workflow nur „ad hoc“. Dann meldet macOS, die
App stamme von einem nicht verifizierten Entwickler; öffnen lässt sie sich
über *Systemeinstellungen → Datenschutz & Sicherheit → Dennoch öffnen*.

Mit Mitgliedschaft: Zertifikat „Developer ID Application“ anlegen, als `.p12`
exportieren und diese Secrets setzen – der Workflow signiert und notarisiert
dann von selbst:

| Secret | Inhalt |
|---|---|
| `APPLE_CERTIFICATE` | `.p12`-Datei, Base64-kodiert (`base64 -i zertifikat.p12`) |
| `APPLE_CERTIFICATE_PASSWORD` | Passwort der `.p12`-Datei |
| `APPLE_SIGNING_IDENTITY` | z. B. `Developer ID Application: Vorname Nachname (TEAMID)` |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | Apple-ID, app-spezifisches Passwort, Team-ID (für die Notarisierung) |

### Windows (SignPath Foundation, kostenlos für Open Source)

Noch nicht eingerichtet: Der Installer ist unsigniert, SmartScreen zeigt
„Der Computer wurde durch Windows geschützt“ (*Weitere Informationen →
Trotzdem ausführen*).

Voraussetzungen der SignPath Foundation (Stand Dezember 2026, siehe
<https://signpath.org/terms>): öffentliches Repository mit OSI-Lizenz, ein
bereits veröffentlichtes Release, Mehr-Faktor-Anmeldung aller Beteiligten bei
GitHub und SignPath, ein Abschnitt „Code signing policy“ auf der Homepage und
der Download-Seite (mit dem Satz „Free code signing provided by SignPath.io,
certificate by SignPath Foundation“, den Rollen im Team und einem Hinweis zum
Datenschutz), Build aus dem öffentlichen Quelltext über die CI und eine
Freigabe von Hand für jede Signatur. Als Herausgeber erscheint im Zertifikat
„SignPath Foundation“.

Beim Einbau beachten: Die Windows-Signatur verändert den Installer. Die
Update-Signatur (`.sig`) muss deshalb **danach** neu erzeugt werden
(`npx tauri signer sign <installer>`), sonst lehnt die App das Update ab. Im
Workflow gehört der Schritt zwischen „Bauen und signieren“ und „Pakete
einsammeln“.

## Linux-Paketquellen und weitere Kanäle

- **Flathub:** zurückgestellt (17.12.2026). Vorbereitet sind die Kennung
  `app.stemmly.Stemmly` (Flathub lehnt Kennungen ab, die auf `.desktop`
  enden), die Beschreibung
  [`packaging/linux/app.stemmly.Stemmly.metainfo.xml`](../packaging/linux/app.stemmly.Stemmly.metainfo.xml),
  ein Manifest mit Bau aus dem Quelltext in
  [`packaging/flatpak/`](../packaging/flatpak/README.md) und die Regel, dass
  die App im Flatpak nicht selbst nach Updates fragt. Eingereicht wird
  vorerst nicht: Flathub nimmt sehr junge Projekte in der Regel nicht auf und
  lässt keine Manifeste zu, die mit KI-Unterstützung entstanden sind. Gründe
  und Voraussetzungen für einen späteren Anlauf stehen in der README dort.
- **winget** und **Homebrew Cask:** je ein Eintrag in den öffentlichen
  Verzeichnissen, der auf die Dateien eines Releases zeigt. Sinnvoll erst mit
  signierten Paketen.

## Zahlen

Die Homepage zählt keine Besucher. Wie Stemmly ankommt, zeigen die
öffentlichen Angaben von GitHub:

```bash
npm run stats                                  # Sterne, Downloads je System, Issues, Discussions
npm run stats -- --append zahlen.md --note "…" # zusätzlich eine Zeile an eine Tabelle anhängen
```

Gezählt werden die Pakete, die Menschen installieren (Installer, `.dmg`,
AppImage, `.deb`, `.rpm`) über alle Versionen. Den Windows-Installer und das
AppImage lädt auch das eingebaute Update, ihre Zahl enthält also Updates.
`latest.json` holt die App bei jeder Suche nach Updates; diese Abfragen stehen
getrennt. Die Zahl der Discussions gibt es nur mit Anmeldung (`GH_TOKEN` oder
`gh auth login`).

## Checkliste für ein Release

1. `main` ist grün (CI), Smokes der betroffenen Bereiche laufen.
2. CHANGELOG in beiden Sprachen vollständig und verständlich.
3. `npm run release -- set <version>`, Änderungen ansehen, committen.
4. Tag `v<version>` setzen und pushen.
5. Workflow abwarten, Entwurf öffnen. Herkunftsnachweis stichprobenartig
   prüfen (`gh attestation verify <Datei> -R stemmly/stemmly`). Auf jedem
   System das Paket installieren:
   startet die App, öffnet sie die Beispiel-Familie, stimmt die Version unter
   „Über Stemmly“?
6. Update prüfen: Vorversion installiert lassen, Entwurf veröffentlichen, App
   starten – der Hinweis erscheint, „Jetzt aktualisieren“ und „Neu starten“
   führen zur neuen Version.
7. Bei einem Fehler: Release wieder zum Pre-release machen (dann wird es
   nicht mehr angeboten), korrigieren, nächste Version veröffentlichen. Eine
   veröffentlichte Version nie nachträglich austauschen.
