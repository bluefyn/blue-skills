# Intake: interview or yolo

Every run starts by turning the request into a **page spec**. There are two ways to get one.

| Mode | When | Who builds |
|---|---|---|
| **Interview** (default) | Anything not explicitly marked yolo | This session, after one round of questions |
| **Yolo** | The request says `yolo`, `--yolo`, "no questions", "just build it", "don't ask" | Use the defaults below |

The page spec is the same in both modes:

```
topic:      what the page is about, in the reader's words
scope:      whole subsystem | one flow in depth | onboarding path | catalog
audience:   new engineer shipping here | senior engineers and reviewers | product and ops | leadership
sections:   always: overview, architecture, docs index, glossary
            optional: schemas, catalog, how to ship, known gaps, prompt or code examples
sources:    start from code | update <artifact url> | merge <url or doc> | include branch <name>
depth:      full reference (default) | quick overview
title:      2–4 words naming the subject
```

## Interview mode

Ask once, then build. The goal is to remove real ambiguity, not to make the user fill in a form.

1. **Skip what the request already answers.** If the user named the topic, the audience and the
   sources, ask nothing and go straight to the outline.
2. **Ask the rest in a single `AskUserQuestion` call** (at most 4 questions, 2–4 options each,
   recommended option first with "(Recommended)" in its label). Tailor option labels to the
   topic; the bank below is a starting point.
3. **Ask a second round only when an answer is blocking**, e.g. the user chose "Update an existing
   artifact" without giving its link.
4. **Post the outline and start in the same turn.** One short message: title, sections, the
   research slices you are launching. Don't wait for approval of the outline; the user can
   interrupt.

### Question bank

**Scope** (single select). "What should the <topic> page cover?"
- Whole subsystem, end to end (Recommended): architecture, building blocks, features, how to ship.
- One flow in depth: a single pipeline from trigger to result, with its schemas and failure modes.
- Onboarding path: what a new engineer reads, runs and ships in their first week.
- Catalog: an inventory (features, tools, models, endpoints) with filters and search.

**Audience** (single select). "Who is the main reader?"
- New engineer shipping in this area (Recommended)
- Senior engineers and reviewers: denser, gaps and invariants first.
- Product and ops: what it does and where it breaks, light on code.
- Leadership: one-screen summary plus risks.

**Sections** (multi select). "Which deep-dive sections should it include?" Overview,
architecture, docs index and glossary are always in.
- Schemas and data model
- Known gaps, verified with file:line evidence
- How to ship, end to end
- Catalog of features, tools or models

**Sources** (single select). "Anything to start from?"
- Start fresh from the code (Recommended)
- Update an existing artifact (paste its link)
- Merge another artifact or doc (paste its link; it will be verified, not copied)
- Include work on an unmerged branch (name it)

When the session has no `AskUserQuestion` tool (Codex, Gemini CLI), ask the same questions in one
chat message with lettered options and the defaults marked, and end with: "Reply with letters,
or say go to use the defaults."

## Yolo mode

Build without asking. Speed comes from skipping questions, never from skipping verification or
validation.

1. **Derive the spec from the request text.** Use the defaults for anything unstated: whole
   subsystem, new-engineer audience, every optional section that the topic supports, full depth,
   start from code. Treat any artifact link as "merge and verify" unless the request says
   "update". If the topic itself is missing, that is the one thing worth asking.
2. **State the spec in one line** so the user can correct it during the build, e.g.
   "Building *AR Billing Engine*: whole subsystem for new engineers, with schemas, gaps and how
   to ship."
