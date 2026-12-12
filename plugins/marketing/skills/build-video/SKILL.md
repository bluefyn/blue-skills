---
name: build-video
description: "Produces or localises a Bluefyn promo, teaser or launch film with recreated UI, narration and sound. Excludes live screen recordings."
---

# Bluefyn film

One format, every time: a 60–90 s narrated film (never over 2 min) in which a Bluefyn feature is *used*, built as one
onetake composition (`comp.html`, every value a pure function of time) and finished with narration, music and effects
from ElevenLabs. The Bots film is the template and plays as-is in every new film folder, so there is always a
working film to change beat by beat.

The format, slot by slot (the Bots film's beats in brackets):

| # | slot | what happens | carries into the next |
|---|---|---|---|
| 1 | hook, 0–4 s | the Bluefyn symbol builds blade by blade from running ledger text; one blade turns blue on the first word and lifts off; "Bluefyn ‹Feature›" rises | the blue blade becomes the hero shape |
| 2 | promise, 4–10 s | one sentence of what it does; a small cast of shapes/chips pops in on its words | the hero shape grows into the first UI surface |
| 3 | set-up | the real UI rebuilt in HTML, oversized, the hand clicking what the voice names [new-bot dialog: name typed, shape and colour picked, "read only" highlighted, Create] | the dialog becomes the app window (`morphRect`) |
| 4 | the ask | the composer grows into a giant pill filling the frame, the request is typed key by key, sent, shrinks back into the thread | the bubble lands in the thread |
| 5 | it works | answers, cards, a panel; camera closes in on each with fit-to-content framing (1.3–1.55×), back home between [interview, routine, skill] | a marker flies into the next surface |
| 6 | on its own | the window steps back; something happens without the user (a clock rolls to 08:30, a Slack post, a channel trigger) | the result card rides into the pause |
| 7 | the pause | the night: everything dims except the one card that waits for a person; music sinks under a low-pass and all but stops; a click on the yes; paper ripples back from the button | the approved run is told step by step |
| 8 | burst | 4–6 full-frame hard cuts, one per word of a list (big shape, name, line, chip), then the tiles in a row | the tiles gather into the symbol |
| 9 | lockup | the cast folds into the ledger symbol, the Bluefyn wordmark, one caption line; logo sound; ~3 s tail of silence | — |

Replace the content of each slot with the new feature's; keep the slots, their order, the night once, the burst and
the lockup. A feature without an approval step still gets slot 7 for its one moment that waits (an import that
needs review, a match that needs a decision) — skip it only if the feature truly has none, and say so.

## The tools

Use the local `bluefyn-film` MCP tools when present. Identify films by absolute path or by name under the configured films directory. For background MCP renders check `job_status` at most once per minute.

Write `vo/lines.json`, `film.json`, `sound.json` and `comp.html` in the selected film folder. Without MCP use `node "<plugin>/dist/cli.mjs" help`, where `<plugin>` is two levels above this skill's real directory. Use `setup --browser` for key entry, `new` for `new_film` and `render --final` for final output. CLI jobs run in the foreground.

## Before anything

1. `doctor`. Every line must be ✓. No key → call `set_elevenlabs_key`: it opens a private page in the user's
   browser where they paste it, and it is saved on their computer only. Never ask for the key in chat, never print
   it, never write it anywhere yourself. Anything else ✗ → give the user the fix line `doctor` printed.
2. Use `onetake` when installed for composition and render guidance. Read `../build-mockup/references/craft.md` and `../build-mockup/references/motion.md` for UI, and `references/template-map.md` before editing `comp.html`.
3. For supplied clips, use an available video analyzer or the installed onetake `analyze_ref.py` to extract timing and style cues.

## The protocol

**1 · Locate the feature.** Use the requested backend checkout and branch. For the latest version, inspect `git worktree list` and recent commits touching `apps/web/src/features/` and the related server code. Check strings, states, schedules, triggers, limits and approvals. Record branch and date in `film.json` under `feature`.

**2 · Script the narration.** 10–14 lines in `vo/lines.json` (`id`, `gap` = seconds of silence before it, `text`).
Plain, second person, the mechanism said simply ("it stops and asks"), never parameters ("within 3 days"); a
provider named only as an example. One line per slot or beat; a short line alone before the yes. Every claim
checked against the code in step 1 — list each claim and the file that proves it in the film's README. Spellings
the voice gets wrong go in `film.json` → `say`.

**3 · Show the user the plan** before building: the line-by-line script beside the slot table (what is on screen
for each line), and anything the code could not confirm. Wait for a go-ahead or changes.

**4 · Make the folder and the voice.**
`new_film` with `<feature>-film` (the Bots film, playing, plus motion.js and look.js). Edit `vo/lines.json`,
`film.json` and `sound.json` (a section's `at` is the line where it starts), then `voiceover` → `vo/*.mp3`,
`vo/plan.json`, `timing.js`, `vo/voice.wav`.
Every beat is keyed to a word: `W('vo-03', 'name')`. Rewrite the `T` block first, then each slot's DOM and its
`seek` section, one slot at a time, checking with `stills` (times in seconds) after each.

**5 · Rebuild the UI** from the real components: the product's exact strings for the 3–7 things the story is
about, quiet placeholder lines elsewhere (Stageshow, Restraint); real chrome (rail, header, composer); the
product's own icons and colours. Oversized: the UI fills the frame, the camera closes in on the part being
talked about. Hand and camera targets are measured from the DOM (`TARGETS`, `measure()`), never hard-coded.
Content moves, never swaps: a row opens its space, a status rolls, a dialog becomes a window.

**6 · Sound.** `sound` (ElevenLabs Music by sections + the SFX prompts in `sound.json`;
cached, so it re-bills only what changed), then `mix`. Effects come from `window.__events()`;
add events for new beats with the existing kinds (see the map). Fewer sounds than beats.

**7 · Draft, verify, send.**
`render` (out/draft.mp4, 1920×1080 30 fps with shutter blur, ~3–4 min, in the background; `job_status` until
done), `verify` (onetake's oracle; a narrated film may fail only the "quiet audio" leg — say so), `share`
(out/<folder>-1080p.mp4 under 25 MB). Look at `stills` of every slot yourself before sending. Give the user the share
copy (SendUserFile where there is one, else its path) and wait for review.

**8 · Final, only after the user accepts.** `render` with `final` (3840×2160 60 fps, ~25 min in the background;
say so), then `share` again. Send the 1080p copy; give the path of the 4K master.

## Brand (fixed)

- Paper `#f5f5f5`, ink `#1c1919`, Bluefyn blue `#0035a6`, sky `#91cfff`, frost `#e9f1fc`, night `#141313`; Geist
  and Geist Mono (inlined by the `build` tool). A pastel field per object/bot is fine; purple-gradient "AI" is not.
- Red and green only for a worded verdict ("Approved", "Failed"), never as decoration.
- Brand devices to draw from: the ledger symbol (logo built from running mono text), text-filled solids (the
  posters), blue highlight blocks on a key phrase, the digit field (only in the night), the wordmark lockup.
- **Never** the landing hero (orange/lilac gradient sky, blue fin in water rings): no sunset sea, no fin rising
  from water. The bot mark called "fin" (the logo's top-left blade) is fine.

## Camera, motion, sound (what the reviews settled)

- Camera still except to close in: fit-to-content keys on measured rects, soft S-curves, no drift, no shake,
  no whips. Holds between moves.
- A pointing hand causes every UI reaction; presses visible; it travels in shallow arcs timed by distance.
- Every section boundary carries something (a shape, a card, the window); bare cuts only in the burst.
- Voice: Bella (`hpp4J3VqNfWAUOO0d1Us`), `eleven_v4`, stability 0.6, similarity 0.75, request stitching.
- Music under the voice (−5 dB, ducked −7 dB while she talks); the pause sinks it; −16 LUFS / −3.5 dBTP.

More: [references/template-map.md](references/template-map.md) (what each part of `comp.html` does, what to keep),
[references/lessons.md](references/lessons.md) (every fix the Bots and Treasury films needed).
