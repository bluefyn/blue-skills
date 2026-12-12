---
name: test-driven-development
description: "Uses test-first red-green-refactor for requested TDD and BLUE tasks marked tdd. Excludes migrations."
---

# Test-Driven Development

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/test-driven-development`): on request only, the migrations exemption and the repo's test commands. Edit it here, in blue-skills.

Use for requested TDD or BLUE tasks with `tdd: true`. Skip static content and configuration without behavior. Never write migration tests (AGENTS.md rule 5).

## One behavior per loop

1. **Red.** Pick the smallest observable outcome from the acceptance criteria. For a bug reproduce the reported failure first. Assert the result, including payloads, errors and boundary conditions when relevant. Run the focused test. Confirm it fails for the intended reason. A broken fixture or missing dependency is not proof.
2. **Green.** Implement the smallest change that satisfies the behavior. Rerun the same test. Preserve the failing and passing result lines.
3. **Refactor.** Clean up with the test green. Rerun after edits and repeat for the next behavior.

If a characterization test passes immediately, demonstrate that it detects a deliberate regression in an isolated copy. Restore only your temporary change and confirm the test passes again. Avoid changing a live shared checkout for a negative control.

Use deterministic inputs and isolated state. Exercise real code unless a boundary is slow, nondeterministic or has outside effects. Test through that boundary when its integration is the behavior at risk.

## Bluefyn checks

- Jest 30 uses `pnpm nx test <project> --testPathPatterns=<file>`. Drop the filter for the project suite.
- Run `npx --no-install vitest run <path>` from the owning `apps/web`, `apps/web-admin` or `libs/ui` directory. Pair with `pnpm verify:types`.
- For backend end-to-end flows use `pnpm e2e <suite>`. Check UI behavior in a browser.

Before finishing, run the affected suite or pass its pending checks to BLUE's verification step. Report the behavior proven and any remaining failures or coverage loss. Never hide a failure by skipping the test.
