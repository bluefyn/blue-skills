---
name: build-slides
description: Build a Bluefyn presentation deck on one engineering topic (a feature, a design, a roadmap, an incident, a launch, part of the platform) as 16:9 slides in the Bluefyn deck design, light and dark, with every number and claim checked against the repo. It writes an HTML deck to present, a PDF to share and a contact sheet, and checks that every slide fits. Use only when someone runs /blue:build-slides or explicitly asks for Bluefyn slides, a deck or a presentation about the platform or the code, or to turn a spec, doc or artifact page into one. "yolo", "no questions" or "just build it" skips the scoping questions. Not for .pptx or Google Slides files, product UI, or sales and marketing material.
argument-hint: "[yolo] <topic, audience, length, optional sources (spec path, artifact link)>"
---

# /blue:build-slides

Turns one topic into a deck in the Bluefyn deck design: navy title and closing slides, paper (light) or ink
(dark) slides, Geist, the logo and the brand drawings. Every Bluefyn deck is built by the same engine, so an
engineering deck looks like every other deck the company sends. `scripts/deck.py` builds the slides from a content
file; your work is the story, the facts and the words.

A deck has one job: the audience leaves knowing one thing they didn't, or ready to make one decision.
Everything below serves that: **a story** (titles that read as an argument), **one idea per slide**, and
**trust** (every number checked against the code, the detail in speaker notes).

## Workflow

### 0. Intake: interview or yolo
Turn the request into a deck spec:

```
topic:     what the deck is about, in the audience's words
goal:      explain | decide | roadmap | update
audience:  engineers | product and ops | leadership | clients
length:    slides and minutes (default 8 to 12 slides, about 15 minutes)
sources:   start from code | a spec or doc path | an artifact link | a branch
mode:      light | dark | both (default both)
title:     the deck's claim, not its topic ("Bots do the busywork", not "Bots")
```

- **Interview (default).** Ask only what the request leaves open, in one `AskUserQuestion` call of at most four
  questions (goal, audience, length, sources), recommended option first. Then post the outline (step 1) and
  start building in the same turn.
- **Yolo**: `/blue:build-slides yolo <requirements>`, or "no questions", "just build it". Ask nothing. Take
  every field the request gives and fill the rest with the defaults: goal explain, audience engineers, 10 slides,
  sources from code, mode both. State the spec in one line.

### 1. Write the story before any slide
Write the slide titles first, as full sentences that state each slide's point. Read only the titles in order:
they must make the argument on their own. Post the outline in one message (title, the slide titles, the sources
you'll check) before you build. Don't wait for approval; the user can interrupt.

| Goal | Story | Typical length |
|---|---|---|
| **Explain** a system or feature | title, the problem it solves (statement), the answer in one sentence (statement), how it works (flow, then two to four points or code slides), what it changes (numbers), the limits and known gaps, where to read more | 10 to 14 |
| **Decide** between options | title, the decision and its deadline (statement), what we need from the choice (points), the options (compare), the cost of each (table), the recommendation and its risks, the ask | 7 to 10 |
| **Roadmap** a project | title, where we are (numbers), the goal (statement), the phases (roadmap), one slide per phase (points, each phase shippable), risks and open questions, the ask | 8 to 12 |
| **Update** on work in flight | title, the headline (statement), what shipped (points), the numbers, what slipped and why, what's next (roadmap), the ask | 6 to 9 |

Use a section slide only when the deck has three or more parts. End on the ask or the one thing to remember
(the `close` layout), never on "Questions?".

### 2. Research and verify
Facts come from the code, as in `/blue:build-artifact`; its `references/research.md` has the agent briefs and
the untrusted-source policy.

- From a spec, doc or artifact: read it, then spot-check every number, name and status in it against the repo
  (`grep`, `git show origin/main:<path>`). Specs drift; say what you corrected.
- From code: launch 2 or 3 `Explore` agents on `model: "opus"` in one message, one slice each.
- Say what isn't on main: "on branch x" or "proposed" in the slide text, never a claim that it shipped.
- A `code` slide quotes the code as it is on main, with its `path:lines` in `file`.

### 3. Write the content file
One JSON file; `examples/blue-lifecycle/deck.json` is a complete engineering deck to copy the shape of. List the
layouts and their fields with:

```bash
python3 ${CLAUDE_PLUGIN_ROOT}/skills/build-slides/scripts/deck.py layouts
```

The engineering layouts: `flow` (a path through boxes with labelled arrows; `accent` marks the one the slide is
about), `code` (up to 14 lines, with `file` as `path:lines`), `table` (up to seven rows) and `roadmap` (phases
marked `done`, `now`, `next` or `later`). The rest: `title`, `section`, `statement`, `numbers`, `points`, `steps`,
`compare`, `graphic`, `image`, `quote`, `close`. Put what you would say, and the evidence behind a slide
(`path:line`, PR numbers), in the slide's `notes`: press N while presenting to see them.

### 4. Build and fix
```bash
python3 ${CLAUDE_PLUGIN_ROOT}/skills/build-slides/scripts/deck.py build deck.json --out <folder> --mode both
```
It writes `<name>-light.pdf` and `<name>-dark.pdf` (one page per slide), the matching `.html` decks to present
(arrow keys, space, Home and End, N for notes, `#5` opens slide 5) and a `-sheet.png` of every slide. A
`problem:` line means the deck isn't ready: a slide whose text runs past it, a title over three lines, something
too wide for its space, or copy the house style leaves out (dashes as punctuation, dot separators, arrows,
exclamation points, all-caps labels). Fix the content and build again until the report is clean.

### 5. Look once
Open the contact sheets (Read the PNGs) for both modes. Check that each title states a point, that no two slides
make the same point, that each flow and table is readable at a glance, and that the one accent on each slide marks
the thing the slide is about. Fix what is wrong and build again.

### 6. Share and report
Give the PDF to share and the HTML to present. To share a link instead, publish the `.html` as a private Claude
artifact with the Artifact tool (`file_path`, a one-sentence `description`, `icon: "slides"` on the first
publish); it is self-contained. Republish the same path to update the same link.

Report the files or the link, the slide count and running time, the corrections you found while verifying, and
how to present it (the keys above).

## Writing rules

- Titles are sentences that state the point, in sentence case: "Every tool call checks the bot's grants", not
  "Security". A statement slide carries one sentence.
- Name things by what they do, then give the symbol. Numbers inline with their unit and date ("12 tools as of
  26 November 2026").
- Never invent a number, path or flag. If you couldn't verify it, leave it out or mark it.
- At most about 40 words on a slide; the rest goes in `notes`.
- Before you share it, run the `unslop` skill (from the `writing` plugin, which blue installs with it) over the
  slide text and the notes.

## Files

- `scripts/deck.py`: the Bluefyn deck engine, the same file every Bluefyn deck skill uses (blue-skills' tests
  check that the copies are identical; change them together).
- `scripts/brand.py` and `assets/`: the brand's colors, Geist, the logo and the drawings the engine draws with,
  kept identical to the brand's master copy.
- `examples/blue-lifecycle/deck.json`: an engineering deck about BLUE, built from facts in this plugin.
