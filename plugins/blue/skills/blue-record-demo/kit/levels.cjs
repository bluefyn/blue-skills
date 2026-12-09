// Measures a finished video's sound track, card by card and around key presses and clicks, and fails when the
// track clips or is close to silent. Part of the /blue:record-demo kit.
// Usage: node levels.cjs <decoded.wav> <frames.json>   (the WAV is 48 kHz 16-bit stereo, as afconvert writes it)
const fs = require('node:fs');

const [wavPath, framesPath] = process.argv.slice(2);
const wav = fs.readFileSync(wavPath);
let offset = 12;
let data = null;

while (offset < wav.length) {
  const id = wav.toString('ascii', offset, offset + 4);
  const size = wav.readUInt32LE(offset + 4);

  if (id === 'data') {
    data = wav.subarray(offset + 8, offset + 8 + size);
    break;
  }

  offset += 8 + size;
}

const SR = 48000;
const n = data.length / 4;
const total = n / SR;
const sample = (i, channel) => data.readInt16LE(i * 4 + channel * 2) / 32768;
const db = (v) => 20 * Math.log10(v + 1e-9);

const rms = (a, b) => {
  let s = 0;
  const from = Math.max(0, Math.floor(a * SR));
  const to = Math.min(n, Math.floor(b * SR));

  // Both channels' samples, not their average: sound out of phase between the sides cancels in an average.
  for (let i = from; i < to; i += 1) s += (sample(i, 0) ** 2 + sample(i, 1) ** 2) / 2;

  return db(Math.sqrt(s / Math.max(1, to - from)));
};

const peak = (a, b) => {
  let p = 0;

  // The louder channel, sample by sample: a clip on one side hides in the average of the two.
  for (let i = Math.max(0, Math.floor(a * SR)); i < Math.min(n, Math.floor(b * SR)); i += 1) {
    p = Math.max(p, Math.abs(sample(i, 0)), Math.abs(sample(i, 1)));
  }

  return db(p);
};

const { frames, events: raw } = JSON.parse(fs.readFileSync(framesPath, 'utf8'));
// The poster the encoder puts first (POSTER_LEAD seconds, in whole 60 fps frames as the encoder counts them) moves
// everything in the track that much later, so this report prints video time.
const leadSeconds = Number(process.env.POSTER_LEAD ?? 0);

if (!Number.isFinite(leadSeconds) || leadSeconds < 0) {
  process.stderr.write(`POSTER_LEAD must be a number of seconds, got ${process.env.POSTER_LEAD}\n`);
  process.exit(2);
}

const t0 = frames[0].t - Math.trunc(leadSeconds * 60) / 60;
const events = raw.map((e) => ({ ...e, t: e.t - t0 }));
const cards = events.filter((e) => e.type === 'card');
const loudest = peak(0, total);
const overall = rms(0, total);

process.stdout.write(`sound ${total.toFixed(2)} s, RMS ${overall.toFixed(1)} dBFS, peak ${loudest.toFixed(1)} dBFS\n`);

cards.forEach((card, i) => {
  const a = Math.max(0, card.t);
  const b = cards[i + 1]?.t ?? total;

  if (b - a < 1) return;

  const label = card.kind === 'none' ? 'product' : card.kind;

  process.stdout.write(`  ${label.padEnd(8)} ${a.toFixed(1).padStart(6)}-${b.toFixed(1).padEnd(6)} s  RMS ${rms(a, b).toFixed(1)} dBFS, peak ${peak(a, b).toFixed(1)} dBFS\n`);
});

const median = (values) => values.slice().sort((x, y) => x - y)[Math.floor(values.length / 2)];
const onset = (list) => median(list.map((e) => peak(e.t + 0.02, e.t + 0.05)));
const before = (list) => median(list.map((e) => peak(e.t - 0.04, e.t - 0.005)));

for (const [label, type] of [
  ['keys', 'key'],
  ['clicks', 'down'],
]) {
  const list = events.filter((e) => e.type === type);

  if (list.length) process.stdout.write(`  ${label.padEnd(8)} median peak ${onset(list).toFixed(1)} dBFS, just before ${before(list).toFixed(1)} dBFS\n`);
}

if (loudest > -0.5) {
  process.stdout.write('FAIL: the track peaks above -0.5 dBFS and may clip\n');
  process.exit(1);
}

if (overall < -45) {
  process.stdout.write('FAIL: the track is close to silent\n');
  process.exit(1);
}
