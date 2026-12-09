# Cards

A card is a full-screen page between scenes. The script shows one with `card({ kind, ... })` and returns to the product window with `card(null)`. The types are in `kit/stage.tsx` (`Card`, `Plate`, `Sheet`, `Layer`, `Face`).

Text is set large, so it has to be short. The limits below are what fits without wrapping badly; check the frame when you go near one.

## logo

The title sting. Use the `logo()` helper, which also holds until the logo has landed.

```js
await logo('Product update, November 2026'); // opening: the line appears under the logo
await logo();                                // closing: no line
```

The sting plays on plain paper with nothing moving behind it, and cross-fades with the card before or after it.

## intro

One headline and one sentence that say what changed, with a graphic on the right.

```js
await card({
  kind: 'intro',
  label: 'Product update',
  title: 'Choose what each key can do, and when it expires',
  body: 'The full key appears once. After that, Bluefyn shows only its first characters.',
  sheet: { title: 'Billing sync', rows: [['Access', 'READ AND WRITE'], ['Expires', '9 FEB 2027']], secret: { label: 'Key', prefix: 'bfp_N1w8', tail: 'Zq4mT0kV...' } },
});
await hold(6800);
```

| Field | Limit | Notes |
| --- | --- | --- |
| `label` | 30 characters | The kind of video: "Product update", "New feature". |
| `title` | 50 characters | Three lines at most. State the change from the user's side. |
| `body` | 90 characters | One sentence. |
| `sheet` | 2 to 4 rows | A record of the thing the feature creates. Values are data, so set them in capitals. `secret` shows a value in full, then folds it away to its prefix after 2.6 s. Without a sheet, a quiet panel with the symbol shows. |

## section

Opens each flow: where it lives, what it is called, who it is for. The `section()` helper shows the card, switches the scene underneath it and returns to the product window.

```js
await section('public', {
  path: 'Settings / Integrations / Public API',
  title: 'Public API keys',
  detail: 'For systems that call the Bluefyn API',
  plate: { ground: 'blue', records: [{ cells: ['bfp_N1w8••••••', 'READ AND WRITE', 'ALL FEATURES', '90 DAYS'] }] },
});
```

| Field | Limit | Notes |
| --- | --- | --- |
| `path` | 55 characters | The route a user follows, parts joined by " / ". |
| `title` | 22 characters | The name the app uses for the thing. |
| `detail` | 60 characters | Who it is for or what it does. No full stop. |
| `plate` | see below | |

### Plates

A plate is the panel on the right: a brand ground filled with drifting ledger digits, with the section's records set on it. A band wipes across each record, one after another.

| `ground` | Looks like | Use for |
| --- | --- | --- |
| `blue` (default) | Bluefyn blue, white band | the main flow |
| `navy` | navy, light blue band | a second flow |
| `light` | light blue, blue band | a third flow, or a lighter subject |
| `night` | near black | something that stops, fails or is removed |

Vary the ground from section to section, so each has its own colour.

A record is `{ cells, tone?, verdict? }`:

- `cells`: two to four short values in capitals. The first is the record's id (15 characters at most); the whole row holds about 52 characters.
- `tone: 'red'` or `'green'` colours the band as a verdict. A verdict always carries its word, so set `verdict` too (`'REVOKED'`, `'MATCHED'`). Without a tone the band takes the ground's own accent.
- Up to eight records fit. One to three reads best.

## stack

Sums up a feature as layers that land from the bottom up, each with a label. Use it when the parts add up to one idea (a security model, a pipeline, a set of checks). Skip it when the video shows a single flow.

```js
await card({
  kind: 'stack',
  label: 'Security moat',
  title: 'Five layers around every key',
  body: 'A leaked key reaches only the features it was given and stops on its expiry date.',
  layers: [
    { name: 'Access', detail: 'Read, write or both, per feature', face: { type: 'cells', on: [0, 2, 3, 6, 9] } },
    { name: 'Expiry', detail: '90 days unless you pick another', face: { type: 'figure', value: '90', unit: 'DAYS' } },
  ],
});
await hold(10000);
```

| Field | Limit | Notes |
| --- | --- | --- |
| `title` | 30 characters | Three lines in a narrower column. |
| `body` | 130 characters | |
| `layers` | 3 to 6 | Listed bottom first. Each lands 0.6 s after the one below, so hold at least `2 + 0.6 × layers` seconds plus reading time. |
| `name` | 16 characters | |
| `detail` | 36 characters | |

Each layer draws a `face` on its plane:

| `type` | Fields | Draws |
| --- | --- | --- |
| `cells` | `on`: indexes 0 to 11 | a 4 by 3 grid with the chosen cells in blue: options picked |
| `figure` | `value`, `unit` | one large number with its unit |
| `text` | `lines` | a short value, with a faint second line |
| `lines` | `accent?` | ledger lines, one in blue: a log or a list |
| `bars` | `label`, `tone?`, `count?` | filled bars carrying a word. `tone` is `red` (default), `green` or `blue`; red and green are verdicts |

Planes above cover most of the planes below, so a face reads fully only while its layer lands. The label carries the meaning.

## outro

Where each thing lives, as a table, next to a quiet panel with the symbol.

```js
await card({
  kind: 'outro',
  title: 'Where to manage keys',
  rows: [['Public API keys', 'Settings / Integrations / Public API']],
});
await hold(6800);
```

| Field | Limit | Notes |
| --- | --- | --- |
| `title` | 24 characters | |
| `rows` | 1 to 5 | Name (22 characters) and path (40 characters). |

## Writing the text

- Sentence case everywhere. Capitals are for data values on sheets and plates.
- Say what the user can do now, in the words the app uses on screen.
- No dashes as punctuation, no "not just X but Y", no adjectives that sell.
- A claim on a card must be true in the product today.
