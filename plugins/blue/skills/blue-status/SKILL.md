---
name: blue-status
description: "Shows progress, gates and next steps for a BLUE task in .blue/. Excludes standalone CI checks."
user-invocable: false
---

# BLUE status

Run `node "<absolute path to ../blue-factory/scripts/blue-status.mjs>"` from the workspace. Resolve the script relative to this skill. Pass only the requested key or `all`, `--offline` and `--line` as separate arguments. Quote keys such as `'#1640'`.

Show the output in a code block. For a suggested `/blue:<phase>` command, give the installed equivalent when it differs, e.g. `/blue-code` on Antigravity or `$blue:blue-code` on Codex. Exit 1 lists available tasks for an unknown key. Exit 2 means usage or Git error. Read only, without loading the lifecycle.
