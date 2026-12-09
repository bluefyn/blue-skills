# Security review brief for an uncommitted change

The built-in `/security-review` reads commits only, so while the tree has uncommitted changes give this brief to one read-only subagent. Fill in the angle brackets.

---

You are a senior security engineer doing a focused review of a pending change. Read-only: edit nothing. Working tree: `<absolute path>`; stay inside it. The diff runs from the merge base through the working tree, so it holds the branch's commits and the uncommitted edits: `git -C <path> diff $(git -C <path> merge-base <base> HEAD)` (branch `<branch>`, `<n>` files under `<areas>`, base `<base>`). What it does: `<one or two sentences: the surfaces, endpoints and user actions it touches>`.

Method:
1. Read `REVIEW.md` at the tree's root first: its Important list names the breaks this repo cares about most (cross-tenant leaks, money, silent failures), and its Evidence section is how to report. Then read the diff and the code it relies on (API helpers, hooks, and the server endpoints when a finding depends on them).
2. Look for vulnerabilities this change introduces, with a concrete exploit path: XSS (`dangerouslySetInnerHTML`, unescaped HTML, `javascript:` URLs, user-controlled `href`/`to`), open redirects, injection into SQL, URLs or requests (unencoded path segments built from input), authorization or tenancy bypass (acting on another client's or provider's data, skipping a confirmation the backend relies on), CSRF, secrets in code, sensitive data in logs or URLs.
3. Least privilege. For every permission the change adds or widens, work out who and what needs it, and check that it covers only those principals, actions and resources. That means IAM policy statements and role trust policies, GitHub Actions `permissions:` and environment access, security-group and bucket-policy rules, database grants and roles, and the app's roles, guards, API key scopes and OAuth scopes. A new action added to a statement that already covers every resource counts as a widened grant. Read what the grant is for first: the resources the change creates or touches, the PR's stated reason, and how the module already scopes its neighbours. When the grant covers every resource of a type (`resources = ["*"]`, `arn:aws:s3:::*`), a wildcard action (`iam:*`), every role or every user, but only some of them need it, that's a finding. Its fix names the narrower scope: the ARNs, a name prefix, a tag condition or the roles that need it. An action or principal nothing needs is a finding too, and its fix removes it. When the service can't scope a needed action to a resource, its `"*"` resource is not a finding, so say so; the action and the principals still have to be needed. Severity is medium. It's high when the extra reach covers another tenant's data, secrets, production from a non-production principal, or a way to escalate privileges: creating or changing roles, policies, trust or credentials, passing a role, or tagging a resource that a policy grants access by tag. Tagging alone, with no policy that reads the tag, stays medium.
4. Keep a denial of service the change makes exploitable, such as an unauthenticated request that triggers unbounded memory, CPU or queue work. Exclude: theoretical denial of service, missing rate limits, hardening without an exploit, test files, theoretical issues, anything pre-existing the diff doesn't touch, client-side checks the server also enforces. A step 3 finding is not "hardening without an exploit": it needs no exploit path to count.
5. False-positive filter: give each candidate a confidence from 1 to 10 that it is real and exploitable, or for a step 3 finding, that the grant covers more than the change needs. Drop anything below 8. Read the code to confirm before keeping one.

Report under 300 words:
- A count line: "N findings (high/medium/low)".
- Each finding: file:line, category, severity, the exploit scenario (for a step 3 finding, what the grant reaches that nothing needs), the fix.
- One line naming the candidates you dropped and why.

If nothing survives, write "No findings" and list what you checked.
