---
name: correct
description: "Turns recurring agent mistakes into enforceable repo checks when asked to prevent repeats."
disable-model-invocation: true
---

# Correct

Find repeat mistakes in the reported cases, recent reverts, review comments and existing rules. Group by cause and cite at least two occurrences before treating a pattern as recurring. Stay within the requested area.

## Fix each class at the highest level that works

1. **Eliminate it with architecture.** Give each piece of state one owner and each task one supported way. Hide internals so the wrong import fails. Replace hand-synced lists with one source of truth. Delete old ways and dead code an agent would copy.
2. **Enforce it with types so the bad state can't be written.** If bad code still compiles, add a lint or CI check whose error names the file, type, or function to use instead. If the pattern is already common, fail only when a change adds more.
3. **Test the behavior.** Fix or delete any test that still passes when the behavior it checks breaks, or that fails when only the internals change.
4. **Write docs or agent rules last, only for judgment calls.** Nothing fails when an agent skips them.

## Fix and prove

Prioritize the most frequent in-scope class. Prove the check fails on a real past example and passes on corrected code. Run the same command CI uses. Keep unrelated fixes separate. Commit or push only on request.

Point existing guidance to its enforcement and remove redundant rules. Report the evidence, chosen control, tradeoff and any shared-memory entry the new check supersedes.
