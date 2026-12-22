---
name: shipping-and-launch
description: "Handles Bluefyn staging RCs, production promotion, client feature flags, rollout checks, hotfixes and rollback."
---

# Shipping and Launch

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/shipping-and-launch`). Edit it here, in blue-skills. Branching, PR titles and version bumps live in the `git-workflow-and-versioning` skill.

## Hard rules

- **Deploys, tags and production flag changes are the user's call.** Never push an `rc-v*` or `release-v*` tag, run the Deploy workflow, or toggle a client's feature in production unless the user asks (AGENTS.md rule 9 for tags, and every one of these is visible to clients). Cut RC and Promote create the tags; nobody pushes one by hand.
- **Every production fix is an incident.** When one starts, remind the user to declare it and log it under the team's Incident response runbook in Notion. The hotfix PR alone isn't enough.
- **Never run ops from a laptop against a shared environment.** One-off ops on dev or prod go through the "Run management command" workflow (`.claude/rules/management-commands.md`), and only when the user asks.

## The path to production

```
PR merged ──▶ main ──▶ Deploy (push) ──────────────▶ development   builds, deploys by digest
                  │
                  ├──▶ Cut RC (Deploy, staging) ────▶ staging       tags rc-vX.Y.Z-N, reuses the digests dev recorded, no rebuild
                  │
                  └──▶ Promote (Deploy, production) ▶ production    tags release-vX.Y.Z on the RC's commit, deploys the RC's digests, no rebuild
```

Every Deploy run (`.github/workflows/deploy.yml`) runs the `db-ops` migrate task **first**, as a one-shot ECS task, and waits for it to succeed before any service deploys. A failed migration fails the run before new code goes out. Nothing ever migrates down automatically.

1. **Development:** happens on merge, unless the push only touches Markdown, `docs/` or `ci.yml`. Check the change on dev before going further. The first images a commit's development run records are the ones its RC deploys: "Re-run all jobs" deploys new images to development but keeps that record. A branch can't deploy to development: the `development` environment allows only `main` (`.github/ENVIRONMENT_SETUP.md`).
2. **Staging (user's call) is Cut RC.** A staging dispatch doesn't deploy `main`'s head. It takes the newest `main` commit whose development Deploy run succeeded, names it `rc-vX.Y.Z-N` (the latest `release-vX.Y.Z` plus one MINOR, PATCH 0, so `release-v2.7.37` gives `rc-v2.8.0-N`; PATCH is left for hotfix branches; N counts up from 1 for that version), creates that tag and deploys that commit with the images development recorded. It doesn't run the unit and e2e suite again: the commit's development deploy already ran it, and the summary links that run. Once staging is up, the QA UI suite runs against the RC and its result shows on the run's summary page and in #qa. A failure turns the run red and blocks nothing, so check it before you promote (`apps/qa-e2e/README.md`, "When CI runs it"). Unticking `qa_tests` on the dispatch skips the suite for that RC. The run is titled "Release candidate to staging" and its summary names the tag, how far the commit is behind `main`, and what the RC contains: the PRs since the latest release, grouped by `risk/*` label, with the ones that change migrations listed apart. If the commit is already in the latest release or already the newest RC, the run does nothing and ends green, and its summary says "nothing to cut". Running it creates a tag, so say so before you run it for someone.

   ```bash
   gh workflow run deploy.yml --ref main -f environment=staging
   ```

   The tag is created before anything is applied and stays if the deploy fails. Retry with "Re-run failed jobs" on that run, or fix on `main` and cut again for the next N. Cutting again with no new commit does nothing.

3. **Production (user's call) is Promote.** A production dispatch takes the RC to release, normally the one QA signed off on staging. It names the release from the RC (`rc-v2.8.0-2` becomes `release-v2.8.0`), creates that annotated tag on the RC's commit, and deploys the images development recorded for that commit, the same ones staging ran. No Docker image is built and no test suite runs: the merge commit's development deploy built and tested them. Only `web` and `web-admin` are built, in `Deploy … to CloudFront`, with production's configuration, as on every environment. It also tags those images `release-vX.Y.Z` in ECR, so they aren't expired while the release is one of the last 10. `setup` refuses a name that isn't `rc-vX.Y.Z-N`, a tag that doesn't exist, a commit main doesn't contain (unless it's a hotfix RC, PATCH above 0), and an RC cut before Promote existed (cut a new one); `Verify images` refuses a commit whose images aren't recorded or are gone. Choosing the right RC is the releaser's job, and the approver's check. The run is titled `Promote <rc tag>` and waits at `Approve release (production)` until a reviewer on the `deploy-approval-production` environment approves it. The person who started the run can't approve it, so ask another of that environment's reviewers. With two reviewers, a release one of them starts needs the other. A run a bot account started fails at `Setup Environment`. A release waiting for approval holds the production deploy queue, and a newer production run replaces any run already queued behind it. So before promoting another RC, obtain authorization to cancel the run still waiting at `Approve release` with `gh run cancel <id>`, and don't approve it just to clear the queue. The release tag is created before the approval, so a rejected Promote leaves it: promote the same RC again, or cut a fix (the next minor). To retry a release that failed, promote its RC again; a re-run deploys nothing and fails at `Deployment Summary`. Once production fully landed, `Publish the GitHub Release` publishes the tag's GitHub Release, marked Latest, with notes since the highest lower version that has a Release (a failed Promote leaves a tag but no Release, so it is skipped; a hotfix `release-v2.8.1` counts from `release-v2.8.0`). It can't fail the run: if it warns, run the command the warning prints, `gh release create` for a new Release or `gh release edit <tag> --latest` on a rollback. When the printed command ends in `--notes-start-tag <the release before it that has a Release>`, replace that placeholder with the highest lower version that has a Release, or drop `--notes-start-tag` and the placeholder when there is none.

   ```bash
   gh workflow run deploy.yml --ref main -f environment=production -f rc_tag=rc-vX.Y.Z-N
   ```

4. **What's live:** the `release` tag on the running task definition says which release production runs (`aws ecs describe-services --cluster production-bluefyn --services production-core-api`, then `describe-task-definition --include TAGS`, profile `bluefyn-prod`, region `us-east-2`). Its image is a digest, which doesn't name the release. A revision from before digests has no tag, and its image names the release instead.

## Pre-launch checklist

### Code and review

- [ ] PR approved, every review thread resolved, and the required checks green: Validate Pull Request, Dependency Audit and IaC Scan (the `main` ruleset enforces these)
- [ ] `pnpm verify:types` and the affected tests pass, plus `pnpm e2e <suite>` for backend flows you touched
- [ ] No `console.*` (rule 15), no generic `throw new Error()` (rule 4), no leftover TODOs meant for this launch

### Security

- [ ] No secrets in the diff. `pnpm audit --audit-level=high` is clean, which is the CI Dependency Audit
- [ ] New endpoints have the right guards and tenancy scoping (`.claude/rules/nestjs.md`) and validated DTOs
- [ ] Public API changes pass the OpenAPI breaking-change check

### Data

- [ ] **Migrations are backward-compatible with the release before.** During every deploy the old tasks run briefly against the new schema, and a rollback redeploys old code onto it. Add columns and tables first, and drop or rename them in a later release.
- [ ] Each migration has a working `down`, or the PR says why it can't
- [ ] A changed table that a reporting dataset reads was checked (rule 11), and new money facts have USD hydration (rule 12)

### Infrastructure and config

- [ ] New env vars and secrets exist in development, staging and production before the release is promoted
- [ ] New services expose `/health`, which the ALB target health check expects to return 200

### UI and performance

- [ ] UI changes pass the `frontend-ui-engineering` checklist (keyboard, states, 375 to 1440px)
- [ ] Anything performance-sensitive has before and after numbers (`performance-optimization`)

### Docs

- [ ] `docs/` updated where behaviour changed. Don't write the in-app Changelog entry by hand: Cut RC drafts it on the `changelog` branch, and it gets checked on staging and edited there before Promote (`docs/runbooks/changelog.md`)

## Feature flags: launch dark, enable per client

Flags are per client, not per user or percentage (`docs/adr/0001-client-feature-flags.md`):

- The catalog is `libs/domain/src/features/feature-catalog.ts` (`FeatureKey` + `FEATURE_CATALOG`). Overrides are rows in `client_features`. Staff toggle them in web-admin (`apps/web-admin/src/features/client-features/components/client-features-panel.tsx`).
- **A new key is ON for every client unless it says otherwise.** The default is "absence = enabled". To launch dark, give the entry `gateable: true` and `defaultEnabled: false`.
- Gate both sides: `@RequiresFeature(FeatureKey.X)` on core-api controllers, and `<FeatureRoute>` in `apps/web/src/routes.tsx`. The public API (`bfp_` keys) is not gated.
- A parent being off turns its children off. A flag change reaches running sessions through Redis pub/sub, or within 5 minutes (the cache TTL) if pub/sub fails.
- Turning a flag off hides access only. The data stays.

**Lifecycle:**

```
1. MERGE + RELEASE with defaultEnabled false   in production, off for every client
2. ENABLE for an internal or demo workspace    the team uses it in production first
3. ENABLE for one pilot client                 watch alerts and logs for that client
4. WIDEN client by client                      same checks at each step
5. GA in a follow-up PR                        set defaultEnabled true (or drop the key if it
                                               shouldn't be gateable) and clear stale overrides
```

**Rules:**

- The PR that adds a dark flag names its owner and what GA looks like.
- Test both states: the spec covers the feature on and off.
- Use the catalog's parent cascade for grouping. Don't invent a second layer of flags.

## After a deploy

In the first hour:

1. The Deploy run is green: the migrate job and every service job.
2. ECS runs the new task definition and the ALB reports healthy targets (`/health` returns 200).
3. **Error alerts:** any log line at level `error` or `fatal` in `/ecs/<env>/<service>` goes to the environment's Slack alerts channel through `terraform/root/monitoring.tf`, along with the CloudWatch alarms. Check that channel for anything new that's tied to the change. Log failures through `LoggerService` at error level, so they reach it.
4. Smoke-test the critical flow. The QA Playwright suite (`.github/workflows/qa-e2e.yml`) covers the main pages: it runs on dev every weekday at 06:00 UTC, on staging after each Cut RC unless `qa_tests` was unticked, and on either by manual dispatch (read-only unless `writes` is ticked). It never targets production.
5. Read the service logs in CloudWatch for the new code path.

There are no SLOs or error budgets yet, so judge by new alerts, failed requests and what clients report.

## Rollback

Use the smallest lever that removes the problem:

| Problem | Lever | Time |
|---|---|---|
| A flagged feature misbehaves for some clients | Turn the feature off for those clients in web-admin | Seconds, 5 minutes at worst |
| A release is bad for everyone | Promote the previous release's RC again (no rebuild) | Minutes, plus a second engineer's approval |
| Main is broken but production is fine | Fix forward, or open a revert PR on main. It reaches production only with the next tag | Next release |

**Promote the previous release's RC again (user's call):**

```bash
# Successful production releases, newest first, rollbacks included. Every production run is a run
# of deploy.yml on main titled "Promote <rc tag>", newest first, once per RC. Roll back to the
# newest line whose RC differs from the bad release's. If the bad release never
# deployed successfully, it isn't listed and the top line is the target. Step 4 says which release
# is live now.
gh run list --workflow deploy.yml --branch main --event workflow_dispatch --status success --limit 1000 \
  --json createdAt,displayTitle \
  --jq '.[] | select(.displayTitle | startswith("Promote rc-")) | [.createdAt, (.displayTitle | ltrimstr("Promote "))] | @tsv' | awk -F'\t' '!seen[$2]++' | head -10
gh workflow run deploy.yml --ref main -f environment=production -f rc_tag=rc-vPREVIOUS
```

- Its release tag is already on that RC's commit, so Promote goes on with it and marks its GitHub Release Latest again, and its images carry the release tag in ECR, so they're still there while it's one of the last 10 releases. Its digest record is kept 90 days.
- It runs today's `deploy.yml` from `main`, with the same checks and approval as any release, against the RC's commit, and applies that commit's Terraform.
- Releases from before Promote (`release-v2.7.x` and earlier) have no RC and can't be promoted. Rolling back that far needs a deploy of a release's recorded image digests, which is a follow-up (BLU-254).
- If a release is still waiting for approval, get authorization to cancel it first, because it holds the production deploy queue. There is no break-glass: administrators can't bypass the gate, so line up a second reviewer before an urgent rollback.
- The migrate step runs the previous release's migrations, which are already applied, so the schema stays where it is. That's why migrations must be backward-compatible.
- If one isn't, migrating down is the user's decision. No management command does it today: `deploy.yml` leaves `pnpm migrate down` to a person, and the management-commands rule forbids laptop scripts against prod. Adding a command follows that rule's "Adding a command".
- A revert is a branch and a PR, never a direct push to main.
- After the rollback, fix forward on main, cut an RC and promote it. Log the incident.
- A hotfix is fixed forward the same way when main can ship: a PR into main, merge, Cut RC, Promote.
- When main can't ship, release the fix from a hotfix branch. Only the live release can be hotfixed. One branch makes one patch release.
  - The live release is the GitHub Release marked Latest (`gh release list --limit 1`), which Promote publishes only after production fully landed. Check it against "What's live" above.
  - The hotfix cut counts from the highest `release-v*` tag (`git tag --list 'release-v*' --sort=-v:refname | head -1`). If that tag isn't the live release, because a rejected Promote or a rollback left a newer tag, stop: this procedure can't hotfix it.
  1. Create `hotfix/vX.Y.Z` from the live release tag, named after the release it will produce: from `release-v2.21.0`, `git switch -c hotfix/v2.21.1 release-v2.21.0`. The name must match the version the cut computes, the live release plus one PATCH; nothing checks it. Commit the fix on that branch directly (a cherry-pick of main's fix, or the fix itself) and push it.
  2. Run CI on the branch: `gh workflow run ci.yml --ref hotfix/vX.Y.Z`. A dispatch runs the full suite, and that run is the hotfix's test evidence, because the hotfix deploy runs no test suite.
  3. Open a PR from `hotfix/vX.Y.Z` into `main`. This is where the fix is reviewed, and it later forward-ports the fix. The branch starts from a commit main contains, so the diff shows only the fix, and a squash merge lands only the fix.
  4. Cut the hotfix RC (user's call, it creates a tag): `gh workflow run deploy.yml --ref main -f environment=staging -f hotfix_branch=hotfix/vX.Y.Z`. The run is titled "Hotfix RC from hotfix/vX.Y.Z to staging". It tags the branch head `rc-vX.Y.Z-N`, builds its images in that run, records their digests and deploys them to staging. It skips the QA UI suite. Check staging.
  5. Promote it like any RC (user's call): `gh workflow run deploy.yml --ref main -f environment=production -f rc_tag=rc-vX.Y.Z-N`. It creates `release-vX.Y.Z` and deploys the same digests staging ran. Promote takes a hotfix RC (PATCH above 0) from a commit main doesn't contain.
  6. Merge the PR into main. Without it the next regular release drops the fix. Main's next cut still bumps MINOR (`rc-v2.22.0-1`).
  - Before Promote has created `release-vX.Y.Z`, more fixes go on the same branch as new commits: run CI again and cut again, which gives `rc-vX.Y.Z-2`. Once that tag exists, a further fix is the next patch release: a new `hotfix/vX.Y.(Z+1)` branch from `release-vX.Y.Z`, cut as `rc-vX.Y.(Z+1)-1`.
  - If the PR into main conflicts, never merge main into the hotfix branch before Promote: the hotfix RC would then ship main's code. Resolve the conflict after Promote, or forward-port with a cherry-pick branch off main instead.
  - Staging may hold newer migrations from main's RCs. That's fine when they're backward-compatible, which they must be anyway; otherwise say so before cutting.
- Once it's fixed, ask which earlier check should have caught it. If the answer is "none of them", suggest `/blue:correct` to add a type, lint rule or test so the same mistake can't ship again.
