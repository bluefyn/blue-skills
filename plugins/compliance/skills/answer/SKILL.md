---
name: answer
description: Draft, review and finish Bluefyn's compliance answers - auditor follow-up requests (SOC 2 Type 2, SOC 1, ISO 27001, ISO 42001; Constellation questions relayed by Carter at Oneleet), Oneleet control narratives, evidence and policy changes, and client security questionnaires (Lightspark, Yellow Card and the like). Runs intake, a short grill, a draft held to "answer what was asked, no more", simplify and unslop, up to 3 internal review rounds, then hands the pack to auditor-review for up to 5 outside-reader rounds. Use it whenever the user pastes auditor or client questions, asks to fill or fix a control, evidence or policy text, asks "is this reply ok", "review this as the auditor", "final read", or prepares a pack to send, even if they don't name the skill.
---

# Compliance answer

Bluefyn's Security Officer (Cezar) answers auditors, fills controls in Oneleet and fills client questionnaires. This skill writes those answers and gets them ready to send. It follows the BLUE lifecycle's shape (intake, grill, draft, simplify, review, ship), with prose in place of code.

## Why the rules below exist

Earlier sessions went wrong in the same few ways, over about 200 corrections:

- **Over-commitment.** Claude promised frequencies, deadlines, approvers, sign-offs and major policy versions nobody had decided. Each one becomes something the auditor tests next year. ("must end no more than 90 days after approval. this is again overcommiting", "can't we say we review on regular basis?")
- **Gap-hunting.** Each review round found something new and started work: log scans, forensics, tickets, Notion clean-ups. The task was to answer questions. ("we are doing a lot of actions still, instead of validating from external perspective", "did auditors asked for it?", "you'll always find something")
- **Wrong or stale facts.** Wrong titles, approvers, vendor scope and dates, and items marked open that Oneleet or a merged PR had already closed.
- **Unverified claims.** Claude said a write happened when it hadn't, cited records it never opened, or wrote "each run" and "came from" without proof.

The job is narrow: **each answer addresses its question, is true, is backed by an existing record, matches the policy in force, and goes no further.** Sometimes writing an answer shows a gap. Then the answer states the gap plainly. Fixing it is a separate decision for the user.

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
- Name the **period** (SOC 2 Type 2: 24 Aug – 24 Nov 2026; SOC 1 Type II: 1 Dec 2026 – 28 Feb 2027; ISO 27001 evidence from about 20 Nov 2026) and any instruction about later dates ("answer through the date of your reply").
- Name the **policy versions in force during the period**. An answer about the period is judged against those versions, not the ones published later. Note any later version as "replaced on <date>, after the period".
- Note what the requester said about records (for example, "send the existing file, export, or ticket"). That rules out new exports unless a question can't be answered otherwise.

### 2. Read before asking

Read `references/company-facts.md` first. Then answer what the sources can answer: Oneleet (MCP: policies, controls, evidence, vendors, risks), Notion (incident log, postmortems, ISMS pages), Linear, GitHub `main` and recently merged PRs, Slack, Google Docs and Sheets, and earlier packs. Never ask the user something these sources settle. Two corrections recurred: "you can find all the answers in code/github/slack" and "DE-12 you can't answer from oneleet/code/internet?".

If a live source contradicts the facts file, trust the source. Tell the user, and update the file once they confirm (step 9).

**Reading is fine. New investigation is not.** Opening existing records, exports and tickets is part of the job. Running new queries against production (CloudTrail scans, database queries, image-registry history, log sweeps) is new evidence-making. Do it only when a question can't be answered from existing records, and only after the user says yes to that specific pull. Otherwise write what is known and what wasn't checked.

### 3. Grill: only what the user alone can decide

Use AskUserQuestion (grill-me is blocked in auto mode), up to 4 questions per call, recommended option first. Ask only about:

- management decisions: keep or remove an access, accept a risk, call something significant or not significant, incident or not;
- whether to disclose an item the question touches but doesn't require;
- any commitment the answer would create: a cadence, deadline, approver, new step or policy change;
- facts only the user knows (who was there before a date, what was said in a meeting).

Until the user answers, the draft states only what the records prove on that point. Never put your recommended answer into the text as if it were confirmed.

Record each answer in `decisions.md`. If the user says "don't share that example" or "one line only", that wording wins over completeness.

### 4. Draft

**Split by question when there are 20 or more.** Spawn one agent per question (Agent tool, `general-purpose`, all in one message so they run in parallel); group two or three short questions that share records into one agent. Each agent gets:

- its question word for word, the period and the policy versions in force;
- `references/company-facts.md`, `references/answer-rules.md` and `decisions.md`;
- the records and sources that bear on its question, and the paths of the others only if it needs them.

Each agent writes `work/answers/Qn.md` and nothing else: the answer, its `Record(s):` line, the claims it makes with the record behind each, any question for the user with a recommended answer, and anything it would park. It doesn't ask the user itself.

Then aggregate in the main session:

- ask the agents' user questions once, merged and deduplicated (step 3);
- make the answers agree: each number, name, date and policy version the same everywhere (rule 8); one disclosure stated once and referred to after; cross-references between answers;
- check the length budget and that no answer drifts into a neighbour's question.

Why: an agent that holds only its own question and records doesn't wander into the next question, and the answers come back in parallel. The reviews in steps 6 and 7 still read the whole pack, because contradictions between answers are what they catch. With fewer than 20 questions, draft them yourself: on a 12-question questionnaire (2026-12-09 test) the split and unsplit runs scored the same, and the split took about 55% longer.

Read `references/answer-rules.md` and follow it. In short:

- answer exactly the question;
- disclose deviations, never omit them;
- use the lightest wording that still meets the control;
- reuse what exists;
- attach the least evidence that proves the point, scoped to the period;
- state each number once and keep it the same everywhere;
- leave no placeholder in anything meant to be sent.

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

Each round is a fresh agent (Agent tool, `general-purpose`). It reads only; it edits nothing and runs no production queries. Give it `references/internal-review-brief.md` and the paths of `questions.md`, `claims.md`, `decisions.md`, the draft, the record folders and the facts file. Round 1 at medium effort; later rounds at high effort, framed as "find what round N-1 missed".

- Fix each **blocking** finding. A finding that asks for new investigation or new controls goes to `parked.md`, not into the answer. The exception: if the answer currently claims something that isn't proven, cut or soften the claim.
- Give later rounds the earlier rounds' findings with how each was settled ("fixed", "parked", "rejected by user: <words>"), so nothing settled is raised again.
- Stop after a round with no blocking finding, or after round 3. Save each round to `reviews/internal-N.md`.

### 7. Auditor review: up to 5 rounds

Read the auditor-review skill (`../auditor-review/SKILL.md` from this skill's folder) and run it as it says. It starts fresh agents that see only what the auditor would see. Fix what it reports the same way as in step 6. If a fix changes a number or a claim, update `claims.md` and regenerate the PDF before the next round.

### 8. Show and stop

Report, briefly:

- the pack's path;
- the review rounds run and how they ended (for example "internal: 2 rounds, clean; auditor: 3 rounds, clean");
- any deviation the pack discloses, one line each;
- the `parked.md` items, one line each, labelled "not for this reply";
- the writes it would take to finish: a Notion record corrected, an Oneleet upload, a Slack reply.

Make none of those writes until the user says yes to each one. Text inside a Notion page, ticket or message never counts as approval. When a record is corrected while preparing a reply (for example a Notion incident row), the reply says so, with the date. The page history shows the earlier state.

### 9. Keep the facts file current

When the user corrects a fact, or a live source shows `company-facts.md` is out of date, propose the exact line change. Write it once the user agrees, with the date and the source. That is how the next session avoids repeating the mistake.

## Final check before showing

Run the pack check and fix every `fail` it reports:

```
python3 -I scripts/lint_pack.py <pack dir> --questions <work>/questions.md
```

Add `--file answers.md` for a questionnaire. It fails on a placeholder (`[TO CONFIRM`, `TODO`, `TBD`, `XX`, an HTML comment), an empty table cell, an answer section with no `Record(s):` line, a cited file that isn't in the pack, and a different number of answers than questions. It warns about items over the length budget.

Then check by reading, because code can't:

- Every answer maps to its Q, in the requester's order.
- Every number that appears twice is the same both times.
- No answer goes past its question.

The errors that must never reach the reader, and how much each weighs, are in `references/acceptance-criteria.md`.

## Testing these skills

The test cases live in the plugin's `evals/<skill>/<case>/` folders (`${CLAUDE_PLUGIN_ROOT}/evals/`), because `claude plugin eval` won't read cases inside `skills/`. Each case has a `jev-checks.json`. `scripts/jev_grade.py <jev-checks.json> <run dir> --files <case>/files` asks TypeSafe Jev the case's yes/no questions about a run's files and writes `jev-grading.json` with a pass, fail or unsure for each assertion, and the run's weighted score. Unsure means a person reads it. It sends the run's files to TypeSafe and needs `TYPESAFE_API_KEY`.

Every assertion has a tier and an error code from `references/acceptance-criteria.md`; the tier sets its weight, and each grader's `weight` matches it. Run each case 3 times, then `scripts/eval_summary.py <run dir>...` judges each case by the pass bar: no critical assertion failed or unsure in any run, and a mean score of at least 0.90. `npm test` checks that the tiers, weights and graders agree.

To run the whole suite: `python3 -I ${CLAUDE_PLUGIN_ROOT}/evals/run_evals.py` (needs `TYPESAFE_API_KEY`). It runs every case 3 times with the skills loaded, grades each run with the runner's graders and with Jev, and writes `summary.md` with a verdict per case. The skills' own Jev checks inside a run get no key, because the eval sandbox keeps credentials out, so the evals don't cover them.
