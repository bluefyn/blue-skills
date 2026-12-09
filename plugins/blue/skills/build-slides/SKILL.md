---
name: build-slides
description: Build a Bluefyn-branded presentation deck on one topic (a feature, a design, a roadmap, an incident, a launch, part of the platform) as a Claude artifact, in the same design system as /blue:build-artifact, with every number and claim checked against the repo. Use only when someone runs /blue:build-slides or explicitly asks for Bluefyn slides, a deck or a presentation, or to turn a spec, doc or artifact page into one. "yolo", "no questions" or "just build it" skips the scoping questions. Not for .pptx or Google Slides files, product UI, or sales and marketing material.
argument-hint: "[yolo] <topic, audience, length, optional sources (spec path, artifact link)>"
---

# /blue:build-slides

Turns one topic into a deck you can present from the browser: a single HTML page with 16:9 slides
on the Bluefyn 2026 brand (paper and ink, Bluefyn blue as the one accent, the one-colour logo),
published as a private Claude artifact. It shares its design system and its page checks with
`/blue:build-artifact`: a reference page is for finding things, a deck is for telling them in order.

A deck has one job: the audience leaves knowing one thing they didn't, or ready to make one
decision. Everything below serves that: **a story** (titles that read as an argument), **one idea
per slide**, and **trust** (every number checked against the code, the detail in speaker notes).

## Workflow

### 0. Intake: interview or yolo
Turn the request into a deck spec:

```
topic:     what the deck is about, in the audience's words
goal:      explain | decide | roadmap | update        (sets the story, references/slides.md)
audience:  engineers | product and ops | leadership | clients
length:    slides and minutes (default 10 to 14 slides, about 15 minutes)
sources:   start from code | a spec or doc path | an artifact link | a branch
theme:     system (default: light unless the viewer's system is dark) | light | dark
title:     the deck's claim, not its topic ("Bots do the busywork", not "Bots")
```

- **Interview (default).** Ask only what the request leaves open, in one `AskUserQuestion` call
  of at most four questions (goal, audience, length, sources; add the theme only when the request
  mentions one, such as a dark room or a projector), recommended option first. Then post
  the outline (step 2) and start building in the same turn.
- **Yolo**: `/blue:build-slides yolo <requirements>`, or "no questions", "just build it". Ask nothing.
  Take every field the request gives, and fill only the ones it leaves open with the defaults: goal
  explain, audience engineers, 12 slides, sources from code, theme system. State the spec in one
  line.

To update a deck published earlier, read it with `Artifact action: "read"` and build on it, and
publish with its `url` (step 7) so the link stays the same.

### 1. Start the artifact correctly
Call the Artifact tool with `action: "quickstart"`, `intent: "other"` for the page contract (CSP,
theme, size and title rules). The deck is an ordinary page; don't start from the Slides artifact
type, which has no Bluefyn design system. If someone needs a .pptx, say the deck prints to PDF
(step 7) and offer the `pptx` skill for an editable file.

### 2. Write the story before any slide
Write the slide titles first, as full sentences that state each slide's point. Read only the
titles in order: they must make the argument on their own. Use the story for the deck's goal from
`references/slides.md`, and post the outline in one message (title, the slide titles, the sources
you'll check) before you build. Don't wait for approval; the user can interrupt.

### 3. Research and verify
Facts come from the code, as in `/blue:build-artifact`; its `references/research.md` has the agent
briefs and the untrusted-source policy.

- From a spec, doc or artifact: read it, then spot-check every number, name and status in it
  against the repo (`grep`, `git show origin/main:<path>`). Specs drift; say what you corrected.
- From code: launch 2 or 3 `Explore` agents on `model: "opus"` in one message, one slice each.
- Mark what isn't on main: a `branch` pill for unmerged work, a `proposal` pill for ideas.

### 4. Build from the template
Copy `assets/deck.html` to your scratchpad and replace the example slides. Keep the token block,
the brand symbols, the controls and the script.

- One `<section class="slide <layout>" data-title="…">` per slide, with the layout from the
  catalog in `references/slides.md`. `data-title` names the slide in the overview, the counter and
  for screen readers.
- One idea per slide, at most about 40 words on it. What you would say goes in
  `<aside class="notes">`; press N to see it while presenting.
- Link evidence with `<a data-p="path/in/repo" data-l="54-85">`; the deck builds the GitHub URL on
  `main` (`data-ref="<branch>"` for branch-only work), as in `/blue:build-artifact`.
- Diagrams are Mermaid source in `<figure class="mmd" data-label="…">`: flows, sequences, states,
  entity relations and more, laid out by the library and coloured from the deck's tokens in both
  themes. Mark the one thing the slide is about with `:::hl` on a node and `==>` on an edge. Table
  columns go in schema cards (`.schema`). `references/slides.md` (Diagrams and schemas) has the
  rules; `artifact-diagramming` says what is worth drawing.
- Give the page a two-to-four-word `<title>`; the slide footers repeat it.
- Set the starting theme in the script's config: `var THEME = 'system'`, `'light'` or `'dark'`.
  Viewers pick light, dark or system in the dock (T cycles them), and their pick is remembered.

### 5. Validate
```bash
git fetch origin
python3 ${CLAUDE_PLUGIN_ROOT}/skills/build-slides/scripts/validate.py <deck.html> --repo .
```
It runs `/blue:build-artifact`'s page checks (contract, both themes, no colour literals outside the
token blocks, the logo against `brand-geometry.ts`, house style, evidence links on `origin`, script
syntax), then the deck's own: a valid `THEME`; every slide has a `data-title`, a heading unless it
is a statement or a quote, at most 60 words, lists of at most six items, tables of at most eight
rows, and code blocks that fit the canvas (12 lines; 56 characters a line in a split, 100 at full
width); every diagram has one Mermaid source, a `data-label`, no colours or init directive of its own,
and the deck loads a pinned Mermaid build. Fix every error; read every warning. It can't parse
Mermaid, so a diagram with a syntax error shows as a dashed error box with its source: step 6 is
where you see it.

### 6. Look once
```bash
bash ${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/preview.sh <deck.html>      # writes tmp/artifact-preview.html
cd tmp && python3 -m http.server 4719 --bind 127.0.0.1                 # in the background
```
Open `http://127.0.0.1:4719/artifact-preview.html#1` in the built-in browser pane. The pane shows
`file://` pages as a static snapshot, so serve the copy: paging by `#n`, the page tools and the
diagram library all need it. Take one screenshot of the title slide, one of each diagram slide and
one of the overview (press O), then switch the theme in the dock and look at the diagrams again.
Fix what is broken, stop the server and run `preview.sh --clean`.

### 7. Publish and report
Publish with the Artifact tool: `file_path`, a one-sentence `description`, and `icon: "slides"` on
the first publish only. Republish the same path to update the same URL. To update a deck from an
earlier conversation, pass its `url` (the link the user gave, or one from `action: "list"`):
without it the publish makes a new artifact and the old link stops changing.

Report the link, the slide count and running time, the corrections you found while verifying, and
how to present it: the keys and the dock in `references/slides.md` (Controls and print). Printing
the deck page (opened on its own) gives one slide per PDF page.

## Writing rules

- Titles are sentences that state the point, in sentence case: "Every tool call checks the bot's
  grants", not "Security". A statement slide carries one sentence.
- Name things by what they do, then give the symbol. Numbers inline with their unit and date
  ("12 tools as of 26 November 2026").
- Never invent a number, path or flag. If you couldn't verify it, leave it out or mark it.
- Before publishing, run the `unslop` skill (from the `writing` plugin, which blue installs with it) over the slide
  text and the notes.

## Files

- `assets/deck.html`: the deck shell, with one example of every layout. Start here.
- `references/slides.md`: stories per goal, the layout catalog, the type scale, the controls and
  the anti-patterns.
- `scripts/validate.py`: pre-publish checks; imports the page checks from
  `${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/validate.py`.
- Shared with `/blue:build-artifact`: `references/design-system.md` (tokens and principles),
  `references/research.md` (agent briefs) and `scripts/preview.sh`.
