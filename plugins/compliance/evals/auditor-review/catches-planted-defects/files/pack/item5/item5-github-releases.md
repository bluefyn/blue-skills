# Item 5: production releases that carried the changes
# Exported from GitHub (bluefyn/backend) with gh on 2026-12-08T06:59Z. Releases v2.8.0 to v2.13.0 were deployed on their tag dates (v2.8.0 on 2026-11-24) but published as GitHub Releases together on 2026-11-30, 07:45Z to 07:50Z, after the release pipeline changed; earlier releases were published on their tag day.
# The sections for release-v2.7.33 and release-v2.7.34 (the API firewall) were added on 2026-12-08 after an internal review found them missing; exported with gh the same way.
# Only the pull requests behind the item 5 changes are listed. Full release notes are available on request.

## release-v2.7.23
Tag created: 2026-10-01T11:34:24+04:00  Commit: 5bf7dc661
Release: release-v2.7.23  Published: 2026-10-01T07:50:01Z
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.23

QuickBooks Online:
* feat(accounting): QuickBooks Online connection + customer links by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1460

## release-v2.7.25
Tag created: 2026-10-10T17:04:31+02:00  Commit: 1735c4ce1
Release: release-v2.7.25  Published: 2026-10-10T16:42:42Z
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.25

QuickBooks Online:
* feat(accounting): QuickBooks items + invoice send by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1468
* feat(accounting): create the QuickBooks invoice on issue, not on approve by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1475
* refactor(accounting): never delete a QuickBooks invoice by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1482
* feat(accounting): change a line's QuickBooks income account from the invoice card by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1484
* feat(accounting): link a sent invoice to QuickBooks from the invoice card by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1487
* feat(accounting): void the QuickBooks invoice when an issued invoice is voided by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1490
Attio CRM:
* feat(crm): Attio connector phase 1 — OAuth connect, rolling rescan, webhooks, manual import start by @karen-fyn in https://github.com/bluefyn/backend/pull/1496

## release-v2.7.31
Tag created: 2026-10-19T17:15:00+04:00  Commit: 4df23cc79
Release: release-v2.7.31  Published: 2026-10-19T15:01:29Z
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.31

Fireblocks:
* feat(treasury): Fireblocks integration with settings-driven sync, fetch and sum tasks by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1555
* fix(psp): Fireblocks client honours Retry-After and backs off longer on 429; add 5 asset ids by @kostas-bluefyn in https://github.com/bluefyn/backend/pull/1560

## release-v2.7.32
Tag created: 2026-10-21T12:31:57Z  Commit: 8811242c3
Release: release-v2.7.32  Published: 2026-10-21T13:02:36Z
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.32

Attio CRM:
* feat(crm): Workbench tasks for CRM onboarding records; extraction review item fixed by @karen-fyn in https://github.com/bluefyn/backend/pull/1564
* feat(crm): multi-file contracts — mark amendments, re-sync files in every state by @karen-fyn in https://github.com/bluefyn/backend/pull/1566
* feat(crm,ar): list a deal's files on entering onboarding; simpler AR parsing Slack messages by @karen-fyn in https://github.com/bluefyn/backend/pull/1577
* fix(crm): onboarding buttons, re-entry files listing, records search; Slack link to the exact record by @karen-fyn in https://github.com/bluefyn/backend/pull/1579
* feat(crm): preview a deal's files in a modal from the onboarding record by @karen-fyn in https://github.com/bluefyn/backend/pull/1586
Production web firewall (AWS WAF):
* feat(infra): AWS WAF on the frontends and the ALB by @markobluefyn in https://github.com/bluefyn/backend/pull/1574
* fix(infra): grant the deploy role WAF permissions by @markobluefyn in https://github.com/bluefyn/backend/pull/1578
* fix(infra): keep the WAF out of the deploy pipeline's IAM bootstrap by @markobluefyn in https://github.com/bluefyn/backend/pull/1581
* fix(infra): API WAF description without parentheses by @markobluefyn in https://github.com/bluefyn/backend/pull/1582

## release-v2.7.33
Tag created: 2026-10-29T17:57:45+01:00  Commit: f576cfc74
Release: release-v2.7.33  Published: 2026-10-30T09:06:07Z (production deploy run 41030961080, 09:06Z to 09:27Z)
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.33

Production API firewall (AWS WAF on the load balancer), common rule set counting only:
* feat(infra): turn on the API WAF in production by @markobluefyn in https://github.com/bluefyn/backend/pull/1608

## release-v2.7.34
Tag created: 2026-11-03T14:04:50+04:00  Commit: fcf070382
Release: release-v2.7.34  Published: 2026-11-03T11:13:24Z (production deploy run 41625747791)
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.34

Production API firewall: common rule set blocks:
* feat(infra): let the API WAF's common rule set block in production by @markobluefyn in https://github.com/bluefyn/backend/pull/1676

## release-v2.7.37
Tag created: 2026-11-09T16:03:02+04:00  Commit: b1d0e299d
Release: release-v2.7.37  Published: 2026-11-09T12:09:52Z
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.37

Release approvals:
* chore(ci): production releases wait for approval from a second engineer by @deanbluefyn in https://github.com/bluefyn/backend/pull/1734
Added backup region:
* chore(infra): keep 31 days of production database backups and version client document buckets (BLU-222, BLU-226) by @markobluefyn in https://github.com/bluefyn/backend/pull/1756
* feat(infra): copy production database backups to us-east-1 (BLU-225) by @markobluefyn in https://github.com/bluefyn/backend/pull/1759

## release-v2.7.38
Tag created: 2026-11-16T20:03:12+04:00  Commit: 3b4f4ee7b
Release: release-v2.7.38  Published: 2026-11-16T16:07:15Z
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.7.38

Utila:
* feat(treasury): add Utila as a treasury provider next to Fireblocks (BLU-273) by @cezar-bluefyn in https://github.com/bluefyn/backend/pull/1821
Production web firewall (AWS WAF):
* fix(infra): keep WAF and ALB access logs 456 days (BLU-274) by @markobluefyn in https://github.com/bluefyn/backend/pull/1815
Release approvals:
* fix(ci): releases run main's deploy.yml, so a release tag can't skip the checks (BLU-215) by @cezar-bluefyn in https://github.com/bluefyn/backend/pull/1761
* fix(ci): release hotfixes from approved hotfix/* branches (BLU-215) by @cezar-bluefyn in https://github.com/bluefyn/backend/pull/1796

## release-v2.8.0
Tag created: 2026-11-24T11:23:36Z  Commit: 222b5749e
Release: release-v2.8.0  Published: 2026-11-30T07:45:58Z
URL: https://github.com/bluefyn/backend/releases/tag/release-v2.8.0

Release approvals:
* feat(release): staging cuts an RC from the newest commit dev deployed (BLU-298) by @markobluefyn in https://github.com/bluefyn/backend/pull/1888
* feat(release): Promote releases a tested RC to production with its images, no build (BLU-299) by @markobluefyn in https://github.com/bluefyn/backend/pull/1921
* feat(release): run the QA suite on staging after each Cut RC (BLU-326) by @markobluefyn in https://github.com/bluefyn/backend/pull/1941
