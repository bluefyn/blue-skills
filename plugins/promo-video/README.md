# promo-video

Bluefyn promo, product and launch films in the house format set by the Bots launch film, always with an ElevenLabs
voiceover, score and sound effects. Ask Claude for "a Bluefyn video for <feature>": the `film` skill
(`/promo-video:film`) finds the feature in the backend, scripts the narration, rebuilds the UI in an onetake
composition, and uses this plugin's local tools (`doctor`, `set_elevenlabs_key`, `new_film`, `voiceover`, `sound`,
`mix`, `stills`, `render`, `job_status`, `share`, `verify`) to make the sound and render the film on your computer.
`stageshow` (`/promo-video:stageshow`) is the faux-UI craft the films use.

Install: `/plugin install promo-video --marketplace bluefyn/blue-skills`, or tick it in blue-skills'
`scripts/install.sh`.

Needs Node 20+, ffmpeg, the onetake skill in `~/.claude/skills/onetake` with its Python venv, and your ElevenLabs
key (Claude asks for it on a private local page; it never goes through the chat). Run the `doctor` tool to check.

The tools, the CLI and the key file keep the `bluefyn-film` name: the MCP server is `bluefyn-film`, the CLI is
`bluefyn-film` (`npm install && npm run build && npm link` here), and the key lives in
`~/.config/bluefyn-film/credentials`. New films go to `~/Documents/bluefyn-videos/bluefyn-video` unless you change
the plugin's *Films folder* setting (`/plugin` → promo-video → configure).

## Building

After changing `src/`: `npm install && npm run build` (the `dist/` bundles are checked in, so installs need no
`node_modules`). For the Claude app's *Upload plugin*: bump the version in `.claude-plugin/plugin.json` and
`package.json`, then `npm run package`, which writes `releases/promo-video-<version>.zip` at the repo root (not in
git). No top-level `bin/`: the Claude app refuses plugins that have one.

Licences: onetake is PolyForm Noncommercial and is not bundled. Stageshow (`skills/stageshow`) is MIT; the key-press
recordings in `assets/keys` are MIT (kbsim). Third-party code bundled in `dist/` is listed in `dist/THIRD_PARTY.txt`.
