// The bluefyn-film tools as a local MCP server, for the Claude desktop app (Cowork) and Claude Code. Each tool runs the
// CLI (dist/cli.mjs) on this computer; render and make run in the background and report through `job_status`.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, join } from "node:path";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { CREDENTIALS, ONETAKE, ROOT, elevenLabsKey, filmsRoot, placeFilm } from "./env.mjs";
import { askForKey } from "./keypage.mjs";

const VERSION = JSON.parse(readFileSync(join(ROOT, ".claude-plugin/plugin.json"), "utf8")).version;
const CLI = join(ROOT, "dist/cli.mjs");
const JOBS = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "bluefyn-film/jobs");

// An app started from the Dock gets a short PATH; ffmpeg and friends usually live in Homebrew's.
process.env.PATH = [...new Set([...(process.env.PATH || "").split(delimiter), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", join(homedir(), ".local/bin")])]
  .filter(Boolean).join(delimiter);
// Empty plugin settings arrive as empty strings; the CLI then falls back to the credentials file.
for (const k of ["ELEVENLABS_API_KEY", "BLUEFYN_FILMS_DIR"]) if (!process.env[k]?.trim()) delete process.env[k];

const text = (s) => ({ content: [{ type: "text", text: s }] });
const fail = (s) => ({ content: [{ type: "text", text: s }], isError: true });
const tail = (s, n = 60) => s.split("\n").slice(-n).join("\n").trim();

/** Runs the CLI and waits. Output is trimmed to its tail: render logs are long. */
function cli(argv, { timeoutMin = 20 } = {}) {
  const r = spawnSync(process.execPath, [CLI, ...argv], { encoding: "utf8", env: process.env, timeout: timeoutMin * 60_000, maxBuffer: 64 * 1024 * 1024 });
  const out = tail(`${r.stdout || ""}${r.stderr ? `\n${r.stderr}` : ""}`);
  if (r.error) return fail(`${r.error.message}\n${out}`);
  return r.status === 0 ? text(out || "Done.") : fail(out || `exit ${r.status}`);
}

/** Starts the CLI in the background (it outlives this server), returns a job id for job_status. */
function job(argv, film, what) {
  const id = `${basename(film)}-${argv[0]}-${new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "")}`;
  const dir = join(JOBS, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "meta.json"), JSON.stringify({ id, film, argv, what, started: new Date().toISOString() }, null, 2));
  const script = `"$0" "$@" > "${join(dir, "log")}" 2>&1; echo $? > "${join(dir, "code")}"`;
  const child = spawn("sh", ["-c", script, process.execPath, CLI, ...argv], { detached: true, stdio: "ignore", env: process.env });
  writeFileSync(join(dir, "pid"), String(child.pid));
  child.unref();
  return id;
}

function jobState(id) {
  const dir = join(JOBS, id);
  if (!existsSync(join(dir, "meta.json"))) return null;
  const meta = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8"));
  const code = existsSync(join(dir, "code")) ? Number(readFileSync(join(dir, "code"), "utf8")) : null;
  const log = existsSync(join(dir, "log")) ? readFileSync(join(dir, "log"), "utf8").replace(/\r/g, "\n") : "";
  const mins = ((Date.now() - Date.parse(meta.started)) / 60_000).toFixed(1);
  return { ...meta, state: code === null ? "running" : code === 0 ? "done" : `failed (exit ${code})`, minutes: mins, log: tail(log, 25) };
}

const film = z.string().describe(`A film folder: absolute, ~/…, or a name inside the films folder (${filmsRoot() ?? "the plugin's films folder setting; unset"})`);
const filmIn = (f) => {
  const dir = placeFilm(f);
  if (!existsSync(join(dir, "comp.html"))) throw new Error(`${dir} is not a film folder (no comp.html). Start one with new_film.`);
  return dir;
};
const guard = (fn) => async (a) => { try { return await fn(a); } catch (e) { return fail(String(e.message || e)); } };

const server = new McpServer({ name: "bluefyn-film", version: VERSION });

server.registerTool("doctor", {
  title: "Check the film toolchain",
  description: "Checks everything a Bluefyn film needs on this computer: the ElevenLabs key, Node, ffmpeg, the onetake skill and its Python (numpy, scipy, playwright). Run it first. With online, also asks ElevenLabs whether the key works.",
  inputSchema: { online: z.boolean().optional() },
}, guard(({ online }) => {
  const r = cli(["doctor", ...(online ? ["--online"] : [])], { timeoutMin: 2 });
  r.content[0].text += `\n\nFilms folder: ${filmsRoot() ?? "not set (pass absolute folders)"}\nonetake: ${ONETAKE}\nPlugin: ${ROOT}`;
  return r;
}));

server.registerTool("set_elevenlabs_key", {
  title: "Ask for the ElevenLabs key",
  description: "Opens a private page in the user's browser (on 127.0.0.1) where they paste their ElevenLabs API key; it is saved on this computer only (mode 600). The key never passes through the chat. Waits up to 3 minutes. Never ask the user to paste the key into the chat.",
  inputSchema: { replace: z.boolean().optional().describe("Ask even if a key is already saved") },
}, guard(async ({ replace }) => {
  const now = elevenLabsKey();
  if (now.key && !replace) return text(`An ElevenLabs key is already set (from ${now.from === CREDENTIALS ? "the credentials file" : now.from}). Pass replace to change it.`);
  const { url, done } = await askForKey({ minutes: 3 });
  const r = await done;
  return r.ok
    ? text(`Saved${r.checked ? "; ElevenLabs accepted it" : ""}. ${CREDENTIALS}`)
    : fail(`No key saved (${r.reason}). The page was ${url}; tell the user it opened in their browser and run this again when they're ready.`);
}));

server.registerTool("new_film", {
  title: "Start a film",
  description: "Makes a new film folder from the template (the Bots launch film, which renders as-is), with motion.js and look.js. Then rewrite vo/lines.json, film.json, sound.json and comp.html slot by slot, as the bluefyn-film skill says.",
  inputSchema: { folder: z.string().describe("New folder: absolute, ~/…, or a name such as reconciliation-film (made in the films folder)") },
}, guard(({ folder }) => cli(["new", placeFilm(folder)], { timeoutMin: 3 })));

server.registerTool("voiceover", {
  title: "Make the narration",
  description: "ElevenLabs narration from vo/lines.json (Bella unless film.json says otherwise) → vo/*.mp3, vo/plan.json, timing.js, vo/voice.wav. Cached by content: only changed lines are billed.",
  inputSchema: { film },
}, guard(({ film }) => cli(["voiceover", filmIn(film)])));

server.registerTool("sound", {
  title: "Make the score and effects",
  description: "ElevenLabs Music (sections from sound.json) and Sound Effects → music/score.mp3, sfx/*.mp3. Needs voiceover first. Cached: only changed sections or effects are billed.",
  inputSchema: { film, part: z.enum(["music", "sfx"]).optional() },
}, guard(({ film, part }) => cli(["sound", filmIn(film), ...(part ? [part] : [])])));

server.registerTool("build", {
  title: "Apply the look",
  description: "look.json → look.js (brand colours, Geist subset to the comp's glyphs). Run after changing on-screen text.",
  inputSchema: { film },
}, guard(({ film }) => cli(["build", filmIn(film)], { timeoutMin: 3 })));

server.registerTool("mix", {
  title: "Mix the sound",
  description: "Voice + score + effects from the comp's __events() → out/mix.wav at −16 LUFS.",
  inputSchema: { film },
}, guard(({ film }) => cli(["mix", filmIn(film)], { timeoutMin: 5 })));

server.registerTool("stills", {
  title: "Look at frames",
  description: "Renders a contact sheet of the film at the given times (seconds) and returns it as an image, so you can check each slot before rendering. Default: one frame per narration line.",
  inputSchema: { film, times: z.array(z.number()).optional() },
}, guard(({ film, times }) => {
  const dir = filmIn(film);
  const r = cli(["stills", dir, ...(times?.length ? ["--times", times.join(",")] : [])], { timeoutMin: 5 });
  if (r.isError) return r;
  const png = join(dir, "out/stills.png"), jpg = join(dir, "out/stills-preview.jpg");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", "scale='min(1800,iw)':-2", "-q:v", "4", jpg]);
  const img = existsSync(jpg) ? jpg : png;
  return { content: [{ type: "image", data: readFileSync(img).toString("base64"), mimeType: img.endsWith(".jpg") ? "image/jpeg" : "image/png" }, { type: "text", text: png }] };
}));

server.registerTool("render", {
  title: "Render the film",
  description: "Starts a render in the background and returns a job id; check it with job_status. Draft: out/draft.mp4, 1920×1080 30 fps with motion blur (~3–4 min). final: out/film.mp4, 3840×2160 60 fps (~25 min) — only after the user accepts the draft. Mixes first if out/mix.wav is missing.",
  inputSchema: { film, final: z.boolean().optional() },
}, guard(({ film, final }) => {
  const dir = filmIn(film);
  const id = job(["render", dir, ...(final ? ["--final"] : [])], dir, final ? "4K final" : "draft");
  return text(`Rendering ${final ? "the 4K final (~25 min)" : "a draft (~3–4 min)"} in the background. Job ${id}: check with job_status.`);
}));

server.registerTool("make", {
  title: "Make everything",
  description: "voiceover → sound → build → mix → render → share, in the background. Returns a job id for job_status.",
  inputSchema: { film, final: z.boolean().optional() },
}, guard(({ film, final }) => {
  const dir = filmIn(film);
  return text(`Started. Job ${job(["make", dir, ...(final ? ["--final"] : [])], dir, "make")}: check with job_status.`);
}));

server.registerTool("job_status", {
  title: "Check a background job",
  description: "State and the last lines of the log of a render or make. Without an id, lists recent jobs.",
  inputSchema: { id: z.string().optional() },
}, guard(({ id }) => {
  if (!id) {
    const ids = existsSync(JOBS) ? readdirSync(JOBS).filter((d) => existsSync(join(JOBS, d, "meta.json"))) : [];
    const rows = ids.map(jobState).sort((a, b) => b.started.localeCompare(a.started)).slice(0, 10);
    return text(rows.length ? rows.map((j) => `${j.id}  ${j.state}  ${j.minutes} min  ${j.what}`).join("\n") : "No jobs yet.");
  }
  const j = jobState(id);
  if (!j) return fail(`No job ${id}.`);
  return text(`${j.id}: ${j.state} after ${j.minutes} min (${j.what}, ${j.film})\n\n${j.log}`);
}));

server.registerTool("share", {
  title: "Make a shareable copy",
  description: "A 1080p copy under 25 MB of the newest render → out/<folder>-1080p.mp4. Send this one, not the master.",
  inputSchema: { film },
}, guard(({ film }) => {
  const r = cli(["share", filmIn(film)], { timeoutMin: 10 });
  return r;
}));

server.registerTool("verify", {
  title: "Check the draft",
  description: "onetake's oracle on out/draft.mp4: rhythm, carry, curves, framing. A narrated film may fail only the 'quiet audio' leg; that is expected, say so.",
  inputSchema: { film },
}, guard(({ film }) => cli(["verify", filmIn(film)], { timeoutMin: 10 })));

server.registerTool("list_films", {
  title: "List films",
  description: "The film folders in the films folder, newest first, with what has been rendered.",
  inputSchema: {},
}, guard(() => {
  const root = filmsRoot();
  if (!root || !existsSync(root)) return text(`No films folder (${root ?? "unset"}). Set it in the plugin's settings or pass absolute folders.`);
  const rows = readdirSync(root).map((d) => join(root, d)).filter((d) => existsSync(join(d, "comp.html")))
    .map((d) => ({ d, t: statSync(join(d, "comp.html")).mtimeMs, out: existsSync(join(d, "out")) ? readdirSync(join(d, "out")).filter((f) => f.endsWith(".mp4")) : [] }))
    .sort((a, b) => b.t - a.t);
  return text(rows.length ? rows.map((r) => `${r.d}${r.out.length ? `  (${r.out.join(", ")})` : ""}`).join("\n") : `No films in ${root} yet.`);
}));

await server.connect(new StdioServerTransport());
