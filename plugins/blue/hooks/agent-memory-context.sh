#!/usr/bin/env bash
# SessionStart: print the shared agent memory pack (bluefyn/agent-memory) for the session's repo.
# Prints nothing and exits 0 when amem isn't installed, AMEM_DISABLE=1, the session isn't in a git repo, or
# memory.enabled is false, so engineers without amem see no change. Setup: the agent-memory repo's README.

[ "${AMEM_DISABLE:-}" = "1" ] && exit 0
command -v amem >/dev/null 2>&1 || exit 0

dir="${CLAUDE_PROJECT_DIR:-$PWD}"
common="$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || exit 0
main_checkout="$(dirname "$common")"

# amem knows a repo by its GitHub name (bluefyn/backend is "backend"); the main checkout's folder name otherwise.
origin="$(git -C "$dir" remote get-url origin 2>/dev/null)"
repo="$(basename "${origin:-$main_checkout}" .git)"

# BLUE's defaults, then the engineer's override in the main checkout (a worktree has none of its own).
plugin_root="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
defaults="$plugin_root/skills/blue-factory/config.json"
override="$main_checkout/.blue/config.json"

budget="$(node -e '
  const read = (path) => { try { return require(path).memory ?? {}; } catch { return {}; } };
  const [base, mine] = [read(process.argv[1]), read(process.argv[2])];
  const memory = { ...base, ...mine, budget: { ...base.budget, ...mine.budget } };
  process.stdout.write(memory.enabled === false ? "off" : String(memory.budget?.session ?? ""));
' "$defaults" "$override" 2>/dev/null)" || budget=""
[ "$budget" = "off" ] && exit 0

# No budget in either config: amem's own default applies.
amem context --repo "$repo" ${budget:+--budget "$budget"} 2>/dev/null

# Then refresh the local copy for the next session, without making this one wait.
(amem sync </dev/null >/dev/null 2>&1 &)
exit 0
