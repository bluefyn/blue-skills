---
name: git-workflow-and-versioning
description: "Handles Bluefyn branches, worktrees, conflicts, commit splits, squash PR titles and version bumps."
---

# Git Workflow and Versioning

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/git-workflow-and-versioning`). Edit it here, in blue-skills.

## Hard rules in this repo

- **Never `git commit`, `git push` or push a tag unless the user asks** (AGENTS.md rule 9). Release tags are never pushed by hand: Cut RC creates `rc-v*` and Promote creates `release-v*`.
- **Several sessions can share one working tree.** Before a commit, check the branch and the staged set in the same command, and stage only files you changed. Never run `git reset --hard`, `git checkout -- .`, `git clean` or a whole-tree `git stash`; they destroy other sessions' work.
- **No force-push** to `main` or to a branch someone else pushed to. On your own branch, `--force-with-lease` only when the user asks.
- **Never skip hooks** (`--no-verify`). Fix what the pre-commit hook reports.
- **Don't commit planning docs** (`*-plan.md`, scratch notes) unless asked (rule 10).
- **Don't request reviewers when you open a PR.** The #pull-requests hook requests all engineers once the PR is ready to approve ("Opening a PR" below).

## Stay close to main

Use short-lived branches from `origin/main` or the named stacked base. Split independent changes and keep unfinished features behind a `FeatureKey` with `defaultEnabled: false`. Before review fetch the target, fast-forward if possible and merge divergent history only when authorized. Rebase only unshared work. Leave approved PRs alone unless a conflict or required update blocks merge. A new push requires fresh approval.

## Branches

- Name: `<type>/<short-kebab-description>`, with the same types as commits: `feat/`, `fix/`, `chore/`, `perf/`, `refactor/`, `docs/`, `test/`. Example: `fix/ar-ramp-up-minimum-gate`. Agent tools create `claude/…` and `cursor/…`, and on-call fixes use `oncall/…`.
- One change per branch. Remove a merged branch only when cleanup is requested.

## Commits and PR titles

PRs are squash-merged, so **the PR title becomes the commit on main**: `type(scope): summary (#1234)`.

- **Types:** `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`, `revert`.
- **Scope** is the area: `ar`, `web`, `infra`, `ci`, `deps`, `security`, `agents` and so on. Run `git log origin/main --oneline -30` to see the ones in use.
- **Summary:** lower case, no trailing period, and it says what changes for a user or operator, not which file moved. The PR description explains why.

Keep one concern per PR. A squash merge folds all branch commits together. Separate unrelated refactors, formatting and dependency changes. Aim for small reviewable slices and split large work by independently verifiable behavior.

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

## Worktrees for parallel work

One worktree per branch lets several agents work at once without switching branches:

```bash
git worktree add -b fix/ar-ramp-up-minimum-gate .claude/worktrees/ramp-up origin/main
cd .claude/worktrees/ramp-up
pnpm install --frozen-lockfile --prefer-offline && (cd apps/web && pnpm install --frozen-lockfile --prefer-offline)
```

- `.claude/worktrees/` is gitignored. A new worktree has no `node_modules` and no `.env` files: use the approved local environment setup only for services needed. `apps/web` has its own lockfile.
- Move the session into it (`EnterWorktree` or set the working directory for all commands). Built-in reviews such as `/code-review` and `/security-review` read git from the session's directory, so a session left in the main checkout reviews the wrong diff.
- `apps/web` still has to run on :4000, the only port Auth0 allows locally. Other services can take their own ports.
- For requested cleanup after merge, verify the worktree is clean before `git worktree remove .claude/worktrees/ramp-up`.

## Releases and versions

- Follow `shipping-and-launch` for staging, production, hotfix and rollback. Promote the appropriate RC from main. A release tag alone does not prove deployment.
- **Version bump:** find the latest with `git tag --list 'release-v*' --sort=-v:refname | head -1`. A regular release from main bumps MINOR and sets PATCH to 0 (`release-v2.7.37` → `release-v2.8.0`), the version Cut RC gives its RCs. A release from a hotfix branch bumps the PATCH of the release it fixes (`release-v2.8.0` → `release-v2.8.1`, its RCs `rc-v2.8.1-N`, its branch `hotfix/v2.8.1`), so a hotfix and main's next release never claim the same number. Promote names the release from the RC, so nobody types a version. MAJOR only when the user decides.
- **Published packages** version on their own with semver. The MCP client publishes from `mcp-client-v*` tags (`.github/workflows/npm-publish-mcp-client.yml`). A breaking change to anything consumers call is a MAJOR bump, whatever the diff size.
- **Product changelog:** Cut RC drafts the in-app Changelog entry for each release and Promote ships it (`docs/runbooks/changelog.md`). Entries live on the `changelog` branch as `entries/vX.Y.Z.json`, named by release version. `apps/web/src/features/changelog/CHANGELOG.md` holds the entries up to December 2026 (hand-written, then the monthly backfill). Don't add to it: new entries go on the branch.
