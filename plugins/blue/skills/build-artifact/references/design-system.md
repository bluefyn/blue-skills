# Design system

The visual language of Bluefyn reference artifacts. `assets/template.html` implements all of it;
read this when you need to change or extend a component, or to check a choice against the rules.

## Contents
1. Principles
2. Color tokens
3. Typography
4. Layout
5. Components
6. Status pills
7. Anti-patterns

## 1. Principles

- **The 2026 brand guide.** Pages follow the app's own palette in `libs/ui/src/styles/tokens.css`:
  neutrals do the work, Bluefyn blue is the one accent, and the logo is one colour. The page should
  feel like product documentation, not a landing page.
- **Search is the hero.** The page's main job is finding things, so the first thing a reader sees
  is a large search field with example queries.
- **One accent.** Bluefyn blue (`--fyn`) is for links, focus and the one highlighted rung or
  layer. Everything else is ink on paper plus status colours. Hovers stay black and white.
- **The logo is one colour.** The header shows the full logo (symbol and wordmark), the h1 the
  four-blade symbol, both from `libs/ui/src/components/atoms/logo-mark/brand-geometry.ts` and
  filled with `currentColor`: ink on paper, light ink on night. `validate.py` reads that file and
  fails a page whose symbols differ, so a page built from an older template can't ship its old mark.
- **Structure encodes information.** Numbers mean sequence, pills mean state, boxes mean object.
  If a device does not carry meaning, remove it.
- **Both themes are first-class.** Light (paper) is the default, as in the app; dark (night)
  follows the viewer's system or the header toggle. Never style a component with a literal color.

## 2. Color tokens

Defined once on bare `:root` (light), redefined under
`@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {…} }` and again under
`:root[data-theme="dark"]`. The header toggle sets `data-theme` and remembers it in
`localStorage` (wrapped in try/catch). The hex values live in the template only, so this table
names each token's source in `libs/ui/src/styles/tokens.css` instead of repeating them. Where it
says "step", the template picks a grey between two brand neutrals; tokens.css has no exact match.

| Token | From tokens.css (light / dark) | Use |
|---|---|---|
| `--bg` | `--brand-paper` / `--brand-night` | Page background (set explicitly on `body`) |
| `--surface` | alias of `--bg` | Tables, code, cards: flat on the page, set off by hairlines |
| `--surface-2` | `--brand-step` / `--brand-carbon` | Table headers, inline code, chips |
| `--surface-3` | step / step | Active nav item, selected search result |
| `--float` | `--popover` (white) / `--brand-carbon` | Floating surfaces: the palette, the hero search |
| `--line` | `--brand-rule` / dark `--border` | Hairlines and borders |
| `--line-strong`, `--line-hover` | steps toward `--brand-ink-faint` | Control borders, connectors, hovered controls |
| `--fg` | `--brand-ink` / dark `--foreground` | Headings, emphasis, the logo |
| `--text-2`, `--text-3` | steps between ink and ink soft | Body copy, secondary body copy |
| `--muted` | `--brand-ink-soft` / dark `--muted-foreground` | Leads, descriptions |
| `--dim` | `--brand-ink-faint`, darkened on paper to stay readable | Captions, counts, meta |
| `--fyn` | `--brand-bluefyn-blue` / `--brand-light-blue` | The accent: links, focus ring, staff pill, `.hl` rung or layer |
| `--ok` / `--warn` / `--bad` | `--success` / `--warning` / `--error` | Status. `--warn` also marks branch pills, write badges and warning callouts; `--bad` marks money gaps |
| `--code-c/s/k/y/n` | comment, string, keyword (alias of `--fyn`), key (alias of `--text-3`), inline | Syntax highlighting |
| `--bar-bg`, `--scrim`, `--shadow` | | Translucent header, palette backdrop, palette shadow |

Tints are derived, not hard-coded: `color-mix(in srgb, var(--ok) 7%, transparent)` for a pill
background, `35%` for its border. That keeps every tint correct in both themes. An alias is
written once on bare `:root` as `var(--other)`, so the dark blocks don't repeat it.

Don't reuse an app token's name for another meaning: in tokens.css `--brand-signal` is the accent,
so the template has no `--signal`. Match green `#00a83f` and off-contract red `#e8170c` mean a
verdict in the product and stay out of these pages except as the dark theme's success colour.
Provider dots are identity, not state, so they use ink steps. No literal colour is allowed outside
the token blocks; `validate.py` warns on any.

## 3. Typography

- **Geist** (Google Fonts) for all text; **Geist Mono** only for code, identifiers, file paths
  and keyboard hints. Load both from `fonts.googleapis.com` with a system fallback stack.
- Scale: 12.5 / 13.5 / 14 / 15 (body) / 18 (h3) / 32 (h2) / clamp(36–56) (h1).
- Headings follow the brand typescale: h1 and h2 at weight 400 with tight tracking (-0.04em and
  -0.03em), h3 and h4 at 500 so they still scan. `text-wrap: balance`.
- Sentence case everywhere. No `text-transform: uppercase`, no tracked-out labels.
- Running text stays under ~72 characters (`.prose { max-width: 72ch }`).
- `font-variant-numeric: tabular-nums` wherever digits line up (counts, prices, concurrency).

## 4. Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│ [logo] / Page title  Engineering                [search ⌘K] ☼ [GitHub] │  sticky 56px bar
├────────────┬─────────────────────────────────────────────────────────┤
│ Start here │  H1 with the symbol                                      │
│  Overview  │  lead (≤ 62ch)                                           │
│  …         │  ╭─ white search field on paper ─────────────────────╮  │
│ Building   │  ╰───────────────────────────────────────────────────╯  │
│  …  counts │  Try [query] [query] [query]                             │
│ Reference  │  as-of line                                              │
│  …         │  sections, 88px apart, max-width 920px, left-aligned     │
└────────────┴─────────────────────────────────────────────────────────┘
```

- Sidebar 264px, sticky, scrollspy highlights the current section. Below 960px it becomes a
  drawer behind the menu button.
- Content column max 920px, left-aligned, side gutter from `clamp(16px, 4vw, 56px)`.
- Sections: `section[id][data-label]` with `.sec-head` (h2 + `.lead`, hairline under it).
- Below 720px every grid collapses to one column; tables scroll inside `.tbl-wrap`.
- Sticky elements use `top: env(safe-area-inset-top, 0px)`.

## 5. Components

| Class | What it is | Use when |
|---|---|---|
| `.hero`, `.hero-search`, `.try .q` | H1 with the symbol, lead, white search field on paper, example queries | Top of every page. `.q[data-q]` opens the palette prefilled. |
| `.keylist` (`.three`) + `.ki` | Hairline-topped list items in 2 or 3 columns, no boxes | Peer facts, principles, notes |
| `.card` in `.grid2` / `.grid3` | Bordered object | Distinct things: services, surfaces, integrations |
| `.tbl-wrap` > `table` | Bordered, scrollable table; `td.k` for mono keys, `.sub` for second lines | Comparable records, columns, enums |
| `ol.steps` | Numbered vertical timeline with connector line; `.phase-label` for a phase name | Real sequences only |
| `.ladder` + `.rung` (`.hl`) | 4 horizontal rungs with small numerals; `.hl` marks the one highlighted rung in Bluefyn blue | An ordered escalation or decision ladder |
| `.arch` | Left rail, stacked `.layer`s (`.hl` highlights one) with connectors, right rail | Layered architecture |
| `.flowchain` + `.node` + `.ar` | Inline chain of mono nodes with arrows | Pipelines, import direction |
| `.states` + `.st-node` (`.end`, `.bad`) + `.st-edge` | Status machine as labelled chains | Lifecycle enums |
| `.code` > `.code-h` + `pre code.ts\|sh\|md\|json\|tree` | Code with filename bar and copy button; lightweight highlighter | Real code, schemas, concepts |
| `.rules-list` (`.plain`) | Bordered list with optional numerals | Numbered rules from a source file; `.plain` when unordered |
| `.callout` (`.warn`) | One-line emphasis with a dot | A single caveat per section, at most |
| `.gap-row` | Category pill, title, body, optional bullets, "fix in flight", evidence links | Known gaps |
| `.linklist` + `.ll` | Grouped link cards with path and description | Docs index |
| `dl.gloss` | Two-column glossary | Terms |
| `.toolbar` + `.field` + `.chip[aria-pressed]` | Filter input and toggle chips | Any list over ~15 rows |
| `#pal` palette | ⌘K / `/` command palette with kind filters | Always present |

## 6. Status pills

| Pill | Meaning |
|---|---|
| `.pill.live` | On main and on by default |
| `.pill.dark` | On main behind a flag that defaults off ("ships dark") |
| `.pill.branch` | Exists only on an unmerged branch |
| `.pill.staff` | Internal or staff-only |
| `.pill.proposal` | An idea, not built (dashed) |
| `.pill.sev-money / sev-data / sev-ops / sev-docs` | Gap category severity |
| `.pill.nodot` | Neutral label without a status dot |
| `.wbadge` | "W" marker for write tools or mutating actions |

## 7. Anti-patterns

These read as generated design and were removed from the reference page on purpose:

- All-caps or tracked-out labels; eyebrow labels above every heading.
- Big-number stat tiles in the hero.
- A grid-pattern or gradient wash behind the hero.
- Identical rounded cards for everything; one radius and one shadow on every block.
- Monospace for small decorative labels.
- `→` appended to link or button text; "A · B · C" meta strings; "WORD — fragment" labels.
- Numbered markers (01 / 02) on content that is not a sequence.
- Accenting one word of a headline in another color or weight.
- Literal colors in component CSS, which break one of the two themes.
