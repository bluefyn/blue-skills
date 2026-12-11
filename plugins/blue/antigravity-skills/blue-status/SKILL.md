---
name: blue-status
description: BLUE - show where a BLUE task stands next to the team's process, with its gates, plan approval, skills, tasks, the PR's CI and reviews, and the next step. Use when the user asks for BLUE task status or runs /blue-status. Read-only.
---

# BLUE status

Show the BLUE status for whatever arguments the user gave (`all`, a task key like `BLU-123` or `#1640`, `--offline`, `--line`, or none).

1. Locate `blue-status.mjs` relative to this skill file: `../../skills/blue-factory/scripts/blue-status.mjs` (inside the `blue` plugin root).
2. Run `node <path-to-blue-status.mjs>` in the workspace directory, passing each argument in single quotes. Unquoted, a key like `#1640` starts a shell comment and the shell drops the rest.
3. Show the output verbatim in a fenced code block and add nothing. Exit 1 means no task matches the key (the output lists known tasks). Exit 2 is a usage or git error.

This skill only reads. Skip `blue-factory`'s "Every command starts here" steps, load no other BLUE skill, and change no state.
