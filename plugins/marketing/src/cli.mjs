#!/usr/bin/env node
// bluefyn-film: the Bluefyn film pipeline (narration, score, effects, mix, render) around a comp.html that Claude writes.
// Run `bluefyn-film help`.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { basename, join } from "node:path";

import { askForKey } from "./keypage.mjs";

import { CREDENTIALS, ONETAKE, PYTHON, ROOT, elevenLabsKey, filmDir, placeFilm, readJson, requireElevenLabsKey, saveElevenLabsKey } from "./env.mjs";

const [cmd = "help", ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith("--")));
const args = rest.filter((a) => !a.startsWith("--"));
const opt = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };

function run(bin, argv, { cwd, quiet } = {}) {
  if (!quiet) console.log(`→ ${[bin, ...argv].map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(" ")}`);
  const r = spawnSync(bin, argv, { stdio: "inherit", cwd, env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const has = (bin, argv = ["--version"]) => spawnSync(bin, argv, { stdio: "ignore" }).status === 0;
const onetake = (script) => join(ONETAKE, "scripts", script);
// voiceover and sound are bundled next to this file (dist/) with the ElevenLabs SDK inside them.
const node = (script, argv) => run(process.execPath, [join(ROOT, "dist", script), ...argv]);

function ensureMotion(dir) {
  const src = join(ONETAKE, "lib/motion.js");
  if (!existsSync(join(dir, "motion.js"))) {
    if (!existsSync(src)) { console.error(`onetake is not installed (${ONETAKE}). See \`bluefyn-film doctor\`.`); process.exit(2); }
    cpSync(src, join(dir, "motion.js"));
  }
}

const commands = {
  help() {
    console.log(`bluefyn-film: Bluefyn product films (onetake composition + ElevenLabs narration, music and effects)

  setup [--browser]          save your ElevenLabs API key (${CREDENTIALS}, mode 600); --browser asks in a local page
  doctor                     check the key, onetake, Python, ffmpeg, Chrome
  new <folder>               a new film from the template (the Bots film, which plays as-is)
  voiceover [film]           narration from vo/lines.json → vo/*.mp3, vo/plan.json, timing.js, vo/voice.wav
  sound [film] [music|sfx]   score and effects from sound.json → music/score.mp3, sfx/*.mp3
  build [film]               look.json → look.js (colours, Geist subset to the comp's glyphs)
  mix [film]                 voice + score + effects from the comp's events → out/mix.wav (−16 LUFS)
  stills [film] --times a,b  contact sheet → out/stills.png
  render [film] [--final]    out/draft.mp4 (1920×1080 30 fps) or, once accepted, out/film.mp4 (3840×2160 60 fps)
  share [film]               a 1080p copy under 25 MB → out/<folder>-1080p.mp4
  verify [film]              onetake's oracle on out/draft.mp4
  make [film] [--final]      voiceover → sound → build → mix → render → share

The ElevenLabs key comes from ELEVENLABS_API_KEY, the plugin's setting, or \`setup\`. A relative film folder is looked up
in the current folder, then in BLUEFYN_FILMS_DIR.`);
  },

  async setup() {
    const current = elevenLabsKey();
    if (current.key && !flags.has("--force")) { console.log(`An ElevenLabs key is already set (from ${current.from}). Use --force to replace it.`); return; }
    if (flags.has("--browser")) {
      const { url, done } = await askForKey();
      console.log(`Paste the key in the page that just opened (${url}). Waiting …`);
      const r = await done;
      console.log(r.ok ? `Saved to ${CREDENTIALS}${r.checked ? " (ElevenLabs accepted it)" : ""}.` : `Not saved: ${r.reason}`);
      process.exit(r.ok ? 0 : 1);
    }
    let key = opt("--key") || process.env.ELEVENLABS_API_KEY;
    if (!key && !process.stdin.isTTY) key = readFileSync(0, "utf8");
    if (!key) {
      const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
      rl._writeToOutput = (s) => { if (!s.includes("\n")) rl.output.write(s.startsWith("ElevenLabs") ? s : "*"); };
      key = await new Promise((r) => rl.question("ElevenLabs API key (elevenlabs.io → Developers → API keys): ", (a) => { rl.close(); console.log(); r(a); }));
    }
    if (!key?.trim()) { console.error("No key given."); process.exit(2); }
    saveElevenLabsKey(key);
    console.log(`Saved to ${CREDENTIALS} (readable only by you).`);
  },

  doctor() {
    const ok = (good, label, fix) => { console.log(`${good ? "✓" : "✗"} ${label}${good || !fix ? "" : `\n    fix: ${fix}`}`); return good; };
    const k = elevenLabsKey();
    let all = true;
    all &= ok(!!k.key, `ElevenLabs key${k.from ? ` (${k.from})` : ""}`, "bluefyn-film setup --browser (or, in Claude, the set_elevenlabs_key tool)");
    all &= ok(Number(process.versions.node.split(".")[0]) >= 20, `Node ${process.versions.node} (needs 20+)`, "install Node 20 or newer");
    all &= ok(has("ffmpeg", ["-version"]) && has("ffprobe", ["-version"]), "ffmpeg and ffprobe", "brew install ffmpeg");
    all &= ok(existsSync(join(ONETAKE, "SKILL.md")), `onetake skill (${ONETAKE})`, "install onetake into ~/.claude/skills/onetake (licence: PolyForm Noncommercial; commercial use needs onetake's commercial licence)");
    all &= ok(has(PYTHON, ["-c", "import numpy, scipy, playwright"]), `Python with numpy, scipy, playwright (${PYTHON})`, `${PYTHON} -m pip install numpy scipy playwright && ${PYTHON} -m playwright install chromium`);
    if (flags.has("--online") && k.key) {
      const r = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", "-H", `xi-api-key: ${k.key}`, "https://api.elevenlabs.io/v1/user/subscription"], { encoding: "utf8" });
      all &= ok(r.stdout === "200", `ElevenLabs accepts the key (HTTP ${r.stdout})`, "bluefyn-film setup --force");
    }
    console.log(all ? "\nReady." : "\nFix the ✗ lines, then run doctor again.");
    process.exit(all ? 0 : 1);
  },

  new() {
    if (!args[0]) { console.error("usage: bluefyn-film new <folder>"); process.exit(2); }
    const dir = placeFilm(args[0]);
    if (existsSync(dir) && (!statSync(dir).isDirectory() || spawnSync("ls", ["-A", dir], { encoding: "utf8" }).stdout.trim())) { console.error(`${dir} exists and is not empty.`); process.exit(2); }
    mkdirSync(dir, { recursive: true });
    cpSync(join(ROOT, "template"), dir, { recursive: true });
    ensureMotion(dir);
    mkdirSync(join(dir, "out"), { recursive: true });
    writeFileSync(join(dir, ".gitignore"), "out/\nvo/voice.wav\nlook.js\n");
    console.log(`A new film in ${dir}, starting as the Bots film so it renders before anything changes.
Next: rewrite vo/lines.json, film.json and sound.json, then the beats in comp.html (the skill's references/template-map.md),
then \`bluefyn-film make ${basename(dir)}\`.`);
    commands.build([dir]);
  },

  voiceover() { const dir = filmDir(args[0]); requireElevenLabsKey(); node("voiceover.mjs", [dir]); },
  sound() { const dir = filmDir(args[0]); requireElevenLabsKey(); node("sound.mjs", [dir, ...args.slice(1)]); },
  build(a = args) { const dir = filmDir(a[0]); ensureMotion(dir); run(PYTHON, [onetake("look.py"), "apply", join(dir, "look.json"), join(dir, "comp.html")]); },
  mix() { const dir = filmDir(args[0]); run(PYTHON, [join(ROOT, "lib/score.py"), dir]); },

  stills() {
    const dir = filmDir(args[0]);
    const times = opt("--times") || readJson(join(dir, "vo/plan.json"), { lines: [] }).lines.map((l) => (l.start + 0.8).toFixed(1)).join(",");
    run(PYTHON, [onetake("stills.py"), join(dir, "comp.html"), "--times", times, "--out", join(dir, "out/stills.png")]);
  },

  render() {
    const dir = filmDir(args[0]);
    const final = flags.has("--final");
    if (!existsSync(join(dir, "out/mix.wav"))) commands.mix();
    const out = join(dir, final ? "out/film.mp4" : "out/draft.mp4");
    run(PYTHON, [onetake("render.py"), join(dir, "comp.html"), "--out", out, "--sfx", join(dir, "out/mix.wav"), ...(final ? ["--final"] : [])]);
  },

  share() {
    const dir = filmDir(args[0]);
    const src = [join(dir, "out/film.mp4"), join(dir, "out/draft.mp4")].find(existsSync);
    if (!src) { console.error("Nothing rendered yet: bluefyn-film render first."); process.exit(2); }
    const dur = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src], { encoding: "utf8" }).stdout);
    const kbps = Math.max(800, Math.floor((24 * 8192) / dur) - 160);
    const out = join(dir, `out/${basename(dir)}-1080p.mp4`);
    run("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", "scale=1920:-2,fps=30", "-c:v", "libx264", "-preset", "slow", "-b:v", `${kbps}k`, "-maxrate", `${Math.round(kbps * 1.5)}k`, "-bufsize", `${kbps * 2}k`, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out]);
    console.log(`${out}: ${(statSync(out).size / 1048576).toFixed(1)} MB`);
  },

  verify() {
    const dir = filmDir(args[0]);
    run(PYTHON, [onetake("verify_promo.py"), join(dir, "out/draft.mp4"), "--comp", join(dir, "comp.html")]);
  },

  make() {
    const dir = filmDir(args[0]);
    args[0] = dir;
    commands.voiceover(); commands.sound(); commands.build([dir]); commands.mix(); commands.render(); commands.share();
  },
};

if (!commands[cmd]) { console.error(`Unknown command ${cmd}.`); commands.help(); process.exit(2); }
await commands[cmd]();
