# Flatpak / Flathub

Stemmly als Flatpak, gebaut aus dem Quelltext – so verlangt es Flathub.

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

## Berechtigungen (für die Prüfung bei Flathub begründet)

- `--share=network`: Suchlinks, Fotos aus dem Internet, KI-Unterstützung
  (api.anthropic.com) und der lokale Zugang für KI-Programme auf 127.0.0.1.
  Von sich aus nimmt die App keine Verbindung auf (Updates macht Flatpak).
- `--filesystem=home`: Fotos liegen im Ordner `medien` neben der `.ged`-Datei;
  der Dateiauswahl-Dialog (Portal) gibt nur die Datei frei, nicht den Ordner.
- `--talk-name=org.freedesktop.secrets`: eigener API-Schlüssel im Schlüsselbund.

## Bei Flathub einreichen

1. Mit dem ersten regulären Release (1.0.0): im Manifest `tag` und `commit`
   auf das Release setzen, in der Metainfo einen `<release>`-Eintrag ergänzen
   und `runtime-version` auf die aktuelle GNOME-Laufzeit prüfen
   (`flatpak remote-ls flathub --runtime | grep org.gnome.Platform`).
2. Quellenlisten erzeugen (`generate-sources.sh`) und einmal lokal bauen.
3. Nach der [Anleitung von Flathub](https://docs.flathub.org/docs/for-app-authors/submission)
   das Repository `flathub/flathub` forken, Zweig vom Zweig `new-pr` anlegen,
   Manifest, `generated-sources.json` und `cargo-sources.json` hinzufügen und
   einen Pull Request „Add app.stemmly.Stemmly“ öffnen. Die Prüfer bauen und
   melden sich im Pull Request.
4. Nach der Aufnahme: Bei Flathub anmelden und die Domain bestätigen – die
   angezeigte Zeichenfolge als `https://stemmly.app/.well-known/org.flathub.VerifiedApps.txt`
   veröffentlichen (Datei in `apps/website/public/.well-known/`).
5. Künftige Versionen: Pull Request im neuen Repository `flathub/app.stemmly.Stemmly`
   mit neuem Tag, Commit und Quellenlisten.
