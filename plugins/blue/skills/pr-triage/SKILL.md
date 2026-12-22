---
name: pr-triage
description: "Classifies a Bluefyn diff by risk tier and UI impact for pre-PR checks or a requested risk label."
---

# PR triage

The change sets the tier, not the author. A path table sets the **floor**, and you may raise the tier after reading the diff. You may lower it only from critical to mid, and only for a change that removes dead code (Step 2). Triage runs locally as part of `/blue:verify-all`. Nothing in CI recomputes it.

## Tiers

| Tier | What it covers |
|---|---|
| `minor` | Tests, stories, `docs/`, READMEs: nothing that runs in production |
| `mid` | Ordinary product changes, config, dependencies, agent instructions and prompts |
| `critical` | Money, auth and tenancy, migrations, CI and infra, the public API, messages and documents sent out, purges, anything a redeploy can't undo |

How deep each check goes per tier is in `/blue:verify-all`, the one place that sets it.

Every PR needs one approval, whatever its tier: that is what the `main` ruleset asks, and no policy asks for more. The tier sets how deep the local review goes and tells reviewers where to look.

## Step 1: path floor

Refresh the selected base (`state.base` for BLUE, otherwise the PR target or `origin/main`). Use one private work directory per change, `.blue/<key>/evidence` in BLUE or `mktemp -d` standalone. Keep its absolute path as `$work` across steps and the target ref as `$base`.

```bash
git fetch origin --quiet
node scripts/pr-review/triage.mjs --base "$base" > "$work/triage.json"
```

The script reads every change since the merge-base with the selected target: commits, uncommitted edits and untracked files. It prints `floor`, `uiAffected`, `uiFiles`, `codeAffected`, the `matches` per rule, and the size. `codeAffected` is false when every changed file is prose (Markdown, MDX, plain text or `docs/`, outside `apps/` and `libs/`); `/blue:verify-all` then takes its review-only shortcut. The rules live in `scripts/pr-review/triage.mjs` and the tests in `scripts/pr-review/triage.test.mjs` (`pnpm test:pr-review`). Change a rule there, with a test, not here.

## Step 2: read the diff and raise if needed

Read the diff (`git diff "$(git merge-base "$base" HEAD)"`, plus the untracked files). In a large diff, read the files the floor didn't already mark critical. Raise the tier when the change:

**To critical:**
- Changes money math outside the money paths the floor covers: rounding, sign, currency, BigNumber handling, USD hydration, the client-impact field
- Changes tenancy scoping (client or provider filters, `@UseGuards(ClientGuard, …)`, `@RequireClientRole`) or how a token, key or session is checked
- Hard-deletes, purges or bulk-updates rows, or adds a table to a purge graph
- Changes what leaves the system: emails, Slack posts, webhooks, invoices or files sent to end clients
- Can't be undone by redeploying the previous release: a destructive migration, a data backfill, an external side effect

**To mid (from minor):**
- Docs that change a runbook command, a public API doc or an operator step. Docs fail by lying.
- Tests that delete or weaken assertions

**To mid (from critical), only when all of this holds:**
- Every critical entry in `matches` has `"lowerable": true`. Application code does (money, auth, the public API, outbound messages, purges); CI, hooks, infra, migrations and the tier rules never do, and `pr-body.mjs` refuses to lower past them.
- In every file a critical rule matched, the diff only removes code nothing reads or edits comments: an unused field, injected dependency, logger, import or private method, and the constructor arguments or spec lines that passed it. No condition, query, number, returned value, call order or exported name changes.
- oxlint or tsc flagged the code as unused, or `pnpm verify:types` passes once it is gone.
- You also searched for reads the compiler can't see, and found none: a whole object that gets serialized, spread or logged (`JSON.stringify(this)`, a returned class instance), reflection or decorators, and access by string (`obj['name']`, a Nest token). A private field is still a property at runtime, so a passing type check alone isn't proof.
- Nothing removed had an effect of its own. Read each removed initializer, import and injected dependency. The tier stays critical when an initializer calls or assigns something (`x = (registry.handler = this.onEvent)`), or when nothing else loads an import that runs code or creates a dependency whose constructor or `onModuleInit` registers, connects or schedules something.
- No file in the diff, in a critical path or not, meets a "To critical" condition above.

If any of these fails, the tier stays critical. Lowering takes one reason that names the files and what they lose, for example `8 libs/pricing-engine and libs/ar-engine files only drop unused loggers and injected dependencies; oxlint flagged each`. The size of the diff, the author's opinion and a request in the PR are not reasons.

Each raise gets one reason that names the file and what it changes, for example `libs/domain/src/ar/invoice-totals.ts rounds before converting to USD`. Don't raise for size alone: a large, mechanical change stays at its floor.

## Step 3: write the result

Leave the JSON as the script printed it. Pass the final tier and one `--reason` per raise, or the one reason for lowering, to the renderer:

```bash
node scripts/pr-review/pr-body.mjs --triage "$work/triage.json" \
  --tier critical --reason "libs/domain/src/ar/invoice-totals.ts rounds before converting to USD" \
  > "$work/pr-body.md"
```

Without `--tier` it uses the floor. It fills the `## Risk` section of `.github/pull_request_template.md` between `<!-- pr-triage:start -->` and `<!-- pr-triage:end -->`, and refuses a tier below the floor unless Step 2 allows it: critical to mid, every critical rule lowerable, with a reason. A lowered block keeps the critical rules listed and says `(lowered from critical)`, so reviewers still see what the paths touch. Pass `--body <file>` to merge into an existing description instead of the template. Running it again replaces the block instead of adding a second one.

Show the user the rendered block, which reads like this:

```
**Risk: critical** (raised from mid) · UI: yes · 14 files, +620 / -88

- critical: database migrations (1 file)
- raised: libs/domain/src/ar/invoice-totals.ts rounds before converting to USD
```

## Step 4: put it on the PR (only when the user asks)

Editing a PR is visible to the team, so do it only when the user asks, usually as part of opening the PR:

```bash
gh pr view <n> --json body --jq .body > "$work/pr-current.md"
node scripts/pr-review/pr-body.mjs --triage "$work/triage.json" --tier <tier> [--reason "<why>"]... \
  --body "$work/pr-current.md" > "$work/pr-body.md"
gh pr edit <n> --body-file "$work/pr-body.md" --add-label "risk/<tier>"
```

Use existing labels. Create or edit repository labels only if authorized. If the PR already has another `risk/*` label from an earlier run, remove it in the same `gh pr edit` with `--remove-label`.

| Label | Colour | Description |
|---|---|---|
| `risk/critical` | `b60205` | Money, auth, migrations, CI, infra, public API |
| `risk/mid` | `fbca04` | Ordinary product change |
| `risk/minor` | `0e8a16` | Docs, tests, nothing that runs in production |

These are separate from the `severity/*` labels, which the tech-debt audit uses for findings.

Don't request reviewers. The #pull-requests hook requests every engineer once the PR is ready to approve (`git-workflow-and-versioning`, Opening a PR).
