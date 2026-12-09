#!/usr/bin/env bash
# Link every skill in this repo into ~/.agents/skills, where Codex and Cursor look for them.
# Claude Code doesn't need this: install the plugin marketplace instead (see README.md).
# Usage: scripts/link-skills.sh [target dir]   (default ~/.agents/skills)
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
target="${1:-$HOME/.agents/skills}"
mkdir -p "$target"

for skill in "$repo"/plugins/*/skills/*/; do
  skill="${skill%/}"
  name="$(basename "$skill")"
  link="$target/$name"
  if [ -L "$link" ]; then
    ln -sfn "$skill" "$link"
  elif [ -e "$link" ]; then
    echo "skip $name: $link exists and is not a link" >&2
    continue
  else
    ln -s "$skill" "$link"
  fi
  echo "linked $name -> $skill"
done
