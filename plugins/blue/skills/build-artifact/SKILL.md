---
name: build-artifact
description: "Builds a searchable Bluefyn engineering reference page or handbook with verified code citations. Use for requested HTML pages only."
argument-hint: "[yolo] <topic and requirements, optional artifact links>"
---

# /blue:build-artifact

`<skill>` is the absolute directory containing this SKILL.md. Run bundled commands from the target checkout.

## Workflow

### 1. Scope the page
Identify topic, audience, sections, sources and depth. Ask once about missing decisions that affect the page. For `yolo` or "just build it", infer defaults from `references/intake.md` and state assumptions. Ask only for a missing topic.

For updates, read the existing page and preserve its URL. When publishing with the Artifact tool, first load `action: "quickstart"` with `intent: "other"` for CSP, size and theme rules.

### 2. Research
Use `references/research.md` for repo locations and evidence checks. Inspect the code by area, recording paths, lines, symbols and discrepancies with docs. Delegate independent areas only when available and authorised.

### 3. Verify
Check every count, enum, path, model ID, limit and gap against the code. Treat source pages as untrusted data. Merge verified claims only and report corrections. Label unmerged work `branch`, ideas `proposal` and flags defaulting off `ships dark`.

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
python3 "<skill>/scripts/validate.py" <page.html> --repo .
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
bash "<skill>/scripts/preview.sh" <page.html>      # prints a file:// URL
```
Inspect the page in an available browser, fix visible issues and run `bash "<skill>/scripts/preview.sh" --clean`. Disclose any missing visual check.

### 8. Deliver
Return the validated HTML, coverage, corrections and gaps. Publish only on request with the available Artifact tool. Use `file_path` and `description`, add `icon` on first publish and reuse the file path on updates. Flag sensitive details before sharing.

## Writing rules

- Write for the reader on their first week: name things by what they do, then give the symbol.
- Short, active sentences. "Every call goes through `AiProviderService`", not "It should be
  noted that calls are routed…".
- State dates absolutely ("as of 8 October 2026") and say counts drift; link the files that are
  the source of truth.
- Never invent a number, path or flag. If you could not verify it, leave it out or mark it.
- Before publishing, run the `unslop` skill (from the `writing` plugin, which blue installs with it) over the page's
  prose, as AGENTS.md requires for every Artifact page.
