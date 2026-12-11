#!/usr/bin/env bash
# Link skills from this repo into ~/.agents/skills, where Codex and Gemini CLI look for them.
# Grok Build reads Claude Code plugins directly; pass ~/.grok/skills as the target to link for it without them.
# Claude Code uses plugins (scripts/install.sh); Antigravity uses native plugins (scripts/install-antigravity.sh).
#
# Usage: scripts/link-skills.sh [--plugins blue,marketing] [target dir]
#   --plugins   only these plugins' skills (default: every plugin)
#   target dir  default ~/.agents/skills
#
# Links point into this checkout, so a `git pull` updates them. A folder that exists and isn't a link is left alone.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
plugins=""
target=""
while [ $# -gt 0 ]; do
  case "$1" in
    --plugins) plugins="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) target="$1"; shift ;;
  esac
done
target="${target:-$HOME/.agents/skills}"
mkdir -p "$target"

wanted() { [ -z "$plugins" ] || case ",$plugins," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }

for skill in "$repo"/plugins/*/skills/*/; do
  skill="${skill%/}"
  plugin="$(basename "$(dirname "$(dirname "$skill")")")"
  wanted "$plugin" || continue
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
