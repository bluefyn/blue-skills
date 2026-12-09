---
name: how
description: Explain how part of this codebase works, such as a subsystem, a runtime flow, or where something lives and which layer owns it, the way a senior engineer would explain it to someone new to that area, with file:line references and a diagram where the flow needs one. Manual only. Run it with /blue:how and a question.
argument-hint: "What do you want explained?"
disable-model-invocation: true
---

# How

> Adapted for this repo on 2026-10-29 from `cursor/plugins` (`pstack/skills/how`, commit ce649c0), MIT, © 2026 Lauren Tan. The license is in `LICENSE` next to this file. Changes: Claude Code's Agent tool instead of Cursor's Task tool and model rules, Opus for every agent, this repo's evidence and large-doc rules, and no `why` skill. It is not in `skills-lock.json`, so `npx skills update` leaves it alone. Edit it here.

Answer a "how does X work?" question about this repo. The answer should give the reader a working mental model of the area without walking through the code line by line. It goes in the chat, and nothing is written to the repo.

Every agent here is read-only, runs on Opus (`model: "opus"`) and starts from the code, which is the source of truth.

## 1. Pick the path

Take the question from the command's argument. If it's ambiguous, state how you read it in one line and go on; the user can redirect.

- **Simple:** one module, a small utility, or a narrow question ("how does `triage.mjs` pick the tier?"). Spawn one explainer (`subagent_type: "general-purpose"`) with `references/explainer-prompt.md`, without its explorer findings section. On this path the explainer explores and explains in one pass. Go to step 4.
- **Complex:** a subsystem across several files or services, a cross-cutting feature, or an architectural overview. Go to step 2.

When in doubt, take the simple path.

## 2. Explore (complex only)

Split the question into 2 to 4 angles, each a distinct slice of the subsystem (for example: entry points and triggers, the data model, the processing pipeline, the outputs and their consumers). Spawn every explorer in one message (`subagent_type: "Explore"`), each with `references/explorer-prompt.md` and its angle filled in.

## 3. Synthesize (complex only)

When every explorer has returned, spawn one explainer (`subagent_type: "general-purpose"`) with `references/explainer-prompt.md` and all their findings filled in.

## 4. Present

Show the explainer's answer. Light edits for clarity or for context from this conversation are fine; don't rewrite it. Spot-check one or two of its file:line references before you show it. If one is wrong, fix it, and say what you corrected.

## Output

The sections from `references/explainer-prompt.md`, dropping any that don't apply: Overview, Key concepts, How it works, Where things live, Gotchas, and Open questions when something couldn't be traced.
