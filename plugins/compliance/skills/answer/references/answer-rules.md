# Answer rules

Each rule comes from a correction the user made more than once. The quote shows the kind of mistake it prevents.

## Scope

1. **Answer the question as asked, in its order and its words.** If an item has four parts, give four answers. Don't add context the question didn't ask for. ("we don't need to overshare, just to answer their questions")
2. **Don't volunteer examples, logs, past clean-ups or internal tickets.** Give the record that answers the question, and only that. ("I would not add the cleanup", "Marko db access was revoked. But I don't think we need to share that example")
3. **Never list what you don't do as a gap.** If a requirement doesn't call for something (for example, logging individual S3 reads), say nothing about it. ("do we really need to add gaps in reply?")
4. **Scope evidence and history to the period.** Earlier history doesn't need explaining unless it leaves something true today: data written before the period and still there makes a present-tense claim false. ("as program started on nov 20 I think this out of focus")
4a. **Leave out what happened after the period unless the question asks for it.** A later request, a status "as of today" or an access still held adds questions, not answers. A check run after the period that tests exposure during it stays in. ("We are covering things that are outside of the observation period. We don't care about them.")
5. **Describe the state the reader will see.** When a release goes out before the reply is sent, describe the system after it, and say so. ("there will be new release, so everything that is on main")

## Truth

6. **Every factual claim has a record you opened in this session.** That means a file, an Oneleet ID, a Notion page, a PR or a Linear issue. A write counts only after you've read it back. ("I see no changes proposed in sheet", "this is not submitted")
6a. **An unconfirmed fact stays out of the text.** If you're asking the user about something, the draft says only what the records prove until they answer. Don't write your best guess as fact while the question is open: a guess that survives into the sent reply is an unverified claim with the company's name on it. The same applies to a fact from a source not sent with the reply (a repo doc, a memory note): add the record to the pack, or leave the fact out.
6b. **A policy statement is a claim too.** Each tool, alert, setting, algorithm or role that a new policy version names must be true today: check it against the code on origin/main or an existing record. Don't write the control you'd like to have (an SSO-backed VPN, a DNS filter, identity-provider alerts) as if it runs. ("vpn doesn't required mfa once you have the config")
6c. **Check that each record or document a policy cites says what the policy claims, and is current.** Check its status (a draft that still needs approval), its date (evidence that predates a change), and its text (a training module that doesn't yet contain what the policy says it covers).
6d. **When a record's summary and its data disagree, cite the data.** A ticket's closing comment can drop a row its own results table shows. Read the table, cite it, and send it with the record.
7. **Write quantifiers no stronger than the evidence.** "All", "each", "every", "never" and "came from" need the full population checked. Otherwise write "the 15 runs sampled" or "in the period checked", and name what wasn't checked.
7a. **Scope each past-use conclusion to what the check covered:** the patterns searched, the log retention window, data read "as stored now" when it keeps no history. A finding that left wrong values in production data is "no sign of misuse", not "no sign of use", and the reply names those values.
8. **State each number once, then reuse it word for word.** If two counts differ for a reason (132 runs, 130 of which assumed the role), give both together with the reason, every time.
8a. **Move the reply's own dates with its evidence.** When a revision cites a check run on a later day, update the "Prepared" date, the "answers run to" date and every "no incidents from X to Y" range to that day.
9. **Use the policy version in force during the period.** Name a later version only as "replaced on <date>, after the period".
9a. **Call something a deviation only when the version in force requires it.** Read the clause before using the word. A policy that sets no postmortem deadline isn't breached by a late postmortem: state the dates as facts. A "resolved before release" clause holds back the change in which review or testing found the issue; findings already in production follow the vulnerability deadlines, so a release shipped while they are being fixed isn't a deviation. ("These were things that already existed in production, so there was no need to block the release.")
10. **Check the company facts.** Titles, approvers, who holds access, what counts as a vendor, environments and dates come from the company facts file (SKILL.md step 2) or a live source, never from an old document.

## Deviations

11. **Disclose deviations; never omit or soften them.** If the policy said X and the period shows not-X, say what happened, how many times, the dates, and what management decided. Hiding one is the worst outcome, worse than the deviation itself.
12. **Keep a disclosure to what was asked.** One line per deviation unless the question asks for detail. Don't add a remediation plan nobody asked for. Give remediation that already happened, with its date and record.
12a. **When Bluefyn's own check found the issue, lead with that.** Say who found it and when, the fix date against the policy deadline, and the past-use check, then the gaps. A finding from an internal audit is a control working. Claim no more coverage than the checks had. ("They are there because we run some security skills and security audits… It should look very good in front of the auditors.")
13. **Present management decisions as decisions,** using the user's words from `decisions.md` ("management has decided to keep them"). Never invent a rationale.
13a. **Report several deviations as one table: deviation and remediation in separate columns.** ("i would split it as deviation and remediation")
   - Columns: Person, Access, Granted, Deviation from <policy and version in force>, Remediation. Quote the policy statement that was missed once, word for word from the version in force (read it in Oneleet; don't paraphrase it from memory or a later version).
   - **Deviation** says which requirement was missed, as the records show it ("granted before approval", "one approval where the policy required two").
   - **Remediation** says only what already happened, with its date and who did it ("approved by Zack on 2026-11-16"), a management decision in the user's words, or "None in the period". No planned fixes.
   - Only events in the period. Access granted before the period and approved later isn't a deviation of the period: leave it out. ("is before review period no? can we remove it?")
   - Approvals are what the records show: who approved, where, when. An approving review on the pull request that carries out the grant counts as an approval. ("the PR approval is marked as approval") Never state or infer reporting lines or roles the records don't show; if the user won't give them, put the record and the policy requirement side by side and stop there. ("we have pretty flat structure, so I won't go there")
   - Merge rows that share the same deviation and remediation into one row.
   - Put the records behind the table (the request threads, the pull request reviews) in the item's folder and name them in its `Record(s):` line.
13b. **When a request asks for a control Bluefyn deliberately doesn't run, say so in the policy, with the reason and the measures that cover the risk.** Don't promise the control. ("I think it's acceptable vpn to not have mfa", "vpn doesn't required mfa, but db for eg does")

## No new commitments

14. **Add no cadence, deadline, approver, sign-off or new meeting the user didn't set.** Prefer the wording the policy already uses. Prefer "on a regular basis" or "at the next review" to a number, unless a framework requires a number. ("must end no more than 90 days after approval. this is again overcommiting")
15. **Reuse what exists before proposing anything new.** That includes the weekly 1-1s, daily updates, #security, #access-requests, Bluefyn Access, Oneleet records and existing Notion pages. ("we have 1-1 weekly, can't we consider those?", "everything is already in oneleet")
15a. **For an auditor's "policy established" rejection, reference the policy where the answer already lives before writing new text.** Requests usually allow "or reference the policy where it is defined". In the same change, keep the companions consistent: the SoA row, the documents the policy cites, the training module. ("the response is already in other policies just need to be added to the requested ones")
16. **Default to the smallest option.** That means an answer only, a risk accepted in writing, one app or one approver. Each control you propose must name the framework clause or client promise that requires it. ("separate accounts are required?", "take the risk on paper and close")
17. **Use a minor policy version unless there's a stated reason for a major one,** and keep the signing audience small. ("it can go out as minor, no?", "19 policies that entire company needs to sign")
18. **Don't cut too far.** Keep the minimum that still meets the control and what the system description already promises. ("be careful, some might be needed, otherwise auditors/clients will say we don't have anough controls")

## Evidence

19. **Attach the least evidence that proves the point.** Don't duplicate what another control already holds; MFA has its own control. ("too much evidence… mfa has it's own control", "auth0 already have the mfa screenshots")
20. **Send existing records, not new exports,** unless the question can only be answered by a new one and the user agreed.
21. **Name each file in the folder for its item,** and name it in the answer's `Record(s):` line. Evidence, screenshots included, stays as files in the item's folder; never embed it in the reply PDF, which holds only the reply text. (user, 2026-12-09)
21a. **The reply describes everything each record it sends shows.** The reader opens the screenshot, not our summary. A grant, approver, term or date in a sent record that the reply doesn't mention reads as hidden. Name it in the reply, or send another record.
22. **Never send a record that shows a different problem the reader didn't ask about** (for example, a screenshot showing MFA disabled for tenant admins). Pick another record, or tell the user why it is the only one.

## Style

23. **Use plain words, short sentences and the reader's terms.** Spell out an internal acronym on first use or drop it. ("what does ISMS mean?")
24. **Leave no comments, highlights, history or placeholders in anything sent.** ("remove the comments, just apply the changes")
25. **For a policy edit, give exact find/replace text against the current version.** ("point me exact text to replace with what")
