---
name: improve-review
description: Add, change or remove an entry in REVIEW.md, the guide every review step in this repo judges its findings against, from a real case - a bug review missed, a finding reviewers keep getting wrong - or audit the whole file. Manual only. Run it with /blue:improve-review and the case.
argument-hint: "<PR, review comment, commit or bug that review got wrong> | audit"
disable-model-invocation: true
---

# Improve REVIEW.md

`REVIEW.md` tells every reviewer here (verify-all, BLUE's spec review, `/blue:yolo`, humans, CodeRabbit) which breaks block a merge, what not to report and how to back a finding. Each review loads it, so every line costs context on every PR. Add an entry only when it changes what a review reports.

## 1. Get the case

The argument is the case: a PR or review comment, a commit, an incident, or a finding that was wrong. Read it, and the diff it came from (`gh pr diff <n>`, `git show <sha>`). With no argument, ask for one. `audit` skips to step 6.

Don't add an entry without a real case. A rule that only "might help" stays out.

## 2. Fix it at the source first

Find the highest place that can stop the mistake:

1. A lint, type, test or hook can catch it: that's `/blue:correct`'s job, not this file. Say so and stop, or offer to run `/blue:correct`.
2. AGENTS.md or a `.claude/rules/` file already has the rule and reviewers missed it: the entry points to that rule. It never copies the rule.
3. Only a judgment call a tool can't make, such as a wrong sign, a dropped tenant scope or a missing UI fact, gets a new rule in `REVIEW.md`.

## 3. Find its section

| The case | Section |
|---|---|
| a change that can do real harm (money, tenancy, the database, silent failure, the AI layer, a contract, what users had, a false claim) | **Important**: add it to the bullet for that harm. Add a new bold harm only when none fits, and ask first |
| a finding reviewers keep raising that the repo's rules make wrong | **Don't report**, with the rule that makes it wrong |
| a finding with no proof, or one reported per line instead of once | **Evidence** |
| how many nits, or how the review starts | **Nits** or **Summary** |

## 4. Write it

- Name the code shape a reviewer can spot in a diff (`Number(amount)`, a repository query without the client scope), then the harm, then the rule file that has the full rule.
- One sentence where one will do, and three at most. Match the bullets around it: same voice, no examples copied from one PR, no dates, no names.
- Before adding, search the tracked rules for the same rule: `git grep -n '<key words>' -- REVIEW.md AGENTS.md .claude/rules`. Extend the entry that's there instead of adding a near-duplicate. An entry must never contradict a mandatory rule, so no entry asks for explicit return types or migration tests.
- Check every path, rule number, command and name the entry mentions (`ls`, `grep`). A wrong pointer misleads every review that reads it.

## 5. Keep it short

The file stays under 60 lines. If the new entry pushes it over, first merge two entries or drop one whose mistake a tool now catches. Deleting a line that no longer changes what reviews report is as useful as adding one.

## 6. Audit (on `audit`, and the quick version on every run)

Go through every entry:

- Its pointers still exist: rule numbers in `AGENTS.md`, files under `.claude/rules/`, function and component names.
- Its mistake isn't caught by oxlint, ESLint, a type or a test yet. If it is, delete the entry.
- It doesn't overlap another entry or contradict AGENTS.md.

On every run, check the entries you touched. On `audit`, check all of them and list each change with its reason.

## 7. Prove it

When the case has a diff, give one fresh read-only subagent (Agent tool, `general-purpose`) the edited `REVIEW.md` and that diff, and ask for a review in the file's own format. An Important or Evidence entry works when the finding comes back. A "Don't report" entry works when the finding stops coming back. If it doesn't work, rewrite the entry once with what the subagent missed, then report the result either way.

## 8. Keep its readers in step

verify-all, blue-ship and `verify-all/references/security-review-brief.md` refer to the sections by name (Important, Don't report, Evidence). If you rename or merge a section, find every reference with `git grep -n 'REVIEW.md' -- .claude docs AGENTS.md` and update each one in the same change. `git grep` searches tracked files only, so it skips local settings and the worktrees under `.claude/worktrees/`.

## Finish

Run `unslop` on the lines you wrote. Show the diff of `REVIEW.md`. If a shared agent memory already recorded this case, name it in your reply as a promotion candidate: once the REVIEW.md line is on `main`, it gets retired as AGENTS.md (Shared agent memory, Promote) says. Commit only when the user asks (AGENTS.md rule 9); the commit or PR description carries the case, since the file itself doesn't.

**Reply:** the case, the section and the line you changed, why a tool can't catch it (step 2), the line count before and after, and what the proof run returned. When there was nothing to prove against (an `audit`, or a case with no diff), say that no proof run was needed and why.
