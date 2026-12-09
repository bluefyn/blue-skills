---
name: frontend-ui-engineering
description: Accessibility (WCAG 2.1 AA keyboard, ARIA and focus rules), loading, empty, error and permission states, responsive checks and the UX review checklist for user-facing UI. Use when building or modifying interfaces, pages, components or layouts, or meeting WCAG accessibility requirements.
---

# Frontend UI Engineering

> Adapted for this repo on 2026-10-28 from `addyosmani/agent-skills` (`skills/frontend-ui-engineering`): cut to accessibility, states and responsive behaviour, because look comes from `frontend-design` and component structure from `atomic-design`. It is not in `skills-lock.json`, so `npx skills update` leaves it alone. Edit it here.

## Overview

Build user interfaces that are accessible, responsive and complete: every state handled, every control reachable by keyboard.

## When to Use

- Building new UI components or pages
- Modifying existing user-facing interfaces
- Implementing responsive layouts
- Adding interactivity or state management
- Fixing visual or UX issues

## Accessibility (WCAG 2.1 AA)

Every component must meet these standards:

- Contrast at least 4.5:1 for normal text and 3:1 for large text.
- Don't rely on colour alone to convey information: add an icon, text or pattern.

### Keyboard Navigation

```tsx
// Every interactive element must be keyboard accessible
<button onClick={handleClick}>Click me</button>        // ✓ Focusable by default
<div onClick={handleClick}>Click me</div>               // ✗ Not focusable
<div role="button" tabIndex={0} onClick={handleClick}    // ✓ But prefer <button>
     onKeyDown={e => {
       if (e.key === 'Enter') handleClick();
       if (e.key === ' ') e.preventDefault();
     }}
     onKeyUp={e => {
       if (e.key === ' ') handleClick();
     }}>
  Click me
</div>
```

### ARIA Labels

```tsx
// Label interactive elements that lack visible text
<button aria-label="Close dialog"><XIcon /></button>

// Label form inputs
<label htmlFor="email">Email</label>
<input id="email" type="email" />

// Or use aria-label when no visible label exists
<input aria-label="Search tasks" type="search" />
```

### Focus Management

```tsx
// Move focus when content changes
function Dialog({ isOpen, onClose }: DialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) closeRef.current?.focus();
  }, [isOpen]);

  // Trap focus inside dialog when open
  return (
    <dialog open={isOpen}>
      <button ref={closeRef} onClick={onClose}>Close</button>
      {/* dialog content */}
    </dialog>
  );
}
```

### Meaningful Empty and Error States

Use the existing states: `TableErrorState` (libs/ui `data-table`; pass `refetch`, since it reads `isError` from the result) and `EmptyState`. No blank screen, no hand-written error block.

## Responsive Design

Design for mobile first, then expand:

```tsx
// Tailwind: mobile-first responsive
<div className="
  grid grid-cols-1      /* Mobile: single column */
  sm:grid-cols-2        /* Small: 2 columns */
  lg:grid-cols-3        /* Large: 3 columns */
  gap-4
">
```

Test at 375, 768, 1024 and 1440px (set with `emulate`, see `browser-testing-with-devtools`).

## Loading

Use `Skeleton` in the content's shape, not a spinner.

## Common Rationalizations

| Rationalization | Reality |
|---|---|
| "Accessibility is a nice-to-have" | It's a legal requirement in many jurisdictions and an engineering quality standard. |
| "We'll make it responsive later" | Retrofitting responsive design is 3x harder than building it from the start. |
| "The design isn't final, so I'll skip styling" | Use the design system defaults. Unstyled UI creates a broken first impression for reviewers. |
| "This is just a prototype" | Prototypes become production code. Build the foundation right. |

## Red Flags

- Inline styles or arbitrary pixel values
- Missing error states, loading states, or empty states
- No keyboard navigation testing
- Color as the sole indicator of state (red/green without text or icons)

## Verification

After building UI:

- [ ] Component renders without console errors
- [ ] All interactive elements are keyboard accessible (Tab through the page)
- [ ] Screen reader can convey the page's content and structure
- [ ] Responsive: works at 375, 768, 1024 and 1440px
- [ ] Loading, empty, error, success, and permission states handled when applicable
- [ ] Follows the project's design system (spacing, colors, typography)
- [ ] `browser-testing-with-devtools` UI check done at the tier's depth
- [ ] No accessibility warnings in the console or the `take_snapshot` tree
