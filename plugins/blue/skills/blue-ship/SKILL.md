---
name: blue-ship
description: "Prepares a BLUE task or existing branch for a PR. Explicit BLUE ship requests open or update the PR unless --hold is set."
disable-model-invocation: true
user-invocable: false
---

# BLUE ship

First follow `../blue-factory/SKILL.md` for this request, unless already loaded.

## Runs without you

Use the factory retry limits and review watchdog. Report `shipped` with PR and summary, `blocked` with escalation, or `waiting` with the decision needed. Preserve state at each stop.

## 0. Entry gate and preflight

- Verify the task checkout and branch, GitHub access (`gh auth status`) and target base. For a non-base branch with no matching task, adopt it using `references/intake.md` step 0a. Otherwise require `gates.code` passed or adopted.
- A PR needs a Linear ticket. For a missing ticket use `references/intake.md` step 0b. For an unassigned ticket follow `../blue-factory/references/linear.md` (Pick up).
- Check an existing `state.pr` once in step 5 before proceeding. For new or open PRs, refresh the target ref. Compare `node "<factory>/scripts/blue-check.mjs" snapshot <base>` with `state.verification`. Reuse checks only on matching snapshot, tier and command.
- For migrations, obtain any missing permission before running them locally. Otherwise skip the migration run and record why. For critical backend e2e check `docker compose ps` and start missing Postgres and Redis services.
- Collect unresolved file ownership, ticket, environment and branch decisions in one message and wait. When ready, use `request_keep_awake` with `until: "session_idle"` if available.

## 1. Branch

The branch must follow `../blue-factory/references/state.md`: `<type>/<key-lower>-<slug>`, or `<type>/<slug>` for a task that got its ticket in step 0b. If it doesn't (`main`, a `claude/…` branch), run `git branch --show-current && git status --porcelain` in one command and compare the changed files with the files this task touched (`tasks.json` plus the deviations in `decisions.md`; for an adopted task, `state.files`).

- Only this task's files changed: `git switch -c <branch>`. That keeps the commits and the uncommitted changes and pushes nothing.
- Other files changed too: another session's work would move with you. Ask before you switch.

Then check the commits: `git log --oneline <base>..HEAD` must list only this task's commits. A commit from another branch (the tree was cut from a feature branch, not from the base) would ship inside this PR. Stop and say so; the fix is a worktree from the base (blue-start, Workspace) with this task's changes moved over.

Update `state.branch`.

## 2. verify-all

Verify `git rev-parse --show-toplevel` against the task's worktree. For normal runs follow `../verify-all/SKILL.md` with the key, base, spec, AC evidence, triage and matching checks. Yolo uses the shorter route below.

- After each verify-all step, add its outcome to `checks[]` and set `checkpoint.step` to `"verify-all:<n>"`. A resumed run skips the finished steps while the snapshot and required checks still match.
- For uncommitted changes follow verify-all step 6’s full-diff route. Save its report to `.blue/<key>/evidence/security-review.md`.
- verify-all runs unattended here. Where it says what a `/blue` run does, do that. Where it says to stop and tell the user, add an `escalations[]` entry, set `status: "blocked"` and end with the report. Never ask mid-run.

**Yolo only**

1. Refresh missing or stale triage via `../pr-triage/SKILL.md` steps 1–2. Run mid checks for code, text review for prose only.
2. Review the full merge-base diff, including new files, against `REVIEW.md`. Use `/code-review low` or a labelled direct review. Count the round, fix blockers, list other findings and recheck fixes. No automatic repeat review.
3. For critical changes apply `../verify-all/references/security-review-brief.md` to the same diff. Save `evidence/security-review.md` and resolve blockers.
4. Refresh triage and required checks after edits. Record the verified snapshot, tier and current `checkIndexes` as in blue-code step 3. Write the description per verify-all step 7, with `Yolo run, not checked:` and the reasons from `skipped[]`. Disclose missing browser checks for UI.

Save the title alone in `.blue/<key>/pr-title.txt` and the description in `.blue/<key>/pr-body.md`. Check both before shipping.

- No pointers into `.blue/`: it's gitignored, so reviewers can't open it. Put the parity table and the criteria map in the body itself.
- **Title** and the **Summary**'s first line (`Linear: <key> <url>`): as `../blue-factory/references/state.md` (Names) says.
- **Testing:** one line per criterion, `AC1 … ACn`, each with its evidence.
- **Migrations**, when there are any: the files, whether each `down` works, and the AGENTS.md rule 11 reporting impact.
- **Rollout** and **How to revert**, from `plan.md` (for an adopted task, from `spec.md`, step 0a).
- **Cost**, unless `config.cost.enabled` is false: after the `unslop` pass, run `node "<factory>/scripts/blue-cost.mjs" record .blue/<key>` and then `node "<factory>/scripts/blue-cost.mjs" report .blue/<key> --write .blue/<key>/pr-body.md`. It adds the `## Cost` block (or replaces the one from an earlier ship), so a re-ship refreshes the estimate. Leave the block as the script wrote it, and add its total line to `checks[]`.

## 3. Findings loop

After verify-all, fix any remaining blocker within `config.retries.ship`. Count each attempt in `loops.ship` and rerun affected checks. Count targeted repeat reviews (`/code-review low` or direct) in `loops.review` and never exceed `config.review.maxRounds`. For security fixes use `../verify-all/references/security-review-brief.md`. Document disputed findings. Escalate at the cap.

## 4. Gate and push

**Exit:** verify-all printed its summary line (in a yolo run, the quick review in step 2 finished), every check is green or proven pre-existing, no blocking finding is open, and the title and description carry the evidence. Record `gates.ship` as passed with the summary and reviewed snapshot.

Show the title, path of `pr-body.md`, review counts, checks and any screenshot directory. Require factory push permission for every commit, push or PR edit. When `--hold` is present or permission is missing, end `waiting` with the request for approval.

1. Run `git branch --show-current && git status --porcelain`. Refresh the target and compare the snapshot with the reviewed one. If it changed, return to step 2. Stage owned paths only (adopted tasks use `state.files`). Inspect `git diff --cached` and stop on unrelated staged content or hunks.
2. Commit as `type(scope): summary` with the trailer `Refs: <key>`, plus any co-author line required by the session. If the pre-commit hook fails, fix what it reports, stage the files the fix changed again by path, and commit again; count the attempt in `loops.ship`. At `config.retries.ship`, escalate. Never use `--no-verify`. If nothing is staged (`git diff --cached --quiet` exits 0, as on an adopted branch whose work is all committed), skip the commit and go on to the push.
3. Recheck the snapshot after hooks. If it changed, return to step 2. Push explicitly to `git push -u origin <branch>:<branch>`. For a push or create error, diagnose and retry once. Before retrying creation check `gh pr list --head <branch> --state open --json number,url` and reuse an existing PR. A second failure ends `blocked`.
4. Create with `gh pr create --base <base branch> --title "$(cat .blue/<key>/pr-title.txt)" --body-file .blue/<key>/pr-body.md`, adding `--draft` if requested or configured. For an open PR, update instead. Use the actual target for stacked work. Apply the body and risk label per pr-triage step 4, link any screenshots per verify-all and leave review requests to the repo hook.
5. Move the Linear issue to `config.linear.transitions.prOpened`, if set.
6. Record `pr`, `commits` and `status: "in_review"`.
7. **Contribute to shared memory**, as `../blue-factory/references/memory.md` (Write) says. Report with the PR link and its `Memory:` line.
8. Offer babysitting and stop. On acceptance follow `../blue-babysit-pr/SKILL.md`.

## 5. Re-ship (the task already has a PR)

Run `gh pr view <number> --json state,mergedAt,reviewDecision,statusCheckRollup,headRefOid`.

- **Merged:** move the Linear issue to `config.linear.transitions.merged` (QA / Staging, never Done). Set `phase: "done"` and `status: "complete"`, and report.
- **Open:** resume preflight, then steps 1–4 for this PR. Target reviews at changes since the last verified diff. At `config.review.maxRounds`, wait for explicit approval of a new cycle. Log it before resetting `loops.review.attempts`. If the hook requires a fresh session, checkpoint and stop. Skip unchanged writes.
- **Closed without merging:** wait for a decision to reopen, replace or drop. Record it in `decisions.md`. Apply the push gate before reopening. For a replacement clear `state.pr` and verify before step 4. For a dropped task set `status: "complete"`.
