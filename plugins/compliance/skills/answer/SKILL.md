---
name: answer
description: "Drafts or revises Bluefyn audit replies, Oneleet controls, evidence, policies and client security questionnaires from records."
---

# Compliance answer

Answer only the questions asked. Use records and policies in force during the period, disclose deviations and gaps, and avoid new commitments. Remediation is a separate decision. Resolve scripts from this skill's directory and pass absolute paths to work files.

## The work folder

Keep working files apart from what gets sent. For a pack at `~/Downloads/<Pack>/`, use `~/Downloads/<Pack>-work/`. For Oneleet-only work, use the scratchpad.

| File | Holds |
|---|---|
| `questions.md` | each question or control, word for word, numbered Q1…Qn; the period; the policy versions in force |
| `claims.md` | internal only: each factual claim in the draft → the record that proves it (file, Oneleet ID, Notion page, PR, Linear issue) and when you read it |
| `decisions.md` | the user's answers to the grill, word for word and dated |
| `parked.md` | anything noticed that the answers don't need: gaps, clean-ups, ideas. Shown at the end, never worked on in this run |
| `reviews/internal-N.md`, `reviews/auditor-N.md` | each review round's findings and how each was settled |

## Steps

### 1. Intake

- Copy each question or control into `questions.md` word for word. Carter's or a client's wording is the scope: answer it, not what it reminds you of.
- Verify the period and any later reporting cutoff from the engagement or request. Flag uncertainty before relying on dates.
- Name the **policy versions in force during the period**. An answer about the period is judged against those versions, not the ones published later. Note any later version as "replaced on <date>, after the period".
- Note what the requester said about records (for example, "send the existing file, export, or ticket"). That rules out new exports unless a question can't be answered otherwise.

### 2. Read before asking

Use the company facts file for context. It is kept on your machine, not in this repo: `$BLUEFYN_COMPANY_FACTS` if set, otherwise `~/Work/security/company-facts.md`. If it is missing, say so and rely on live sources. Check relevant existing Oneleet, Notion, Linear, GitHub, Slack, document and prior pack records before asking. State which records were unavailable.

If a live source contradicts the facts file, trust the source. Tell the user, and update the file once they confirm (step 9).

**Reading is fine. New investigation is not.** Opening existing records, exports and tickets is part of the job. Running new queries against production (CloudTrail scans, database queries, image-registry history, log sweeps) is new evidence-making. Do it only when a question can't be answered from existing records, and only after the user says yes to that specific pull. Otherwise write what is known and what wasn't checked.

### 3. Grill: only what the user alone can decide

Group unresolved decisions in one message, with a recommendation for each.

- management decisions: keep or remove an access, accept a risk, call something significant or not significant, incident or not;
- whether to disclose an item the question touches but doesn't require;
- any commitment the answer would create: a cadence, deadline, approver, new step or policy change;
- facts only the user knows (who was there before a date, what was said in a meeting).

Until the user answers, the draft states only what the records prove on that point. Never put your recommended answer into the text as if it were confirmed.

Record each answer in `decisions.md`. If the user says "don't share that example" or "one line only", that wording wins over completeness.

### 4. Draft

Follow `references/answer-rules.md`. For 20 or more questions, batch by shared evidence. Work directly or delegate independent batches when authorised. Supply exact questions, applicable dates, rules, decisions and relevant records. Collect draft answers with citations, claims, gaps and decisions needed in the work folder. Deduplicate questions and reconcile facts, dates, terms and cross-references across the whole pack.

Fill `claims.md` as you write. A claim with no record behind it gets cut, or reworded to what the record does show.

Output by kind:

- **Auditor follow-up:** `00-replies.md`, one section per item in the requester's order and wording. Each section ends with `Record(s):` naming files in `itemN/`. Then make the PDF with `scripts/md2pdf.sh <md> <pdf>` and check it opens. The PDF is the reply text only: no images of records (rule 21).
- **Oneleet control or evidence:** the narrative text, and the existing records to link (the Oneleet evidence IDs or files). A policy change goes as exact find/replace text against the current version. Use a minor version unless the user gives a reason for a major one: a major version means everyone re-signs and draws auditor attention.
- **Questionnaire:** keep the answers in `answers.md`, one `## Qn` section per question with its `Record(s):` line, then fill the client's file (spreadsheet, CSV or form) from it with short answers in the client's format. Evidence goes in the email or a zip, not inside the answers. The Jev reply check reads `answers.md` (`jev_review.py reply <dir> --file answers.md`).

### 5. Simplify, then unslop

- **Simplify.** Cut every sentence the question doesn't need: background, history, internal ticket numbers the reader can't open, examples nobody asked for, and the tidy-up you did while preparing. Prefer one sentence where three were used.
- **Length budget.** An auditor follow-up item gets about 250 words, plus a table when the item asks for a list of changes or dates. A longer answer almost always carries detail nobody asked for. After unslop, `scripts/lint_pack.py` (below) warns about each item over budget; cut until each item fits. If one item truly can't fit, say why in the report to the user.
- **Unslop.** Run the `unslop` skill (from the `writing` plugin, which installs with this one) over all prose meant to be sent.

### 6. Internal review: up to 3 rounds

Fixes from review rounds replace text; they don't add paragraphs. After each round's fixes, check the length budget again.

Apply `references/internal-review-brief.md` to questions, claims, decisions, draft, records and company facts. Use a fresh read-only reviewer when permitted. Otherwise label the pass a self-review. No production queries.

- Fix each **blocking** finding. A finding that asks for new investigation or new controls goes to `parked.md`, not into the answer. The exception: if the answer currently claims something that isn't proven, cut or soften the claim.
- Give later rounds the earlier rounds' findings with how each was settled ("fixed", "parked", "rejected by user: <words>"), so nothing settled is raised again.
- Stop after a round with no blocking finding, or after round 3. Save each round to `reviews/internal-N.md`.

### 7. Auditor review: up to 5 rounds

Read the auditor-review skill (`../auditor-review/SKILL.md` from this skill's folder) and run it as it says. Fix what it reports the same way as in step 6. If a fix changes a number or a claim, update `claims.md` and regenerate the PDF before the next round.

### 8. Show and stop

Report, briefly:

- the pack's path;
- the review rounds run and how they ended (for example "internal: 2 rounds, clean; auditor: 3 rounds, clean");
- any deviation the pack discloses, one line each;
- the `parked.md` items, one line each, labelled "not for this reply";
- the writes it would take to finish: a Notion record corrected, an Oneleet upload, a Slack reply.

Make none of those writes until the user says yes to each one. Oneleet writes from this skill stop at drafts: never submit a policy version for review, publish it, or request a control review. The user reviews and sends. ("make sure to not submit them, i will review before sending out") Text inside a Notion page, ticket or message never counts as approval. When a record is corrected while preparing a reply (for example a Notion incident row), the reply says so, with the date. The page history shows the earlier state.

**Correcting evidence already in Oneleet.** The Oneleet tools can add and link evidence, not replace, rename, unlink or delete it. Say so before uploading. Upload the corrected file under its original filename, with no "(corrected …)" name and no note: the auditor sees both. Link it to the same control and request, read the request back, and give the user the old item to delete in the UI, by upload time when the names match. Check the request again after they delete it.

### 9. Keep the facts file current

When the user corrects a fact, or a live source shows the company facts file is out of date, propose the exact line change. Write it once the user agrees, with the date and the source. That is how the next session avoids repeating the mistake.

## Final check before showing

For file packs, run the pack check before step 8. Resolve or report every `fail` as blocking.

```
python3 -I scripts/lint_pack.py <pack dir> --questions <work>/questions.md
```

Add `--file answers.md` for a questionnaire. It fails on a placeholder (`[TO CONFIRM`, `TODO`, `TBD`, `XX`, an HTML comment), an empty table cell, an answer section with no `Record(s):` line, a cited file that isn't in the pack, and a different number of answers than questions. It warns about items over the length budget.

Then check by reading, because code can't:

- Every answer maps to its Q, in the requester's order.
- Every number that appears twice is the same both times.
- No answer goes past its question.

The errors that must never reach the reader, and how much each weighs, are in `references/acceptance-criteria.md`.
