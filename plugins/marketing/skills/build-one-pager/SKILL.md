---
name: build-one-pager
description: "Creates or revises a Bluefyn one-page PDF, sales sheet or leave-behind from notes, a document or a content file."
---

# Bluefyn one pager

Use the approved template in `scripts/one_pager.py`. `<skill>` is this file's absolute directory. For design changes use the separate local kit in `references/tuning.md`. See `../design/references/brand.md` for brand rules.

## What you produce

- `one-pager-<partner>-light.pdf` and/or `-dark.pdf`: the deliverable, one US Letter page. The copy is
  real text that can be selected and searched.
- A `.png` preview of each, which you open and look at before you say it is done.
- A `.html` of each, self-contained.

The file name comes from `partner` ("Acme Pay" gives `one-pager-acme-pay-light.pdf`). Pass `--name <stem>`
to choose another.

## Workflow

### 1. Prepare content

Use supplied JSON directly after checking `references/content-schema.md`. For a finished draft, map it to `examples/acme.json`, preserving wording and figures. List structural and punctuation edits. For raw notes or long sources, follow `../copywriter/SKILL.md` once to prepare the JSON.

Only `headline` and `next` are required. Aim for 250–300 words when the source supports it. Omit unsupported sections, keep each fact once and flag added labels or uncertain details. Ask together for missing essentials. Check dates against the source.

### 2. Build

```bash
python3 "<skill>/scripts/one_pager.py" content.json --out ./out --mode both
```

`--mode` is `light`, `dark` or `both`. If the user did not say, build both and let them pick. The script
needs Python 3 and a Chromium-based browser (Chrome, Chromium, Edge or Brave). If it reports that no
browser was found, ask the user to install one or to set `CHROME=/path/to/browser`. If it reports that it
cannot find the design skill, that skill is not installed beside this one.

### 3. Read the report

The script prints one summary line per mode, then anything it found:

```
[light] density=regular spare=23.02pt (needs 12pt) pages=1 headline=3 lines fits=yes
[light] problem: sides.columns[0].title wraps onto a second line. Shorten the title or drop its mark.
[light] note: the two 'sides' columns differ by 27pt in height. Even them out if the author agrees.
copy warning: headline: contains an em dash ('Every processor fee ...')
```

- `density` is the spacing preset it chose. It tries `roomy`, then `regular`, then `tight`, and keeps the
  first one that leaves enough room above the footer. `stretch=+Npt` means it had room to spare and put
  it between the sections.
- `problem` lines are things to fix before the page goes out: too tall, a line too wide for its column, a
  headline over three lines, a column title or a figure that wraps, or Geist missing from the PDF. Any
  problem sets `fits=NO`.
- `note` lines are advice: uneven columns, a one-line headline, a page with little on it.
- `copy warning` lines point at punctuation or typed capitals that the brand leaves out. The quoted text
  is the start of the string, not the exact spot.

Exit code 0 means there is nothing to fix. Exit code 2 means the files were written but there is a
problem or a copy warning. Notes do not change the exit code. Exit code 1 means the content file is
invalid, or the browser or the design skill could not be found.

### 4. Fix what does not fit

The fix for a page that is too tall, a headline that runs four lines or a title that wraps is fewer or
shorter words.

- If you wrote the copy from raw material, tighten it yourself and rebuild.
- If the copy is the author's, the cut is theirs to make. Build the faithful version first. Tell them how
  far over it is (one body line is about 12pt, one table row about 19pt). If you can see a small cut that
  solves it, build that as a second file with `--name <stem>-proposal` and show both, with the cut
  spelled out.

For a wide line (`sides.note` or contact), apply the same authorship rules.

When the page is mostly empty, suggest the sections that are missing, or tell the user that a short
message may be better as an email than as a one pager.

### 5. Look at it

Open the PNG preview and check it against this list. The report covers some of it, but a person will
judge the page by eye, so you do too:

- The headline is two or three lines, and no line holds a single word.
- No heading or figure wraps in an ugly place.
- The two columns under "sides" are about the same height, and the closing blocks end at similar heights.
- Nothing is said twice on the page.
- Nothing touches the footer. A gap above it about the size of the gaps between sections is right; a
  band more than twice that means the page is short of content.
- The page says what the source says. It prints the strings in your content file exactly, so compare the
  content file with the source once, fact by fact.

Then send the PDF. Say what you changed or wrote, and what you could not verify.

## Copy rules

The builder warns about the ones it can detect. The reasons are in `../design/references/brand.md`.

- No em dashes or en dashes. Use a comma, a period or a new line.
- No middle dots or bullets as separators, no arrows, no exclamation points.
- Labels are sentence case ("What your team told us"). Capitals belong to data marks such as MONEY OUT,
  which the builder sets from a normal-case string.
- No bold for emphasis, no emoji, no hype words.
- Figures are short: "40+", "$120K", "Every bill". A figure is a number or two or three words.
- Say what Bluefyn does in plain terms. Assume the reader knows payments and contracts.
