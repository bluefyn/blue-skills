#!/usr/bin/env bash
# Creates a demo folder from the kit, or refreshes the kit files of one that exists.
# Usage: new-demo.sh <name> [example]     new demo, starting from an example (default: hello)
#        new-demo.sh <name> --refresh     copy the kit again; demo.tsx and script.mjs stay as they are
# The folder is apps/web/tmp/demo-video/<name>/ (gitignored), where Vite can serve it.
set -euo pipefail

KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL="$(dirname "$KIT")"
# The kit lives in the blue plugin; the demo goes into the repo the command runs in.
ROOT="$(git rev-parse --show-toplevel)"
NAME="${1:-}"
MODE="${2:-hello}"

if [[ ! "$NAME" =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
  echo "Usage: new-demo.sh <name> [example | --refresh]   (name: lowercase letters, digits and hyphens)" >&2
  exit 2
fi

DEST="$ROOT/apps/web/tmp/demo-video/$NAME"

if [ "$MODE" = "--refresh" ]; then
  if [ ! -f "$DEST/demo.tsx" ]; then
    echo "No demo at $DEST to refresh." >&2
    exit 1
  fi
elif [ -e "$DEST/demo.tsx" ]; then
  echo "$DEST already has a demo. Use --refresh to update its kit files, or pick another name." >&2
  exit 1
elif [ ! -d "$SKILL/examples/$MODE" ]; then
  echo "No example named $MODE. Examples: $(ls "$SKILL/examples" | tr '\n' ' ')" >&2
  exit 1
fi

mkdir -p "$DEST/brand" "$DEST/sounds"
cp "$KIT"/brand/* "$DEST/brand/"
cp -R "$KIT"/sounds/. "$DEST/sounds/"

for file in stage.tsx record-lib.mjs make-audio.mjs encode-video.swift mux-audio.swift frames.cjs levels.cjs make-video.sh index.html; do
  cp "$KIT/$file" "$DEST/$file"
done

chmod +x "$DEST/make-video.sh"

if [ "$MODE" = "--refresh" ]; then
  echo "Refreshed the kit in $DEST"
else
  cp "$SKILL/examples/$MODE/demo.tsx" "$SKILL/examples/$MODE/script.mjs" "$DEST/"
  echo "Created $DEST from the $MODE example."
  echo "Edit demo.tsx and script.mjs there, then run $DEST/make-video.sh"
fi
