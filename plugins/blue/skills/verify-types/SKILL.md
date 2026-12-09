---
name: verify-types
description: Fix failures of the pre-merge type gate, `pnpm verify:types` (oxlint on the whole repo, tsc on every project the branch changes), with the smallest change that keeps behavior. Use when that gate fails, after a large refactor, or when the user says "verify types", "fix lint" or "fix type errors".
---

# Verify types

The gate is one command. It's done when it exits 0.

```bash
pnpm verify:types                       # base origin/main
bash scripts/verify-types.sh <base-ref> # stacked PRs, or a BLUE run's state.base
```

It runs oxlint on the whole repo, then `tsc --noEmit` on each `tsconfig.{app,lib,spec,storybook}.json` of the projects the branch changes, uncommitted files included.

## Fixing what fails

Fix the code with the smallest change that keeps behavior:

1. **Delete dead code** the gate names: an unused import, variable or prop, an unreachable line.
2. **Give the precise type** instead of `any`: `unknown`, the model class in `Model.create(data as Model)`, the enum or union type the value really has.
3. **Prefix with `_`** a parameter a signature must keep.
4. **Disable one line** with `// oxlint-disable-next-line <rule> -- <reason>` only when the code is right and the rule can't see why (a Vite `?url` import, a value Radix sets at runtime).

Never:

- Turn a rule off, add an ignore pattern or an override to make the gate pass. Changing `.oxlintrc.json` is its own change the user approves.
- Silence tsc with `as any`, `@ts-ignore`, `@ts-expect-error` or a non-null `!`.
- Change behavior to satisfy a rule. When the only fix changes what the code does, because the rule found a real bug, stop: show the line, what the fix would change, and ask.
- Touch lines the gate didn't name: no drive-by refactors or reformatting.

The repo rules still apply: custom error classes (rule 4), `LoggerService` instead of `console` (rule 15), no explicit return types (rule 1). Spreads that copy a collection on purpose (`[...set]` while the loop mutates it) become `Array.from(set)`, not a bare iteration.

`node_modules/.bin/oxlint --fix <files>` applies oxlint's safe fixes. Review its diff like your own: it once removed `role="list"`, which Safari needs on Tailwind lists.

## Report

Run the gate again after each batch of fixes, until it exits 0. Then report the rules fixed with counts, the files touched, and anything you stopped on for the user to decide.
