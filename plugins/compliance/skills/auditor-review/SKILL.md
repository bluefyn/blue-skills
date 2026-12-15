---
name: auditor-review
description: "Reviews a finished compliance pack as an auditor or client. Use for a final read, red flags or readiness to send."
---

# Compliance auditor review

Check whether a recipient can rely on the answers and records provided. Do not expand the inquiry. Resolve script paths from this skill's directory and keep reviews outside the outgoing pack.

For a standalone review, use `<pack>-work/` for the request (`questions.md`), `settled.md`, `parked.md` and reviews. **Report only** unless asked to edit. Show the first findings and obtain any missing approval before applying fixes. In the answer workflow, use its existing work folder and revision scope.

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
2. Use a fresh read-only reviewer with `references/auditor-brief.md` and that input when permitted. Otherwise apply the brief directly to the outgoing material and label the result a self-review. Do not claim independence. No production queries or outside records.
3. Save its reply to `reviews/auditor-N.md`.
4. Run the pack check: `python3 -I ../answer/scripts/lint_pack.py <pack dir>` (add `--file answers.md` for a questionnaire). Each `fail` is a blocking finding; settle it in step 6 like a reviewer's. `../answer/references/acceptance-criteria.md` says which errors are critical.
5. Only when authorised to send this pack and findings to TypeSafe and `TYPESAFE_API_KEY` is available, run Jev. Otherwise disclose the skipped checks and verify claims against records directly.
   - `python3 -I scripts/jev_review.py reply <pack dir> --out reviews/jev-reply-N.md` (add `--file answers.md` for a questionnaire) asks, for every sentence and table row, whether it is a claim the cited records show, and whether it promises something. A claim "not in records" or a clear promise is a candidate finding. Read the record yourself before acting: Jev reads text records only, not PDFs, and can't see facts that are true but unrecorded. A confirmed one goes into step 6 like a reviewer finding (fix the text, or add a record that already exists). An unconfirmed one is dropped.
   - `python3 -I scripts/jev_review.py findings reviews/auditor-N.md --out reviews/jev-findings-N.md` marks each reviewer finding "park?" when resolving it needs a fact Bluefyn hasn't established or a new control, "your call" when Jev can't tell, and "fix" otherwise. A "park?" finding is parked unless you can fix it from what the records already show.
   - If a call fails (no key, no network), say so in the report and carry on without it. Never treat a failed call as a clean result.
6. In report-only mode, list findings and stop. For authorised revisions, settle each finding.
   - **blocking / fix: change the text, without growing it.** A fix replaces or cuts words; keep each item within the answer skill's length budget (about 250 words plus any table). Reword, cut, correct a number from its record, add a missing answer from what the work folder already proves, or add a plain disclosure of something already known. Follow `../answer/references/answer-rules.md` (from this skill's folder).
   - **The fix needs a fact you don't have:** ask the user, or write what wasn't checked. Don't run a new query unless the user says yes to that specific pull.
   - **The finding asks for a new control, an investigation or more evidence the question didn't ask for:** add it to `parked.md`, mark it settled as "parked", and leave the text alone.
   - **The finding is wrong** (the record does show it, or it misreads the question): mark it "rejected", with the reason, in `settled.md`.
   - **The finding is about time after the period, or asks for a disclosure the request doesn't need:** park it without asking the user. Answering auditors is the job; looking for new gaps isn't. ("we are again going into gap hunting instead of answering to the auditors")
   - Before you report a blocking finding, open the record it cites and confirm it. Ask the user only for a fact the sent records contradict, ask once, and use their answer.
7. If a fix changed a number, date or claim, regenerate the PDF and update `claims.md`.
8. From round 2 onward, fix only blockers and factual errors. Leave style suggestions in the report.

Stop once review and pack checks have no blockers, unsupported claims or new promises. Recheck changes to claims. Stop after five rounds even if blockers remain and list them as open.

## Report to the user

One line per round, then the pack's state:

```
Auditor review: round 1 - 3 blocking, 2 fix (fixed), Jev 2 confirmed (fixed); round 2 - 1 blocking (fixed); round 3 - clean.
Parked (not for this reply): <one line each>
Open: none | <finding, and why it needs the user>
```

Name what changed in the text in a few bullets: what a person checking the diff needs to know. Don't make a full changelog.
