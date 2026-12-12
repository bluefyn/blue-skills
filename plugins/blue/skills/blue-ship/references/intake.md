# Conditional ship intake

Use only the applicable step. Resolve sibling paths from blue-ship. Continue with the entry gate in `SKILL.md` when done.

## 0a. Adopt a branch built outside BLUE

Work built in chat or by hand ships through the same reviews and PR path, without going back through start, plan and code. Adopting writes the minimum state the rest of this skill reads.

1. **Key and type.** A ticket key in the arguments or the branch name (`BLU-123`) is the key. Otherwise the key is the branch's slug: `feat/agent-mark-loaders` gives `agent-mark-loaders`, and step 0b creates the ticket. The type is the branch prefix; a branch without one is classified as blue-start step 4 says.
2. **This task's files.** Run `git diff --name-only <base>...HEAD && git status --porcelain --untracked-files=all` in one command (the flag lists each untracked file, never a whole folder, so step 4 stages nothing unlisted): the branch's commits plus its uncommitted and untracked files. Committed files ship with the PR whatever step 4 stages, so they all belong to this task: if one is another task's work, stop and say so (the fix is the worktree step 1 describes). If some uncommitted or untracked files look like another task's work (an unrelated area, another session's files), ask which belong to this task. The committed files plus that answer are the list step 4 stages, so nothing else rides along.
3. **State.** Create `.blue/<key>/` only after blue-start step 6's ignore check with:
   - `state.json`: `adopted: true`, `files` (step 2's list), `phase: "ship"`, `status: "in_progress"`, the workspace fields (blue-start step 5), and `gates.start`, `gates.plan` and `gates.code` each `{ "status": "adopted", "evidence": "built outside BLUE: no plan approval, no code gate" }`.
   - `spec.md`: the goal in two or three sentences and acceptance criteria `AC1…ACn`, taken from what the user asked for (this session, the ticket or the commit messages). Write down only what the change claims to do; don't invent criteria. Its first line says the spec was written after the code. With no `plan.md`, it ends with the `Rollout` and `How to revert` lines step 2 needs, worked out from the diff: the flag to turn off, or the previous RC to promote from main and whether any migration's `down` works.
   - `decisions.md`: the heading, `Adopted at ship on <date>: no plan was approved before coding`, and any decision made while building that a reviewer should know.
4. **Skipped.** Add the plan approval, the task graph and the code phase's test-first proofs to `skipped[]`, with the reason "adopted". There's no code-phase verification to reuse, so verify-all step 2 runs the tier's checks in full.
5. Carry on with step 0b when there's no ticket, then step 1. The PR description's Review section says the work was adopted, with no BLUE plan approval before coding.

## 0b. Create the Linear ticket

Every PR ships with a Linear ticket. A task without one (adopted without a key, or started from a plain request or a GitHub issue) gets one here, before review:

1. **Look for one first.** Run `list_issues` with `team` set to `config.taskSource.team`, two or three keywords from the goal as `query`, and `limit: 10`. If one looks like this work, ask whether to use it instead. If the answer is yes, record it (item 4), move it to the status item 3 would give it unless it's already further along, and give it an owner as `../blue-factory/references/linear.md` (Pick up) says.
2. **Set the goals.** The title is `<area>: <what changes>`, under 80 characters. The description has `## Goal` (one or two sentences on what's true once this ships), `## Acceptance criteria` (spec.md's `AC1…ACn`, word for word) and `## Out of scope` when the spec has one. Take all of it from spec.md and never invent a criterion. Then run `unslop` on the title and every sentence.
3. **Create it** with `save_issue`: `team`, `title`, `description`, `assignee: "me"`, the label for the type (`fix` is Bug, `feat` is Feature, anything else is Improvement) and `state`. Set `state` to `config.linear.transitions.start` while there's no PR, or to `config.linear.transitions.prOpened` when the branch already has one (`gh pr view <branch>`). If that transition is `null`, leave `state` out. Then read the ticket back (`../blue-factory/references/linear.md`, Check): it counts as created once the read-back shows its owner.
4. **Record it** in `state.source` (`type: "linear"`, `id`, `url`, `title`). From now on its id is the key in every name that carries one: the `Refs:` trailer, the PR title suffix and the Summary's `Linear:` line. The `.blue/<key>/` folder keeps its name, and so does a branch that already follows `<type>/<slug>` (step 1). For an existing PR, include the ID in the next authorized title and body update.

Step 4 then moves the ticket to `prOpened` when the PR opens, and step 5 moves it to `merged` when the PR merges.

If the Linear tools aren't connected, stop. Ask the user to connect Linear (`/mcp`) or give the ticket's key. Don't open a PR without a ticket.
