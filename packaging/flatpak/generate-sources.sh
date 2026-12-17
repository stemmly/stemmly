#!/usr/bin/env bash
# Erzeugt die Offline-Quellenlisten für den Flatpak-Bau:
#   generated-sources.json  aus package-lock.json (flatpak-node-generator)
#   cargo-sources.json      aus apps/desktop/src-tauri/Cargo.lock (flatpak-cargo-generator)
# Braucht Python 3 mit aiohttp und toml (Debian/Ubuntu: python3-aiohttp python3-toml)
# und pipx; die Werkzeuge kommen aus github.com/flatpak/flatpak-builder-tools.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
tools="${FLATPAK_BUILDER_TOOLS:-$HOME/.cache/flatpak-builder-tools}"

if [ ! -d "$tools/.git" ]; then
  git clone --depth 1 https://github.com/flatpak/flatpak-builder-tools.git "$tools"
fi

# npm: alle Pakete aus package-lock.json, fertig für „npm ci --offline“
pipx run --spec "$tools/node" flatpak-node-generator npm "$root/package-lock.json" -o "$here/generated-sources.json"

# Cargo: alle Crates aus Cargo.lock, vendored unter $CARGO_HOME
python3 "$tools/cargo/flatpak-cargo-generator.py" "$root/apps/desktop/src-tauri/Cargo.lock" -o "$here/cargo-sources.json"

echo "Fertig: $here/generated-sources.json, $here/cargo-sources.json"
