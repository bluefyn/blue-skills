---
name: pr-triage
description: Sort a change into critical, mid or minor risk from the changed paths and the diff, and say whether it touches UI; the tier sets how deep verify-all goes and the PR's risk/<tier> label. Use when the verify-all flow reaches triage, or when the user asks how risky a change is or wants the risk tier on a PR.
---

# PR triage

The change sets the tier, not the author. A path table sets the **floor**, and you may raise the tier after reading the diff but never lower it. Triage runs locally as part of `/blue:verify-all`. Nothing in CI recomputes it.

## Tiers

| Tier | What it covers |
|---|---|
| `minor` | Tests, stories, `docs/`, READMEs: nothing that runs in production |
| `mid` | Ordinary product changes, config, dependencies, agent instructions and prompts |
| `critical` | Money, auth and tenancy, migrations, CI and infra, the public API, messages and documents sent out, purges, anything a redeploy can't undo |

How deep each check goes per tier is in `/blue:verify-all`, the one place that sets it.

Every PR needs one approval, whatever its tier: that is what the `main` ruleset asks, and no policy asks for more. The tier sets how deep the local review goes and tells reviewers where to look.

## Step 1: path floor

```bash
git fetch origin main --quiet
node scripts/pr-review/triage.mjs > "${TMPDIR:-/tmp}/blue:pr-triage.json"
```

The script reads every change since the merge-base with `origin/main`: commits, uncommitted edits and untracked files. It prints `floor`, `uiAffected`, `uiFiles`, `codeAffected`, the `matches` per rule, and the size. `codeAffected` is false when every changed file is prose (Markdown, MDX, plain text or `docs/`, outside `apps/` and `libs/`); `/blue:verify-all` then takes its review-only shortcut. The rules live in `scripts/pr-review/triage.mjs` and the tests in `scripts/pr-review/triage.test.mjs` (`pnpm test:pr-review`). Change a rule there, with a test, not here.

## Step 2: read the diff and raise if needed

Read the diff (`git diff $(git merge-base origin/main HEAD)`, plus the untracked files). In a large diff, read the files the floor didn't already mark critical. Raise the tier when the change:

**To critical:**
- Changes money math outside the money paths the floor covers: rounding, sign, currency, BigNumber handling, USD hydration, the client-impact field
- Changes tenancy scoping (client or provider filters, `@UseGuards(ClientGuard, …)`, `@RequireClientRole`) or how a token, key or session is checked
- Hard-deletes, purges or bulk-updates rows, or adds a table to a purge graph
- Changes what leaves the system: emails, Slack posts, webhooks, invoices or files sent to end clients
- Can't be undone by redeploying the previous release: a destructive migration, a data backfill, an external side effect

**To mid (from minor):**
- Docs that change a runbook command, a public API doc or an operator step. Docs fail by lying.
- Tests that delete or weaken assertions

Each raise gets one reason that names the file and what it changes, for example `libs/domain/src/ar/invoice-totals.ts rounds before converting to USD`. Don't raise for size alone: a large, mechanical change stays at its floor.

## Step 3: write the result

Leave the JSON as the script printed it. Pass the final tier and one `--reason` per raise to the renderer:

```bash
node scripts/pr-review/pr-body.mjs --triage "${TMPDIR:-/tmp}/blue:pr-triage.json" \
  --tier critical --reason "libs/domain/src/ar/invoice-totals.ts rounds before converting to USD" \
  > "${TMPDIR:-/tmp}/pr-body.md"
```

Without `--tier` it uses the floor. It fills the `## Risk` section of `.github/pull_request_template.md` between `<!-- pr-triage:start -->` and `<!-- pr-triage:end -->`, and refuses a tier below the floor. Pass `--body <file>` to merge into an existing description instead of the template. Running it again replaces the block instead of adding a second one.

Show the user the rendered block, which reads like this:

```
**Risk: critical** (raised from mid) · UI: yes · 14 files, +620 / -88

- critical: database migrations (1 file)
- raised: libs/domain/src/ar/invoice-totals.ts rounds before converting to USD
```

## Step 4: put it on the PR (only when the user asks)

Editing a PR is visible to the team, so do it only when the user asks, usually as part of opening the PR:

```bash
gh pr view <n> --json body --jq .body > "${TMPDIR:-/tmp}/pr-current.md"
node scripts/pr-review/pr-body.mjs --triage "${TMPDIR:-/tmp}/blue:pr-triage.json" --tier <tier> [--reason "<why>"]... \
  --body "${TMPDIR:-/tmp}/pr-current.md" > "${TMPDIR:-/tmp}/pr-body.md"
gh label create "risk/<tier>" --force --color <color> --description "<description>"   # once per repo, and again when the table below changes: --force updates an existing label
gh pr edit <n> --body-file "${TMPDIR:-/tmp}/pr-body.md" --add-label "risk/<tier>"
```

If the PR already has another `risk/*` label from an earlier run, remove it in the same `gh pr edit` with `--remove-label`.

| Label | Colour | Description |
|---|---|---|
| `risk/critical` | `b60205` | Money, auth, migrations, CI, infra, public API |
| `risk/mid` | `fbca04` | Ordinary product change |
| `risk/minor` | `0e8a16` | Docs, tests, nothing that runs in production |

These are separate from the `severity/*` labels, which the tech-debt audit uses for findings.

Don't request reviewers. The #pull-requests hook requests every engineer once the PR is ready to approve (`git-workflow-and-versioning`, Opening a PR).
