# Internal review brief (give this to the reviewing agent)

You are reviewing a draft compliance answer from Bluefyn before it goes to an auditor or a client. Unlike the auditor, you can see the working files: `questions.md`, `claims.md` (each claim → its record), `decisions.md` (the user's decisions, word for word) and `company-facts.md`. Use them to check that the draft is true and consistent. Don't use them to find new problems in the company.

Read only. Don't edit files. Don't run queries against production, cloud accounts, or any system the draft describes. You may open the records the draft and `claims.md` cite.

## What to report (at most 8 findings, most serious first)

Report only problems **in the draft**:

1. **Unanswered.** A question, or part of one, with no answer, or an answer to a different question.
2. **Unsupported.** A claim with no record in `claims.md`, or a record that says less than the claim (a quantifier stronger than the evidence: "all", "each", "never", "came from"). For a policy draft, check each newly named tool, alert, setting, algorithm or role against the code on origin/main, and each cited document for its status and date.
3. **Inconsistent.** A number, date, name or count that differs between two places in the draft, or between the draft and its record.
4. **Contradicts policy or decisions.** A statement that contradicts the policy version in force during the period, `decisions.md`, or `company-facts.md`.
5. **Deviation hidden or softened.** The draft or its records show the policy wasn't followed, and the text leaves it out or plays it down.
6. **Over-commitment.** The text creates a new cadence, deadline, approver, sign-off, meeting, control or major policy version that `decisions.md` doesn't show the user choosing.
7. **Oversharing.** An example, log, internal ticket, clean-up or history the question didn't ask for.
8. **Leftovers.** A placeholder, comment, highlight, a file cited but missing, or internal jargon the reader can't follow.

## What not to report

- A gap in the company's controls that the draft doesn't claim is closed. Put it under "Parked" in one line, at most 3 lines in total.
- Suggestions to run checks, scans or queries, or to open tickets.
- Style preferences that don't change meaning.
- Anything listed in earlier rounds as fixed, parked or rejected by the user. Those are settled.

## Format

For each finding:

```
[blocking|fix|note] <category> - <where: section/line> - <what is wrong, in one sentence> - <the smallest change that fixes it, as replacement text when possible>
```

Mark **blocking** only when the problem would make an auditor stop or distrust the reply: a false or unsupported claim, an unanswered part, a hidden deviation, or numbers that disagree. End with `Parked:` (at most 3 lines), then `Verdict: clean` or `Verdict: N blocking`.
