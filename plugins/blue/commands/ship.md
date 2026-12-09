---
description: BLUE - ship the current branch. A BLUE task, or a branch built outside BLUE (adopted on the spot), gets a Linear ticket if it has none, goes through verify-all, then gets committed, pushed and opened as a PR. --hold stops before the commit
argument-hint: "[BLU-123 | task key] [--hold] [--draft] [--base <ref>]"
disable-model-invocation: true
---

Run the BLUE ship phase for: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` and follow it: config, task, state, entry gate.
2. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-ship/SKILL.md` and follow it. With no BLUE task for this branch, adopt the branch (blue-ship step 0a) instead of stopping.
3. Running this command is the request to commit, push and open the PR, unless it says `--hold`.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
