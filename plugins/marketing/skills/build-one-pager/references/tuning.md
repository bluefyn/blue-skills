## Tuning the template locally

The installed template is shared, so do not edit it for one person's page. When someone wants to change
the design for their own use, such as a larger headline, another section order, a different header or a
new block, make a local kit and change that:

```bash
python3 "<skill>/scripts/one_pager.py" init ./one-pager-kit
```

The kit is a folder with its own `one_pager.py`, `brand.py`, `assets/` and a `content.json` holding the
example. It has no ties to the installed skills. Put it next to the content file it is for. Build your own
content with the kit's script, and give the output its own name so it is not confused with the standard
build:

```bash
python3 ./one-pager-kit/one_pager.py ./content.json --out ./one-pager-kit/out --mode both --name <stem>-tuned
```

Where things are in the kit's `one_pager.py`:

- `CSS`: every size, color, gap and rule. Section spacing uses the variables set from `DENSITY`.
- `DENSITY` and `MIN_SPARE`: the three spacing presets and the room each must leave above the footer.
- The functions under "markup" (`poster`, `with_block`, `sides`, `flags`, `closing`, `footer`): one per
  section. `build_html` sets their order.
- `brand.py`: colors, the logo and the drawings. `../design/references/graphics.md` lists them.

Change one thing, rebuild, and look at the PNG before the next change. A kit may change sizes, order and
spacing; the sizes in `../design/references/brand.md` are the shared template's defaults. What
still holds in a kit is the rest of that file: the palette, the two typefaces at weight 400, the grid and
the leave-out list. The report still checks the result. For example, the headline sits in a column 356pt
wide, so a headline near 75 characters can grow only a point or two before it runs four lines. If the change should become the default for everyone, it goes to whoever owns the brand and
then into the shared template.
