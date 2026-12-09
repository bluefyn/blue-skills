# marketing

Everything Bluefyn makes for marketing and sales, in the brand. Install it with blue-skills' `scripts/install.sh`
(tick `marketing`), or `/plugin install marketing --marketplace bluefyn/blue-skills`.

| Skill | What it makes |
| --- | --- |
| `/marketing:build-deck` | A 16:9 deck (pitch, sales, launch, board): HTML to present, PDF to send |
| `/marketing:build-one-pager` | A one-page PDF from any text, light or dark |
| `/marketing:build-video` | A promo or launch film in the Bots-launch format, with ElevenLabs voice, score and sound |
| `/marketing:build-mockup` | Faux product UI for a hero, a feature card or a demo animation (Stageshow) |
| `/marketing:dream` | Three new designs from one content file, each in light and dark |
| `/marketing:copywriter` | Copy in the Bluefyn voice, and content files for the builders |
| `/marketing:design` | The brand book, the design method and the brand files every skill above follows |

`unslop` and `bro` come from the `writing` plugin, which installs with this one.

## The film tools

`build-video` drives a local MCP server, `bluefyn-film`, that runs on your computer: `doctor`, `set_elevenlabs_key`,
`new_film`, `voiceover`, `sound`, `mix`, `stills`, `render`, `job_status`, `share`, `verify`. They keep the
`bluefyn-film` name: the CLI is `bluefyn-film` (`npm install && npm run build && npm link` here), and the
ElevenLabs key lives in `~/.config/bluefyn-film/credentials` (Claude asks for it on a private local page; it
never goes through the chat). New films go to `~/Documents/bluefyn-videos/bluefyn-video` unless you change the
plugin's *Films folder* setting (`/plugin` → marketing → configure).

Films also need Node 20+, ffmpeg, and the onetake skill in `~/.claude/skills/onetake` with its Python venv. Run
the `doctor` tool to check.

After changing `src/`: `npm install && npm run build` (the `dist/` bundles are checked in, so installs need no
`node_modules`). For the Claude app's *Upload plugin*: bump the version in `.claude-plugin/plugin.json` and
`package.json`, then `npm run package`, which writes `releases/marketing-<version>.zip` at the repo root (not in
git). No top-level `bin/`: the Claude app refuses plugins that have one.

## Licences

See `THIRD-PARTY.md`. `design`, `build-one-pager`, `dream` and `copywriter` come from bluefyn/design-skills under
the MIT licence in `LICENSE-design-skills.txt`; the rest of this plugin is Bluefyn's and not licensed for reuse.
