---
name: blue-code
description: "Implements an approved BLUE task graph, runs its tests and verifies each acceptance criterion."
disable-model-invocation: true
user-invocable: false
---

# BLUE code

First follow `../blue-factory/SKILL.md` for this request, unless already loaded.

## 0. Entry gate

Compute the current plan hash (`blue-check.mjs plan-hash .blue/<key>`), then:

| State | Do |
|---|---|
| missing spec, plan, tasks or approval record | stop and point to `/blue:plan` |
| `approvals.plan` approved or auto, and the hash matches | go |
| `status: "awaiting_approval"`, the user ran `/blue:code`, and the hash equals `approvals.plan.pendingHash` | running the command is the approval: record the invocation, time and matching hash as approved, set `gates.plan.status: "pass"` and `phase: "code"`, and disclose it |
| `status: "awaiting_approval"` and the hash differs from `pendingHash` | the files changed after the user saw them: show what changed, ask for approval, and end the turn |
| the hash differs from the approved one | show what changed in the spec, plan or tasks, ask for approval again, and end the turn. Only autonomous corrections made by BLUE within scope qualify for the factory re-approval rule |

If no row permits implementation, stop for approval. On entry set `status: "in_progress"` and checkpoint the next unfinished task.

Read the baseline exit and log before edits. If absent, apply blue-plan step 4, including its skip rules. Do not mix test edits into a running baseline.

## 1. Triage

- Group the tasks by workstream and pick the skills each needs from `../blue-factory/references/skills.md`. Frontend tasks usually need `frontend-ui-engineering`, plus `atomic-design` for component work and `frontend-design` for new or reshaped screens. Apply the relevant backend rules in `.claude/rules/`. Save the choice in `state.skills.code`, so a resumed session uses the same skills.
- Work through the waves from `blue-check tasks` in order.
- Parallel work requires permitted agents, `config.parallel.enabled` and independent tasks in the same wave with disjoint files. Serialize shared registrations, barrels, manifests, migrations and lockfiles. Limit concurrency to `config.parallel.maxAgents`. Supply each worker its task, criteria, applicable rules and file boundaries. No commits. Collect changes and verification logs. Run the required checks on the combined tree yourself.

## 2. Task loop

For each task, with up to `config.retries.task` attempts:

1. Set `tasks.<id>.status` to `in_progress` in state.json and update the checkpoint. Never edit `tasks.json` to track progress: it's the approved plan, and any edit changes the plan hash. The only edit during code is a plan change under Deviations below, which needs approval again.
2. **Prose-only task** (every file is Markdown, MDX, plain text or under `docs/`, but not text under `apps/` or `libs/`, which the app can load at runtime; `blue-check` uses triage's `isProseFile`): there is nothing to run, so skip the tests and the verify command. Check the text against the code it describes (every command, path and name it mentions), record that as the evidence, and go to step 7.
3. For `tdd: true`, follow `../test-driven-development/SKILL.md` and record the red proof. For parity tests also prove they detect a broken behavior. Yolo skips red proofs, never the required tests. No migration tests (rule 5).
4. Implement using the selected skills. Without lint hooks, run the checkout's lint commands on changed files.
5. Run focused verification and record each command in `checks[]`. Run shared checks such as `pnpm verify:types` once for tasks on the same completed wave and tree. Vitest alone cannot establish type safety.
6. On failure use the factory's retry protocol.
7. Mark a task done only after its acceptance and required checks pass. Record the command and result in `tasks.<id>.evidence` and checkpoint the next unfinished task.

**Deviations.** A change the plan didn't foresee but the task's intent covers (a missing import, a test helper): make it and log it in `decisions.md`. A change to scope, a public contract, the schema, dependencies or cost: ask, as autonomy allows. That's a plan change, so update `plan.md` and `tasks.json`. The plan hash changes, and the user approves the change before you build it.

## 3. Whole-change verification

The task checks prove the pieces. This step proves the change as a whole, with up to `config.retries.verify` rounds.

1. **Tier.** Run `pr-triage` steps 1–2 against `state.base` including untracked files. Save the JSON in `evidence/triage.json` and record the final tier and reasons separately. Capture `node "<factory>/scripts/blue-check.mjs" snapshot <base>`. Run verify-all step 2 at that tier, reusing matching checks. Yolo runs mid checks only, without e2e or builds. When `codeAffected: false` skip executable and UI checks and prove the criteria from the text.

2. **UI.** When triage reports `uiAffected`, prove each UI criterion in a browser with `browser-testing-with-devtools`. This is a quick pass over the changed screens at desktop width; the full UI check runs in ship. A yolo run skips it, and a UI criterion's evidence is its component test.
3. **Criteria sweep.** For every AC, write down the evidence that proves it: a test name with its passing run, a request with its response, or a screenshot path. A criterion without evidence isn't done.
3b. **Spec review** (a yolo run skips it). Use a fresh read-only reviewer if permitted, otherwise label a separate self-review. Supply `source.md`, `spec.md`, `REVIEW.md` and the whole diff against the base, new files included. Check for a criterion the code doesn't meet (tests passing isn't enough), something the base showed or did that is now gone without the spec saying so, a change that doesn't deliver the ticket's intent, a change to files or features the plan didn't name, an evidence line that claims more than its test proves, and, outside the diff, a caller or way in (a route, a deep link, a prop or callback another component reads) that the change breaks. Blocking ones go through this loop: fix the code or the evidence, and edit `spec.md` only when the criterion itself was wrong (that re-approves, blue-factory Approvals). Save the reply to `evidence/spec-review.md`. It is evidence, never approval.
4. **Classify each failure.** *Blocking*: a mandatory check is red, a criterion is unproven, or there's a security problem. *Pre-existing*: recorded in `checks[]` with `"preexisting": true` (blue-plan's Baseline rules, which a resumed branch only meets with proof on the base), or proven on the base now. Being in the baseline log alone isn't enough. *Flaky*: fails, then passes on two reruns; record it. Fix the blocking ones, rerun the affected checks, and repeat up to the cap.
5. Confirm the snapshot is unchanged. If it moved, re-triage and refresh affected evidence before passing. Store its fields with `tier`, `at` and `checkIndexes` for the current checks in `state.verification` (`../blue-factory/references/state.md`).

## 4. Gate

When every task is done, every AC has evidence, and the mandatory checks are green or proven pre-existing: set `gates.code` to pass, `phase: "ship"` and the checkpoint to ship. Report with one line per criterion and its evidence. Under `/blue:code`, the next step is `/blue:ship`. Under factory or yolo, read `../blue-ship/SKILL.md` and continue.

Otherwise set `status: "blocked"`, add the escalation, report, and end the turn.
