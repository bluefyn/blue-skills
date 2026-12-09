// Direction helpers for a demo video. Part of the /blue:record-demo kit.
// A demo's script.mjs calls direct() with its scenes, clicks and captions. direct() opens the demo's page in
// headless Chrome, records it as JPEG frames with timestamps, and logs every key press, click, zoom and card
// change on the frames' clock, so make-audio.mjs can put the sound on the same moments.
// Usage, from the script: await direct(import.meta.url, async (d) => { ... })   run as: node script.mjs <frames-dir>
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Mirrors stage.tsx.
const CAMERA_MS = 1100;
/** How long the title sting takes to land on the full logo, with a beat to read it. */
const STING_MS = 5800;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

class DemoRecordingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DemoRecordingError';
  }
}

/** Chrome reports this as an uncaught error though nothing broke. */
const HARMLESS = /ResizeObserver loop/;

export async function direct(scriptUrl, run) {
  const out = process.argv[2];

  if (!out) throw new DemoRecordingError('Usage: node script.mjs <frames-dir>');

  // The page is the demo folder's index.html, served by Vite from apps/web.
  const folder = dirname(fileURLToPath(scriptUrl));
  const root = folder.lastIndexOf('/apps/web/');

  if (root < 0) throw new DemoRecordingError(`The demo folder must be inside apps/web, got ${folder}`);

  const origin = `http://localhost:${process.env.DEMO_PORT ?? 4410}`;
  const url = `${origin}/${folder.slice(root + '/apps/web/'.length)}/index.html`;

  // The frames directory is cleared before a take. Refuse anything that isn't an earlier recording, so a
  // mistyped path can't delete a folder of something else.
  const existing = await readdir(out).catch(() => []);

  if (existing.length && !existing.includes('frames.json')) throw new DemoRecordingError(`${out} isn't empty and isn't a recording. Pass a new folder for the frames.`);

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  // Playwright's own headless shell may not be downloaded; the installed Google Chrome is enough.
  const browser = await chromium.launch({ channel: 'chrome' });

  // Chrome closes however the take ends, a page that fails to load included.
  try {
    await record(browser, { origin, url, out }, run);
  } finally {
    await browser.close();
  }
}

/** One take in an open browser: loads the demo's page, runs the script, and writes the frames and the event log. */
async function record(browser, { origin, url, out }, run) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });

  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });

  const page = await context.newPage();
  const problems = [];
  const consoleErrors = [];

  page.on('pageerror', (error) => {
    if (!HARMLESS.test(String(error))) problems.push(String(error));
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto(url);

  try {
    await page.waitForFunction(() => Boolean(window.__video), null, { timeout: 30_000 });
  } catch {
    // A wrong import in demo.tsx is the usual cause, and Vite reports it on the page's console.
    throw new DemoRecordingError([`${url} never mounted the stage, so demo.tsx did not load.`, ...problems, ...consoleErrors].join('\n'));
  }

  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);

  // ── Frame capture and event log ───────────────────────────────────────────────

  const frames = [];
  const writes = [];
  const events = [];
  const cdp = await context.newCDPSession(page);
  const now = () => Date.now() / 1000;
  const log = (type, extra = {}) => events.push({ t: now(), type, ...extra });
  let recording = false;

  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);

    const file = `f${String(frames.length).padStart(5, '0')}.jpg`;

    frames.push({ file, t: metadata.timestamp ?? now() });
    writes.push(writeFile(`${out}/${file}`, Buffer.from(data, 'base64')));
  });

  // ── Helpers ───────────────────────────────────────────────────────────────────

  // A fixed seed, so every take types with the same rhythm.
  let seed = 7;

  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;

    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const hold = (ms) => page.waitForTimeout(ms);
  const video = (fn, arg) => page.evaluate(fn, arg);
  let cursor = { x: 1180, y: 640 };

  /** Shows a card, or with null the product window. The first card starts the recording; the video opens on the poster, then on it. */
  async function card(value) {
    const kind = value?.kind ?? 'none';
    const first = !recording;

    if (first) {
      await video((c) => window.__video.card(c), value);
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
      await page.mouse.move(cursor.x, cursor.y);
      recording = true;
    }

    log('card', { kind });

    if (!first) await video((c) => window.__video.card(c), value);
  }

  /**
   * Opens a section: its card covers the window while the scene switches underneath, then the window shows.
   * `value` is the section card without its `kind`.
   */
  async function section(sceneName, value, { hold: shown = 3200, settle = 900 } = {}) {
    await card({ kind: 'section', ...value });
    await video((s) => window.__video.scene(s), sceneName);
    await hold(shown);
    await card(null);
    await hold(settle);
  }

  /** The title sting, held until the logo has landed. Use it to open and to close the video. */
  async function logo(line) {
    await card({ kind: 'logo', line });
    await hold(STING_MS);
  }

  async function glide(x, y, duration = 650) {
    const from = cursor;
    const steps = Math.max(8, Math.round(duration / 16));

    for (let step = 1; step <= steps; step += 1) {
      const k = ease(step / steps);

      await page.mouse.move(from.x + (x - from.x) * k, from.y + (y - from.y) * k);
      await hold(12);
    }

    cursor = { x, y };
  }

  /** Moves the cursor onto a locator, scrolling it into view first. */
  async function pointAt(locator, duration) {
    await locator.scrollIntoViewIfNeeded();

    const box = await locator.boundingBox();

    if (!box) throw new DemoRecordingError(`No box for ${locator}`);

    await glide(box.x + box.width / 2, box.y + box.height / 2, duration);
  }

  async function click(locator, { before = 180, after = 450, duration } = {}) {
    await pointAt(locator, duration);
    await hold(before);
    log('down', { x: cursor.x });
    await page.mouse.down();
    await hold(90);
    log('up', { x: cursor.x });
    await page.mouse.up();
    await hold(after);
  }

  /** Types one key at a time, with a human rhythm, logging each press for the keyboard sound. */
  async function type(text) {
    for (const char of text) {
      log('key', { kind: char === ' ' ? 'space' : 'char' });
      await page.keyboard.type(char);
      await hold(48 + random() * 80 + (char === ' ' ? 40 : 0));
    }
  }

  async function press(keys) {
    log('key', { kind: 'mod' });
    await page.keyboard.press(keys);
  }

  /** Zooms the product window onto a locator (null zooms out); the cursor travels with the content. */
  async function zoom(locator, scale = 1.6) {
    const box = locator ? await locator.boundingBox() : null;

    if (locator && !box) throw new DemoRecordingError(`No box to zoom on for ${locator}`);
    const landed = await video(([b, s, p]) => window.__video.focus(b, s, p), [box, scale, cursor]);

    log(box ? 'zoom-in' : 'zoom-out');
    await hold(CAMERA_MS + 150);
    cursor = landed;
    await page.mouse.move(landed.x, landed.y);
  }

  /** Points at an element, zooms on it for a moment, then zooms back out. It scrolls the element into view first. */
  async function spotlight(locator, { scale = 1.6, hold: shown = 1800 } = {}) {
    await pointAt(locator, 600);
    await zoom(locator, scale);
    await hold(shown);
    await zoom(null);
  }

  const helpers = {
    page,
    card,
    logo,
    section,
    spotlight,
    hold,
    click,
    type,
    press,
    zoom,
    pointAt,
    caption: (text) => video((t) => window.__video.caption(t), text),
    scene: (name) => video((s) => window.__video.scene(s), name),
    /** The open dialog, for locators inside it. */
    dialog: () => page.getByRole('dialog'),
    /** Marks this moment as the poster frame make-video.sh saves next to the video. */
    poster: () => log('poster'),
  };

  try {
    await run(helpers);

    if (!recording) throw new DemoRecordingError('The script showed no card, so nothing was recorded. Start it with logo() or card().');
  } finally {
    const end = now();

    if (recording) await cdp.send('Page.stopScreencast').catch(() => undefined);

    const pending = await video(() => window.__video.unanswered()).catch(() => []);

    await Promise.all(writes);
    await writeFile(`${out}/frames.json`, JSON.stringify({ frames, end, events }, null, 1));

    const seconds = frames.length ? (end - frames[0].t).toFixed(1) : '0';

    process.stdout.write(`${frames.length} frames, ${events.length} events, ${seconds} s\n`);

    if (pending.length) process.stdout.write(`${pending.length} API calls had no answer from stubApi and stayed pending:\n  ${pending.join('\n  ')}\n`);

    // A take the page broke is not a video. The frames stay, to see what it looked like.
    if (problems.length) {
      process.stdout.write(`${problems.length} page errors, so this take fails:\n${problems.slice(0, 5).join('\n')}\n`);
      process.exitCode = 1;
    }
  }
}
