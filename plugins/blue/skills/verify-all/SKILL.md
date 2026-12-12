---
name: verify-all
description: "Runs Bluefyn's local pre-PR checks and reviews by risk tier and drafts the PR description. Does not publish changes."
---

# Verify all

Use the Bluefyn backend checkout. Resolve `<factory>` to the absolute path of `../blue-factory` relative to this skill. Its `config.json` sets review levels, round limits, retries and waits. Overrides may lower those ceilings. Keep the actual command, result and any missing evidence for each step. A blocked tool call stays blocked.

## 1. Triage

Follow `../pr-triage/SKILL.md`. Keep its JSON, final tier, reasons and private work path. Use the actual target (`state.base` in BLUE) everywhere this file says `origin/main`, including the review diff and base failure proof. On a stacked branch use `bash scripts/verify-types.sh <base>` for the type gate.

Inside BLUE, reuse a success from `state.verification.checkIndexes` only for the same `blue-check.mjs snapshot <base>`, tier and exact command. Run missing checks once. Refresh triage and affected evidence after edits.

**Prose only.** If `codeAffected: false`, go directly to steps 5 and 7. Check referenced commands, paths and names against the repo. State which review ran and why executable checks were skipped. Runtime text under `apps/` or `libs/` does not qualify.

## 2. Verify

| Tier | Run |
|---|---|
| `minor` | `pnpm verify:types` for code. It already runs oxlint |
| `mid` | `pnpm verify:types`, then the affected tests: `pnpm nx affected -t test --base=origin/main`, or `pnpm nx test <project>` for each project touched; for `apps/web`, `apps/web-admin` or `libs/ui`, `cd <project> && npx --no-install vitest run <changed folders>` |
| `critical` | All of mid, plus `pnpm e2e <suite>` for each backend app touched, and the affected backend builds (`pnpm nx build <app>`). Start missing services with `docker compose up -d postgres redis` first. Wait for the e2e result before reporting |

- Show each command with the end of its output. If a check fails, fix the cause and run it again, at most `retries.verify` (3) times in all. Then stop and tell the user; in a `/blue` run, escalate as blue-factory's Feedback loops say.
- A check that can outlast a foreground command (e2e, builds) uses a time limit, in the foreground unless the host can resume reliably on completion. `node "<factory>/scripts/time-limit.mjs" <waits.checkMinutes> -- pnpm e2e worker`. Exit 124 means it hit the limit. Count that as a failed run, with "timed out" as the reason.
- If a failure isn't caused by this change, prove it: the same failure on `origin/main`.
- If the change has migrations, ask before running them against the local database.

## 3. UX review (UI changes only)

When triage says `UI: yes`, run the `browser-testing-with-devtools` skill's UI check at the tier's depth. Use the available browser and save screenshots to files. Otherwise skip it and write "No UI change" under `## UI`.

In a `/blue` run, a UI check that can't run (no dev server on port 4000, a sign-in page, no usable browser) doesn't stop the run. Add it to `skipped[]` with the reason, and write under `## UI` that nobody checked the screens and why. There are then no screenshots, so skip "Attach the UI screenshots" (blue-ship step 4 skips it too).

## Before steps 4 to 6: what the reviewers see

- Keep one findings list with decisions and reasons across passes. Judge severity and exclusions against `REVIEW.md`.
- Before each pass include new task files with `git add -N -- <file> …` by explicit path only, or read them separately in a read-only review. Review `git diff "$(git merge-base origin/main HEAD)"` to include committed and uncommitted changes.
- Compare branch and covered files with current triage, or the requested subset on a targeted pass. Discard a wrong-diff review, correct the working directory and run it again once within the cap. A second mismatch blocks the review.

## 4. Simplify (mid and critical)

Use `/simplify` if available, otherwise inspect the diff for duplicate work, unnecessary complexity and avoidable cost. Fix only within scope. Recheck affected behavior after any edit.

## 5. Code review

**The security review runs alongside** when permitted and independent. Give both reviewers the same full diff after simplification. Otherwise run sequentially.

Read `REVIEW.md`. Use the available local review at the configured depth. Without a native command, review the full diff directly for regressions, missing requirements and test gaps. Cite concrete failures by file and line and label the method used. All passes count toward the same cap.

Claude Code defaults from `review.levelByTier` follow.

| Tier | Run |
|---|---|
| `minor` | `/code-review low` |
| `mid` | `/code-review medium` |
| `critical` | `/code-review medium` |

- **The level is always the first argument** to Claude's review. A pushed branch needs the PR or branch after the level, e.g. `/code-review medium 1660`. Never call it bare or exceed `review.maxLevel` (medium).
- Check the header against the requested level. Opus and Sonnet 5.5 may display high for medium. If missing, note `level unconfirmed`. Stop and escalate any overrun or rejection by `code-review-guard.mjs`.
- Enforce `waits.reviewMinutes` with a host timeout or a cancellable watchdog for background agents. Stop the loser with TaskStop or equivalent, including after sleep.
- Count every pass, including wrong-diff attempts and ship reruns, in `loops.review.attempts` or the standalone session. At `review.maxRounds` (3), finish handling the current findings. If another pass is needed, stop and escalate.

Answer each finding:

1. **Check each one against the code** before acting on it. Reviewers report methods that exist, barrel exports they missed, and "fixes" that add a bug.
2. **Fix it** if it's real, then re-run the check that covers it.
3. Otherwise **dismiss it with a one-line reason**: wrong, intentional, or pre-existing and out of scope.

After code fixes, review just the changed files once at `review.repeatLevel` (`/code-review low <file> …`). If bugs remain, report them. In BLUE fix blockers, verify and list rulings. Any further pass belongs to ship and counts toward the cap.

## 6. Security review

Skip for docs and tests alone. For uncommitted or partially committed changes, or without a native command, apply `references/security-review-brief.md` to the full merge-base diff. Use a read-only reviewer when permitted, otherwise perform and identify a direct review. On timeout retry once with a fresh watchdog, then escalate.

For a fully committed change the built-in `/security-review` may cover the diff. Also apply the brief's least-privilege check (step 3). Confirm any changed lines since a parallel review against the brief. Address findings as in step 5, with evidence for any dismissal involving permissions, tenancy, injection or secrets.

## 7. PR description

After review edits, refresh triage and run any checks required for the final diff. In BLUE, save the verified snapshot, tier and current `checkIndexes` in `state.verification` only after confirming the tree and target are unchanged. Never attach old results to an unverified snapshot.

Fill in `.github/pull_request_template.md`:

- **Title:** `type(scope): summary`, per `git-workflow-and-versioning`. It becomes the squash commit.
- **Summary:** what changes for a user or operator, and why.
- **Risk:** the triage block (`pr-body.mjs` writes it).
- **Testing:** the commands from step 2 and what they returned, trimmed to the lines that matter.
- **UI:** required when triage says `UI: yes`. Use the workflow and the checks from `browser-testing-with-devtools` (UI check, step 5), and link the screenshots comment (below). Otherwise write "No UI change".
- **Review:** start with the counts, for example `/code-review medium: 3 found, 2 fixed, 1 dismissed. /security-review: 0 found.` Then one line per dismissed finding with its reason.
- **How to revert:** which flag to turn off, or the previous release candidate to promote from main, and whether the migrations have a working `down`. Required for critical.
- **Rollout:** the `FeatureKey` and the clients it turns on for, or "ships to everyone on the next release" (see `shipping-and-launch`).

Run `unslop` once on the title and authored prose. Label direct reviews accurately. Leave the Risk block and pasted command output as they are.

Show the user the title and description. Commit, push, open the PR, edit it or add the `risk/<tier>` label only when the user asks (AGENTS.md rule 9). When they ask, use `pr-triage` step 4 for the description and label, and open the PR without reviewers. The #pull-requests hook requests every engineer once the PR is ready to approve (`git-workflow-and-versioning`, Opening a PR).

### Attach the UI screenshots

For a UI change, attaching the screenshots is part of opening or updating the PR, so do it in the same step, once the PR exists. The files are already in `tmp/pr-screenshots/<branch>/` from `browser-testing-with-devtools`, and you looked at each one there. GitHub's API can't upload images, so a script commits them to the `pr-screenshots` branch, which is never merged or checked out, and posts them as one PR comment, with each `before-<name>` shot next to `<name>`:

```bash
node scripts/pr-review/pr-screenshots.mjs --pr <number> --dir tmp/pr-screenshots/<branch>/
```

- It leaves the working tree, the index and the current branch alone, and needs no browser, so it works in headless and autonomous runs.
- It refuses anything but images (png, jpg, gif, webp) of at most 5 MB, 30 per run. `--dry-run` prints the comment and pushes nothing.
- Run it again after new shots: it updates its own comment instead of adding one.
- Put the comment's link in the PR's UI section. If the script fails, report it and give local paths.

## Finish

End with one summary line that starts with the counts:

```
critical · UI yes · verify 4/4 green · UX 2 screens, 1 fix, 4 screenshots · code-review medium 3 found / 2 fixed / 1 dismissed, 2 rounds · security 0 · ready for PR
```

On the prose-only shortcut:

```
mid · prose only · tests skipped · code-review medium 0 found · ready for PR
```
