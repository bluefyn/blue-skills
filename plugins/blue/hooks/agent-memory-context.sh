#!/usr/bin/env bash
# SessionStart: print the shared agent memory pack (bluefyn/agent-memory) for the session's repo.
# Supports both Claude Code (plain stdout, CLAUDE_PROJECT_DIR / cwd) and Antigravity (protojson
# stdin/stdout with workspacePaths / cwd and `{ injectSteps }`).
# Prints nothing (or `{}` for Antigravity) and exits 0 when amem isn't installed, AMEM_DISABLE=1,
# the session isn't in a git repo, or memory.enabled is false.

stdin_json=""
if [ ! -t 0 ]; then
  stdin_json="$(cat 2>/dev/null || true)"
fi

is_antigravity=0
stdin_cwd=""
if [ -n "$stdin_json" ] && command -v node >/dev/null 2>&1; then
  parsed="$(printf '%s' "$stdin_json" | node -e '
    const fs = require("node:fs");
    try {
      const e = JSON.parse(fs.readFileSync(0, "utf8"));
      const agy = Boolean(e && typeof e === "object" && ("toolCall" in e || "hookEventName" in e || "workspacePaths" in e || "conversationId" in e));
      const cwd = (typeof e?.cwd === "string" && e.cwd) || (Array.isArray(e?.workspacePaths) && typeof e.workspacePaths[0] === "string" ? e.workspacePaths[0] : "");
      process.stdout.write(`${agy ? 1 : 0}\t${cwd}`);
    } catch {}
  ' 2>/dev/null || true)"
  is_antigravity="${parsed%%	*}"
  stdin_cwd="${parsed#*	}"
  [ "$parsed" = "$is_antigravity" ] && stdin_cwd=""
fi

emit_empty() {
  [ "${is_antigravity:-0}" = "1" ] && printf '{}'
  exit 0
}

[ "${AMEM_DISABLE:-}" = "1" ] && emit_empty
command -v amem >/dev/null 2>&1 || emit_empty

dir="${stdin_cwd:-${CLAUDE_PROJECT_DIR:-$PWD}}"
common="$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || emit_empty
main_checkout="$(dirname "$common")"
worktree_root="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null || printf '%s' "$main_checkout")"

# amem knows a repo by its GitHub name (bluefyn/backend is "backend"); the main checkout's folder name otherwise.
origin="$(git -C "$dir" remote get-url origin 2>/dev/null)"
repo="$(basename "${origin:-$main_checkout}" .git)"

# BLUE's defaults, then optional committed repo .blue.json (from active worktree), then engineer override in main checkout.
plugin_root="${CLAUDE_PLUGIN_ROOT:-${PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}}"
defaults="$plugin_root/skills/blue-factory/config.json"
repo_cfg="$worktree_root/.blue.json"
override="$main_checkout/.blue/config.json"

cfg_out="$(node -e '
  const fs = require("node:fs");
  const read = (path) => {
    try {
      const parsed = JSON.parse(fs.readFileSync(path, "utf8"));
      return parsed && typeof parsed.memory === "object" && parsed.memory ? parsed.memory : {};
    } catch {
      return {};
    }
  };
  const [base, repo, mine] = [read(process.argv[1]), read(process.argv[2]), read(process.argv[3])];
  const memory = {
    ...base,
    ...repo,
    ...mine,
    budget: { ...base.budget, ...repo.budget, ...mine.budget },
  };
  const budget = memory.enabled === false ? "off" : String(memory.budget?.session ?? "");
  const scope = typeof memory.scope === "string" ? memory.scope.trim() : "";
  process.stdout.write(`${budget}\t${scope}`);
' -- "$defaults" "$repo_cfg" "$override" 2>/dev/null)" || cfg_out=""

budget="${cfg_out%%	*}"
scope="${cfg_out#*	}"
[ "$cfg_out" = "$budget" ] && scope=""
[ "$budget" = "off" ] && emit_empty
[ -n "$scope" ] && repo="$scope"

# No budget in config: amem's own default applies.
pack="$(amem context --repo "$repo" ${budget:+--budget "$budget"} 2>/dev/null || true)"

if [ "${is_antigravity:-0}" = "1" ]; then
  if [ -n "$pack" ]; then
    printf '%s' "$pack" | node -e '
      const fs = require("node:fs");
      const text = fs.readFileSync(0, "utf8");
      process.stdout.write(JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: text } }] }));
    ' 2>/dev/null || printf '{}'
  else
    printf '{}'
  fi
else
  [ -n "$pack" ] && printf '%s\n' "$pack"
fi

# Then refresh the local copy for the next session, without making this one wait.
(amem sync </dev/null >/dev/null 2>&1 &)
exit 0
