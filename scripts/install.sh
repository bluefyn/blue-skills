#!/usr/bin/env bash
# Pick which blue-skills plugins Claude Code installs, with checkboxes, or install them all.
#
#   scripts/install.sh                 tick the plugins you want (space), then press enter
#   scripts/install.sh --all           everything, no menu
#   scripts/install.sh --only blue,marketing
#   scripts/install.sh --help          every option
#
# Ticking installs a plugin; unticking one that is installed removes it. Every plugin needs `writing`, so it stays
# ticked while any other one is. Works with the bash that ships with macOS (3.2); needs the `claude` CLI.
set -eo pipefail

MARKETPLACE="blue-skills"
REPO="bluefyn/blue-skills"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# The plugins, in menu order. `all` is the bundle: installing it installs every other one.
# Keep these in step with .claude-plugin/marketplace.json (npm test checks it).
NAMES=(blue marketing compliance writing)
INFO=(
  "coding and code work: /blue:start, /blue:plan, /blue:ship and the engineering skills (the backend repo turns it on by itself)"
  "decks, one pagers, films, mockups, design options, copy and the brand: /marketing:build-deck, /marketing:build-video"
  "auditor follow-ups and security questionnaires: /compliance:answer"
  "unslop and bro, shared by every plugin above"
)
NEEDS_WRITING=(1 1 1 0)
# Copies from before blue-skills held these plugins (promo-video is in marketing now). Left installed, they load the same skills twice.
LEGACY_PLUGINS=(bluefyn-film@bluefyn-videos bluefyn-film@bluefyn bluefyn@bluefyn-design-skills promo-video@blue-skills)
LEGACY_SKILLS=(bluefyn-design bluefyn-one-pager bluefyn-dream bluefyn-copywriter bluefyn-unslop bluefyn-bro)

usage() {
  cat <<'EOF'
Install blue-skills plugins in Claude Code.

  scripts/install.sh                pick plugins with checkboxes
  scripts/install.sh --all          install every plugin (the `all` bundle)
  scripts/install.sh --only a,b     install exactly these: blue, marketing, compliance, writing
  --scope user|project|local        where Claude Code turns them on: user = every project (default),
                                    project = this repo for everyone (.claude/settings.json),
                                    local = this repo, only you
  --local                           use this checkout as the marketplace instead of github.com/bluefyn/blue-skills
                                    (to try changes before they're pushed)
  --antigravity                     also install the picked plugins into Antigravity (~/.gemini/config/plugins)
  --antigravity-only                install only into Antigravity (does not require the claude CLI)
  --codex                           also link the picked plugins' skills into ~/.agents/skills (Codex, Gemini CLI)
  -y, --yes                         don't ask before removing plugins or older copies
  --dry-run                         print what would run, change nothing
  -h, --help                        this text

Keys in the menu: up/down (or j/k) move, space ticks, a ticks everything, enter installs, q quits.
EOF
}

SCOPE=user
MODE=menu
ONLY=""
LOCAL=0
ANTIGRAVITY=0
ANTIGRAVITY_ONLY=0
CODEX=0
YES=0
DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --all) MODE=all; shift ;;
    --only) [ -n "${2:-}" ] || { echo "--only needs a list, such as --only blue,writing" >&2; exit 2; }
      MODE=only; ONLY="$2"; shift 2 ;;
    --scope) case "${2:-}" in user|project|local) SCOPE="$2" ;; *) echo "--scope is user, project or local" >&2; exit 2 ;; esac
      shift 2 ;;
    --local) LOCAL=1; shift ;;
    --antigravity) ANTIGRAVITY=1; shift ;;
    --antigravity-only) ANTIGRAVITY=1; ANTIGRAVITY_ONLY=1; shift ;;
    --codex) CODEX=1; shift ;;
    -y|--yes) YES=1; shift ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

bold() { printf '\033[1m%s\033[0m' "$*"; }
dim() { printf '\033[2m%s\033[0m' "$*"; }
say() { printf '%s\n' "$*"; }
run() {
  say "  \$ $*"
  [ "$DRY" -eq 1 ] && return 0
  "$@"
}
ask() { # ask "question" -> 0 for yes (the default), 1 for no
  [ "$YES" -eq 1 ] && return 0
  local reply
  printf '%s [Y/n] ' "$1"
  { IFS= read -r reply </dev/tty; } 2>/dev/null || reply=n
  case "$reply" in n|N|no|No) return 1 ;; *) return 0 ;; esac
}
index_of() { # index_of name -> prints the index in NAMES, or nothing
  local i
  for i in "${!NAMES[@]}"; do [ "${NAMES[$i]}" = "$1" ] && { echo "$i"; return 0; }; done
  return 1
}

has_marketplace() { claude plugin marketplace list --json 2>/dev/null | grep -q "\"name\": *\"$1\""; }

if [ "$ANTIGRAVITY_ONLY" -eq 1 ]; then
  agy_args=()
  case "$MODE" in
    all|menu) agy_args+=(--all) ;;
    only) agy_args+=(--plugins "$ONLY") ;;
  esac
  [ "$DRY" -eq 1 ] && agy_args+=(--dry-run)
  say "Installing plugins for Antigravity"
  exec "$HERE/scripts/install-antigravity.sh" "${agy_args[@]}"
fi

command -v claude >/dev/null 2>&1 || { echo "The claude CLI isn't on PATH. Install Claude Code first (or use --antigravity-only): https://claude.com/claude-code" >&2; exit 1; }

# ---------------------------------------------------------------- what is installed

# One line per installed plugin: "<id> <scope> <projectPath>". The CLI prints one key per line, so a small awk
# reader is enough and no jq, Node or Python is needed.
installed_plugins() {
  claude plugin list --json 2>/dev/null | awk '
    /"id":/          { gsub(/.*"id": *"|".*/, ""); id = $0 }
    /"scope":/       { gsub(/.*"scope": *"|".*/, ""); scope = $0 }
    /"projectPath":/ { gsub(/.*"projectPath": *"|".*/, ""); path = $0 }
    /^ *}/           { if (id != "") print id, scope, path; id = ""; scope = ""; path = "" }'
}

PROJECT="$(pwd -P)"
INSTALLED_LIST="$(installed_plugins || true)"

# Whether <id> is installed in the scope this run works on.
is_installed() {
  printf '%s\n' "$INSTALLED_LIST" | awk -v id="$1" -v scope="$SCOPE" -v here="$PROJECT" '
    $1 == id && $2 == scope && (scope == "user" || $3 == here) { found = 1 }
    END { exit found ? 0 : 1 }'
}
is_installed_anywhere() { printf '%s\n' "$INSTALLED_LIST" | awk -v id="$1" '$1 == id { f = 1 } END { exit f ? 0 : 1 }'; }

# ---------------------------------------------------------------- the choice

COUNT=${#NAMES[@]}
TICK=()
WAS=()
for i in "${!NAMES[@]}"; do
  if is_installed "${NAMES[$i]}@$MARKETPLACE"; then WAS[$i]=1; else WAS[$i]=0; fi
  TICK[$i]=${WAS[$i]}
done
ALL_WAS=0
is_installed "all@$MARKETPLACE" && ALL_WAS=1
ALL=$ALL_WAS
[ "$ALL" -eq 1 ] && for i in "${!NAMES[@]}"; do TICK[$i]=1; done

writing_needed_by() { # names of ticked plugins that need writing, comma separated
  local i out=""
  for i in "${!NAMES[@]}"; do
    [ "${NEEDS_WRITING[$i]}" -eq 1 ] && [ "${TICK[$i]}" -eq 1 ] && out="${out:+$out, }${NAMES[$i]}"
  done
  printf '%s' "$out"
}
settle() { # writing stays ticked while anything needs it; `all` is ticked exactly when everything is
  local w every=1 i
  w="$(index_of writing)"
  [ -n "$(writing_needed_by)" ] && TICK[$w]=1
  for i in "${!NAMES[@]}"; do [ "${TICK[$i]}" -eq 1 ] || every=0; done
  ALL=$every
}

case "$MODE" in
  all) ALL=1; for i in "${!NAMES[@]}"; do TICK[$i]=1; done ;;
  only)
    for i in "${!NAMES[@]}"; do TICK[$i]=0; done
    ALL=0
    IFS=',' read -r -a picked <<<"$ONLY"
    for name in "${picked[@]}"; do
      name="$(printf '%s' "$name" | tr -d ' ')"
      if [ "$name" = all ]; then ALL=1; for i in "${!NAMES[@]}"; do TICK[$i]=1; done; continue; fi
      i="$(index_of "$name")" || { echo "no plugin named $name. Plugins: ${NAMES[*]} all" >&2; exit 2; }
      TICK[$i]=1
    done
    w="$(index_of writing)"; [ -n "$(writing_needed_by)" ] && TICK[$w]=1
    ;;
  menu)
    { : </dev/tty; } 2>/dev/null || { echo "No terminal to show the menu on. Use --all or --only <plugins>." >&2; exit 2; }
    CURSOR=0
    ROWS=$((COUNT + 1)) # the plugins and `all`
    NOTE=""
    draw() {
      local i box mark label
      for ((i = 0; i < ROWS; i++)); do
        printf '\033[2K'
        if [ "$i" -lt "$COUNT" ]; then
          [ "${TICK[$i]}" -eq 1 ] && box="[x]" || box="[ ]"
          label="${NAMES[$i]}"
          mark="${INFO[$i]}"
          if [ "${NAMES[$i]}" = writing ] && [ -n "$(writing_needed_by)" ]; then mark="unslop and bro, needed by $(writing_needed_by)"; fi
          [ "${WAS[$i]}" -eq 1 ] && mark="$mark (installed)"
        else
          [ "$ALL" -eq 1 ] && box="[x]" || box="[ ]"
          label="all"
          mark="everything above, and plugins added to blue-skills later"
          [ "$ALL_WAS" -eq 1 ] && mark="$mark (installed)"
        fi
        if [ "$i" -eq "$CURSOR" ]; then printf ' \033[36m>\033[0m %s %-12s %s\n' "$box" "$label" "$(dim "$mark")"
        else printf '   %s %-12s %s\n' "$box" "$label" "$(dim "$mark")"; fi
      done
      printf '\033[2K%s\n' "$NOTE"
    }
    say ""
    say "$(bold "blue-skills") · pick the plugins for Claude Code ($SCOPE scope)"
    say "$(dim "up/down move · space ticks · a ticks all · enter installs · q quits")"
    say ""
    printf '\033[?25l'
    trap 'printf "\033[?25h"' EXIT
    draw
    while :; do
      IFS= read -rsn1 key </dev/tty || key=q
      if [ "$key" = $'\x1b' ]; then
        IFS= read -rsn2 -t 1 rest </dev/tty || rest=""
        key="$key$rest"
      fi
      NOTE=""
      case "$key" in
        $'\x1b[A'|k) CURSOR=$(((CURSOR + ROWS - 1) % ROWS)) ;;
        $'\x1b[B'|j) CURSOR=$(((CURSOR + 1) % ROWS)) ;;
        ' ')
          if [ "$CURSOR" -eq "$COUNT" ]; then
            if [ "$ALL" -eq 1 ]; then for i in "${!NAMES[@]}"; do TICK[$i]=0; done
            else for i in "${!NAMES[@]}"; do TICK[$i]=1; done; fi
          elif [ "${NAMES[$CURSOR]}" = writing ] && [ "${TICK[$CURSOR]}" -eq 1 ] && [ -n "$(writing_needed_by)" ]; then
            NOTE="$(dim "  writing stays ticked: it is needed by $(writing_needed_by)")"
          else
            TICK[$CURSOR]=$((1 - TICK[$CURSOR]))
          fi
          settle ;;
        a|A) for i in "${!NAMES[@]}"; do TICK[$i]=1; done; settle ;;
        ''|$'\n'|$'\r') break ;;
        q|Q) printf '\033[%dA' $((ROWS + 1)); draw; say "Nothing changed."; exit 0 ;;
      esac
      printf '\033[%dA' $((ROWS + 1))
      draw
    done
    printf '\033[?25h'
    ;;
esac

# ---------------------------------------------------------------- the plan

ADD=()
REMOVE=()
if [ "$ALL" -eq 1 ]; then
  [ "$ALL_WAS" -eq 1 ] || ADD+=("all")
  # The bundle brings the rest; plugins already installed on their own stay as they are.
else
  [ "$ALL_WAS" -eq 1 ] && REMOVE+=("all")
  # A plugin the bundle brought in stays installed when `all` goes, so only the unticked ones are removed.
  for i in "${!NAMES[@]}"; do
    if [ "${TICK[$i]}" -eq 1 ] && [ "${WAS[$i]}" -eq 0 ]; then ADD+=("${NAMES[$i]}")
    elif [ "${TICK[$i]}" -eq 0 ] && [ "${WAS[$i]}" -eq 1 ]; then REMOVE+=("${NAMES[$i]}"); fi
  done
fi

say ""
if [ ${#ADD[@]} -eq 0 ] && [ ${#REMOVE[@]} -eq 0 ]; then
  say "The plugins are already as picked."
else
  [ ${#ADD[@]} -gt 0 ] && say "Install: $(bold "${ADD[*]}")"
  [ ${#REMOVE[@]} -gt 0 ] && say "Remove:  $(bold "${REMOVE[*]}")"
  if [ ${#REMOVE[@]} -gt 0 ] && ! ask "Go ahead?"; then say "Nothing changed."; exit 0; fi
fi

# ---------------------------------------------------------------- the marketplace

if [ ${#ADD[@]} -gt 0 ] || [ "$LOCAL" -eq 1 ]; then
  if [ "$LOCAL" -eq 1 ]; then SOURCE="$HERE"; else SOURCE="$REPO"; fi
  if has_marketplace "$MARKETPLACE"; then
    say ""
    say "Updating the $MARKETPLACE marketplace"
    run claude plugin marketplace update "$MARKETPLACE"
  else
    say ""
    say "Adding the $MARKETPLACE marketplace from $SOURCE"
    run claude plugin marketplace add "$SOURCE"
  fi
fi

# ---------------------------------------------------------------- install and remove

for name in "${REMOVE[@]}"; do
  run claude plugin uninstall "$name@$MARKETPLACE" --scope "$SCOPE"
done
for name in "${ADD[@]}"; do
  run claude plugin install "$name@$MARKETPLACE" --scope "$SCOPE"
done

# ---------------------------------------------------------------- older copies

old=()
for id in "${LEGACY_PLUGINS[@]}"; do is_installed_anywhere "$id" && old+=("$id"); done
old_skills=()
for name in "${LEGACY_SKILLS[@]}"; do [ -e "$HOME/.claude/skills/$name" ] && old_skills+=("$name"); done
if [ ${#old[@]} -gt 0 ] || [ ${#old_skills[@]} -gt 0 ]; then
  say ""
  say "Older copies of these skills are installed, so Claude would load them twice:"
  for id in "${old[@]}"; do say "  plugin $id"; done
  for name in "${old_skills[@]}"; do say "  ~/.claude/skills/$name"; done
  if ask "Remove them? (skill folders move to ~/.claude/skills-retired/)"; then
    for id in "${old[@]}"; do
      printf '%s\n' "$INSTALLED_LIST" | awk -v id="$id" '$1 == id { print $2 }' | sort -u | while read -r scope; do
        # A project or local install can only be removed from inside that project.
        if [ "$scope" = user ]; then
          run claude plugin uninstall "$id" --scope user
        else
          say "  $(dim "$id is also installed for a project: remove it there with claude plugin uninstall $id --scope $scope")"
        fi
      done
    done
    if [ ${#old_skills[@]} -gt 0 ]; then
      retired="$HOME/.claude/skills-retired/$(date +%Y-%m-%d)"
      run mkdir -p "$retired"
      for name in "${old_skills[@]}"; do run mv "$HOME/.claude/skills/$name" "$retired/$name"; done
    fi
  fi
fi

# ---------------------------------------------------------------- frontend-design for blue

blue_on=0
i="$(index_of blue)"
[ "${TICK[$i]}" -eq 1 ] && blue_on=1
if [ "$blue_on" -eq 1 ] && ! printf '%s\n' "$INSTALLED_LIST" | grep -q '^frontend-design@'; then
  say ""
  say "blue's UI work uses Anthropic's frontend-design plugin, which isn't installed."
  if ask "Install frontend-design@claude-plugins-official?"; then
    has_marketplace claude-plugins-official || run claude plugin marketplace add anthropics/claude-plugins-official
    run claude plugin install frontend-design@claude-plugins-official --scope "$SCOPE"
  fi
fi

# ---------------------------------------------------------------- Antigravity

if [ "$ANTIGRAVITY" -eq 1 ]; then
  agy_picked=()
  agy_removed=()
  for i in "${!NAMES[@]}"; do
    if [ "${TICK[$i]}" -eq 1 ]; then agy_picked+=("${NAMES[$i]}")
    elif [ "${WAS[$i]}" -eq 1 ]; then agy_removed+=("${NAMES[$i]}"); fi
  done
  if [ ${#agy_picked[@]} -gt 0 ] || [ ${#agy_removed[@]} -gt 0 ]; then
    say ""
    say "Updating plugins for Antigravity"
    agy_args=()
    if [ ${#agy_picked[@]} -gt 0 ]; then
      old_ifs="$IFS"; IFS=','; agy_args+=(--plugins "${agy_picked[*]}"); IFS="$old_ifs"
    fi
    if [ ${#agy_removed[@]} -gt 0 ]; then
      old_ifs="$IFS"; IFS=','; agy_args+=(--remove "${agy_removed[*]}"); IFS="$old_ifs"
    fi
    [ "$DRY" -eq 1 ] && agy_args+=(--dry-run)
    run "$HERE/scripts/install-antigravity.sh" "${agy_args[@]}"
  fi
fi

# ---------------------------------------------------------------- Codex and Gemini CLI

if [ "$CODEX" -eq 1 ]; then
  linked=()
  for i in "${!NAMES[@]}"; do [ "${TICK[$i]}" -eq 1 ] && linked+=("${NAMES[$i]}"); done
  if [ ${#linked[@]} -gt 0 ]; then
    say ""
    say "Linking skills for Codex and Gemini CLI"
    old_ifs="$IFS"; IFS=','; list="${linked[*]}"; IFS="$old_ifs"
    run "$HERE/scripts/link-skills.sh" --plugins "$list"
  fi
fi

say ""
say "Done. Start a new Claude Code session to load the changes."
