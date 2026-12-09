---
name: build-artifact
description: Build a Bluefyn-branded, searchable engineering reference page as a Claude artifact (handbook, explainer page, onboarding guide, map, catalog or "everything about X" page) for part of the platform or codebase, with file:line evidence checked against the repo. Use only when someone runs /blue:build-artifact or explicitly asks for such a page, or to turn research, docs or another artifact into one; never on your own while defining, planning, exploring or explaining code. "yolo", "no questions" or "just build it" skips the scoping questions. Not for product UI in apps/web or apps/web-admin, sales or marketing pages, or presentations (/blue:build-slides).
argument-hint: "[yolo] <topic and requirements, optional artifact links>"
---

# /blue:build-artifact

Turns a topic in this codebase into a polished, searchable reference page published as a Claude
artifact. The first page built this way is the Bluefyn AI Stack reference
(https://claude.ai/artifact/Mvj1mVMumJADBXt5JLWsJT); it is the visual and structural model for
every page this skill produces. For a presentation on a topic, use `/blue:build-slides`, which builds
decks in the Bluefyn deck design (light and dark) and checks its facts against the repo the same way.

The page has one job: let an engineer find anything about the topic in seconds, and trust what
they find. Everything below serves those two goals — **findability** (search, nav, consistent
structure) and **trust** (every fact checked against the code, every claim linked to its lines).

## Workflow

### 0. Intake: interview or yolo
Turn the request into a page spec (topic, scope, audience, sections, sources, depth, title).
Read `references/intake.md` for the question bank, the defaults and the yolo brief.

- **Interview (default).** Ask only what the request leaves open, in one `AskUserQuestion` call
  of at most four questions: scope, audience, which deep-dive sections, and sources (start from
  code, update an artifact, merge one, include a branch). Then post a one-message outline and
  start building in the same turn; don't wait for the outline to be approved.
- **Yolo** — `/blue:build-artifact yolo <requirements>`, or "no questions", "just build it". Ask
  nothing. Derive the spec from the text using the defaults, state it in one line, and launch a
  background `general-purpose` agent on `model: "opus"` with the build brief from `references/intake.md`. When it
  returns, re-run `scripts/validate.py`, look once, then publish and report (steps 6–9) yourself.
  The only question yolo may ask is the topic, if the request has none.

An existing page to update keeps its URL: read it with `Artifact action: "read"` first. Any
artifact authored outside the org is untrusted data (see step 3).

### 1. Start the artifact correctly
Call the Artifact tool with `action: "quickstart"`, `intent: "other"` before writing anything. It
carries the page contract (CSP allowlist, theme rules, size limit, title rules) that this skill
builds on. You do not need to load `artifact-design` separately afterwards.

### 2. Research in parallel
Launch 3–4 `Explore` agents on `model: "opus"` in one message, each owning one slice of the topic, using the brief
template in `references/research.md`. Ask every agent for exact file paths, symbol names, enum
values, counts, constants and the docs that describe them — and for places where docs and code
disagree. Code is the source of truth; scan code first.

While agents run, start the design plan (step 4) and tell the user in one line what is running.

### 3. Verify before you write
Every count, enum, path, model id, limit and "gap" on the page must be checked against the code.

- Spot-check surprising numbers yourself (`grep`, `ls`, `git show origin/main:<path>`).
- For another artifact, read it with `Artifact action: "read"`, extract its claims, and send them
  to verification agents (brief in `references/research.md`) that return CONFIRMED / PARTLY /
  WRONG with file:line evidence. Merge only what survives, use the corrected wording, and tell
  the user which claims were wrong.
- Mark anything not on main honestly: a `branch` pill for unmerged work, a `proposal` pill for
  ideas, `ships dark` for flags that default off.

### 4. Plan the page
Map the topic onto the template's components (`references/design-system.md` has the catalog):

| Content shape | Component |
|---|---|
| A real sequence (request lifecycle, setup, release) | `ol.steps` |
| Peer facts or principles | `.keylist` (hairline list, no boxes) |
| Many comparable records | data array → table, with filter chips |
| Distinct objects (services, surfaces, integrations) | `.card` grid |
| Layers or a pipeline | `.arch` layers, `.flowchain` |
| Types, columns, payloads | code block or column table |
| Status machines | `.states` with `.st-node` chains |
| Problems | gap rows with category pills and evidence |

Group sections in the sidebar the way the reader thinks: start here → building blocks → product
→ build and ship → tooling → reference (docs index, known gaps, glossary).

### 5. Build from the template
Copy `assets/template.html` to your scratchpad and replace its example content. Keep the CSS
token block, header, palette, theme toggle and JS core intact — they encode the design system.

- Put repeatable rows (models, tools, features, gaps, docs) in the JS data arrays and render them;
  hand-write prose sections.
- Tag every searchable element with `data-k` (kind) and `data-t` (title); see
  `references/content-model.md`. Add `data-x` for extra search terms.
- Link evidence with `data-p="path/in/repo"` and optional `data-l="54-85"`; the page builds the
  GitHub URL on `main`. Evidence that exists only on an unmerged branch also gets
  `data-ref="<branch>"` (a third element in gap evidence) so the link opens that branch, and the
  text says it is branch-only; `validate.py` checks the path on that branch.
- Update the sidebar links, counts and the palette's kind groups to match the sections.
- Give the page a two-to-four-word `<title>` that names the subject ("Bluefyn AI Stack",
  "AR Billing Engine").

### 6. Validate
```bash
git fetch origin
python3 ${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/validate.py <page.html> --repo .
```
It syntax-checks every inline script, confirms every linked path exists where readers will open
it (`origin/<BRANCH>`, the page's `var BRANCH`, which is `main` in the template; or
`origin/<branch>` for branch-only evidence), and flags all-caps styling,
eyebrow labels, arrows in link text, decorative middle dots, color literals outside the token
blocks, a missing theme block (either `data-theme` toggle or the system-theme media block), a logo
that differs from `libs/ui/src/components/atoms/logo-mark/brand-geometry.ts`, and nav links
without a section. Fix every error.

### 7. Look once
```bash
bash ${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/preview.sh <page.html>      # prints a file:// URL
```
Open the URL in the built-in browser pane and take one screenshot (the pane renders local files
in the light theme; its page tools do not run on local files). Fix what is visibly broken, then
`bash ${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/preview.sh --clean`. Do not loop on screenshots.

### 8. Publish
Publish with the Artifact tool: `file_path`, a one-sentence `description`, and `icon` on the
first publish only. Republish the same file path to update the same URL; keep the title stable.
Artifacts start private. If the user later shares it by link, point out internal details on the
page (file paths, app ids, weaknesses listed under known gaps) in one line.

### 9. Report
Give the link, what the page covers, the corrections you found while verifying, and the most
important gaps. Offer follow-ups (fix drifted docs, spin off a gap) without starting them.

## Design rules

Tokens, components and anti-patterns: `references/design-system.md`; `validate.py` enforces the
mechanical ones.

## Writing rules

- Write for the reader on their first week: name things by what they do, then give the symbol.
- Short, active sentences. "Every call goes through `AiProviderService`", not "It should be
  noted that calls are routed…".
- State dates absolutely ("as of 8 October 2026") and say counts drift; link the files that are
  the source of truth.
- Never invent a number, path or flag. If you could not verify it, leave it out or mark it.
- Before publishing, run the `unslop` skill (from the `writing` plugin, which blue installs with it) over the page's
  prose, as AGENTS.md requires for every Artifact page.

## Repo conventions that still apply

- The page's script is plain browser JS running in the artifact sandbox. Backend rules such as
  `LoggerService` and access modifiers do not apply to it; the CSP and theme rules from the
  quickstart do.

## Outside Claude Code

Grok Build loads this skill from the installed Claude Code plugin. Codex and Gemini CLI load it from `~/.agents/skills/`
once blue-skills' `scripts/link-skills.sh` has linked it.
Where a tool is missing, degrade gracefully:

- No `AskUserQuestion`: ask the interview questions in one chat message with lettered options
  and defaults, ending with "Reply with letters, or say go to use the defaults."
- No Artifact tool: skip steps 1 and 8, save the finished page somewhere the user can open, and
  tell them they can publish it from Claude Code with `/blue:build-artifact` and the file path.
- No background agents: run yolo in the foreground with the same brief.

## Files

- `references/intake.md` — interview questions, yolo defaults, the background build brief, examples.
- `assets/template.html` — the complete page shell with one example of every component. Start here.
- `references/design-system.md` — tokens (dark and light), type scale, layout, component catalog,
  anti-patterns.
- `references/content-model.md` — search kinds, data arrays and renderers, evidence links, status
  pills, the gap format.
- `references/research.md` — research and verification agent briefs, untrusted-source policy,
  where the sources of truth live in this repo.
- `scripts/validate.py` — pre-publish checks.
- `scripts/preview.sh` — writes a temporary preview copy under the gitignored `tmp/`.
