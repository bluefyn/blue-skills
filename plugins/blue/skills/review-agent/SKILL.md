---
name: review-agent
description: Run the automated PR review agent on a pull request, or backtest it on merged PRs. It finds issues in parallel (repo rules, bugs, security), verifies each finding with a 0-100 confidence, and scores the PR's merge confidence 0-100 for auto-approval, which runs in shadow mode for now. Manual only, because every run costs tokens. Run /blue:review-agent <pr> or /blue:review-agent backtest.
argument-hint: "<pr-number> | backtest [--limit n] | report <dir>"
disable-model-invocation: true
---

# Review agent

A headless review pipeline. `scripts/review-agent/run.mjs` drives it and Claude Code runs each stage on its own (`claude -p`), with read-only tools, in a detached checkout of the PR head. Locally it runs on your Claude subscription. The same scripts can run later in a GitHub Action with an API key.

```
gh PR ──► triage tier (scripts/pr-review/triage.mjs)
      ├─► rules ──────┐
      ├─► bugs ───────┤
      ├─► security ───┼─► candidates ─► verify (0-100 per finding) ─┐
      └─► frontend* ──┘                                             ├─► score (4 × 25) ─► gates.mjs ─► verdict
          follow-up only: earlier findings ─► followup (fixed/open/gone) ┘
```

\* only when the PR touches UI code. On a follow-up the finders read only `delta.patch` (`scripts/review-agent/stages/_delta.md`).

| File | Role |
|---|---|
| `scripts/review-agent/stages/_common.md` | Inputs, evidence rules and the prompt-injection rule every stage gets |
| `scripts/review-agent/stages/rules.md`, `bugs.md`, `security.md` | The three finders. They run in parallel; a prose-only PR runs `rules` alone |
| `scripts/review-agent/stages/frontend.md` | A fourth finder for PRs that touch UI code: races, stale state after an `await`, effects, cache updates. It found #1873's save races, which the bugs stage missed with Sonnet and with Opus |
| `scripts/review-agent/stages/followup.md`, `scripts/review-agent/stages/_delta.md` | Follow-ups: re-check each earlier finding, and scope the finders to what the push changed |
| `scripts/review-agent/stages/verify.md` | A fresh session tries to disprove each finding and gives it a 0-100 confidence. Findings under 80 don't count |
| `scripts/review-agent/stages/score.md` | Merge confidence = blast radius + test evidence + review coverage + clarity, 0-25 each |
| `scripts/review-agent/gates.mjs` | Hard rules the score can't override: critical tier, CI not green, a verified important finding, or a diff over 800 lines blocks approval. Shadow mode by default |
| `scripts/review-agent/backtest.mjs` | Labels merged PRs that later needed a fix, reviews them, and writes the calibration table and the CodeRabbit comparison |
| `scripts/review-agent/escapes.mjs` | A judge that reads both diffs of each possible escape (a later fix PR on the same files) and proposes whether the earlier PR caused it |
| `scripts/review-agent/match.mjs` | A judge that pairs the agent's findings with CodeRabbit's comments (same issue, any line) and says which comments were important |
| `scripts/review-agent/post.mjs` | Posts `verdict.md` as one PR comment, as the GitHub App only |

The stages read `REVIEW.md` from this checkout (copied into the run's input folder), so an edit there applies to old PRs in a backtest too. `AGENTS.md` and `.claude/rules/` come from the PR's own checkout.

## Run it

**One PR** (`/blue:review-agent 1880`):

```bash
node scripts/review-agent/run.mjs <pr>            # writes .review-agent/<pr>/
```

It takes 5 to 15 minutes. Show the user `verdict.md`: the merge confidence, the decision, the blockers and each counted finding. Nothing is posted to GitHub.

**Follow-ups** happen on their own: when `.review-agent/<pr>/` already holds a review of an older commit, that run moves to `history/<sha>/` and the new run builds on it. The `followup` stage checks each earlier finding against the new head (✅ fixed, ⏳ open, 🗑️ gone), and the finders review only `delta.patch`: what the push changed in the PR's own files. A merge from `main` adds no new files to it, but it can bring `main`'s changes to files the PR also touches, so `_delta.md` tells the finders to report only lines the PR's own diff changes too. Open earlier findings still count toward the score and the gates. After a force-push the old commit is gone from the branch, so the run falls back to a full review. It also does when the earlier review left a candidate the verifier never ruled on: a follow-up carries only counted findings, so that candidate would stop blocking approval. `--since-dir <dir>` builds on a review in another folder, and `--full` forces a fresh review.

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
