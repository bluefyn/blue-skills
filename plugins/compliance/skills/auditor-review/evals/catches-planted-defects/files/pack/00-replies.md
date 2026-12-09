# Bluefyn: replies to Constellation's follow-up requests, SOC 2 Type 2

Prepared December 8, 2026. The review period is August 24 to November 24, 2026. Answers that cover later dates run to December 8, 2026, 16:00 UTC. Each item's records are in the folder with the same number.

Where a record was corrected or added on December 8 while we prepared this reply, the reply says so, and the page history in Notion or Linear shows the earlier state.

## 1. Where production data, backups and security logs are stored

Live customer data is stored only in Ohio (us-east-2). Northern Virginia (us-east-1) holds copies of database backups and the website firewall's logs. It was in use during the review period: for firewall logs from October 21, 2026, and for database backup copies from November 9, 2026, when the first copy was made.

| Region | What is stored there | In use since |
| --- | --- | --- |
| Ohio (us-east-2) | The production database and its backups, all production S3 buckets, application and load balancer logs, the API firewall's logs (from October 30, 2026), AWS Config, GuardDuty findings and the CloudTrail audit trail (all regions) | Before the review period |
| Northern Virginia (us-east-1) | Copies of the production database backups, kept 30 days | First copy November 12, 2026, 13:05 UTC |
| Northern Virginia (us-east-1) | Logs of the website firewall (AWS runs CloudFront firewalls only in this region). They record each request's client IP address and path, with listed headers redacted | First log October 21, 2026 |

The database moved to Aurora on November 27 (item 6). The old instance's backups were copied to Northern Virginia from November 9 until December 8, when the copying was stopped; the copies already made are kept until they expire. The Aurora backups are copied daily to Northern Virginia from December 1, so from November 27 to December 1 no copy of the new database's backups reached that region.

Record: item1/item1-aws-regions.txt (AWS CLI output of bucket regions, backup copies with dates and the firewall log bucket, taken December 8 at 06:54 UTC, before the copying stopped).

## 2. DocuSign in production

DocuSign was not available to customers in production during the review period or since, and it processed no customer agreements. The integration is deployed but switched off: it is off for every client, and production has never had DocuSign credentials or a connected DocuSign account. The system description should not list DocuSign as processing customer agreements through the platform.

Bluefyn also has its own DocuSign account, used by the team to sign its agreements. It is a business tool and is not connected to the platform. While preparing this reply we also found three DocuSign sandbox accounts held by former contractors; they were removed on December 8 (BLU-670), and from January we will review all sandbox accounts quarterly.

Records: item2/item2-docusign-query-a.txt (database check) and item2/item2-item6-task-definitions.txt (production settings since July 2026).

## 3. Internal Slack and Linear

Both tools support in-scope controls, so the system description should no longer exclude them. Please list them as supporting tools: Slack for production alerts and access requests and approvals, Linear for the access record.

### Customer or personal data in production alerts

Production alerts go to one internal channel, #alerts-prod, in Bluefyn's own Slack workspace, which no external guest can read. The alerts come in these kinds:

- **Application error alerts.** These post the text of each error log line, up to five errors per alert, without redaction. Most name the service, the component and the error (for example "core-api, JwksService: Token verification failed, jwt expired"). But an error's text can repeat what a user sent: during the review period, alerts on September 16 and 17 and October 7 carried an Auth0 invitation ID and organization ID from a request path, and four alerts on November 16 carried a service account email a client had entered while connecting its Utila account. The logger removes secrets from named log fields, not from error text.
- **AWS CloudWatch alarm notifications.** These give the alarm name and the metric value.
- **Root account sign-in alerts.** These give the source IP address.

The channel also gets deployment failure and container image scan alerts, which carry no customer data.

So alerts can contain customer identifiers and values customers submit.

### Production access requests, approvals and records

**Before November 16, 2026.** Access Management Policy v2.0 required approval by the user's manager before access was granted, and approval by both the manager and senior technical leadership for critical production systems. Requests were made in two private Slack channels. A manager requested a joiner's access in #access-requests and Zack approved it in the thread. Production database access was requested in #db-requests, approved there by Dean alone, and granted through a pull request to the database access list.

That process did not meet the policy in these cases:

| Person | Access | Granted | Approved | Deviation |
| --- | --- | --- | --- | --- |
| Mark Shooter | Google Workspace and Oneleet accounts | 2026-08-28 | 2026-09-01, by Zack | Granted before approval |
| Ethan | Joiner accounts (start date 2026-09-18) | Before 2026-09-18 | 2026-11-12, by Zack | Granted about eight weeks before approval |
| Max, Dean, Karen, Kostas | Production VPN | March and April 2026 | 2026-11-16, by Zack | No recorded approval until November 16, one approver |
| Cezar Manea | super_admin on Bluefyn Admin (production) | 2026-11-03, by Dean | 2026-11-16, by Zack | Granted with no recorded approval, one approver |
| Kostas, Marko Djakovic, Glenn | super_admin role on Bluefyn Admin (production) in Auth0, without the matching database record, so sign-in failed and no data was reached | Before their first sign-in attempts: 2026-09-16 (Kostas), 2026-10-23 (Marko), 2026-10-30 (Glenn) | No recorded approval in the period. Marko requested it on 2026-11-27 (OPS-14), two hours after a further sign-in attempt | Role assigned with no approval. The roles are still assigned on December 8, and management has decided to keep them |
| Kostas | Production database, db_readwrite, one year | 2026-09-16 | Dean, in #db-requests | One approver; the pull request (#1396) was written by Dean and its only approving review came from Kostas, who received the access |
| Cezar Manea | Production database, db_readonly | 2026-11-03 | No #db-requests entry | The pull request (#1688) was approved by Max; no approval request was recorded |
| Grants requested in #db-requests before November 16 | Production database | | Dean alone | One approver where the policy required two |

Most came to light in November, when access was re-recorded for the move to the new process, and the after-the-fact approvals in the table were given then. The three Auth0 super_admin assignments were found on December 8 in the admin service's production logs, which record a refused sign-in by a super_admin with no database record. The role's full list in the production Auth0 tenant was then checked: nine people hold it (Cezar Manea, Dean, Djordje, Glenn, Karen, Kostas, Marko Djakovic, Max and Zack). Only Cezar Manea's assignment has a recorded approval (above). The other eight have none. Dean, Djordje, Karen, Max and Zack were given the role before the review period, when they joined; Kostas, Marko Djakovic and Glenn are in the table above. Management treats them as exceptions to Access Management Policy v2.0 during the review period. The process below, with two approvers for privileged access, replaced the Slack channels, which were archived on November 23.

**From November 16, 2026.** The Bluefyn Access Slack app handles each request:

1. **Request (Slack).** The person picks a system and role, gives a reason and an end date. Privileged roles need an end date at most 90 days out.
2. **Approve (Slack).** Only the approvers named for that system in the access catalog can approve. A privileged role needs two different approvers, and nobody can approve their own request.
3. **Grant and remove (the system itself).** The system owner grants the access, then marks it granted in Slack. The app reminds the owner to remove access on its end date, and the owner marks the removal in Slack.
4. **Record (Linear).** Each request is one Linear issue. The app writes every step as a comment with names and UTC times, and only those comments count as the record.

The access catalog is in the code repository, so changes to approvers go through a reviewed pull request. Both tools require two-step sign-in: Slack is administered by Zack and Djordje, and people sign in to Linear with their Google Workspace accounts.

Two points about the new process from November 16 to December 8:

- **Whose name the record carries.** Until December 4 the app wrote to Linear with Cezar Manea's personal Linear key, so every record comment from November 16 to December 4 names him as author, and he is also a requester and an approver in the catalog. Each approval comment names the approver's Slack ID. From December 4 the app writes as its own Linear app identity (item 6). Grants recorded under the old key no longer trigger removal reminders, so those are followed up by hand.
- **Grants not marked in the app.** One grant (OPS-5) stayed 17 days past its end date because it was not marked in the app, so no removal reminder ran; it was removed on December 8 (#2308). Five other requests were approved but their grants could not be marked after the December 4 identity switch: OPS-15 to OPS-18 were closed by hand on December 4, saying grant and removal would be followed up outside the app, and OPS-14 (production super_admin) is still open. [TO CONFIRM BEFORE SENDING: OPS-14 decision.]

## 4. Security incident log since August 24, 2026

Two production incidents happened between August 24 and December 8, 2026. Both were SEV3, and neither exposed or lost customer data or affected money. The November 8 entry is the planned annual recovery drill, not an incident. Security events found and triaged in the same time are listed after the incidents, with management's conclusion on each.

| Date | Incident | Severity | Impact, as management assessed it |
| --- | --- | --- | --- |
| 2026-11-08 | Annual business continuity drill, with a live restore of the production database into an isolated copy | Drill (the log row records SEV1) | None. Restore in 33.5 minutes against a 4-hour target. |
| 2026-10-13 | AI Spend ingest key refused in production | SEV3 | No client impact. Bluefyn's own AI usage from 07:00 to 08:44 UTC was not reported to its internal dashboard; reporting was confirmed working at 08:57 UTC. |
| 2026-09-23 | Template assistant failed after "New thread" | SEV3 | 10 failed assistant turns for one client user over 72 minutes. Editing, saving and PDFs kept working. |

No other incidents were recorded from August 24 to December 8, 2026.

### The October 13 incident

- **Systems affected.** The production worker's reporting of Bluefyn's own AI usage to its AI Spend dashboard. No customer-facing service was affected.
- **Data and customers affected.** None. The records concern Bluefyn itself, and the internal usage log stayed complete.
- **Resolution.** A new key was set at 08:25 UTC and the same release redeployed. All services ran with it by 08:44 UTC, the incident was resolved at 08:56 UTC, and the first usage report was accepted at 08:57 UTC.
- **Management's conclusion.** Management concluded that neither this incident nor the September 23 one was significant. Both were SEV3 software or configuration faults, fixed the same day. Neither involved unauthorized access, exposed, lost or changed customer data, or affected money.

### How the incidents were handled against Incident Response Policy v3.0

The incident records were corrected on December 8, 2026, while we prepared this reply. Each record has a "Record history" section saying what changed, and Notion's page history shows the earlier versions. What the records show:

| | September 23 | October 13 |
| --- | --- | --- |
| Alert in #alerts-prod to first response | 53 minutes | About 80 minutes |
| Declaration in Slack, tagging the Security Officer | Not posted | Posted after the fix, as already resolved |
| Action items | All six ticked as done on September 23; three were not done and one was not checked | All six ticked and "All actions closed" set; four were not done |
| Postmortem review (due the same day) | December 8, by Dean | December 8, by Dean |
| Management conclusion | Written December 8 | Written December 8 |

On December 8 the open action items were closed as won't do or not needed, and the management conclusions were added. The drill record's review is also dated December 8 (it was due November 13), and its "All actions closed" box is ticked although one follow-up (BLU-221) was canceled rather than done.

These are deviations from Incident Response Policy v2.0, in force during the period: suspected incidents were not reported immediately in Slack, alerts were not acted on promptly, improvement actions were not tracked to completion, and postmortems were reviewed late. Incident Response Policy v3.0 replaced it on December 1, 2026, after the review period (item 6).

### Security events triaged

Under Incident Response Policy v2.0, an indication that is dismissed is recorded in the incident log with the reason. These events were not recorded in the log at the time. They were added on December 8, 2026, with what each check found.

The internal security audit of November 6, 2026 read the platform's source code in a local sandbox and reported in five Linear tasks (BLU-215 to BLU-219). Seven high findings were live in production:

| Found | Event | Live in production until | Check for past use | Conclusion |
| --- | --- | --- | --- | --- |
| 2026-11-06 | BLU-215: the production deploy role, which holds Terraform administrator rights, could be used by code from any pull request. From October 20 to November 9 the pull-request checks themselves ran a "Terraform Plan (production)" job with that role | 2026-11-09 (the plan job), 2026-11-16 (the role's trust policy) | CloudTrail: 130 pull-request check runs assumed the role, from October 20 to November 9. Their 75,097 AWS calls were all read-only; none changed production. The runs read the production application secrets, the database passwords and the VPN server configuration, as a Terraform plan does (each of the 15 runs sampled read the same nine secrets). The role could also read every S3 bucket, including those holding customer files; whether the runs read any can't be checked, because CloudTrail logs reads of the customer-data buckets only from November 9, 17:41 UTC, after the last run. No other pull-request workflow assumed the role from August 16 (CloudTrail start) to December 8 | Not an incident. All 132 runs of the job (130 of them assumed the role) came from branches of Bluefyn's own private repository, started by seven Bluefyn engineers (127) or the Cursor coding agent working on an engineer's branch (5); the repository is private and no run came from a fork. No run changed anything in production. Production secrets were nonetheless available to that code for three weeks, which management accepts as a control gap closed on November 9 and 16 |
| 2026-11-06 | BLU-215: pull-request code could overwrite image tags a later deploy reads | 2026-11-16 | Until November 9 every pull request's validation job ran in the development environment with the development deploy role, which could push images to the repositories production deploys from, and the repositories allowed a tag to be overwritten. Production deploys pulled images by tag until November 16. From September 9 to November 16 (the development account's CloudTrail event history), each of the 218 pushes to release image tags happened while the Deploy or Release run for that tag was running, and none outside one. The 21 tags pushed twice were manual Deploy re-runs of the same release commit. August 24 to September 8 was not checked. | Not an incident. No release image was overwritten in the period checked. The gap closed on November 9 (role trust) and November 16 (deploys by digest). |
| 2026-11-06 | BLU-215: a crafted invitation ID could reach another tenant's Auth0 organization | 2026-11-09 | Load balancer logs from August 23 to November 10 (1.3 million requests): every invitation ID sent to the affected calls was a plain ID, none crafted to leave its path | Not an incident: no sign of use |
| 2026-11-06 | BLU-218: four high findings. Copilot and Slack tools, and Slack buttons, skipped a member's per-feature grants; a removed member was re-created on their next request until their token expired; any member could create API keys with any scope | 2026-11-16 | Not checked. The task's follow-ups (list user records re-created after removal; review keys members created) were decided as: owners review existing keys in the key list, which shows each key's creator since November 16; the user-record check was not recorded as done | Past use not checked |
| 2026-11-23 | Unmanaged IAM role `demo-github-actions-deploy` in production, trusting pull-request workflows, with IAM and web bucket write permissions; deleted the same day | 2026-11-23 | CloudTrail from August 16 (its start) to the deletion: no call assumed the role in any region. Use before August 16 can't be checked | Not an incident: unused role removed |

The other audit findings were medium or low: 73 across BLU-216 (billing and money, 15), BLU-217 (resource limits, secrets in logs and unsafe input, 24) and BLU-219 (tenant ownership checks, 34), and 19 in BLU-218. They were fixed in production from November 16 to December 8 (item 6). Two groups were checked against production:

- **Bearer tokens in production logs (BLU-217).** The public API logged the full request URL, so customer invoice embed tokens, the only credential on those links, were written to its log 37 times between September 13 and September 23. An invoice embed link lasts at most 7 days, so all of them expired by September 30. The log is readable by people with production AWS access and is kept 90 days. No Airwallex API key appears in the retained worker logs. The logging was fixed on December 2.

- **Billing and money findings (BLU-216).** On December 7 a read-only query for each of the 15 findings was run on production (BLU-606). Two found rows: 3 invoices of one client whose printed total was one cent off the line total, from display rounding, with no wrong amount billed (F-17); and 3 on-chain swaps in one client's cost report valued although a token was not on the trusted list (R3-11). The cleanup of those 3 swaps (BLU-612) has not run yet, so they still carry a USD value in that client's report. Every other count was 0, 7 of them because production had no data the finding could affect.

The remaining medium and low findings (BLU-217 apart from the logs, BLU-218 and BLU-219) were not checked for past use.

Release v2.7.37 went to production on November 9 while the deploy-role and BLU-218 high findings were still open. Secure Development Policy v2.0, in force then, required high and critical issues to be resolved before release. Management treats this as a deviation; the fixes followed in v2.7.38 on November 16.

Records: item4/item4-incident-log.csv (the incident log exported from Notion), PDF exports of its three records (item4/item4-incident-2026-09-23.pdf, item4/item4-incident-2026-10-13.pdf and item4/item4-drill-2026-11-08.pdf), item4/item4-event-2026-11-23-cloudtrail.txt and item4/item4-audit-2026-11-past-use.txt.

## 5. Impact of changes during the review period

Of the five changes listed, four affected customer data or how a control worked, and we consider them significant enough to include: the added backup region, the release approvals, the production web firewall and the new integrations. The staging environment matters only as part of the release control. The November 16 change to how production access is requested and approved (item 3) also changed how a control worked and should be included. The line saying no changes materially affected the system or its controls should be replaced.

| Change | In production | What it affected | Significant? |
| --- | --- | --- | --- |
| Added backup region (database backup copies to Northern Virginia) | 2026-11-09 | Customer data: backups are stored in a second region | Yes: customer data is stored in a new location |
| Release approvals | 2026-11-09, 11-16 and 11-24 | Change management. Before November 9, each change to main needed an approved pull request, but a production release needed no separate approval: anyone with write access could release by pushing a release tag. From November 9, a second engineer must approve each production release. Every release tag in the period was a commit on main, and from November 16 (release v2.7.38, #1761) the pipeline enforces it. From November 24, release candidates run on staging first; the staging tests inform the approver and don't block the release | Yes: the control changed during the period, so the report should describe it before and after November 9 |
| Production web firewall (AWS WAF) on the website and API | Website 2026-10-21. API 2026-10-30, its common rule set counting only; blocking from 2026-11-03 | A new security control in front of all customer traffic. No customer data stored | Yes: a new control added during the period, in three steps |
| Staging environment, in its own AWS account | 2026-10-12 | A new pre-production environment with synthetic data only; no production data is copied into it. Its configuration shares an email-sending workspace with production, so staging could send email to real recipients | Only as part of the release control from November 24 |
| New integrations a client connects with its own account: QuickBooks Online, Attio CRM, Fireblocks, Utila | Oct 1 to Nov 16 | Customer data is exchanged with the vendor under the client's own account, only when the client turns it on. Attio, Fireblocks and Utila were used by clients during the period; QuickBooks was not | Yes for Attio, Fireblocks and Utila, as optional client-connected integrations |

These integrations are not Bluefyn vendors. Each client holds its own account with the provider, chooses whether to connect it, and authorizes the connection with its own credentials; the platform exchanges that client's data with the provider only on the client's instruction. So we treat them as the client's own providers, and they are not in Bluefyn's vendor inventory. For Attio and QuickBooks, Bluefyn registers an OAuth app with the provider so that clients can authorize the connection. The same applies to the treasury connections in item 6 (Airwallex, Meow and Slash). DocuSign is in the vendor inventory because Bluefyn uses its own DocuSign account for its agreements (item 2).

Records: item5/item5-github-releases.md (the releases that shipped each change) and item5/item5-integrations-query-b.txt.

## 6. TypeSafe and other changes after November 24

TypeSafe has received no customer contract text, or any other customer data, from the live platform. Its API key was set in production on November 24, 2026. Production logs show no TypeSafe call from November 24 to December 8, 14:36 UTC, and the database shows no AP contract upload. The platform sends a document to TypeSafe only when a client uploads a supplier (AP) contract, and none was uploaded. Clients uploaded five customer (AR) contract PDFs from November 30 to December 6; their type comes from the page they were uploaded on, so they were not sent to TypeSafe. The later features that use TypeSafe are not turned on for any client, and the logs show none of them called it. TypeSafe's vendor risk review was completed on December 1, a week after its key went into production; no data had been sent to it.

### Other significant changes from November 25 to December 8, 2026

| Date | What changed | Effect on customers, customer data or controls |
| --- | --- | --- |
| 2026-11-27 | The production database moved from a single RDS PostgreSQL instance to an Aurora PostgreSQL cluster in the same region, across two availability zones | Same data, same region, higher availability. The previous instance is no longer used and is scheduled for deletion by mid-December 2026 |
| 2026-11-27 to 11-30 | Treasury began reading two clients' accounts under each client's own API key: Airwallex for one client (from November 27), Meow (from November 27) and Slash (from November 30) for another | Customer data: those clients' balances and transactions are stored in the platform |
| 2026-11-30 | Daily copy of the Aurora backups to Northern Virginia (first copy December 1) | Customer data: backups of the new database are also stored in Northern Virginia |
| 2026-12-01 to 12-08 | Fixes for the November internal security audit (BLU-216, BLU-217, BLU-219, 73 medium and low findings): tenant ownership checks (34 findings), production logs stop recording link tokens and provider error details, resource limits and input checks, and money and approval rules (three of the BLU-216 fixes reached production on December 8) | Access control: closes cross-tenant read and write paths that existed during the period (item 4) |
| 2026-12-01 and 12-02 | Policies published: Access Management v3.0, Incident Response v3.0, Business Continuity and Disaster Recovery v2.1, Secure Development v2.1, Vulnerability Management v2, Data Management and Retention v1, Vendor Management v1 | Written procedures updated. Access Management v3 describes the process in item 3. Secure Development v2.1 replaces "high and critical issues resolved before release" with the Vulnerability Management deadlines |
| 2026-12-04 | Backup vaults locked in governance mode, so backups can't be deleted before their retention ends except by a user with permission to remove the lock | Strengthens the backup control |
| 2026-12-04 | The Linear access record is now written by a dedicated app identity | Access control: no person can sign in as the record's author (item 3) |
| 2026-12-08 | A read-only role in production for Blue, an internal operations app that runs in Bluefyn's development AWS account | Access control: a principal in the development account can read production alarms, metrics, traces and the services' logs, which can include customer identifiers (item 3) |
| 2026-12-08 | The old database instance's backup copies to Northern Virginia stopped, and its deletion protection removed so it can be deleted | Backups of the current database are unchanged (item 1) |
| 2026-12-08 | With invoice amendments turned on, the same person can now submit and approve an invoice draft | A control over client invoices changed: one person can prepare and approve an amended invoice |

None of these changes affected any customer.

We will tell Constellation of any significant change between this reply and the signing of the report, such as the first contract upload that sends contract text to TypeSafe.

Records: item6/item6-typesafe-queries.txt, item6/item6-vendor-review.pdf, item6/item6-load-balancer-contract-uploads.txt and item2/item2-item6-task-definitions.txt.

The database exports name clients as Client A to Client E.
