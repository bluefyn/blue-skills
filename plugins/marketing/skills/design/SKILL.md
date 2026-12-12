---
name: design
description: "Applies the Bluefyn brand book to marketing materials or supplies logos, colors, fonts and graphics. Excludes product UI."
---

# Bluefyn design

For existing files, use `references/assets.md` to locate the requested logo, pattern, profile picture or banner in `assets/brand/`. Return it directly. For the illustrated guide, use `references/brand-book.pdf`.

For new work, use `references/brand.md` for colors, type, logo and layout constraints. Consult `references/frontend-design.md` for original compositions and `references/graphics.md` for drawings. Use `../build-one-pager/SKILL.md` for a standard PDF or `../dream/SKILL.md` for three alternatives.

## How the method applies under a fixed brand

`frontend-design.md` asks you to choose a palette and typefaces for each brief and to take aesthetic risks.
For Bluefyn those choices are made. Use the method like this:

- **Ground it in the subject.** Still the first step. Bluefyn checks fees and invoices against contracts,
  and its readers work in finance and payments. Start from what this piece has to make one reader do.
- **Plan, then review the plan, then build, then critique.** Keep that order. Write the plan as the
  method says, but its color and type sections come from `brand.md` instead of from you. Your plan is the
  layout concept, the hierarchy and the one thing the page is remembered for.
- **Spend your boldness in one place.** Under this brand that place is composition: one large headline,
  one hero graphic, one strong contrast between a navy poster area and a quiet body. It is never a new
  color, a new font or decoration.
- **Its warnings about generated-looking pages apply in full.** They overlap with the brand's own
  leave-out list: no capital-letter eyebrow labels, no dot separators, no identical card grids, no accent
  word in a headline, no numbering for things that are not a sequence.
- **Its advice on words applies in full.** Plain verbs, sentence case, one job per line of text.
- **Where the two disagree, the brand book wins.** The method's suggestions for typefaces, radii, shadows
  and motion do not override `brand.md`.

## Building

- **Colors and type.** `assets/tokens.css` has every color and the type stacks as CSS variables. In Python,
  `scripts/brand.py` has the same values as constants (`b.BLUE`, `b.NAVY`, and so on). Use them instead of
  typing hex values.
- **Font.** Geist, weight 400, for every word. It ships in `assets/fonts/`: `Geist-Variable.woff2` for
  HTML and PDF, and `Geist-Regular.ttf` to install on a computer for Figma, Keynote or Word. Load it from
  these files or embed it with `b.geist_face()`. Do not rely on Geist being installed on the reader's
  machine, and do not substitute Inter, Helvetica or a system font. If Geist does not load, the piece is
  not finished: fix the font before you show it. Arial is the data face and needs no file.
- **Logo.** In HTML, `b.logo()`, `b.symbol()` and `b.wordmark()` draw it in any palette color. As a file,
  take it from `assets/brand/logo/`, which has the logo, the symbol, a symbol for small sizes and the
  wordmark, each in ink, white and blue, as SVG, PNG and PDF. Never retype or redraw it.
- **Ready-made files.** `assets/brand/` also holds the profile pictures (LinkedIn, Slack, X), the header
  banners (LinkedIn page, LinkedIn profile, X) and five vector patterns. When someone asks for one of
  these, hand over the file instead of building a new one. `b.brand_file()`, `b.brand_files()` and
  `b.brand_uri()` find them, and `references/assets.md` lists every file.
- **Graphics.** `scripts/brand.py` draws them as SVG: digit fields with records and verdict marks, the cube
  of records, the plate stack, the scan band, the ellipses, the record texture. `assets/brand/patterns/`
  has finished ones at 1600 x 800. Use one hero graphic per piece.
- **Textures.** `assets/grain-light.png` and `grain-dark.png` are the fine grain for paper and dark
  grounds. `assets/texture.png` is the record texture for navy.
- **Documents and print.** Lay the page out in HTML with fixed point sizes and print it with a headless
  Chromium browser. `scripts/brand.py` embeds the font and images as data URIs so the HTML stands alone.
  The build-one-pager skill's builder is a complete worked example of this.

## Check before you show it

Render the piece and look at it. Then go through this list, which is the brand's review in short form:

1. Every block starts on a shared edge of the grid. Nothing floats.
2. The most important things are the largest and have the most contrast: the claim, the proof, the next step.
3. Body text is ink (or near-white on dark), at a size people can read without effort.
4. One accent. Green and red appear only as verdicts, with their word.
5. Nothing from the leave-out list: dashes as punctuation, dot separators, capital-letter labels, pills,
   rounded tinted cards, metric-card rows, shadows, gradients, bold for emphasis, emoji, stock imagery.
6. Graphics are quiet enough that type reads first. On dark grounds they are toned down.
7. The logo is from the master file, small, with clear space, and not inside a line of text.
8. Any copy you wrote is plain. If the unslop skill is installed, run your copy through it.

Say what you checked and what you could not check when you hand the work over.

## Scope

This skill covers brand and marketing work. A product codebase that has its own component library and
design tokens keeps using them for product screens; use this skill there only for the method and for
brand surfaces such as a login panel or an email.
