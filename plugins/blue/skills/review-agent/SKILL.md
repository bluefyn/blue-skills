---
name: review-agent
description: "Runs Bluefyn's automated PR reviewer, backtests merged PRs or reports a run on explicit request."
argument-hint: "<pr-number> | backtest [--limit n] | report <dir>"
disable-model-invocation: true
---

# Review agent

Use the backend checkout's `scripts/review-agent/` pipeline. New reviews need GitHub access and the `claude` CLI even when invoked from another host. For `report <dir>` read the saved report directly. If a prerequisite is unavailable, identify it without substituting an invented score.

The pipeline reads an isolated PR head, checks rules, bugs, security and UI where relevant, then verifies each finding. Confidence below 80 is excluded. Score and approval gates are separate. Report the actual action from the verdict. Review is local unless the user separately requests posting.

## Run it

**One PR** (`/blue:review-agent 1880`):

```bash
node scripts/review-agent/run.mjs <pr>            # writes .review-agent/<pr>/
```

Show the user `verdict.md`: the merge confidence, the decision, the blockers and each counted finding. Nothing is posted to GitHub.

Follow-ups reuse the earlier review and examine `delta.patch` plus unresolved findings. The script falls back to a full review after missing history or incomplete verification. Use `--since-dir <dir>` for a different prior run and `--full` to start over.

**Backtest** (`/blue:review-agent backtest`):

```bash
node scripts/review-agent/backtest.mjs --limit 25 --concurrency 2   # .review-agent/backtest-<date>/
node scripts/review-agent/backtest.mjs --report-only --out <dir>    # rebuild the report after editing labels.json
```

A rerun skips PRs that already have a `verdict.json`, so an interrupted backtest resumes. Before you start one, tell the user how many PRs it covers and that each PR runs five or six sessions (six with the frontend finder); ask before going over 25 PRs.

Labels come in three strengths, and the strongest one present wins:

1. `confirmed`: a person set it to `true` or `false` in `labels.json`.
2. `judge`: `escapes.mjs` read both diffs and said yes with confidence 70 or more.
3. The heuristic: a later fix PR changed the same files within 14 days and names this PR or its ticket. Fixes that share only files go in `maybeEscapedBy` and count only through the judge or a person.

```bash
node scripts/review-agent/escapes.mjs --out <backtest dir>                          # judge every possible escape
node scripts/review-agent/match.mjs --out <first-review backtest dir>               # judge the CodeRabbit overlap
node scripts/review-agent/backtest.mjs --report-only --relabel --refresh-coderabbit --target <t> --out <dir>
```

Ask the user to spot-check the judge's yes calls before trusting a threshold. A backtest stops at the first usage-limit error; rerun the same command after the reset.

**Post it** (only when the user asks, naming the PR):

```bash
node scripts/review-agent/post.mjs <pr> --dry-run   # print the comment, post nothing
node scripts/review-agent/post.mjs <pr>             # post, or edit the agent's earlier comment
```

It posts as the Bluefyn Code Reviewer GitHub App (`bluefyn-code-reviewer[bot]`), with an installation token. It always needs `REVIEW_AGENT_APP_ID`, to find and edit only its own comment, plus `REVIEW_AGENT_TOKEN` in CI (minted by `actions/create-github-app-token`), or `REVIEW_AGENT_KEY_PATH` on a laptop to mint one. It never posts with a person's `gh` login: without the app it refuses, and it refuses a `REVIEW_AGENT_TOKEN` that isn't an installation token (`ghs_`). It also refuses a review of a commit that is no longer the PR head. Every post notifies the PR's author, so don't post on merged PRs.

**Experiments** (for `/blue:review-learn`): `run.mjs <pr> --at <sha>` reviews an earlier commit. `--reuse-from <dir>` re-verifies and re-scores another run's candidates without running the finders, which isolates a verify or score change and costs about a third of a review. `--no-frontend-finder` turns the frontend finder off.

**Options** for both scripts: `--finder-model`, `--judge-model` (default `claude-opus-5-5` for both; `claude-sonnet-5-5` makes it cheaper), `--effort` (default `high`).

## Reading the result

- `decision` is what the agent would do: `approve`, `comment` or `request-changes`. `action` is what it did: always `none` in shadow mode.
- `blockers` lists every gate that stops approval. A critical-tier PR always lists one.
- `costUsd` is the list-price cost of the sessions, even when the subscription covers them. Use it to compare against CodeRabbit and Copilot.

## Changing it

- The stage prompts and `REVIEW.md` change through `/blue:review-learn`, which proves each change on a backtest before it is kept.
- `gates.mjs` (the tiers that may be approved, the thresholds, shadow mode) changes only in a normal reviewed PR, with its tests (`pnpm test:review-agent`). Raise `approveThreshold` or switch to live mode only from a backtest report with confirmed labels.
