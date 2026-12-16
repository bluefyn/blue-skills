# BLUE state, names and config

## Layout

State lives in `.blue/` at the root of the task's working tree: its worktree when blue-start made one. `.blue/` is gitignored (AGENTS.md rule 10 keeps planning docs out of commits). Each task gets its own folder, so several tasks and sessions can share one checkout.

BLUE was called FLOW, and kept its state in `.flow/`. A checkout that still has `.flow/` and no `.blue/` holds tasks from then: move them over with `mv .flow .blue` in that checkout (and in each worktree that has one) before running a `/blue` command, and rename `memory.budget.flow` to `memory.budget.task` in `.blue/config.json` if you set it.

```text
.blue/
  config.json        optional per-engineer overrides of blue-factory/config.json (main checkout only)
  BLU-123/
    source.md        the imported ticket: title, description, labels, priority, comments, parent, URL
    state.json       phase, status, gates, approvals, loops, checks, escalations, refs
    spec.md          from spec-driven-development, criteria numbered AC1…ACn
    plan.md          approach, order, risks, PR split, rollout and rollback
    tasks.json       the task graph
    decisions.md     decision record, decisions, assumptions, open questions, deviations
    friction.md      instructions that slowed or contradicted the run, one line each
    memory.md        the shared-memory pack blue-start saved (amem context), read by blue-plan
    memory-candidates.md  lessons to offer the shared memory at ship, one line each (references/memory.md)
    pr-body.md       the PR description verify-all wrote
    pr-title.txt     the PR title alone, read by gh pr create
    evidence/        long command output, triage JSON, screenshots
```

## Keys

| Source | Key |
|---|---|
| Linear issue | its identifier: `BLU-123` |
| GitHub issue | `gh-1640` |
| No ticket | a short kebab slug of the request: `invoice-footer-logo`. blue-ship step 0b creates the Linear ticket before the PR, records it in `source`, and from then on names use its id |

## state.json

```json
{
  "version": 1,
  "key": "BLU-123",
  "source": { "type": "linear", "id": "BLU-123", "url": "https://linear.app/…", "title": "…", "assignee": "Karen" },
  "type": "feat",
  "slug": "invoice-footer-logo",
  "phase": "code",
  "status": "in_progress",
  "branch": "feat/blu-123-invoice-footer-logo",
  "worktree": "/Users/me/backend/.claude/worktrees/blu-123",
  "run": { "autonomous": false },
  "base": "origin/main",
  "baseSha": "8b2b38afa",
  "checkpoint": { "phase": "code", "step": "T3", "note": "red test written, implementation next" },
  "gates": {
    "start": { "status": "pass", "at": "…" },
    "plan": { "status": "pass", "evidence": "blue-check tasks clean, approved", "at": "…" },
    "code": { "status": "pending" },
    "ship": { "status": "pending" }
  },
  "approvals": {
    "plan": { "status": "approved", "hash": "3f1c…", "words": "approve, but keep the old endpoint", "at": "…" }
  },
  "openQuestions": [],
  "skills": { "code": ["test-driven-development", "atomic-design", "frontend-ui-engineering"] },
  "tasks": {
    "T2": { "status": "done", "attempts": 1, "evidence": ["pnpm nx test ar-engine --testPathPatterns=footer: Tests: 6 passed"] },
    "T3": { "status": "in_progress", "attempts": 1, "evidence": [] }
  },
  "loops": {
    "spec": { "attempts": 1 },
    "verify": { "attempts": 0 },
    "review": { "attempts": 1 },
    "ship": { "attempts": 0 },
    "babysit": { "attempts": 1, "pr": 1656, "seenUpTo": "2026-11-09T18:30:48Z+IC_kw…", "ruledOut": [], "asked": [] }
  },
  "checks": [
    { "name": "T2 unit", "cmd": "pnpm nx test ar-engine --testPathPatterns=footer", "exit": 0, "result": "Tests: 6 passed", "at": "…" }
  ],
  "verification": { "tier": "mid", "checkIndexes": [0], "tree": "9a0b…", "baseSha": "8b2b…", "mergeBase": "117f…", "at": "…" },
  "skipped": [{ "what": "shipping-and-launch", "why": "internal change, no rollout" }],
  "escalations": [],
  "commits": [],
  "sessions": [{ "id": "1dc03fa0-…", "from": "2026-12-16T10:02:11Z" }],
  "pr": null,
  "memory": { "read": ["jest-30-plural-test-path-flag"], "written": [{ "op": "add", "id": "invoice-footer-logo-cache" }], "processed": 4 },
  "updatedAt": "…"
}
```

- `source.assignee`: the ticket's owner as Linear returned it after BLUE's last write (`references/linear.md`, Check).
- `phase`: `start`, `plan`, `code`, `ship` or `done`. A task is `done` once its PR has merged.
- `status`: `in_progress`, `awaiting_approval`, `blocked`, `in_review` (PR open) or `complete`.
- `approvals.plan.status`: `pending`, `approved` or `auto`. While pending, `pendingHash` holds the hash the user is being asked to approve.
- `tasks.<id>`: progress for each task in tasks.json. `status` is `pending`, `in_progress`, `done` or `blocked`; `attempts` counts the task loop; `evidence` holds the command and result line that proved it.
- `verification.checkIndexes` lists the zero-based entries in `checks[]` verified for this snapshot and tier. Append new checks. Reuse only a matching successful command from those entries. Missing indexes mean no reusable results.
- `checks[].result` is the line that matters, quoted. Mark a failure proven on the base as `"preexisting": true`. A `/code-review` row also has `level` (the level asked for) and `header` (the level its header printed), so a review that ran above its cap shows in state.
- `loops.review.attempts` counts every `/code-review` run for the task, capped by `config.review.maxRounds`.
- `loops.babysit` is what `/blue:babysit-pr` carries from round to round: `attempts` (rounds that wrote to GitHub), the `pr` it stays on, `seenUpTo` (the mark of the feedback already handled), `ruledOut` (red checks proven not to be this PR's on the current commit) and `asked` (urls of the questions it asked an engineer). Each is always this shape, an object, never a bare number.
- `escalations[]`: `{ "at", "phase", "what", "tried", "options", "recommendation", "resolved" }`.
- `pr`: `{ "number", "url", "openedAt" }` once the PR exists.
- `memory`: the shared-memory ids blue-start loaded (`read`), what ship wrote (`written`, each `{ "op": "add" | "update" | "verify" | "dispute" | "retire", "id" }`), and how many lines of `memory-candidates.md` a write step has handled (`processed`), so a re-ship starts after them. See `references/memory.md`.
- `worktree`: absolute path of the task's worktree, or `null` when it runs in the main checkout. blue-ship checks the session runs there before the reviews.
- `sessions`: the Claude Code sessions that worked on the task, each with the time it joined (`blue-cost.mjs record`). The PR's cost estimate counts each session's API responses from `from` on, its subagents included, to the end of its transcript: a session that moves on to other work after the task counts that work too.
- `adopted`: `true` when `/blue:ship` adopted a branch built outside BLUE (blue-ship step 0a). Its `gates.start`, `gates.plan` and `gates.code` are `{ "status": "adopted" }`, and `files` lists the files the task owns, which ship stages by path. Absent otherwise.
- `run`: `{ "autonomous": true, "words": "<the user's words>", "at" }` for an autonomous run (blue-factory, Autonomy), plus `"mode": "yolo"` for a `/blue:yolo` run. It applies to this task only.

## tasks.json

```json
{
  "key": "BLU-123",
  "tasks": [
    {
      "id": "T1",
      "title": "Add logoUrl to the invoice footer view model",
      "workstream": "backend",
      "dependsOn": [],
      "files": ["libs/ar-engine/src/invoices/footer.ts", "libs/ar-engine/src/invoices/footer.spec.ts"],
      "criteria": ["AC1"],
      "acceptance": "the footer view model carries the client's logo URL when one is set",
      "tests": ["footer has the logo URL when the client has one", "footer has no logo when the client has none"],
      "verify": ["pnpm nx test ar-engine --testPathPatterns=footer"],
      "tdd": true
    }
  ]
}
```

- `tests`: the behaviours the task's tests must prove, one line each. Every action, payload and state the task changes gets one; the task isn't done until each has a passing test.
- `workstream`: `backend`, `frontend`, `infra`, `integration` or `docs`.
- `tdd`: true for business logic and bug fixes. False for migrations (AGENTS.md rule 5), config, docs and styling-only work.
- `verify` can be empty only for a prose-only task (every file Markdown, MDX, plain text or under `docs/`). blue-check uses the same `isProseFile` rule as triage.
- tasks.json is the plan and nothing else; progress goes in state.json under `tasks.<id>`.

## blue-check

`node "<factory>/scripts/blue-check.mjs" <command>`:

| Command | Does |
|---|---|
| `tasks .blue/<key>` | Validates `tasks.json` against `spec.md`: unique IDs, known dependencies, no cycles, every AC covered by a task, every task with criteria, files and a verify command (a prose-only task may leave verify empty). Prints the waves of tasks that can run together. Exit 1 on errors. |
| `plan-hash .blue/<key>` | The plan hash: sha256 over the bytes of spec.md, plan.md and tasks.json. |
| `tree` | Fingerprint of the working tree's content: the tree object git would write for it, untracked files included and ignored files left out. Committing the same content keeps the fingerprint. |
| `snapshot <base>` | Returns JSON with `tree`, the full target `baseSha` and `mergeBase`. Match all three, the tier and the exact check before reusing verification. A legacy record without them needs fresh checks. |

Its tests: `npm test` in the blue-skills repo.

## blue-cost

`node "<factory>/scripts/blue-cost.mjs" <command> .blue/<key>` estimates what the agent work on a task cost, offline, from Claude Code's transcripts (`~/.claude/projects/*/<session>.jsonl` and `<session>/subagents/`). It makes no model calls.

| Command | What it does |
|---|---|
| `record [--from <ISO time>]` | Adds the running session (`$CLAUDE_CODE_SESSION_ID`) to `state.sessions`, once, with the time it joined (now, or `--from`: blue-start passes the time it began). Without that variable (Codex, Antigravity) it does nothing and exits 0. |
| `report [--write <file>] [--json] [--projects <dir>]` | Reads every copy of each session's transcript (a session that moves into a worktree is copied into that folder and leaves a stale copy behind), counts each API response once (by message id), prices input, 5-minute and 1-hour cache writes, cache reads and output per model from `prices.json`, and prints the `## Cost` block between `<!-- blue-cost:start -->` and `<!-- blue-cost:end -->`. `--write` puts it into the file, replacing an earlier block; a body with only one of the markers, or with them out of order, exits 2 instead of losing text. |

`prices.json` holds Anthropic's list prices per million tokens and the date they were checked, which the block prints. Fast mode is priced at the model's `fast` multiple, Haiku 5.5 at its long-prompt rate above 100K prompt tokens. A model missing from the file is named in the block with its tokens and left out of the table and the total; add it there. The estimate runs to the moment blue-ship writes it: the findings loop, the push and anything later aren't in it until a re-ship. Context compaction calls aren't counted, because Claude Code doesn't log them as API responses. The estimate is what the work would cost on the API: a Claude subscription bills differently, and sessions on another machine or host aren't counted. Exit 2 means the tool failed (no state file, bad arguments).

## blue-status

`node "<factory>/scripts/blue-status.mjs" [all | <key>] [--offline] [--line]` is what `/blue:status` runs. It reads `.blue/` in every worktree and writes nothing.

| Argument | Shows |
|---|---|
| none | the task whose `branch` is the current branch, in detail. When no task has that branch, it says so and prints the `all` list |
| `all` | every task whose phase isn't `done`, most recently updated first. One line counts the done tasks |
| `<key>` | one task in detail, by BLUE key, ticket id or branch, in any case. For an unknown key it prints the known keys and exits 1 |
| `--offline` | the same, without calling GitHub |
| `--line` | one line for Claude Code's status line, described below |

The detail view starts with two lanes, the team's process from ticket to prod and BLUE's phases from start to merge, and marks where the task is. Below the lanes it lists each gate with its time and evidence, the plan approval and whether the plan files still match it, the skills used and skipped, the tasks by wave, the next step and the checkpoint. A `/blue` command in the next step carries the task's key, the name of its `.blue/` folder, or the PR number for `/blue:babysit-pr`, because a bare command acts on the current branch's task. The folder name is what BLUE looks up: a task that got its ticket at ship keeps its slug folder, so the ticket id wouldn't find it. A task `/blue:ship` adopted shows `~` for the phases it skipped and no plan approval.

For tasks with a PR, the script makes one GitHub call per run, however many PRs there are. It returns each PR's checks and their rollup state, open review threads, review decision, approvals, labels, draft state, GitHub's merge verdict (`mergeStateStatus`) and how many commits its branch is behind main. Only the newest run of each check counts, so a run that failed or was cancelled and then ran again isn't red.

The next step sends the work to `/blue:babysit-pr` first: red checks, open threads, merge conflicts and requested changes. Next it asks for a draft to be marked ready, then waits for running checks and for reviews. It says to merge only when GitHub's verdict lets the PR merge: `CLEAN`, `HAS_HOOKS`, or `UNSTABLE` (only checks that aren't required fail). When GitHub wants the branch up to date with main (`BEHIND`), the step is `gh pr update-branch`. When GitHub blocks the merge and no Actions check has reported yet, as right after a push, the step is to wait for CI to start. Otherwise it is to open the PR on GitHub and see what blocks it. Past the first 100 checks, the script goes by GitHub's rollup state, and sends you to GitHub unless that state is green.

When GitHub doesn't answer, the PR row shows `CI ?`, with the reason when gh isn't installed, isn't signed in or has an expired token, or when its token can't read the PR. The script turns gh's colour off, because `CLICOLOR_FORCE` or `GH_FORCE_TTY` in the shell would put colour codes into the JSON it reads.

The script marks a red check that is also red on main's head commit `(also red on main)` and leaves it out of the checks to fix. A check matches when main ran the same workflow job: same workflow, same check name. In this repo PRs run the CI workflow and main's head commit runs the deploy workflow, so no check gets the mark yet, even where both name a job alike (`Terraform Plan (development)`). For a red check, the next step says how many commits the branch is behind main, since merging main may fix it.

After the merge, dev shows done and staging shows `?`, because the script doesn't look up deploys. Under prod, the view shows the first local `release-v*` tag that contains the merge commit, or `waiting for a release tag`. A tag means the release was cut, not that its deploy succeeded. Tags are local, so a release cut since your last fetch shows up only after `git fetch`. Until `/blue:ship` closes the task out, moving the ticket as `linear.transitions.merged` says (QA / Staging by default) and the phase to `done`, the next step says to run it. Offline, the script finds the merge on `origin/main` as the commit whose title ends in `(#<pr>)`, or a `Merge pull request #<pr>` commit. A stacked PR (`/blue:ship --base`) is still compared with main.

Its tests: `npm test` in the blue-skills repo.

### Status line

`--line` prints `BLUE <id> · <stage> · <next>` for the task on the branch of the session's folder. It reads that folder from the JSON Claude Code passes on stdin. It prints nothing when the branch has no task, never calls GitHub, cuts the line to `$COLUMNS` and always exits 0. Because it doesn't call GitHub, a task whose PR has merged reads `in review` until `/blue:ship` closes it out. Text saved over several lines, such as an escalation, is joined into the one line. To use it, add this to `~/.claude/settings.json`. It runs the newest installed version of the blue plugin:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"$(ls -d ~/.claude/plugins/cache/blue-skills/blue/*/ | sort -V | tail -1)skills/blue-factory/scripts/blue-status.mjs\" --line"
  }
}
```

A `statusLine` in a project's settings replaces this one.

## Names

- **Branch:** `<type>/<key-in-lower-case>-<slug>`, for example `feat/blu-123-invoice-footer-logo`. Without a ticket, `<type>/<slug>`. If the name is taken (another worktree has it checked out, or live work you chose not to resume holds it), add `-2` to the slug. Types and rules come from `git-workflow-and-versioning`.
- **Commits:** `type(scope): summary`, with the trailer `Refs: BLU-123`.
- **PR title:** `type(scope): summary` plus `config.pr.titleSuffix`, which gives `feat(ar): show the client logo in the invoice footer (BLU-123)`. The PR title becomes the squash commit, so the key reaches `main`.
- **PR description:** the first line under Summary is `Linear: BLU-123 <url>` (or the GitHub issue link). Don't write "Closes" or "Fixes" with the key: Linear's closing words can move the issue to Done on merge, and merged work goes to QA / Staging.

## Config

| Key | Default | Meaning |
|---|---|---|
| `taskSource` | `{ "type": "linear", "team": "BLU" }` | Where `/blue:start` with no argument looks for your tasks. `"github"` uses `gh issue list --assignee @me`. |
| `autonomy` | `standard` | `cautious`, `standard` or `high` (blue-factory, Autonomy). |
| `approvals.plan` | `required` | `required` or `auto`. `auto` is reported on every report's first line. |
| `retries` | spec 3, task 3, verify 3, ship 2, babysit 5 | Attempt caps per loop before escalating. `babysit` caps the rounds of `/blue:babysit-pr` that write to GitHub: a push, a rerun, a reply or a review request. |
| `review` | levels minor `low`, mid `medium`, critical `medium`; maxLevel `medium`; repeatLevel `low`; maxRounds 3 | `/code-review` level per tier, the highest level any review may use, the level of a second pass on the fixes, and how many `/code-review` runs a task gets before BLUE stops and asks. They are ceilings. An override can lower them, never raise them, and `npm test` in blue-skills fails if this file goes above `medium` or 3 rounds. |
| `waits` | reviewMinutes 30, checkMinutes 40, ciWatchMinutes 45, prWatchMinutes 480 | How long a background review or security agent may run before BLUE stops it, the time limit `time-limit.mjs` puts on a background check (e2e, builds), the one on babysit's watch while checks run, and the one on its watch while the PR waits on people or is ready to merge. |
| `parallel` | on, 3 agents | Run independent tasks of one wave in subagents when their files don't overlap. |
| `linear.transitions` | start In Progress, prOpened Code review, merged QA / Staging | The only Linear status changes BLUE makes on its own. Set one to `null` to skip it. |
| `linear.assign` | `true` | Whether BLUE makes the engineer the owner of a ticket it picks up that has none (`references/linear.md`). A ticket BLUE creates gets its owner either way. |
| `pr` | base `main`, draft false, titleSuffix ` ({key})` | PR base branch, whether `gh pr create` adds `--draft`, and the title suffix, added only when the key is a ticket (`""` turns it off). |
| `cost` | enabled | Whether BLUE records the sessions that work on a task and puts the cost estimate in the PR description (blue-cost, above). `"cost": {"enabled": false}` in `.blue/config.json` turns both off for one engineer. |
| `memory` | enabled, repo `bluefyn/agent-memory`, budget task 3000, session 1500 | Whether BLUE reads and writes the shared memory, and the token budgets for the blue-start pack and the SessionStart hook. `repo` only names the repo `amem` should be a checkout of; amem finds its checkout itself. `"memory": {"enabled": false}` in `.blue/config.json` turns BLUE's steps and the hook off for one engineer. |
