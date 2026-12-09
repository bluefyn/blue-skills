---
name: verify-all
description: The local review every change gets before it becomes a PR - triage, verification with evidence, a UX check when UI changed, /simplify, /code-review and /security-review scaled to the tier, and the PR description. Use when a change is done and headed for a PR, before opening or updating a PR, or when the user says "verify-all", "pre-pr", "ready for review" or "prepare the PR".
---

# Verify all

Most review happens here, before anyone else looks, the way the Claude Code team works (see `docs/PR_REVIEW_PROCESS.md`). It all runs locally on the user's Claude Code plan. On GitHub, the PR gets CodeRabbit and human review, and the `main` ruleset requires every review thread to be resolved.

Each step shows its evidence: the command and what it returned, or a screenshot. "It compiles" isn't evidence.

## The flow

```
1. pr-triage ─────▶ tier (critical | mid | minor), UI yes/no, reasons
2. Verify ────────▶ lint, types, tests (scaled to the tier)
3. browser test ─▶ only when UI: yes (browser-testing-with-devtools)
4. /simplify ─────▶ mid and critical; re-verify if it changed code
5. /code-review ─▶ low | medium by tier, never above medium, at most 3 rounds, judged against REVIEW.md
6. /security-review ▶ any change to code; inside BLUE it runs alongside step 5
7. PR description ▶ template filled in, tier block, evidence, unslop pass; nothing pushed unless asked
```

## Caps

Every cap in this skill comes from `${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/config.json`: `review` (levels and rounds), `waits` (how long a review may run) and `retries`. They apply outside BLUE too. A per-engineer `.blue/config.json` or a flag can lower them, never raise them. `pnpm test:flow` fails when this skill or the config breaks them.

## Shortcut: prose only

When triage reports `codeAffected: false`, every changed file is Markdown, MDX, plain text or under `docs/`, agent instructions included. Text under `apps/` and `libs/` doesn't count, because the app loads some of it at runtime. Nothing in the change runs, so no test can check it.

- Skip steps 2, 3, 4 and 6: no lint, types, tests, browser check, `/simplify` or security review.
- Run step 5 at the tier's `/code-review` level, and check every command, path and name the text mentions against the repo yourself, because docs fail by lying.
- In step 7, write this under Testing: "Prose only (triage `codeAffected: false`): nothing to run; reviewed with /code-review."

One code, config or script file anywhere in the change cancels the shortcut.

## 1. Triage

**The base.** Every `origin/main` in this skill means the change's base. For a stacked change, a PR on top of another PR, that's the branch it targets (`origin/<that branch>`; blue-ship passes `state.base`). Use the same base for triage (`--base`), the affected tests, the pre-existing proof and the review diff.

Run the `pr-triage` skill. Keep its JSON (`${TMPDIR:-/tmp}/blue:pr-triage.json`) and the final tier: steps 2 to 7 scale to the tier, step 3 reads `uiAffected`, `codeAffected` decides the prose-only shortcut above, and step 7 renders the Risk block from all three.

## 2. Verify

| Tier | Run |
|---|---|
| `minor` | `pnpm oxlint`. Add `pnpm verify:types` when any code changed |
| `mid` | `pnpm verify:types`, then the affected tests: `pnpm nx affected -t test --base=origin/main`, or `pnpm nx test <project>` for each project touched; for `apps/web`, `apps/web-admin` or `libs/ui`, `cd <project> && npx --no-install vitest run <changed folders>` |
| `critical` | All of mid, plus `pnpm e2e <suite>` for each backend app touched, and the affected backend builds (`pnpm nx build <app>`). Start `docker compose up -d postgres redis` first, in the foreground. Then run `pnpm e2e` in the background, since it may first wait for another session's run, and wait for it to finish before you show the end of its output |

- Show each command with the end of its output. If a check fails, fix the cause and run it again, at most `retries.verify` (3) times in all. Then stop and tell the user; in a `/blue` run, escalate as blue-factory's Feedback loops say.
- A check that can outlast a foreground command (e2e, builds) runs in the background with a time limit, so it always ends: `node ${CLAUDE_PLUGIN_ROOT}/skills/blue-factory/scripts/time-limit.mjs <waits.checkMinutes> -- pnpm e2e worker`. Exit 124 means it hit the limit. Count that as a failed run, with "timed out" as the reason.
- If a failure isn't caused by this change, prove it: the same failure on `origin/main`.
- If the change has migrations, ask before running them against the local database.

## 3. UX review (UI changes only)

When triage says `UI: yes`, run the `browser-testing-with-devtools` skill's UI check at the tier's depth. It uses the `chrome-devtools` MCP and saves the screenshots to files. Otherwise skip it and write "No UI change" under `## UI`.

In a `/blue` run, a UI check that can't run (no dev server on port 4000, a sign-in page, no `chrome-devtools` MCP) doesn't stop the run. Add it to `skipped[]` with the reason, and write under `## UI` that nobody checked the screens and why. There are then no screenshots, so skip "Attach the UI screenshots" (blue-ship step 4 skips it too).

## Before steps 4 to 6: what the reviewers see

`/simplify`, `/code-review` and `/security-review` read git from the session's directory, and `git diff` leaves out untracked files.

- Keep one findings list for the change (finding, decision, reason) and give it to each later review, so a finding already fixed or ruled on isn't raised again.
- Give each review `REVIEW.md` as well, and judge what it returns against it: the Important list says which findings block, and "Don't report" rules out the ones this repo never wants, such as explicit return types or migration tests.
- Before each of steps 4 to 6, not once: a fix from an earlier review can add files. Mark the change's new files intent-to-add, naming each file: `git add -N -- <file> <file> …`. Not a directory: that also stages the deletions under it, which then vanish from `git diff`. Not through `xargs`: a worktree-isolated session refuses it. It records no content and makes no commit. Reviews that gather their own diff should read `git diff $(git merge-base origin/main HEAD)`: the merge base through the working tree, so the branch's commits, the uncommitted edits and the intent-to-add files all show. `git diff HEAD` drops the commits.
- After each review, compare what it covered with the triage JSON: the branch it names, and its files against `files` / `fileCount`. If fixes since triage added, removed or reverted a file, run triage again first, so the comparison is against the change as it is now. A targeted pass (step 5's second pass, blue-ship's repeat pass) is compared with the files it was given, not with triage's list: a shorter list is what it was asked to review. A different branch or a short file list means it reviewed something else, usually because the session runs in another checkout than the change. Discard that review, move to the change's tree, and run it again once; both runs count as review rounds (step 5). If the second run also covers the wrong diff, stop and tell the user. A pass on the wrong diff is the one result this flow can't detect later. An uncommitted change is the exception for `/security-review`: rerunning can't fix it (step 6).

## 4. Simplify (mid and critical)

Run `/simplify` on the change. If it edits code, run step 2's checks again before going on.

## 5. Code review

**The security review runs alongside.** When step 6 will take its subagent route (an uncommitted change, so always inside BLUE), start that subagent in the background now, after `/simplify`, with the same merge-base diff. Both reviews then read the same tree at the same time, and step 6 picks up its report.

Read `REVIEW.md`, then run `/code-review` on the change at the tier's level (`review.levelByTier`):

| Tier | Run |
|---|---|
| `minor` | `/code-review low` |
| `mid` | `/code-review medium` |
| `critical` | `/code-review medium` |

- **The level is always the first argument.** With no target, the review covers only unpushed commits and the working tree. On a branch with pushed commits, put the PR number (or the branch) after the level: `/code-review medium 1660`, never `/code-review 1660 medium`. Claude Code reads only the first word as the level. A level in any other place becomes part of the target, and the review falls back to the session's effort, which can be max and launch 30 to 40 agents.
- **Never above `review.maxLevel` (`medium`).** Never run `/code-review` without a level, because a bare call reuses the last level someone typed. Never pass `high`, `xhigh`, `max` or `ultra`. A critical change gets its extra depth from `/simplify` and the security review. On Opus 5.5 and Sonnet 5.5, `medium` and `high` load the same recipe anyway.
- **Check the header the review prints.** `low` prints "low effort". `medium` prints "medium effort", or "high effort" on Opus 5.5 and Sonnet 5.5, which is expected. Any other header ("xhigh", "max", "maximum effort", "5+5 angles") means the review runs above its cap. Stop it (TaskStop when it runs in the background), don't use its findings, record the requested and printed levels in `checks[]`, and tell the user. In a `/blue` run, add an `escalations[]` entry and set `status: "blocked"`. If no header prints (a forked run), write `level unconfirmed` in the review counts and go on.
- **Don't leave a review running unattended.** A forked review and the security subagent run in the background with no time limit, and a hung one sends no notice. Start a watchdog with each: a background `sleep` of `waits.reviewMinutes` (`sleep 1800`), which ends by itself. If the watchdog's notice comes before the agent's report, stop the agent with TaskStop and report instead of waiting on it; if the report comes first, stop the watchdog. If you resume and a review has run longer than `waits.reviewMinutes` (30), for example because the machine slept, stop it the same way.

**Rounds.** Every `/code-review` run is one round: the first pass, the second pass, a rerun on the wrong diff and blue-ship's reruns. Count them in `loops.review.attempts` (outside BLUE, in the session). Once `review.maxRounds` (3) rounds have run, start no other: answer the last round's findings as usual, and if another review would still be needed, stop and tell the user, or in a `/blue` run escalate as blue-factory's Feedback loops say. A clean last round finishes the step. A hook enforces the level and the round cap on every review Claude starts (`code-review-guard.mjs`, registered in `.claude/settings.json`): a blocked call means stop, not try another way.

Answer each finding:

1. **Check each one against the code** before acting on it. Reviewers report methods that exist, barrel exports they missed, and "fixes" that add a bug.
2. **Fix it** if it's real, then re-run the check that covers it.
3. Otherwise **dismiss it with a one-line reason**: wrong, intentional, or pre-existing and out of scope.

If the fixes changed code, run one second pass at `review.repeatLevel` (`low`), with the files the fixes changed as its target after the level: `/code-review low <file> <file> …` (`git diff --name-only` against the tree the first pass saw). It checks the fixes, which are small, and doesn't review moved code again. Skip it only with a `skipped[]` entry that gives the reason. If that pass still finds real bugs, stop and tell the user the approach may need rethinking, instead of looping. In a `/blue` run nobody is there to tell: fix what blocks, list the rest under Review as rulings, and go on. Any further review is blue-ship's, inside the round cap.

If the reviewers keep flagging the same kind of mistake, here or across PRs, suggest `/blue:correct` to turn it into a type, lint rule or test so it can't come back.

## 6. Security review

Run `/security-review` for any change to code. Skip it only when triage found nothing but docs and tests. When step 5 started the subagent, wait for its report here. If its watchdog ends first (`waits.reviewMinutes`, step 5), stop it with TaskStop and run the brief once more, with a new watchdog; a second failure goes in `escalations[]`. Handle its findings the same way as in step 5, in one pass: it has no second pass. When step 5's fixes touched auth, guards, tenancy, queries, secrets or permissions, check those lines against the brief yourself, since the subagent read the tree before them. Never dismiss an auth, tenancy, injection or secrets finding without the code that proves it's safe.

Least privilege is part of this step on both routes. The brief checks it in its step 3. The built-in `/security-review` doesn't, so after the built-in, apply the brief's step 3 to the diff yourself. Such a finding is never "hardening": fix it with the narrower scope, or dismiss it only by naming why each principal and action it grants is needed, and why every resource it covers needs it or that the service can't scope that action to a resource.

`/security-review` builds its FILES MODIFIED and DIFF CONTENT from commits against the base, so on an uncommitted change both are empty while its prompt says to review "the diff above", and on a part-committed one they miss the uncommitted edits. Don't run the built-in while the tree has uncommitted changes. Either give one read-only subagent the brief in `references/security-review-brief.md` with the merge-base diff from "what the reviewers see" (never `git diff HEAD`, which leaves out the branch's commits), or run the built-in after the user asks for the commit and before the push.

## 7. PR description

If review fixes changed files since step 1, run triage again first, so the Risk block matches the final diff.

Fill in `.github/pull_request_template.md`:

- **Title:** `type(scope): summary`, per `git-workflow-and-versioning`. It becomes the squash commit.
- **Summary:** what changes for a user or operator, and why.
- **Risk:** the triage block (`pr-body.mjs` writes it).
- **Testing:** the commands from step 2 and what they returned, trimmed to the lines that matter.
- **UI:** required when triage says `UI: yes`. Use the workflow and the checks from `browser-testing-with-devtools` (UI check, step 5), and link the screenshots comment (below). Otherwise write "No UI change".
- **Review:** start with the counts, for example `/code-review medium: 3 found, 2 fixed, 1 dismissed. /security-review: 0 found.` Then one line per dismissed finding with its reason.
- **How to revert:** which flag to turn off, or the previous release tag to redeploy, and whether the migrations have a working `down`. Required for critical.
- **Rollout:** the `FeatureKey` and the clients it turns on for, or "ships to everyone on the next release" (see `shipping-and-launch`).

Then run the `unslop` skill on the title and on every sentence you wrote in the description: Summary, the UI workflow, Review notes, How to revert and Rollout. Leave the Risk block and pasted command output as they are.

Show the user the title and description. Commit, push, open the PR, edit it or add the `risk/<tier>` label only when the user asks (AGENTS.md rule 9). When they ask, use `pr-triage` step 4 for the description and label, and open the PR without reviewers. The #pull-requests hook requests every engineer once the PR is ready to approve (`git-workflow-and-versioning`, Opening a PR).

### Attach the UI screenshots

For a UI change, attaching the screenshots is part of opening or updating the PR, so do it in the same step, once the PR exists. The files are already in `tmp/pr-screenshots/<branch>/` from `browser-testing-with-devtools`, and you looked at each one there. GitHub's API can't upload images, so a script commits them to the `pr-screenshots` branch, which is never merged or checked out, and posts them as one PR comment, with each `before-<name>` shot next to `<name>`:

```bash
node scripts/pr-review/pr-screenshots.mjs --pr <number> --dir tmp/pr-screenshots/<branch>/
```

- It leaves the working tree, the index and the current branch alone, and needs no browser, so it works in headless and autonomous runs.
- It refuses anything but images (png, jpg, gif, webp) of at most 5 MB, 30 per run. `--dry-run` prints the comment and pushes nothing.
- Run it again after new shots: it updates its own comment instead of adding one.
- Put the comment's link in the PR's UI section. If the script fails, say so and give the file paths; never leave a UI PR without its screenshots.

## Finish

End with one summary line that starts with the counts:

```
critical · UI yes · verify 4/4 green · UX 2 screens, 1 fix, 4 screenshots · code-review medium 3 found / 2 fixed / 1 dismissed, 2 rounds · security 0 · ready for PR
```

On the prose-only shortcut:

```
mid · prose only · tests skipped · code-review medium 0 found · ready for PR
```
