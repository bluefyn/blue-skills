#!/usr/bin/env bash
# Link skills for Codex, ChatGPT desktop, Gemini CLI or Grok Build.
# Usage: scripts/link-skills.sh [--plugins blue,marketing] [target dir]
# Default: all plugins in ~/.agents/skills. Includes writing with every selection.
# Existing folders and symlinks belonging to other sources are preserved.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd -P)"
plugins=all
target=""
while [ $# -gt 0 ]; do
  case "$1" in
    --plugins) [ -n "${2:-}" ] || { echo "--plugins requires a list" >&2; exit 2; }
      plugins="$2"; shift 2 ;;
    -h|--help) sed -n '2,5p' "$0" | sed 's/^# //'; exit 0 ;;
    -*) echo "unknown option: $1" >&2; exit 2 ;;
    *) [ -z "$target" ] || { echo "expected one target directory" >&2; exit 2; }
       target="$1"; shift ;;
  esac
done

plugins="${plugins// /}"
if [[ ! "$plugins" =~ ^[a-z0-9-]+(,[a-z0-9-]+)*$ ]]; then
  echo "invalid plugin list: $plugins" >&2
  exit 2
fi
IFS=',' read -r -a picked <<< "$plugins"
for name in "${picked[@]}"; do
  if [ "$name" != all ] && [ ! -d "$repo/plugins/$name/skills" ]; then
    echo "unknown plugin: $name" >&2
    exit 2
  fi
done

target="${target:-$HOME/.agents/skills}"
mkdir -p "$target"
for folder in "$repo"/plugins/*/skills; do
  plugin="${folder%/skills}"
  case ",$plugins,writing," in *,all,*|*,"${plugin##*/}",*) ;; *) continue ;; esac
  for skill in "$folder"/*; do
    [ -f "$skill/SKILL.md" ] || continue
    link="$target/${skill##*/}"
    if [ -L "$link" ] && [ "$(readlink "$link")" = "$skill" ]; then
      continue
    elif [ -e "$link" ] || [ -L "$link" ]; then
      echo "skip ${skill##*/}: $link already exists, leaving it unchanged" >&2
      continue
    fi
    ln -s "$skill" "$link"
    echo "linked ${skill##*/} -> $skill"
  done
done
