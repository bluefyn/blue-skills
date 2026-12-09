// Builds a demo video's sound track as a 48 kHz stereo WAV. Part of the /blue:record-demo kit.
// Usage: node make-audio.mjs <frames-dir> <out.wav>
// Key presses are recordings of a Cherry MX Black keyboard (sounds/mxblack, MIT: see the LICENSE.md there).
// The rest is synthesized here: mouse clicks and soft whooshes land on the events record-lib.mjs logged, over
// a light 124 BPM techno track whose arrangement follows the video's cards (pad on the logo, hats on the
// intro, the kick drops with the first section, short breaks on later section cards, kick out for the outro,
// pad tail on the closing logo).
import { readFile, writeFile } from 'node:fs/promises';

const [DIR, OUT] = process.argv.slice(2);

if (!DIR || !OUT) {
  process.stderr.write('Usage: node make-audio.mjs <frames-dir> <out.wav>\n');
  process.exit(2);
}

const SR = 48_000;
const FPS = 60; // encode-video.swift writes the same rate.
const SFX_DELAY = 0.025; // A key or click shows on screen about a frame after the event is logged.
// The poster the encoder puts before the first frame (POSTER_LEAD seconds, make-video.sh sets it). The sound starts
// that much later, counted in whole frames as encode-video.swift counts them, so sound and picture stay on one frame.
const LEAD_SECONDS = Number(process.env.POSTER_LEAD ?? 0);

if (!Number.isFinite(LEAD_SECONDS) || LEAD_SECONDS < 0) {
  process.stderr.write(`POSTER_LEAD must be a number of seconds, got ${process.env.POSTER_LEAD}\n`);
  process.exit(2);
}

const LEAD_FRAMES = Math.trunc(LEAD_SECONDS * FPS);
const LEAD = LEAD_FRAMES / FPS;

const { frames, end, events: rawEvents } = JSON.parse(await readFile(`${DIR}/frames.json`, 'utf8'));
const t0 = frames[0].t - LEAD;
// Exactly the encoded video's length, computed as the encoder computes it.
const duration = (LEAD_FRAMES + Math.floor((end - frames[0].t) * FPS) + 1) / FPS;
const N = Math.ceil(duration * SR);
const events = rawEvents.map((event) => ({ ...event, t: event.t - t0 }));

// ── Building blocks ─────────────────────────────────────────────────────────────

let seed = 11;

const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;

  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);

  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const noise = () => random() * 2 - 1;
const vary = (value, amount) => value * (1 + (random() * 2 - 1) * amount);

/** An RBJ biquad; `set` can retune it while it runs. */
function biquad(type, frequency, q = 0.707) {
  let b0, b1, b2, a1, a2;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  const set = (f, quality = q) => {
    const w = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR;
    const alpha = Math.sin(w) / (2 * quality);
    const cos = Math.cos(w);
    const a0 = 1 + alpha;

    if (type === 'lowpass') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    else if (type === 'highpass') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
    else [b0, b1, b2] = [alpha, 0, -alpha];

    [b0, b1, b2] = [b0 / a0, b1 / a0, b2 / a0];
    a1 = (-2 * cos) / a0;
    a2 = (1 - alpha) / a0;
  };

  set(frequency);

  const run = (x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;

    [x2, x1, y2, y1] = [x1, x, y1, y];

    return y;
  };

  return { run, set };
}

/** A mono sound of `seconds`, filled by `sample(t, i)`. */
function render(seconds, sample) {
  const out = new Float32Array(Math.ceil(seconds * SR));

  for (let i = 0; i < out.length; i += 1) out[i] = sample(i / SR, i);

  return out;
}

/** Adds a mono sound into a stereo bus at `time`, with equal-power pan (-1 left, 1 right). */
function place(bus, sound, time, gain = 1, pan = 0) {
  const start = Math.round(time * SR);
  const left = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain;
  const right = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain;

  for (let i = 0; i < sound.length; i += 1) {
    const at = start + i;

    if (at < 0 || at >= N) continue;

    bus.L[at] += sound[i] * left;
    bus.R[at] += sound[i] * right;
  }
}

const bus = () => ({ L: new Float32Array(N), R: new Float32Array(N) });

/** A small Freeverb: 8 damped combs and 4 allpasses per side. */
function reverb(input, { room = 0.82, damp = 0.35, wet = 1 } = {}) {
  const scale = SR / 44_100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const allpasses = [556, 441, 341, 225];
  const out = bus();

  for (const [side, spread] of [
    ['L', 0],
    ['R', 23],
  ]) {
    const source = input[side];
    const sum = new Float32Array(N);

    for (const length of combs) {
      const size = Math.round((length + spread) * scale);
      const line = new Float32Array(size);
      let index = 0;
      let store = 0;

      for (let i = 0; i < N; i += 1) {
        const y = line[index];

        store = y * (1 - damp) + store * damp;
        line[index] = source[i] * 0.015 + store * room;
        index = (index + 1) % size;
        sum[i] += y;
      }
    }

    for (const length of allpasses) {
      const size = Math.round((length + spread) * scale);
      const line = new Float32Array(size);
      let index = 0;

      for (let i = 0; i < N; i += 1) {
        const buffered = line[index];
        const y = -sum[i] + buffered;

        line[index] = sum[i] + buffered * 0.5;
        index = (index + 1) % size;
        sum[i] = y;
      }
    }

    for (let i = 0; i < N; i += 1) out[side][i] = sum[i] * wet;
  }

  return out;
}

function mix(target, source, gain = 1) {
  for (let i = 0; i < N; i += 1) {
    target.L[i] += source.L[i] * gain;
    target.R[i] += source.R[i] * gain;
  }
}

// ── Sound effects ───────────────────────────────────────────────────────────────

/** The loudest sample of a sound. */
const loudest = (sound) => sound.reduce((most, y) => Math.max(most, Math.abs(y)), 0);

/**
 * One recording from sounds/mxblack: a 16-bit mono WAV at 48 kHz. The silence before the key lands is cut,
 * so the sound plays on the event.
 */
async function recording(name) {
  const wav = await readFile(new URL(`./sounds/mxblack/${name}.wav`, import.meta.url));
  let offset = 12;
  let format = null;
  let data = null;

  while (offset + 8 <= wav.length && !data) {
    const id = wav.toString('ascii', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);

    if (id === 'fmt ') format = { channels: wav.readUInt16LE(offset + 10), rate: wav.readUInt32LE(offset + 12), bits: wav.readUInt16LE(offset + 22) };
    if (id === 'data') data = wav.subarray(offset + 8, offset + 8 + size);

    offset += 8 + size + (size % 2);
  }

  if (!data || format?.channels !== 1 || format.rate !== SR || format.bits !== 16) {
    process.stderr.write(`sounds/mxblack/${name}.wav must be a 16-bit mono WAV at ${SR} Hz\n`);
    process.exit(1);
  }

  const samples = Float32Array.from({ length: Math.floor(data.length / 2) }, (_, i) => data.readInt16LE(i * 2) / 32768);
  const lead = Math.round(0.001 * SR);
  const tail = Math.round(0.003 * SR);
  const audible = loudest(samples) * 0.05;
  const lands = samples.findIndex((y) => Math.abs(y) > audible);
  const sound = samples.slice(Math.max(0, lands - lead));

  // Short fades, so neither cut can click.
  for (let i = 0; i < lead; i += 1) sound[i] *= i / lead;
  for (let i = 0; i < tail; i += 1) sound[sound.length - 1 - i] *= i / tail;

  return sound;
}

const recordings = (names) => Promise.all(names.map(recording));
const rowPresses = await recordings(['press-GENERIC_R0', 'press-GENERIC_R1', 'press-GENERIC_R2', 'press-GENERIC_R3', 'press-GENERIC_R4']);
const [spacePress, enterPress, keyRelease, spaceRelease, enterRelease] = await recordings(['press-SPACE', 'press-ENTER', 'release-GENERIC', 'release-SPACE', 'release-ENTER']);

/**
 * What each kind of key event plays, and how long the key stays down. A letter is one of the five rows of
 * the keyboard; a named key (Enter, Escape, a shortcut) is the Enter key.
 */
const KEYS = {
  char: { press: rowPresses, release: keyRelease, held: 0.085 },
  space: { press: [spacePress], release: spaceRelease, held: 0.1 },
  mod: { press: [enterPress], release: enterRelease, held: 0.11 },
};

// One gain for every recording, so the press, the quieter release and the louder space bar keep the balance
// they were recorded with. It puts the loudest letter at KEY_PEAK.
const KEY_PEAK = 0.45;
const KEY_GAIN = KEY_PEAK / Math.max(...rowPresses.map(loudest));

/** A recording played a little faster or slower, so no two presses of a key are the same sound. */
function retuned(sound, rate) {
  const out = new Float32Array(Math.floor((sound.length - 1) / rate));

  for (let i = 0; i < out.length; i += 1) {
    const at = i * rate;
    const k = Math.floor(at);

    out[i] = sound[k] + (sound[k + 1] - sound[k]) * (at - k);
  }

  return out;
}

/** One keystroke: the press on the event, the release when the finger lifts. */
function keyStroke(target, kind, time) {
  const key = KEYS[kind] ?? KEYS.char;
  const press = key.press[Math.floor(random() * key.press.length)];
  const rate = vary(1, 0.025);
  const gain = KEY_GAIN * vary(1, 0.12);
  const pan = (random() * 2 - 1) * 0.15;

  place(target, retuned(press, rate), time, gain, pan);
  place(target, retuned(key.release, rate), time + vary(key.held, 0.2), gain, pan);
}

/** A mouse button: a short bright tick with a little body; the release is quieter and higher. */
function mouseClick(up) {
  const high = biquad('highpass', up ? 2600 : 2000, 0.8);
  const pitch = vary(up ? 3300 : 2700, 0.06);

  return render(0.05, (t) => {
    let y = high.run(noise() * Math.exp(-t / 0.0007)) * 0.9;

    y += Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t / 0.0022) * 0.35;
    y += Math.sin(2 * Math.PI * 140 * t) * Math.exp(-t / 0.006) * (up ? 0.1 : 0.22);

    return y * (up ? 0.6 : 1);
  });
}

/** Filtered air that sweeps up (zoom in) or down (zoom out) over the camera move. */
function whoosh(upward, seconds = 1.0) {
  const band = biquad('bandpass', 400, 1.4);

  return render(seconds, (t, i) => {
    const k = t / seconds;

    if (i % 32 === 0) band.set(upward ? 350 * 6 ** k : 2100 / 6 ** k, 1.4);

    return band.run(noise()) * Math.sin(Math.PI * k) ** 2;
  });
}

const sfx = bus();
const keys = bus();

for (const event of events) {
  const t = event.t + SFX_DELAY;
  const pan = event.x === undefined ? 0 : (event.x / 1280 - 0.5) * 0.7;

  if (event.type === 'key') keyStroke(keys, event.kind, t);
  if (event.type === 'down') place(sfx, mouseClick(false), t, 0.5, pan);
  if (event.type === 'up') place(sfx, mouseClick(true), t, 0.5, pan);
  if (event.type === 'zoom-in') place(sfx, whoosh(true), event.t - 0.05, 0.1);
  if (event.type === 'zoom-out') place(sfx, whoosh(false), event.t - 0.05, 0.08);
  if (event.type === 'card' && ['intro', 'section', 'stack', 'outro'].includes(event.kind)) place(sfx, whoosh(true, 0.8), event.t - 0.1, 0.06);

  // The title sting: air as the symbol settles, then a longer sweep as the wordmark slides out (stage.tsx STING).
  if (event.type === 'card' && event.kind === 'logo') {
    place(sfx, whoosh(false, 0.9), event.t + 2.4, 0.05);
    place(sfx, whoosh(true, 1.3), event.t + 3.35, 0.08);
  }
}

// ── Arrangement from the cards ──────────────────────────────────────────────────

const cards = events.filter((event) => event.type === 'card');
const firstAt = (kind, after = -1) => cards.find((card) => card.kind === kind && card.t > after)?.t;
const sections = cards.filter((card) => card.kind === 'section').map((card) => card.t);
const BEAT = 60 / 124;
// The kick's first downbeat lands on the first section card. A short demo may skip a kind of card, so each
// mark falls back to the next best moment.
const origin = sections[0] ?? firstAt('intro') ?? firstAt('none') ?? 0;
const intro = firstAt('intro') ?? origin;
const closing = cards.findLast((card) => card.kind === 'logo' && card.t > origin)?.t ?? duration;
const outro = firstAt('outro') ?? closing;
/** Later section cards are short breaks: no kick from the card until it closes. */
const breaks = sections.slice(1).map((start) => ({ start, end: firstAt('none', start) ?? start }));

const inBreak = (t) => breaks.some((range) => t >= range.start && t < range.end);
const groove = (t) => t >= origin && t < outro && !inBreak(t);
const hatsOn = (t) => t >= intro - 0.01 && t < closing;
const arpOn = (t) => t >= (sections[1] ?? origin + 16 * BEAT) && t < closing && !inBreak(t);

// Two bars per chord: Am7, Fmaj7, Cmaj7, Em7. MIDI note numbers.
const CHORDS = [
  { root: 33, notes: [57, 60, 64, 67] },
  { root: 29, notes: [53, 57, 60, 64] },
  { root: 36, notes: [55, 60, 64, 71] },
  { root: 28, notes: [55, 59, 62, 64] },
];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const chordAt = (t) => CHORDS[(((Math.floor((t - origin) / (8 * BEAT)) % 4) + 4) % 4)];

const firstBeat = Math.ceil((0 - origin) / BEAT);
const lastBeat = Math.floor((duration - origin) / BEAT);
const kicks = [];

// ── Music ───────────────────────────────────────────────────────────────────────

function kickSound() {
  let phase = 0;

  return render(0.45, (t) => {
    phase += (2 * Math.PI * (47 + 130 * Math.exp(-t / 0.026))) / SR;

    const y = Math.sin(phase) * Math.exp(-t / 0.26) * Math.min(1, t / 0.001) + noise() * Math.exp(-t / 0.0012) * 0.12;

    return Math.tanh(1.7 * y) / Math.tanh(1.7);
  });
}

function hatSound(open) {
  const high = biquad('highpass', 7600, 0.9);
  const air = biquad('highpass', 7600, 0.9);

  return render(open ? 0.3 : 0.08, (t) => air.run(high.run(noise())) * Math.exp(-t / (open ? 0.1 : 0.016)));
}

function clapSound() {
  const band = biquad('bandpass', 1400, 0.8);

  return render(0.35, (t) => {
    const bursts = [0, 0.011, 0.022].reduce((sum, at) => sum + (t >= at ? Math.exp(-(t - at) / 0.004) : 0), 0);
    const tail = t >= 0.026 ? Math.exp(-(t - 0.026) / 0.085) * 0.7 : 0;

    return band.run(noise()) * (bursts + tail);
  });
}

function bassNote(midi, accent) {
  const f = hz(midi);
  const low = biquad('lowpass', 900, 1.1);
  let phase = 0;

  return render(0.16, (t, i) => {
    phase = (phase + f / SR) % 1;

    if (i % 16 === 0) low.set(170 + (accent ? 900 : 600) * Math.exp(-t / 0.045), 1.1);

    const saw = phase * 2 - 1;
    const sub = Math.sin(2 * Math.PI * phase);
    const env = Math.min(1, t / 0.002) * Math.exp(-t / 0.075);

    return low.run(saw * 0.7 + sub * 0.5) * env;
  });
}

function pluck(midi) {
  const f = hz(midi);

  return render(0.4, (t) => {
    const env = Math.min(1, t / 0.002) * Math.exp(-t / 0.11);

    return (Math.sin(2 * Math.PI * f * t + Math.sin(2 * Math.PI * f * 2 * t) * 0.6 * Math.exp(-t / 0.05)) * env) / 1.2;
  });
}

const KICK = kickSound();
const HAT = hatSound(false);
const OPEN_HAT = hatSound(true);
const CLAP = clapSound();

const drums = bus();
const bass = bus();
const arp = bus();
const send = bus();

for (let beat = firstBeat; beat <= lastBeat; beat += 1) {
  const t = origin + beat * BEAT;
  const inBar = ((beat % 4) + 4) % 4;

  if (groove(t)) {
    place(drums, KICK, t, 0.3);
    kicks.push(t);

    if (inBar === 1 || inBar === 3) {
      place(drums, CLAP, t, 0.06, 0.05);
      place(send, CLAP, t, 0.08);
    }

    // The rolling offbeat bass: three sixteenths after every kick.
    const chord = chordAt(t);

    for (const step of [1, 2, 3]) place(bass, bassNote(chord.root + 12, step === 2), t + (step * BEAT) / 4, step === 2 ? 0.14 : 0.11);
  }

  if (hatsOn(t)) {
    const full = groove(t) || t >= outro;

    place(drums, OPEN_HAT, t + BEAT / 2, full ? 0.06 : 0.045, 0.2);

    if (full) for (const step of [0, 1, 3]) place(drums, HAT, t + (step * BEAT) / 4, step === 0 ? 0.03 : 0.05, -0.25);
  }

  if (arpOn(t)) {
    const notes = chordAt(t).notes;
    const pattern = [0, 2, 1, 3];

    for (let step = 0; step < 4; step += 1) {
      const note = notes[pattern[step]] + 12;
      const at = t + (step * BEAT) / 4;

      place(arp, pluck(note), at, 0.06, step % 2 ? 0.35 : -0.35);
      // A dotted-eighth echo, quieter, for space.
      place(arp, pluck(note), at + BEAT * 0.75, 0.025, step % 2 ? -0.35 : 0.35);
    }
  }
}

// Risers lead into the first drop and back out of every break.
for (const target of [origin, ...breaks.map((range) => range.end)]) {
  const band = biquad('bandpass', 400, 1.2);
  const seconds = 1.8;
  const riser = render(seconds, (t, i) => {
    const k = t / seconds;

    if (i % 32 === 0) band.set(400 * 10 ** k, 1.2);

    return band.run(noise()) * k * k;
  });

  place(send, riser, target - seconds, 0.5);
  place(drums, riser, target - seconds, 0.05);
}

// The pad: detuned saws through a soft low-pass, chord to chord, under everything.
const pad = bus();

{
  const voices = [];

  for (const notes of CHORDS.map((chord) => chord.notes)) for (const midi of notes) for (const cents of [-9, 0, 8]) voices.push({ midi, cents });

  const low = [biquad('lowpass', 1000, 0.6), biquad('lowpass', 1000, 0.6)];
  const phases = new Float64Array(voices.length).map(() => random());
  const level = new Float32Array(CHORDS.length);

  for (let i = 0; i < N; i += 1) {
    const t = i / SR;
    const current = CHORDS.indexOf(chordAt(t));

    // Each chord fades in over 0.6 s and the last one out over 0.8 s, so changes cross-fade.
    for (let c = 0; c < CHORDS.length; c += 1) level[c] += ((c === current ? 1 : 0) - level[c]) * (c === current ? 1 / (0.6 * SR) : 1 / (0.8 * SR)) * 4;

    if (i % 64 === 0) {
      const cutoff = 800 + 450 * Math.sin((2 * Math.PI * t) / 9);

      low[0].set(cutoff, 0.6);
      low[1].set(cutoff * 1.04, 0.6);
    }

    let left = 0;
    let right = 0;

    voices.forEach((voice, v) => {
      const c = Math.floor(v / 12);

      if (level[c] < 1e-4) return;

      phases[v] = (phases[v] + (hz(voice.midi) * 2 ** (voice.cents / 1200)) / SR) % 1;

      const y = (phases[v] * 2 - 1) * level[c];

      if (voice.cents <= 0) left += y;
      if (voice.cents >= 0) right += y;
    });

    pad.L[i] = low[0].run(left) * 0.07;
    pad.R[i] = low[1].run(right) * 0.07;
  }
}

/** Kick sidechain: the pad, bass and arp dip under each kick, the techno pump. */
function duck(target, depth) {
  let k = 0;

  for (let i = 0; i < N; i += 1) {
    const t = i / SR;

    while (k + 1 < kicks.length && kicks[k + 1] <= t) k += 1;

    const since = kicks.length && kicks[k] <= t ? t - kicks[k] : 10;
    const gain = 1 - depth * Math.exp(-since / 0.11);

    target.L[i] *= gain;
    target.R[i] *= gain;
  }
}

duck(pad, 0.55);
duck(bass, 0.35);
duck(arp, 0.3);
mix(send, pad, 0.6);
mix(send, arp, 0.8);

const music = bus();

mix(music, drums);
mix(music, bass);
mix(music, pad);
mix(music, arp);
mix(music, reverb(send, { room: 0.84, damp: 0.4 }), 0.9);

// ── Master ──────────────────────────────────────────────────────────────────────

const MUSIC_LEVEL = 0.42;
const master = bus();

mix(master, music, MUSIC_LEVEL);
mix(master, sfx);
mix(master, reverb(sfx, { room: 0.5, damp: 0.6 }), 0.25);
// The keys go in dry: the recordings already carry the room they were made in.
mix(master, keys);

let peak = 0;

for (let i = 0; i < N; i += 1) {
  const t = i / SR;
  // The fade-in starts with the title sting, after the silent poster.
  const fade = Math.min(1, (t - LEAD) / 1.2, (duration - t) / 2.5);

  for (const side of ['L', 'R']) {
    const y = Math.tanh(master[side][i] * 1.1) * Math.max(0, fade);

    master[side][i] = y;
    peak = Math.max(peak, Math.abs(y));
  }
}

// -2 dBFS: the AAC encoder overshoots between samples, and the level check fails a decoded peak above -0.5 dBFS.
const gain = 0.79 / peak;
const wav = Buffer.alloc(44 + N * 4);

wav.write('RIFF', 0);
wav.writeUInt32LE(36 + N * 4, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(SR, 24);
wav.writeUInt32LE(SR * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(N * 4, 40);

let sumSquares = 0;

for (let i = 0; i < N; i += 1) {
  const left = master.L[i] * gain;
  const right = master.R[i] * gain;

  sumSquares += (left * left + right * right) / 2;
  wav.writeInt16LE(Math.round(left * 32767), 44 + i * 4);
  wav.writeInt16LE(Math.round(right * 32767), 46 + i * 4);
}

await writeFile(OUT, wav);

const rms = 20 * Math.log10(Math.sqrt(sumSquares / N));
const counts = events.reduce((all, event) => ({ ...all, [event.type]: (all[event.type] ?? 0) + 1 }), {});

process.stdout.write(
  `${duration.toFixed(2)} s, ${N} samples, RMS ${rms.toFixed(1)} dBFS, ${kicks.length} kicks, ` + `events ${JSON.stringify(counts)}\n`,
);
