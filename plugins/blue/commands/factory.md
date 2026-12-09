---
description: BLUE - run the whole lifecycle (start, plan, code, ship) for a task, or resume one from its last checkpoint; stops at the plan and push approvals
argument-hint: "[BLU-123 | #1640 | description | task key] [--autonomy cautious|standard|high] [--autonomous] [--open] [--draft] [--base <ref>] [--fresh]"
disable-model-invocation: true
---

Run the whole BLUE lifecycle for: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` and follow it, including its section on running the whole lifecycle.
2. For each phase, Read its skill when you reach it: `${CLAUDE_PLUGIN_ROOT}/skills/blue-start/SKILL.md`, `blue-plan`, `blue-code`, `blue-ship`. Start from the task's checkpoint, not from the beginning.
3. Stop at every gate the factory names.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
