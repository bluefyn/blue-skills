---
name: blue-ship
description: BLUE shipping. Takes a verified BLUE task, or a branch built outside BLUE that it adopts, to an open PR - a Linear ticket (created when the task has none), named branch, verify-all with its reviews, a PR description with acceptance-criteria evidence, migration notes, rollout and rollback - then commits, pushes and opens the PR, since running /blue:ship is the request to (--hold stops before the commit). Re-run on an open or merged PR to update it or close out the task. Loaded only by /blue:ship and /blue:factory.
disable-model-invocation: true
user-invocable: false
---

# BLUE ship

Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/SKILL.md` first if this session hasn't loaded it.

## Runs without you

Run `/blue:ship` and switch to other work. Its questions come in the preflight, before step 2. After that it asks only at the later `waiting` ends below (the push gate, a re-ship out of review rounds, and a PR closed without merging) and runs to one of three ends, named on the report's first line (`BLUE · BLU-123 · ship → shipped`):

| End | When | The report gives |
|---|---|---|
| `shipped` | the PR is open or updated, or a re-ship (step 5) finds it merged | the PR link and verify-all's summary line, or when it merged. State has `status: "complete"` once merged |
| `blocked` | a loop reached its cap, a check can't pass, or a review ran above its cap | the `escalations[]` entry: what failed, what was tried, the options. State has `status: "blocked"` |
| `waiting` | only the user can settle it: a preflight question, the push gate of a `/blue:factory` run or `--hold`, or a re-ship (step 5) whose review rounds are used up or whose PR was closed without merging | the one question. State has `status: "awaiting_approval"` |

A ship turn ends nowhere else, except to wait on a background command or agent, and each wait ends with a notice: commands run through `time-limit.mjs`, and each review or security agent starts with a watchdog, a background `sleep` of `config.waits.reviewMinutes` whose notice stops the agent if it hasn't reported (blue-factory, "A called skill never ends the turn"). Every loop has a cap: checks `config.retries.verify`, reviews `config.review.maxRounds`, findings, commits and pushes `config.retries.ship`. `npm test` in the blue-skills repo walks every path through this protocol and fails if one doesn't reach an end (`blue-contract.mjs`).

### Preflight

Steps 0, 0a, 0b and 1 are the preflight. Their questions (which uncommitted files belong to the task, whether a Linear issue it found is this work, whether to take over a ticket assigned to someone else, whether to switch branch with other files in the tree, Linear not connected) and these checks are the only things a ship run asks about:

1. `gh auth status` passes.
2. The change has migrations (`libs/database/src/migrations/`): ask whether verify-all may run them against the local database. Without a yes, verify-all leaves them alone, adds them to `skipped[]` and says so under Testing.
3. A backend app changed (`apps/*-api`, `apps/worker`, `apps/scheduler` or a backend lib), so a critical tier runs e2e: Postgres and Redis are up (`docker compose ps`). Start them if they're down (`docker compose up -d postgres redis`), and ask only if that fails.

Ask every open question in one message and end with `waiting`. When nothing is open, ask the host to keep the machine awake (`request_keep_awake` with `until: "session_idle"`, where the host offers it) and go on to step 2. From there the run asks nothing except at the push gate (`/blue:factory` or `--hold`), and in step 5 when a re-ship has used up its review rounds or finds its PR closed without merging.

## 0. Entry gate

- **No BLUE task for this branch** (blue-factory's Task step found none, and the current branch isn't the base): adopt the branch (step 0a) instead of stopping.
- `gates.code` must have passed, or be `adopted`. Otherwise stop and point to `/blue:code`.
- **No Linear ticket** (`state.source.type` isn't `linear`): create one (step 0b). This comes before the jump to step 5, so a task that already has a PR gets one too.
- **A Linear ticket with no owner:** give it one, as `blue-factory/references/linear.md` (Pick up) says. This also comes before the jump to step 5.
- If `state.pr` is set, go to step 5.
- Compare `node ${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/scripts/blue-check.mjs tree` with `verification.tree`. If they match, the code phase's verification evidence still holds. If they differ, run the tier's checks again (verify-all step 2; in a yolo run, the `mid` checks as blue-code says) before review and record them.

## 0a. Adopt a branch built outside BLUE

Work built in chat or by hand ships through the same reviews and PR path, without going back through start, plan and code. Adopting writes the minimum state the rest of this skill reads.

1. **Key and type.** A ticket key in the arguments or the branch name (`BLU-123`) is the key. Otherwise the key is the branch's slug: `feat/agent-mark-loaders` gives `agent-mark-loaders`, and step 0b creates the ticket. The type is the branch prefix; a branch without one is classified as blue-start step 4 says.
2. **This task's files.** Run `git diff --name-only <base>...HEAD && git status --porcelain --untracked-files=all` in one command (the flag lists each untracked file, never a whole folder, so step 4 stages nothing unlisted): the branch's commits plus its uncommitted and untracked files. Committed files ship with the PR whatever step 4 stages, so they all belong to this task: if one is another task's work, stop and say so (the fix is the worktree step 1 describes). If some uncommitted or untracked files look like another task's work (an unrelated area, another session's files), ask which belong to this task. The committed files plus that answer are the list step 4 stages, so nothing else rides along.
3. **State.** Create `.blue/<key>/` (blue-start step 6's ignore check applies) with:
   - `state.json`: `adopted: true`, `files` (step 2's list), `phase: "ship"`, `status: "in_progress"`, the workspace fields (blue-start step 5), and `gates.start`, `gates.plan` and `gates.code` each `{ "status": "adopted", "evidence": "built outside BLUE: no plan approval, no code gate" }`.
   - `spec.md`: the goal in two or three sentences and acceptance criteria `AC1…ACn`, taken from what the user asked for (this session, the ticket or the commit messages). Write down only what the change claims to do; don't invent criteria. Its first line says the spec was written after the code. With no `plan.md`, it ends with the `Rollout` and `How to revert` lines step 2 needs, worked out from the diff: the flag to turn off, or the release to redeploy and whether any migration's `down` works.
   - `decisions.md`: the heading, `Adopted at ship on <date>: no plan was approved before coding`, and any decision made while building that a reviewer should know.
4. **Skipped.** Add the plan approval, the task graph and the code phase's test-first proofs to `skipped[]`, with the reason "adopted". There's no code-phase verification to reuse, so verify-all step 2 runs the tier's checks in full.
5. Carry on with step 0b when there's no ticket, then step 1. The PR description's Review section says the work was adopted, with no BLUE plan approval before coding.

## 0b. Create the Linear ticket

Every PR ships with a Linear ticket. A task without one (adopted without a key, or started from a plain request or a GitHub issue) gets one here, before review:

1. **Look for one first.** Run `list_issues` with `team` set to `config.taskSource.team`, two or three keywords from the goal as `query`, and `limit: 10`. If one looks like this work, ask whether to use it instead. If the answer is yes, record it (item 4), move it to the status item 3 would give it unless it's already further along, and give it an owner as `blue-factory/references/linear.md` (Pick up) says.
2. **Set the goals.** The title is `<area>: <what changes>`, under 80 characters. The description has `## Goal` (one or two sentences on what's true once this ships), `## Acceptance criteria` (spec.md's `AC1…ACn`, word for word) and `## Out of scope` when the spec has one. Take all of it from spec.md and never invent a criterion. Then run `unslop` on the title and every sentence.
3. **Create it** with `save_issue`: `team`, `title`, `description`, `assignee: "me"`, the label for the type (`fix` is Bug, `feat` is Feature, anything else is Improvement) and `state`. Set `state` to `config.linear.transitions.start` while there's no PR, or to `config.linear.transitions.prOpened` when the branch already has one (`gh pr view <branch>`). If that transition is `null`, leave `state` out. Then read the ticket back (`blue-factory/references/linear.md`, Check): it counts as created once the read-back shows its owner.
4. **Record it** in `state.source` (`type: "linear"`, `id`, `url`, `title`). From now on its id is the key in every name that carries one: the `Refs:` trailer, the PR title suffix and the Summary's `Linear:` line. The `.blue/<key>/` folder keeps its name, and so does a branch that already follows `<type>/<slug>` (step 1). If the branch already has a PR, add the id to its title and the `Linear:` line to its body (`gh pr edit`), unless the command says `--hold`.

Step 4 then moves the ticket to `prOpened` when the PR opens, and step 5 moves it to `merged` when the PR merges.

If the Linear tools aren't connected, stop. Ask the user to connect Linear (`/mcp`) or give the ticket's key. Don't open a PR without a ticket.

## 1. Branch

The branch must follow `references/state.md`: `<type>/<key-lower>-<slug>`, or `<type>/<slug>` for a task that got its ticket in step 0b. If it doesn't (`main`, a `claude/…` branch), run `git branch --show-current && git status --porcelain` in one command and compare the changed files with the files this task touched (`tasks.json` plus the deviations in `decisions.md`; for an adopted task, `state.files`).

- Only this task's files changed: `git switch -c <branch>`. That keeps the commits and the uncommitted changes and pushes nothing.
- Other files changed too: another session's work would move with you. Ask before you switch.

Then check the commits: `git log --oneline <base>..HEAD` must list only this task's commits. A commit from another branch (the tree was cut from a feature branch, not from the base) would ship inside this PR. Stop and say so; the fix is a worktree from the base (blue-start, Workspace) with this task's changes moved over.

Update `state.branch`.

## 2. verify-all

The reviews read git from the session's directory. If `git rev-parse --show-toplevel` isn't `state.worktree` (or the task's checkout), move the session there first (`EnterWorktree`, `path`).

Load `verify-all` with the Skill tool. Give it the key, `state.base` (its base for a stacked task), the spec path, the map from criteria to evidence, the triage JSON and the checks already run on this exact tree, so its step 2 reuses them instead of running them again.

- After each verify-all step, add its outcome to `checks[]` and set `checkpoint.step` to `"verify-all:<n>"`. A resumed run skips the finished steps while the tree fingerprint still matches.
- BLUE keeps the change uncommitted until the push gate, so verify-all step 6 takes its subagent route, started alongside step 5. Save its report to `.blue/<key>/evidence/security-review.md`.
- verify-all runs unattended here. Where it says what a `/blue` run does, do that. Where it says to stop and tell the user, add an `escalations[]` entry, set `status: "blocked"` and end with the report. Never ask mid-run.

**A yolo run doesn't load verify-all.** It runs this quick review, still in the task's tree:

1. Take the tier from `evidence/triage.json`. If the file is missing, as it is for an adopted task that skipped blue-code, or the tree changed since blue-code (`blue-check.mjs tree`), run triage first: `node scripts/pr-review/triage.mjs --base <base> > .blue/<key>/evidence/triage.json`.
2. Mark the change's new files intent-to-add, as verify-all says ("what the reviewers see").
3. Read `REVIEW.md`, then run `/code-review low` on the change, the level first as verify-all step 5 says. It counts as a review round. Judge each finding against `REVIEW.md`: fix the Important ones, drop what its "Don't report" list rules out, and list the rest. After a fix, rerun the verify commands of the tasks whose files it touched. No second review pass.
4. Only when the tier is `critical`: give one read-only subagent `references/security-review-brief.md` from verify-all, with the merge-base diff. This is the security review for an uncommitted change; the built-in `/security-review` would see an empty diff. Save its report to `.blue/<key>/evidence/security-review.md`, fix what blocks, and list the rest under Review. On minor and mid, skip it.
5. Write the description as verify-all step 7 says, with the Risk block from `pr-body.mjs` and `unslop` on the prose. Under Review, after the counts, add `Yolo run, not checked:` and every `skipped[]` entry with the reason "yolo". For a UI change, the UI section says there was no browser check.

Make sure the description (verify-all's, or the one the yolo review writes in its step 5), saved to `.blue/<key>/pr-body.md` with the title alone in `.blue/<key>/pr-title.txt`, has:

- No pointers into `.blue/`: it's gitignored, so reviewers can't open it. Put the parity table and the criteria map in the body itself.

- **Title** and the **Summary**'s first line (`Linear: <key> <url>`): as `references/state.md` (Names) says.
- **Testing:** one line per criterion, `AC1 … ACn`, each with its evidence.
- **Migrations**, when there are any: the files, whether each `down` works, and the AGENTS.md rule 11 reporting impact.
- **Rollout** and **How to revert**, from `plan.md` (for an adopted task, from `spec.md`, step 0a).

## 3. Findings loop

verify-all runs its own review loops. Afterwards, if a check is red or a blocking finding is still open: fix it, rerun the affected checks and the verify-all step that found it, and count an attempt in `loops.ship`. At `config.retries.ship`, escalate. When that step is the code review, the rerun is a repeat pass, `/code-review low` on the files the fix changed, and it counts in `loops.review`. When `config.review.maxRounds` review rounds have run and another review is needed, escalate instead of running it. When that step is the security review, check the fix against verify-all's `references/security-review-brief.md` yourself instead of running the review again. A finding that verify-all ended as disputed is listed under Review with its reason; that's allowed and doesn't block.

## 4. Gate and push

**Exit:** verify-all printed its summary line (in a yolo run, the quick review in step 2 finished), every check is green or proven pre-existing, no blocking finding is open, and the title and description carry the evidence. Record `gates.ship` as passed, with the summary line.

Show the title, the path of `pr-body.md` and verify-all's summary line (in a yolo run, the review counts). For a UI change outside a yolo run, also name the screenshot folder that step 4 posts. Then:

- **`/blue:ship` is the request** to commit, push and open the PR (AGENTS.md rule 9): the user ran the command, so go ahead. So are `/blue:yolo` and "open the PR" in the message that started the run.
- **Stop and ask** "Commit, push and open the PR?", then end the turn, when the command says `--hold`, or when ship runs inside `/blue:factory` without `--open` or an "open the PR" request (a factory run isn't a ship request).

Then:

1. Run `git branch --show-current && git status --porcelain` in one command. Stage this task's files by path (for an adopted task, `state.files`); never `git add -A`.
2. Commit as `type(scope): summary` with the trailer `Refs: <key>`, plus the co-author line from the session instructions. If the pre-commit hook fails, fix what it reports, stage the files the fix changed again by path, and commit again; count the attempt in `loops.ship`. At `config.retries.ship`, escalate. Never use `--no-verify`. If nothing is staged (`git diff --cached --quiet` exits 0, as on an adopted branch whose work is all committed), skip the commit and go on to the push.
3. `git push -u origin <branch>:<branch>`. If the push or `gh pr create` (item 4) fails, find the cause, fix it and try once more; a second failure ends `blocked` with the error. Before retrying `gh pr create`, run `gh pr list --head <branch> --state open --json number,url`: the first call may have opened the PR even though it reported a failure. If a PR is listed, record it in `state.pr` and go on from the rest of item 4 instead of creating another. Name the remote branch: a branch cut from `origin/main` tracks `main`, and with `push.default=upstream` a bare `git push -u origin <branch>` pushes to `main`, which the ruleset rejects.
4. `gh pr create --base <base branch> --title "$(cat .blue/<key>/pr-title.txt)" --body-file .blue/<key>/pr-body.md`, plus `--draft` when the command says `--draft` or `config.pr.draft` is true. Don't request reviewers. The #pull-requests hook requests every engineer once the PR is ready to approve (`git-workflow-and-versioning`, Opening a PR). The base branch is `config.pr.base`, or the branch behind `--base` for stacked work. Then apply the description block and the `risk/<tier>` label (pr-triage step 4), and, for a UI change outside a yolo run whose UI check ran, post the screenshots with `scripts/pr-review/pr-screenshots.mjs` (verify-all, Attach the UI screenshots) and link the comment in the UI section. When verify-all skipped the UI check, there are no screenshots to post: the UI section already says that nobody checked the screens and why.
5. Move the Linear issue to `config.linear.transitions.prOpened`, if set.
6. Record `pr`, `commits` and `status: "in_review"`.
7. **Contribute to shared memory**, as `blue-factory/references/memory.md` (Write) says. Report with the PR link and its `Memory:` line.
8. End the report with `Next: babysit the PR with /blue:babysit-pr?` and end the turn. Don't offer the Claude app's Auto-fix instead: babysit turns the app's PR monitor on itself where the session runs in the app. On a yes, Read `${CLAUDE_PLUGIN_ROOT}/skills/blue-babysit-pr/SKILL.md` and follow it.

## 5. Re-ship (the task already has a PR)

Run `gh pr view <number> --json state,mergedAt,reviewDecision,statusCheckRollup,headRefOid`.

- **Merged:** move the Linear issue to `config.linear.transitions.merged` (QA / Staging, never Done). Set `phase: "done"` and `status: "complete"`, and report.
- **Open:** if there are commits or changes since the last verification, run verify-all on them, with its code review targeted at what changed since then. Its reviews count in `loops.review`. Once `config.review.maxRounds` rounds are used, end `waiting` with the question whether to review again, instead of running it. A yes starts a new review cycle: record the user's words in `decisions.md`, set `loops.review.attempts` to 0, and run the review in a new session, because the hook counts rounds per session and still blocks this one (or the user types `/code-review` themselves, which the hook never sees). Update the PR body (pr-triage step 4), commit the uncommitted changes as step 4 items 1 and 2 say, and push: running `/blue:ship` is the request, as in step 4, unless it says `--hold`. After a push with new screenshots, run `pr-screenshots.mjs` again. Unless it says `--hold`, then contribute the memory candidates added since the last ship (`blue-factory/references/memory.md`, Write).
- **Closed without merging:** push nothing. End `waiting` with the question whether to reopen the PR (`gh pr reopen`, then run this step again), open a new one from the branch (clear `state.pr`; if there are commits or changes since the last verification, verify them as Open says; then go to step 4), or drop the task (`status: "complete"`). Record the answer in `decisions.md`.
