---
name: blue-plan
description: "Writes or revises a BLUE task's spec, plan and dependency graph in .blue/ for approval."
disable-model-invocation: true
user-invocable: false
---

# BLUE plan

First follow `../blue-factory/SKILL.md` for this request, unless already loaded. Entry gate: `gates.start` passed. If the arguments name a task that has no state yet, run `blue-start` first.

## 0. Sync with the target

Skip a fresh branch just cut by blue-start. Otherwise run `git fetch origin --quiet && git rev-list --left-right --count HEAD...<base>` in the task tree. Read ahead and behind counts.

- Behind only, use `git merge --ff-only <base>`. Never stash or overwrite local changes.
- Diverged, merge only with commit permission per factory Approvals. Standalone start or plan with `--open` does not grant it. Otherwise ask and checkpoint `sync`. Resolve only in-scope conflicts. If the user declines, record the divergence.

Record `baseSha` and the result in `checks[]`. Read new commits touching ticket paths in step 1.

## 1. Read before asking

Read `.blue/<key>/source.md`, `.blue/<key>/memory.md` (the shared-memory pack blue-start saved; `../blue-factory/references/memory.md`, Read, says how to use it), the code the ticket names, the rules in `.claude/rules/` for the paths you'll touch, and recent history (`git log --oneline -15 -- <path>`). Settle everything the repo can settle: where things live, how they work today, which conventions apply. Then list what's still open, ordered so earlier answers decide later ones.

## 2. Specification loop

Check the goal, audience, type, scope and testable outcomes. For bugs include reproduction steps, expected and actual outcomes and environment.

- If settled, record the decisions in `decisions.md` and skip interviewing. For an autonomous run log each unresolved assumption, reason and consequence. Escalate unsafe unknowns.
- Otherwise follow `../grill-me/SKILL.md` through the decision record only. Apply factory autonomy. Save each question to `openQuestions` and checkpoint `grill` before asking. Append answers to `decisions.md`. Defer any Linear brief until approval.

**Design options.** When the ticket leaves the design open (a UX change, a new flow, a new contract), sketch two or three approaches in a few lines each: what the user sees first, what is hidden or moved, what it costs. Pick by what the user sees and does; a smaller change wins only against a named risk of the bigger one. Judge each option by what a first-time user must read or scroll past before their next action, and fold the rest behind one control. Record the pick and that reason in `decisions.md`; the doubt pass checks it. A yolo run doesn't sketch options. It takes the smallest approach that meets the ticket and records it as an assumption.

**Write the spec.** Give the decision record to `../spec-driven-development/SKILL.md`. Keep BLUE's combined spec and plan gate.

- **Parity.** When the change removes, moves or hides existing UI or behaviour, the spec lists every fact, action and warning the base shows, on every surface (page, card, sheet, dialog), and where each one lives afterwards. Dropping one is a scope decision, made under the autonomy rules, never a side effect.
- If its Phase 0 scope check finds several independent capabilities, put the capability map in `plan.md` and propose one BLUE task per module instead of one large task. That proposal goes through the same approval. A Linear ticket per module is a write that needs the user's yes (blue-factory, Approvals); create each one as `../blue-factory/references/linear.md` (Create) says, so none starts without an owner.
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

Record any required check you could not run and why.

## 4. Task graph

Write the plan in `.blue/<key>/tasks.json` per `../blue-factory/references/state.md`. Keep progress in state. Aim for five files or fewer per task. Specify workstream, dependencies, files, ACs, `tdd`, behaviors to test (actions, payloads, states and errors) and focused verification.

- Backend example: `pnpm nx test <project> --testPathPatterns=<file>`.
- For `apps/web`, `apps/web-admin` and `libs/ui` run `npx --no-install vitest run <path>` in the owning project. Add the type gate for the actual base.
- For prose only per verify-all step 1, use review, no verify command and `tdd: false`. Yolo sets `tdd: false` for every task and still requires business logic tests.

Run `node "<factory>/scripts/blue-check.mjs" tasks .blue/<key>` and fix what it reports until it's clean. Its waves show which tasks can run in parallel.

**Baseline.** Except in yolo or prose-only work, once the install finishes, run the affected unit and Vitest checks from verify-all step 2 against the untouched tree. Overlap with approval if the host supports it. Capture exits and logs in `evidence/baseline-<name>.log`. Record missing tests. A failure is pre-existing only when reproduced on the base, which a resumed branch or stash may differ from. Save the proof in `checks[]`.

## 5. Gate

- **Exit check:** the spec covers its six areas and numbered criteria, the plan is written, blue-check is clean, and no open question blocks implementation.
- **Doubt pass, when no person reviews the plan** (`config.approvals.plan` is `"auto"`, or `state.run.autonomous` makes it so for this task). Use a fresh read-only reviewer when permitted, otherwise perform and label a self-review. Supply the paths of `source.md`, `spec.md`, `plan.md`, `tasks.json` and `decisions.md`, and the task's code area. Ask for at most five problems a reviewer would block on: an assumption the code contradicts, a criterion nobody can check, scope the ticket doesn't ask for, a risk with no mitigation, a task that can't pass its own verify, a design pick the ticket's intent argues against, a fact or action the base shows that the spec drops without saying so. Fix each blocking one (each revision is a `loops.spec` attempt, and the hash changes), run `blue-check.mjs tasks` again until it's clean, and add the rest to `decisions.md` as "doubt: kept because …". Its reply is evidence for the report, never approval. A yolo run skips the doubt pass and goes straight to the next bullet.
- For auto approval only, record `approvals.plan` as `{"status": "auto", "hash": <blue-check.mjs plan-hash, run after the doubt-pass fixes>}` (never a `pendingHash` from before them), plus `"words"` from `state.run` when the user asked for the run, set `gates.plan.status: "pass"` and `phase: "code"`, disclose auto approval and continue with blue-code.
- Otherwise compute the plan hash (`blue-check.mjs plan-hash .blue/<key>`), save it as `approvals.plan.pendingHash`, and present, briefly: the objective in one line, the criteria, the task waves (ID, title, workstream), the risks, the rollout, the open questions, and the paths of `spec.md`, `plan.md` and `tasks.json`. Ask the user to approve it or say what to change. Set `status: "awaiting_approval"` and `checkpoint.step` to `"approval"`, give the report, and **end the turn**.

## 6. After the user answers

- **A clear yes:** recompute the hash. If it differs from `pendingHash`, show the changes and return to step 5. Otherwise record `approvals.plan` as `{"status": "approved", "hash": <pendingHash>, "words": "<their words>", "at": …}`, set `gates.plan` to pass and `phase: "code"`. For a Linear ticket whose description was thin, offer grill-me's brief for the Linear description, and save it only on a yes. Continue with `../blue-code/SKILL.md` within the requested scope.
- **Changes:** make them, run blue-check again, compute the new hash, show what changed, and end the turn at the gate again.
- **A question:** answer it and stay at the gate.
