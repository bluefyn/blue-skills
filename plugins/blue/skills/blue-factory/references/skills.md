# Choosing BLUE skills

Read the relevant sibling `../<name>/SKILL.md` relative to blue-factory, including interview and TDD steps requested by a BLUE phase. Pass the key, spec, ACs, tier and current evidence. Load only what the task needs.

| Step | Use |
|---|---|
| Plan | `grill-me` for unresolved requirements, then `spec-driven-development`. Use `git-workflow-and-versioning` for splits, `shipping-and-launch` for flags, migrations or rollout. |
| Implement | `test-driven-development` for `tdd: true`. Use `add-mcp-tool` for tenant tools and `performance-optimization` for measured regressions or performance criteria. |
| UI | `frontend-ui-engineering` for states and accessibility, `atomic-design` for component placement, `ui-sdk` for that SDK, `build-shader` for shader effects, optional `frontend-design` for new screens or redesigns. |
| Deliverables | `build-artifact` for requested engineering reference pages or `build-slides` for technical decks. |
| Verify | `browser-testing-with-devtools` for UI proof, `verify-types` for the type gate and `debugging-and-error-recovery` after two identical failures. |
| Ship | `verify-all` orchestrates triage, checks, reviews and PR text. Yolo follows blue-ship step 2. |
| Write | Use `unslop` from writing once on outgoing prose and `leaving-pr-comments` on GitHub review replies. |

If a helper is absent, apply the phase’s criteria directly and disclose the fallback. Record actual gaps in `skipped[]`. Missing required evidence still blocks the gate.
