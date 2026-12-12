---
name: build-deck
description: "Builds Bluefyn sales, customer, launch, pitch or investor decks in HTML and PDF. Excludes engineering slides and PPTX."
argument-hint: "<who it's for, what it should get them to do, and the notes, doc or one pager to build from>"
---

# Build a Bluefyn deck

Build with `scripts/deck.py`. `<skill>` is this file's absolute directory. Use `../design/references/brand.md` for brand rules, `references/content-schema.md` for layouts and `examples/acme/deck.json` for structure. Trace every number to the supplied material.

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

Ask only what the request leaves open, in one message with at most four questions, recommended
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
python3 "<skill>/scripts/deck.py" build deck.json --out out --mode light
```

It writes `<name>-<mode>.pdf` (one 16:9 page per slide, the file to send), `<name>-<mode>.html` (to present:
open it, then arrow keys, space, Home and End; `#5` opens slide 5) and `<name>-<mode>-sheet.png` (every
slide on one image). `python3 "<skill>/scripts/deck.py" layouts` lists the layouts.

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
