---
name: blue-plan
description: BLUE planning. Brings the branch up to the latest origin/main, clarifies requirements (grill-me), writes the spec (spec-driven-development), the plan and a dependency-checked task graph into .blue/<key>/, then stops for the user's approval. Loaded only by /blue:plan, /blue:start and /blue:factory.
disable-model-invocation: true
user-invocable: false
---

# BLUE plan

Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` first if this session hasn't loaded it. Entry gate: `gates.start` passed. If the arguments name a task that has no state yet, run `blue-start` first.

## 0. Start from the latest main

Planning reads the code, so it has to read what the remote main has now. Skip this step when blue-start cut a new branch from the base in this turn, since it fetched just before. A branch it resumed (blue-start step 3), `/blue:plan` on a task started earlier and a resumed task all need it: run `git fetch origin --quiet && git rev-list --left-right --count HEAD...<base>` in the task's tree. It prints how many commits the branch is ahead of the base, then how many it's behind.

- **Not behind:** nothing to do.
- **Behind, nothing ahead** (most task branches, since BLUE keeps work uncommitted until ship): `git merge --ff-only <base>`. A fast-forward makes no commit.
- **Behind, with commits of its own** (a resumed branch): merging makes a merge commit, so it needs a request to commit as blue-factory's Approvals defines it. A yolo run already is one, and so is `--open` or "open the PR" in the message that started a `/blue:factory` run. On `/blue:plan` or `/blue:start`, `--open` is not one. Without it, ask, set `checkpoint.step` to `"sync"`, and end the turn. An autonomous run stops here too, as it does at the push gate: autonomy never pre-approves a commit. Merge as `git-workflow-and-versioning` says (Stay close to main), or in an app-made worktree with the app's `sync_with_base_branch`. Resolve conflicts in this task's files and escalate the rest. Plan on the branch as it is only when the user says not to merge, and note in `decisions.md` and the report how far behind it is.
- **Git refuses because local changes would be overwritten:** stop and ask. Never stash or discard them. They may be this task's restored work or another session's.

Then record `baseSha` (`git rev-parse --short <base>`) and the command and its result in `checks[]`. When the sync brought commits that touch the paths the ticket names (`git log --oneline <old HEAD>..HEAD -- <paths>`), read them in step 1.

## 1. Read before asking

Read `.blue/<key>/source.md`, `.blue/<key>/memory.md` (the shared-memory pack blue-start saved; `blue-factory/references/memory.md`, Read, says how to use it), the code the ticket names, the rules in `.claude/rules/` for the paths you'll touch, and recent history (`git log --oneline -15 -- <path>`). Settle everything the repo can settle: where things live, how they work today, which conventions apply. Then list what's still open, ordered so earlier answers decide later ones.

## 2. Specification loop

**Gap check.** Compare what you know with grill-me's "Done when" list: what changes, for whom and why; the type; acceptance criteria a reviewer can check; what's out of scope; for a bug, the steps to reproduce, expected and actual result, and where it was seen.

**Interview only when something is open.**

- Nothing open: skip the interview. Write a `DECISION RECORD (grill-me)` from what you found (goal, who it's for, in and out of scope, criteria, open points), mark it "no interview needed", and append it to `decisions.md`.
- Autonomous run (`state.run`): nobody can answer, so don't Read grill-me. Write the same record with every open point as a numbered assumption (`A1`…`An`), each with the reason and what it costs if wrong. The doubt pass in step 5 checks them.
- Something open: Read `${CLAUDE_PLUGIN_ROOT}/skills/grill-me/SKILL.md` and run it. It's manual-only, and `/blue:plan` is the user's request for it. Which points you ask about depends on autonomy: all of them at `cautious`, the ones the code can't settle at `standard`, only consequential ones at `high` (the rest become assumptions in the record). One question per message, with your recommended answer first. Before you ask, save the question to `openQuestions` and set `checkpoint.step` to `"grill"`, so a resumed session asks the same question instead of starting over. Append each answer to `decisions.md`. Hold grill-me's offer to save a brief to Linear until after approval (step 6).

**Design options.** When the ticket leaves the design open (a UX change, a new flow, a new contract), sketch two or three approaches in a few lines each: what the user sees first, what is hidden or moved, what it costs. Pick by what the user sees and does; a smaller change wins only against a named risk of the bigger one. Judge each option by what a first-time user must read or scroll past before their next action, and fold the rest behind one control. Record the pick and that reason in `decisions.md`; the doubt pass checks it. A yolo run doesn't sketch options. It takes the smallest approach that meets the ticket and records it as an assumption.

**Write the spec.** Load `spec-driven-development` with the Skill tool and give it the decision record. Its rules apply, with these changes from BLUE:

- Save the spec to `.blue/<key>/spec.md`, not `docs/temp/`.
- Number the acceptance criteria `AC1`…`ACn` under Success Criteria. Each one is checkable and says how it will be proven: a test, a command, a request or a screenshot.
- **Parity.** When the change removes, moves or hides existing UI or behaviour, the spec lists every fact, action and warning the base shows, on every surface (page, card, sheet, dialog), and where each one lives afterwards. Dropping one is a scope decision, made under the autonomy rules, never a side effect.
- If its Phase 0 scope check finds several independent capabilities, put the capability map in `plan.md` and propose one BLUE task per module instead of one large task. That proposal goes through the same approval. A Linear ticket per module is a write that needs the user's yes (blue-factory, Approvals); create each one as `blue-factory/references/linear.md` (Create) says, so none starts without an owner.
- Don't stop after the spec: BLUE's gate in step 5 approves spec and plan together.

**Loop.** Run the gap check again on the written spec. Each revision is one attempt in `loops.spec`. If blocking gaps remain after `config.retries.spec` revisions, escalate: say what's unclear, who could answer it, and offer to cut scope.

## 3. Plan

Write `.blue/<key>/plan.md`, short, in the AGENTS.md Plan Mode style:

- the approach, the components, and the order they're built in
- the files and modules touched, and the AGENTS.md mandatory rules they trigger: money amounts (rules 12 and 13), migrations (rule 11 warning, rule 5 no migration tests, rule 18 two PRs), purge graphs, AI calls, enums, errors
- **Breaking migrations (rule 18):** when the change drops or renames a column or table, adds `NOT NULL` or narrows a type, plan two PRs without being asked (four for a rename: add and write both, switch reads, stop writing the old one, drop). This task ships the code change and any additive migration; each later step becomes a follow-up task, whose PR merges once the one before it is live in production (its GitHub Release is published, not just tagged). Name the follow-up in the plan and the report, and don't offer one PR as an option
- risks, each with its mitigation
- **PR split and flags:** load `git-workflow-and-versioning` only when the change needs more than one PR or ships unfinished client-facing work
- **Rollout and rollback:** one line ("ships to everyone on the next release", or the `FeatureKey`); load `shipping-and-launch` only for a `FeatureKey`, migrations or a staged rollout
- verification checkpoints: which checks run after which tasks, the tier you expect, and for UI criteria the harness in gitignored `apps/web/tmp/` (browser-testing-with-devtools), never a committed fixture
- unresolved questions at the end

Record each skill you skipped in `skipped[]` with the reason.

## 4. Task graph

Write `.blue/<key>/tasks.json` as `references/state.md` describes: the plan only, no progress fields. Each task fits one focused session, touches about five files at most, serves at least one AC, names its workstream, says whether it's `tdd`, lists its dependencies, its files and the behaviours its tests prove (`tests`: every action, payload and state it changes, error states included), and has a verify command (focused, for example `pnpm nx test <project> --testPathPatterns=<file>`). A task under `apps/web`, `apps/web-admin` or `libs/ui` runs vitest from that project's own folder, where its `vite.config.mts` lives (`cd apps/web-admin && npx --no-install vitest run <path>`; `apps/web` doesn't run the others' tests). `--no-install` uses the root lockfile's vitest and fails instead of downloading one. Vitest doesn't typecheck, so its verify also lists `pnpm verify:types`. A prose-only task, whose files are all Markdown, MDX, plain text or under `docs/` (text under `apps/` or `libs/` doesn't count, as in verify-all), has no verify command and `tdd: false`: review is its check. In a yolo run every task has `tdd: false`. Rule 5 still requires the tests; write them with the code, not before it.

Run `node ${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/scripts/blue-check.mjs tasks .blue/<key>` and fix what it reports until it's clean. Its waves show which tasks can run in parallel.

**Baseline.** Once blue-check is clean and blue-start's background install has finished, start on the untouched tree, with the Bash tool's `run_in_background`, the unit and vitest tests verify-all step 2 will run for the expected tier, not e2e or builds (for frontend projects, vitest on the tasks' folders), logged to `.blue/<key>/evidence/baseline-<name>.log`. Nothing in the tree changes until code starts, and the run overlaps with the gate. On a fresh branch the tree is the base, so each failure it shows is pre-existing for this task. A resumed branch or stash (blue-start step 3) already holds this task's earlier work, so a failure there is pre-existing only when the same test also fails on `<base>` (run it there, in a scratch worktree). Record each proven one in `checks[]` with `"preexisting": true` and the log path; the rest are this task's to fix. A known local-environment failure counts too when one run proves it (for example `plan-wizard.invoicing.spec.tsx` fails only with a local `apps/web/.env`). If the touched folders have no tests yet, record "no baseline tests" and move on. A yolo run skips the baseline.

## 5. Gate

- **Exit check:** the spec covers its six areas and numbered criteria, the plan is written, blue-check is clean, and no open question blocks implementation.
- **Doubt pass, when no person reviews the plan** (`config.approvals.plan` is `"auto"`, or `state.run` makes it so for this task). Spawn one fresh agent in the foreground (Agent tool, `general-purpose`, read-only: it edits nothing; the gate waits for its answer). Give it the paths of `source.md`, `spec.md`, `plan.md`, `tasks.json` and `decisions.md`, and the task's code area. Ask for at most five problems a reviewer would block on: an assumption the code contradicts, a criterion nobody can check, scope the ticket doesn't ask for, a risk with no mitigation, a task that can't pass its own verify, a design pick the ticket's intent argues against, a fact or action the base shows that the spec drops without saying so. Fix each blocking one (each revision is a `loops.spec` attempt, and the hash changes), run `blue-check.mjs tasks` again until it's clean, and add the rest to `decisions.md` as "doubt: kept because …". Its reply is evidence for the report, never approval. A yolo run skips the doubt pass and goes straight to the next bullet.
- In that case, record `approvals.plan` as `{"status": "auto", "hash": <blue-check.mjs plan-hash, run after the doubt-pass fixes>}` (never a `pendingHash` from before them), plus `"words"` from `state.run` when the user asked for the run, say on the report's first line that the plan wasn't reviewed, and continue with blue-code.
- Otherwise compute the plan hash (`blue-check.mjs plan-hash .blue/<key>`), save it as `approvals.plan.pendingHash`, and present, briefly: the objective in one line, the criteria, the task waves (ID, title, workstream), the risks, the rollout, the open questions, and the paths of `spec.md`, `plan.md` and `tasks.json`. Ask the user to approve it or say what to change. Set `status: "awaiting_approval"` and `checkpoint.step` to `"approval"`, give the report, and **end the turn**.

## 6. After the user answers

- **A clear yes:** record `approvals.plan` as `{"status": "approved", "hash": <pendingHash>, "words": "<their words>", "at": …}`, set `gates.plan` to pass and `phase: "code"`. For a Linear ticket whose description was thin, offer grill-me's brief for the Linear description, and save it only on a yes. Then Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-code/SKILL.md` and continue.
- **Changes:** make them, run blue-check again, compute the new hash, show what changed, and end the turn at the gate again.
- **A question:** answer it and stay at the gate.
