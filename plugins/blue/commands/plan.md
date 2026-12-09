---
description: BLUE - clarify requirements, write the spec, plan and task graph for a BLUE task, then stop for your approval
argument-hint: "[BLU-123 | task key] [--autonomy cautious|standard|high]"
disable-model-invocation: true
---

Run the BLUE plan phase for: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` and follow it: config, task, state, entry gate.
2. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-plan/SKILL.md` and follow it. It stops at the plan approval; implementation starts only after the user approves.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
