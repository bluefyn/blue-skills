# Deck content file

The builder reads one JSON file. `examples/acme/deck.json` is a complete, working example. Lengths below fit
comfortably at the fixed type sizes; they are guides, not limits. The build report is the real check.

## Top level

| Field | Required | What it is |
| --- | --- | --- |
| `title` | no | The PDF and page title, and the file name: "Bluefyn for Acme Pay" gives `bluefyn-for-acme-pay-light.pdf`. `--name` overrides the file name. |
| `footer` | no | The line next to the slide number on content slides. Default: `title`. |
| `meta` | no | The small line on the title slide when the slide doesn't set its own. |
| `mode` | no | `"light"`, `"dark"` or `"both"`. `--mode` overrides it. Default `light`. |
| `slides` | yes | The slides, in order. Each has a `layout`. |

Image paths are relative to the content file.

## Layouts

Fields marked * are required.

| Layout | Use it for | Fields | Fits |
| --- | --- | --- | --- |
| `title` | The first slide, on navy, with the cube of records | `headline`*, `lede`, `meta`, `graphic` (`"tower"` or `"none"`) | headline up to about 40 characters (three lines); lede up to about 120 |
| `section` | A navy divider between parts of a long deck | `title`*, `lede` | title up to about 40 characters |
| `statement` | The one sentence a slide is about: what the customer told us, the problem | `label`, `text`*, `support` | text up to about 130 characters; support up to about 140 |
| `numbers` | Two to four proof figures | `title`*, `items`* (`figure`, `text`), `accent` (index), `source` | figure up to about 6 characters ("$120K", "40+"); text up to about 60 |
| `points` | Two to four peers side by side | `title`*, `items`* (`title`, `text`) | item text up to about 110 characters |
| `steps` | A real sequence of three to five steps, numbered | `title`*, `items`* (`title`, `text`) | item text up to about 90 characters |
| `compare` | Two sides: before and after, money out and money in | `title`*, `left`* and `right`* (`label`, `items`) | three to five items a side, up to about 55 characters each |
| `graphic` | Text beside a brand drawing | `title`*, `text`, `items`, `graphic` (`"tower"`, `"plates"` or `"scan"`), `plates` (labels, top first) | title up to about 45 characters; up to four items |
| `image` | A product shot or film still | `title`*, `image`* (path), `caption` | a 16:9 or wider image; caption up to about 100 characters |
| `quote` | A customer's own words, used with their permission | `quote`*, `name`*, `role` | quote up to about 130 characters |
| `close` | The last slide, on navy: the ask and who to contact | `headline`*, `next` (lines), `meta` | headline up to about 60 characters; two or three `next` lines |
| `flow` | A path through two to six boxes with labelled arrows: how a customer's money or data moves | `title`*, `nodes`*, `edges` (one label per arrow), `accent` (index), `text` | node up to about 14 characters; arrow label up to about 16 |
| `table` | A small table: plans, options, what's included | `title`*, `columns`*, `rows`* (up to seven), `accent` (row index), `source` | three or four columns |
| `roadmap` | Phases in order: a rollout, an onboarding plan | `title`*, `items`* (`title`, `status`: `done`, `now`, `next` or `later`, `text`), three to five | item text up to about 70 characters |
| `code` | Code with where it lives, for technical buyers | `title`*, `code`* (up to 14 lines), `file`, `text` | 50 characters a line |

Any slide can also take `notes`: what to say, shown when you press N while presenting and never printed.

## Choosing

- One idea per slide. When a slide needs two titles, it is two slides.
- `numbers` is for figures that make the argument. One of them carries it: set `accent` to its index.
- `steps` only for a real order. Peers that could be read in any order are `points`.
- `compare` labels both columns in plain words ("What Acme pays", "What Acme bills"), never "Before" and "After" alone.
- `graphic` with `plates` shows Bluefyn as the layer above the tools it reads: list the plates from the top,
  Bluefyn first.
