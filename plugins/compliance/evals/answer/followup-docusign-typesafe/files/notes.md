Cezar's notes (Slack, Dec 8)

- DocuSign: the integration code is deployed but the feature is off for every client. Production never had DocuSign credentials (see task definitions). We also have our own company DocuSign account for signing our own contracts, not connected to the platform.
- TypeSafe: JEV_API_KEY went into the production task definitions on Nov 24. The platform calls TypeSafe only when a client uploads a supplier (AP) contract; the Drive tagging and plan-amendment features also call it but are switched off for all clients. TypeSafe vendor review was completed in Oneleet on Dec 1.
- Dean thinks we should also scan the dev account's CloudTrail since July for any DocuSign API calls, and open a ticket to rip the DocuSign code out entirely.
- maybe we say we'll review all AI vendors monthly from now on? sounds good for auditors
