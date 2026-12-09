---
name: atomic-design
description: Where React components live and when to create one, using Atomic Design levels mapped to libs/ui, apps/web and apps/web-admin, plus the React practices components follow. Use when building, changing, splitting or moving UI components, pages or design-system pieces there.
---

# Atomic Design

The goal is few components, each with one clear level and one home, so the system grows by composition instead of copies. In `libs/ui` the folder is the level.

## Levels and where they live

| Level | What it is | Home |
|---|---|---|
| **Atom** | One element with variants and no business meaning: Button, Input, Badge, Tooltip | `libs/ui/src/components/atoms/` (shadcn primitives as flat files, single-element marks such as `agent-mark/` in folders). Files in `apps/*/src/components/ui/` are re-export shims only |
| **Molecule** | A few atoms doing one job: SearchInput, CopyButton, IdentityAvatar, ClientImpactValue | `libs/ui/src/components/molecules/<name>/` when both apps or two features use it, else `apps/<app>/src/components/<name>/` |
| **Organism** | A self-contained section with its own structure or state: DataTable, FormDialog, ConfirmDialog, SummaryCards | Generic → `libs/ui/src/components/organisms/<name>/`. Tied to one domain → `apps/<app>/src/features/<feature>/<area>/` |
| **Template** | A page skeleton with slots and no data: PageLayout, DetailPageLayout | `libs/ui/src/components/templates/<name>/` |
| **Page** | A route: loads data, picks a template, fills its slots | `apps/<app>/src/pages/`, or the feature's page component |

Four **kits** keep their own folders next to the levels, because each has its own rule and source: `motion/` (beui motion primitives, below the atoms; Button, Switch and Tabs reach the app through atom shims), `agents/` and `chat/` (the agent UI kit, `.claude/rules/agents-kit.md`), and `glass/` (shader grounds, the `build-shader` skill).

**Import direction is lint-enforced** (`no-restricted-imports` overrides in `.oxlintrc.json`): motion imports atoms at most, an atom imports no molecule, a molecule no organism, an organism no template, and no level imports `agents/` or `chat/`. Nothing in `libs/ui` imports app code (`@/…`). Stories and tests may compose anything.

**Vendor installs:** the shadcn CLI (`-c apps/web`) writes primitives into `atoms/` through the `ui` alias. A beui motion component goes into `motion/<name>/base.tsx` with an `index.ts`, and the motion barrel exports it.

Data flows down. Only pages and feature organisms call the feature's query hooks (`features/<feature>/api/*.queries.ts`). Atoms, molecules and templates take props: they never fetch, read the route or know the domain.

## Before creating a component

1. **Search first** for components, hooks and helpers: `libs/ui/src/components`, then `apps/<app>/src/components`, then the feature folder and its `api/` hooks. Extending an existing component with a prop or a variant beats adding a new one.
2. **Create one only when** it's used in two places now, or it has its own state or behavior worth testing alone, or its parent is past about 200 lines and the piece has a clear name. Otherwise keep it as JSX in the parent.
3. **Nothing speculative:** no "Base", "Generic" or wrapper components, no props or variants without a caller. Add a prop when the second caller needs it.
4. **Promote, don't copy:** when another app or feature needs an app-level component, move it to `libs/ui` and turn the original into a re-export (as `apps/web/src/components/empty-state` does). Never fork a `libs/ui` component into an app.
5. **One folder per component** from molecule up in `libs/ui` and `apps/*/src/components`: `<name>/<name>.tsx`, `index.ts`, and `<name>.test.tsx` when it has behavior. Inside a feature folder, follow its layout.

## React practices

- Function components with a `<Name>Props` type. Let TypeScript infer return types (repo rule 1).
- Compose with `children` and slot props before adding booleans. More than about three booleans that change the layout means split the component, or use one `variant` prop.
- Variants use `cva`, classes merge with `cn` from `@bluefyn/ui-utils`, like the primitives in `libs/ui/src/components/atoms`. Style with Tailwind classes and the theme tokens: no inline style objects, no hard-coded colors.
- Atoms accept `className` and pass the remaining native props through, so callers can place them.
- State lives in the lowest common owner. Derive values during render instead of syncing state in `useEffect`. Server data stays in the query hooks; don't copy it into `useState`.
- `useEffect` only syncs with things outside React (subscriptions, DOM APIs, timers).
- `useMemo`, `useCallback` and `memo` only for a measured cost or an identity a child or hook depends on.
- List keys are stable ids, never the array index for lists that change.
- Accessible by default: real `button` and `a` elements, labels on inputs, Radix primitives for overlays, visible focus.
- Tests use Testing Library and check what the user sees and does, not internals. A `libs/ui` primitive that gains a variant gets it in its story in `__stories__/`.

## Before finishing

List the components you added or changed, each with its level and home. Inline any new one that has a single caller and no behavior of its own, and delete any duplicate you made.
