---
name: blue-code
description: BLUE implementation. Executes an approved BLUE plan task by task with test-driven development and bounded fix loops, triages work into workstreams and their skills, then verifies the whole change against every acceptance criterion. Loaded only by /blue:code and /blue:factory.
disable-model-invocation: true
user-invocable: false
---

# BLUE code

Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` first if this session hasn't loaded it.

## 0. Entry gate

Compute the current plan hash (`blue-check.mjs plan-hash .blue/<key>`), then:

| State | Do |
|---|---|
| no `plan.md` or `tasks.json` | stop and point to `/blue:plan` |
| `approvals.plan` approved or auto, and the hash matches | go |
| `status: "awaiting_approval"`, the user ran `/blue:code`, and the hash equals `approvals.plan.pendingHash` | running the command is the approval: record `words: "/blue:code"` with that hash, and say so on the first line |
| `status: "awaiting_approval"` and the hash differs from `pendingHash` | the files changed after the user saw them: show what changed, ask for approval, and end the turn |
| the hash differs from the approved one | show what changed in the spec, plan or tasks, ask for approval again, and end the turn. In an autonomous run, re-record it as blue-factory's Approvals section says and go |

Build what the approved plan says. Don't redefine scope.

Before the first production edit, read the result of the baseline blue-plan started (`evidence/baseline-*.log`). Write the first task's failing test while it runs, and wait for its exit notice instead of polling. A test written during the run can land in its log, so a baseline failure in a file this task wrote or changed is never pre-existing. If it never ran (a resumed or older task), start it now on the untouched tree. A yolo run has no baseline, so skip this.

## 1. Triage

- Group the tasks by workstream and pick the skills each needs from `references/skills.md`. Frontend tasks usually need `frontend-ui-engineering`, plus `atomic-design` for component work and `frontend-design` for new or reshaped screens. Backend rules in `.claude/rules/` load by path. Save the choice in `state.skills.code`, so a resumed session uses the same skills.
- Work through the waves from `blue-check tasks` in order.
- **Parallel:** when `config.parallel.enabled` and a wave has two or more tasks whose `files` don't overlap, and none of them touches a shared registration file (a module's providers, `index.ts` barrels, `package.json`, `pnpm-lock.yaml`, the migrations folder, `feature-catalog.ts`), give each task to its own subagent, up to `config.parallel.maxAgents`. Each subagent gets the task JSON, the text of its criteria, the AGENTS.md mandatory rules, and these limits: edit only the listed files, never commit, and report the diff summary and the verify output. When they're done, run each task's verify command yourself; a subagent's report isn't evidence. Otherwise work one task at a time.

## 2. Task loop

For each task, with up to `config.retries.task` attempts:

1. Set `tasks.<id>.status` to `in_progress` in state.json and update the checkpoint. Never edit `tasks.json` to track progress: it's the approved plan, and any edit changes the plan hash. The only edit during code is a plan change under Deviations below, which needs approval again.
2. **Prose-only task** (every file is Markdown, MDX, plain text or under `docs/`, but not text under `apps/` or `libs/`, which the app can load at runtime; `blue-check` uses triage's `isProseFile`): there is nothing to run, so skip the tests and the verify command. Check the text against the code it describes (every command, path and name it mentions), record that as the evidence, and go to step 7.
3. **Test first** when `tdd` is true: Read `${CLAUDE_PLUGIN_ROOT}/skills/test-driven-development/SKILL.md` (it's manual-only, so the Skill tool refuses it) and follow it. Write the failing test, run it, and confirm it fails for the expected reason. Record that red output. For a bug, the test reproduces it. Whatever `tdd` says, a test that passes before any change (parity, characterisation) proves nothing yet: break the code it covers once, see it fail, revert, and record that red. Keep a copy first (`cp <file> .blue/<key>/evidence/`) and copy it back after. A yolo run skips the red proofs. It writes the tests with the code and runs them in step 5. Never write tests for migrations (rule 5).
4. Implement, using the skills chosen in Triage (section 1). Prefer Edit and Write: the lint hook runs on those. After a scripted edit, lint the touched files yourself (`node_modules/.bin/oxlint <files>`, then eslint). Fix what they report.
5. Run the task's verify commands and record each one in `checks[]`. vitest doesn't typecheck: a frontend task isn't green until `pnpm verify:types` is, even when the plan forgot to list it.
6. **On a failure**, follow the loop protocol in blue-factory.
7. **On a pass**, check the task's acceptance. Add the evidence (command and result line) to `tasks.<id>.evidence` in state.json, set its status to `done`, and point the checkpoint at the next task.

**Deviations.** A change the plan didn't foresee but the task's intent covers (a missing import, a test helper): make it and log it in `decisions.md`. A change to scope, a public contract, the schema, dependencies or cost: ask, as autonomy allows. That's a plan change, so update `plan.md` and `tasks.json`. The plan hash changes, and the user approves the change before you build it.

## 3. Whole-change verification

The task checks prove the pieces. This step proves the change as a whole, with up to `config.retries.verify` rounds.

**Prose only.** When triage (step 1) reports `codeAffected: false`, the change has nothing to run. Skip the checks in steps 1 and 2 and add them to `skipped[]` with the reason "prose only". The criteria sweep (step 3) then uses the text itself as evidence, and ship's verify-all takes its review-only shortcut.

1. **Tier.** `node scripts/pr-review/triage.mjs --base <base> > .blue/<key>/evidence/triage.json` (pr-triage step 1). Run the checks verify-all step 2 sets for that tier. A yolo run runs the `mid` checks at every tier (`pnpm verify:types` and the affected unit and vitest tests), never e2e or builds.
2. **UI.** When triage reports `uiAffected`, prove each UI criterion in a browser with `browser-testing-with-devtools`. This is a quick pass over the changed screens at desktop width; the full UI check runs in ship. A yolo run skips it, and a UI criterion's evidence is its component test.
3. **Criteria sweep.** For every AC, write down the evidence that proves it: a test name with its passing run, a request with its response, or a screenshot path. A criterion without evidence isn't done.
3b. **Spec review** (a yolo run skips it). One fresh read-only agent (Agent tool, `general-purpose`) gets `source.md`, `spec.md`, `REVIEW.md` and the whole diff against the base, new files included. It reports at most five problems: a criterion the code doesn't meet (tests passing isn't enough), something the base showed or did that is now gone without the spec saying so, a change that doesn't deliver the ticket's intent, a change to files or features the plan didn't name, an evidence line that claims more than its test proves, and, outside the diff, a caller or way in (a route, a deep link, a prop or callback another component reads) that the change breaks. Blocking ones go through this loop: fix the code or the evidence, and edit `spec.md` only when the criterion itself was wrong (that re-approves, blue-factory Approvals). Save the reply to `evidence/spec-review.md`. It is evidence, never approval.
4. **Classify each failure.** *Blocking*: a mandatory check is red, a criterion is unproven, or there's a security problem. *Pre-existing*: recorded in `checks[]` with `"preexisting": true` (blue-plan's Baseline rules, which a resumed branch only meets with proof on the base), or proven on the base now. Being in the baseline log alone isn't enough. *Flaky*: fails, then passes on two reruns; record it. Fix the blocking ones, rerun the affected checks, and repeat up to the cap.
5. Record `verification: {"tier", "tree": <blue-check.mjs tree>, "at"}` in state.

## 4. Gate

When every task is done, every AC has evidence, and the mandatory checks are green or proven pre-existing: set `gates.code` to pass, `phase: "ship"` and the checkpoint to ship. Report with one line per criterion and its evidence. Under `/blue:code`, the next step is `/blue:ship`. Under `/blue:factory`, Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-ship/SKILL.md` and continue.

Otherwise set `status: "blocked"`, add the escalation, report, and end the turn.
