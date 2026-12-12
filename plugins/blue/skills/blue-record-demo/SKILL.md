---
name: blue-record-demo
description: "Records real Bluefyn app screens as a local MP4 demo with captions and a poster. For actual UI recordings only."
disable-model-invocation: true
user-invocable: false
---

# BLUE record demo

`<skill>` is the absolute directory containing this SKILL.md. Run bundled commands from the target checkout.

Every Bluefyn demo video is built from the same kit, so they all look and sound alike. The kit is in `kit/`. A demo adds two files of its own: `demo.tsx` (the screens and their fake data) and `script.mjs` (what happens on screen, in order). Everything else is copied from the kit and left as it is.

The reference is the key issuance product update (`examples/key-issuance/`). Match its pacing and tone.

## What you make

- `tmp/demo-videos/<name>/<name>.mp4`: 1920x1080, 60 fps, H.264 with AAC sound.
- `tmp/demo-videos/<name>/<name>-poster.jpg`: one frame, for the post that carries the video. The video also opens on it for half a second, so Slack and players show it as the preview instead of the blank paper the title sting starts on.

Both folders used here (`apps/web/tmp/` and `tmp/`) are gitignored. Nothing in this skill commits, pushes or posts.

A video has this shape, and the kit draws each part:

1. **Title sting.** On plain paper, the page loader settles into the logo.
2. **Intro card.** What changed, in one headline and one sentence.
3. **One section per flow.** A section card names the place in the app, then the real screen plays in a framed window with a cursor, captions and zooms.
4. **Stack card** (optional). The parts of the feature as layers, when they add up to one idea.
5. **Outro card.** Where to find each thing in the app.
6. **Title sting** again.

## What it needs

- macOS with the Xcode command line tools (`swiftc` and `afconvert`). The encoder and the muxer are Swift on AVFoundation, so the kit doesn't run on Linux or Windows yet.
- Google Chrome. Playwright drives the installed Chrome; no browser download is needed.
- Dependencies installed at the repo root and in `apps/web` (it has its own lockfile).

## Steps

### 1. Decide what the video shows

Work from what the user described. If they named a PR, a ticket or a branch, read its diff and spec for what changed. Then find the screens: the route, the page component, the components it renders and the API calls they make. You need those to render the real screens in step 3.

Write a shot list before any code:

| Part | Shows | Caption or card text |
| --- | --- | --- |
| Intro | the one-sentence message | headline and body |
| Section 1 | flow, step by step | one caption per step |
| ... | | |
| Outro | where each thing lives | name and path |

Keep it to what a viewer needs to use the feature. Two to five sections and 60 to 180 seconds is the range that holds attention; cut edge cases and settings nobody asked about. Show the shot list to the user in one message. Go on without waiting when their request already fixed the flow. Ask first when the audience or the flow is unclear, because a wrong shot list costs a full re-record.

### 2. Create the demo folder

```bash
bash "<skill>/kit/new-demo.sh" <name>
```

`<name>` is lowercase with hyphens, for example `key-issuance`. The script copies the kit and the `hello` example into `apps/web/tmp/demo-video/<name>/`. Run it with `--refresh` later to pull a newer kit into an existing demo; it leaves `demo.tsx` and `script.mjs` alone.

### 3. Write `demo.tsx`

It has three parts: fixtures, the fake API, and the scenes. Read `examples/key-issuance/demo.tsx` first.

- **Render the real components.** Import the feature's own page or section components from `@/features/...`. Never rebuild a screen for the video: a viewer who opens the app must find exactly what they saw. A small wrapper is fine when a component needs props or a dialog needs an opener.
- **Fake only the API.** `stubApi()` answers the requests the app's API client makes, so the real queries and mutations run. Return a response for each call the screens make. A call you leave unanswered stays pending, which shows the loading state; the run prints every such call at the end.
- **Keep the fixtures consistent.** What the script creates in one scene must show up in later ones: push new rows into the same arrays the list handlers read. Counts and history should add up across the whole video.
- **Invent the data.** No real customer names, emails, keys or amounts. Use `acme.test` addresses and made-up names.
- **Sign the viewer in.** Screens that check a role read the stored user: `setStorageItem(STORAGE_KEYS.AUTH_USER, { ... role: 'owner' })`.
- **One scene per place in the app.** Each scene has the `path` a user would follow to reach it, shown in the corner while it plays.
- **Add a provider with `wrap`.** The stage already provides the router, the query client, tooltips and toasts. A screen that needs another context gets it through `mountDemo({ wrap: (children) => <Provider>{children}</Provider> })`.

### 4. Write `script.mjs`

The script is the direction: cards, clicks, typing, captions and zooms, in order. `references/direction.md` lists every helper with pacing numbers. `references/cards.md` lists every card and its fields, with length limits.

The rules that matter most:

- **Captions say what is on screen and why it matters**, one idea each, in plain words. Change the caption just before the action it describes.
- **Find elements the way a user does**: `getByRole` with the visible name, `getByText` for labels. These survive restyling, and a failed locator names what was missing.
- **Zoom on the one thing the caption is about**, then zoom back out before the next click.
- **Give reading time.** Hold about a second for every twelve characters on a new card or caption.
- **Mark the poster** with `poster()` on the frame that best sums up the feature. The video opens on it, so it is also the preview in Slack. Mark it after its caption has settled, or the poster carries the caption before it.
- **Only claim what is true.** A card states what the product does today. No compliance badges, numbers or promises that you haven't verified in the code.

Run the `unslop` skill over every card and caption before recording.

### 5. Record and render

Vite must serve `apps/web` on port 4410 (Auth0 sign-in owns port 4000, and the demo page needs none). Start it detached, so it outlives the command:

```bash
/bin/bash -c 'cd apps/web && nohup npx --no-install vite --port 4410 --strictPort > tmp/vite-4410.log 2>&1 & disown'
```

Then:

```bash
apps/web/tmp/demo-video/<name>/make-video.sh
```

It records the script, encodes the frames, builds the sound track from the logged clicks and key presses, joins them, saves the poster and measures the sound. A three-minute video takes about eight minutes, most of it the recording itself and the 60 fps encode. Run it in the background and wait for it; don't poll.

While you are still writing the script, record a shorter one first. A script that only shows the cards, or only one section, finds layout and locator problems in under a minute.

`REUSE_FRAMES=1 apps/web/tmp/demo-video/<name>/make-video.sh` builds the video again from the frames of the last recording, for example after `new-demo.sh <name> --refresh` brought in a newer kit. It records nothing, so it needs no Vite.

### 6. Check the result

"It rendered" isn't evidence. Look at the frames:

```bash
node apps/web/tmp/demo-video/<name>/frames.cjs cards apps/web/tmp/demo-video/<name>/.build/frames
node apps/web/tmp/demo-video/<name>/frames.cjs pick apps/web/tmp/demo-video/<name>/.build/frames <out-dir> intro=8,dialog=21.5
```

`cards` prints when each card starts. `pick` copies the frame at each time you name. Both read recording time: the finished video runs half a second later, because it opens on the poster. The sound report make-video.sh prints at the end is in video time. Read the JPEGs and check:

- [ ] Every card: no text cut off or overflowing, the graphic fully drawn two seconds in.
- [ ] Every section: the caption matches what the screen shows at that moment, and each zoom lands on its target.
- [ ] No frame shows a skeleton, an error, a toast you didn't intend or an empty list.
- [ ] The run listed no unanswered API calls (a page error fails the run on its own), the cadence line says nearly all gaps are one 60 fps frame, and none of the longer gaps it lists falls in the middle of a movement.
- [ ] The sound check printed no `FAIL`: the track doesn't clip and isn't silent.
- [ ] The length is what the shot list planned.

Fix `demo.tsx` or `script.mjs` and render again until all six hold.

### 7. Hand it over

Give the user the paths of the MP4 and the poster, the length, and one line per section on what it shows. Say what you checked and what you didn't. Send the files with the file tool when there is one.

Posting the video (Slack, a PR, Linear) is the user's call: draft the post when asked, and send it only on a clear yes. Delete `apps/web/tmp/demo-video/<name>/.build/` once the video is accepted; the frames take more than a gigabyte.

For recording or render errors, see `references/troubleshooting.md`. If another checkout owns the port, use a free port and set `DEMO_PORT` for the kit.
