---
name: build-deck
description: Build a Bluefyn deck for marketing and sales, such as a pitch, a sales or customer deck, a launch or partner deck, or a board or investor update, as 16:9 slides in the brand book (navy title and close, paper or dark slides, Geist, the cube of records and the other brand drawings). It writes an HTML deck to present from the browser, a PDF to send and a contact sheet to review, and checks that every slide fits. Use it whenever someone asks for a Bluefyn deck, slides, a pitch or a presentation for customers, prospects, partners, investors or a launch, or wants notes, a one pager or a document turned into one. Not for engineering decks about the codebase, and not for .pptx or Google Slides files.
argument-hint: "<who it's for, what it should get them to do, and the notes, doc or one pager to build from>"
---

# Build a Bluefyn deck

A deck has one job: the audience leaves ready to do one thing, such as book the call, sign, approve the budget
or try the launch. Every slide serves that: **a story** (titles that read as an argument), **one idea per
slide**, and **proof** (every number from the material the person gave you).

The design is already decided. `scripts/deck.py` builds every slide from a content file, in the brand book's
colors, Geist, the logo and the brand drawings, the same way the build-one-pager skill builds a one pager. Your
work is the story and the words: decide what goes on each slide, write the content file, build, look at the
result and fix what doesn't fit. Don't hand-write the HTML for a normal request: a deck laid out from scratch
drifts from the brand.

## Read first

1. design `SKILL.md` and `references/brand.md`: colors, Geist, the logo, the leave-out list and the review
   points. Once per session.
2. `references/content-schema.md` (next to this file): the layouts, their fields and what fits.
3. `examples/acme/deck.json`: a complete deck for a made-up company. Copy its shape, not its words.

## Workflow

### 1. Intake

Turn the request into a brief:

```
audience:  prospect | customer | partner | investors or board | internal launch
ask:       the one thing they should do after the last slide
length:    slides (default 8 to 12, about 15 minutes)
sources:   the notes, call summary, doc or one pager to build from
mode:      light (default) | dark | both
```

Ask only what the request leaves open, in one `AskUserQuestion` call of at most four questions, recommended
option first. "No questions" or "just build it" skips this: take the defaults and say them in one line.

### 2. Write the story before any slide

Write the slide titles first, as sentences that state each slide's point. Read only the titles in order:
they must make the argument on their own. Shapes that work:

| Audience | Story |
| --- | --- |
| Prospect | what they told us, what it costs them, how Bluefyn checks it, how it works, proof, the ask |
| Customer | what changed since last time, what we found, what it saved, what's next, the ask |
| Launch | the problem in one sentence, what's new, how it works, who it's for, how to turn it on |
| Investors or board | the claim, the numbers, what moved them, what's next, the ask |

Open with `title` and end with `close`. Use `section` only for decks over about 12 slides. Post the outline in
one message (the titles, and the sources you'll use) and start building in the same turn.

### 3. Write the words

- Every figure comes from the sources. Never invent a number, a customer or a quote. When the person has none,
  leave the slide out or ask; a `quote` slide needs a real quote they gave you, with permission to use it.
- Write in the Bluefyn voice: the copywriter skill's rules, plain verbs, sentence case, short lines. Then run
  the `unslop` skill (writing plugin) over every line.
- One accent per slide: `numbers` takes `accent` (the index of the figure that carries the argument). Green and
  red appear only inside the brand drawings, as verdicts.

### 4. Build

```bash
python3 <this skill's folder>/scripts/deck.py build deck.json --out out --mode light
```

It writes `<name>-<mode>.pdf` (one 16:9 page per slide, the file to send), `<name>-<mode>.html` (to present:
open it, then arrow keys, space, Home and End; `#5` opens slide 5) and `<name>-<mode>-sheet.png` (every
slide on one image). `python3 scripts/deck.py layouts` lists the layouts.

A `problem:` line means the deck isn't ready: a slide whose text runs past it, a title over three lines, a
line too wide, or copy the brand leaves out (dashes as punctuation, dot separators, arrows, exclamation points,
all-caps labels). Fix the content and build again until the report is clean.

### 5. Look at it

Open the contact sheet (Read the PNG) and go through the design skill's "Check before you show it" list. Check
in particular that each title states a point, that no two slides make the same point, and that images are
product shots with made-up data (build-mockup makes them; film stills come from build-video). Never put a real
customer's data on a slide.

### 6. Hand over

Give the PDF to send and the HTML to present, with the content file so the deck can be changed later. Say what
you checked and what you couldn't (a figure you couldn't trace to a source, an image you didn't make).

To change a deck, edit its content file and build again. When someone wants the design itself changed (a new
layout, other sizes), change `scripts/deck.py` with the brand owner's sign-off, the same rule as the one pager
template.
