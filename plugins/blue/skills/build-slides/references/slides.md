# Slides

The deck's design system. Colours, the logo and the principles are `/blue:build-artifact`'s
(`${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/references/design-system.md`); this file covers what is
particular to slides. `assets/deck.html` implements all of it.

## Contents
1. Stories
2. Layouts
3. Diagrams and schemas
4. Type and canvas
5. Controls and print
6. Anti-patterns

## 1. Stories

Pick the story for the deck's goal, then write one title per slide. Read the titles alone: they
should make the argument.

| Goal | Story | Typical length |
|---|---|---|
| **Explain** a system or feature | title, the problem it solves (statement), the answer in one sentence (statement), how it works (diagram, then 2 to 4 split or key-point slides), what it changes (stats), the limits and known gaps, where to read more | 10 to 14 |
| **Decide** between options | title, the decision and its deadline (statement), what we need from the choice (key points), the options (compare, the pick outlined), the cost of each (table), the recommendation and its risks, the ask | 7 to 10 |
| **Roadmap** a project | title, where we are (stats), the goal (statement), the phases (timeline), one slide per phase (key points, each phase shippable), risks and open questions, the ask | 8 to 12 |
| **Update** on work in flight | title, the headline (statement), what shipped (key points with `live` pills), the numbers (stats), what slipped and why, what's next (timeline), the ask | 6 to 9 |

Use a section divider only when the deck has three or more parts. End on the ask or the one thing to
remember, never on "Questions?".

## 2. Layouts

Each layout is a class on `<section class="slide …">`. The template has one example of each.

| Layout | Markup | Use it for |
|---|---|---|
| `title` | `.mark` symbol, `h1`, `.lead`, `.meta` | The first slide. The h1 is the deck's claim. No footer |
| `statement` | `p.big`, optional `p.sub` | The problem, the answer, the one thing to remember |
| `section` | `p.part`, `h2` | A divider between parts ("Part 2 of 3") |
| (none) + `ul.keys` | `h2`, `.body`, `ul.keys.cols-2` or `.cols-3`, `li > b + span` | Two to six peer points |
| (none) + `.cols` | `h2`, `.cols` (or `.cols.wide-right`) with `ul.ticks` and a visual | A claim next to the code, table or picture that proves it |
| (none) + `.stat-row` | `h2`, `.stat > b + span`; `.stat.hl` for the number the argument turns on | Two to four numbers |
| (none) + `figure.mmd` | `h2`, `figure.mmd[data-label]` (other classes allowed) holding a `<script type="text/x-mermaid">` source and an optional `figcaption` | Flows, sequences, states, entity relations: see section 3 |
| (none) + `.schemas` | `h2`, `.schema` per table: `h3` with the table name and a `small` note, a `table` of column and type rows; `.k.pk` and `.k` key marks, `tr.hl` for a new or changed column | The columns of one to three tables |
| (none) + `.opts` | `h2`, `.opt` per option, `.opt.hl` and a `pill pick` on the recommendation | Options side by side |
| (none) + `ol.phases` | `h2`, `li` per phase with `h3`, `p.when`, a `ul`; `li.done`, `li.hl` (now) | Roadmaps and sequences in time |
| (none) + `table.tbl` | `h2`, `th`, `td.num` for numbers | Records on the same columns, at most about eight rows |
| (none) + `pre` | `h2`, `pre` with `.t-c .t-s .t-k .t-y .t-n` token spans | At most about twelve lines of code, each under 56 characters in a split and 100 at full width: longer lines are cut off, not wrapped, and the validator warns |
| `quote` | `blockquote`, `cite` | A user's or a reviewer's words |

Shared parts: `.lead` under a heading, `.src` for evidence links under the body, `.accent` for a
word in the accent colour, and the pills `live`, `branch`, `risk`, `pick` and `proposal`. Pills
mean state; don't use them as decoration.

## 3. Diagrams and schemas

Diagrams are written in Mermaid and drawn by the deck's script: the library lays them out, and the
deck colours them from its tokens, so a diagram follows the theme and redraws when the viewer
switches it. The library (`MERMAID_URL`, pinned to an exact version on jsDelivr) loads only when a
deck has a diagram.

```html
<figure class="mmd" data-label="One sentence saying what the diagram shows, for screen readers.">
  <script type="text/x-mermaid">
flowchart LR
  T(Trigger) -->|starts| R(Runner)
  R ==>|calls| P(Tool pipeline):::hl
  </script>
  <figcaption>Optional: what to notice.</figcaption>
</figure>
```

| Type | First line | Use it for |
|---|---|---|
| Flow | `flowchart LR` (or `TD` for layers) | A request's path, a pipeline, dependencies. `subgraph` draws a dashed boundary (a service, a trust zone) |
| Sequence | `sequenceDiagram` | Who calls whom, in order: a request across services, a webhook, a retry |
| State | `stateDiagram-v2` | A status machine: invoices, runs, extractions |
| Entity relation | `erDiagram` with `direction LR` | How tables relate, with their key columns |
| Class | `classDiagram` | Types and interfaces, rarely on a slide |
| Others | `timeline`, `gantt`, `mindmap`, `block-beta`, `architecture-beta` | Styled by the theme too, but check how they look |

Rules:

- Label every arrow with what it does (`-->|writes|`). An unlabelled arrow says only "related".
- One accent per diagram: `:::hl` on the node and `==>` on the edge the slide is about.
- Keep a slide's diagram to about eight nodes or five participants. A bigger picture is two slides,
  or a reference page (`/blue:build-artifact`).
- Never set colours (`style`, `classDef` with `fill` or `stroke`, `#hex`) or an `%%{init}%%`
  directive: they break one of the themes. The validator warns on both.
- A source that doesn't parse shows as a dashed error box with the source under it, so look at
  every diagram slide before publishing (SKILL.md step 6).
- Every `figure.mmd` needs a `data-label`: the drawing is an image to a screen reader.

**Schemas.** Show relations with an `erDiagram` and columns with schema cards. A card lists the
columns that matter to the slide, not the whole table: name, type, `PK` and `FK` marks, and `tr.hl`
on a column that is new or changes. Two or three cards fit a slide; the validator warns past eight
rows. A JSON payload or a TypeScript type is a code slide (`pre`), not a card.

## 4. Type and canvas

Slides are drawn on a 1600 x 900 canvas and scaled to the window, so sizes are canvas pixels.

| Element | Size | Weight and tracking |
|---|---|---|
| Title slide `h1` | 96 | 400, -0.04em |
| Section `h2` | 80 | 400, -0.035em |
| Statement | 66 | 400, -0.03em |
| Slide `h2` | 56 | 400, -0.03em |
| Big number | 112 | 400, -0.045em, tabular figures |
| Lead | 30 | 400, ink soft |
| Body, list items | 26 | 400 |
| Key point lead, `h3` | 28 | 500 |
| Captions, footer | 16 to 20 | 400, ink faint |

Margins are 112 px on the sides, 88 px at the top; the footer (logo, deck title, slide number) sits
44 px from the bottom and is added by the script to every slide but the title.

## 5. Controls and print

- Keys: Right, Down, Space, Enter or Page Down for next; Left, Up or Page Up for back; Home and
  End; O for the overview; N for speaker notes; T cycles the theme (light, dark, system); F for
  full screen; Esc closes the overview or the notes. Swipe left and right on touch screens.
- The dock (bottom right) has the same controls, with the theme as three options (light, dark,
  system), and fades after 2.5 seconds without the mouse.
- Theme: `var THEME` in the script's config sets how the deck opens: `'system'` (the template's
  value: light unless the viewer's system is dark), `'light'` or `'dark'`. Both themes use the
  same tokens, so every layout works in either. The viewer's pick in the dock overrides it and is
  remembered in `localStorage`; system follows the viewer's own setting.
- The URL hash is the slide number (`#5`), so a link can open a given slide.
- Print: `@page` is 1600 x 900 with no margin, so printing the deck page gives one slide per PDF
  page, in the theme on screen, without the controls.

## 6. Anti-patterns

- A title that names a topic ("Architecture") instead of stating a point.
- More than about 40 words on a slide, or a paragraph read out from the slide. Move it to notes.
- Three bullet slides in a row: turn one into a diagram, a number or a statement.
- More than one accent per slide. Blue marks the one thing the slide is about.
- Decorative icons, gradients, stock pictures, all-caps labels, eyebrows above headings.
- A diagram drawn by hand in SVG, or pasted as a picture: it can't follow the theme. Use Mermaid.
- Centred body text. Only statement, section and quote slides centre vertically; text is always
  left-aligned.
- A number without its unit, source or date.
