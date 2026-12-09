# What the Bluefyn films needed fixing (so the next one doesn't)

## From the reviews

- **onetake, not a Remotion walkthrough** (Treasury, 2026-11-26): recorded screens with cards were replaced. The
  UI is rebuilt in HTML.
- **Keep the camera still** (Treasury): no operator float, no shake, no whips; it read as "shaking". Close in only
  where a beat needs it, then hold.
- **Say the mechanism, not the parameters** (Treasury): "it's just matching", not "within 3 days". Name a provider
  only as an example when the behaviour is generic.
- **Reference clips lead the style** (Bots): when the user shares clips, match them (light paper, pastel fields,
  oversized UI, giant pill, hand, burst, cast into lockup) and take only some of the brand book.
- **No landing hero** (Bots, 2026-11-28): the orange gradient sea with the fin was removed completely.
- **Accepted** (Bots, 2026-11-30): "Looks good". That cut is this plugin's template.

## Bugs that cost a render

- Marks with no size: pass `{ size }` to every `new Mark(…)` (bot reply avatars vanished).
- `.mk` overriding `.a` positioning: `.mk{flex:none}` and `.mk:not(.a){position:relative}`.
- `mix()` from "The leak" returns `rgb()`; nest colours with `mixHex`.
- Focus rings clipped by a slot's `overflow:hidden`: set `overflow:visible` once a slot is fully open.
- The lockup's wordmark showing early: the `.mask{overflow:hidden}` rule must exist.
- UI too small in frame: fixed camera keys replaced by measured `union()` rects and `fit()` zoom.
- Title colliding with the flying blades: start it after they clear (`T.TITLE = T.SPLIT + 0.66`, flight 0.85 s).
- The ElevenLabs "Pause" section is never quiet enough by prompt alone: the mix shapes the dip (`sound.json`
  `pause` and `hold`).
- onetake's verify fails the "quiet audio" leg on a narrated film (quiet ratio ≈ 0.07 vs 0.15): expected; tell
  the user rather than cutting the voice.
- A draft over ~30 MB doesn't reach a phone over Remote Control: always send the `share` copy.

## Timings that worked (Bots, 78.9 s)

Hook 0–4.6 s · promise to 10 s · set-up 10–18 s · ask and interview 18–40 s · on its own 40–50 s · pause 50–57 s ·
run told 57–63 s · burst 64–71 s · lockup 72–79 s. Drafts render in ~3.5 min, the 4K60 final in ~25 min.
