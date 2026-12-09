// Narration: each line of <film>/vo/lines.json made with ElevenLabs (with the time of every word), laid end to end.
// The film is timed from the words, so a reworded line moves its beats with it.
//
//   bluefyn-film voiceover <film>
//
// Writes <film>/vo/<id>.mp3 (only when its text, the voice or the settings changed), vo/plan.json (where each line
// starts, each word's start and end), timing.js (the same plan as `window.VO`, which comp.html reads) and
// vo/voice.wav (the whole narration on the film's clock, for the mix). Voice and spellings: <film>/film.json.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

const film = pathToFileURL(`${process.argv[2]}/`);
const config = existsSync(new URL("film.json", film)) ? JSON.parse(await readFile(new URL("film.json", film), "utf8")) : {};
/** Bella, a pre-made ElevenLabs voice (female, middle-aged, American): the voice of every Bluefyn film so far. */
const VOICE_ID = config.voice?.id ?? "hpp4J3VqNfWAUOO0d1Us";
const MODEL_ID = config.voice?.model ?? "eleven_v4";
const VOICE_SETTINGS = { stability: config.voice?.stability ?? 0.6, similarityBoost: config.voice?.similarity ?? 0.75 };
/** Spellings the voice says right; a film adds its own in film.json ("say": [["P&L", "P and L"]]). */
const SAY = [
  [/Bluefyn/g, "Bluefin"],
  [/\bAI\b/g, "A.I."],
  [/\bCSV\b/g, "C S V"],
  [/P&L/g, "P and L"],
  ...(config.say ?? []).map(([from, to]) => [new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), to]),
];
/** Silence after the last line, for the closing lockup. */
const TAIL = config.tail ?? 3.2;


const lines = JSON.parse(await readFile(new URL("vo/lines.json", film), "utf8"));
const cachePath = new URL("vo/.cache.json", film);
const cache = existsSync(cachePath) ? JSON.parse(await readFile(cachePath, "utf8")) : {};
const spoken = (text) => SAY.reduce((line, [pattern, said]) => line.replace(pattern, said), text);

// The SDK reads ELEVENLABS_API_KEY from the environment.
const client = new ElevenLabsClient();

/** Words from the character alignment: each word starts with its first letter and ends with its last. */
function wordsOf(alignment) {
  const words = [];
  let word = null;

  alignment.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) {
      word = null;
      return;
    }
    if (!word) {
      word = { w: "", t0: alignment.characterStartTimesSeconds[i], t1: 0 };
      words.push(word);
    }
    word.w += ch;
    word.t1 = alignment.characterEndTimesSeconds[i];
  });

  return words.map(({ w, t0, t1 }) => ({ w, key: w.toLowerCase().replace(/[^a-z0-9']/g, ""), t0: +t0.toFixed(3), t1: +t1.toFixed(3) }));
}

const planned = [];
let clock = 0;

for (const [i, line] of lines.entries()) {
  const mp3 = new URL(`vo/${line.id}.mp3`, film);
  const words = new URL(`vo/${line.id}.words.json`, film);
  const text = spoken(line.text);
  const hash = createHash("sha256").update(JSON.stringify({ text, VOICE_ID, MODEL_ID, VOICE_SETTINGS })).digest("hex");

  if (cache[line.id] !== hash || !existsSync(mp3) || !existsSync(words)) {
    // The neighbouring lines keep the delivery even across clips (request stitching).
    const result = await client.textToSpeech.convertWithTimestamps(VOICE_ID, {
      text,
      modelId: MODEL_ID,
      voiceSettings: VOICE_SETTINGS,
      languageCode: "en",
      outputFormat: "mp3_44100_128",
      previousText: i > 0 ? spoken(lines[i - 1].text) : undefined,
      nextText: i < lines.length - 1 ? spoken(lines[i + 1].text) : undefined,
    });

    await writeFile(mp3, Buffer.from(result.audioBase64, "base64"));
    await writeFile(words, `${JSON.stringify(wordsOf(result.alignment), null, 1)}\n`);
    cache[line.id] = hash;
    await writeFile(cachePath, `${JSON.stringify(cache, null, 1)}\n`);
    process.stdout.write(`${line.id} generated\n`);
  }

  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3.pathname], { encoding: "utf8" }).trim());
  // Each clip ends in 0.2–0.6 s of silence: the next line's gap counts from where the voice stops, not the file.
  const silences = spawnSync("ffmpeg", ["-v", "info", "-i", mp3.pathname, "-af", "silencedetect=n=-45dB:d=0.1", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const lastSilence = [...silences.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1])).pop();
  const spokenFor = lastSilence !== undefined && seconds - lastSilence < 0.8 ? lastSilence : seconds;
  const start = +(clock + line.gap).toFixed(3);

  planned.push({
    id: line.id,
    text: line.text,
    start,
    end: +(start + spokenFor).toFixed(3),
    file: +(start + seconds).toFixed(3),
    words: JSON.parse(await readFile(words, "utf8")).map((w) => ({ ...w, t0: +(start + w.t0).toFixed(3), t1: +(start + w.t1).toFixed(3) })),
  });
  clock = start + spokenFor;
}

const plan = { dur: +(clock + TAIL).toFixed(3), lines: planned };

await writeFile(new URL("vo/plan.json", film), `${JSON.stringify(plan, null, 1)}\n`);
await writeFile(new URL("timing.js", film), `// Generated by bluefyn-film voiceover from vo/lines.json. Don't edit.\nwindow.VO = ${JSON.stringify(plan)};\n`);

// The narration on the film's clock: each line delayed to its start, then summed.
const inputs = planned.flatMap((line) => ["-i", new URL(`vo/${line.id}.mp3`, film).pathname]);
const delays = planned.map((line, i) => `[${i}:a]adelay=${Math.round(line.start * 1000)}:all=1[a${i}]`).join(";");
const mix = `${delays};${planned.map((_, i) => `[a${i}]`).join("")}amix=inputs=${planned.length}:normalize=0,apad=whole_dur=${plan.dur}[out]`;

execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", mix, "-map", "[out]", "-ar", "48000", "-ac", "2", new URL("vo/voice.wav", film).pathname]);

for (const line of planned) process.stdout.write(`${line.id}  ${line.start.toFixed(2).padStart(6)} s → ${line.end.toFixed(2).padStart(6)} s  ${line.text}\n`);
process.stdout.write(`the film is ${plan.dur.toFixed(2)} s\n`);
