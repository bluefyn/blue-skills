// The score and the recorded effects, made with ElevenLabs Music and Sound Effects from <film>/sound.json.
//
//   bluefyn-film sound <film> [music|sfx]
//
// Writes <film>/music/score.mp3 (composed section by section on the film's clock, vo/plan.json) and <film>/sfx/<name>.mp3.
// A file is only made again when its prompt or length changed (<film>/music/.cache.json), so re-running costs nothing.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

const film = pathToFileURL(`${process.argv[2]}/`);
const only = process.argv[3];
const spec = JSON.parse(await readFile(new URL("sound.json", film), "utf8"));
const plan = JSON.parse(await readFile(new URL("vo/plan.json", film), "utf8"));
for (const d of ["music", "sfx"]) mkdirSync(new URL(`${d}/`, film), { recursive: true });
const cachePath = new URL("music/.cache.json", film);
const cache = existsSync(cachePath) ? JSON.parse(await readFile(cachePath, "utf8")) : {};
const client = new ElevenLabsClient();

const ms = (s) => Math.round(s * 1000);
function startOf(at) {
  if (!at) return 0;
  const [id, offset = 0] = at;
  const line = plan.lines.find((l) => l.id === id);
  if (!line) throw new Error(`sound.json: no narration line ${id} in vo/plan.json`);
  return line.start + offset;
}

async function save(stream, url) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  await writeFile(url, Buffer.concat(chunks));
}

async function once(key, what, make) {
  const hash = createHash("sha256").update(JSON.stringify(what)).digest("hex");
  if (cache[key] === hash) return false;
  await make();
  cache[key] = hash;
  await writeFile(cachePath, `${JSON.stringify(cache, null, 1)}\n`);
  return true;
}

// ── the score: one section per stretch of the film, so its changes land where the picture changes ──
const M = spec.music;
const cuts = [...M.sections.map((s) => startOf(s.at)), plan.dur];
const sections = M.sections.map((s, i) => ({
  sectionName: s.name,
  positiveLocalStyles: s.positive,
  negativeLocalStyles: s.negative ?? [],
  durationMs: ms(cuts[i + 1] - cuts[i]),
  lines: [],
}));
// The API counts whole sections: the last one takes up the rounding, so the score runs exactly the film's length
sections[sections.length - 1].durationMs += ms(plan.dur) - sections.reduce((n, s) => n + s.durationMs, 0);
for (const s of sections) if (s.durationMs < 3000) throw new Error(`sound.json: section "${s.sectionName}" is ${s.durationMs} ms; ElevenLabs needs at least 3 s`);
const compositionPlan = { positiveGlobalStyles: M.positive, negativeGlobalStyles: M.negative ?? [], sections };

if (!only || only === "music") {
  const made = await once("score", compositionPlan, async () => {
    const audio = await client.music.compose({ compositionPlan, modelId: "music_v1", respectSectionsDurations: true, outputFormat: "mp3_44100_192" });
    await save(audio, new URL("music/score.mp3", film));
  });
  process.stdout.write(`score ${made ? "composed" : "unchanged"}: ${sections.map((s) => `${s.sectionName} ${(s.durationMs / 1000).toFixed(1)}s`).join(" · ")}\n`);
}

// ── effects: a few recorded sources; the mix's synthesised palette does the rest ──
if (!only || only === "sfx") {
  for (const [name, [text, durationSeconds]] of Object.entries(spec.sfx)) {
    const made = await once(`sfx-${name}`, { text, durationSeconds }, async () => {
      const audio = await client.textToSoundEffects.convert({ text, durationSeconds, promptInfluence: 0.6, outputFormat: "mp3_44100_128" });
      await save(audio, new URL(`sfx/${name}.mp3`, film));
    });
    process.stdout.write(`sfx ${name} ${made ? "generated" : "unchanged"}\n`);
  }
}
