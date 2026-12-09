---
name: git-workflow-and-versioning
description: Git workflow for this repo's trunk-based flow on `main` - short-lived branches, conventional PR titles that become the squash commit, syncing with main, and `rc-v*` / `release-v*` tags that Cut RC and Promote create. Use when branching, committing (only when the user asks), splitting a messy working tree into clean commits, opening or updating a PR, resolving conflicts with main, cutting, hotfixing or rolling back a release, or choosing a version bump.
---

# Git Workflow and Versioning

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/git-workflow-and-versioning`). It is not in `skills-lock.json`, so `npx skills update` leaves it alone. Edit it here.

## Overview

Git is the safety net: branches are sandboxes, `main` is the trunk, and history is documentation. Agents produce changes fast, so small branches that merge quickly are what keep each change reviewable and reversible.

## Hard rules in this repo

- **Never `git commit`, `git push` or push a tag unless the user asks** (AGENTS.md rule 9). Release tags are never pushed by hand: Cut RC creates `rc-v*` and Promote creates `release-v*`.
- **Several sessions can share one working tree.** Before a commit, check the branch and the staged set in the same command, and stage only files you changed. Never run `git reset --hard`, `git checkout -- .`, `git clean` or a whole-tree `git stash`; they destroy other sessions' work.
- **No force-push** to `main` or to a branch someone else pushed to. On your own branch, `--force-with-lease` only when the user asks.
- **Never skip hooks** (`--no-verify`). Fix what the pre-commit hook reports.
- **Don't commit planning docs** (`*-plan.md`, scratch notes) unless asked (rule 10).
- **Don't request reviewers when you open a PR.** The #pull-requests hook requests all engineers once the PR is ready to approve ("Opening a PR" below).

## Trunk-based development

```
main ──●──●──●──●──●──●──●──  every merge that changes code deploys to development
        ╲   ╱  ╲     ╱
         ●─●    ●──●─          short-lived branches, merged within 1-3 days
                         ▲
            Cut RC (rc-vX.Y.0-N) → staging → Promote (release-vX.Y.0) → production
```

- `main` is the only long-lived branch. Every push to it deploys to development (`.github/workflows/deploy.yml`), except pushes that only touch Markdown, `docs/` or `ci.yml`. So keep it deployable: required checks green and migrations safe to run on dev.
- Branch from `origin/main` and merge back within 1-3 days. If a change needs longer, split it, or merge the finished part and keep the rest behind a flag.
- Don't create dev, integration or release branches. `docs/RELEASE_PROCESS.md` describes `rc-v*` branches, but in practice RCs are tagged straight from `main` (see Releases).
- **Ship unfinished work dark, not on a branch:** a `FeatureKey` with `defaultEnabled: false` (`shipping-and-launch`, Feature flags).
- **Stay close to main.** Before review, and whenever main has moved under your files, run `git fetch origin && git merge origin/main`. Rebase only a branch nobody else has pulled.
- **Leave an approved branch alone unless it conflicts.** A merge from main is a push, and `main`'s ruleset wants the newest push approved by someone other than its pusher, so it costs a second approval. An approved PR that is behind main still merges.

## Branches

- Name: `<type>/<short-kebab-description>`, with the same types as commits: `feat/`, `fix/`, `chore/`, `perf/`, `refactor/`, `docs/`, `test/`. Example: `fix/ar-ramp-up-minimum-gate`. Agent tools create `claude/…` and `cursor/…`, and on-call fixes use `oncall/…`.
- One change per branch. Delete the branch after it merges.

## Commits and PR titles

PRs are squash-merged (56 of the last 60 merges on main), so **the PR title becomes the commit on main**: `type(scope): summary (#1234)`.

- **Types:** `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`, `revert`.
- **Scope** is the area: `ar`, `web`, `infra`, `ci`, `deps`, `security`, `agents` and so on. Run `git log origin/main --oneline -30` to see the ones in use.
- **Summary:** lower case, no trailing period, and it says what changes for a user or operator, not which file moved. The PR description explains why.

```
# Good
fix(ar): ramp-up calculation rows survive the minimum-summary gate
feat(infra): let the API WAF's common rule set block in dev and staging

# Bad
update billing service
fix stuff from review
```

Commits on the branch still do one logical thing each, so a reviewer can read the PR commit by commit. They're squashed on merge, though: don't spend time rewriting branch history. A messy branch is fixed by a clear PR title and description.

### Keep concerns in separate PRs

Squash merging folds every branch commit into one, so splitting into commits doesn't keep concerns apart on main. Separate PRs do:

- A refactor and a feature are two PRs. Small renames inside a feature are fine.
- Formatting-only changes never share a PR with behaviour changes.
- Dependency bumps get their own PR, unless the change needs the bump.

### Size

```
~100 lines   easy to review and revert
~300 lines   fine for one logical change
~1000 lines  split it: land the groundwork (types, migrations, a flag) first
```

A large PR also hits tooling limits. CodeRabbit skips any review over 300 files.

## Before a commit (only when asked)

```bash
git branch --show-current && git status --short   # right branch, only your files
git diff --staged                                  # what's actually going in
```

- Check for secrets and `.env` files in the diff.
- The husky pre-commit hook runs `scripts/check-custom-errors.sh`, oxlint on staged files, `nx affected -t lint --fix` and `nx affected -t build`.
- Before the PR merges, run `pnpm verify:types` and the affected tests (`pnpm nx affected -t test --base=origin/main`; without `--base`, Nx compares against your local `main`).

## Opening a PR (only when asked)

```bash
gh pr create --base main --title "<type(scope): summary>" --body-file <body file>
```

- Don't pass `--reviewer`. The #pull-requests hook (`.github/workflows/pr-slack-notify.yml`) requests review from every user with write access except the author once the PR is ready to approve: not a draft, required checks green, CodeRabbit finished, no open review thread, no conflict. It posts the PR in the channel at the same moment. A reviewer asked at open approves before CI and CodeRabbit finish, and every commit after that needs a second approval.
- Add `--draft` for a draft. The hook waits until the PR is marked ready.
- To get one person's eyes on a PR before it is ready, ask them: `gh pr edit <n> --add-reviewer <login>`.

## Save points without committing

You can't commit without the user's OK, so make progress safe another way:

- Work in slices. Run each slice's check (a test, the build, a request) and report what passed.
- To back out a slice, `git restore <path>` the files only you touched. Save a patch first (`git diff -- <paths> > slice.patch`) if you might want it back.
- When a slice is done and verified, tell the user it's ready to commit and what the commit would contain.

## Worktrees for parallel work

One worktree per branch lets several agents work at once without switching branches:

```bash
git worktree add -b fix/ar-ramp-up-minimum-gate .claude/worktrees/ramp-up origin/main
cd .claude/worktrees/ramp-up
for f in .env apps/{web,core-api,worker,scheduler,admin-api,public-api,mcp-server}/.env; do [ -f "../../../$f" ] && cp "../../../$f" "$f"; done
pnpm install --frozen-lockfile --prefer-offline && (cd apps/web && pnpm install --frozen-lockfile --prefer-offline)
```

- `.claude/worktrees/` is gitignored. A new worktree has no `node_modules` and no `.env` files: the loop copies the `.env` files that exist in the main checkout, and `apps/web` gets its own install because it has its own lockfile. The installs take minutes, so run them in the background.
- Move the session into it (`EnterWorktree` with `path`). Built-in reviews such as `/code-review` and `/security-review` read git from the session's directory, so a session left in the main checkout reviews the wrong diff.
- `apps/web` still has to run on :4000, the only port Auth0 allows locally. Other services can take their own ports.
- After the branch merges: `git worktree remove .claude/worktrees/ramp-up`.

## Releases and versions

- **Production, staging, hotfix and rollback:** `shipping-and-launch`. Production is Promote: a production dispatch of Deploy that takes an RC, creates the annotated `release-vX.Y.Z` on its commit and deploys it, only when the user asks. Once production fully landed, Promote publishes the tag's GitHub Release, marked Latest, with notes since the highest lower version that has a Release. A failed Promote leaves a tag but no Release, so it is skipped, and a hotfix `release-v2.8.1` counts from `release-v2.8.0` even after `release-v2.12.0`. A rollback marks the earlier Release Latest again. If that step fails, its warning prints the command to run by hand (`gh release create`, or `gh release edit <tag> --latest` on a rollback); otherwise nobody creates a Release by hand.
- **Version bump:** find the latest with `git tag --list 'release-v*' --sort=-v:refname | head -1`. A regular release from main bumps MINOR and sets PATCH to 0 (`release-v2.7.37` → `release-v2.8.0`), the version Cut RC gives its RCs. A release from a hotfix branch will bump the PATCH of the release it fixes (`release-v2.8.0` → `release-v2.8.1`, BLU-344), so a hotfix and main's next release never claim the same number. Promote names the release from the RC, so nobody types a version. MAJOR only when the user decides.
- **Published packages** version on their own with semver. The MCP client publishes from `mcp-client-v*` tags (`.github/workflows/publish-mcp-client.yml`). A breaking change to anything consumers call is a MAJOR bump, whatever the diff size.
- **Product changelog:** user-facing release notes live in `apps/web/src/features/changelog/CHANGELOG.md`, which feeds the in-app changelog. It has its own `v0.N` product versions, not the release tags. Add an entry only when the user asks.

## Verification

For every PR:

- [ ] Branch is off `origin/main`, named `<type>/<description>`, and current with main
- [ ] Title is `type(scope): summary` and reads well as the squash commit
- [ ] One concern per PR. Unfinished user-facing parts are behind a flag
- [ ] No secrets, `.env` files or planning docs in the diff
- [ ] Pre-commit hook passed without `--no-verify`. `pnpm verify:types` and affected tests pass
- [ ] Nothing was committed, pushed or tagged without the user asking

For every release:

- [ ] The release is a Promote of an RC that passed staging, and the user asked for it
- [ ] The bump follows the convention: MINOR from main, PATCH from a hotfix branch, MAJOR only when the user chose it
- [ ] Published packages: the semver bump matches what consumers can observe
