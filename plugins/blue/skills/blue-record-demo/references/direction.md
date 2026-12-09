# Direction

`script.mjs` calls `direct()` from `record-lib.mjs` and gets the helpers below. Every helper that acts on the page returns a promise: `await` it, so the video plays in order. `dialog()`, `poster()` and `page` are plain values and need no `await`.

```js
import { direct } from './record-lib.mjs';

await direct(import.meta.url, async ({ page, card, logo, section, scene, caption, click, type, press, spotlight, zoom, pointAt, hold, dialog, poster }) => {
  await logo('Product update, November 2026');
  // ...
});
```

Recording starts at the first `card()` or `logo()` call. The finished video opens on the poster for half a second, then on that call.

## Helpers

| Helper | Does | Sound |
| --- | --- | --- |
| `logo(line?)` | The title sting, held until the logo has landed (about 6 s). | air as it settles, a sweep as the wordmark slides out |
| `section(scene, card, { hold, settle })` | Opens a section: shows its card (the section card without `kind`), switches to the scene underneath, holds 3.2 s, then shows the window and waits 0.9 s. | a soft whoosh |
| `card(value)` | Shows a card (`references/cards.md`). `card(null)` returns to the product window. | a soft whoosh |
| `scene(name)` | Switches the product window to a scene from `demo.tsx`. Call it while a card covers the window. | |
| `caption(text)` | Sets the line under the window. `caption(null)` clears it. | |
| `click(locator, { before, after, duration })` | Glides the cursor to the element and clicks. `after` is the pause that follows (450 ms by default). | a mouse click |
| `type(text)` | Types into the focused field, one key at a time with a human rhythm. | a recorded Cherry MX Black key, press and release, for each character |
| `press(keys)` | Presses a key or chord: `'Escape'`, `'Meta+A'`. | one key |
| `pointAt(locator, ms?)` | Moves the cursor onto the element without clicking, scrolling it into view first. | |
| `spotlight(locator, { scale, hold })` | Points at the element, zooms on it (1.6) for 1.8 s, and zooms back out. Use it for the one thing a caption is about. | a whoosh up, then down |
| `zoom(locator, scale?)` | Zooms the window onto the element (1.6 by default) and waits for the camera. `zoom(null)` zooms out. Use it when something happens while zoomed in, such as a click. | a whoosh up or down |
| `hold(ms)` | Waits. | |
| `dialog()` | The open dialog, for locators inside it: `dialog().getByRole('button', { name: 'Next' })`. | |
| `poster()` | Marks this moment as the poster frame. The video also opens on it for half a second, so it is the preview Slack shows. A caption takes a moment to change, so hold about 500 ms after `caption()` before marking. | |
| `page` | The Playwright page, for locators and for waiting on something: `await page.getByText('Saved').waitFor()`. | |

The music is a light 124 BPM track that follows the cards: a pad under the title, hats on the intro, the kick from the first section, a short break on each later section card, the kick out for the outro. You don't direct it.

## Pacing

These numbers come from the key issuance video. Start from them.

| Moment | Hold |
| --- | --- |
| Intro card | 6 to 7 s |
| Section card | 3 to 4 s, then `card(null)` and 0.9 s before the first action |
| Stack card | `2 + 0.6 × layers` s, plus 4 to 5 s to read |
| Outro card | 6 to 7 s |
| A new caption with nothing happening | 1 s for every twelve characters, 1.5 s at least |
| After a click that opens or changes something | 0.5 to 1 s (`after`) |
| After typing | 0.5 to 0.7 s |
| On a zoomed element | 1.5 to 2.5 s |

A section runs 20 to 40 seconds. When one runs longer, cut steps before you speed it up: the cursor and the typing are already at the fastest pace that reads as human.

## A section, start to finish

```js
await section('public', { path: '...', title: '...', detail: '...', plate: { ... } });

await click(page.getByRole('button', { name: 'Create key' }).first());
await caption('Name it after the system that will use it');
await type('Billing sync');
await hold(700);
await caption('Choose read, write, or both');
await click(dialog().getByText('Read and write', { exact: true }), { after: 1100 });
await click(dialog().getByRole('button', { name: 'Create key' }), { after: 400 });
await dialog().getByRole('button', { name: /stored the key/i }).waitFor(); // wait for the server's answer
await caption('The full key appears once. Copy it now.');
await zoom(dialog().getByRole('button', { name: /copy/i }).first(), 1.7);
await hold(1500);
await zoom(null);
await caption(null);
```

## Captions

- One idea each, 75 characters at most, so it stays on one line.
- Say what the viewer sees and why it matters: "Agent keys must expire within a year", not "Expiry step".
- Set the caption just before the action it describes, and clear it (`caption(null)`) before a card.
- End a caption with a full stop only when it holds two sentences.

## Finding elements

- Prefer `getByRole` with the visible name, then `getByText(..., { exact: true })`. They break only when the screen's words change, which is when the video needs a re-record anyway.
- Scope to `dialog()` while a dialog is open. The page behind it is hidden from role queries.
- `.first()` and `.nth(n)` pick one when a name repeats.
- After an action that calls the API, wait for what it produces (`.waitFor()`) before the next step. A fixed `hold()` is for the viewer, not for the server.

## Zooms

- Zoom on the one element the caption names. The camera keeps the window covered, so it can't centre an element near an edge; it gets as close as it can.
- A row wider than the zoomed window can't fit: zoom on its left part, hold, then zoom on its right part.
- `spotlight()` scrolls the element into view. `zoom()` doesn't, so `pointAt()` first when the element may be out of view.
- Zoom out before the next click, so the viewer sees where it lands.

## Trying things quickly

A full run records the whole script. To iterate on one part, save a copy of `script.mjs` under another name in the same folder with only that part in it (a card and its hold, or one section) and run it directly:

```bash
node apps/web/tmp/demo-video/<name>/try.mjs apps/web/tmp/demo-video/<name>/.build/try
node apps/web/tmp/demo-video/<name>/frames.cjs pick apps/web/tmp/demo-video/<name>/.build/try apps/web/tmp/demo-video/<name>/.build/try-out a=1.5,b=4
```

The scene's state carries over from earlier sections in the full script (keys created, rows added), so a section tried alone may show different counts.
