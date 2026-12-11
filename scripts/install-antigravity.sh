#!/usr/bin/env bash
# Install (symlink) blue-skills plugins into Antigravity (~/.gemini/config/plugins by default),
# where Antigravity App, Antigravity CLI (`agy`), and Antigravity IDE discover them.
#
# Usage: scripts/install-antigravity.sh [--plugins blue,writing] [--all] [--remove a,b] [--copy] [--dry-run] [target dir]
#   --plugins a,b   install these plugins: blue, marketing, compliance, writing (default: all concrete plugins)
#   --all           install every concrete plugin (blue, marketing, compliance, writing)
#   --remove a,b    remove these plugins from the target directory (only symlinks pointing into this checkout)
#   --copy          copy plugin folders instead of symlinking (symlinks auto-update on git pull)
#   --dry-run       print what would run, change nothing
#   target dir      default ~/.gemini/config/plugins (or $ANTIGRAVITY_PLUGINS_DIR)
#
# Every plugin except `writing` depends on `writing`, so `writing` is included automatically whenever one of them is picked.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAMES=(blue marketing compliance writing)
NEEDS_WRITING=(1 1 1 0)

usage() {
  sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
}

index_of() {
  local i
  for i in "${!NAMES[@]}"; do [ "${NAMES[$i]}" = "$1" ] && { echo "$i"; return 0; }; done
  return 1
}

PLUGINS=""
REMOVE=""
COPY=0
DRY=0
TARGET=""

while [ $# -gt 0 ]; do
  case "$1" in
    --all) PLUGINS="blue,marketing,compliance,writing"; shift ;;
    --plugins) [ -n "${2:-}" ] || { echo "--plugins needs a list, such as --plugins blue,writing" >&2; exit 2; }
      PLUGINS="$2"; shift 2 ;;
    --remove) [ -n "${2:-}" ] || { echo "--remove needs a list, such as --remove marketing" >&2; exit 2; }
      REMOVE="$2"; shift 2 ;;
    --copy) COPY=1; shift ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    -*) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
    *) TARGET="$1"; shift ;;
  esac
done

TARGET="${TARGET:-${ANTIGRAVITY_PLUGINS_DIR:-$HOME/.gemini/config/plugins}}"

run() {
  if [ "$DRY" -eq 1 ]; then
    printf '  $ %s\n' "$*"
  else
    "$@"
  fi
}

# Remove requested plugins first (only symlinks pointing into this checkout).
if [ -n "$REMOVE" ]; then
  IFS=',' read -r -a to_remove <<<"$REMOVE"
  for name in "${to_remove[@]+"${to_remove[@]}"}"; do
    name="$(printf '%s' "$name" | tr -d ' ')"
    [ -z "$name" ] && continue
    [ "$name" = all ] && continue
    index_of "$name" >/dev/null || { echo "no plugin named $name. Plugins: ${NAMES[*]}" >&2; exit 2; }
    dest="$TARGET/$name"
    if [ -L "$dest" ]; then
      link_target="$(readlink "$dest")"
      case "$link_target" in
        "$HERE/plugins/"*)
          run rm "$dest"
          echo "removed $name ($dest)"
          ;;
        *)
          echo "skip remove $name: $dest points outside this checkout ($link_target)" >&2
          ;;
      esac
    elif [ -e "$dest" ]; then
      echo "skip remove $name: $dest exists and is not a symlink (remove it manually if intended)" >&2
    fi
  done
  [ -z "$PLUGINS" ] && exit 0
fi

# Default to all concrete plugins when neither --plugins nor --remove was passed.
if [ -z "$PLUGINS" ]; then
  PLUGINS="blue,marketing,compliance,writing"
fi

SELECTED=()
ADD_WRITING=0
IFS=',' read -r -a picked <<<"$PLUGINS"
for name in "${picked[@]+"${picked[@]}"}"; do
  name="$(printf '%s' "$name" | tr -d ' ')"
  [ -z "$name" ] && continue
  if [ "$name" = all ]; then
    SELECTED=("${NAMES[@]}")
    ADD_WRITING=0
    break
  fi
  i="$(index_of "$name")" || { echo "no plugin named $name. Plugins: ${NAMES[*]} all" >&2; exit 2; }
  SELECTED+=("$name")
  [ "${NEEDS_WRITING[$i]}" -eq 1 ] && ADD_WRITING=1
done

if [ "${#SELECTED[@]}" -eq 0 ]; then
  echo "no plugins selected. Plugins: ${NAMES[*]} all" >&2
  exit 2
fi

if [ "$ADD_WRITING" -eq 1 ]; then
  has_writing=0
  for name in "${SELECTED[@]}"; do [ "$name" = writing ] && has_writing=1; done
  [ "$has_writing" -eq 0 ] && SELECTED+=(writing)
fi

run mkdir -p "$TARGET"

# Install each unique selected plugin.
SEEN=""
INSTALLED=""
for name in "${SELECTED[@]}"; do
  case ",$SEEN," in *",$name,"*) continue ;; esac
  SEEN="${SEEN:+$SEEN,}$name"
  src="$HERE/plugins/$name"
  dest="$TARGET/$name"
  if [ ! -f "$src/.antigravity-plugin/plugin.json" ]; then
    echo "skip $name: missing $src/.antigravity-plugin/plugin.json" >&2
    continue
  fi
  if [ "$COPY" -eq 1 ]; then
    if [ -L "$dest" ]; then
      run rm "$dest"
    elif [ -d "$dest" ]; then
      run rm -rf "$dest"
    elif [ -e "$dest" ]; then
      echo "skip $name: $dest exists and is not a directory" >&2
      continue
    fi
    run cp -R "$src" "$dest"
    echo "copied $name -> $dest"
  else
    if [ -L "$dest" ]; then
      run ln -sfn "$src" "$dest"
    elif [ -e "$dest" ]; then
      echo "skip $name: $dest exists and is not a symlink" >&2
      continue
    else
      run ln -s "$src" "$dest"
    fi
    echo "linked $name -> $src"
  fi
  INSTALLED="${INSTALLED:+$INSTALLED,}$name"
done

# Warn if any standalone skill in ~/.agents/skills/ shadows a skill provided by the installed plugins.
if [ -n "$INSTALLED" ] && [ -d "$HOME/.agents/skills" ] && [ "$DRY" -eq 0 ]; then
  dupes=()
  IFS=',' read -r -a final_list <<<"$INSTALLED"
  for name in "${final_list[@]+"${final_list[@]}"}"; do
    for skill_dir in "$HERE/plugins/$name/skills"/*/ "$HERE/plugins/$name/antigravity-skills"/*/; do
      [ -d "$skill_dir" ] || continue
      sname="$(basename "$skill_dir")"
      if [ -e "$HOME/.agents/skills/$sname" ]; then
        dupes+=("$sname")
      fi
    done
  done
  if [ "${#dupes[@]}" -gt 0 ]; then
    echo ""
    echo "Note: ~/.agents/skills already has copies of: ${dupes[*]}"
    echo "Antigravity discovers both ~/.agents/skills and ~/.gemini/config/plugins, so consider removing duplicate copies from ~/.agents/skills."
  fi
fi
