---
description: BLUE - implement an approved BLUE plan task by task, test first, then verify the whole change against every acceptance criterion
argument-hint: "[BLU-123 | task key]"
disable-model-invocation: true
---

Run the BLUE code phase for: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` and follow it: config, task, state, entry gate.
2. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-code/SKILL.md` and follow it. This command is the explicit request for `test-driven-development` (manual-only: Read its `SKILL.md`) and `debugging-and-error-recovery` where that skill says to use them.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
