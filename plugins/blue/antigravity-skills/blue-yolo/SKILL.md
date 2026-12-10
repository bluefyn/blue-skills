---
name: blue-yolo
description: BLUE - fast path from task to open PR with no approval stops. Auto-approves the plan, skips deep checks (interview, doubt pass, baseline, TDD, spec review, browser check, /simplify, e2e, builds), reviews at low level, runs security review only on critical changes, then commits, pushes and opens the PR. Use only when the user explicitly asks for a yolo run or runs /blue-yolo.
---

# BLUE yolo

Run the whole BLUE lifecycle as a yolo run for what the user asked for (a Linear ID, GitHub issue, description, or task key, plus optional `--draft`, `--base <ref>`, `--fresh`).

1. Read `../../skills/blue-factory/SKILL.md` (relative to this skill file) and follow it, including its section on running the whole lifecycle. This starts a yolo run (`blue-factory`, Yolo runs). Record it in `state.run` as soon as `state.json` exists: `blue-start` step 6 creates it, and a resumed task already has one.
2. For each phase, read its skill when you reach it (`../../skills/blue-start/SKILL.md`, `blue-plan`, `blue-code`, `blue-ship`). Start from the task's checkpoint, not from the beginning. Where a step says what a yolo run does, do that instead.
3. Do not stop at the plan or push gate. Invoking `/blue-yolo` is the request to commit, push, and open the PR. Stop only where `blue-factory`'s Yolo runs section says a yolo run still stops.
