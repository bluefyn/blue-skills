---
description: BLUE - import a task (Linear ID, GitHub issue or a description) and go straight into planning, which stops for your approval
argument-hint: "[BLU-123 | #1640 | description of the work] [--base <ref>] [--fresh]"
disable-model-invocation: true
---

Run the BLUE start phase for: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` and follow it: config, task, state, entry gate.
2. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-start/SKILL.md` and follow it. It ends by reading `${CLAUDE_PLUGIN_ROOT}/skills/blue-plan/SKILL.md` and planning in the same turn, up to the plan approval.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
