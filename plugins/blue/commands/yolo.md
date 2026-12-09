---
description: BLUE - fast path from task to open PR with no approval stops. Auto-approves the plan, skips the deep checks (interview, doubt pass, baseline, TDD, spec review, browser check, /simplify, e2e, builds), reviews with /code-review low and runs the security review only on critical changes, then commits, pushes and opens the PR
argument-hint: "[BLU-123 | #1640 | description | task key] [--draft] [--base <ref>] [--fresh]"
disable-model-invocation: true
---

Run the whole BLUE lifecycle as a yolo run for: $ARGUMENTS

1. Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` and follow it, including its section on running the whole lifecycle. This command starts a yolo run (blue-factory, Yolo runs). Record it in `state.run` as soon as `state.json` exists: blue-start step 6 creates it, and a resumed task already has one.
2. For each phase, Read its skill when you reach it: `${CLAUDE_PLUGIN_ROOT}/skills/blue-start/SKILL.md`, `blue-plan`, `blue-code`, `blue-ship`. Start from the task's checkpoint, not from the beginning. Where a step says what a yolo run does, do that instead.
3. Don't stop at the plan or push gate. Running this command is the request to commit, push and open the PR. Stop only where blue-factory's Yolo runs section says a yolo run still stops.

The BLUE skills are hidden on purpose so that only `/blue` commands load them. Read them with the Read tool; the Skill tool can't load them.
