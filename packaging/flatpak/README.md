# Flatpak / Flathub

Stemmly als Flatpak, gebaut aus dem Quelltext. Das Flatpak wird bisher nicht
veröffentlicht; die Einreichung bei Flathub ist zurückgestellt (siehe unten).

| Datei | Inhalt |
|---|---|
| `app.stemmly.Stemmly.yml` | Manifest: GNOME-Laufzeit, Rust und Node als SDK-Erweiterungen, Bau ohne Netz |
| `app.stemmly.Stemmly.desktop` | Starter mit Dateitypen (.ged, .stemmly, .gdz) |
| `generate-sources.sh` | erzeugt `generated-sources.json` (npm) und `cargo-sources.json` (Cargo) |
| `build-local.sh` | Probebau aus dem Arbeitsordner und Installation für den eigenen Benutzer |

Metainfo und Dateitypen liegen in `packaging/linux/` und gelten auch für die
`.deb`- und `.rpm`-Pakete.

## Einmal einrichten

```bash
sudo apt install flatpak flatpak-builder python3-aiohttp python3-toml pipx
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
```

## Probebau

```bash
packaging/flatpak/generate-sources.sh   # nach jeder Änderung an package-lock.json oder Cargo.lock
packaging/flatpak/build-local.sh        # lädt beim ersten Mal Laufzeit und SDK (rund 6 GB), braucht ~12 GB frei
flatpak run app.stemmly.Stemmly
```

Prüfen: Stammbaum öffnen (Fotos im Ordner `medien` daneben werden angezeigt),
speichern, Fotos im Stammbaum, KI-Schlüssel speichern (Schlüsselbund),
Zugriff für KI-Programme (die Brücke findet `mcp.json` unter
`~/.var/app/app.stemmly.Stemmly/data/…`), Updates: die App fragt nicht selbst.

## Berechtigungen und ihre Begründung

- `--share=network`: Suchlinks, Fotos aus dem Internet, KI-Unterstützung
  (api.anthropic.com) und der lokale Zugang für KI-Programme auf 127.0.0.1.
  Von sich aus nimmt die App keine Verbindung auf (Updates macht Flatpak).
- `--filesystem=home`: Fotos liegen im Ordner `medien` neben der `.ged`-Datei;
  der Dateiauswahl-Dialog (Portal) gibt nur die Datei frei, nicht den Ordner.
- `--talk-name=org.freedesktop.secrets`: eigener API-Schlüssel im Schlüsselbund.

## Bau aus dem Git-Tag

So prüfst du, ob ein veröffentlichtes Release sich ohne Netz aus dem
Quelltext bauen lässt (im Manifest stehen `tag` und `commit` des Releases):

```bash
mkdir -p .flatpak-build/tag
cp packaging/flatpak/app.stemmly.Stemmly.yml packaging/flatpak/*-sources.json .flatpak-build/tag/
cd .flatpak-build/tag
flatpak-builder --user --install-deps-from=flathub --install --force-clean --sandbox \
  --state-dir=../state ../build app.stemmly.Stemmly.yml
```

Zuletzt geprüft mit `v1.0.0` (17.12.2026).

## Flathub: zurückgestellt

Stand 17.12.2026: Stemmly wird vorerst **nicht** bei Flathub eingereicht.
Zwei Punkte der
[Anforderungen von Flathub](https://docs.flathub.org/docs/for-app-authors/requirements)
stehen dem entgegen:

- **Alter des Projekts:** Flathub verlangt eine erkennbare
  Entwicklungsgeschichte und echte Nutzung; Programme, die es erst seit Kurzem
  gibt, werden in der Regel nicht aufgenommen.
- **Richtlinie zu generativer KI:** Manifeste dürfen nicht mit KI erzeugt oder
  mit KI-Unterstützung entstanden sein, Pull Request und Antworten an die
  Prüfer ebenfalls nicht; KI-Anteile am Programm müssen offengelegt werden und
  können zur Ablehnung führen. **Dieses Manifest ist mit einem KI-Assistenten
  entstanden. Es dient dem eigenen Probebau und darf so nicht eingereicht
  werden.**

Neu bewertet wird das frühestens im Sommer 2027. Eine Einreichung bräuchte
dann ein von Hand geschriebenes Manifest, einen selbst verfassten Pull Request
gegen den Zweig `new-pr` von `flathub/flathub` und die Offenlegung der
KI-Anteile. Danach käme der Nachweis der Domain
(`https://stemmly.app/.well-known/org.flathub.VerifiedApps.txt`, Datei in
`apps/website/public/.well-known/`).

Bis dahin gibt es Stemmly für Linux als AppImage, `.deb` und `.rpm`.
