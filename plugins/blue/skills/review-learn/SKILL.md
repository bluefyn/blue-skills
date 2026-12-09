---
name: review-learn
description: Improve the PR review agent from its own results. It finds the agent's misses and false positives in a backtest, proposes edits to the stage prompts or REVIEW.md, and keeps an edit only when a rerun on held-out PRs shows it didn't get worse. It never commits, and it never touches the approval gates. Manual only. Run it with /blue:review-learn <backtest dir>.
argument-hint: "<backtest dir> [PR or case]"
disable-model-invocation: true
---

# Improve the review agent

The review agent (`scripts/review-agent/` in the repo, run by the `review-agent` skill) learns by changing its prompts, never its rules. Each change has to show it helps on PRs it wasn't tuned on.

## What it may change

| May change | Never changes |
|---|---|
| `scripts/review-agent/stages/*.md` | `scripts/review-agent/gates.mjs`: approvable tiers, thresholds, shadow or live mode |
| `REVIEW.md`, following `/blue:improve-review`'s rules (a real case, fix at the source first, under 60 lines) | `scripts/review-agent/*.mjs` logic, or the schemas |
| | Labels in `labels.json`: only a person confirms them |

An agent that could rewrite its own approval rules would approve its own mistakes. If the evidence says a gate is wrong, put that in the reply for a person to change.

## 1. Collect the cases

Run `match.mjs` on a first-review backtest and `escapes.mjs` on a head backtest first, if their `match.json` and `judge` fields are missing (see `/blue:review-agent`).

The argument is a backtest folder (`.review-agent/backtest-<date>/`, from `/blue:review-agent backtest`). Read `report.json` and, for each PR in the **train** split only (`number % 5 !== 0`, step 3), `prs/<n>/{review.json,coderabbit.json,diff.patch}`. Don't read test PRs' findings or cases: an edit chosen from a test PR would make the test split measure a case it was tuned on. Sort what you find into:

1. **Misses:** escaped PRs (confirmed, or judged by `escapes.mjs`) the review didn't flag, and important CodeRabbit comments the author fixed that `match.json` pairs with no candidate. Read the fixing PR's diff (`gh pr diff <n>`) to see what was wrong, and work out which stage should have caught it.
2. **CodeRabbit-only issues:** CodeRabbit comments the agent didn't match, where a later commit in the same PR changed that code (`gh api repos/{owner}/{repo}/pulls/<n>/commits`). An issue someone fixed was real.
3. **False positives:** counted findings on PRs that didn't escape, which nobody fixed, and that don't stand up when you read the code. Check each one yourself before you call it false.
4. **Score misses:** escaped PRs with a high merge confidence. Read `verdict.json`'s `score.reasons` to see which rubric part was too generous.

Write the cases to `<backtest dir>/learn/cases.md`, each with its PR, stage, evidence and the fix you're proposing. A case needs evidence from the PRs. Don't add a rule because it "might help".

## 2. Choose where each fix goes

Take the highest place that stops the mistake, as `/blue:improve-review` step 2 says:

1. A lint, type check, test or hook can catch it: that's `/blue:correct`'s job. Note it and move on.
2. A repo rule reviewers keep missing: add it to `REVIEW.md` under `/blue:improve-review`'s rules, pointing to the rule file.
3. A stage looks in the wrong place, misses a class of bug, reports noise, or scores too generously: edit that stage's prompt. Add the general check, not this one PR's details, so it doesn't overfit.

Change as little as you can: one or two cases per round, so the eval can show which edit did what.

## 3. Measure before and after

Every PR belongs to a split by number: `number % 5 === 0` is **test**, the rest is **train**. Tune on train; judge on test.

```bash
# baseline: the backtest you started from has both splits already
# after the edit, rerun into a new folder that reuses the same labels and the baseline's target
# (<t> is "target" in <backtest dir>/run.json; without it the rerun reviews the head):
mkdir -p <backtest dir>-r1 && cp <backtest dir>/labels.json <backtest dir>-r1/
node scripts/review-agent/backtest.mjs --target <t> --out <backtest dir>-r1 --split train
node scripts/review-agent/backtest.mjs --target <t> --out <backtest dir>-r1 --split test
```

Before you run, tell the user how many PRs each run covers (each PR runs five or six sessions) and wait for a yes.

Then rebuild both reports and compare them. Only PRs reviewed in both runs count:

```bash
node scripts/review-agent/match.mjs --out <backtest dir>-r1                  # first-review runs only
node scripts/review-agent/backtest.mjs --report-only --target <t> --out <backtest dir>-r1
node scripts/review-agent/compare.mjs --before <backtest dir> --after <backtest dir>-r1
```

Keep the edit only when, on the **test** split:

- escaped PRs flagged (`caught`) doesn't go down
- the escape rate at the current `approveThreshold` doesn't go up
- counted findings on PRs that didn't escape (the false-positive proxy) don't go up by more than one per five PRs

When the train numbers get better and the test numbers don't, the edit overfits: undo it. Record each round in `<backtest dir>/learn/rounds.md`: the edit, train before and after, test before and after, kept or undone.

## 4. Hand it over

Run `unslop` on the prose you changed. Show the user the diff, the case each change came from, and the rounds table. Commit or open a PR only when the user asks (AGENTS.md rule 9). The PR description carries the cases and the numbers, since the prompts themselves don't.

If the calibration table now supports a different `approveThreshold`, or the labels show a gate is wrong, say so in the reply with the numbers. Don't edit `gates.mjs`.
