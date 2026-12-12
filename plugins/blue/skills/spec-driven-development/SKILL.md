---
name: spec-driven-development
description: "Writes a spec, PRD or testable acceptance criteria from requirements, a grill-me record or a BLUE planning task."
---

# Spec-Driven Development

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/spec-driven-development`): Phase 1 starts from a `/blue:grill-me` decision record when there is one. Edit it here, in blue-skills.

In BLUE, return the spec to blue-plan for its combined approval gate. Use `.blue/<key>/spec.md` and let blue-plan own the plan and task graph. Outside BLUE use the requested destination or gitignored `docs/temp/`. Keep planning documents out of commits unless asked.

## Phase 0. Scope check

If the request bundles capabilities that can ship independently, map each stable module ID to its responsibility and dependencies. Put shared contracts in the provider's spec. Resolve cycles and show the build order. Outside BLUE get agreement on boundaries before writing `SPEC-<module>.md` per module. Skip the map for a single capability.

## Write the spec

Use the ticket, existing code and any `DECISION RECORD (grill-me)`. Preserve settled answers, identify assumptions and carry deferred points into Open Questions. Ask only about remaining decisions that affect scope or acceptance. Mark proposed targets as proposals until confirmed.

Cover six areas at the depth the change needs.

1. **Objective** names the source, user, problem, outcome and exclusions.
2. **Commands** gives checked build, test, lint and run commands with flags.
3. **Project structure** names files added or changed and their owners.
4. **Code style** records only relevant departures from neighboring code and project rules.
5. **Testing strategy** connects risks to test levels, fixtures and test locations.
6. **Boundaries** separates required actions, decisions needing approval and prohibited changes.

Under Success Criteria number each observable outcome `AC1`, `AC2` and so on. Pair each with the test, command, request or screenshot that proves it. Flag unresolved questions at the end.

Outside BLUE summarize the spec and stop for review before planning or implementation. An approved spec alone grants no permission to publish or change external systems.

## When planning is requested after approval

Save `<feature>-plan.md` and `<feature>-todo.md` alongside the spec. Order focused tasks by dependencies with files, ACs and verification per task. Include risks, mitigations and rollout where applicable. Update the spec when decisions change. Implement only requested work and verify each slice.
