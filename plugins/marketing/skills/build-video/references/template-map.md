# The template's comp.html, part by part

`new_film` copies the Bots film. It renders as-is, so change it one slot at a time and keep it rendering.
Line numbers are approximate; search for the section banners (`// ───── … ─────`).

## Keep (machinery: change only parameters)

| section | what it is | what to change |
|---|---|---|
| `<style>` | `.ui` surfaces, `.chip`, `.mk` marks, `#cw` window, `.mask`, `.hl` blue highlight, `.focus` rings, `.appr` approval card | add classes for new UI; keep tokens (`var(--ink)`, `var(--accent)`) |
| `timeline: every beat on a word` | `W(id, key, n)` returns a word's start from `timing.js`; `T` holds every beat time | rewrite `T` for the new script (first thing to do) |
| `layout` | `SYM` (the symbol's square), `BLADE_UNITS`, `D` (dialog rect) | keep `SYM`/blades; resize `D` to the new first surface |
| the logo, DOM helpers | from "The leak": `el()`, `pose()`, `rectTo()`, `vis()`, `streamWords()`, logo paths | keep |
| `bot marks: LedgerShape` | `Mark`: an outline (from `marks.js`) filled with running ledger text, own clock | keep; the shapes are the brand's shape language for any feature |
| `the opening of "The leak", as the closing lockup` | the ledger sting run backwards into the wordmark; `ST`, `createLedger` | keep; the caption line is the string `'Bots. Ask your Bluefyn contact to turn them on.'` — replace it |
| `the hand` | `TGT`: `[name, time, () => element, dwell?]`; the hand flies to each, measured | replace the targets with the new UI's buttons |
| `the camera` | `fit(t, rect, maxZ, pad)` keys on measured rects; `CAMK` list of keys and holds | rebuild `CAMK` for the new beats; keep `fit`, `home`, `hold` |
| `ground` | paper, a pastel field per bot, the night (`filter` dim) for the pause | keep; change field colours per object |
| `measuring` | `measure()` seeks to each moment with an identity camera and reads `getBoundingClientRect` into `TARGETS` and `union()` boxes | add a measure for each new target / close-up |
| hooks | `movers()` and `__motion` (shutter samples), `__events` (sound), `__seek`, `__ready`, `?t=`, `?play`, `?hud` | keep; extend `movers` with fast new elements; rewrite `__events` |

## Replace (the Bots story)

| banner | slot | Bots content |
|---|---|---|
| `0–1 · the hook and the cast` | 1–2 | `CAST`: five marks with job labels, chips "On a schedule" / "When a Slack channel asks" |
| `2 · the new-bot dialog` | 3 | name typed "Recon Watch", 14 shape tiles, 10 colour discs, "It starts read only." highlight, Create |
| `3 · the bot's chat` + `class Thread` + `activityBlock` | 4–5 | rail, header, threads, giant pill typing `PROMPT`, choices, "Instructions updated", routine card, panel, skill `RULE` |
| `5 · on its own: the clock` | 6 | odometer 08:30 on frost |
| `5–7 · Slack, drawn plainly` | 6–7 | #finance-ops post, #deals trigger, the DM approval card (Approve / Reject / Review in Bluefyn) |
| `9 · the blueprints` | 8 | five full-frame hits (`hitBg`, `hitMark`, `hitName`, `hitDesc`, `hitChip`) then the tile row |
| inside `seek(t)` | all | one block per slot with the same banners (`// ── 0 ·`, `// ── 2 ·`, `// ── 3 ·` …) |

## Carries the template already has (reuse them)

- **Blade → hero mark → dialog → window**: `onto(R, G)` puts a ghost on a measured rect, `OM.morphRect` grows it.
- **Composer → giant pill → bubble**: the pill is an overlay that grows from the composer's rect, types at `CPS`
  characters/s, shrinks into the new bubble.
- **Marker → panel**: a chip flies along an arc into the panel and becomes the saved rule.
- **Night**: `filter: brightness()` on everything except the card that waits; `T.STOP`…`T.UNDIM`; a paper ripple
  from the Allow button. `sound.json` `pause` names these two keys for the mix.
- **Burst → tiles → lockup**: `__meta.cuts` lists the hard cuts so the oracle expects them.

## Sound event kinds (`__events` → lib/score.py)

`click` `pop` `key` (one per typed character) `tick` `tock` `lock` `whoosh` `whoosh-small` `open` `fold` `slide`
`chime` `scan` `land` `ledger` `blade` `logo-soft` `stop` (the night falls) `approve` `dawn` (the yes) `pullout`
`ticks` (an odometer) `gather` `logo` `hit` (a burst cut) `tag`. Each event: `add(t, kind, x, v)` with x in frame
pixels for the pan and v 0–1. A new kind needs a branch in `effects()` in the plugin's `lib/score.py`.

## Checks while rewriting

- `stills` with the times after every slot; open `comp.html?t=12.4&hud` in a browser for one frame.
- A `W()` that throws names the line and word it could not find: the script changed; fix the key.
- `__meta.inFrame` ids must stay in frame; the oracle's framing leg checks them.
