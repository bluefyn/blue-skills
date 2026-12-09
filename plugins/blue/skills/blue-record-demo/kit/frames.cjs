// Looks into a recording's frames. Part of the /blue:record-demo kit.
//   node frames.cjs cards <frames-dir>                        each card change and its time
//   node frames.cjs pick <frames-dir> <out-dir> a=1.5,b=12    the frame at each time (seconds from the start)
//   node frames.cjs poster <frames-dir> <out.jpg>             the frame the script marked with poster()
//   node frames.cjs cadence <frames-dir>                      how evenly the frames are spaced
const fs = require('node:fs');

const [command, dir, ...rest] = process.argv.slice(2);

if (!command || !dir) {
  process.stderr.write('Usage: node frames.cjs cards|pick|poster|cadence <frames-dir> ...\n');
  process.exit(2);
}

const { frames, events } = JSON.parse(fs.readFileSync(`${dir}/frames.json`, 'utf8'));

if (!frames.length) {
  process.stderr.write(`${dir} holds a recording with no frames. Run the script again.\n`);
  process.exit(1);
}

const t0 = frames[0].t;

/** The last frame captured at or before a time; a still screen sends no new frames. */
function frameAt(seconds) {
  let best = frames[0];

  for (const frame of frames) if (frame.t <= t0 + seconds) best = frame;

  return `${dir}/${best.file}`;
}

if (command === 'cards') {
  for (const event of events.filter((e) => e.type === 'card')) process.stdout.write(`${event.kind.padEnd(8)} ${(event.t - t0).toFixed(2)}\n`);
} else if (command === 'pick') {
  const [out, spec] = rest;

  if (!out || !spec) {
    process.stderr.write('Usage: node frames.cjs pick <frames-dir> <out-dir> label=seconds,...\n');
    process.exit(2);
  }

  fs.mkdirSync(out, { recursive: true });

  for (const pair of spec.split(',')) {
    const [label, seconds] = pair.split('=');

    fs.copyFileSync(frameAt(Number(seconds)), `${out}/${label}.jpg`);
  }
} else if (command === 'poster') {
  if (!rest[0]) {
    process.stderr.write('Usage: node frames.cjs poster <frames-dir> <out.jpg>\n');
    process.exit(2);
  }

  const marked = events.find((e) => e.type === 'poster');
  const fallback = events.find((e) => e.type === 'card' && e.kind === 'intro');
  const seconds = marked ? marked.t - t0 : fallback ? fallback.t - t0 + 3 : 3;

  // The video opens on the poster, so it is also the preview Slack shows. Say so when nobody chose it.
  if (!marked) process.stderr.write(`No poster() in the script: using the frame at ${seconds.toFixed(1)} s. The video opens on it, so mark one.\n`);

  fs.copyFileSync(frameAt(seconds), rest[0]);
  process.stdout.write(`poster from ${seconds.toFixed(1)} s\n`);
} else if (command === 'cadence') {
  // Chrome sends a frame only when the screen changes, so a gap of 105 ms or more is normally a still screen.
  // A stalled capture looks the same from the timestamps, so those gaps are printed here and not left out.
  const gaps = frames.slice(1).map((frame, i) => ({ ms: (frame.t - frames[i].t) * 1000, at: frames[i].t - t0 }));
  const moving = gaps.filter((gap) => gap.ms < 105);
  const pauses = gaps.filter((gap) => gap.ms >= 105).sort((a, b) => b.ms - a.ms);
  const smooth = moving.filter((gap) => gap.ms < 21).length;
  const share = moving.length ? `${((100 * smooth) / moving.length).toFixed(1)}% of gaps are one 60 fps frame` : 'nothing moved';
  const longest = pauses.slice(0, 3).map((gap) => `${(gap.ms / 1000).toFixed(1)} s at ${gap.at.toFixed(1)} s`);

  process.stdout.write(`${frames.length} frames; while the screen moves, ${share}\n`);
  process.stdout.write(`${pauses.length} longer gaps, a still screen or a stalled capture${longest.length ? `; the longest: ${longest.join(', ')}` : ''}\n`);
} else {
  process.stderr.write(`Unknown command ${command}\n`);
  process.exit(2);
}
