# Bluefyn company facts for compliance answers

Each line has the date it was last confirmed and its source. Before you rely on a line older than about a month, or on anything that changes often (headcount, who holds access, open tickets), check it against its source. When a live source disagrees, trust the source, tell the user, and update this file once they agree.

## People and roles

- **Cezar Manea.** "Founding FDE & ISO" (Information Security Officer); spelled out, "Founding FDE & Information Security Officer". Own address cezar@bluefyn.ai. (user, 2026-11-18)
- **security@bluefyn.ai** is a shared mailbox monitored by Cezar, Dean, Max, Djordje and Zack. Never put it next to Cezar's name. (user, 2026-11-16)
- **Zack** is a co-founder. He signs and issues new policy documents. Cezar reports to Zack. (user, 2026-11-19; SOC 1 v0.6)
- **Policy reviewer.** Djordje reviews and approves the policies published 2026-12-10 (ISMS, Human Resource Security, Information Security, Cryptography and Key Management, Logging and Monitoring, Network Security). Check each policy's reviewer in Oneleet. (Oneleet, 2026-12-14)
- **Djordje** is a co-founder and CPO. Either co-founder can approve onboarding. Djordje requests new integrations. (user, 2026-12-01 / 2026-12-08)
- **Dean Grgic** is "Founding Engineer", never "Head of Engineering"; Zack rejected a policy version over this. He is the backup security contact and approves production access in Bluefyn Access. He is not a policy approver. (user, 2026-12-01)
- **Max Kharena** is Head of AI and the deputy on security roles. (user, 2026-12-02)
- **Penelope** is Chief of Staff, with visibility only: no admin rights, no MDM. (user, 2026-11-24)
- **Glenn** is still with the company and uses another laptop. (user, 2026-12-02)
- **No manager hierarchy.** Approvals use owner plus backup. (user, 2026-11-11)
- **Senior technical leadership** includes Dean and Max. An approving review on the pull request that makes a grant counts as an approval. Don't describe reporting lines in a reply. (user, 2026-12-09)
- **Headcount** was 13 (user, 2026-11-06). Check the Oneleet member list before stating it.

## What Bluefyn is, and what is in scope

- Bluefyn doesn't process payments or hold client funds. PSPs and other client-connected integrations are integrations, not vendors. (user, 2026-11-11, 2026-12-08)
- Oneleet itself isn't listed as a vendor (Carter's advice). Internal tools such as Slack and CodeRabbit aren't infrastructure. (user, 2026-11-16 / 2026-12-01)
- No development is outsourced. (user, 2026-12-02)
- The vendor review window is 14 days from onboarding (policy). TypeSafe's vendor review exists in Oneleet. (user, 2026-12-08)
- Staging and development hold no customer data. Check the records before applying this to a specific past date. (user, 2026-12-01)
- Logging is production only. (user, 2026-11-05)
- Live customer data is in AWS us-east-2 (Ohio) only. us-east-1 (N. Virginia) holds database backup copies (first copy 2026-11-09 13:05 UTC) and the CloudFront firewall's logs (from 2026-10-21). There is no second production region. (SOC 2 reply, 2026-12-08)
- The production database moved to Aurora on 2026-11-27. (SOC 2 reply, 2026-12-08)
- MDM is a pilot on a few devices, enrolled by profile, not Apple Business. Remote wipe exists. Antivirus isn't on every device. (user, 2026-11-17)
- Linear uses Google SSO with MFA, which is enough for a ticketing system. (user, 2026-12-08)

## Programmes and periods

- **SOC 2 Type 2.** Review period 2026-08-24 to 2026-11-24. Auditor Constellation; requests come through Carter, the Oneleet advisor. (Carter, 2026-12-07)
- **SOC 1 Type II.** Observation period 2026-12-01 to 2027-02-28. Subservice organisations are AWS and Auth0 only. ERP posting and cash application are out of scope. (SOC 1 v0.6, 2026-11-18)
- **ISO 27001:2022.** The Oneleet programme started around 2026-11-20; evidence runs from then. (user, 2026-12-01)
- **ISO 42001.** In progress in Oneleet. (2026-12-03)
- **Policies in force during the SOC 2 period:** Access Management v2.0, Incident Response v2.0 and Secure Development v2.0. Access Management and Incident Response v3.0 were published 2026-12-01, after the period. Policy changes were held until the period ended. (Oneleet, 2026-12-08)

## How things are done

- **Production access.** From 2026-11-16 it goes through Bluefyn Access (Slack #access-requests, Linear OPS tickets): Dean approves, Cezar is backup. Before that, requests were in #db-requests and PRs. An OPS grant counts as made when its PR merges. (user, 2026-12-08)
- **Access reviews** happen "at the next review", not on a promised quarterly cadence. Dean and Cezar review. (user, 2026-11-16)
- **Changes** are communicated in daily updates (Zack and Djordje attend) and weekly 1-1s. There is a #security channel. (user, 2026-12-02)
- **Records.** Incidents and postmortems are in Notion (incident log). Policies, controls, evidence, vendors and risks are in Oneleet. Tickets are in Linear. Policy-change lists are in Google Sheets. The SOC 1 description is in Google Docs, which gets comments, not edits. Talking points and Slack drafts are in Obsidian. Slack drafts are saved, not sent.
- **Policy versions** are minor by default, and the signing audience is kept small. (user, 2026-12-01)
- **MFA and alerts.** AWS IAM Identity Center enforces MFA on every sign-in. GuardDuty runs only in us-east-2, the production region (checked across every region, 2026-12-14). Its High and Critical findings (severity 7 or more) post to #alerts-prod (bluefyn/backend#2429, merged 2026-12-14), and all findings reach the Security Officer through Oneleet. Every #alerts-prod alert is triaged the same working day; there is no out-of-hours on-call. (user, 2026-12-14)
- **VPN.** WireGuard, with no MFA on each connection, by decision. Configs are issued through an AWS SSO session (`vpn.sh` over SSM), and people sign in to Postgres with per-person IAM tokens from their SSO session. (user, 2026-12-14; backend docs/db-human-access.md)
- **Roles and Responsibilities** (Oneleet evidence 1483c6e6) is a draft that needs Zack's approval. Until it's approved, cite it as a draft. (2026-12-14)

## Management decisions already made (SOC 2 follow-up, 2026-12-08)

- The Auth0 production super_admin role stays with its nine holders. Only Cezar's assignment has a recorded approval. Dean, Djordje, Karen, Max and Zack held it before the review period.
- The PR Terraform-plan exposure of production secrets (BLU-215) is "triaged, not an incident".
- Marko Djakovic's database access was revoked; mention it in one line only, if at all.
