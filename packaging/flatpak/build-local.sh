#!/usr/bin/env bash
# Probebau des Flatpaks aus dem Arbeitsordner (statt aus dem Git-Tag) und
# Installation für den eigenen Benutzer. Danach: flatpak run app.stemmly.Stemmly
# Voraussetzung: flatpak, flatpak-builder, Flathub als Quelle (--user),
# Quellenlisten aus generate-sources.sh.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
work="${FLATPAK_WORK:-$root/.flatpak-build}"
mkdir -p "$work"

# Manifest-Kopie: Git-Quelle durch den Arbeitsordner ersetzen
python3 - "$here/app.stemmly.Stemmly.yml" "$work/app.stemmly.Stemmly.yml" "$root" <<'PY'
import re, sys
src, dst, root = sys.argv[1:]
text = open(src, encoding="utf-8").read()
text = re.sub(r"      - type: git\n        url: [^\n]+\n        tag: [^\n]+\n        commit: [^\n]+\n",
              f"      - type: dir\n        path: {root}\n        skip:\n          - node_modules\n          - .flatpak-build\n          - apps/desktop/src-tauri/target\n          - dist\n          - dist-desktop\n          - dist-demo\n", text)
text = text.replace("      - generated-sources.json", f"      - {root}/packaging/flatpak/generated-sources.json")
text = text.replace("      - cargo-sources.json", f"      - {root}/packaging/flatpak/cargo-sources.json")
open(dst, "w", encoding="utf-8").write(text)
PY

flatpak-builder --user --install-deps-from=flathub --install --force-clean \
  --state-dir="$work/state" "$work/build" "$work/app.stemmly.Stemmly.yml"
echo "Installiert. Starten mit: flatpak run app.stemmly.Stemmly"
