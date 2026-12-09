// Where the CLI finds things: the ElevenLabs key, the onetake skill, its Python, and a film's folder.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The plugin's folder: the nearest one above this file that holds .claude-plugin/plugin.json (bundles live in dist/ and dist/chunks/). */
export const ROOT = (() => {
  let dir = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(dir, ".claude-plugin/plugin.json")) && dirname(dir) !== dir) dir = dirname(dir);
  return dir;
})();
export const CONFIG_DIR = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "bluefyn-film");
export const CREDENTIALS = join(CONFIG_DIR, "credentials");

/** The ElevenLabs key, in this order: the environment, the plugin's own setting in Claude Code, the CLI's credentials file. */
export function elevenLabsKey() {
  const fromEnv = process.env.ELEVENLABS_API_KEY || process.env.CLAUDE_PLUGIN_OPTION_ELEVENLABS_API_KEY;
  if (fromEnv) return { key: fromEnv.trim(), from: "environment" };
  if (existsSync(CREDENTIALS)) {
    const line = readFileSync(CREDENTIALS, "utf8").split("\n").find((l) => l.startsWith("ELEVENLABS_API_KEY="));
    const key = line?.slice("ELEVENLABS_API_KEY=".length).trim();
    if (key) return { key, from: CREDENTIALS };
  }
  return { key: null, from: null };
}

export function saveElevenLabsKey(key) {
  mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(CREDENTIALS, `ELEVENLABS_API_KEY=${key.trim()}\n`, { mode: 0o600 });
  chmodSync(CREDENTIALS, 0o600);
}

/** Puts the key where the ElevenLabs SDK reads it, or stops with how to set it. */
export function requireElevenLabsKey() {
  const { key } = elevenLabsKey();
  if (!key) {
    console.error("No ElevenLabs key. Run `bluefyn-film setup --browser` (in Claude: the set_elevenlabs_key tool), set ELEVENLABS_API_KEY, or set the plugin's ElevenLabs key setting.");
    process.exit(2);
  }
  process.env.ELEVENLABS_API_KEY = key;
}

export const ONETAKE = process.env.ONETAKE_DIR || join(homedir(), ".claude/skills/onetake");
export const PYTHON = process.env.BLUEFYN_FILM_PYTHON || [join(homedir(), ".cache/onetake/venv/bin/python")].find(existsSync) || "python3";

/** Where new films go when a relative folder is given: BLUEFYN_FILMS_DIR (the plugin's "films folder" setting), with ~ expanded. */
export function filmsRoot() {
  const v = process.env.BLUEFYN_FILMS_DIR?.trim();
  return v ? resolve(v.replace(/^~(?=$|\/)/, homedir())) : null;
}

/** A folder argument: absolute or ~ as given; relative against the current folder, or the films folder when that is where it exists. */
export function placeFilm(arg) {
  const a = arg.replace(/^~(?=$|\/)/, homedir());
  const here = resolve(a);
  const root = filmsRoot();
  if (a.startsWith("/") || existsSync(here) || !root) return here;
  return resolve(root, a);
}

/** A film folder: the argument, or the current folder when it holds a comp.html. */
export function filmDir(arg) {
  const dir = placeFilm(arg || ".");
  if (!existsSync(join(dir, "comp.html"))) {
    console.error(`${dir} is not a film folder (no comp.html). Make one with \`bluefyn-film new <folder>\`.`);
    process.exit(2);
  }
  return dir;
}

export function readJson(path, fallback) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback;
}
