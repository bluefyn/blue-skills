---
name: auditor-review
description: Review a finished Bluefyn compliance pack (auditor follow-up reply, Oneleet control text and evidence, or client security questionnaire) the way the external auditor or client will read it, then fix and repeat for up to 5 rounds until a round comes back clean. Each round is a fresh agent that sees only what the reader will see. It checks answer quality only (unanswered parts, numbers that disagree, unsupported or overstated claims, contradictions with the policy in force, hidden deviations, oversharing, leftovers) and never starts new investigations or asks for new controls. Use it at the end of the answer skill, and whenever the user says "review as the auditor", "external review", "final read", "red flags?" or "is this ok to send" about a compliance reply or pack.
---

# Compliance auditor review

The last gate before a compliance pack goes out. A reviewer reads the pack with nothing but what the auditor or client will receive. It reports what would make that reader stop, doubt the reply or ask again. You fix those findings, then run another fresh reviewer, for up to 5 rounds.

## Why the reviewer is kept narrow

Earlier, each review round turned up new gaps in the company and started new forensics, tickets and record clean-ups. The reply never settled. The user's view: "you'll always find something, so I'm only worried about high red flags". The auditor judges the answers, so this review judges the answers too.

You know more than the auditor does. Use what you know to make the text true. Never use it to widen what the text covers.

## What the reviewer gets

Only what the reader will have:

- the request, word for word (Carter's message, the client questionnaire, or the control's requirement text);
- the outgoing text (`00-replies.md`, or the control narrative, or the questionnaire answers);
- the record folders that go with it;
- the policies in force during the period, as published. Use Oneleet `PolicyVersionList`/`PolicyVersionGet` read-only, or the exported files.

Also pass a `settled.md` listing earlier rounds' findings and how each was settled (fixed, parked, or rejected by the user with their words). Settled findings are not raised again.

Don't give it the work folder (`claims.md`, `decisions.md`, company facts) or this conversation. A reader who has only the pack finds what the real reader will find.

## Each round

1. Write `reviews/auditor-N-input.md`: the paths above and the round number.
2. Spawn one fresh agent (Agent tool, `general-purpose`, foreground) with `references/auditor-brief.md` and that input. It reads only: no edits, no tools against production or cloud accounts, no Notion, Slack, Linear or code outside the pack.
3. Save its reply to `reviews/auditor-N.md`.
4. Run the pack check: `python3 -I ../answer/scripts/lint_pack.py <pack dir>` (add `--file answers.md` for a questionnaire). Each `fail` is a blocking finding; settle it in step 6 like a reviewer's. `../answer/references/acceptance-criteria.md` says which errors are critical.
5. Run the Jev checks (TypeSafe Jev, every round; the user approved sending the pack to TypeSafe on 2026-12-09):
   - `python3 -I scripts/jev_review.py reply <pack dir> --out reviews/jev-reply-N.md` (add `--file answers.md` for a questionnaire) asks, for every sentence and table row, whether it is a claim the cited records show, and whether it promises something. A claim "not in records" or a clear promise is a candidate finding. Read the record yourself before acting: Jev reads text records only, not PDFs, and can't see facts that are true but unrecorded. A confirmed one goes into step 6 like a reviewer finding (fix the text, or add a record that already exists). An unconfirmed one is dropped.
   - `python3 -I scripts/jev_review.py findings reviews/auditor-N.md --out reviews/jev-findings-N.md` marks each reviewer finding "park?" when resolving it needs a fact Bluefyn hasn't established or a new control, "your call" when Jev can't tell, and "fix" otherwise. A "park?" finding is parked unless you can fix it from what the records already show.
   - If a call fails (no key, no network), say so in the report and carry on without it. Never treat a failed call as a clean result.
6. Settle each finding:
   - **blocking / fix: change the text, without growing it.** A fix replaces or cuts words; keep each item within the answer skill's length budget (about 250 words plus any table). Reword, cut, correct a number from its record, add a missing answer from what the work folder already proves, or add a plain disclosure of something already known. Follow `../answer/references/answer-rules.md` (from this skill's folder).
   - **The fix needs a fact you don't have:** ask the user with AskUserQuestion, or write what wasn't checked. Don't run a new query unless the user says yes to that specific pull.
   - **The finding asks for a new control, an investigation or more evidence the question didn't ask for:** add it to `parked.md`, mark it settled as "parked", and leave the text alone.
   - **The finding is wrong** (the record does show it, or it misreads the question): mark it "rejected", with the reason, in `settled.md`.
7. If a fix changed a number, date or claim, regenerate the PDF and update `claims.md`.
8. **From round 2 on, change only what's wrong.** Apply blocking findings, and fix findings that correct a fact (a number, date, name or claim the records contradict). List every other fix and note in the report as "not applied" and leave the text alone. A fresh reader always finds something to polish, so polish never ends a review; only "no blocking finding" does. ("we are going again down the rabbit whole with changes on every iteration")

**Stop** after a round whose verdict has no blocking finding, whose pack check has no `fail`, and whose Jev check of the reply has no confirmed unsupported claim or new promise. Apply that round's `fix` items if they change no claim, without another round. Otherwise stop after round 5. If round 5 still has blocking findings, report them to the user as open; don't start a sixth round.

## Report to the user

One line per round, then the pack's state:

```
Auditor review: round 1 - 3 blocking, 2 fix (fixed), Jev 2 confirmed (fixed); round 2 - 1 blocking (fixed); round 3 - clean.
Parked (not for this reply): <one line each>
Open: none | <finding, and why it needs the user>
```

Name what changed in the text in a few bullets: what a person checking the diff needs to know. Don't make a full changelog.

## Running it on its own

When the user asks for this review on a pack that the answer skill didn't build, there is no work folder. Create `<pack>-work/` with `questions.md` (the request, word for word), an empty `settled.md` and `parked.md`, and run the rounds as above. Before the first fix, show round 1's findings and ask which to fix. The pack is the user's, and they may disagree with a finding. After that, fix blocking findings as above.
