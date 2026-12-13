# @stemmly/desktop

Desktop-App (Linux, macOS, Windows) auf Basis von **Tauri 2**: dasselbe
Svelte-Frontend wie die Web-App, aber **rein lokal** — `.ged`-Datei öffnen und
speichern, Fotos im Ordner `medien/` neben der Datei, kein Login, kein Server.

## Aufbau

```
src/lib/platform/          (Frontend, Wurzel des Monorepos)
├─ env.ts                  IS_DESKTOP (vite --mode desktop)
├─ index.ts                ask / message / saveTextFile — Web vs. Desktop
├─ desktop.ts              Tauri-Hülle: invoke-Befehle, Dialoge, Fenster-Events
├─ desktop.web.ts          Stub im Web-Build (kein Tauri-Code im Web-Bundle)
└─ recent.ts               „Zuletzt geöffnet" (localStorage)
src/lib/local-file.ts      Öffnen lokaler Dateien, Fotos sichern
src/lib/components/DesktopStart.svelte

apps/desktop/src-tauri/    (Rust)
├─ src/main.rs             App-Aufbau, Startdatei (argv / macOS „Opened")
├─ src/update.rs           Wie diese Installation aktualisiert wird (selbst / von Hand / gar nicht)
├─ src/commands.rs         open_gedcom, save_gedcom, file_stamp, import_media,
│                          download_media, write_text_file, write_binary_file
│                          (PDF, roher IPC-Body), startup_file,
│                          read_settings, write_settings, read_gedcom_raw
├─ src/media.rs            Protokoll gedmedia: (nur Ordner der offenen Datei)
├─ src/files.rs            atomares Schreiben, .bak, Pfadprüfung (+ Unit-Tests)
├─ capabilities/           Rechte des Fensters (Dialoge, Titel, Schließen)
├─ tauri.conf.json         Fenster, CSP, Pakete, Dateizuordnung, Updater (öffentlicher Schlüssel)
├─ tauri.release.conf.json Zusatz für Releases: signierte Update-Pakete
└─ tauri.macos-adhoc.conf.json  Zusatz für macOS-Builds ohne Apple-Zertifikat
```

Parsen, Bearbeiten, Undo/Redo und Validierung laufen wie in der Web-App im
Frontend (`@stemmly/gedcom-core`). Rust übernimmt nur Datei-I/O:

- **Byte-genauer Round-Trip:** Datei wird als UTF-8 gelesen (BOM bleibt als
  U+FEFF erhalten) und unverändert zurückgeschrieben.
- **Andere Kodierungen:** Ist die Datei kein UTF-8 (ANSEL, ANSI, UTF-16 …),
  holt das Frontend die Rohbytes (`read_gedcom_raw`) und wandelt sie um; das
  erste Speichern schlägt eine neue Datei `<name>-utf8.ged` vor.
- **Atomares Speichern:** Temp-Datei + `rename`; vor dem ersten Speichern einer
  Sitzung wird `<datei>.ged.bak` angelegt, ältere Sicherungen rotieren nach
  `.bak.1` … `.bak.4` (fünf Sitzungen).
- **Baum-Einstellungen:** „geprüft“-Markierungen u. a. in
  `<datei>.ged.stemmly.json` neben der Datei (früher `.ged.stammbaum.json`,
  wird weiterhin gelesen) (`read_settings`/`write_settings`).
- **Konflikterkennung:** Fingerabdruck beim Öffnen/Speichern; bei externer
  Änderung Banner (beim Fensterfokus) bzw. Rückfrage vor dem Überschreiben.
- **Medien:** `+ Foto…` kopiert Bilder nach `medien/`; „⤓ Fotos sichern" lädt
  entfernte URLs (MyHeritage) herunter und stellt die Verweise um (rückgängig
  machbar, danach speichern).

## Einrichtung (einmalig)

**Linux (Debian/Ubuntu):**

```bash
sudo apt install build-essential curl wget file pkg-config libssl-dev \
  libxdo-dev libayatana-appindicator3-dev librsvg2-dev libwebkit2gtk-4.1-dev
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh   # Rust
```

**macOS:** `xcode-select --install`, dann Rust per rustup.
**Windows:** „Microsoft C++ Build Tools" (Desktop-Entwicklung mit C++), WebView2
(ab Windows 10 meist vorhanden), dann Rust per rustup.

Danach im Monorepo: `npm install`.

## Entwickeln & Bauen

```bash
npm run desktop:dev      # Vite (Port 1420) + App-Fenster mit Hot-Reload
npm run desktop:build    # Installer für das aktuelle Betriebssystem
cd apps/desktop/src-tauri && cargo test   # Rust-Unit-Tests
```

Ergebnis unter `apps/desktop/src-tauri/target/release/bundle/`:
Linux `.deb`/`.rpm`/`.AppImage`, macOS `.app`/`.dmg`, Windows `-setup.exe`.
Cross-Compiling ist nicht vorgesehen — alle drei Plattformen baut der Workflow
`.github/workflows/release.yml` (von Hand als Probe-Build oder per Tag
`v1.2.3` als Release-Entwurf). Versionen, Signaturen und Updates:
[`docs/release.md`](../../docs/release.md).

Frontend ohne Rust testen (Tauri-IPC nachgebildet):

```bash
npm run dev:desktop-ui &           # Port 1420
npm run smoke:desktop-ui           # Öffnen, Speichern, Konflikt, Medien …
npm run smoke:features             # Prüfen, Verwandtschaft, PDF, Export, Karte
npm run smoke:dates                # Datumseingabe im Editor
npm run smoke:integrity            # Importbericht, Integrität, Reparaturen, Begleitdatei
npm run smoke:update               # Update-Hinweis, Laden, Neustart erst nach dem Speichern
# optional CHROMIUM_PATH=… (eigener Chromium) und SHOTS=<ordner> (Screenshots)
```

## Hinweise

- **Signierung:** Unsignierte Builds lösen unter macOS (Gatekeeper) und
  Windows (SmartScreen) Warnungen aus. Für macOS braucht es einen
  Apple-Developer-Account (Secrets im Workflow vorbereitet), für Windows ist
  die SignPath Foundation vorgesehen — siehe `docs/release.md`.
- **Updates:** `tauri-plugin-updater` fragt die Update-Liste der
  GitHub-Releases ab; eingespielt wird nur, was zum öffentlichen Schlüssel in
  `tauri.conf.json` passt. Lokale Builds (`npm run desktop:build`) brauchen
  den privaten Schlüssel nicht und erzeugen keine Update-Pakete.
- **Linux/NVIDIA/Wayland:** Bei leerem oder flackerndem Fenster
  `WEBKIT_DISABLE_DMABUF_RENDERER=1` setzen.
- **Kodierung:** ANSEL, ANSI (Windows-1252), IBM-PC und UTF-16 werden beim
  Öffnen nach UTF-8 umgewandelt und als neue Datei gespeichert; das Original
  bleibt erhalten.
- **Bundle-ID** `app.stemmly.Stemmly` (passend zur Domain stemmly.app; nicht
  `….desktop`, weil Flathub solche Kennungen ablehnt) nach dem ersten Release
  nicht mehr ändern — Updates und App-Daten hängen daran. Daten der früheren
  Kennungen `app.stemmly.desktop` und `local.stammbaum.desktop` übernimmt die
  App beim ersten Start (Kopie, der alte Ordner bleibt).
