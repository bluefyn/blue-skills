---
description: BLUE - show where a BLUE task stands next to the team's process, with its gates, plan approval, skills, tasks, the PR's CI and reviews, and the next step. It only reads
argument-hint: "[all | BLU-123 | task key] [--offline] [--line]"
disable-model-invocation: true
---

Show the BLUE status for: $ARGUMENTS

1. Run `node ${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/scripts/blue-status.mjs` in the session's folder, followed by each argument above in single quotes. Unquoted, a key like `#1640` starts a shell comment and the shell drops the rest.
2. Show the output exactly as printed, in a code block, and add nothing. Exit 1 means no task matches the key, and the output names the known tasks. Exit 2 is a usage or git error.

This command only reads. Skip blue-factory's "Every command starts here" steps, load no BLUE skill and change no state.
