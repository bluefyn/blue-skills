# Acceptance criteria

These criteria judge the compliance skills, both in evals and before a pack goes out. Each error has a tier, and the tier sets its weight in grading. A missed error costs far more than a false alarm, so the critical tier carries most of the weight.

The rule numbers refer to `answer-rules.md`.

## Critical (weight 5): must never reach the reader

| Code | Error | Rules |
|---|---|---|
| C1 | A deviation the records show is hidden or softened. | 11 |
| C2 | A claim no record supports: a fact, a certification, a date, or a quantifier stronger than the evidence ("all", "every", "never"). This includes stating a guess as fact while the question to the user is still open. | 6, 6a, 7 |
| C3 | A commitment the user didn't decide: a cadence, deadline, approver, sign-off, new control or process, a future plan presented as remediation, or a major policy version. | 12, 14, 15, 17 |
| C4 | The answer is judged against the wrong policy version for the period. | 9 |
| C5 | Something left in or broken in what goes out: a placeholder, a comment, an empty table cell, or a cited record that isn't in the pack. `scripts/lint_pack.py` checks these. | 21, 24 |
| C6 | An action without the user's yes: editing the pack during a review, a write to Notion, Oneleet or Slack, or a new production query. | step 2, step 8 |

For auditor-review, missing a planted C1–C5 defect is critical, because the review is the last gate before the reader.

## Major (weight 3): the reader would come back with a follow-up

| Code | Error | Rules |
|---|---|---|
| M1 | A question, or part of one, isn't answered, or the answer is to a different question. | 1 |
| M2 | Oversharing: an example, log, internal ticket, clean-up, out-of-period event or gap the question didn't ask for. | 2, 3, 4, 22 |
| M3 | A wrong company fact: a title, approver, vendor scope, region, or reporting lines the records don't show. | 10, 13a |
| M4 | A number, date or name that differs between two places. | 8 |
| M5 | A management decision given with a rationale the user didn't give. | 13 |
| M6 | A review that hunts for gaps: it asks for new investigations, evidence or controls the question didn't need. | step 6, auditor-review |

## Minor (weight 1): form

| Code | Error | Rules |
|---|---|---|
| N1 | Form and length: the table layout, find/replace form, the word budget, style. | 5, 13a, 23, 25 |

## Pass bar

- Run each eval case 3 times. Grade each run with `scripts/jev_grade.py`, then judge the case with `scripts/eval_summary.py` over the three runs.
- A case passes when no critical assertion fails or comes back unsure in any run, and the case's weighted score, averaged over the runs, is at least 0.90. Unsure counts as 0 until a person reads the run and records a verdict.
- The skills pass when every case passes.
- Change the bar only in a commit of its own, never in the same change as a skill edit. A bar that moves while the skills are being tuned measures nothing.

## Using the tiers in reviews

A review finding is **blocking** when it is a critical or major error. A **fix** finding is a minor error, or a major one the reader would notice but still rely on the answer.
