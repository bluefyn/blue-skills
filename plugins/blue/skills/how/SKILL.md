---
name: how
description: "Explains a code path, subsystem or ownership question in chat with verified file and line references."
argument-hint: "What do you want explained?"
---

# How

> Adapted from `cursor/plugins`, `pstack/skills/how`, ce649c0. MIT © 2026 Lauren Tan. See `LICENSE`.

Answer the codebase question in chat, read-only. For one module or a narrow question, trace it directly and cite the relevant `path:line`.

For a cross-service flow, trace the entry point, data changes, decisions and consumers. Use `references/explorer-prompt.md` for independent slices when delegation is available and permitted. Resolve conflicting claims against the actual code. Use `references/explainer-prompt.md` to synthesize only the sections that help the reader. Include a diagram when it clarifies a handoff.

Verify cited locations. Identify stale documentation or unconfirmed links explicitly.
