---
name: frontend-ui-engineering
description: "Implements accessible, responsive product UI with keyboard, focus, loading, empty, error and permission states."
---

# Frontend UI Engineering

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/frontend-ui-engineering`): cut to accessibility, states and responsive behaviour, because look comes from `frontend-design` and component structure from `atomic-design`. Edit it here, in blue-skills.

## Product UI

- Use the existing design tokens and components. Provide visible labels or accessible names, semantic controls and meaningful heading order. Keep information available without color. Target WCAG 2.1 AA contrast of 4.5:1 for normal text and 3:1 for large text.
- Test keyboard activation and tab order. Keep focus visible. Use the existing modal primitive or native `showModal()`. Verify initial focus, focus containment, Escape and restoration to the opener.
- Render a content-shaped `Skeleton` while loading, `EmptyState` when empty and `TableErrorState` with `refetch` for table errors. Distinguish lack of permission from missing data. Test recovery, success and repeat actions.
- Check the changed flow with `browser-testing-with-devtools` at the tier's widths. Verify names in the accessibility tree, responsive layout, focus, console and relevant requests. Report unreachable states. Reuse matching browser evidence in verify-all.
